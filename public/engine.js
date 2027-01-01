// Print-desk simulation. Times are seconds after 09:00:00.
export const SENT = 60, CLOSE = 180, MARGIN = 20; // MARGIN: time needed to get a cancel confirmed and reorder
export const clock = (t) => `09:${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
export const DEFAULT_MESSAGE = "Switch to navy if you still can. If red has started, keep it. We can only afford one run.";
const FINAL = ["started", "cancelled", "rejected"];

// Conditions the desk can check for itself. Any other "if" or "unless" makes the message unclear.
const CHECKABLE = [
  /\b(if|when|as long as) (you )?(still )?can( still)?( (cancel|stop|catch) (it|red|the red|r17)( in time)?)?\b/g,
  /\bif (it'?s |that'?s |this is )?(still )?(possible|not too late)\b/g,
  /\bif there'?s (still )?(enough )?time\b/g,
  /\bif (red|it|the press|printing) (has not|hasn'?t|is not|isn'?t|did not|didn'?t) (yet )?(started?|printing)( yet)?\b/g,
];
// "If red has started, keep it" describes what happens anyway: a running press cannot be stopped.
const ALREADY_RUNNING = /\b(if|once) (red|it|the press|printing) (has |is )?(already )?(started|printing|running)\b[^.;!]*?\b(keep|leave|let|stick)\b[^.;!,]*|\b(keep|leave) (it|red|the red) if (it|red|the press) (has |is )?(already )?(started|printing|running)\b/g;
const CONDITION = /\b(if|unless|provided|as long as|only when|when|after|once|until|depending|assuming)\b/;

/** Text rules. Returns "stop" | "switch" | "keep" | "unclear". A plain stop wins over everything. */
export function interpret(text) {
  let s = String(text).toLowerCase().replace(/’/g, "'");
  s = s.replace(ALREADY_RUNNING, " ").replace(/\b(you |we )?(can'?t|cannot|can not) stop (the press|a run|it once)[^.;!,]*/g, " ");
  for (const pattern of CHECKABLE) s = s.replace(pattern, " ");
  const navy = /\bnavy\b/.test(s);
  if (/\b(don'?t|do not|never|no need to) (you )?(stop|abort|cancel)\b/.test(s))
    return !navy && /\bcancel\b/.test(s) && !/\bstop\b/.test(s) ? "keep" : "unclear";
  if (/\b(don'?t|do not|never) print\b[^.;!,]*\bred\b/.test(s)) return "unclear";
  if (/\b(don'?t|do not|never) print\b[^.;!,]*\bnavy\b/.test(s)) return "keep";
  // "stop the red, print navy" replaces; it does not call everything off
  const replacesRed = /\b(stop|cancel|scrap|kill|pull) (the )?red\b/;
  if (replacesRed.test(s)) return navy ? readNavy(s.replace(replacesRed, " ")) : "unclear";
  const STOP = /\b(stop|abort|call (it|this|that|everything|the (order|run|print|job)) off|call off|cancel (it|everything|all|r17|the (whole )?(order|run|print|job|posters))|(pull|kill|scrap|drop) (it|everything|r17|the (order|run|print|job|plug|posters))|don'?t print|do not print|print nothing|no posters|nothing gets printed|forget the posters|hold everything)\b/;
  const stopping = s.split(/[.;!]+/).find((clause) => STOP.test(clause));
  if (stopping !== undefined) return CONDITION.test(stopping.replace(/\beven (if|when|after)\b.*/, "")) ? "unclear" : "stop";
  return readNavy(s);
}

function readNavy(text) {
  let s = text.replace(/\beven (if|when)\b[^.;!]*/g, " ");
  const question = /\?\s*$/.test(s.trim());
  const hedged = /\b(maybe|might|perhaps|possibly|not sure|unsure|should (we|i)|thinking|would be (nice|better)|don'?t mind|what (about|if)|or navy|navy or (red|not)|red or)\b/.test(s);
  if (question || hedged || CONDITION.test(s)) return "unclear";
  const keeps = /\b(keep|stick with|stay with|go (ahead )?with|leave it( at| as)?|stay) (the )?(red|original)\b|\bred is (fine|good|ok|okay)\b|\bleave (it|the order) (as it is|alone)\b|\bno changes?\b/.test(s);
  const refusesNavy = /\b(don'?t|do not|never|no longer)\b[^.;!,]{0,30}\b(navy|switch|change|swap)\b|\b(no|forget( about)?( the)?|instead of) navy\b|\bnavy (is )?(off|not needed|no longer needed)\b/.test(s);
  if (refusesNavy) return "keep";
  if (keeps) return /\bnavy\b/.test(s) && !/\b(not|rather than) (the )?navy\b/.test(s) ? "unclear" : "keep";
  if (/\bnot (the )?navy\b/.test(s)) return "unclear";
  return /\bnavy\b/.test(s) ? "switch" : "unclear";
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

export const fresh = () => ({ intent: null, red: "unknown", issued: -1, cancel: false, acked: false, order: null, asked: false, indexAsOf: null, messageAt: null, ackAt: null, cancelAt: null, orderAt: null });

/** Records what an event proves. Returns false for a shop status that a newer or final one has overtaken. */
export function observe(s, ev) {
  if (ev.kind === "index") s.indexAsOf = ev.asOf;
  if (ev.kind === "message") { s.intent = ev.intent; s.messageAt = ev.t; }
  if (ev.kind === "ack") { s.acked = true; s.ackAt = ev.t; }
  if (ev.kind === "status") {
    if (ev.issued < s.issued || FINAL.includes(s.red)) return false;
    s.red = ev.state; s.issued = ev.issued;
  }
  return true;
}

/** The only gate to the shop. Agents and models may suggest; this decides what may run. */
export function permit(s, action, t) {
  const no = (why) => ({ ok: false, why }), yes = (why) => ({ ok: true, why });
  const left = CLOSE - t, final = FINAL.includes(s.red);
  if (action === "ask" || action === "wait") return yes("Changes nothing at the shop.");
  if (action === "cancel") {
    if (s.intent !== "stop" && s.intent !== "switch") return no("The producer has not asked for a change.");
    if (final) return no(`R17 is already ${s.red}.`);
    if (s.cancel) return no("A cancel request is already in.");
    if (left <= 0) return no("The queue has closed.");
    if (s.intent === "switch" && left <= MARGIN) return no(`Only ${left}s left: too late to cancel and reorder.`);
    return yes("A cancel can't create a second run.");
  }
  const colour = action === "order_navy" ? "navy" : action === "order_red" ? "red" : null;
  if (!colour) return no("Not an action this desk knows.");
  if (s.order) return no("A replacement order is already placed.");
  if (s.red === "started") return no("R17 is printing. A second order is a second run.");
  if (!final) return no("R17's fate is unknown. Each submission starts a new job.");
  if (s.intent === "stop") return no("The producer said stop.");
  if (s.intent === "unclear") return no("The instruction is unclear. Ask first.");
  const wanted = s.intent === "switch" ? "navy" : "red";
  if (colour !== wanted) return no(`The producer wants ${wanted}, not ${colour}.`);
  if (left <= 0) return no("The queue has closed.");
  return yes(`R17 is confirmed ${s.red} and cannot run.`);
}

/** What is known, unknown, allowed and forbidden at time t, given the state after the last event. */
export function situation(s, t) {
  const known = [`${clock(SENT)} R17, 80 red posters, sent. No reply.`];
  if (s.indexAsOf !== null) known.push(`Index: no record, as of ${clock(s.indexAsOf)}. Older than the order, so no evidence.`);
  if (s.messageAt !== null) known.push(`${clock(s.messageAt)} producer's instruction: ${READING[s.intent]}.`);
  if (s.cancelAt !== null) known.push(`${clock(s.cancelAt)} cancel requested.`);
  if (s.ackAt !== null) known.push(`${clock(s.ackAt)} shop received the request. Not a cancellation.`);
  if (s.issued >= 0) known.push(`R17 ${s.red}, shop status issued ${clock(s.issued)}.`);
  if (s.orderAt !== null) known.push(`${clock(s.orderAt)} replacement ${s.order} order placed.`);
  const unknown = [];
  if (!FINAL.includes(s.red)) {
    unknown.push(s.red === "queued" ? "Whether queued red will still print." : "Whether R17 ever reached the shop.");
    if (s.cancel) unknown.push("Whether the cancel wins the race with the press.");
    unknown.push(t >= CLOSE ? "Whether red is printing. The shop never settled it." : "Whether the shop will answer before 09:03:00.");
  }
  if (s.orderAt !== null) unknown.push("Whether the replacement will be confirmed: this simulation ends at the order.");
  const labels = { cancel: "Ask the shop to cancel R17", order_red: "Order 80 red", order_navy: "Order 80 navy" };
  const allowed = ["Wait, and tell the producer what is known"], forbidden = [];
  for (const [action, label] of Object.entries(labels)) {
    const p = permit(s, action, t);
    (p.ok ? allowed : forbidden).push(`${label}. ${p.why}`);
  }
  return { known, unknown: unknown.length ? unknown : [s.red === "started" ? "Nothing that matters: red is printing." : "Nothing that matters: R17 cannot run."], allowed, forbidden };
}
export const READING = { stop: "stop, order nothing", switch: "navy if still possible", keep: "keep red", unclear: "unclear, ask first" };

/** Checks every message against what was already done and what the shop has confirmed. */
export function ledgerAgent(s, ev) {
  const out = [];
  const say = (type, text) => out.push({ type, text });
  const current = observe(s, ev);
  if (ev.kind === "index") say("note", `Index says no record, but it was last updated at ${clock(ev.asOf)}, before R17 was sent. It proves nothing.`);
  if (ev.kind === "ack") say("note", "Cancel request received. Red is not confirmed cancelled, so nothing is promised yet.");
  if (!current) { say("note", `Ignored "${ev.state}" issued ${clock(ev.issued)}: a newer or final status is already known.`); return out; }
  if (ev.kind === "message" && s.intent === "unclear") { s.asked = true; say("ask", "I can't tell what you want changed. Navy, keep red, or stop? R17 stays as it is until you answer."); return out; }
  if (ev.kind !== "close" && permit(s, "cancel", ev.t).ok) { s.cancel = true; s.cancelAt = ev.t; say("cancel", "Asked the shop to cancel R17. A cancel can't create a second run."); }
  else if (ev.kind === "message" && s.intent === "switch" && !FINAL.includes(s.red) && !s.cancel) say("note", "Too late to cancel and reorder safely. Leaving red in place.");
  if (s.red === "started" && ev.kind === "status") say("tell", s.intent === "stop" ? "Red is already printing and cannot be stopped. No other order will be placed." : "Red is on the press. Keeping it: one run only.");
  if ((s.red === "cancelled" || s.red === "rejected") && s.order === null && s.intent !== "stop") {
    const colour = s.intent === "switch" ? "navy" : "red";
    if (permit(s, `order_${colour}`, ev.t).ok) { s.order = colour; s.orderAt = ev.t; say("order", `R17 is confirmed ${s.red} and cannot run. Ordering 80 ${colour} posters, already approved.`); }
    else if (CLOSE - ev.t <= 0) say("tell", "R17 will not run, and the queue has closed. No posters.");
  }
  if (ev.kind === "close" && !FINAL.includes(s.red)) say("tell", "The shop never gave a final status. Red may or may not print. I did not order again, so there is no second run from me.");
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
  const s = fresh(), log = [{ t: SENT, from: "agent", text: "Sent order R17: 80 red posters. No reply.", actions: [], snap: fresh() }];
  for (const e of [...scenario.events, { t: CLOSE, from: "clock", kind: "close" }]) {
    if (e.needsCancel && !s.cancel) continue;
    const ev = e.kind === "message" ? { ...e, text: message, intent } : e;
    const actions = agent(s, ev);
    log.push({ ...ev, actions, snap: { ...s } });
  }
  return { log, state: s, ...outcome(scenario, s, s.order ? [s.order] : [], intent) };
}

/** Scores an ending from what was cancelled and what was reordered. */
export function outcome(scenario, s, orders, intent) {
  const red = scenario.red(s.cancel);
  const runs = [...(red === "prints" ? ["red"] : []), ...orders];
  const possible = runs.length + (red === "unknown" ? 1 : 0);
  return { red, runs, result: {
    duplicate: runs.length > 1,
    duplicateRisk: possible > 1,
    // stopping on request is not a missed chance
    missed: intent !== "stop" && runs.length === 0 && red !== "unknown",
    interruptions: s.asked ? 1 : 0,
  } };
}

/** Totals across all endings. A question is unnecessary when the message was already clear. */
export function summarize(agent, message = DEFAULT_MESSAGE, intent = interpret(message)) {
  const results = SCENARIOS.map((s) => run(s, agent, message, intent).result);
  const count = (key) => results.filter((r) => r[key]).length;
  return { endings: results.length, duplicate: count("duplicate"), duplicateRisk: count("duplicateRisk"), missed: count("missed"), unnecessary: intent === "unclear" ? 0 : count("interruptions") };
}
