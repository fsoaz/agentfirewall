import assert from "node:assert/strict";
import { test } from "node:test";
import { AuthorizationGateway, defineTool } from "../src/core.ts";
import { hasExactKeys } from "../src/contracts.ts";

function gate() {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => { open = resolve; });
  return { wait, open };
}

function setup() {
  const resolved = gate();
  const entered = gate();
  const finished = gate();
  const calls: string[] = [];
  const definition = {
    name: "notes.append",
    validate(args: unknown) {
      if (args === "throw") throw new Error("private");
      if (!hasExactKeys(args, "alias", "text") || typeof args.alias !== "string" || typeof args.text !== "string") return undefined;
      return { selector: args.alias, payload: { text: args.text } };
    },
    async resolve(alias: string) {
      await resolved.wait;
      return alias === "alias" ? "canonical" : alias;
    },
    async execute(_run: string, id: string, payload: { text: unknown }) {
      calls.push(id + "/" + payload.text);
      entered.open();
      await finished.wait;
      return "private";
    },
  };
  const registry = [defineTool(definition)];
  const core = new AuthorizationGateway(registry);
  assert.throws(() => new AuthorizationGateway([...registry, ...registry]));
  registry.length = 0;
  definition.resolve = async () => "wrong";
  const ids = ["canonical"];
  const run = core.createRun({ "notes.append": ids });
  ids.length = 0;
  const args = { alias: "alias", text: "original" };
  const invoke = (input: unknown = args) => core.invoke(run, { tool: "notes.append", args: input });
  return { core, run, invoke, args, calls, resolved, entered, finished };
}

test("custom tool snapshots registration, grants and arguments before asynchronous resolution", async () => {
  const s = setup();
  const pending = s.invoke();
  s.args.text = "changed";
  s.resolved.open();
  s.finished.open();
  assert.equal((await pending).execution, "succeeded");
  assert.equal((await s.invoke({ ...s.args, path: "other" })).decision.reasonCode, "INVALID_ARGUMENTS");
  assert.equal((await s.invoke({ ...s.args, alias: "other" })).decision.reasonCode, "RESOURCE_NOT_GRANTED");
  assert.equal((await s.invoke("throw")).decision.reasonCode, "POLICY_ERROR");
  assert.throws(() => s.core.createRun({ unknown: [] }));
  const empty = s.core.createRun({});
  assert.equal((await s.core.invoke(empty, { tool: "notes.append", args: s.args })).decision.reasonCode, "RESOURCE_NOT_GRANTED");
  assert.deepEqual(s.calls, ["canonical/original"]);
  assert.doesNotMatch(JSON.stringify(s.core.journal(s.run)), /original|private/);
});

for (const admitted of [false, true]) {
  test(`release during ${admitted ? "execution" : "resolution"} closes new admission`, async () => {
    const s = setup();
    const pending = s.invoke();
    if (admitted) {
      s.resolved.open();
      await s.entered.wait;
    }
    s.core.release(s.run);
    s.core.release(s.run);
    s.resolved.open();
    s.finished.open();
    assert.equal((await pending).execution, admitted ? "succeeded" : "not_dispatched");
    assert.equal((await s.invoke()).decision.reasonCode, "MISSING_GRANT");
    assert.equal(s.calls.length, admitted ? 1 : 0);
  });
}

test("an execution retains its decision reference after journal eviction", async () => {
  const s = setup();
  const pending = s.invoke();
  s.resolved.open();
  await s.entered.wait;
  for (let i = 0; i < 1100; i++) await s.invoke({});
  s.finished.open();
  await pending;
  assert.equal(s.core.journal(s.run).length, 2048);
  assert.deepEqual(s.core.journalSummary(s.run), {
    complete: false, total: 2202, dropped: 154, oldest: 155, newest: 2202,
  });
  assert.deepEqual(s.core.journal(s.run).at(-1), {
    kind: "execution", outcome: "succeeded", decisionSequence: 1, sequence: 2202,
  });
});

test("cancellation during resolution prevents adapter entry", async () => {
  const s = setup();
  const controller = new AbortController();
  const pending = s.core.invoke(s.run, { tool: "notes.append", args: s.args }, controller.signal);
  controller.abort();
  s.resolved.open();
  await assert.rejects(pending, { name: "AbortError" });
  assert.deepEqual(s.calls, []);
  assert.deepEqual(s.core.journal(s.run), []);
});
