import test from "node:test";
import assert from "node:assert/strict";
import { readIntent } from "../interpret.js";
const env = { LLM_API_KEY: "test", LLM_BASE_URL: "http://model.test/v1", LLM_MODEL: "stub" };
const reply = (content) => async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

test("no key: rules", async () => assert.equal((await readIntent("make it navy", {})).by, "text rules"));
test("model answer is used", async () => assert.equal((await readIntent("the darker blue please", env, reply("Switch."))).intent, "switch"));
test("a stop in the text cannot be overruled by a model", async () => assert.equal((await readIntent("Stop", env, reply("switch"))).intent, "stop"));
test("bad answer or error falls back", async () => {
  assert.equal((await readIntent("make it navy", env, reply("I think so"))).intent, "switch");
  assert.match((await readIntent("make it navy", env, async () => new Response("", { status: 402 }))).by, /HTTP 402/);
});
