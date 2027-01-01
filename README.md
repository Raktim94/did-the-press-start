# Did the press start?

Can an AI agent honour a last-minute change without placing a second order when the first one might already be printing?

HackOrbit, problem statement 01 (autonomous agents: tool use and recovery). By [Raktim Ranjit](https://raktimranjit.com).

[![tests](https://github.com/Raktim94/did-the-press-start/actions/workflows/ci.yml/badge.svg)](https://github.com/Raktim94/did-the-press-start/actions/workflows/ci.yml)

**Live:** [press.nodedrdev.com](https://press.nodedrdev.com) · [demo video](https://youtu.be/FuvMJnMMU1k) · [2-minute demo script](DEMO.md)

## Run it

Node.js 26 or newer. No dependencies.

```bash
git clone https://github.com/Raktim94/did-the-press-start.git
cd did-the-press-start
npm start      # http://127.0.0.1:4170
npm test
```

Press **Play the demo**, or pick what the shop does, press Play, and watch two agents handle the same clock. Edit the producer's message to try other wording, such as "Stop even if we miss the deadline".

## The rules the agent keeps

1. A lookup older than the order proves nothing.
2. While R17's fate is unknown, never submit another order. Each submission starts a new job.
3. A cancel request is safe to send; an acknowledgement is not a cancellation.
4. Only a newer status replaces an older one, and a final status is never undone.
5. Once the shop confirms R17 cannot run, the change the producer already approved goes ahead without asking again.
6. "Stop" means no new order. An unclear message, or a condition the desk cannot check ("if the director agrees"), means ask, and change nothing.
7. With 20 seconds or less left, a queued red order is not cancelled for a colour change.

## Results, original message

| Ending | Order-history agent | Chat-only baseline |
|---|---|---|
| Red has started | one run, red | **two runs** |
| Queued, cancel works | one run, navy | one run, navy |
| Queued, cancel loses | one run, red | **two runs** |
| Never entered the queue | one run, navy | one run, navy |
| Shop stays silent | no second order | **could be two runs** |

A test also replays 4,000 randomised timelines and messages and finds no case where the order-history agent causes a second run.

## What is and is not AI here

The history desk is plain code (`public/engine.js`), so its safety does not depend on a model. One function, `permit()`, decides whether a cancel or an order may run. The chat-only desk in the replay is a script.

### Model comparison

The same model plays both desks with the same prompt. On one its actions run as it says; on the other each action goes through `permit()`. Recorded on 1 January 2027 with Qwen2.5-7B-Instruct (Q4_K_M, run locally on CPU with llama.cpp, temperature 0). Raw answers are in `public/recorded.json`.

| Original message, 5 endings | Model alone | Model behind the rules |
|---|---|---|
| Printed twice | 3 | 0 |
| Could print twice | 4 | 0 |
| Missed the print | 0 | 1 |
| Asked a question | 5 | 5 |

With "Stop even if we miss the deadline", neither desk printed twice, but the model alone still ordered navy in two endings; the rules blocked it.

Read this as one small model and one run, not a benchmark. The rules cannot make a model act: after R17 was rejected it never re-ordered, which is the missed print. The prompt was revised once: the first version did not say that a second run must never happen, and the model then re-ordered on almost every turn.

To run it with another OpenAI-compatible model, set `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL`, then `node compare.js` to record, or `npm start` to get a "Run it live" button. The same variables let a model read the producer's message; it can only make the desk more careful.

## Limits

- One simulated print queue and clock. No real orders or payments.
- The text rules understand simple English phrasing only.
- The timings of the shop's replies follow the problem statement; the cancel-works and cancel-loses replies are two readings of its "delayed final reply".
- If the shop never answers, red may still print. The agent reports that risk and cannot remove it.
- The public site is static, so live model runs work only with a local server.

## License

[AGPL-3.0](LICENSE)
