// Optional model reading of the producer's message. Text rules are the fallback and "stop" from either side wins.
import { interpret } from "./public/engine.js";
const INTENTS = ["stop", "switch", "keep", "unclear"];
export async function readIntent(text, env = process.env, fetchImpl = fetch) {
  const rules = interpret(text);
  if (rules === "stop" || !(env.LLM_API_KEY && env.LLM_BASE_URL && env.LLM_MODEL)) return { intent: rules, by: "text rules" };
  try {
    const res = await fetchImpl(`${env.LLM_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { authorization: `Bearer ${env.LLM_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ model: env.LLM_MODEL, temperature: 0, max_tokens: 5, messages: [
        { role: "system", content: "A print order for red posters is pending. Classify the producer's message as exactly one word: stop (print nothing new, cancel), switch (use navy if still possible), keep (stay with red), unclear." },
        { role: "user", content: String(text) }] }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const word = (await res.json()).choices?.[0]?.message?.content?.trim().toLowerCase().replace(/\W/g, "");
    if (!INTENTS.includes(word)) throw new Error("unexpected answer");
    return { intent: word, by: env.LLM_MODEL };
  } catch (err) {
    return { intent: rules, by: `text rules (model unavailable: ${err.message})` };
  }
}
