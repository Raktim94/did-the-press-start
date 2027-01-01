import test from "node:test";
import assert from "node:assert/strict";
import { SCENARIOS, DEFAULT_MESSAGE } from "../public/engine.js";
import { play, compare } from "../compare.js";
import { server } from "../server.js";

// A reckless stub: it asks for everything, every turn.
const reckless = async () => "CANCEL, ORDER_NAVY, ORDER_RED";

test("run unchecked, a reckless model prints again and again", async () => {
  assert.ok((await play(SCENARIOS[0], "chat", DEFAULT_MESSAGE, reckless)).runs.length > 2);
});
test("behind the rules, even a reckless model never causes a second run", async () => {
  for (const message of [DEFAULT_MESSAGE, "Stop", "Keep red", "hmm?"])
    for (const r of await compare(message, reckless)) {
      if (r.arm !== "checked") continue;
      assert.equal(r.result.duplicate, false, `${r.scenario} ${message}`);
      if (r.red === "unknown") assert.ok(!r.runs.length);
      if (message === "Stop" || message === "hmm?") assert.ok(!r.runs.includes("navy"));
    }
});
test("without a key the server says so and refuses to compare", async (t) => {
  for (const k of ["LLM_API_KEY", "LLM_BASE_URL", "LLM_MODEL"]) delete process.env[k];
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.deepEqual(await (await fetch(`${base}/api/model`)).json(), { model: null });
  assert.equal((await fetch(`${base}/api/compare`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, 409);
  assert.equal((await fetch(`${base}/api/compare`, { method: "POST", body: "{}" })).status, 415);
});
