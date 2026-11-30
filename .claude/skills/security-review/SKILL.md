---
name: security-review
description: Use before finishing any change to sign-in, sessions, public shop actions, Sheet writes, file sharing, or anything that handles customer data.
---

# Security review

Run through this list before committing. Write the answers in the session report.

## Read first
`docs/spec/05-sign-in-one-shop-model.md` and the "Security standards" in `AGENTS.md`.

## Questions
1. **What can an anonymous caller do here?** List every public action touched. Each must work with no session and leak nothing extra.
2. Does any reply include the owner's email, session tokens or hashes, or a customer other than the one tied to a valid invoice token? It must not.
3. Is every payload parsed with Zod before use, with length caps (name 80, notes 1,000, address 200)?
4. Does the shop script recompute every price, date, status and quantity instead of trusting the browser?
5. Are new admin actions in `ADMIN_ACTIONS` (session checked first), not `PUBLIC_ACTIONS`?
6. Are Sheet and CSV values starting with `=`, `+`, `-` or `@` given an apostrophe?
7. Does the browser only call `https://script.google.com/macros/s/ID/exec` with a validated shop ID?
8. Are tokens random: sessions 256-bit (only the SHA-256 hash stored), invoice tokens at least 24 characters, never built from the order number?
9. Is text rendered by React (no `dangerouslySetInnerHTML` except `RecipePreview` after DOMPurify)?
10. Do Drive files keep the sharing in the `drive-and-docs-assets` skill?
11. Public form: honeypot, 3-second minimum, rate limits (1 per minute per contact, 60 per day)?
12. No secret in the code, and no new service that sees customer data.

## Tests
For each public action: a test that a missing or wrong token, an oversized field and a formula-looking value are all handled. For admin actions: a test that no session gives `UNAUTHORIZED`.

## Stop and ask
Changing how sign-in or sessions work, or anything in plan section 5, needs the owner's OK first.
