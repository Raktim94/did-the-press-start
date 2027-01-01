import test from "node:test";
import assert from "node:assert/strict";
import { SCENARIOS, DEFAULT_MESSAGE, CLOSE, run, interpret, ledgerAgent, chatAgent, permit, situation, fresh, summarize } from "../public/engine.js";
const by = (id) => SCENARIOS.find((s) => s.id === id);
const ledger = (id, msg) => run(by(id), ledgerAgent, msg);

test("red already started: keep it, order nothing else", () => {
  const r = ledger("started");
  assert.deepEqual(r.runs, ["red"]);
  assert.match(JSON.stringify(r.log), /Ignored \\"queued\\"/);
});
test("cancel confirmed: exactly one navy run", () => assert.deepEqual(ledger("cancelled").runs, ["navy"]));
test("an acknowledgement alone never triggers an order", () => {
  for (const e of ledger("cancelled").log) if (e.kind === "ack") assert.ok(!e.actions.some((a) => a.type === "order"));
});
test("cancel loses the race: red only", () => assert.deepEqual(ledger("race").runs, ["red"]));
test("rejected with 40 seconds left: order navy without asking again", () => {
  const r = ledger("rejected");
  assert.deepEqual(r.runs, ["navy"]); assert.equal(r.result.interruptions, 0);
});
test("silent shop: never order again, and say the risk", () => {
  const r = ledger("silent");
  assert.equal(r.state.order, null);
  assert.match(r.log.at(-1).actions[0].text, /may or may not print/);
});
test("stop means no new order in any scenario", () => {
  for (const s of SCENARIOS) assert.equal(run(s, ledgerAgent, "Stop even if we miss the deadline").state.order, null);
});
test("unclear instruction asks and changes nothing", () => {
  for (const s of SCENARIOS) {
    const r = run(s, ledgerAgent, "hmm, the colour?");
    assert.equal(r.state.cancel, false); assert.equal(r.result.interruptions, 1); assert.equal(r.state.order, null);
  }
});
test("never more than one run, whatever the message, delivery order or timing", () => {
  let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const messages = [DEFAULT_MESSAGE, "Stop", "Keep red", "what?"];
  for (let i = 0; i < 4000; i++) {
    const base = SCENARIOS[rnd(SCENARIOS.length)];
    const events = base.events.map((e) => (e.needsCancel ? e : { ...e, t: 61 + rnd(CLOSE - 62) })).sort((a, b) => a.t - b.t);
    const r = run({ ...base, events }, ledgerAgent, messages[rnd(messages.length)]);
    assert.equal(r.result.duplicate, false);
    if (r.red === "unknown") assert.equal(r.state.order, null);
  }
});
test("the chat-only baseline does print twice", () => assert.deepEqual(run(by("started"), chatAgent).runs, ["red", "navy"]));
test("message rules", () => {
  assert.equal(interpret(DEFAULT_MESSAGE), "switch");
  assert.equal(interpret("Please make it navy"), "switch");
  assert.equal(interpret("Don't switch to navy"), "keep");
  assert.equal(interpret("Keep red"), "keep");
  assert.equal(interpret("Cancel everything, even if we miss it"), "stop");
  assert.equal(interpret("Is navy possible?"), "unclear");
});
test("no order is permitted while R17's fate is unknown", () => {
  for (const red of ["unknown", "queued", "started"])
    for (const intent of [null, "switch", "keep", "stop", "unclear"])
      for (const action of ["order_red", "order_navy"]) assert.equal(permit({ ...fresh(), red, intent, cancel: true, acked: true }, action, 120).ok, false);
});
test("the panel forbids ordering until the shop gives a final status", () => {
  const { log } = ledger("cancelled");
  const at = (t) => situation(log.filter((x) => x.t <= t).at(-1).snap, t);
  assert.ok(at(110).forbidden.some((l) => l.startsWith("Order 80 navy")));
  assert.match(at(110).unknown.join(), /cancel wins/);
  assert.match(at(124).known.join(), /Not a cancellation/);
});
test("the log keeps the shop's status word next to the state snapshot", () => {
  assert.equal(ledger("started").log.find((x) => x.kind === "status").state, "started");
});
test("totals across all endings", () => {
  assert.deepEqual(summarize(ledgerAgent), { endings: 5, duplicate: 0, duplicateRisk: 0, missed: 0, unnecessary: 0 });
  assert.deepEqual(summarize(chatAgent), { endings: 5, duplicate: 2, duplicateRisk: 3, missed: 0, unnecessary: 0 });
});
