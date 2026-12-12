import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePolicy } from "../src/policy.ts";

const policy = { version: 1, mapping: "filesystem.read.v1", root: "./docs",
  upstream: { node: "/missing/node", entry: "/missing/entry" }, resources: { public: "nested/a" }, grants: { "files.read": [] } };
const parse = (value: unknown) => parsePolicy(JSON.stringify(value), "/config/policy.json");

test("offline validation anchors the root and accepts an empty grant before installation", () => {
  assert.equal(parse(policy).root, "/config/docs");
  assert.deepEqual(parse(policy).grant, []);
});
test("ambiguous properties, unsafe keys and unknown grants fail validation", () => {
  for (const key of ["public", "pu\\u0062lic", "__proto__", "constructor", "prototype"]) {
    const text = JSON.stringify(policy).replace('"public":', '"' + key + '":"a","public":');
    assert.throws(() => parsePolicy(text, "/policy.json"));
  }
  for (const p of [{ ...policy, extra: true }, { ...policy, mapping: "unknown" },
    { ...policy, grants: { "files.read": ["toString"] } }, { ...policy, resources: { a: "same", b: "same" } }]) {
    assert.throws(() => parse(p));
  }
});
test("resource paths must contain only relative Linux components", () => {
  for (const path of ["", "/a", "../a", "a/../b", "./a", "a//b", "a/", "C:a", "a\\b", "a\0b"]) {
    assert.throws(() => parse({ ...policy, resources: { public: path } }));
  }
});

test("policy limits apply before runtime configuration is accepted", () => {
  assert.throws(() => parsePolicy(" ".repeat(262145), "/policy.json"));
  assert.throws(() => parsePolicy("[".repeat(10000), "/policy.json"));
  assert.throws(() => parse({ ...policy, resources: { ["a".repeat(129)]: "a" } }));
  const grants = (count: number) => ({ ...policy, grants: { "files.read": Array(count).fill("public") } });
  assert.deepEqual(parse(grants(1024)).grant, ["public"]);
  assert.throws(() => parse(grants(1025)));
});

test("root traversal is rejected before normalization, independently of filesystem availability", () => {
  for (const root of ["..", "../docs", "dir/../docs", "docs/..", "/tmp/../docs", "/../", ".//../a"]) {
    assert.throws(() => parse({ ...policy, root }));
  }
  for (const [root, expected] of [["./dir//docs/", "/config/dir/docs"], ["/a/./b", "/a/b"],
    ["..data", "/config/..data"], [".", "/config"], ["/", "/"]]) {
    assert.equal(parse({ ...policy, root }).root, expected);
  }
});
