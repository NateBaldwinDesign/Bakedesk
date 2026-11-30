---
name: apps-script-endpoint
description: Use when adding or changing an action the shop script answers (apps-script/src/), or the request and response contract in src/logic/contracts.ts.
---

# Shop script endpoints

Every reply is an envelope: `{ ok: true, data, version, serverTime }` or `{ ok: false, error: { code, message }, version }`. Apps Script cannot set HTTP status codes, so errors are data. The script is the authority: recompute and validate every price, date, status and quantity it receives.

## Where things go
| Piece | File |
| --- | --- |
| Request and response Zod schemas | `src/logic/contracts.ts` |
| Handlers (no Google services) | `apps-script/src/Main.ts` (split into files per area as it grows) |
| Google services (`SpreadsheetApp`, `LockService` and so on) | `apps-script/src/Google.ts` only; ESLint blocks them elsewhere |
| What handlers need from Google | the `ShopEnv` interface, with in-memory versions in tests |
| Browser call | `callShop(shopId, action, { schema, payload })` in `src/api/client.ts` |

## Steps
1. Read `docs/spec/05-sign-in-multi-shop-model.md` and `docs/spec/06-backend-api-contract-and-server.md`.
2. Add the payload and data schemas to `contracts.ts`.
3. Write tests in `apps-script/src/Main.test.ts` against an in-memory `ShopEnv`: success, bad payload (`BAD_REQUEST`), not allowed (admin actions), and each business-rule error.
4. Add the handler to `PUBLIC_ACTIONS` only if anonymous customers need it; otherwise to the admin table (Phase 2) that checks the session first.
5. Writes: take `LockService` in the adapter, re-read inside the lock, then write; clear any cache the write affects.
6. Bump `SCRIPT_VERSION`; raise `MIN_SCRIPT_VERSION` in `src/config.ts` only if the app needs the new action.
7. `npm run build:script` (its test runs the real bundled `doPost`), then `npm run verify`.

## Do
- Parse every payload with Zod before using it; reply with a plain-English `message`.
- Throw `ShopError(code, message)` for expected failures.
- Prefix Sheet cell values starting with `=`, `+`, `-` or `@` with an apostrophe.

## Don't
- Trust totals, prices or statuses from the client.
- Return the owner's email, session data, or any customer except the one tied to a valid invoice token.
- Call Google services from `Main.ts`.

## Template
```ts
// contracts.ts
export const goodsListDataSchema = z.object({ goods: z.array(goodSchema) });
// Main.ts, in the right action table
'goods.list': (_payload, env) => ({ goods: env.goods().filter((good) => good.active) }),
```

## Checklist
- [ ] Schemas in `contracts.ts`
- [ ] Tests for success and each error code
- [ ] Public or admin decided on purpose ("what can an anonymous caller do here?")
- [ ] Lock and cache handled for writes
- [ ] `SCRIPT_VERSION` bumped
- [ ] `npm run build:script` and `npm run verify` pass

## Worked example
`ping` in `Main.ts`: public, no payload, returns `{ scriptVersion, shopName, setupComplete }`, checked by `pingDataSchema`. Tests cover the success reply and every rejection (bad JSON, no action, unknown action, inherited keys like `toString`).
