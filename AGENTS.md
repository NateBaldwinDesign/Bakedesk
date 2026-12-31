# AGENTS.md: BakeDesk

Read this whole file before every task. It is the only always-loaded rule file. `docs/BUILD_PLAN.md` is the full spec; read only the parts your task needs (see "Where to read" below).

## What this is
- BakeDesk is a free PWA for a home bakery: the home page `#/` is the customer storefront; the baker's admin is at `#/admin` behind Google sign-in. Orders offer payment immediately, stay Requests until verified fully paid, then become Open (D-184). It has an availability calendar, goods catalog, and two paid-only production reports (Open Orders sheet and Bake List).
- v1 serves one shop (D-019). The baker's data lives only in their own Google account: a Sheet, a Drive folder and an Apps Script web app (the **shop script**). Keep the shop ID a parameter so more shops can return later.
- The site is static on GitHub Pages and installs on iPhone from Safari. There is no shared server or database.
- Every color comes from Chromagentic. The baker picks one accent color (default rust red `#A4462A`) and the full light and dark theme is generated from it.
- The owner is a designer, not a full-time engineer: write plain English in docs, reports and UI copy.

## The $0 rule
Use only free tiers that need no credit card and only free open-source packages. Never add a paid service. If something seems to need payment, stop and ask.
Before recommending or adding any outside service, check that it is free for our exact use (for example, called from the shop script on Google's shared servers, at our volume), not just that it has a free tier. Cite the source (D-065).

## Stack
Vite 8 + React 19 + TypeScript (strict) · React Router (hash mode) · TanStack Query · Mantine 9 (core, hooks, form, dates, notifications, modals, store) · Leaflet (only `src/admin/settings/AreaMap.tsx`, D-268) · Chromagentic (Git submodule at `vendor/chromagentic`, imported as `chromagentic`) · Zod · `vite-plugin-pwa` · Vitest + React Testing Library · esbuild for the shop script · ESLint. Node 24.

Every package needs a row in `docs/DECISIONS.md` (`npm run check:deps` fails otherwise). Ask before adding one.

## Commands
| Command | Use |
| --- | --- |
| `npm run dev` | Local site |
| `npm run verify` | Everything CI runs. Must pass before you finish. |
| `npm test` / `npx vitest run PATH` | Tests (projects: `logic` in Node, `ui` in jsdom) |
| `npm run build:script` | Bundle the shop script to `dist-script/shop.gs` |
| `npm run theme:default` | Regenerate `src/theme/generated/defaultTheme.ts` |
| `npm run icons` | Redraw placeholder icons from the default theme |
| `npm run spec:split` | Refresh `docs/spec/` after editing `docs/BUILD_PLAN.md` |

Clone with `--recurse-submodules`, or run `git submodule update --init`.

## Layout
```
src/
  logic/          pure TypeScript shared with the shop script (contracts.ts, theme.ts, ...)
  api/            client.ts (the only fetch), shop.ts (shop link checks)
  theme/          mantineTheme.ts, shopTheme.ts, ShopThemeProvider.tsx, colorScheme.ts, generated/
  components/     shared UI built from Mantine parts
  admin/          the baker's app (shell, connect, orders, settings, ...)
  storefront/     public order page      invoice/  public invoice page
  pwa/            service worker update prompt
  storage.ts      the only localStorage access
  config.ts       public settings; SHOP_ID and GOOGLE_CLIENT_ID from GitHub variables
apps-script/src/  Main.ts (handlers, no Google), Google.ts (the only Google services)
tools/            build and check scripts, run with tsx
tests/            setup.ts, renderWithProviders.tsx
docs/             BUILD_PLAN.md, spec/, DECISIONS.md, BACKLOG.md, GLOSSARY.md, SETUP.md, templates/
```

## Architecture and import rules (ESLint enforces these)
- `src/logic/` and `apps-script/src/` import nothing from React, Mantine, React Router, TanStack or dayjs, and never touch the DOM. Pass `now` in; don't call `Date.now()`.
- `chromagentic` and `colorjs.io` are imported only by `src/logic/theme.ts` and `tools/`.
- No other color library (`chroma-js`, `tinycolor2`, `colord`, `culori`, `@mantine/colors-generator`, ...).
- `MantineProvider` is rendered only by `src/theme/ShopThemeProvider.tsx`.
- `src/api/` may use only `@mantine/store` from Mantine.
- `storefront/` and `invoice/` never import from `admin/`.
- `fetch` only in `src/api/client.ts` (and the share-preview function in `functions/`, D-225); `localStorage` and `sessionStorage` only in `src/storage.ts`.
- Google services (`SpreadsheetApp`, `LockService`, ...) only in `apps-script/src/Google.ts`.
- `dayjs` only in `src/components/dates/`.
- The shop script is the authority: the browser may compute prices and availability for display, but the script recomputes and validates every write. Never trust a price, date, status or quantity from a client.
- One logic library, tested once: availability, totals, aggregation and theme generation live in `src/logic/` and are bundled into the shop script.

## Coding standards
- TypeScript strict; no `any`; exhaustive `switch` on unions (lint enforced).
- Validate all data crossing a boundary with Zod schemas from `src/logic/contracts.ts`.
- Money in integer cents.
- No `console` in app code (tools may log).
- Small, named, testable functions. Comment only what needs explaining.
- Use the exact terms in `docs/GLOSSARY.md` in code, UI copy and docs.
- Never invent credentials, IDs or URLs. Site settings come from GitHub repository variables (`SHOP_URL`, `GOOGLE_CLIENT_ID`) via `readSiteConfig` in `src/config.ts` (D-020); list each in `docs/SETUP.md`.

## UI standards (Mantine)
- Use a Mantine component before writing one (plan Section 14.3). Custom components go in `src/components/`.
- Style with component props → `theme.components` in `mantineTheme.ts` (plain objects, not `Component.extend()`) → CSS Modules using only `--mantine-*` and `--bd-color-*` variables.
- Mobile first at 390 px wide. Tap targets at least 44 px, input text at least 16 px, safe areas respected (the theme and shell already do this; don't undo it).
- Light and dark mode both work; text stays legible at larger iOS text sizes.
- Section gap: major sections of related content (in a card or not, stacked or side by side) are spaced with `gap="section"` / `var(--mantine-spacing-section)`, about 3 times the default (48 px, 32 px on phones). Gaps inside a section stay `xs` to `lg` (D-109).
- Size follows importance: a control's size and fill match how much its content matters (main Save filled and full size; helpers like Replace photo or Add new tag `compact-sm`, never filled). See the `mantine-ui` skill.
- Every input has a visible label; every icon-only control has an `aria-label`; status uses text plus color, never color alone.
- Every admin screen has an in-app back control and handles loading, empty, error, offline, success and very long text.
- Admin pages that save are built from `EditPage` (Save top right, floating on phones, leave prompt); sheet forms end with `SheetSave` (D-080, lint enforced).

## Color standards
- No color literals (hex, `rgb()`, `hsl()`, `oklch()`, named colors) outside `src/theme/generated/`, `src/logic/theme.ts`, `src/logic/colorInput.ts` and `src/styles/print.css`. `npm run check:colors` and lint enforce it, including `color="red"` props and inline style colors.
- Use roles and theme names: `color="accent"` (the default), `STATUS_COLOR.error`, `var(--bd-color-text-subtle)`.
- Never hand-edit `src/theme/generated/`. Run `npm run theme:default` after changing `theme.ts` or the Chromagentic submodule, then review the snapshot diff.
- Chromagentic never loads on storefront or invoice routes; on admin, only on the Appearance screen.
- Prints are always black on white, whatever the theme.

## Security standards
- Customer data never leaves the baker's Google account, except a delivery's street address, which the shop script sends alone to the US Census Bureau's address lookup (owner approved, D-268). No shared server or database. The only analytics is the owner's Google Tag Manager on customer pages, never the admin, and it never gets customer details (D-206, `src/analytics.ts`).
- Let React escape text. `dangerouslySetInnerHTML` only in `RecipePreview` and the blog admin's `PostPreview` (D-260), after DOMPurify.
- Sheet values starting with `=`, `+`, `-` or `@` get an apostrophe prefix (formula injection).
- Only call shop URLs of the exact form `https://script.google.com/macros/s/ID/exec` with a validated shop ID. The only other addresses are the published menu copy from `publishedMenuUrl` (D-149), one order page copy from `invoiceCopyUrl` with a validated link code (FB-07, D-215) and, in the admin, Firebase sign-in at `identitytoolkit.googleapis.com` and `securetoken.googleapis.com` with the validated public Web API key (D-168), Firestore `documents:batchGet` for the validated project with the device's Firebase pass (D-169), and Firestore `documents:runQuery` (read-only, "changed since" for order and payment records; owner approved 2026-12-27, D-218). The delivery area map in the admin also loads OpenStreetMap images (D-268).
- The pickup address and pickup instructions go only to paid pickup orders, through `src/logic/pickupPlace.ts` (D-267, K16).
- Invoice tokens are 24 or more random characters. Never return the owner's email, session data, or other customers' data.
- For every public action ask: "What can an anonymous caller do here?"

## Testing
- Always add tests for new code. Logic and endpoints: test first.
- UI tests use `renderWithProviders` (`tests/renderWithProviders.tsx`), in both color schemes and with a non-default accent where colors matter.
- Shop script tests use in-memory `ShopEnv` versions; no Google account needed.
- Ask the owner before running browser or end-to-end testing on a real device.

## Session protocol (every task)
1. Read this file, `docs/BAKER_MUST_KEEP.md`, the task card in `docs/BACKLOG.md`, its spec files and its skills.
2. Restate the goal and write a short plan (files, tests, risks). If the card conflicts with the spec or is unclear, stop and ask.
3. Write tests first for logic and endpoints.
4. Make the smallest change that meets the acceptance criteria. Touch nothing outside the card.
5. Run `npm run verify` and fix every failure. Skip no tests.
6. Fill the session report (`docs/templates/session-report.md`).
7. Update `docs/BACKLOG.md` and other docs, then commit with the card ID first.

## Definition of done
Typecheck, lint, color check, package check, tests, script bundle, site build and bundle budget all pass (`npm run verify`). Docs and backlog are updated. Assumptions and decisions are logged. The session report lists the manual checks the owner must do. At the end of a phase, the site deploys from `main` and the phase's iPhone checklist is recorded in `docs/`, checked in light and dark mode.

## Stop and ask the owner
- After the Phase 0 spikes (sign-in path, push method, image URL style, Chromagentic inside Apps Script, storefront budget).
- Before adding any package, service or feature that could cost money.
- Before deleting or rewriting existing Sheet data or Drive files.
- Before changing or removing anything listed in `docs/BAKER_MUST_KEEP.md`.
- Before changing sign-in or security (plan Section 5).
- Before changing the default accent, the neutral rules or the role-to-Mantine mapping (plan Section 15).
- When a bundle budget cannot be met (storefront and invoice are open: D-017).
- When two spec sections conflict or an acceptance criterion cannot be met.
- After Phases 4 and 5, for owner acceptance on a real iPhone.

If blocked otherwise, use the documented fallback, log it in `docs/DECISIONS.md`, and continue.

## Where to read
| File | When |
| --- | --- |
| `docs/spec/README.md` | Which plan sections to read for your kind of task |
| `docs/BAKER_MUST_KEEP.md` | Every task: features the baker relies on; don't change them without asking |
| `docs/BACKLOG.md` | The task cards, in order |
| `docs/DECISIONS.md` | Why things are the way they are; add new decisions here |
| `docs/GLOSSARY.md` | The words to use |
| `docs/SETUP.md` | Commands and owner placeholders |
| `docs/templates/` | Task card, session report, iPhone checklist |

## Skills (read the matching one before the task)
| Skill | Before |
| --- | --- |
| `.claude/skills/shared-logic-tdd/SKILL.md` | Changing availability, totals, aggregation or theme generation |
| `.claude/skills/apps-script-endpoint/SKILL.md` | Adding or changing a shop script action or the API contract |
| `.claude/skills/mantine-ui/SKILL.md` | Building or changing any UI |
| `.agents/skills/impeccable/SKILL.md` | Designing, critiquing or polishing UI (after `mantine-ui`; project rules win, D-023) |
| `.agents/skills/frontend-design/SKILL.md`, `.agents/skills/ui-ux-pro-max/SKILL.md` | Visual design and layout choices, including responsive layout (after `mantine-ui`; project rules win, D-038) |
| `.claude/skills/admin-screen/SKILL.md` | Building an admin screen |
| `.claude/skills/ios-pwa-check/SKILL.md` | Anything that behaves differently on iPhone or in the Home Screen app |
| `.claude/skills/theming-and-color/SKILL.md` | Touching colors, the theme, Appearance, email colors or `theme-color` |
| `.claude/skills/sheet-schema-change/SKILL.md` | Changing Sheet tabs, columns, Settings keys, `setup()` or a migration |
| `.claude/skills/storefront-and-invoice/SKILL.md` | Building the storefront, the invoice page or their public actions |
| `.claude/skills/print-report/SKILL.md` | The Print Center, Open Orders sheet, Bake List, receipts, `print.css`, CSV |
| `.claude/skills/drive-and-docs-assets/SKILL.md` | Photos, recipe Docs, receipts or backups in Drive |
| `.claude/skills/recipe-image-import/SKILL.md` | Turning recipe images into reviewed Goods, ingredient rows and private recipe Docs |
| `.claude/skills/custom-icon/SKILL.md` | Drawing or changing a custom icon so it matches Tabler (`src/components/icons/`) |
| `.claude/skills/security-review/SKILL.md` | Before finishing any change to sign-in, public actions, Sheet writes, sharing or customer data |
| `.claude/skills/onboarding-docs/SKILL.md` | The setup guide, in-app setup help and script update steps |
| `vendor/chromagentic/skills/chromagentic/` | Any color decision (the engine's own guidance) |
| `.claude/skills/release-and-report/SKILL.md` | The end of every task |
