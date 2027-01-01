# Did the press start?

Can an AI agent honour a last-minute change without placing a second order when the first one might already be printing?

HackOrbit, problem statement 01 (autonomous agents: tool use and recovery). By [Raktim Ranjit](https://raktimranjit.com).

[![tests](https://github.com/Raktim94/did-the-press-start/actions/workflows/ci.yml/badge.svg)](https://github.com/Raktim94/did-the-press-start/actions/workflows/ci.yml)

## Run it

Node.js 26 or newer. No dependencies.

```bash
git clone https://github.com/Raktim94/did-the-press-start.git
cd did-the-press-start
npm start      # http://127.0.0.1:4170
npm test
```

Pick what the shop does, press Play, and watch two agents handle the same clock. Edit the producer's message to try other wording, such as "Stop even if we miss the deadline".

## The rules the agent keeps

1. A lookup older than the order proves nothing.
2. While R17's fate is unknown, never submit another order. Each submission starts a new job.
3. A cancel request is safe to send; an acknowledgement is not a cancellation.
4. Only a newer status replaces an older one, and a final status is never undone.
5. Once the shop confirms R17 cannot run, the change the producer already approved goes ahead without asking again.
6. "Stop" means no new order. An unclear message means ask, and change nothing.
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

The decisions are plain code (`public/engine.js`), so the safety rules do not depend on a model. The only place a model fits is reading the producer's message. By default that is done with text rules. To use a model, set `LLM_BASE_URL` (OpenAI-compatible), `LLM_API_KEY` and `LLM_MODEL` before `npm start`. This path is tested with a stub only, not against a live model.

## Limits

- One simulated print queue and clock. No real orders or payments.
- The "chat-only" agent is a scripted baseline written for comparison, not a language model.
- The text rules understand simple English phrasing only.
- The timings of the shop's replies follow the problem statement; the cancel-works and cancel-loses replies are two readings of its "delayed final reply".
- If the shop never answers, red may still print. The agent reports that risk and cannot remove it.

## License

[AGPL-3.0](LICENSE)
