# Production readiness

## Built-in safeguards

- Passwordless sign-in codes are hashed, expire after 10 minutes, allow five attempts, and are rate-limited to one request per minute.
- Sessions are stored only in Expo Secure Store on the device and expire after 30 days.
- Every child, memory, feedback item, check-in, conversation, and support request is scoped to the authenticated parent account.
- Account deletion cascades to all saved family data.
- Urgent safety-language messages bypass the AI provider and show a fixed emergency boundary.
- The Worker returns generic failures to the app and logs only the error type for operational diagnosis.
- Worker observability is enabled at a 10% sample rate in `apps/api/wrangler.jsonc`.

## Release checklist

1. Run API and mobile TypeScript checks and API tests.
2. Apply any new D1 migrations remotely.
3. Run `wrangler deploy --dry-run`, then deploy.
4. Verify `/v1/health` and request a passwordless sign-in code using a real controlled inbox.
5. Confirm `nampellah.site` remains verified with the transactional email provider.
6. Rotate any API key that was exposed outside a secret manager and update the Worker secret interactively.
