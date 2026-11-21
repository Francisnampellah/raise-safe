# Conversational AI configuration

Raise Safe asks a **model router** for a task, never for a model. The router (`apps/api/src/features/ai/router.ts`) decides which model answers, how long to wait, how often to retry and what to fall back to. Provider and model selection are server-side only; the Expo client never receives credentials, provider names, or model names.

## Provider: OpenAI

`AI_PROVIDER=openai`. The Worker calls the OpenAI Chat Completions API (`apps/api/src/features/ai/openai.ts`), sending the key in the `Authorization` header so it never appears in a URL or log.

### Tasks and proposed models

| Task | What it does | Proposed model | Wait | Retries |
| --- | --- | --- | --- | --- |
| `coach` | The reply the parent reads, with tools | `gpt-5-mini` | 25 s | 1 |
| `screener` | Reads each message for danger and facts to save; fails open | `gpt-5-nano` | 12 s | 0 |
| `plan` | Writes today's plan as strict JSON | `gpt-5-mini` | 30 s | 1 |
| `summarizer` | Folds old chat into private notes, after the response is sent | `gpt-5-nano` | 20 s | 0 |

**The model names are proposals for the owner to confirm.** Set them in `wrangler.jsonc` `vars` or as variables.

Per-task overrides, all optional (`<TASK>` is `COACH`, `SCREENER`, `PLAN` or `SUMMARIZER`):

- `AI_<TASK>_MODEL`: the model.
- `AI_<TASK>_FALLBACK_MODEL`: a second OpenAI model tried once if the first fails.
- `AI_<TASK>_TEMPERATURE`: sent only when set, because some models accept only their default.
- `AI_<TASK>_TIMEOUT_MS` (2000 to 60000) and `AI_<TASK>_RETRIES` (0 to 3).

### Retry rules

A request is tried again only for HTTP 408, 409, 429 and 5xx, and for timeouts and network errors, with a short back-off. Errors such as 400, 401, 403 and 404 mean something is misconfigured and are not retried. A refusal or an empty answer counts as a failure and moves on to the next provider in the chain.

### Setting the key

- **Production:** `cd apps/api && pnpm exec wrangler secret put OPENAI_API_KEY`, then paste the key at the prompt.
- **Local development:** copy `apps/api/.dev.vars.example` to `apps/api/.dev.vars` and set `OPENAI_API_KEY`. `.dev.vars` is git-ignored.

Never put the key in `wrangler.jsonc`, the mobile app, conversation records, or source control.

## Structured output

The plan writer uses a strict JSON schema (`PLAN_SCHEMA` in `features/guidance/engine.ts`). The screener asks for a JSON object and its result is validated in code (`screen.ts`) before anything is saved.

## Fallbacks and delayed messages

For each task the chain is: the task's model, then its optional `AI_<TASK>_FALLBACK_MODEL`. There is no other model. The Cloudflare Workers AI backup was removed because that service is being retired.

When the coach cannot be reached after retries and fallbacks, the parent's message is **kept and queued**, not answered with a fixed template. The app shows that the coach is unavailable, and the message is answered automatically when the model is back (see Sheet 06 of the Atlas). Without `OPENAI_API_KEY` the router is "not configured", so chats queue and nothing is saved from them. The API logs a warning when that happens.

## What is sent to the model

To reply like a person who is listening, each request carries:

- the parent's current message and up to the last 12 messages of the conversation;
- the child's **first name**, age, interests, challenges and goals;
- up to 8 saved memories chosen by relevance, the last 3 activity feedback entries (including notes) and the latest weekly check-in.

It never includes the parent's email, account identifiers or authentication data. Messages flagged by the keyword check are answered by a fixed safety reply and are not sent to the model. A message caught by the AI screener was already sent, and the reply says so. The mobile app tells parents this in the Coach empty state and the privacy card on the Profile tab. The system prompt is in `responder.ts` (`SYSTEM_PROMPT`).

Check OpenAI's data-use terms for the plan your key is on before launch: API data and consumer product data are treated differently, and retention settings differ by account.
