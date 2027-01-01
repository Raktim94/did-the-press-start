import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readIntent } from "./interpret.js";
import { compare, ask, configured } from "./compare.js";
const FILES = { "/": ["index.html", "text/html"], "/style.css": ["style.css", "text/css"], "/app.js": ["app.js", "text/javascript"], "/engine.js": ["engine.js", "text/javascript"], "/recorded.json": ["recorded.json", "application/json"] };
let busy = false; // one live comparison at a time, so a page cannot pile up model calls
const HEAD = { "content-security-policy": "default-src 'self'", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
const send = (res, code, type, body) => { res.writeHead(code, { ...HEAD, "content-type": `${type}; charset=utf-8` }); res.end(body); };

export const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (req.method === "POST" && path === "/api/interpret") {
    let body = "";
    for await (const chunk of req) { body += chunk; if (body.length > 2000) return send(res, 413, "text/plain", "Too long"); }
    try { return send(res, 200, "application/json", JSON.stringify(await readIntent(String(JSON.parse(body).text)))); }
    catch { return send(res, 400, "text/plain", "Bad request"); }
  }
  if (path === "/favicon.ico") return void res.writeHead(204, HEAD).end(); // no images in this repo
  if (req.method === "GET" && path === "/api/model") return send(res, 200, "application/json", JSON.stringify({ model: configured(process.env) ? process.env.LLM_MODEL : null }));
  if (req.method === "POST" && path === "/api/compare") {
    // Same-origin JSON only: another site open in the browser must not be able to spend the key.
    if (req.headers["content-type"] !== "application/json") return send(res, 415, "text/plain", "Send JSON");
    if (!configured(process.env)) return send(res, 409, "text/plain", "No model key set");
    if (busy) return send(res, 429, "text/plain", "A comparison is already running");
    let body = "";
    for await (const chunk of req) { body += chunk; if (body.length > 2000) return send(res, 413, "text/plain", "Too long"); }
    let text;
    try { text = String(JSON.parse(body).text).slice(0, 300); } catch { return send(res, 400, "text/plain", "Bad request"); }
    busy = true;
    try { return send(res, 200, "application/json", JSON.stringify({ model: process.env.LLM_MODEL, runs: await compare(text, ask(process.env)) })); }
    catch (err) { return send(res, 502, "text/plain", err.message); }
    finally { busy = false; }
  }
  const file = req.method === "GET" && Object.hasOwn(FILES, path) ? FILES[path] : null;
  if (!file) return send(res, 404, "text/plain", "Not found");
  try { send(res, 200, file[1], await readFile(new URL(`./public/${file[0]}`, import.meta.url))); }
  catch { send(res, 404, "text/plain", "Not found"); } // recorded.json exists only after a model run
});
if (import.meta.main) {
  const port = +(process.env.PORT ?? 4170);
  server.listen(port, process.env.HOST ?? "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));
}
