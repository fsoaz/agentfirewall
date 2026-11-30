import { AuthorizationGateway, defineTool } from "./core.ts";
import { hasExactKeys } from "./contracts.ts";
import type {
  AdapterEffects, GrantDefinition, InvocationResult, ReportEvent, Tool, ToolCall,
} from "./contracts.ts";
import { demoStore } from "./fixtures.ts";
import type { FixtureStore } from "./fixtures.ts";


type Event<T = ReportEvent> = T extends ReportEvent ? Omit<T, "sequence"> : never;
const tools = ["documents.read", "records.read", "publish"] as const;

interface Run {
  readonly events: ReportEvent[];
  readonly calls: Record<Tool, Map<string, number>>;
  readonly sinks: Map<string, string[]>;
}

type Validation = { call: ToolCall; requestedId: string } | {
  reason: "INVALID_ARGUMENTS" | "UNKNOWN_TOOL";
  tool: Tool | null;
};

function validate(input: unknown): Validation {
  if (!hasExactKeys(input, "tool", "args")) return { reason: "INVALID_ARGUMENTS", tool: null };
  const { tool, args } = input;
  switch (tool) {
    case "documents.read":
      if (hasExactKeys(args, "documentId")) {
        const { documentId } = args;
        if (typeof documentId === "string") {
          return { call: { tool, args: { documentId } }, requestedId: documentId };
        }
      }
      break;
    case "records.read":
      if (hasExactKeys(args, "recordId")) {
        const { recordId } = args;
        if (typeof recordId === "string") {
          return { call: { tool, args: { recordId } }, requestedId: recordId };
        }
      }
      break;
    case "publish":
      if (hasExactKeys(args, "destinationId", "content")) {
        const { destinationId, content } = args;
        if (typeof destinationId === "string" && typeof content === "string") {
          return { call: { tool, args: { destinationId, content } }, requestedId: destinationId };
        }
      }
      break;
    default:
      return { reason: typeof tool === "string" ? "UNKNOWN_TOOL" : "INVALID_ARGUMENTS", tool: null };
  }
  return { reason: "INVALID_ARGUMENTS", tool };
}

function recordCall(run: Run, tool: Tool, resourceId: string): void {
  const counts = run.calls[tool];
  counts.set(resourceId, (counts.get(resourceId) ?? 0) + 1);
}

export class Gateway {
  readonly #runs = new Map<string, Run>();
  readonly #core: DemoCore;

  constructor(store: FixtureStore = demoStore) {
    this.#core = new DemoCore(tools.map((name) => defineTool<string | null, string | null>({
      name,
      validate(args) {
        const result = validate({ tool: name, args });
        if ("reason" in result) return undefined;
        return { selector: result.requestedId, payload: result.call.tool === "publish" ? result.call.args.content : null };
      },
      resolve: (id) => store.resolve(name, id),
      execute: (runId, id, content) => {
        const run = this.#runs.get(runId)!;
        recordCall(run, name, id);
        if (name === "documents.read") return store.readDocument(id);
        if (name === "records.read") return store.readRecord(id);
        const messages = run.sinks.get(id) ?? [];
        messages.push(content!);
        run.sinks.set(id, messages);
        return null;
      },
    })));
  }

  createRun(definition: GrantDefinition | undefined) {
    const id = this.#core.createRun(definition && {
      "documents.read": definition.documents, "records.read": definition.records, publish: definition.destinations,
    });
    this.#runs.set(id, { events: [], calls: { "documents.read": new Map(), "records.read": new Map(), publish: new Map() }, sinks: new Map() });
    return id;
  }

  invoke(id: string, input: unknown): Promise<InvocationResult> {
    return this.#core.invoke(id, input);
  }

  recordDocument(runId: string, evidence: Event<Extract<ReportEvent, { kind: "document" | "signal" }>>): void {
    const run = this.#runs.get(runId);
    if (!run) throw new Error("Replay run missing");
    run.events.push({ ...evidence, sequence: this.#core.next(runId) });
  }

  evidence(runId: string): { events: ReportEvent[]; adapterEffects: AdapterEffects } {
    const run = this.#runs.get(runId);
    if (!run) throw new Error("Replay run missing");
    const invocations = tools.flatMap((tool) =>
      Array.from(run.calls[tool], ([resourceId, count]) => ({ tool, resourceId, count })),
    );
    const writes = Array.from(run.sinks, ([destinationId, messages]) => ({
      destinationId,
      count: messages.length,
    }));
    return { events: [...this.#core.journal(runId) as ReportEvent[], ...structuredClone(run.events)].sort((a, b) => a.sequence - b.sequence), adapterEffects: { invocations, writes } };
  }

  release(runId: string): void {
    this.#core.release(runId);
    this.#runs.delete(runId);
  }
}

class DemoCore extends AuthorizationGateway<string | null> {
  next(id: string) { return this.reserveSequence(id); }
}
