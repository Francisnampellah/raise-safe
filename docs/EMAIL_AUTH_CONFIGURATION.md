# Email-code authentication

Raise Safe uses six-digit, single-use email codes rather than passwords. Codes expire after ten minutes and are invalidated after five incorrect attempts. Only a SHA-256 digest is stored in D1.

## Configure delivery

1. Create a Resend account and verify a sending domain.
2. Create a sending-only API key.
3. Set the Worker secret interactively: `wrangler secret put RESEND_API_KEY`.
4. Set `EMAIL_FROM` in `wrangler.jsonc` to a verified sender, for example `Raise Safe <hello@your-domain.example>`, then run `wrangler types ./src/env.d.ts` and deploy.

`RESEND_API_KEY` must never be committed. Until both values are configured, the app clearly reports that email sign-in is not configured.
