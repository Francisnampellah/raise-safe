# Conversational AI configuration

Raise Safe's conversation service uses a provider-neutral `ChatModelProvider` contract. Provider and model selection are server-side only; the Expo client never receives credentials, provider names, or model names.

## Current default: Google Gemini

`apps/api/wrangler.jsonc` sets `AI_PROVIDER=gemini` and `AI_MODEL=gemini-3.5-flash-lite`. The Worker calls the Gemini `generateContent` REST API, sending the key in the `x-goog-api-key` header so it never appears in a URL or log.

Change `AI_MODEL` to use another Gemini model (see https://ai.google.dev/gemini-api/docs/models). No code change is needed.

### Setting the key

- **Production:** `cd apps/api && pnpm exec wrangler secret put GEMINI_API_KEY`, then paste the key at the prompt.
- **Local development:** copy `apps/api/.dev.vars.example` to `apps/api/.dev.vars` and set `GEMINI_API_KEY`. `.dev.vars` is git-ignored.

Never put the key in `wrangler.jsonc`, the mobile app, conversation records, or source control.

## Fallbacks

The API never fails a conversation because of the model:

1. `AI_PROVIDER=gemini` with no `GEMINI_API_KEY` set uses the built-in Cloudflare Workers AI model (`@cf/meta/llama-3.2-1b-instruct`).
2. If Gemini errors, times out (10 s), hits its quota, blocks the prompt, or returns nothing, the API returns the deterministic guidance reply built from the saved profile.

To go back to Workers AI only, set `AI_PROVIDER=cloudflare-workers-ai` and `AI_MODEL=@cf/meta/llama-3.2-1b-instruct`.

## Adding another provider

Create an adapter that implements `ChatModelProvider` in `apps/api/src/features/conversation/responder.ts`, then select it from `createConfiguredProvider` using `AI_PROVIDER` and `AI_MODEL`. Store any provider credential as a Worker secret.

## What is sent to the model

The normalized request contains only a broad request category, developmental stage, and bounded child-profile fields. It excludes names, account/contact information, parent message text, and activity reflection notes. Conversation persistence and the mobile UI remain provider-neutral.

Check Google's data-use terms for the plan your key is on: free-tier Gemini API usage may be used by Google to improve its products, while paid usage is not.
