import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readIntent } from "./interpret.js";
const FILES = { "/": ["index.html", "text/html"], "/style.css": ["style.css", "text/css"], "/app.js": ["app.js", "text/javascript"], "/engine.js": ["engine.js", "text/javascript"] };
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
  const file = req.method === "GET" && Object.hasOwn(FILES, path) ? FILES[path] : null;
  if (!file) return send(res, 404, "text/plain", "Not found");
  send(res, 200, file[1], await readFile(new URL(`./public/${file[0]}`, import.meta.url)));
});
if (import.meta.main) {
  const port = +(process.env.PORT ?? 4170);
  server.listen(port, process.env.HOST ?? "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));
}
