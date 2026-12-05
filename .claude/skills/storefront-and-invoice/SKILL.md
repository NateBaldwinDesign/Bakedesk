---
name: storefront-and-invoice
description: Use when building or changing the public customer pages, the storefront at #/ or the invoice at #/i/TOKEN, or their public shop actions.
---

# Storefront and invoice

Anyone on the internet can open these pages. They must be fast, safe and clear for customers.

## Read first
`docs/spec/10-storefront-invoices-payments-notifications-and.md`, plus `docs/spec/05-sign-in-one-shop-model.md` section 5.4 (abuse protection). Also the `mantine-ui` and `apps-script-endpoint` skills.

## Rules
1. Code lives in `src/storefront/` and `src/invoice/`. Never import from `src/admin/` (lint enforces this).
2. Chromagentic never loads here. Apply the ready-made `ShopTheme` the shop sends (`theming-and-color` skill).
3. Watch the bundle: run `npm run check:budget`. The storefront limit is 260 KB and the invoice limit 230 KB, both enforced (D-027, D-052, D-061, D-119, D-161); the storefront page is about 197 KB before the request form, so keep admin-only code (like `ModalsProvider`) out of shared files.
4. Prices and dates shown are estimates. Say so; the shop script recomputes everything on `order.submit`.
5. On a `CONFLICT` reply, refresh availability and keep everything the customer typed.
6. The cart lives in memory and `sessionStorage` (through `src/storage.ts` only).
7. Hide empty sections. Use the words in `docs/GLOSSARY.md`.
8. Unknown invoice tokens show a friendly not-found page in the default theme. Never hint whether a token is close to a real one.
9. The request form carries the abuse fields (hidden honeypot, elapsed time) and a short privacy note saying what is collected and why.
10. Copy is warm and short, written for customers, never for the baker or a developer.
12. The storefront page is made of full-width `Band`s (`src/storefront/Storefront.tsx`): backgrounds may fill the screen, content stays in the 72rem inner column and text in `classes.readable` (D-076). The request form and invoice stay a narrow column.
11. Each page has one h1 (`ScreenPlaceholder order={1}` or `Title order={1}`).

## Tests
Loading, empty shop, paused shop, error, offline, success, and very long names and notes, in light and dark mode and with a non-default accent.

## Owner checks
Order from a real iPhone in Safari; open the invoice link from a text message; try each payment link (Venmo, Cash App, PayPal) on the phone.
