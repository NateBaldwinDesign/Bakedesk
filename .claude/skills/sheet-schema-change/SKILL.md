---
name: sheet-schema-change
description: Use when adding, renaming or removing a tab, column or Settings key in the shop's Google Sheet, or changing setup() or a migration.
---

# Sheet schema change

The Sheet is the baker's own data, and they may edit it by hand. Changes must never lose or scramble it.

## Read first
`docs/spec/04-data-model.md` (tabs, columns, conventions) and `docs/spec/06-backend-api-contract-and-server.md` (helper layer, caching).

## Rules
1. Tab and column names live in one place: `src/logic/schema.ts` (card P2-T02). Never spell a header anywhere else.
2. Find columns by header name, never by position. Ignore unknown columns; the baker may add their own.
3. Validate every row on read with Zod. A bad cell gives a plain-English Log row, not a crash.
4. Dates are text `YYYY-MM-DD`, times `HH:MM`, money dollars with two decimals (compute in cents), booleans `TRUE`/`FALSE`.
5. Every write runs inside the script lock and goes through the helper layer (`readTable`, `appendRow`, `updateRow`).
6. Prefix cell values starting with `=`, `+`, `-` or `@` with an apostrophe.
7. `setup()` must be safe to run twice: add missing tabs, columns and Settings keys; never clear, reorder or rewrite existing ones.
8. Renames and removals need a migration that copies data forward (example: `brand_primary` to `accent_color`) and bumps `schema_version`.
9. Once the owner has run `switchShopToFirestore` (D-220), Firestore is the main copy and the Sheet is a backup rewritten every 10 minutes. Changes still go through `env.tabs` and `setup()`: new tabs, columns and Settings keys land in Firestore and reach the Sheet with the next export. Never write to `sheetTabs` directly for these tabs.
10. Never delete Sheet rows or columns, or Drive files, without asking the owner first (AGENTS.md).

## Tests
- In-memory `ShopEnv` Sheet: run `setup()` twice and compare; shuffle column order; add an unknown column; put a bad value in a cell.
- A header test that fails if `schema.ts` and `setup()` disagree.

## Finish
Update `tests/fixtures/seed.json` and the generated `DATA_MODEL.md` if they exist. Bump `SCRIPT_VERSION`, note the change in `CHANGELOG.md`, and tell the owner in the session report to paste the new script and redeploy.
