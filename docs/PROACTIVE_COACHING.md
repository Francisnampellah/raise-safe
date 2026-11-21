# Proactive coaching (Phase 6)

The coach can start a conversation. Messages appear in the chat first, then a push says the coach wrote. The chat is the source of truth: a failed push loses nothing.

## What the coach starts

| Kind | When | What it says |
|---|---|---|
| `followup` | About 20 hours after a plan is made, once the plan has had time | Asks how the plan went. The reply is recorded as the outcome. |
| `checkin` | On the parent's weekly check-in day, from their chosen hour (the anchor) | Opens the weekly check-in: what went well, what was hard, what to try next, one question at a time. Saved once, at the end. |
| `topic` | About every 3 days (6 on the light rhythm) when nothing else is due | One topic to talk about with the child: an opening question and what to listen for. |

## Rules (`features/nudges/rules.ts`, pure and tested)

- Never more than one message in a day (minimum 20 hours apart).
- Only between 08:00 and 20:00 in the parent's time zone. The zone comes from their weekly-reminder setting, otherwise Africa/Dar_es_Salaam.
- Order of priority: follow-up, then the weekly check-in, then a topic.
- A follow-up that is more than 3 days overdue is dropped. A follow-up is also dropped if the parent already rated that plan.
- Back off: after 2 unanswered messages the gap between topics doubles. After 3 the coach stops until the parent writes again.
- A brand-new account hears nothing for its first 2 days.
- The parent chooses `normal`, `light` or `off` (Profile, or by asking the coach). `off` means the coach never starts a conversation.
- The same rules apply on every channel.

## How it runs

`runScheduledJobs` (every 5 minutes) calls `runNudges` after answering pending messages. For each eligible parent it decides, claims the slot, writes the message, stores it in the child's chat (source `nudge:<kind>`), and sends the push. A chat left idle is archived first so the message opens a fresh one; a chat is not treated as idle while it holds an unanswered coach-started message.

The message text is written by the `coach` model task in the parent's language. If the model is unavailable, follow-ups and check-ins use fixed English and Swahili wording, and topics come from the list in `compose.ts`. The model only words a topic; it never invents one.

While a coach-started conversation is open, the coach is told what it started (`nudgeGuidance` in `responder.ts`), so a reply is handled as that conversation: a plan outcome is recorded, a check-in is gathered and saved once. It stays open across several replies until the check-in is saved, the plan is rated, or it goes stale (24 hours; 2 hours for a topic).

## Push

- One Expo push token per device, in `push_tokens`. Registered from the app only after the parent turns notifications on; if they already allowed them, the device is re-registered quietly. Signing out removes the token.
- Delivery goes through the Expo push service from the scheduled job. A device the service reports as gone (`DeviceNotRegistered`) is disabled.
- The notification text is generic ("Your coach sent you a message."), in the parent's language. The coach message, which can mention a child, is never put on a lock screen.
- Email is secondary: the weekly check-in email is sent only to parents with no active push device.
- Tokens and message text are never logged.

## Data

- `push_tokens`, `nudges` (migration `0020_nudges_and_push.sql`).
- `nudges` records every coach-started message, which is how the rhythm and the back-off are worked out.

## Endpoints

- `POST /v1/notifications/push-token`, `DELETE /v1/notifications/push-token`
- `GET /v1/notifications/settings`, `PUT /v1/notifications/settings` (`rhythm`)

## Needs a new app build

Remote push needs a development or production build (it does not work in Expo Go on Android). The app gains `expo-notifications` and `expo-constants`; the `expo-notifications` plugin is in `app.json`. On Android, FCM credentials must be configured through EAS; on iOS, push must be enabled in EAS credentials.

## Open items

- The Swahili topic and fallback wording was written by Claude and needs a native speaker's review.
- Topics are a fixed list of ten. A specialist should review and extend it.
- The job evaluates up to 500 parents per run. Beyond that it needs paging.
