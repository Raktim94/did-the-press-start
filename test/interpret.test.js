import test from "node:test";
import assert from "node:assert/strict";
import { readIntent } from "../interpret.js";
const env = { LLM_API_KEY: "test", LLM_BASE_URL: "http://model.test/v1", LLM_MODEL: "stub" };
const reply = (content) => async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

test("no key: rules", async () => assert.equal((await readIntent("make it navy", {})).by, "text rules"));
test("a model that agrees is credited", async () => assert.deepEqual(await readIntent("make it navy", env, reply("Switch.")), { intent: "switch", by: "stub" }));
test("a model cannot turn an unclear message into an action", async () => assert.equal((await readIntent("the darker blue please", env, reply("switch"))).intent, "unclear"));
test("a model can add caution", async () => {
  assert.equal((await readIntent("make it navy", env, reply("unclear"))).intent, "unclear");
  assert.equal((await readIntent("make it navy", env, reply("stop"))).intent, "stop");
});
test("a stop in the text cannot be overruled by a model", async () => assert.equal((await readIntent("Stop", env, reply("switch"))).intent, "stop"));
test("bad answer or error falls back", async () => {
  assert.equal((await readIntent("make it navy", env, reply("I think so"))).intent, "switch");
  assert.match((await readIntent("make it navy", env, async () => new Response("", { status: 402 }))).by, /HTTP 402/);
});
