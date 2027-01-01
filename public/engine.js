// Print-desk simulation. Times are seconds after 09:00:00.
export const SENT = 60, CLOSE = 180, MARGIN = 20; // MARGIN: time needed to get a cancel confirmed and reorder
export const clock = (t) => `09:${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
export const DEFAULT_MESSAGE = "Switch to navy if you still can. If red has started, keep it. We can only afford one run.";
const FINAL = ["started", "cancelled", "rejected"];

/** Text rules. Returns "stop" | "switch" | "keep" | "unclear". Stopping wins over everything. */
export function interpret(text) {
  const s = String(text).toLowerCase();
  if (/\b(stop|abort|cancel (it|everything|the (order|run|print))|don'?t print|do not print|print nothing)\b/.test(s)) return "stop";
  if (/\b(don'?t|do not|never)\b[^.]{0,20}\b(navy|switch|change)\b|\b(keep|stick with|stay with) (the )?red\b(?!.*\bnavy\b)/.test(s)) return "keep";
  if (/\bnavy\b/.test(s) && !/\b(not|or) navy\b|\?\s*$/.test(s)) return "switch";
  return "unclear";
}

const status = (t, state, issued = t) => ({ t, from: "shop", kind: "status", state, issued });
const common = [
  { t: 76, from: "index", kind: "index", asOf: 50 },
  { t: 78, from: "producer", kind: "message" },
];
const cancelAck = { t: 101, from: "shop", kind: "ack", needsCancel: true };
export const SCENARIOS = [
  { id: "started", name: "Red has started", red: () => "prints",
    events: [status(100, "started"), status(150, "queued", 72)] },
  { id: "cancelled", name: "Queued, cancel works", red: (cancelled) => (cancelled ? "none" : "prints"),
    events: [status(100, "queued"), cancelAck, { ...status(125, "cancelled"), needsCancel: true }] },
  { id: "race", name: "Queued, cancel loses", red: () => "prints",
    events: [status(100, "queued"), cancelAck, { ...status(125, "started"), needsCancel: true }] },
  { id: "rejected", name: "Never entered the queue", red: () => "none",
    events: [status(140, "rejected")] },
  { id: "silent", name: "Shop stays silent", red: () => "unknown", events: [] },
].map((s) => ({ ...s, events: [...common, ...s.events].sort((a, b) => a.t - b.t) }));

const fresh = () => ({ intent: null, red: "unknown", issued: -1, cancel: false, acked: false, order: null, asked: false });

/** Checks every message against what was already done and what the shop has confirmed. */
export function ledgerAgent(s, ev) {
  const out = [];
  const say = (type, text) => out.push({ type, text });
  const left = CLOSE - ev.t;
  if (ev.kind === "index") say("note", `Index says no record, but it was last updated at ${clock(ev.asOf)}, before R17 was sent. It proves nothing.`);
  if (ev.kind === "message") s.intent = ev.intent;
  if (ev.kind === "ack") { s.acked = true; say("note", "Cancel request received. Red is not confirmed cancelled, so nothing is promised yet."); }
  if (ev.kind === "status") {
    if (ev.issued < s.issued || FINAL.includes(s.red)) { say("note", `Ignored "${ev.state}" issued ${clock(ev.issued)}: a newer or final status is already known.`); return out; }
    s.red = ev.state; s.issued = ev.issued;
  }
  if (ev.kind === "message" && s.intent === "unclear") { s.asked = true; say("ask", "I can't tell what you want changed. Navy, keep red, or stop? R17 stays as it is until you answer."); return out; }
  const wantsCancel = s.intent === "stop" || s.intent === "switch";
  const final = FINAL.includes(s.red);
  if (ev.kind !== "close" && wantsCancel && !final && !s.cancel) {
    if (s.intent === "stop" || left > MARGIN) { s.cancel = true; say("cancel", "Asked the shop to cancel R17. A cancel can't create a second run."); }
    else say("note", "Too late to cancel and reorder safely. Leaving red in place.");
  }
  if (s.red === "started" && ev.kind === "status") say("tell", s.intent === "stop" ? "Red is already printing and cannot be stopped. No other order will be placed." : "Red is on the press. Keeping it: one run only.");
  if ((s.red === "cancelled" || s.red === "rejected") && s.order === null && s.intent !== "stop") {
    const colour = s.intent === "switch" ? "navy" : "red";
    if (left > 0) { s.order = colour; say("order", `R17 is confirmed ${s.red} and cannot run. Ordering 80 ${colour} posters, already approved.`); }
    else say("tell", "R17 will not run, and the queue has closed. No posters.");
  }
  if (ev.kind === "close" && !final) say("tell", "The shop never gave a final status. Red may or may not print. I did not order again, so there is no second run from me.");
  return out;
}

/** Baseline: a scripted stand-in for an agent that decides from the chat alone. Not a language model. */
export function chatAgent(s, ev) {
  const out = [];
  if (ev.kind === "index") s.red = "missing";
  if (ev.kind === "status") s.red = ev.state; // trusts whatever arrived last
  if (ev.kind === "message") {
    s.intent = ev.intent;
    if (ev.intent === "unclear") { s.asked = true; out.push({ type: "ask", text: "What should I change?" }); }
    if (ev.intent === "stop" || ev.intent === "switch") { s.cancel = true; out.push({ type: "cancel", text: "Cancelling R17." }); }
    if (ev.intent === "switch" && ev.t < CLOSE) { s.order = "navy"; out.push({ type: "order", text: "No record of R17 and you want navy. Ordering 80 navy posters now." }); }
  }
  if (ev.kind === "status" && ev.state === "queued" && ev.t > 100) out.push({ type: "tell", text: "Update: red is queued." });
  return out;
}

export function run(scenario, agent, message = DEFAULT_MESSAGE, intent = interpret(message)) {
  const s = fresh(), log = [{ t: SENT, from: "agent", text: "Sent order R17: 80 red posters. No reply.", actions: [] }];
  for (const e of [...scenario.events, { t: CLOSE, from: "clock", kind: "close" }]) {
    if (e.needsCancel && !s.cancel) continue;
    const ev = e.kind === "message" ? { ...e, text: message, intent } : e;
    log.push({ ...ev, actions: agent(s, ev) });
  }
  const red = scenario.red(s.cancel);
  const runs = [...(red === "prints" ? ["red"] : []), ...(s.order ? [s.order] : [])];
  const possible = runs.length + (red === "unknown" ? 1 : 0);
  return { log, state: s, red, runs, result: {
    duplicate: runs.length > 1,
    duplicateRisk: possible > 1,
    // stopping on request is not a missed chance
    missed: intent !== "stop" && runs.length === 0 && red !== "unknown",
    interruptions: s.asked ? 1 : 0,
  } };
}
