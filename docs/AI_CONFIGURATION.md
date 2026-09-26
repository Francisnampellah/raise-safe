# Conversational AI configuration

Raise Safe's conversation service uses a provider-neutral `ChatModelProvider` contract. Provider and model selection are server-side only; the Expo client never receives credentials, provider names, or model names.

## Current default

`apps/api/wrangler.jsonc` sets `AI_PROVIDER=cloudflare-workers-ai` and `AI_MODEL=@cf/meta/llama-3.2-1b-instruct`. The Worker uses its native `AI` binding. No external credential is configured or stored in this repository.

Cloudflare Workers AI is available on the Workers Free plan within its daily allocation. If the account reaches that allocation, a model is unavailable, or inference fails, the API returns the existing deterministic guidance fallback instead of failing the conversation.

## Adding another provider later

Create an adapter that implements `ChatModelProvider` in `apps/api/src/features/conversation/responder.ts`, then select it from `createConfiguredProvider` using `AI_PROVIDER` and `AI_MODEL`. Store any future provider credential as a Worker secret, never in `wrangler.jsonc`, the mobile app, conversation records, or source control.

The normalized request contains only a broad request category, developmental stage, and bounded child-profile fields. It excludes names, account/contact information, parent message text, and activity reflection notes. Conversation persistence and the mobile UI remain provider-neutral.
