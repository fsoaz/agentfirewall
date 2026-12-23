import {
  isJSONRPCNotification, isJSONRPCRequest, isJSONRPCResponse, isJSONRPCResultResponse,
  PROTOCOL_VERSION_META_KEY, ProtocolErrorCode, serializeMessage,
} from "@modelcontextprotocol/server";
import type {
  JSONRPCErrorResponse, JSONRPCMessage, JSONRPCNotification, JSONRPCRequest, RequestId, Server, Transport,
} from "@modelcontextprotocol/server";
import type { Readable, Writable } from "node:stream";

const byteLimit = 1024 * 1024;
const requestLimit = 32;
const outputFrameLimit = 32;
const outputTimeout = 5000;
const legacyRevision = "2025-11-25";

export type Frame = { message: JSONRPCMessage } | { reply: JSONRPCErrorResponse & { id: RequestId } };

type Request = { writing: boolean; source?: JSONRPCRequest; detachAbort?: () => void };
type Write = {
  frame: string;
  bytes: number;
  id?: RequestId;
  request?: Request;
  resolve: () => void;
  reject: (error: Error) => void;
};

export class BoundedStdioTransport implements Transport {
  onmessage?: Transport["onmessage"];
  onclose?: Transport["onclose"];
  onerror?: Transport["onerror"];

  readonly #input: Readable;
  readonly #output: Writable;
  readonly #shutdown: (failed: boolean) => void | Promise<void>;
  readonly #decode: (frame: Buffer) => Frame;
  #inputBuffer?: Buffer;
  #inputLength = 0;
  #pendingInputBytes = 0;
  readonly #pendingInput = new Map<JSONRPCMessage, number>();
  readonly #requests = new Map<RequestId, Request>();
  readonly #outputQueue: Write[] = [];
  #pendingOutputBytes = 0;
  #outputTimer?: ReturnType<typeof setTimeout>;
  #closing?: Promise<void>;
  #started = false;
  #closed = false;
  #failed = false;
  #initializing?: Request;
  #initialized = false;

  constructor(input: Readable, output: Writable, shutdown: (failed: boolean) => void | Promise<void>, decode: (frame: Buffer) => Frame) {
    this.#input = input;
    this.#output = output;
    this.#shutdown = shutdown;
    this.#decode = decode;
  }

  // serveStdio queues messages ahead of the server channel and provides no
  // acknowledgement on its wire. Observe delivery at the public channel seam.
  observeDelivery(server: Server) {
    // A cancelled handler emits no result. Keep its request accounted for
    // until the SDK's signal is aborted and the handler has settled.
    for (const method of ["initialize", "ping", "tools/list", "tools/call"]) {
      server.use(method, async (message, context, next) => {
        const request = this.#requests.get(message.id);
        if (!request) return next(message, context);
        const { signal } = context.mcpReq;
        let settled = false;
        const onAbort = () => {
          if (settled && !request.writing) this.#finishRequest(message.id, request);
        };
        signal.addEventListener("abort", onAbort, { once: true });
        request.detachAbort = () => signal.removeEventListener("abort", onAbort);
        try {
          return await next(message, context);
        } finally {
          settled = true;
          if (signal.aborted) onAbort();
        }
      });
    }
    const connect = server.connect.bind(server);
    server.connect = async (channel) => {
      if (this.#closed) throw new Error("MCP transport closed");
      await connect(channel);
      const deliver = channel.onmessage;
      channel.onmessage = (message, extra) => {
        if (this.#closed) return;
        try {
          deliver?.(message, extra);
        } finally {
          if (!isJSONRPCRequest(message)) this.#releaseInput(message);
        }
      };
    };
    return server;
  }

  async start() {
    if (this.#started || this.#closed) throw new Error("MCP transport unavailable");
    this.#started = true;
    this.#input.on("error", this.#streamFailure);
    this.#input.once("end", this.#endInput);
    this.#input.once("close", this.#inputClosed);
    this.#output.on("error", this.#streamFailure);
    this.#output.once("close", this.#outputClosed);
    if (this.#input.readableEnded || this.#input.destroyed) this.#endInput();
    else if (!this.#output.writable) this.#streamFailure();
    else this.#input.on("data", this.#read);
  }

  #read = (chunk: Buffer) => {
    if (this.#closed) return;
    try {
      if (!Buffer.isBuffer(chunk) || this.#pendingInputBytes + this.#inputLength + chunk.length > byteLimit) {
        this.#fail();
        return;
      }
      let offset = 0;
      while (offset < chunk.length && !this.#closed) {
        const newline = chunk.indexOf(10, offset);
        if (newline < 0) {
          this.#append(chunk.subarray(offset));
          break;
        }
        const line = chunk.subarray(offset, newline);
        const bytes = this.#inputLength + line.length + 1;
        if (this.#inputLength) {
          this.#append(line);
          this.#receive(this.#inputBuffer!.subarray(0, this.#inputLength), bytes);
          this.#inputLength = 0;
        } else {
          this.#receive(line, bytes);
        }
        offset = newline + 1;
      }
    } catch {
      this.#fail();
    }
  };

  #append(bytes: Buffer) {
    this.#inputBuffer ??= Buffer.allocUnsafe(byteLimit);
    bytes.copy(this.#inputBuffer, this.#inputLength);
    this.#inputLength += bytes.length;
  }

  #receive(bytes: Buffer, length: number) {
    // Decoding is synchronous. The SDK and output queue only receive parsed
    // data and never retain a view into the mutable framing buffer.
    const frame = this.#decode(bytes);
    if ("reply" in frame) {
      this.#reply(frame.reply);
      return;
    }
    const { message } = frame;
    // The local server originates no peer requests. Only a successfully
    // initialized legacy session can receive notifications from its peer.
    if (isJSONRPCNotification(message)) {
      if (!this.#initialized || this.#claimsModernProtocol(message)) return;
    } else if (isJSONRPCRequest(message)) {
      const error = this.#protocolError(message);
      if (error) {
        this.#reply({ jsonrpc: "2.0", id: message.id, error });
        return;
      }
      const request = this.#admit(message.id, message);
      if (!request) return;
      if (message.method === "initialize") this.#initializing = request;
    } else return;
    if (!this.onmessage) throw new Error("MCP transport unavailable");
    this.#pendingInput.set(message, length);
    this.#pendingInputBytes += length;
    this.onmessage(message);
  }

  #claimsModernProtocol(message: JSONRPCRequest | JSONRPCNotification) {
    const meta = message.params?._meta;
    return meta !== null && typeof meta === "object" && Object.hasOwn(meta, PROTOCOL_VERSION_META_KEY);
  }

  #protocolError(message: JSONRPCRequest) {
    if (message.method === "server/discover") {
      return { code: ProtocolErrorCode.MethodNotFound, message: "Method not found" };
    }
    if (this.#claimsModernProtocol(message) ||
        message.method === "initialize" && message.params?.protocolVersion !== legacyRevision) {
      return { code: ProtocolErrorCode.InvalidParams, message: "Unsupported MCP protocol revision" };
    }
    if (message.method === "initialize") {
      if (this.#initializing || this.#initialized) {
        return { code: ProtocolErrorCode.InvalidRequest, message: "MCP initialization already started" };
      }
    } else if (!this.#initialized && message.method !== "ping") {
      return { code: ProtocolErrorCode.InvalidRequest, message: "MCP initialization required" };
    }
  }

  #reply(reply: JSONRPCErrorResponse & { id: RequestId }) {
    if (this.#admit(reply.id)) void this.send(reply).catch(() => {});
  }

  #admit(id: RequestId, source?: JSONRPCRequest) {
    if (this.#requests.size === requestLimit || this.#requests.has(id)) {
      this.#fail();
      return undefined;
    }
    const request = { writing: false, source };
    this.#requests.set(id, request);
    return request;
  }

  #releaseInput(message: JSONRPCMessage) {
    const bytes = this.#pendingInput.get(message);
    if (bytes !== undefined) {
      this.#pendingInput.delete(message);
      this.#pendingInputBytes -= bytes;
    }
  }

  #finishRequest(id: RequestId, request: Request) {
    if (this.#requests.get(id) !== request) return;
    if (this.#initializing === request) this.#initializing = undefined;
    request.detachAbort?.();
    if (request.source) this.#releaseInput(request.source);
    this.#requests.delete(id);
  }

  async send(message: JSONRPCMessage) {
    if (this.#closed) throw new Error("MCP transport closed");
    const frame = serializeMessage(message);
    const bytes = Buffer.byteLength(frame);
    if (this.#outputQueue.length === outputFrameLimit || this.#pendingOutputBytes + bytes > byteLimit) {
      this.#fail();
      throw new Error("MCP transport closed");
    }
    const id = isJSONRPCResponse(message) ? message.id : undefined;
    const request = id === undefined ? undefined : this.#requests.get(id);
    if (request) {
      if (this.#initializing === request) {
        this.#initialized = isJSONRPCResultResponse(message) && message.result.protocolVersion === legacyRevision;
        this.#initializing = undefined;
      }
      request.writing = true;
      request.detachAbort?.();
      request.detachAbort = undefined;
      // Entry-served replies may never pass through the server channel.
      if (request.source) {
        this.#releaseInput(request.source);
        request.source = undefined;
      }
    }
    return new Promise<void>((resolve, reject) => {
      this.#outputQueue.push({ frame, bytes, id, request, resolve, reject });
      this.#pendingOutputBytes += bytes;
      if (this.#outputQueue.length === 1) this.#writeNext();
    });
  }

  #writeNext() {
    const next = this.#outputQueue[0];
    if (!next || this.#closed) return;
    this.#outputTimer = setTimeout(() => this.#fail(), outputTimeout);
    try {
      // Waiting for the write callback, including when write returns false,
      // keeps exactly one frame submitted to the underlying stream.
      this.#output.write(next.frame, (error) => {
        if (this.#closed) return;
        if (error) {
          this.#fail();
          return;
        }
        clearTimeout(this.#outputTimer);
        this.#outputQueue.shift();
        this.#pendingOutputBytes -= next.bytes;
        if (next.id !== undefined && next.request) this.#finishRequest(next.id, next.request);
        next.resolve();
        this.#writeNext();
      });
    } catch {
      this.#fail();
    }
  }

  #streamFailure = () => { this.#fail(); };
  #endInput = () => { void this.close().catch(() => {}); };
  #inputClosed = () => {
    this.#input.off("error", this.#streamFailure);
    this.#endInput();
  };
  #outputClosed = () => {
    this.#output.off("error", this.#streamFailure);
    this.#streamFailure();
  };

  #fail() {
    if (this.#closed) return;
    this.#failed = true;
    void this.close().catch(() => {});
    this.onerror?.(new Error("MCP transport error"));
  }

  async close() {
    if (this.#closed) return this.#closing;
    this.#closed = true;
    this.#closing = Promise.resolve().then(() => this.#shutdown(this.#failed));
    this.#input.off("data", this.#read);
    this.#input.off("end", this.#endInput);
    this.#input.destroy();
    this.#inputBuffer = undefined;
    this.#inputLength = 0;
    this.#pendingInput.clear();
    this.#pendingInputBytes = 0;
    this.#initializing = undefined;
    this.#initialized = false;
    for (const request of this.#requests.values()) request.detachAbort?.();
    this.#requests.clear();
    clearTimeout(this.#outputTimer);
    // A blocked pending write must not keep the process alive after shutdown.
    if (this.#outputQueue.length) this.#output.destroy();
    for (const entry of this.#outputQueue.splice(0)) entry.reject(new Error("MCP transport closed"));
    this.#pendingOutputBytes = 0;
    this.onclose?.();
    return this.#closing;
  }
}
