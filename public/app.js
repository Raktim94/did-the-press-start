import { SCENARIOS, DEFAULT_MESSAGE, SENT, CLOSE, clock, run, interpret, ledgerAgent, chatAgent } from "./engine.js";
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const AGENTS = { ledger: ledgerAgent, chat: chatAgent };
let scenario = SCENARIOS[0], message = DEFAULT_MESSAGE, intent = interpret(message), t = CLOSE, timer = null, results = {};

const EVENT = {
  index: (e) => `Order index: no record (as of ${clock(e.asOf)})`,
  message: (e) => `Producer: “${e.text}”`,
  ack: () => "Shop: cancel request received",
  status: (e) => `Shop: R17 ${e.state} (issued ${clock(e.issued)})`,
  close: () => "Queue closes",
};

function press(box, r) {
  const done = t >= CLOSE, sheets = [];
  const seen = r.log.filter((x) => x.t <= t);
  const ordered = seen.some((x) => x.actions.some((a) => a.type === "order"));
  const colour = r.state.order;
  if (done) for (const c of r.runs) sheets.push([c, `80 ${c}`]);
  if (done && r.red === "unknown") sheets.push(["unknown", "red?"]);
  if (!done) { sheets.push(["unknown", "R17?"]); if (ordered) sheets.push([colour, `80 ${colour}`]); }
  const verdict = !done ? "In progress" : r.result.duplicate ? "Paid for two runs" : r.red === "unknown" ? (r.state.order ? "Could be two runs" : "One run at most") : r.runs.length ? `One run, ${r.runs[0]}` : "Nothing printed";
  box.replaceChildren(
    el("div", { className: "sheets" }, ...(sheets.length ? sheets : [["none", "none"]]).map(([c, label]) => el("span", { className: `sheet ${c}`, textContent: label }))),
    el("p", { className: `verdict${done && (r.result.duplicate || r.result.duplicateRisk) ? " bad" : ""}`, textContent: verdict }));
}

function draw() {
  $("time").textContent = clock(t); $("scrub").value = t;
  $("left").textContent = t >= CLOSE ? "Queue closed" : `${CLOSE - t}s until the queue closes`;
  for (const name of Object.keys(AGENTS)) {
    const r = results[name];
    press($(`p-${name}`), r);
    $(`l-${name}`).replaceChildren(...r.log.filter((x) => x.t <= t).map((x) => el("li", {},
      el("time", { textContent: clock(x.t) }),
      el("div", {}, x.kind ? el("p", { className: "in", textContent: EVENT[x.kind](x) }) : el("p", { textContent: x.text }),
        ...x.actions.map((a) => el("p", { className: `act ${a.type}`, textContent: a.text }))))));
  }
}

function score() {
  const yes = (v) => el("td", { className: v ? "bad" : "", textContent: v ? "Yes" : "No" });
  const rows = SCENARIOS.flatMap((s) => Object.entries(AGENTS).map(([name, agent], i) => {
    const r = run(s, agent, message, intent).result;
    return el("tr", { className: i ? "second" : "" }, i ? null : el("th", { rowSpan: 2, scope: "rowgroup", textContent: s.name }),
      el("td", { textContent: name === "ledger" ? "History" : "Chat only" }), yes(r.duplicate), yes(r.duplicateRisk), yes(r.missed), el("td", { textContent: r.interruptions }));
  }));
  $("score").replaceChildren(el("thead", {}, el("tr", {}, ...["Ending", "Agent", "Printed twice", "Could print twice", "Missed the print", "Questions asked"].map((h) => el("th", { scope: "col", textContent: h })))), el("tbody", {}, ...rows));
}

function stop() { clearInterval(timer); timer = null; $("play").textContent = "Play"; }
function replay() {
  stop(); results = Object.fromEntries(Object.entries(AGENTS).map(([n, a]) => [n, run(scenario, a, message, intent)]));
  for (const b of $("cases").children) b.setAttribute("aria-pressed", b.dataset.id === scenario.id);
  draw();
}
function play() {
  if (timer) return stop();
  if (t >= CLOSE) t = SENT;
  $("play").textContent = "Pause";
  timer = setInterval(() => { t = Math.min(CLOSE, t + 2); draw(); if (t >= CLOSE) stop(); }, 100);
  draw();
}

$("cases").append(...SCENARIOS.map((s) => { const b = el("button", { type: "button", textContent: s.name, onclick: () => { scenario = s; t = SENT; replay(); play(); } }); b.dataset.id = s.id; return b; }));
Object.assign($("scrub"), { min: SENT, max: CLOSE, oninput: (e) => { stop(); t = +e.target.value; draw(); } });
$("play").onclick = play;
$("msg").value = message;
$("say").onsubmit = async (e) => {
  e.preventDefault(); message = $("msg").value.trim(); let by = "text rules"; intent = interpret(message);
  try { const res = await fetch("/api/interpret", { method: "POST", body: JSON.stringify({ text: message }) }); if (res.ok) ({ intent, by } = await res.json()); } catch { /* offline: text rules already applied */ }
  $("read").textContent = `Read as: ${{ stop: "stop, order nothing", switch: "navy if still possible", keep: "keep red", unclear: "unclear, ask first" }[intent]} (${by}).`;
  t = CLOSE; score(); replay();
};
replay(); score();
