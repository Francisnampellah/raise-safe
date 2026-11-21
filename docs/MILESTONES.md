# Milestones (Phase 7)

A guide for conversation about early development. **Not a score and not a diagnosis.**

- The list lives in code: `apps/api/src/features/development/milestones.ts` (25 milestones, ages 0 to 6, four areas: social, language, thinking, movement). Wording is our own paraphrase of public CDC milestone checklists and WHO motor development guidance. English and Swahili. **Needs specialist review; the Swahili needs a native speaker.**
- What a parent says is stored in `milestone_records` (migration `0021_milestones.sql`): one row per child per milestone, status `achieved`, `not_yet` or `lost`, the latest word wins.
- Children are stored with an age in whole years, so checks use the youngest the child could be. A concern is never raised early.
- "Worth mentioning at the clinic" appears only when the parent said "not yet" well past the usual age, or that a skill was lost. The wording is always "worth mentioning to a clinic nurse or paediatrician", never "something is wrong".
- The coach is given the unanswered milestones near the child's age (`milestoneGuidance` in `responder.ts`). It may ask about at most one, naturally, and records what the parent says with the `record_milestone` tool. It must not guess, name a condition, rate or compare.
- The app's Growth tab shows the stage card, then a milestones card where the parent taps Yes, Not yet, or Used to, stopped.
- Endpoints: `GET /v1/children/:id/development` (now includes `milestones`), `PUT /v1/children/:id/milestones`.

Known limit: with several milestones in one message the coach sometimes records only one. A screener pass that backfills them is a possible follow-up.
