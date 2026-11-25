---
name: release-and-report
description: Use at the end of every task, before committing. Runs the checks, updates docs and the backlog, and fills the session report.
---

# Release and report

## Steps
1. Run `npm run verify`. Fix every failure; never skip or delete a test to make it pass.
2. If a bundle budget fails, stop and ask the owner (Section 11).
3. Update the docs the change affects: `docs/DECISIONS.md` (new packages, deviations, spike results), `docs/GLOSSARY.md` (new terms), `docs/SETUP.md` (new commands or placeholders).
4. Edited `docs/BUILD_PLAN.md`? Run `npm run spec:split`.
5. Mark the card done in `docs/BACKLOG.md`; add follow-up cards for anything deferred.
6. Fill `docs/templates/session-report.md` in your final message.
7. Commit with the card ID first, for example `P3-T02 Orders list with segments`.
8. Pushing to `main` deploys through GitHub Actions; confirm the workflow passed.

## Do
- List every assumption you made, in plain English.
- Name the manual checks the owner must do, on which device, in which color scheme.

## Don't
- Claim something works without a test or a check you ran.
- Leave temporary files or commented-out code behind.

## Checklist
- [ ] `npm run verify` passes
- [ ] Docs and backlog updated
- [ ] Session report filled
- [ ] Commit message starts with the card ID

## Worked example
After P1-T06 (Connect screen): `verify` passed; `DECISIONS.md` recorded the `@mantine/store` exception (D-018); the backlog moved P1-T06 to Done and listed P1-T07; the report asked the owner to connect a test shop on their iPhone in light and dark mode.
