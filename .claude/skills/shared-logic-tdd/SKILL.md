---
name: shared-logic-tdd
description: Use when changing availability, totals, aggregation or theme generation in src/logic/, the pure TypeScript shared by the browser and the shop script.
---

# Shared logic, test first

`src/logic/` runs in the browser **and** inside Apps Script (bundled by `npm run build:script`). It must be pure TypeScript: no DOM, no React, no Mantine, no `fetch`, no storage, no `Date.now()` (take a `now` argument).

## Steps
1. Read the spec for the area (see `docs/spec/README.md`); the Section 9.5 fixture is in `docs/spec/09-printing-and-reports.md`.
2. Write the failing Vitest case next to the code (`src/logic/NAME.test.ts`). Use the Section 9.5 fixture numbers when they apply.
3. Run `npx vitest run src/logic` and watch it fail for the right reason.
4. Write the smallest code that passes.
5. Run `npm run build:script` to confirm the script still bundles, then `npm run verify`.
6. Theme changes: run `npm run theme:default` and review the snapshot diff before accepting it.

## Do
- Money in integer cents. Format only in the UI.
- Validate inputs with Zod schemas from `contracts.ts`.
- Export small named functions; keep each one testable alone.

## Don't
- Import `react`, `@mantine/*`, `react-router`, `@tanstack/*` or `dayjs` (ESLint blocks it).
- Import `chromagentic` anywhere except `src/logic/theme.ts`.
- Hand-edit `src/theme/generated/` or update a snapshot without reading the diff.

## Template
```ts
import { describe, expect, it } from 'vitest';
import { lineTotal } from './totals';

describe('lineTotal', () => {
  it('multiplies quantity by unit price in cents', () => {
    expect(lineTotal({ qty: 3, unitPriceCents: 1250 })).toBe(3750);
  });
});
```

## Checklist
- [ ] Test written first and seen failing
- [ ] Integer cents, no floating-point money
- [ ] No DOM or framework imports (`npm run lint`)
- [ ] `npm run build:script` bundles
- [ ] `npm run verify` passes

## Worked example
Card: "Bake List groups variants case-insensitively." Add a test where lines `Flavor: Chocolate` (qty 1) and `flavor:  chocolate` (qty 2) for the same good total 3. It fails. Add `normalizeVariant()` (trim, collapse spaces, lowercase) and use it in the grouping key. The test passes; `build:script` still bundles; `verify` passes.
