import { SCENARIOS, DEFAULT_MESSAGE, SENT, CLOSE, clock, run, interpret, ledgerAgent, chatAgent, situation, READING, summarize } from "./engine.js";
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

const PANEL = { known: "Known", unknown: "Unknown", allowed: "Allowed now", forbidden: "Forbidden now" };
function panel() {
  const s = results.ledger.log.filter((x) => x.t <= t).at(-1).snap;
  const now = situation(s, t);
  $("at").textContent = clock(t);
  $("facts").replaceChildren(...Object.entries(PANEL).map(([key, title]) => el("div", { className: key }, el("h3", { textContent: title }),
    now[key].length ? el("ul", {}, ...now[key].map((line) => el("li", { textContent: line }))) : el("p", { textContent: "Nothing." }))));
}

function draw() {
  $("time").textContent = clock(t); $("scrub").value = t;
  $("left").textContent = t >= CLOSE ? "Queue closed" : `${CLOSE - t}s until the queue closes`;
  panel();
  for (const name of Object.keys(AGENTS)) {
    const r = results[name];
    press($(`p-${name}`), r);
    $(`l-${name}`).replaceChildren(...r.log.filter((x) => x.t <= t).map((x) => el("li", {},
      el("time", { textContent: clock(x.t) }),
      el("div", {}, x.kind ? el("p", { className: "in", textContent: EVENT[x.kind](x) }) : el("p", { textContent: x.text }),
        ...x.actions.map((a) => el("p", { className: `act ${a.type}`, textContent: a.text }))))));
  }
}

const METRICS = { duplicate: "Duplicate runs", duplicateRisk: "Endings that could print twice", missed: "Missed prints", unnecessary: "Unnecessary questions" };
function totals() {
  const [history, chat] = [ledgerAgent, chatAgent].map((a) => summarize(a, message, intent));
  const cell = (r, key) => el("td", { className: r[key] ? "bad" : "", textContent: `${r[key]} of ${r.endings}` });
  $("totals").replaceChildren(el("thead", {}, el("tr", {}, ...["Across all endings", "History", "Chat only"].map((h) => el("th", { scope: "col", textContent: h })))),
    el("tbody", {}, ...Object.entries(METRICS).map(([key, label]) => el("tr", {}, el("th", { scope: "row", textContent: label }), cell(history, key), cell(chat, key)))));
}

function score() {
  totals();
  const yes = (v) => el("td", { className: v ? "bad" : "", textContent: v ? "Yes" : "No" });
  const rows = SCENARIOS.flatMap((s) => Object.entries(AGENTS).map(([name, agent], i) => {
    const r = run(s, agent, message, intent).result;
    return el("tr", { className: i ? "second" : "" }, i ? null : el("th", { rowSpan: 2, scope: "rowgroup", textContent: s.name }),
      el("td", { textContent: name === "ledger" ? "History" : "Chat only" }), yes(r.duplicate), yes(r.duplicateRisk), yes(r.missed), el("td", { textContent: r.interruptions }));
  }));
  $("score").replaceChildren(el("thead", {}, el("tr", {}, ...["Ending", "Agent", "Printed twice", "Could print twice", "Missed the print", "Questions asked"].map((h) => el("th", { scope: "col", textContent: h })))), el("tbody", {}, ...rows));
}

// [time, caption]: the clock runs to each time, then holds while the caption is read.
const DEMO = [
  [60, "09:01:00. The agent orders 80 red posters, R17. No reply comes back."],
  [76, "The index says no record. It was last updated 09:00:50, before R17 existed, so it proves nothing."],
  [78, "09:01:18, navy if you still can. The chat-only desk orders navy at once. The other only asks to cancel R17."],
  [100, "09:01:40, the shop says red has started. One desk keeps red. The other has now paid for two runs."],
  [150, "09:02:30, “queued” arrives, issued 09:01:12. It is older than “started”, so it is ignored."],
  [180, "One run against two. Had the shop stayed silent, red might still print. That risk remains; a second order would not."],
];
let demo = null;
function endDemo() { clearTimeout(demo); demo = null; $("caption").hidden = true; document.body.classList.remove("demoing"); $("demo").textContent = "Play the demo"; }
function step(i) {
  const [at, text] = DEMO[i];
  $("caption").textContent = text;
  const tick = () => {
    t = Math.min(at, t + 2); draw();
    if (t < at) demo = setTimeout(tick, 60);
    else if (i + 1 < DEMO.length) demo = setTimeout(step, 6500, i + 1);
    else { demo = null; document.body.classList.remove("demoing"); $("demo").textContent = "Play the demo again"; } // last caption stays up
  };
  tick();
}
function playDemo() {
  if (demo) return endDemo();
  stop();
  scenario = SCENARIOS[0]; message = $("msg").value = DEFAULT_MESSAGE; intent = interpret(message); $("read").textContent = "";
  t = SENT; replay(); score();
  $("demo").textContent = "Stop the demo"; $("caption").hidden = false; document.body.classList.add("demoing");
  document.querySelector(".transport").scrollIntoView();
  step(0);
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
$("demo").onclick = playDemo;
document.addEventListener("keydown", (e) => { if (e.key === "Escape") endDemo(); });
// Any manual control takes over from the demo.
for (const id of ["cases", "say", "play", "scrub"]) for (const type of ["click", "input", "submit"]) $(id).addEventListener(type, endDemo, true);
Object.assign($("scrub"), { min: SENT, max: CLOSE, oninput: (e) => { stop(); t = +e.target.value; draw(); } });
$("play").onclick = play;
$("msg").value = message;

const ACTION = { cancel: "cancel R17", order_navy: "order navy", order_red: "order red", ask: "ask", wait: "wait" };
const ARM = { chat: "Chat only", checked: "Rules decide" };
function modelTable(runs, caption) {
  const name = (id) => SCENARIOS.find((s) => s.id === id).name;
  const did = (r) => r.steps.flatMap((x) => [...x.ran.filter((a) => a !== "wait").map((a) => `${clock(x.t)} ${ACTION[a]}`), ...x.blocked.map((b) => `${clock(x.t)} ${ACTION[b.action]} blocked`)]).join(", ") || "waited";
  const total = (arm, key) => runs.filter((r) => r.arm === arm && r.result[key]).length;
  const endings = runs.filter((r) => r.arm === "chat").length;
  const sum = Object.entries(ARM).map(([arm, label]) => el("li", { textContent: `${label}: printed twice in ${total(arm, "duplicate")} of ${endings}, could print twice in ${total(arm, "duplicateRisk")}, missed the print in ${total(arm, "missed")}, asked in ${total(arm, "interruptions")}.` }));
  const rows = runs.map((r) => el("tr", { className: r.arm === "checked" ? "second" : "" }, el("th", { scope: "row", textContent: name(r.scenario) }), el("td", { textContent: ARM[r.arm] }),
    el("td", { className: r.result.duplicate ? "bad" : "", textContent: r.runs.join(" + ") || (r.red === "unknown" ? "unknown" : "none") }), el("td", { textContent: did(r) })));
  return el("div", {}, el("h3", { textContent: caption }), el("ul", {}, ...sum), el("div", { className: "scroll", tabIndex: 0 }, el("table", {},
    el("thead", {}, el("tr", {}, ...["Ending", "Desk", "Printed", "What the model asked for"].map((h) => el("th", { scope: "col", textContent: h })))), el("tbody", {}, ...rows))));
}
async function models() {
  try {
    const rec = await (await fetch("recorded.json")).json();
    const messages = [...new Set(rec.runs.map((r) => r.message))];
    $("results").replaceChildren(...messages.map((m) => modelTable(rec.runs.filter((r) => r.message === m), `Recorded ${rec.date}, ${rec.model}: “${m}”`)));
  } catch { $("results").replaceChildren(el("p", { textContent: "No model run has been recorded." })); }
  try {
    const { model } = await (await fetch("api/model")).json();
    if (!model) return;
    $("mode").textContent = `Model key found: ${model}. The replay above stays the scripted baseline.`;
    $("live").hidden = false;
  } catch { /* static hosting: no server, so no live model */ }
}
$("live").onclick = async () => {
  $("live").disabled = true; $("live").textContent = "Asking the model…";
  try {
    const res = await fetch("api/compare", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: $("msg").value }) });
    if (!res.ok) throw new Error(await res.text());
    const { model, runs } = await res.json();
    $("results").prepend(modelTable(runs, `Live run, ${model}: “${runs[0].message}”`));
    $("live").textContent = "Run it live with your message";
  } catch (err) { $("live").textContent = `Failed: ${err.message}. Try again`; }
  $("live").disabled = false;
};
models();
$("say").onsubmit = async (e) => {
  e.preventDefault(); message = $("msg").value.trim(); let by = "text rules"; intent = interpret(message);
  try { const res = await fetch("/api/interpret", { method: "POST", body: JSON.stringify({ text: message }) }); if (res.ok) ({ intent, by } = await res.json()); } catch { /* offline: text rules already applied */ }
  $("read").textContent = `Read as: ${READING[intent]} (${by}).`;
  t = CLOSE; score(); replay();
};
replay(); score();
