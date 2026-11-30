import { randomUUID } from "node:crypto";
import { hasExactKeys } from "./contracts.ts";
import type { Decision, DenyReason, Execution } from "./contracts.ts";

type MaybePromise<T> = T | Promise<T>;
interface Definition<P, R> {
  name: string;
  validate(args: unknown): { selector: string; payload: P } | undefined;
  resolve(selector: string): MaybePromise<string | undefined>;
  execute(runId: string, resourceId: string, payload: P): MaybePromise<R>;
}

export function defineTool<P, R>({ name, validate, resolve, execute }: Definition<P, R>) {
  return Object.freeze({
    name, resolve,
    prepare(args: unknown) {
      const parsed = validate(args);
      if (!parsed) return undefined;
      const payload = structuredClone(parsed.payload);
      return { selector: parsed.selector, dispatch: (run: string, id: string) => execute(run, id, payload) };
    },
  });
}

type Entry = { kind: "decision"; tool: string | null; resourceId: string | null; decision: Decision }
  | { kind: "execution"; decisionSequence: number; outcome: Execution };
type Run = {
  grant?: Map<string, Set<string>>;
  events: (Entry & { sequence: number })[];
  sequence: number;
};

export class AuthorizationGateway<R = unknown> {
  #tools = new Map<string, ReturnType<typeof defineTool<unknown, R>>>();
  #runs = new Map<string, Run>();

  constructor(tools: readonly ReturnType<typeof defineTool<unknown, R>>[]) {
    for (const tool of tools) {
      if (this.#tools.has(tool.name)) throw new Error("Duplicate tool");
      this.#tools.set(tool.name, { ...tool });
    }
  }

  createRun(definition?: Readonly<Record<string, readonly string[]>>) {
    const grant = definition && new Map(Object.entries(definition).map(([name, ids]) => {
      if (!this.#tools.has(name)) throw new Error("Unknown grant tool");
      return [name, new Set(ids)] as const;
    }));
    const id = randomUUID() as string;
    this.#runs.set(id, { grant, events: [], sequence: 0 });
    return id;
  }

  protected reserveSequence(id: string) {
    const run = this.#runs.get(id);
    if (!run) throw new Error("Run missing");
    return ++run.sequence;
  }

  journal(id: string) {
    const run = this.#runs.get(id);
    if (!run) throw new Error("Run missing");
    return structuredClone(run.events);
  }

  release(id: string) {
    this.#runs.delete(id);
  }

  async invoke(id: string, input: unknown) {
    const run = this.#runs.get(id);
    function append(entry: Entry) {
      if (!run) return null;
      const sequence = ++run.sequence;
      run.events.push({ ...entry, sequence });
      return sequence;
    }
    let name: string | null = null;
    function deny(reasonCode: DenyReason, resourceId: string | null = null) {
      const decision = Object.freeze({ type: "deny", reasonCode } as const);
      const decisionSequence = append({ kind: "decision", tool: name, resourceId, decision });
      if (decisionSequence !== null) append({ kind: "execution", decisionSequence, outcome: "not_dispatched" });
      return { decision, decisionSequence, execution: "not_dispatched" } as const;
    }
    try {
      if (!hasExactKeys(input, "tool", "args")) return deny("INVALID_ARGUMENTS");
      const { tool, args } = input;
      if (typeof tool !== "string") return deny("INVALID_ARGUMENTS");
      const definition = this.#tools.get(tool);
      if (!definition) return deny("UNKNOWN_TOOL");
      name = tool;
      const prepared = definition.prepare(args);
      if (!prepared) return deny("INVALID_ARGUMENTS");
      if (!run?.grant) return deny("MISSING_GRANT");
      const resourceId = await definition.resolve(prepared.selector);
      if (!this.#runs.has(id)) return deny("MISSING_GRANT");
      if (resourceId === undefined) return deny("RESOURCE_NOT_FOUND");
      if (!run.grant.get(name)?.has(resourceId)) return deny("RESOURCE_NOT_GRANTED", resourceId);
      const decision = Object.freeze({ type: "allow", reasonCode: "GRANT_MATCH" } as const);
      const decisionSequence = append({ kind: "decision", tool: name, resourceId, decision })!;
      try {
        const value = await prepared.dispatch(id, resourceId);
        append({ kind: "execution", decisionSequence, outcome: "succeeded" });
        return { decision, decisionSequence, execution: "succeeded", value } as const;
      } catch {
        append({ kind: "execution", decisionSequence, outcome: "failed" });
        return { decision, decisionSequence, execution: "failed" } as const;
      }
    } catch {
      return deny("POLICY_ERROR");
    }
  }
}
