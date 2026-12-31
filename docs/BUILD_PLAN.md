# Build Plan: BakeDesk, a Free Home Bakery App

*A net-new rebuild of the Bakesy concept as a GitHub Pages web app and iPhone PWA where the baker's data lives in their own Google account (Sheet, Drive, Docs). Written for an AI coding agent and the human owner. Revised November 30, 2026 (v4: one shop, storefront as the home page, settings in GitHub repository variables, storefront content managed in admin; v3: Mantine UI layer and Chromagentic color theming; v2: Vite + React, Drive-backed goods).*

**Working name:** BakeDesk (placeholder; use `{{APP_NAME}}` in code so it is easy to rename).

**Legend:** ✅ = confirmed by the owner. ⚠️ = assumption the owner has not yet confirmed (see Section 13.4). 🔧 = a step only the human owner can do.

**Start here:** do Task zero (Section 0A) before anything else. Do not paste this whole document into every agent session; Task zero splits it into files, rules and skills so each session loads only what it needs.

## 0. Rules for the AI agent (read first)

1. **Cost stays at $0.** Use only free tiers that need no credit card, and only free open-source libraries. Never add a paid service. If something seems to need payment, stop and ask the owner.
2. **Front end: Vite + React 19 + TypeScript (strict) + Mantine 9.** Mantine is the UI layer: components, hooks, forms, dates, notifications, modals and small app-wide stores (Section 14). Use React Router with clean addresses (D-136), TanStack Query for server data and caching, `vite-plugin-pwa` (Workbox) for the PWA, and Vitest and React Testing Library for tests. Style with Mantine's theme, Mantine style props and CSS Modules that read Mantine and BakeDesk CSS variables. Use no other UI kit or CSS framework. Keep dependencies few; record each addition and its reason in `docs/DECISIONS.md`.
3. **The shop's own server code is the authority.** The browser may compute prices and availability for display, but the shop's Apps Script must recompute and validate on every write. Never trust a price, date, status or quantity sent by a client.
4. **One logic library, tested once.** Availability, totals, aggregation and color-theme generation live in `src/logic/` as pure TypeScript with no DOM access. `npm run build:script` bundles it with esbuild into plain JavaScript for Apps Script, so the browser and the server run identical code. Cover it with Vitest using the fixture in Section 9.5.
5. **Every color comes from Chromagentic.** Never hand-pick, hard-code or adjust a UI color, and never use another color library (including Mantine's colors generator). Colors are generated from the shop's single accent color by `src/logic/theme.ts` and reach the UI only through the Mantine theme and CSS variables (Section 15).
6. **Work in phases (Section 12).** Finish, test and deploy each phase before the next. After each phase, report what works, what was skipped and which assumptions you made.
7. **Never invent credentials, IDs or URLs.** Site settings (`SHOP_URL`, `GOOGLE_CLIENT_ID`) are GitHub repository variables read at build time by `src/config.ts`; never hard-code them. List each in `docs/SETUP.md` for the owner to fill in.
8. **No shared data.** The shared GitHub repo and site hold code only. The baker's customers, orders, photos and recipes live in the baker's own Google account. Never add a shared server, shared database or analytics that sees customer data.
9. **Mobile first.** Design for a 390 px wide iPhone. Tap targets at least 44 px, input text at least 16 px, safe-area insets respected, light and dark mode supported, text legible at the system's larger sizes.
10. **Escape everything.** Let React escape text. Use `dangerouslySetInnerHTML` only for Google Doc previews and only after DOMPurify sanitizing. In the Sheet, prefix any cell value that starts with `=`, `+`, `-` or `@` with an apostrophe to block formula injection.
11. **Ask when blocked.** If a requirement is ambiguous or a spike fails, use the documented fallback, record it in `docs/DECISIONS.md`, and continue.

**What changed in v3 of this plan:** Mantine 9 replaces hand-built components, React Hook Form and `tokens.css` (Section 14); each shop picks one accent color, saved in its Google Sheet, and Chromagentic generates the full light and dark palette from it, with a deep olive green and muted earthy neutrals as the default (Section 15). Review fixes: the legend pointed to a missing Section 16; `schemas.ts` versus `schema.ts`/`contracts.ts` naming is unified; PayPal is now listed consistently; Mantine defaults that would break the iPhone rules (14 px inputs that zoom, 36 px buttons) are corrected; the QR code dependency is called out.

**What changed in v4:** v1 serves one shop (the owner's). The site's home page is the customer storefront, the baker's admin lives at `#/admin` behind Google sign-in, site settings come from GitHub repository variables instead of code, and the admin manages storefront content (About, Policies and FAQ, contact and social links, featured goods and their order). Connecting several shops, the setup wizard and the template Sheet are deferred (D-019).

**What changed in v2:** the front end is Vite + React instead of vanilla JavaScript; goods become a catalog with Drive photos and Google Doc recipes that stay usable outside the app.

## 0A. Task zero: build the agent operating system first

The first task is not code. It turns Section 0 and this plan into files the agent re-reads every session, so every later task starts with the same constraints, vocabulary and checks. A long plan in one document gets truncated, skimmed or contradicted across many sessions; short always-loaded rules, on-demand skills and automated checks enforce standards mechanically instead of by memory.

### Deliverables

| File | Purpose | Contents |
| --- | --- | --- |
| `AGENTS.md` (repo root, under about 200 lines) | The one always-loaded rule file | Project summary in 5 lines; the $0 rule; stack (including Mantine and Chromagentic); commands (`npm run dev`, `verify`, `build:script`, `theme:default`); the architecture and import rules below; coding, UI, color and security standards; definition of done; the stop-and-ask list; the path of every spec file and skill with a note to read the matching one before each task type. A fresh agent must be able to act correctly with only this file. |
| `CLAUDE.md` | Same rules for Claude Code | One line telling the agent to follow `AGENTS.md` (or a symlink), so there is a single source |
| `docs/spec/` | This plan, split | One file per section of this document, copied verbatim with no content edits, plus a `README.md` index saying which files to load for which kind of task |
| `docs/GLOSSARY.md` | One vocabulary | Shop, shop ID, good, option, variant, request, open order, invoice token, Bake List, Open Orders sheet, accent color, shop theme, role, palette. Use these exact terms in code, UI copy and docs. |
| `docs/DECISIONS.md` | Decision log | An entry template (context, options, decision, consequences, date), seeded with the confirmed decisions in Section 1 |
| `docs/BACKLOG.md` | The work queue | Every phase broken into task cards (template below), each with an ID such as P3-T04, an order and dependencies |
| `docs/templates/` | Reusable forms | `task-card.md`, `session-report.md`, `manual-iphone-checklist.md` |
| `.claude/skills/NAME/SKILL.md` | On-demand playbooks | The skills listed below; tools that do not load skills read the file named in `AGENTS.md` instead |
| Guardrails | Machine-enforced standards | `npm run verify`, lint rules, import-boundary check, color-literal check, bundle budget and the CI workflow described below |

### Skills to create

Each skill is a folder with a `SKILL.md`: front matter with a name and a one-line description that says *when* to use it, then steps, do and don't lists, a copy-paste template, a checklist and one worked example.

| Skill | Use when | Must contain |
| --- | --- | --- |
| `shared-logic-tdd` | Changing availability, totals, aggregation or theme generation | Write the failing Vitest case first using the Section 9.5 fixture; integer cents; no DOM access; confirm `build:script` still bundles |
| `apps-script-endpoint` | Adding or changing an API action | The envelope; public versus admin; Zod validation; `LockService` on writes; cache invalidation; error codes; tests against in-memory stores; update the contract and changelog; bump the version |
| `sheet-schema-change` | Adding a tab or column | Edit `src/logic/schema.ts` only; header-name lookup; write a migration and bump `schema_version`; update fixtures and the generated `DATA_MODEL.md`; never reorder or drop columns silently |
| `mantine-ui` | Building or changing any UI | The component choice table in Section 14.3 (use a Mantine component before writing one); theme defaults that guarantee 44 px targets and 16 px inputs; style with theme props, Mantine variables and CSS Modules only; no color literals; accessibility props (labels, `aria-*`, focus); the `renderWithProviders` test helper; one worked example screen |
| `theming-and-color` | Touching colors, the theme, the Appearance screen, emails' colors or `theme-color` | The pipeline and mapping tables in Section 15; never hand-edit generated files; run `npm run theme:default` after any generator change; the contrast test matrix; how to read Chromagentic warnings to the owner |
| `chromagentic` (installed, not written) | Any color decision | Read from the submodule at `vendor/chromagentic/skills/chromagentic/`, so it is always the same commit as the engine and the agent has the engine's own color guidance |
| `admin-screen` | Building an admin screen | Route registration; the TanStack Query hook pattern; Mantine layout (`AppShell`, `Stack`, `Drawer` sheets); a state matrix (loading with `Skeleton`, empty, error, offline, success, very long text); 44 px targets; accessibility; safe areas; both color schemes and a non-default accent; a component test |
| `storefront-and-invoice` | Customer-facing pages | No admin imports; bundle budget; applying the shop theme from the API; privacy note; abuse-protection fields; errors that keep the customer's input; copy tone |
| `print-report` | Print views | The `print.css` rules from Section 9.1 (force black on white whatever the theme); fixture snapshot tests; the iPhone print checklist |
| `drive-and-docs-assets` | Photos and recipe Docs | Folder layout; sharing levels; URL formats; size limits; never delete a user's files without confirmation |
| `ios-pwa-check` | Anything touching the manifest, service worker, install, push or print | The manual iPhone checklist; cache rules; update flow |
| `security-review` | Before finishing anything that touches auth, public endpoints, sharing or HTML rendering | The Section 5 checklist; rules 3 and 10; the question 'what can an anonymous caller do here?' |
| `onboarding-docs` | Owner setup guide (`docs/SETUP.md`) | Step wording standard; screenshot placeholders; the error catalog from Section 13.1 |
| `release-and-report` | The end of every task | Run `verify`, deploy, fill the session report, update docs and backlog, list assumptions |

### Automated guardrails

- `npm run verify` = strict typecheck, ESLint, the color-literal check, Vitest, production build, `build:script` and the bundle-size budget from Section 11. CI runs the same command and a failure blocks deploy.
- **Lint rules:** no `any`; no `dangerouslySetInnerHTML` outside `RecipePreview` and `PostPreview` (D-260); no direct `fetch` outside `api/client.ts`; no `localStorage` or `sessionStorage` outside `storage.ts`; no `console.log` in production code; exhaustive `switch` on order status; no inline `style` color properties; no imports from `@mantine/colors-generator`, `chroma-js`, `tinycolor2`, `color` or similar color libraries.
- **Color-literal check** (`tools/check-colors.ts`, part of `verify`): fails on hex, `rgb()`, `hsl()`, `oklch()` and named colors in `src/**/*.{ts,tsx,css}`, except in `src/theme/generated/`, the seed presets in `src/logic/theme.ts`, and the black and white in `print.css`.
- **Import boundaries** (enforced with dependency-cruiser or eslint-plugin-boundaries): `logic/` imports nothing from React, Mantine, the DOM or Apps Script; `chromagentic` is imported only by `src/logic/theme.ts` and `tools/`; `@mantine/*` is imported only by UI folders (`App.tsx`, `theme/`, `components/`, `admin/`, `storefront/`, `invoice/`); `dayjs` is imported only by date-picker adapters in `components/dates/`; `storefront/` and `invoice/` never import from `admin/`; only adapter files under `apps-script/src` touch Google services.
- A test that fails whenever the headers `setup()` writes differ from `schema.ts`.
- A test that fails when `src/theme/generated/defaultTheme.ts` differs from what the generator produces today (run `npm run theme:default` to refresh).
- A CI check that every new dependency has an entry in `docs/DECISIONS.md`.

### Contract-first and testable seams

- `src/logic/schema.ts` defines the Sheet tabs and columns; `src/logic/contracts.ts` holds the Zod schemas for every API request and response, including the `ShopTheme` object (Section 15.4). `setup()`, the API client, the generated `DATA_MODEL.md` and the tests all read them. After Task zero the code is authoritative and the tables in Sections 4 and 6 are only the initial spec.
- Google access goes through small interfaces (`SheetStore`, `DriveStore`, `Mailer`, `Clock`) with in-memory implementations. A local mock shop server serves the real API envelope from those stores, so the React app and Playwright end-to-end tests run with no Google account. The Apps Script files only wire up the Google implementations, which are checked by the manual checklists.

### Task card template

Every backlog item has: ID and title; goal (one sentence, a user-visible outcome); spec files to read; skills to load; files expected to change; constraints that matter here; acceptance criteria (testable, with fixture numbers where relevant); out of scope; verification commands; human check needed (yes or no, and what); dependencies.

### Session protocol (every task)

1. Read `AGENTS.md`, the task card, the listed spec files and the listed skills.
2. Restate the goal and write a short plan (files, tests, risks) before editing. If the card conflicts with the spec or is ambiguous, stop and ask.
3. Write or update tests first for logic and endpoints.
4. Implement the smallest change that meets the acceptance criteria and touch nothing outside the card's scope.
5. Run `npm run verify`, fix every failure, skip no tests.
6. Fill the session report: what changed, tests added, assumptions, decisions logged, follow-ups, and manual checks the owner must do.
7. Update `BACKLOG.md` and docs, then commit with the card ID.

### Stop-and-ask gates

The agent must pause for the owner:

- After the Phase 0 spikes (choose the sign-in path, push default, image URL style, and confirm Chromagentic runs inside Apps Script).
- Before adding any dependency, service or feature that could cost money.
- Before any change that deletes or rewrites existing Sheet data or Drive files.
- Before changing anything in Section 5 (sign-in and security).
- Before changing the default accent color, the neutral rules or the role-to-Mantine mapping in Section 15.
- When a bundle budget in Section 11 cannot be met.
- When two spec sections conflict or an acceptance criterion cannot be met.
- After Phases 4 and 5, for owner acceptance on a real iPhone.

### Acceptance for Task zero

- `npm run verify` passes in CI on an otherwise empty app shell that renders inside `MantineProvider` with the default olive theme.
- **Cold-start test:** a fresh agent session, given only the repository and one trivial card ('add a Settings key and show it under More'), finishes it correctly by following `AGENTS.md` and the skills and produces a filled session report. If it deviates, fix the rules or skills, not the code.
- The owner reviews `AGENTS.md` and the skill list before Phase 0 starts.

## 1. Goal, scope and decisions

**Goal:** a free, phone-first app that a home baker runs on their own Google account. It covers a public order form, immediate payment instructions with manual full-payment verification, an availability calendar, order tracking, and a goods catalog whose photos and recipes live in the baker's Google Drive. It adds two print outputs Bakesy lacks: an **Open Orders sheet** (who ordered what, with details) and a **Bake List** (total quantity of each item to bake). v1 serves one shop, the owner's. The code keeps the shop ID as a parameter so more shops can be added later without a rewrite.

**Why these features:** the research ranked these baker pains highest: orders scattered across DMs, unpaid or abandoned orders, unpaid time on inquiries, incomplete order details, overbooking, and weak pricing and records. Each feature below answers one of them.

**Why one shop, and why a private backend:** Google offers no free way for a public web form to write into someone's Sheet without that person's credentials. So the baker runs a small private backend (Google Apps Script) inside their own Google account, set up once in about 15 minutes. Supporting many bakers would stay free but needs a setup wizard, a template Sheet and a shop switcher, so v1 serves one shop. The upside: no server to pay for, no shared database, and customer data never leaves the baker's Google account.

| Topic | Decision | Status |
| --- | --- | --- |
| Hosting | GitHub Pages from a public repo, deployed by GitHub Actions (the owner wrote 'hub pages'; GitHub Pages assumed) | ✅ |
| Front end | Vite + React + TypeScript | ✅ |
| UI layer | Mantine 9: core, hooks, form, dates, notifications, modals, store | ✅ |
| Color engine | Chromagentic generates every color; installed from GitHub, pinned to a commit | ✅ |
| Shop theme | Each baker picks one accent color, saved in their Sheet; the full palette is generated from it | ✅ |
| Default look | Rust red accent (`#A4462A`) with gray chrome that has a barely-there warm hint (D-071; was deep olive `#4F5D2F`) | ✅ |
| Neutrals | Softly tinted by the baker's accent so the whole UI matches it | ✅ |
| Color modes | Light and dark (system setting, or a per-device choice) | ✅ |
| Where colors are built | In the shop's Apps Script, sent with storefront and invoice data | ✅ |
| Users | One shop (the owner's) in v1; more shops later; no shared server | ✅ |
| Site layout | Home page `#/` is the customer storefront; `#/admin` is the baker's admin, locked behind Google sign-in; a small 'Baker sign-in' link in the storefront footer | ✅ |
| Site settings | GitHub repository variables (`SHOP_URL`, `GOOGLE_CLIENT_ID`), read when the site builds; no code edits | ✅ |
| Storefront content | Admin manages About, Policies and FAQ, contact and social links, featured goods and drag-to-reorder goods | ✅ |
| Database | A Google Sheet in the baker's Drive that they can open and edit | ✅ |
| Goods catalog | One Sheet row per good with name, description, Drive image and a Google Doc recipe | ✅ |
| Admin login | Google sign-in | ✅ |
| Order intake | Public customer form and manual entry | ✅ |
| Payments | Venmo, Zelle and Cash App details on an invoice page, plus a printable receipt | ✅ |
| PayPal as a fourth payment method (it already appears in Settings and the invoice page) | Optional, off unless a handle is set | ⚠️ |
| Owner alerts | Email and iPhone push (method chosen in the Phase 0 spike) | ✅ |
| Device | iPhone, installed as a PWA from Safari | ✅ |
| Owner setup of about 15 minutes is acceptable | Step-by-step guide in `docs/SETUP.md` | ✅ |
| Open orders | Verified, fully paid orders only; unpaid work remains in Requests (D-184) | Confirmed |
| Flavors and sizes | Optional options per good, totaled separately on the Bake List | ⚠️ |
| Customer contact | Name plus at least one of email or phone | ⚠️ |
| Recipe storage | Google Doc holds the method; Sheet rows hold ingredient quantities | ⚠️ |
| Reviews, discount codes, dashboard | Late-phase extras | ⚠️ |

**Out of scope for v1:** card processing, shipping or delivery logistics, tax filing, a marketplace, SMS (not free), customer accounts, in-app customer chat, native apps, a shared multi-tenant server, high-contrast and low-contrast color schemes, customer-chosen colors, custom fonts beyond the one heading font (D-042).

**Deliberate improvements over Bakesy:** line-level options so the Bake List totals by flavor; built-in Open Orders and Bake List prints; an 'I sent payment' button that alerts the baker; a 'send by text' share sheet with a prefilled message; per-date stock limits and a daily order cap that reserve capacity as requests arrive; all data, photos and recipes usable directly in Sheets, Drive and Docs; and a one-color shop theme that stays readable in light and dark mode whatever color the baker picks.

## 2. Architecture

One static React site serves the shop; the baker's data and private API live in the baker's own Google account. The site never stores data.

&#91;embedded content: architecture · one shared site, one private backend per baker\]

Browsers load the code from GitHub Pages, then call the baker's own script, which alone touches the Sheet, Drive and email. The dashed arrows show code delivery; the solid arrows carry data.

| Piece | Technology | Purpose |
| --- | --- | --- |
| Shared web app | Vite + React + Mantine build served by GitHub Pages | Admin app, customer storefront and invoice page in one site, split into lazy-loaded chunks so customers download only the storefront |
| Admin app | Route `#/admin`, installable on iPhone | Orders, schedule, goods, printing, settings |
| Storefront | Route `#/` (the home page) | Public menu, About, Policies and FAQ, contact, availability and order request form; footer link 'Baker sign-in' |
| Invoice page | Route `#/i/TOKEN` | Customer sees balance, payment links, printable receipt |
| Shop backend | One Google Apps Script web app bound to the baker's Sheet (Execute as: Me, Access: Anyone) | The shop's private API: reads, writes, business rules, theme generation, email, push, Drive and Docs work |
| Database | The baker's Google Sheet | Source of truth, editable by hand, including the shop's accent color |
| Files | Folders in the baker's Drive; recipes as Google Docs | Goods photos, inspiration photos, recipes, PDF receipts, backups |
| Identity | Google Identity Services with one shared OAuth client ID (scopes: openid and email only) | Proves who is signing in; the shop script accepts only the shop owner's email and any in `admin_emails` (D-124) |
| Email | Apps Script `MailApp` from the baker's Gmail | Owner alerts, customer invoices and reminders |
| Push | ntfy.sh topic or OneSignal free web push | New-order alerts on the iPhone (Phase 0 picks the default) |
| Scheduled jobs | Apps Script time-driven triggers | Reminders and weekly Sheet backups |

**Request pattern:** the browser sends `fetch` POST requests to the shop's Apps Script `/exec` URL with `Content-Type: text/plain;charset=utf-8` and a JSON body. This avoids a CORS preflight, which Apps Script cannot answer. Send no custom headers. Apps Script cannot set HTTP status codes, so every response is HTTP 200 with a JSON envelope (Section 6). The shop's web app URL comes from the `SHOP_URL` build setting.

**Limits to design around** (Google's published consumer-account quotas, which apply per baker, so they never pool across shops): about 100 email recipients a day, 20,000 URL fetch calls a day, 90 minutes of trigger runtime a day, 6 minutes per execution, 30 simultaneous executions. One baker stays far below these. Cold starts add roughly 1 to 3 seconds, so show skeleton loaders and cache read-only data.

**Why the admin app talks to the shop script, not to Google's APIs directly:** a browser-only OAuth token lasts about an hour and re-authorizing needs a popup, which is unreliable inside an installed iPhone web app. Routing admin calls through the shop script gives one auth model (a long-lived session), keeps every Google permission inside the baker's own script, and lets the script do multi-step Drive, Docs and Sheet work in one call.

**Why the shop script builds the colors:** customers should not download a color engine (about 35 KB compressed) to see a menu. The script already runs the shared logic library, so it builds the shop theme from the accent color once, caches it, and sends a small finished `ShopTheme` (Section 15.4) with `storefront.get` and `invoice.get`. Only the admin Appearance screen loads the engine in the browser, for a live preview.

## 3. Tech stack and repository structure

One TypeScript codebase produces two outputs: the React site (deployed to GitHub Pages) and a single JavaScript file for the shop's Apps Script.

| Concern | Choice | Notes |
| --- | --- | --- |
| Build and UI | Vite, React 19, TypeScript (strict) | Lazy-load admin, storefront and invoice routes as separate chunks. Mantine 9 requires React 19.2 or later. |
| UI components | Mantine 9 (`@mantine/core`, `@mantine/hooks`) | Section 14; pin one exact version for every `@mantine/*` package |
| Routing | React Router with clean addresses (D-136) | Routes `/` (storefront), `/admin/...`, `/request`; a page about one record takes its ID after `?` (`/admin/order?id=ID`). The build writes a copy of the app page at each address, since GitHub Pages has no server rewrites. Customer order links stay `/#/i/CODE` so the code never reaches the web host. Old `#/` links still work. |
| Data and cache | TanStack Query with its cache persisted to IndexedDB | Lets the admin app show last-synced data offline |
| Small app-wide state | `@mantine/store` | Offline flag, install-banner dismissal; never server data (that is TanStack Query's job) |
| Forms and validation | `@mantine/form` with its built-in `schemaResolver` and Zod | Zod schemas live in `src/logic` and are bundled into the script too, so client and server validate identically. No extra resolver package is needed. |
| Dates in the UI | `@mantine/dates` (requires `dayjs`) | Mantine 9 date pickers use `YYYY-MM-DD` strings, matching the Sheet. `dayjs` is allowed only inside date-picker adapters; `src/logic` stays date-library-free. |
| Toasts and dialogs | `@mantine/notifications`, `@mantine/modals` | Undo toasts, error toasts, confirm dialogs for destructive actions |
| Color | Chromagentic, installed from GitHub and pinned to a commit | The only source of colors (Section 15). Depends on `colorjs.io` (MIT). |
| PWA | `vite-plugin-pwa` (Workbox), update mode 'prompt' | Section 11 lists the iPhone requirements |
| Styling | Mantine theme and style props, plus CSS Modules that read `--mantine-*` and `--bd-*` variables | PostCSS with `postcss-preset-mantine` and `postcss-simple-vars`; Mantine styles imported as `@mantine/*/styles.layer.css` so CSS Modules win without `!important`. Separate `print.css` for the print views. |
| Sanitizing | DOMPurify | Only for Google Doc recipe previews |
| Dates and money in logic | ISO date strings and integer cents, helpers in `src/logic` | No date library in logic; avoids timezone drift |
| QR codes | One small free QR library, chosen in Phase 3 and logged in `DECISIONS.md` | Needed for the storefront link and the ntfy subscribe code; Mantine has no QR component |
| Tests | Vitest and React Testing Library | Logic has the highest coverage; fixture in Section 9. A Vitest setup file adds the `matchMedia` and `ResizeObserver` stubs Mantine needs in jsdom. |
| Deploy | GitHub Actions: install, test, build, upload Pages artifact, deploy | Set `VITE_BASE` to the repository name so assets resolve under a project path; pass the repository variables `SHOP_URL` and `GOOGLE_CLIENT_ID` to the build as `VITE_SHOP_URL` and `VITE_GOOGLE_CLIENT_ID` |
| Script bundle | esbuild, run by `npm run build:script` | Emits `dist-script/shop.gs` (including Chromagentic) and copies it to `public/script/` so the site serves the latest script for the owner to copy when updating |

Apps Script needs `doGet`, `doPost`, `setup` and trigger handlers as top-level function declarations, so `tools/build-script.ts` must append thin wrappers that call into the bundled code.

```
/
  index.html  vite.config.ts  postcss.config.cjs  tsconfig.json  package.json
  public/   icons/ (180, 192, 512, maskable)   script/ (generated)
  src/
    main.tsx  App.tsx  routes.tsx  config.ts  storage.ts
    api/      client.ts (envelope, errors)  shop.ts (shop link checks)  queries.ts
    auth/     google.ts  session.ts  pairing.ts
    logic/    availability.ts  totals.ts  aggregate.ts  theme.ts
              schema.ts  contracts.ts  index.ts
    theme/    mantineTheme.ts (createTheme, component defaults)
              shopTheme.ts (ShopTheme -> Mantine colors and CSS variables)
              ShopThemeProvider.tsx  colorScheme.ts  generated/defaultTheme.ts
    admin/    shell/ orders/ schedule/ goods/ print/ settings/ (incl. appearance/, storefront content)
    storefront/   invoice/   components/ (incl. dates/)   styles/ (print.css)
  apps-script/
    src/      Main.ts Auth.ts Sheets.ts Goods.ts Drive.ts Orders.ts
              Reports.ts Notify.ts Setup.ts Theme.ts Triggers.ts
    appsscript.json
  tools/      build-script.ts  build-default-theme.ts  check-*.ts (run with tsx)  mock-shop-server/
  tests/      fixtures/ (seed.json, expected-open-orders.json, expected-bake-list.json)
              setup.ts  renderWithProviders.tsx
  docs/       SETUP.md  DATA_MODEL.md  DECISIONS.md
  .github/workflows/deploy.yml
```

**Testable seams and root files:** Apps Script code talks to Google only through small interfaces (`SheetStore`, `DriveStore`, `Mailer`, `Clock`) that have in-memory implementations for Node tests, and a `tools/mock-shop-server` serves the real API envelope from them so the React app and Playwright end-to-end tests run with no Google account. Task zero (Section 0A) also adds `AGENTS.md`, `CLAUDE.md`, `.claude/skills/` and `docs/spec/` at the repository root.

## 4. Data model (Google Sheet)

**Conventions:** header row in row 1, frozen. The script finds columns by header name, never by position, ignores unknown columns, and tolerates manual edits made in Sheets (validate on read). Dates are text `YYYY-MM-DD` and times `HH:MM` in the shop's timezone (a Settings value), never JavaScript Date objects. Money is stored in dollars with two decimals but computed as integer cents. Booleans are `TRUE`/`FALSE`. JSON columns hold compact JSON. IDs are short random strings; orders also get a readable number like `2026-0042`. Every tab has `created_at` and `updated_at` unless noted. All writes run inside `LockService.getScriptLock()`.

`setup()` creates every tab with headers, default Settings, the Drive folders (Section 7) and the triggers, and is safe to run twice.

**Settings** (`key, value, public`): `business_name, tagline, hero_text, hero_show_lead_time, hero_show_handoff, hero_show_location, hero_location, hero_logo_on, hero_logo_shape (circle|rounded|square), landing_title, landing_text, landing_photo_file_id, about_text, about_image_file_id, about_link_url, policies_text, cta_on, cta_title, cta_text, cta_button, contact_email, contact_phone, social_links_json, business_details, timezone, currency, logo_file_id, cover_file_id, accent_color, tint_color, exact_buttons_light, exact_buttons_dark, background_light, background_dark, card_contrast, announcement_text, announcement_on, announcement_from, announcement_until, paused, lead_time_days, max_orders_per_day, booking_horizon_months, deposit_mode (percent|flat|none), deposit_value, terms_text, terms_required, default_pickup_address (private since D-267), pickup_instructions, delivery_on, delivery_area_json, delivery_fee, delivery_limit, delivery_notes_json, thank_you_on, thank_you_subject, thank_you_message, venmo_handle, cashapp_cashtag, paypal_handle, zelle_contact, payment_notes, order_counter, notify_email_on, notify_sold_out_on, push_provider (none|ntfy|onesignal), ntfy_topic, drive_root_id, drive_goods_photos_id, drive_inspiration_id, drive_recipes_id, drive_receipts_id, drive_backups_id, script_version, schema_version`. Only rows with `public = TRUE` reach the storefront. `contact_email` and `contact_phone` are what the baker chooses to show customers; they are blank by default and never filled from the owner's Google account. `social_links_json` is an array of up to 8 `{label, url}` pairs; the script accepts only `https://` URLs. `business_details` is up to 500 characters of footer small print, like a cottage food license number or LLC name, with line breaks kept. `about_link_url` (BLOG-26) is no longer read or edited (PAGES-01, D-254): the Read our full story button now goes to the blog's Our story page while it is published, and is hidden otherwise. Old values stay in the Sheet.

**`accent_color`** (public): the shop's one chosen color as `#RRGGBB`, default `#A4462A` (rust red, D-071). It is the only color stored anywhere; every other color is generated from it (Section 15). On read, the script accepts `#RGB` or `#RRGGBB` (any case) and normalizes to uppercase `#RRGGBB`; anything else falls back to the default, writes a Log row, and shows the baker a 'Your accent color in the Sheet isn't valid' notice under More. The v2 keys `brand_primary` and `brand_background` are removed; if a v2 sheet has `brand_primary`, the migration copies it into `accent_color`.

**`tint_color`** (public): the background tint, chosen apart from the accent (D-097). `#RRGGBB` or the word `none`; blank means the default warm tint `#A37640`. Only its hue is used, kept barely visible, for backgrounds, surfaces, text and borders. An unreadable value falls back to warm and shows a notice on the Appearance screen; `settings.save` refuses it.

**`background_light`, `background_dark`, `card_contrast`** (public): how light the page is in light mode (whole number 90 to 100) and dark mode (10 to 25), and how far cards and pop-ups step from it (0 to 15, read as 1.00 to 1.15). Blank means standard: 99, 15 and 5 (D-147). `settings.save` refuses other values.

**`exact_buttons_light`, `exact_buttons_dark`** (public, default `FALSE`): `TRUE` keeps the baker's exact accent on buttons in that mode instead of the one adjusted for contrast against the page (D-108). Button text still reads at 4.5:1. High-contrast modes always use the adjusted color.

**Categories:** `category_id, name, description, sort, active`

**Tags** (BK-07; storefront filters such as Gluten free): `tag_id, name, sort, active`

**Goods** (the catalog; one row per good): `good_id, name, description, category_id, image_file_id, image_url, recipe_doc_id, recipe_url, yield_qty, yield_unit, allergens, internal_notes, sellable, status (Active|Hidden|Archived), price_type (fixed|variable|none), price, unit_label, pieces_per_unit, min_qty, max_qty, qty_step, options_json, allow_inspiration_photos, featured, available_dates, available_weekdays, stock_mode (none|total|per_date), stock, instant_invoice, sort, tag_ids (tag IDs separated by `|`), show_ingredients`. Goods with `sellable = FALSE` (for example a frosting) appear only in the catalog and recipes. Archived goods stay so old orders keep their history. Later columns include `kind` (`good`, `box` or `addon`) and `addon_ids` (the add-on IDs a good or box offers, separated by `|`, in the baker's order, at most 10). An **add-on** (`kind = addon`) is always saved with `sellable` and `featured` off and is never sold on its own (ADDON-01, D-192). `addon_included` (`TRUE` on an add-on only) makes it an **Always included** free gift, always $0 (ADDON-02, D-193). `prep_minutes` and `bake_minutes` (whole minutes, blank for none) are the recipe's optional times, shown on blog recipe cards; a Sheet set up before them gets the columns on the first recipe save that sets one (RECIPE-LINK-01, D-252).

`allow_customer_notes` is an opt-in boolean on each good or box (GOOD-NOTES-01, D-194). Blank and `FALSE` mean off, including every existing good; `TRUE` allows an item note. Add-ons always keep it off. Setup adds only the column, without rewriting rows or past order notes.

`images_json` stores up to six ordered `{fileId, url}` photos for a good, box or add-on (GOOD-PHOTOS-01, D-197). The first photo is mirrored in `image_file_id` and `image_url` for cover-only views. Blank preserves an older row's single photo; `[]` explicitly removes all photos. Schema 20 adds this column without rewriting rows. Readers validate HTTPS links, file IDs, duplicates and the limit.

**Good options (GOOD-OPTIONS-01, D-202):** a good can offer one list of types with the same ingredients, recipe and price, such as Round and Square focaccia. Customers must choose one when options exist. Store up to 20 distinct names (80 characters each) in `options_json` as `{ "choices": ["Round", "Square"] }`. Stock and the largest order are shared across choices; each line keeps the good's minimum and step. Different recipes remain separate goods. Dormant legacy option-group arrays stay inactive and are not bulk rewritten; omitting options on a save preserves the cell. Save the choice on the order line as `variant`, such as `Option: Round`, for orders, invoices, emails and separate Bake List totals. Renaming/removing catalog options never changes saved snapshots or their agreed prices. D-202 supersedes D-093's no-options rule.

**Faq** (Policies and FAQ section): `faq_id, question, answer, sort, active`

**BlogCategories** (BLOG-02, D-229; BLOG-17, D-240; BLOG-28): `blog_category_id, name, slug, description, sort, cover_file_id, icons, heading_style, invitation, created_at, updated_at`. `icons` is up to 3 hero icon names separated by commas; `heading_style` is `page` (default) or `darkAccent`; `invitation` is an optional line of up to 140 characters shown under the name on the category's card and page. `setup` adds Homesteading and Recipes the first time it makes the tab, and adds missing columns to an older tab.

**BlogAuthors** (BLOG-AUTHORS-01, D-271): `author_id, name, about, image_file_id, created_at, updated_at`. The people who write posts. Names are unique. Only authors of published posts are in the public copy. The script adds this tab on the first blog save.

**Posts** (BLOG-02, D-229; BLOG-22, D-249; BLOG-24, D-250; BLOG-23, D-251; RECIPE-LINK-01, D-252; PAGES-01, D-254; BLOG-AUTHORS-01, D-271): `post_id, slug, title, excerpt, blog_category_id, status, body, cover_file_id, cover_alt, published_at, disclosure, publish_at, recipe_json, no_ads, recipe_good_id, kind, show_in_menu, author_id, created_at, updated_at`. `author_id` is the post's author in **BlogAuthors**; blank, or an author who is gone, means the default author, and pages have none. `kind` is `post` or `page` (blank on older rows means `post`). A page (like Our story, web address `our-story`, which can't change) lives at `/blog/<slug>/` with no date, category, recipe card or schedule, and stays out of Latest posts, category pages and the feed; `show_in_menu` is `TRUE` to list it in the site menu while it's published. Posts and pages share web addresses, so no two can use the same one, and `about`, `privacy` and `category` are kept for the blog. `no_ads` is `TRUE` to keep ads off the post. `recipe_good_id` is blank, or the good whose recipe is the post's recipe card: a live link, so the shop script builds the public card from the good each time it writes the post's copy, and saving the good updates it. `recipe_json` (BLOG-24's typed card) is no longer read; old values stay in the Sheet. `disclosure` is `TRUE` to show the affiliate disclosure at the top of the post (BLOG-10). `publish_at` is blank, or the ISO time a draft publishes by itself (a scheduled post); the shop script's 10-minute timer publishes it and clears it. `status` is `draft` or `published`; `body` is HTML of at most 45,000 characters so it fits one Sheet cell. Publishing also writes the public copies `blog/current` (every published post's summary and the categories) and `blogPosts/{slug}` (one post's body), which anyone may read.

**RecipeIngredients:** `good_id, line_no, ingredient, qty, unit, note`

**FormQuestions** (order-level questions): `question_id, label, print_label, type (choice|text|longtext|number|date), options (pipe-separated, optional +amount), required, scope (all|good|category), scope_ids, sort, active`

**BlockedDates:** `date, reason`

**Drops** (pre-orders, D-082): `drop_id, name, message, pickup_date, opens_on, closes_on, goods_json, ended`. Since DROP-PICKUP-01 (D-265) it also has optional `pickup_from` and `pickup_until` (`HH:MM`; only the first means one set time). Since DELIVERY-01 (D-268) it also has `own_pickup_instructions, pickup_instructions, delivery, delivery_fee, delivery_limit, delivery_from, delivery_until`, and Goods has `hand_to_customer`. `goods_json` lists each good with optional `minQty`, `maxQty` and `qty` (how many in all). An order from a drop stores its `drop_id`. Since DR-01 (D-088) it also has `photo_file_id` (the drop photo in Storefront/Drops), each `goods_json` item has `featured`, drops may not overlap, and the storefront shows one drop: an open drop's hero, its Featured items and its goods replace the cover, Featured and Menu; an upcoming drop gets a teaser hero. Settings key `storefront_requests` (default FALSE) turns storefront Requests on; while off, goods outside a drop offer only Message to order.

**Messages** (Message to order, D-083, D-198): `message_id, good_id, good_name, name, email, phone, message, answered, archived, created_at, updated_at`. Written by the public `message.send`; the baker reads active messages in Inbox > Messages. Blank `archived` cells mean active. Archived messages keep their contents and answered state and appear only in Inbox > Archived.

**Gallery** (storefront Gallery, D-116, D-162): `gallery_id, good_id, image_file_id, sort, caption, created_at, updated_at`. `image_file_id` is blank when the photo is the good's own. Good-linked photos use the good's current name; standalone uploads leave `good_id` blank and require an uploaded photo and a caption of up to 160 characters. Standalone photos do not depend on a good's status. `setup` adds the caption column without moving or changing existing cells.

**Reviews** (Customer reviews, D-116, D-198): `review_id, stars, name, review, shown, archived, created_at, updated_at`. Written by the public `review.submit`; the baker shows up to 6 active reviews in Inbox > Reviews. Blank `archived` cells mean active. Archiving sets `shown` to FALSE; restoring leaves it FALSE. Archived reviews never reach the storefront.

**Adjustments:** `adj_id, name, kind (tax|fee|discount), mode (flat|percent), amount, taxable (fees only), coupon_code, active, auto_apply`

**Customers:** `customer_id, name, email, phone, notes_internal, first_order_date` (upserted by email or phone on each order)

**Orders:** `order_id, order_number, status, source (customer_form|manual|instant), customer_id, customer_name, customer_email, customer_phone, due_date, due_time, fulfillment (pickup|delivery|shipping), address, answers_json, customer_notes, internal_notes, photo_file_ids, subtotal, adjustments_json, total, deposit_required, amount_paid, balance_due, invoice_token, invoice_sent_at, invoice_first_viewed_at, customer_marked_paid_at, paid_at, completed_at, receipt_pdf_file_id, canceled_by_customer_at, balance_reminded_at, pickup_reminded_at, drop_id, delivery_fee, delivery_notes_accepted_at, thank_you_sent_at`

**OrderItems:** `order_id, line_no, good_id, good_name (snapshot), variant, qty, unit_price, line_total, item_note, due_date, order_status`. The last two columns are copies the script refreshes on every order change, so the baker can build their own pivot tables and reports directly in Sheets. Custom one-off lines (no good) are allowed on manual orders. `addon_for` holds the parent line's `line_no` on an add-on line and is empty otherwise; an add-on line's `qty` always equals its parent's (ADDON-01, D-192).

**Payments:** `payment_id, order_id, date, amount, method (venmo|zelle|cashapp|paypal|cash|other), note`

**Sessions:** `token_hash, device_label, created_at, last_used_at, expires_at`

**Log:** `ts, level, action, message` (trim to 2,000 rows)

### Status model

`Request` (not verified fully paid) → `Paid` (recorded Payments cover a known positive total) → `Complete` (handed off). `Canceled` releases reserved stock and capacity, once. This owner-approved policy (PAY-WORKFLOW-01, D-184) replaces review-before-invoice, including for drops and test orders.

Every new storefront order starts as `Request`; a known positive total immediately issues the full-balance invoice and **Pay now** link. Custom/unpriced and zero-dollar work stays unresolved until the baker prices or otherwise resolves it. No Pay Later control. Sending an invoice or reporting payment never proves payment. The baker checks the receiving account and records the actual amount; partial payments remain Requests.

**Payment authority:** sum actual Payments, not cached `amount_paid` or a stored status. Removing money or raising an unfinished order's total beyond coverage returns it to Request. No override may mark unpaid work Paid or Complete. Legacy Pending Deposit/Confirmed values remain readable but unfinished underpaid records appear in Requests. Preserve Complete/Canceled history; underpaid historical Complete orders are excluded from production and calendar outputs. No bulk rewrite of old rows or deposit settings.

**Open orders** = verified, fully paid unfinished work. Printing, Bake List, fulfillment calendar events, delivery routes, pickup reminders and automatic completion all require full positive payment. Requests cannot be added to production reports.

**Payment deadline:** `payment_policy_days` is a whole number 0–365, default 3. Save `payment_due_date` on each new order, calculated in shop-calendar days before pickup/delivery. The whole deadline day is available in the shop timezone; checkout closes afterward, including drops, even with stock left. Later policy or pickup-date edits do not move an existing deadline. Only an explicit order-deadline edit changes it, clearing `payment_reminded_at` and `payment_overdue_alerted_at`. Legacy blanks stay blank until explicitly assigned.

**Overdue orders:** show a persistent admin warning and send a deduplicated owner email through the daily job. Check the payment account and cancel by hand; never auto-cancel or release stock on a timer. Customer copy: “Payment must be received by [date]. Unpaid orders will be canceled and cannot be fulfilled.” This does not promise automatic cancellation. Farmstand is unchanged.

**Schema 16:** add Orders columns `payment_due_date`, `payment_reminded_at`, `payment_overdue_alerted_at` and Settings key `payment_policy_days`. Keep old deposit and balance-reminder fields as history. Additive setup preserves existing values and customized report tabs.

**Schema 24 (D-265):** add Drops columns `pickup_from`, `pickup_until` and Orders column `pickup_ready_sent_at` (when the Pickup is ready email went out). They add themselves on the first save; no setup run is needed.

## 5. Sign-in, one-shop model and security

### 5.1 What a shop is

A **shop** = one Google Sheet + one Drive folder tree + one Apps Script web app deployment, all owned by one baker. The **shop ID** is the deployment ID taken from the web app URL `https://script.google.com/macros/s/ID/exec`. The app validates the ID against a strict pattern and only ever calls URLs of exactly that form, so a crafted link cannot point the app at an arbitrary server. v1 has one shop: its web app URL is the `SHOP_URL` repository variable, read at build time, and an empty or invalid value shows 'This shop isn't set up yet' instead of calling anything. Customers reach the shop at the site's home page. Every API call still takes the shop ID as a parameter, and session tokens are stored by shop ID, so more shops can be added later. v1 supports consumer Google accounts; Workspace domains that block public web apps are unsupported.

**Endpoint classes:** *public* (no auth): `ping`, `storefront.get`, `order.submit`, `message.send` (D-083), `invoice.get`, `invoice.markSent`. *Admin* (session token required): everything else.

### 5.2 Google sign-in with a long-lived session

1. 🔧 The app owner creates one free Google Cloud project and one OAuth 2.0 Web client ID, with the site origin as an authorized JavaScript origin and only the `openid` and `email` scopes. It is public by design and lives in the `GOOGLE_CLIENT_ID` repository variable; the site build reads it, and `npm run build:script` bakes it into the script bundle as a constant. (Confirm Google's current consent-screen and verification rules for these basic scopes before launch.)
2. The admin login screen loads Google Identity Services and shows the sign-in button. On success the browser holds an ID token (JWT).
3. The browser calls the shop's `auth.login` with the token. The script verifies it with Google's token-info endpoint and checks that `aud` equals the client ID, the token is unexpired, `email_verified` is true, and `email` equals `Session.getEffectiveUser().getEmail()`, which is the shop owner, or is listed in the private `admin_emails` Settings row (D-124: the owner and the baker both sign in to one shop).
4. The script creates a random 256-bit session token, stores only its SHA-256 hash in the Sessions tab with a 30-day sliding expiry (at most 3 active sessions), and returns the raw token once.
5. The browser keeps the token in `localStorage`, keyed by shop ID, and sends it in every admin request body. ID tokens last about an hour, which is why a server session is used.
6. Sign out deletes the session row and the local token.

### 5.3 iPhone fallback: device pairing

A Home Screen web app keeps its storage separate from Safari, and Google sign-in inside installed web apps has had inconsistent reports. Build pairing regardless: while signed in, Settings creates an 8-character code valid for 5 minutes (stored in `CacheService`); the login screen accepts it through `auth.pairRedeem` and receives a session token. The owner can sign in once in Safari and pair the installed app. Phase 0 decides which path is primary.

### 5.4 Abuse protection for the public form

- Hidden honeypot field plus a minimum fill time of 3 seconds; reject silently on failure.
- Server-side rate limits with `CacheService`: at most 1 submission per 60 seconds per email or phone, and 60 per day per shop; return a friendly message when exceeded.
- Validate and trim all fields; cap lengths (name 80, notes 1,000, address 200); allow at most 3 photos of 800 KB each after the browser resizes them to 1,280 px JPEG.
- Recompute prices, availability and stock on the server; reject on mismatch.
- Never return the owner's email, session data, or any customer other than the one tied to a valid invoice token.

### 5.5 Secrets, permissions and privacy

- **Script Properties** hold optional secrets only: `ONESIGNAL_APP_ID` and `ONESIGNAL_API_KEY` for a baker who chooses OneSignal with their own free app. Never share one key across shops and never commit any secret.
- **Script permissions** are declared in `appsscript.json`: spreadsheets, drive, documents, send mail, external requests, triggers and user email. The consent screen will say Google has not verified the app, because it is the baker's own unpublished script. The wizard must explain why this is safe (it is their copy, with readable code) and show how to continue.
- **Drive sharing:** goods photos and the logo are link-view and unlisted so the storefront can show them; inspiration photos are link-view with unguessable IDs; recipes, receipts and backups stay private.
- Invoice tokens are 24 or more random characters, never derived from the order number.
- The site's operator cannot see any shop's data; say so on the landing page. Add a short privacy note to the order form describing what is collected and why.

## 6. Backend API contract and server rules

**Envelope:** the request body is JSON `{action, token?, payload}` sent as `text/plain`. The response is `{ok:true, data, version, serverTime}` or `{ok:false, error:{code, message}, version}`. Error codes: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` (stock or availability changed), `UNAVAILABLE_DATE`, `RATE_LIMITED`, `SERVER`. `GET` with `?action=ping` is allowed for health checks.

### Public actions

| Action | Input | Output |
| --- | --- | --- |
| `ping` | none | script version, shop name, whether setup is complete |
| `storefront.get` | none | public settings (including About, policies, contact and social links), the shop theme (`ShopTheme`, Section 15.4), categories, sellable Active goods in `sort` order with `featured` (image URL, options, price rules), active FAQ entries, form questions, blocked dates, and per-date remaining capacity and stock for the booking horizon |
| `order.submit` | customer, due date and time, fulfillment, address, lines (good, option choices, quantity, note), answers, notes, photos, honeypot, elapsed time | order number, total and private order token; saves Request, including drops, with immediate full-payment instructions for positive known totals and a saved payment deadline (D-184) |
| `invoice.get` | invoice token | that order's summary, the shop theme, payment instructions and receipt data; records the first view and alerts the owner once |
| `invoice.markSent` | token, method, note | acknowledges the customer's 'I sent payment' and alerts the owner |

### Admin actions (session token required)

| Group | Actions |
| --- | --- |
| Auth | `auth.session` (checks the token, returns `expiresAt`), `auth.pairCreate`, `auth.logout`. `auth.login` and `auth.pairRedeem` need no session because they create one; each checks its own proof (a Google ID token or a pairing code). |
| Orders | `orders.list` (filters: status, date range, search), `orders.get`, `orders.save` (create or edit), `orders.setStatus`, `orders.addPayment`, `orders.sendInvoice`, `orders.duplicate`, `orders.cancel` |
| Goods | `goods.list`, `goods.get`, `goods.save`, `goods.archive`, `goods.addImage`, `goods.removeImage`, `goods.reorderImages`, `goods.uploadImage` (legacy cover replacement), `goods.linkImage` (from a pasted Drive link), `goods.createRecipeDoc`, `goods.recipePreview`, `goods.saveIngredients`, `goods.reorder` (ordered good IDs; rewrites `sort`) |
| Setup data | `faq.save`, `faq.reorder`, `categories.list`, `categories.save`, `categories.reorder`, `tags.list`, `tags.save`, `tags.reorder`, `questions.save`, `adjustments.save`, `blocked.save`, `settings.get` (includes the shop theme), `settings.save` (validates `accent_color`, `tint_color` and the `exact_buttons_*` switches; when any changes, rebuilds and returns the shop theme) |
| Reports | `reports.openOrders`, `reports.bakeList`, `reports.exportCsv` |
| Inbox | `messages.list`, `messages.answer`, `messages.archive` (`messageId`, `archived`), `messages.delete` (`messageId`); `reviews.list`, `reviews.show`, `reviews.archive` (`reviewId`, `archived`), `reviews.delete` (`reviewId`). Lists include archived records for the admin. Permanent deletion requires the record to be archived; the script rechecks this inside the write lock. |
| System | `push.test`, `backup.run`, `system.checkUpdate` |

### Server rules

- **Availability.** A due date is orderable only if it is not blocked, falls inside the lead time and booking horizon, orders are not paused, and the day's non-canceled order count is below the daily cap. For each good: the date must match `available_dates` and `available_weekdays` when set; stock must cover the quantity under `stock_mode` (`total` or `per_date`). Requests reserve stock and capacity the moment they arrive; canceling releases them. Admin edits may override these checks with a warning.
- **Totals** (integer cents): line total = unit price x quantity; options do not change the price (D-202). Discounts apply to the subtotal; fees are added; tax applies to subtotal minus discounts plus fees marked taxable; round half up per line. New invoices ask for the full outstanding balance, ignoring old deposit settings. A good with `variable` or `none` price leaves the order total empty until the baker prices it; unknown or zero totals cannot be invoiced or treated as paid.
- **Payment deadlines:** recompute and validate the payment cutoff inside the submission lock, including stale carts and drops that bypass ordinary lead time. “Ordering is closed for this pickup or delivery date” is distinct from “Sold out.” Do not silently backfill legacy deadlines.
- **Theme.** `Theme.ts` calls `buildShopTheme(accent_color, tint_color, exact buttons)` from `src/logic/theme.ts`. Cache the result in `CacheService` for 6 hours under the key `theme:{accent}:{tint}:{THEME_GENERATOR_VERSION}` (with `exact-light`, `exact-dark` or `exact-lightdark` before the version when exact buttons are on); a cache miss rebuilds it. `settings.save` with a new accent or tint clears that cache and the storefront cache.
- **Caching.** Cache `storefront.get` for 5 minutes in `CacheService` and clear it on any write to settings, goods, blocked dates or orders. Admin reads load whole tabs through one helper layer (`readTable`, `appendRow`, `updateRow`, batched `setValues`); that is comfortable to roughly 5,000 rows per tab.
- **Time.** All date logic runs in the shop timezone with `Utilities.formatDate`.
- **Versioning.** The script exports `SCRIPT_VERSION`; the app holds `MIN_SCRIPT_VERSION` and shows an update prompt when the script is older.
- **Logging.** Write unexpected errors to the Log tab and return a generic message to the client.

## 7. Goods registry: Drive photos, recipe Docs and Sheet integration

Every good is one row in the Goods tab, with up to six photos in Drive and its recipe in Google Docs, so the baker can use all of it in Google's own apps with or without BakeDesk. Boxes and add-ons use the same photo management. The app creates and manages these assets; it never locks them in.

**Add-ons (ADDON-01, D-192):** the Goods screen has a third tab, **Add-ons** (`?type=addons`), next to Goods and Boxes. An add-on has a name, description, tags, photo, status (Active, Hidden or Archived), a fixed price ($0 shows as **Free**) and the same stock choices as goods; its editor lists the goods and boxes it is **Offered on**. A good or box editor has an **Add-on options** section to pick up to 10 add-ons and set their order. Add-ons never appear on the Menu, in Featured, in drops, on the Farmstand, in the Gallery or inside a box. An add-on offered on any good can't be deleted. An add-on's **Always included (free gift)** switch hides its price and saves it at $0; customers always get it and can't untick it (ADDON-02, D-193).

```
BakeDesk - {Shop name}/       renamed when the shop name changes (D-120)
  Goods/{good name}/          one folder per good, renamed with the good; its recipe Doc (private) sits here
    Photos/                   the baker's photos of that good, link-view, unlisted
  Customer inspiration/
    {order number}/           the customer's inspiration photos, link-view, unguessable IDs
  Storefront/                 logo, hero and Our story photos, link-view
    Drops/                    drop photos
    Gallery/                  gallery uploads
  Receipts/                   private PDF invoices and receipts
  Backups/                    weekly copies of the Sheet
```

| Asset | Stored as | Usable without the app |
| --- | --- | --- |
| Good's details | A row in the Goods tab | Edit, filter and sort in Sheets |
| Photos | Images in `Goods/{good}/Photos`; ordered `images_json` list, with `image_file_id` and `image_url` mirroring its first photo | Open in Drive; show the cover in Sheets with an `IMAGE()` formula in a `*_preview` column the script never overwrites |
| Recipe method | Google Doc in `Recipes`; `recipe_doc_id` and `recipe_url` in the row | Edit, comment, share and print in Docs |
| Ingredient quantities | `RecipeIngredients` rows | Scale and total in Sheets |
| Orders | `Orders` and `OrderItems` tabs | Pivot tables and charts in Sheets |
| Receipts | PDFs in `Receipts` | Email or print from Drive |

### Photo flow

1. After saving a good, box or add-on, the baker taps **Add photo** (a Mantine `FileButton` that accepts `image/*`, so iPhone offers the camera or library). Up to six photos include the cover (GOOD-PHOTOS-01, D-197).
2. The browser resizes to at most 1,600 px on the long side as JPEG at quality 0.8. The saved photo appears in the editor without losing unfinished changes to the other fields.
3. `goods.addImage` sends the base64 image. The script saves it in `Goods/{good}/Photos` as `{good-name}-{id}.jpg`, sets sharing to 'anyone with the link can view', and appends `{fileId, url}` to `images_json`. The first photo is the cover, mirrored in `image_file_id` and `image_url`.
4. `image_url` is `https://drive.google.com/thumbnail?id=FILE_ID&sz=w1000`, with `https://lh3.googleusercontent.com/d/FILE_ID=w1000` as the fallback. Spike S5 (Section 12) decides which one loads reliably from the GitHub Pages site inside an installed iPhone app.
5. **Move earlier/later** changes the photo order through `goods.reorderImages`; **Remove photo** confirms before `goods.removeImage` detaches the image. Removal keeps its Drive file and sharing unchanged. Removing the cover promotes the next photo; removing the last clears the cover. Locked writes cap the list at six and reject stale/foreign reorder or removal requests.
6. Existing rows with a blank photo list use their original cover; an explicit empty list means no photo. The legacy `goods.uploadImage` action still replaces/trashes only the old cover and preserves extra photos. Deleting a good retains its existing confirmation rules. Pasted-link reuse (`goods.linkImage`) remains a separate planned action.
7. Public details share a native scroll-snap gallery: swipe, quiet arrows, small position dots and keyboard navigation; no autoplay. One photo has no controls, and no photos uses the existing stand-in. Cards, small rows and the shop's separate Gallery remain cover-only. The gallery reserves a 4:3 frame, loads photos on demand, honors reduced motion and retains the existing Drive-image retry/error display. No new carousel package.

### Recipe flow

- `goods.createRecipeDoc` creates a Google Doc in `Recipes` titled `Recipe: {name}` with headings Yield, Ingredients, Method and Notes. If `RecipeIngredients` rows exist, it writes them into the Ingredients section as a table, labeled as a snapshot.
- The app's Recipe tab shows the ingredient table with a batch multiplier (x0.5, x1, x2, custom) that scales quantities live, a **Doc preview**, and an **Open in Google Docs** button. For the preview, `goods.recipePreview` exports the Doc as HTML through Drive's export URL using the script's own OAuth token, and the app sanitizes it with DOMPurify. The preview strips the Doc's own colors and fonts so it follows the app theme.
- **Single source of truth per kind of content:** the method and formatting live in the Google Doc and are edited there; ingredient quantities live in `RecipeIngredients` and are edited in the app or the Sheet. Editing ingredients does not rewrite the Doc automatically. A 'Refresh ingredients in Doc' button that rewrites only the section under the Ingredients heading is a late-phase option.
- **Production math (Phase 8):** the Bake List can total ingredients by converting ordered quantities (`qty x pieces_per_unit`) into batches using each good's `yield_qty`, then summing `RecipeIngredients` into a shopping list.

### Catalog behavior

- **Options (GOOD-OPTIONS-01, D-202):** a good's Sale settings has an **Options** field, one type per line. All types share the good's price, ingredients, recipe, stock and quantity limits. Customers choose one; boxes and add-ons do not gain options. The baker's order editor can select an offered option for a new line or change a saved choice, while leaving old choices and prices intact by default.

- **Customer notes (GOOD-NOTES-01, D-194):** a good or box's Sale settings has an **Allow customer notes** switch, off by default. It controls only that good's optional item note before adding it to an order. It does not change order-level notes, form questions, inspiration photos or past orders.

- The Goods screen shows a photo grid with search, category filter, a sellable toggle, a status chip (Active, Hidden, Archived) and a Featured star.
- **Curation:** 'Reorder' mode lets the baker drag goods by a handle to set the storefront order (saved with `goods.reorder`). Every handle also has 'Move up' and 'Move down' buttons, for screen readers and as the fallback. Drag needs a package (for example `@hello-pangea/dnd`, which Mantine's docs use); ask the owner before adding it. Featured goods show in their own section at the top of the storefront.
- A good's detail has four tabs: Overview (photo, name, description, allergens), Sale settings (price, options, availability, stock), Recipe, and Orders (open orders that include it).
- A weekly time-driven trigger copies the Sheet into `Backups` and keeps the latest four; photos and Docs are already ordinary Drive files.

## 8. Admin app screens and behaviors

A bottom tab bar holds six tabs: **Orders**, **Drops**, **Farmstand**, **Goods**, **Inbox** and **Settings** (ADMIN-ORDERS-02, D-201). `#/admin` opens Orders. Every screen is designed for one thumb on a 390 px iPhone. From tablet width (768 px) up, the same six appear in a side navigation, with each list page's view tabs as links nested under its section (Goods lists, Inbox pages; focused flows like the good editor keep their own tabs), and content is capped at 960 px (D-038, D-043). Section 14.3 names the Mantine component for each pattern below.

| Screen | What it does |
| --- | --- |
| **Orders list** | The Orders tab (`#/admin/orders`). Segments: Requests (with a count badge), Open, Complete, All. Search by name, phone or order number, beside **Filter by drop** (All orders, each drop, No drop). While a drop is open (not a test drop) the filter starts on it; a choice the baker makes stays until they leave Orders. A **Bake & print** button opens the Print Center. Sorted by due date. Each card shows customer, due date and time, an item summary (for example '2 dz Chocolate Chip +1'), a status chip, balance due and, for drop orders, a badge in the drop's color with its first icon and name. |
| **Drops** | The Drops list: drops grouped Current, Upcoming and Past, each card with the drop's first custom icon (else the Drop icon) on the left. |
| **Drop page** | One drop (`#/admin/drop?id=`): its details (the drop editor), with a **See orders** link that opens Orders filtered to it. |
| **Bake & print** | `#/admin/print`: the Print Center (Section 9) with **Print for**: By date, or one drop. It starts on the drop that's open, else By date. For a drop it prints only that drop's orders, with no dates to pick, and shows the delivery route for its pickup day. | Pull to refresh; poll every 60 seconds while open and update the app badge where supported. |
| **Order detail** | Payable Requests give **Confirm payment received**, with an editable actual amount/method; unpriced/legacy unsent orders retain pricing and invoice actions. Paid gives **Mark complete**. Show saved deadline or **Payment deadline not set**, partial payment, unverified claim, and a prominent overdue warning with actual balance and check-then-cancel instructions. Retain customer, fulfillment, items, answers, photos, notes, payment history, private link, text/email/receipt and overflow actions. |
| **Order editor** | A new order picks its drop (current or upcoming; the pickup day fills an empty due date). Find or create the customer; pick fulfillment date/time with availability warnings; add goods/custom lines, questions, adjustments and notes. New manual orders choose Nothing yet or Paid in full; the latter records an actual payment. Partial payments are recorded from the order detail. No deposit controls. Existing orders have a separate explicit payment-deadline field; changing pickup or policy alone preserves it. |
| **Request review** | The editor opened on a customer request, where the baker prices any variable-price goods and taps 'Send invoice'. The invoice is emailed when an email exists; otherwise the share sheet opens with the invoice link and a prefilled message. |
| **Ordering rules** (under Settings) | The **Pause orders** switch and blocked days with a reason. Replaces the old Schedule tab, whose month calendar was removed (D-190). |
| **Inbox** | **Messages**, **Reviews** and a shared **Archived** tab, switched at the top and available in the desktop side navigation. Active lists offer **Archive**, never Delete. Archive moves the item immediately without a confirmation. Archived items offer **Restore** and **Delete**; Delete opens **You want to delete this?** with **Delete** and **Cancel**. Restoring returns the item to its original list; restored reviews stay hidden until shown again. The Inbox badge counts only active unanswered messages. |
| **Goods** | The catalog grid and good editor from Section 7. |
| **Brand** (under Settings > Storefront, D-110) | Who the shop is: the logo (SF-01), shop name, **Our story** (text and one photo), contact email and phone to show, and social links (label and `https://` URL). |
| **Storefront content** (under More) | Edit what customers see besides goods and brand: the top of the storefront and the **hero image** (SF-02), news banner, Policies (long text), ordering, the special request panel, the **Gallery** (3 to 6 good photos or standalone uploads with their own captions, D-116, D-162) and FAQ (add, edit, hide, reorder questions). **Reviews** lives in Inbox: active reviews best stars first, Show on storefront (up to 6), Archive and a Take reviews switch. Permanent deletion is only in Inbox > Archived. A 'View storefront' button opens `#/` in the browser. |
| **More** | Shop profile; **Appearance** (logo, cover, accent color with live preview and reset to default, and this device's light, dark or automatic choice; Section 15.6); **Storefront content** (above); storefront link, copy button and a QR code to save; availability rules; deposit and payment methods with an invoice preview; order-form questions; adjustments and coupon codes; notifications (email toggle, push provider, test button); devices (pairing code, active sessions, sign out); data (open the Sheet, open the Drive folder, run a backup, export CSV); about (versions and update check). |

**Cross-cutting behavior:**

- While a whole screen loads (the 1 to 3 second script cold start), show `BakeryLoader` in the page area; use Mantine `Skeleton` only for a part of a screen that is already open (D-123).
- Status changes update the screen immediately and roll back with an error toast if the server rejects them; offer an undo toast for status changes (`@mantine/notifications`).
- Confirm every destructive action (cancel, archive, delete) with a `@mantine/modals` confirm dialog whose confirm button uses the error color. Exception: Inbox Archive is immediate and reversible; only permanent Delete asks for confirmation there (D-198, owner-approved).
- Show an offline banner and disable writes when offline; reads come from the persisted cache.
- Label every form field, keep focus order logical, and meet WCAG AA contrast in both color schemes with any accent color (Section 15.7 tests this).
- Respect the iPhone's Reduce Motion setting (Mantine `respectReducedMotion: true`).

## 9. Printing and reports (priority feature)

**Bake & print** (from Orders) opens the **Print Center** for one drop's orders, starting on the drop that's open, or for dates (D-190, D-201), with two reports: the **Open Orders sheet** (who ordered what, with details) and the **Bake List** (total quantity of each item regardless of order). Each shows an on-screen preview, then prints.

### 9.1 Shared print rules

- The preview uses the same React components as the printout, styled by `print.css`. The Print button calls `window.print()`, which opens the iPhone print sheet (AirPrint, or Save as PDF from the share control).
- `@media print` hides all app chrome. Set `@page` margins to 0.4 in and request landscape for the Open Orders sheet. iPhone WebKit may ignore the orientation hint, so design both reports to read well in portrait; treat portrait as the guaranteed baseline and verify in spike S4.
- Report titles and the shop name in Caladea (the heading font), table text in Source Sans 3 (the body font) (D-071).
- Black on white, at least 10 pt, 1 px table borders, whatever the shop's accent color or the device's color scheme. `print.css` resets Mantine's color variables to black and white inside `@media print`; this is the one place color literals are allowed.
- The header row repeats on every page (`thead` as `table-header-group`), rows never split across pages, and day headings stay with their first row.
- Header: shop name, report title, filter summary and printed timestamp. Footer: totals.
- Every report offers **Download CSV** (built in the browser from the same data) next to Print.

### 9.2 Open Orders sheet

**Filters:** date range with presets (Today, Tomorrow, This week, Next 7 days, Next 30 days, Custom); verified Paid orders, optionally paid Complete orders; group by due date (on by default); toggles for contact info (on), balance due (on) and internal notes (off). No Include Requests option; even an old client requesting it cannot add unpaid work.

**Columns:** Done checkbox | Due (date and time) | Customer and phone | Items (one line each: quantity x name, variant, item note in italics; an add-on sits indented just under its good as `+ 3 × Gift box`) | Details (order-form answers using each question's `print_label`, customer notes, internal notes if on, and the pickup or delivery address) | Fulfillment | Balance due.

**Order:** due date, then due time, then customer name. Day heading rows read like 'Sat Dec 19 · 2 orders'. The footer shows total orders and total balance due.

### 9.3 Bake List (production summary)

**Filters:** the same date presets and statuses; 'Split by day' (on by default when the range spans more than one day; when on, each day is listed with no range total, and when off, only the range total shows, D-212); toggles to show order count per item and item notes.

**Aggregation:** group lines by good plus normalized variant (trimmed, collapsed spaces, case-insensitive); custom one-off lines group by lowercase name. Add-ons get their own rows like goods. Sum quantities and show just the number ordered (no unit or pieces column, D-207). A box is packed, not baked: it never gets a bake row; each good inside it adds `boxes x qty in each box` to that good's Qty, with a note like 'Includes 6 for boxes'. A separate **Boxes to pack** table at the bottom lists each box, how many to fill and what goes in one box (split by day like the bake rows). Sort by category order, then name, then variant. Omit anything with a zero total.

**Columns:** Done checkbox | Item (name and variant) | Total quantity | Orders (count, optional) | Notes (distinct item notes, joined).

### 9.4 Live reports inside Google Sheets (nice to have, Phase 4)

`setup()` adds 'Report: Open Orders' and 'Report: Bake List' only when missing. New formulas join OrderItems to Orders and aggregate actual Payments, require a positive covered total, and exclude canceled and test orders. B3/B4 set the dates; B6 optionally includes fully paid Complete orders. Old/customized tabs are not overwritten and may retain unsafe unpaid-order rules: use the app's Print Center until the owner explicitly preserves and refreshes those report tabs (see SETUP). No source data is deleted.

### 9.5 Test fixture (commit as `tests/fixtures/seed.json`)

Goods: Chocolate Chip Cookies ($18 per dozen, 12 pieces per dozen), Snickerdoodle Cookies ($18 per dozen, 12 pieces per dozen), Sourdough Loaf ($9 each, saved Flavor: Plain +$0, Rosemary +$1). Historical deposit mode: 50 percent, ignored by the payment-first workflow. No tax or fees. The fixture retains its original accent independently of the current default.

| Order | Customer | Due | Status | Lines | Paid |
| --- | --- | --- | --- | --- | --- |
| A | Maya Lopez | Sat 2026-12-19 10:00, pickup | Paid | 2 dz Chocolate Chip; 1 Sourdough (Plain); note: no nuts | $45.00 |
| B | Jon Reyes | Sat 2026-12-19 11:30, pickup | Paid | 1 dz Chocolate Chip; 1 dz Snickerdoodle; note: gift box | $36.00 |
| C | Priya Shah | Sun 2026-12-20 09:00, delivery to 12 Oak St | Paid | 6 Sourdough (Rosemary) | $60.00 |
| D | Sam Webb | Sun 2026-12-20 14:00, pickup | Request | 2 dz Snickerdoodle | $0.00 |
| E | Lena Ortiz | Sat 2026-12-19 | Canceled | 3 dz Chocolate Chip | $0.00 |
| F | Omar Diaz | Fri 2026-12-18 | Complete | 1 Sourdough (Plain) | $9.00 |

**Expected, range 2026-12-19 to 2026-12-20, default statuses:**

- **Open Orders sheet:** three rows in this order: A, B, C. All balances $0.00. Footer: 3 orders, $0.00 balance due.
- **Bake List, split by day:** Sat Dec 19: Chocolate Chip Cookies 3 (2 orders); Snickerdoodle Cookies 1 (1 order); Sourdough Loaf, Plain, 1 (1 order). Sun Dec 20: Sourdough Loaf, Rosemary, 6 (1 order). No range total after the days.
- **Bake List, not split:** Chocolate Chip 3; Snickerdoodle 1; Sourdough Plain 1; Sourdough Rosemary 6.
- **Old 'include Requests' input:** ignored; D never appears in production and Snickerdoodle remains 1.
- **Never included by default:** E (canceled) and F (outside the range and Complete).

## 10. Storefront, invoices, payments, notifications and reminders

### 10.1 Customer storefront (`#/`, the home page)

**Item photos (GOOD-PHOTOS-01, D-197):** the main good/box detail and the look-only box-content/add-on previews show the item's ordered photo list in the shared swipe gallery from Section 7. Public `imageUrls` contain only display links, never private Drive metadata; older menu copies fall back to `imageUrl`. Menu cards, Featured, Farmstand and small rows still use only the cover. Photo navigation never changes quantity, options, add-ons or ordering.

- **Special requests (SF-SPECIAL-01, D-196):** the special-request panel opens a short form instead of jumping to Contact. Keep its saved wording and switch; when switched on, it shows even without social links. Require name, email and request text (at most 1,000 characters); phone is optional. Submit immediately replaces the fields with the compact animated bakery loader and **Sending your request…**. Only after `message.send` confirms success show **Request sent** and **Your request has been sent. The baker will get back to you shortly.** Save a general message (`goodId: ''`) in the existing private Messages inbox and use the existing owner alert. Closing/reopening the dialog preserves draft and submission state while the storefront remains mounted, never cancels or repeats a send, and never automatically reopens it on completion. Keep fields on error with a deliberate retry; disable offline submission. No new order, endpoint, offline queue or guaranteed delivery after leaving the page. Existing spam defenses and alert delivery limits remain.

- **Item notes are opt-in (GOOD-NOTES-01, D-194):** show **Note for the baker (optional)** only when that good's saved `allow_customer_notes` is `TRUE`, including in drops and boxes. An older menu with no setting keeps it hidden. The script rechecks the saved setting inside the order lock; a stale or modified cart with a nonempty note for a good that no longer allows notes gets a plain `CONFLICT` response asking the customer to remove and re-add the good without the note. Never silently discard a typed note or change old order history.

- Loads `storefront.get` (cached) behind the full-screen bakery loader (D-123), and applies the shop theme it returns (Section 15.5). A sticky header bar shows the shop logo (if any), the shop name and the section links (SF-01); the hero image (`cover_file_id`, SF-02) sits above it and the tagline just below; an open drop's hero replaces it. The page also shows the announcement banner when on (text lined up with the page column; customers can close it with the button at its right, and it slides shut and stays closed for that text in the tab, SF-07), and a notice when orders are paused (menu stays visible, the request button is disabled).
- **Page order:** header, announcement, Featured items, the menu by category, About, Reviews (the baker's picks and a **Write a review** button, D-116), Gallery (3 to 6 photos, D-116), Policies and FAQ (FAQ as an `Accordion`), Contact and social links, then a footer with the shop name and a small 'Baker sign-in' link to `#/admin`. Sections with no content are hidden. While a drop is open and doesn't hide the Farmstand, the Farmstand moves to its own `/farmstand` page, which the top strip opens, so the drop's menu isn't mistaken for the Farmstand (SITE-01, D-223). The header's tab-style links jump to Featured items, Menu, About, FAQ and Contact (buttons that scroll; hash links would fight the router) and underline the section in view. On phones they sit behind a menu button that opens a side drawer. Featured goods also stay in the Menu.
- **Landing page (LANDING-01, D-270):** `annathanfarms.com` and the preview `/landing`. In order: a line for an open or coming drop, header (Blog, Farmstand), full-width photo hero with **Read the blog** and **Visit the farmstand**, the three newest posts, a Farmstand section with three goods and **View all farmstand items**, About, Contact footer. No goods for sale, no farmstand strip, no gallery, and it never forwards to the shop.
- **Gallery presentation** (SF-GALLERY-03, D-163): eyebrow **Life at Annathan Farms**, heading **Gallery**. Captions use the smaller sans-serif body typeface and sit over the bottom of the photo. Text is white at 80% opacity; a black fade reaches 65% opacity before the text starts and stays that dark behind the text. The fade covers only the caption container, not the whole image. Fixed neutral photo colors come from the generated default theme's high-contrast text colors, independent of the shop accent or mode. Long captions wrap and can grow the photo rather than being clipped.
- The uploaded shop logo is also the browser tab icon (SF-01). Every page keeps the static opaque 180 px PNG for the iPhone Home Screen icon; uploaded logos never replace it (D-205). The installed-app icon on Android and desktop also stays the built-in icon, because the web app manifest is fixed when the site is built.
- Goods grid in the baker's `sort` order, one part per category. Menu and Farmstand share search and filter controls (SF-FILTER-01, D-180): search names, descriptions and tag names (SF-FILTER-02, D-182), never ingredient lists; one single-choice **Category** picker narrows to that category, together with every search word. **All categories** removes the category restriction; there is no separate tags picker. Search and the standard Mantine `NativeSelect` sit in one row on every screen size, including phones (SF-FILTER-03). The picker contains only All categories and category names; use the browser's own list, with no custom popover, multi-select, filter-icon trigger or lazy-loading wrapper. Choices come only from the goods visible in that section before customer filtering, including sold-out and coming-soon goods, and stay stable during search/filter changes. An open drop limits Menu's choices to that drop's goods; Farmstand uses only its items and keeps its flat, view-only grid. Include a result count, **Clear filters**, clear-search and a no-results message. Each section's independent filters live in the page address so they survive a visit to a good; existing single-category Menu links still work (BK-08). Images load lazily from each good's `image_url` at a fixed aspect ratio with alt text. Price display: fixed price as the price, variable as 'starting at', none as 'ask the baker'.
- Good page (`#/good/GOOD_ID`, or `?drop=DROP_ID` for a drop's good; BK-08): photo, price and stock badge, tags, description, when it's offered, quantity available, allergens ("None" when the baker left them empty), an **Ingredients** disclosure, closed at first, with ingredient names only (only when the good's **Show ingredients** is on; SF-05), then option pickers, a quantity stepper honoring minimum, maximum and step, an item note, the good's **Add-ons**, each drawn like an **In this box** row (photo, name, "+$2.00 each" or "Free", tap for a look-only preview with its description and tags) set in behind a **+**, with a tick box beside it (a sold-out add-on is greyed out and says **Sold out**; on a box, add-ons come right after its contents and **Ingredients** comes last, below the note; ADDON-03), and 'Add to order' with the total including ticked add-ons. Each add-on is charged for every one of the good ordered. The same good with different add-ons is a separate cart line; the cart, checkout review, receipt, invoice and emails list each add-on just under its good, marked **+** (ADDON-01, D-192). An **Always included** add-on shows instead under an **Add-on** heading marked **Free**, with no tick box, is hidden when sold out, shows as **Free gift** in the cart and checkout, and the script adds it to every line of that good (ADDON-02, D-193). Adding goes back to the menu at the same spot.
- The cart lives in memory and `sessionStorage` and shows an estimated total labeled as an estimate the baker confirms. Customers see "cart" and "order", never "request" (D-092). While it has items, a full-width **request bar** (Mantine `ActionBar`) sits at the bottom of the menu and good pages with the number of items, the total, **View cart**, **Submit order** and **Cancel** (asks first, then empties the cart); a drop order gets its own row above it with **View order** and **Place order** (BK-09).
- **Request form steps** (a Mantine `Stepper`): (1) due date and time, with a calendar that shows only orderable dates (blocks, lead time, daily cap, per-good rules and stock) and time slots through a question; (2) pickup (saying the address comes once payment is confirmed, never showing it, D-267) or, where offered, delivery with an address checked against the baker's area (D-268); (3) the order-level questions, notes, and up to 3 inspiration photos when any chosen good allows them; (4) name, email and/or phone (at least one), the terms checkbox when required, and the privacy note; (5) review and submit, where a delivery order can change its address or switch to pickup, and ticks the delivery notes.
- Before submission show the full known amount, calculated payment deadline and cancellation policy. Known positive estimates use **Place order and pay** and plainly say full verified payment is required before fulfillment. Pressing the button opens **Payment required** immediately on the order screen, while the shop accepts the order. While the shop saves the order, the dialog shows the animated bakery loader with "Saving your order and writing up your invoice…". `order.submit` returns the saved order's invoice payment details in the same reply, so payment options appear as soon as the order is saved; only with an older script does checkout make a separate `invoice.get` call marked `checkout: true` ("Your order is in! Getting your payment options ready…"). A checkout call never stamps the first view or alerts the owner. The invoice page code loads in the background and never delays payment options (PAY-CHECKOUT-03, D-189). Payment links wait for a successfully created order and its validated invoice, never using an unaccepted order or estimated payment amount (PAY-CHECKOUT-02, D-187). **View invoice** becomes available once prepared and replaces checkout with the cached private invoice; no intervening **Order sent** success screen or second fetch is needed. Closing while preparing does not resubmit or reopen the dialog. Submission errors keep the form/cart; invoice errors retry only invoice preparation. Unpriced/zero orders wait for pricing without a payment prompt. Payment is confirmed only after the baker records receipt. On a `CONFLICT` error, refresh availability and keep everything the customer typed.
- Drops keep their shorter checkout and pickup details but follow the same immediate-pay/full-verification policy and payment cutoff. Private links use `/#/i/TOKEN` so the token never reaches the host (D-136, D-184).

### 10.2 Invoice page (`#/i/TOKEN`)

- Calls `invoice.get`, applies the shop theme, and shows branding, order number, payment state, fulfillment, lines, adjustments, full total, recorded payment, balance and saved payment deadline (or **Payment deadline not set** for legacy orders).
- Positive priced submissions issue payment instructions immediately. Unknown/zero and legacy unsent orders wait for pricing/invoice issuance, never counting as paid.
- **Checkout payment prompt (PAY-CHECKOUT-01/02, D-185/D-187):** a themed bottom sheet (centered dialog on larger screens) titled **Payment required** opens immediately from the order screen. The authoritative amount, saved deadline and configured payment links/copy details/cash notes fill in as preparation finishes. Say **Your order will not be fulfilled until full payment is received and verified.** A quieter **View invoice** opens the prepared invoice without a new prompt. Close or Escape dismisses without changing the order, returning focus to checkout; preparation continues and **Payment options** can reopen it once ready. Never offer fresh payment for canceled, Complete, overdue, unpriced/zero, unissued, already-reported or offline work. Ordinary saved invoice links do not automatically reopen the checkout prompt. Older checkout-history prompts still dismiss to the invoice's amount due.
- Payment remains above pickup/delivery and items after dismissal and on later visits. An unpaid issued order says **Payment required**, never the success-looking **Order received** or a legacy **Confirmed** badge; a claim says **Payment reported**, with the existing awaiting-verification notice. Clicking a provider link never records or claims payment.
- **Payment instructions** ask for the full remaining balance. Venmo, Cash App and PayPal retain their amount/order handoffs; Zelle shows the configured contact with Copy. Existing cash notes remain, but cash at pickup does not meet advance payment. No provider callback or new service is added; commercial fees may apply (D-184).
- **'I sent payment'** calls `invoice.markSent` and says **Payment reported - awaiting verification**. It never writes a payment. Overdue links remain readable and allow reporting earlier payment/contacting the baker, but suppress fresh payment instructions and do not promise fulfillment.
- **Receipt:** once any payment exists, a 'Print or save receipt' button uses `print.css` to show a receipt with the payments list. A PDF copy saved to `Receipts` in Drive when an order becomes Paid is a Phase 8 option.
- An unknown token shows a friendly not-found message in the default theme.

### 10.3 Owner notifications

**Events:** new request; invoice first viewed; customer tapped 'I sent payment'; payment overdue (once successfully emailed for each saved deadline). Overdue warnings remain visible even after an alert or a payment claim.

| Channel | How it works |
| --- | --- |
| Email | `MailApp` to the owner with a subject like 'New order request 2026-0042 for Sat Dec 19', a short summary and a deep link to `#/admin/orders/ID`. Counts against the 100-recipient daily quota. |
| Push, ntfy | The script posts to `https://ntfy.sh/TOPIC` with title, priority and a click link. `setup()` generates a random topic of at least 16 characters; the app shows a subscribe QR code and steps (install the free ntfy app, subscribe). Push arrives in the ntfy app, not inside the BakeDesk web app. |
| Push, OneSignal | Web push inside the installed web app, using the baker's own free OneSignal app (App ID and REST key stored in that shop's Script Properties). It needs iOS 16.4 or later, a Home Screen install, a permission prompt triggered by a tap, and a visible notification for every push (Safari does not allow silent push). Follow OneSignal's current docs, including a custom service-worker path and scope for a GitHub project-page URL. |
| In app | Badge count and 60-second polling while the app is open. |

Spike S3 tests both push options on a real iPhone. The one that delivers reliably becomes the default; record the result in `docs/DECISIONS.md`.

### 10.4 Customer emails and reminders

- **Optional logo heading (EM-02, D-176):** Settings > Messaging > Emails lets the baker choose Shop name (default), Main logo, Header logo or Second header logo from Brand. The private `email_header_logo` setting is blank for text, or `logo|header|header2`. The shared email layout and previews use that logo in its original colors, with the escaped shop name as alt text. Missing or invalid selected files fall back to the shop name. Customer emails and owner alerts share the choice; subjects, plain text, footer, header style and color choices stay unchanged.
- **Logo size and position (EM-03, D-181):** when a logo is selected, Logo height (pixels) accepts whole numbers 32 to 192 (default 96) and Logo position offers Left (default) or Center. Private settings `email_header_logo_height` and `email_header_logo_align` apply to the heading logo only, in customer emails, owner alerts and previews. Keep the image's proportions and constrain it to the email width. The text fallback stays left-aligned; the footer is unchanged. The script refuses invalid saved values; missing or unreadable Sheet values use the defaults.
- Emails send from the baker's Gmail with reply-to set to the baker: order request received (sent for every storefront request and drop order, test orders included, at most 4 a day per address, REQ-EMAIL-01, D-177, D-178), invoice, payment received (with receipt link) and reminders. Use plain HTML templates in `Notify.ts` that carry the shop name and the shop theme's light-mode `accent` and `text-on-accent` hex values for the header band and buttons (email clients need sRGB hex; Section 15.4 provides it). Body text stays dark on white for every email client.
- When a customer has no email, 'Send by text' opens the iPhone share sheet (or an `sms:` link) with a prefilled message and the invoice link.
- Initial, invoice and updated-invoice emails use the full balance and saved deadline/cancellation policy, not a recalculation from current policy. Overdue invoice emails ask the customer to contact the baker before sending new payment.
- The daily trigger around 08:00 shop time sends **one payment reminder the day before the saved payment deadline**, retrying through the due day after a failure or quota limit. Stamp only successful delivery; no late customer payment reminders. Pickup reminders require full verified payment. On a drop's pickup day the same job sends paid orders a **Pickup is ready** email, stamped in `pickup_ready_sent_at`; the baker can also send either email, or her own message, by hand from the drop (D-265). Last, Complete orders up to 3 days past their day get one thank-you email with a review button, if switched on (D-269). Keep switches, the 10-email reserve, phone-only **Needs reminder** and failure logging. Exclude canceled, completed and test work. The same job sends deduplicated overdue owner alerts, never automatic cancellation or stock release.

## 11. PWA and iPhone requirements

| Area | Requirement |
| --- | --- |
| Manifest | Generated by `vite-plugin-pwa`: name `{{APP_NAME}}`, short name, `id`, `start_url` of `./admin/`, `scope` of `./`, `display: standalone`, background and theme colors taken from the generated default theme (light `surface-background`), icons at 192 px, 512 px and 512 px maskable. Add a separate 180 px `apple-touch-icon` link. |
| HTML head | Viewport with `viewport-fit=cover`; `apple-mobile-web-app-capable`; status bar style; `apple-mobile-web-app-title`; light and dark `theme-color` from the default theme, updated at runtime to the active shop's `surface-background` for each scheme; an inline color-scheme script (Mantine `ColorSchemeScript` equivalent) so the right scheme is set before React renders. |
| Safe areas | Pad headers and the tab bar with `env(safe-area-inset-*)` (set on Mantine `AppShell` header and footer). |
| Install | iOS shows no install prompt. On admin routes in Safari, show a dismissible banner ('Tap Share, then Add to Home Screen') unless already running standalone (`navigator.standalone`). Never show it on storefront or invoice routes. |
| Storage | The Home Screen app's storage is separate from Safari's. The session token, last shop theme and color-scheme choice live in the installed app's own `localStorage`, along with the admin's copy of order and payment records once records are switched on (wiped at sign-out, D-218), which is why the pairing code exists. Treat every cache as disposable. |
| Service worker | Precache the hashed app shell. Stale-while-revalidate for Drive images (cap about 100 entries and 30 days). Never cache calls to the shop script. Navigation fallback to the cached index. A new version loads by itself when nothing can be lost: straight away if nothing has been typed on the screen, otherwise when the app goes to the background or the person moves to another screen (D-055). Check after registration, when the app comes back to the front, on browser page restore/focus, on reconnect, and every minute while visible. If another tab activates an update, reload by the same safe rules, including after a frozen page resumes (D-191). Settings has a "Check for updates" button under the app version (D-057). Offline or suspended devices catch up when online and running; host deployment propagation can still delay detection. |
| Offline | Read-only from the persisted TanStack Query cache, with an offline banner. No write queue in v1. |
| Navigation | A standalone web app has no browser back button, so every screen needs an in-app back control and routing that works with the edge-swipe gesture. |
| Inputs | Font size of at least 16 px (prevents zoom); Mantine's default input text is 14 px, so the theme sets every input, select, date picker and number input to 16 px (Section 14.2). Correct `inputmode`, `type` and `autocomplete` for phone, email and name fields. |
| Printing | Verify `window.print()` from standalone mode, including Save as PDF (spike S4). |
| Performance budget | Admin first load at most 200 KB gzipped JavaScript; storefront and invoice at most 185 KB (the owner's choice after spike S8, D-027). The Chromagentic engine never loads on storefront or invoice routes, and on admin only on the Appearance screen. Mantine CSS is measured too and its budget is set in spike S8. Lighthouse mobile scores of 90 or more for Performance, Accessibility and PWA. Reserve image space to avoid layout shift. If a budget cannot be met, stop and ask. |
| Themes | Light and dark, generated by Chromagentic from the shop's accent color (Section 15); both checked for contrast by automated tests. |

## 12. Build phases with acceptance criteria

The owner's print needs land first (Phases 3 and 4); a usable product for real customers exists at the end of Phase 5. **Definition of done for every phase:** typecheck, lint and unit tests pass; the site deploys from `main`; a manual iPhone checklist for that phase is recorded in `docs/`, checked in light and dark mode; docs are updated; assumptions are reported.

**Task zero (Section 0A) comes before Phase 0.** Its output is the rules, skills, guardrails and backlog every later phase inherits. The cards for Phase 0 become the first entries in `docs/BACKLOG.md`, and each phase ends at an owner checkpoint from the stop-and-ask list.

### Phase 0: spikes (do these before building)

Each spike ends with a short note in `docs/DECISIONS.md`: result, go or no-go, and the fallback used.

| Spike | Test | Go when |
| --- | --- | --- |
| S1 Script round trip | A static page on the GitHub Pages origin posts a `text/plain` JSON body to a deployed Apps Script web app and reads the reply, in iPhone Safari and the installed app | No CORS errors in either |
| S2 Google sign-in | Sign in with Google in Safari and in the installed app; the session survives relaunch; the pairing code works | At least one path works reliably |
| S3 Push | Send a test alert through ntfy and through OneSignal web push to a real iPhone; tap through to a deep link | A default push method is chosen |
| S4 Printing | `window.print()` from the installed app prints a sample table with repeating header rows; Save as PDF works; check portrait and landscape, with the app in dark mode | A readable black-on-white printout on paper and as PDF |
| S5 Drive assets | Both thumbnail URL styles load a link-view image from the site inside the installed app; a 1,600 px base64 JPEG uploads through `doPost`; a Doc exports to HTML through the script | One URL style is reliable; upload and export work |
| S6 Owner setup run-through (owner) | The owner follows `docs/SETUP.md` on their own Google account and times it | Under 15 minutes, with friction noted |
| S7 Bundle check | Build the esbuild bundle (including Zod and Chromagentic), paste it into a test Apps Script project, and confirm that `doGet` and `doPost` are callable, Zod validation loads, and `buildShopTheme('#4F5D2F')` returns the same JSON as in Node, within Apps Script's size and startup limits. Record cold and cached theme times. | Bundle loads; theme matches Node exactly; theme build under 1 second cold |
| S8 Mantine and budget | A throwaway storefront page with the Mantine components it will need (Section 14.3), the default theme and per-component CSS imports; measure gzipped JS and CSS | Storefront JS at or under 120 KB gzipped, and a CSS budget is recorded (done: 120 KB can't be met, so the owner set 185 KB, D-027) |

**S7 fallback:** if Chromagentic cannot run in Apps Script, the admin Appearance screen builds the `ShopTheme` in the browser on save and the script stores that JSON in Script Properties next to the `accent_color` it came from; the script serves it while the two still match, and the default theme otherwise. **Also verify in S2:** that `Session.getEffectiveUser().getEmail()` returns the shop owner's address inside a web app deployed as 'Execute as: Me, Access: Anyone', because the admin check in Section 5.2 depends on it.

### Phases 1 to 8

| Phase | Deliverables | Done when |
| --- | --- | --- |
| 1 Foundation | Repo, Vite + React + TypeScript, Mantine setup (PostCSS preset, layered styles, `MantineProvider`, notifications and modals providers, `mantineTheme.ts` component defaults), Chromagentic dependency and `npm run theme:default`, the generated default olive theme, the color-scheme manager, CI deploy to Pages, PWA shell, routing, `AppShell` with the bottom tab bar, test helpers (`setup.ts`, `renderWithProviders`), API client with envelope and error handling, site settings from GitHub repository variables, storefront home with the 'Baker sign-in' footer link, Google sign-in, session and pairing | The site deploys from Actions, installs on iPhone, follows the system light or dark setting in the olive theme, shows the storefront at `#/`, reaches the configured shop, signs in and shows an empty Orders screen; admin screens show only the sign-in screen until signed in |
| 2 Shop script core | `build:script` pipeline, idempotent `setup()` (writes `accent_color`), Sheet helper layer, auth, `ping`, the logic library (availability, totals, aggregation, theme) with tests, the `ShopTheme` contract, `Theme.ts` with caching, CRUD for settings, categories, blocked dates and adjustments | Running `setup()` twice leaves one set of tabs and folders; logic tests pass with the Section 9.5 numbers; the theme test matrix (Section 15.7) passes; `settings.get` returns the shop theme; `system.checkUpdate` works |
| 3 Goods and orders | Goods registry (CRUD, photo upload or Drive link, recipe Doc creation, ingredients, Doc preview); orders list, detail and editor; payments and status transitions; Schedule with blocks and pause; More with Appearance (accent picker, live preview, reset, per-device scheme) and Storefront content (About, Policies, FAQ, contact and social links); featured goods and reorder | The baker creates a good with a photo and a recipe Doc that opens in Google Docs, adds a manual order, records a deposit and sees it become Confirmed; changing the accent recolors the admin app and the new value appears in the Settings tab of the Sheet; everything is also visible in the Sheet |
| 4 Printing | Print Center, Open Orders sheet, Bake List, CSV download, `print.css`, live report tabs in the Sheet | The fixture produces exactly the Section 9.5 results; prints are black on white in both schemes and with a non-default accent; an iPhone print check with photos is recorded |
| 5 Storefront and invoices | Storefront (all sections in Section 10.1), request form with photos and abuse protection, full `order.submit` rules, invoice page, 'I sent payment', receipt print, customer emails (themed), share by text; storefront and invoice apply the shop theme | A request from a second phone lands as Request; each availability and stock rule has a passing test; invoice amounts and payment deep links are correct on a real iPhone; a shop with a non-default accent shows its colors on the storefront, invoice and emails |
| 6 Notifications and jobs | Owner email alerts, chosen push method, in-app polling and badge, reminder trigger, weekly backup trigger, quota guards | A new request alerts by email and push within a minute; reminders send once per rule; a backup copy appears in Drive |
| 7 Owner setup and updates | `docs/SETUP.md` with screenshots, setup error messages (Section 13.1), update checker, `CHANGELOG.md` | The owner sets up a fresh shop from the guide alone, and an out-of-date script shows the update steps |
| 8 Extras (by value) | Reviews with verified links, discount codes, revenue dashboard, instant-invoice goods, ingredient shopping list from the Bake List, PDF receipts saved to Drive, 'Refresh ingredients in Doc', staff allowlist | Each extra ships behind its own acceptance test |

## 13. Owner setup, checklist, risks and open questions

### 13.1 Owner setup (`docs/SETUP.md`)

The owner sets up the shop once by following `docs/SETUP.md`. Each step has a 'Having trouble?' note.

1. **Create the Sheet.** A blank Google Sheet named after the shop.
2. **Add the script.** Extensions, Apps Script, then paste the code the site serves at `/script/shop.gs`.
3. **Authorize the script.** Choose `setup`, Run, and approve permissions. Explain the 'Google has not verified this app' screen (Advanced, then continue to the project) and why it is safe: it is the owner's own script.
4. **Deploy it.** Deploy, New deployment, type Web app, Execute as: Me, Who has access: Anyone, then copy the Web app URL.
5. **Save it in GitHub.** Repository Settings, Secrets and variables, Actions, Variables: set `SHOP_URL` to that URL (and `GOOGLE_CLIENT_ID`), then re-run the deploy workflow.
6. **Install and sign in.** Open `#/admin` on the iPhone, sign in with Google, add it to the Home Screen and pick alerts.
7. **Pick your color (optional).** More, then Appearance.

Common errors the admin detects and explains: a `/dev` URL instead of `/exec`; access not set to Anyone; `setup` not yet run; signing in with a different Google account than the one that owns the script; `SHOP_URL` not set.

**Updating the shop:** when `ping` reports a version below `MIN_SCRIPT_VERSION`, show 'Your shop script is out of date' with steps: copy the new script from `/script/shop.gs`, paste it over the old code, then Deploy, Manage deployments, Edit, New version (the URL stays the same). Keep a `CHANGELOG.md`.

**Later: more shops.** Supporting other bakers would add back a setup wizard, a template Sheet to copy, and a way to choose a shop. The shop ID is already a parameter of every call, so this is additive.

### 13.2 Owner checklist (steps only a human can do)

1. 🔧 Create a public GitHub repository and set Pages to deploy from GitHub Actions.
2. 🔧 Create a free Google Cloud project and an OAuth Web client ID with the site origin (`https://natebaldw.in`, plus `http://localhost` and `http://localhost:5173` for local testing; step-by-step in `docs/SETUP.md`); no billing is needed. Save it as the `GOOGLE_CLIENT_ID` repository variable.
3. ✅ Chromagentic is a Git submodule at `vendor/chromagentic` (pinned to v1.0.0-beta.0, D-067). No change to the Chromagentic repository is needed. Clone BakeDesk with `git clone --recurse-submodules`, or run `git submodule update --init` after cloning.
4. 🔧 Set up your shop with Section 13.1 and save its URL as the `SHOP_URL` repository variable.
5. 🔧 On the iPhone: install the web app, sign in, and enable alerts.
6. 🔧 Only if web push is chosen: create a free OneSignal account and app for your shop.

### 13.3 Risks and fallbacks

| Risk | Impact | Fallback |
| --- | --- | --- |
| Google sign-in is unreliable in the installed iPhone app | Cannot log in | Pairing code from Safari; 30-day session |
| Apps Script cold starts | Slow screens | Skeletons, caching, optimistic updates, small payloads |
| Apps Script email quota (about 100 recipients a day) | Alerts stop | Quota counter in Settings, morning digest, ntfy push |
| Drive thumbnail URLs change or throttle | Photos break | Alternate URL style (spike S5); small inline thumbnails inside `storefront.get` |
| iOS web push is inconsistent | Missed alerts | ntfy as the default; email always on |
| Google changes script consent or verification rules | Setup friction | Keep scopes minimal; update `docs/SETUP.md` |
| The shop script falls behind the site | Bugs, missing features | Version check, update flow, changelog |
| Public form spam | Junk requests, quota use | Honeypot, rate limits, daily cap, manual date blocks |
| Manual edits in the Sheet break data | Errors | Header-name lookup, validation on read, Log tab, weekly backup |
| Print layout differs on iPhone | Unreadable printouts | Portrait-first design, spike S4, CSV and live Sheet reports as alternatives |
| Food-business rules vary by state (labeling, sales caps, allergens) | Compliance exposure for bakers | The app gives no legal advice; provide an allergens field, a terms field and order history export |
| Chromagentic is pre-1.0 and installed from GitHub; its colors can change between versions | Shop colors shift after an upgrade, or the install breaks | Pin a commit; the default-theme stale test and the contrast matrix catch changes; upgrade only on a task card with owner review |
| Chromagentic is too big or slow inside Apps Script | No shop theme from the server | Spike S7 fallback: build in the admin browser and store the JSON |
| Mantine plus React exceeds the storefront budget | Slow first load for customers | Per-component CSS, route splitting, spike S8; stop and ask if still over |
| A baker picks a color that can't meet contrast (for example a pale yellow) | Unreadable buttons or links | The engine moves the accent until it passes and the picker says so (Section 15.6); the exact color is never used for text or controls |

### 13.4 Open questions for the owner (defaults in brackets)

1. Do your goods have flavors or sizes that need separate lines on the Bake List? \[yes, as optional options\]
2. Should the Open Orders print include unpaid Requests? \[no, never; confirmed in D-184\]
3. What contact details must customers give? \[name plus email or phone\]
4. Is a Google Doc for the method and Sheet rows for ingredient quantities the right recipe split? \[yes\]
5. Is a one-time setup of about 10 minutes per baker acceptable, or should v1 stay owner-only for now? \[acceptable; same code either way\]
6. What are the final app name and repository name? \[BakeDesk placeholder\]
7. Should PayPal be offered as a fourth payment method? \[yes, optional, off unless a handle is set\]

**Answered in v3:** UI layer (Mantine 9, all of its packages that fit the plan); color engine (Chromagentic, installed from GitHub); accent saved in the Sheet; default deep olive `#4F5D2F` with earthy neutrals; neutrals tinted by the accent; light and dark only; colors built in the shop script.

### 13.5 Sources behind the stack decisions

These came from search results (summaries, not full pages), so re-check the current details before relying on them: Google's Apps Script quotas page (developers.google.com/apps-script/guides/services/quotas); Apple's 'Sending web push notifications in web apps and browsers' (developer.apple.com); WebKit's 'Web Push for Web Apps on iOS and iPadOS' (webkit.org/blog/13878); OneSignal's iOS web push guide and billing FAQ (documentation.onesignal.com), which state that web push stays free while the new 1,000-user cap applies to mobile push only; Progressier's note on Google sign-in in iOS web apps, set against older Apple Developer Forum reports of breakage. For v3, read directly: Mantine's docs on colors, CSS variables, the theme object, color schemes and form schema validation (mantine.dev, version 9.8); and Chromagentic's `README.md` and `skills/chromagentic/references/engine.md` (github.com/NateBaldwinDesign/Chromagentic).

## 14. UI layer: Mantine

Mantine is BakeDesk's only UI toolkit. It supplies components, hooks, forms, date pickers, toasts, dialogs and small stores, and it is fully themeable, so the shop theme (Section 15) restyles every component at once.

### 14.1 Packages and setup

| Package | Use for | Not for |
| --- | --- | --- |
| `@mantine/core` | Every layout and control (table in 14.3) | |
| `@mantine/hooks` | `useMediaQuery`, `useDisclosure`, `useDebouncedValue`, `useNetwork` (offline banner), `useClipboard`, `useInterval` (60-second polling), `useDocumentVisibility` (pause polling) | Server data |
| `@mantine/form` | Every form, validated with `schemaResolver(zodSchema, { sync: true })` using the same Zod schemas as the server | |
| `@mantine/dates` | `Calendar`, `DatePickerInput`, `TimeInput` for due dates, schedules and report ranges; `DatesProvider` set to the shop timezone, first day of week and locale | Date math in `src/logic` |
| `@mantine/notifications` | Success, error and undo toasts, placed bottom-center above the tab bar | Messages that need an answer |
| `@mantine/modals` | Confirm dialogs for destructive actions; opened with `modals.openConfirmModal` | Long forms (use a full screen or `Drawer`) |
| `@mantine/store` | Small app-wide state: active shop ID, offline flag, install-banner dismissal | Anything from the shop script (TanStack Query owns it) |

Pin one exact version for every `@mantine/*` package and upgrade them together. Other Mantine packages (for example `@mantine/charts` for the Phase 8 dashboard) need their own card and `DECISIONS.md` entry.

**Setup rules:**

- `postcss.config.cjs` uses `postcss-preset-mantine` and `postcss-simple-vars` with Mantine's breakpoint variables.
- Import Mantine CSS with the layered files (`@mantine/core/styles.layer.css` and the same for dates, notifications) so CSS Modules override them without `!important`. If spike S8 shows the CSS is too large, import per-component style files on each route instead.
- `App.tsx` renders exactly one `ShopThemeProvider` (which wraps `MantineProvider`, Section 15.5), then `Notifications` and `DatesProvider`. `ModalsProvider` is rendered by the admin shell, since only the admin uses confirm dialogs and customer pages shouldn't download them (D-027). No other file renders `MantineProvider`.
- The color-scheme manager in `src/theme/colorScheme.ts` stores the device's choice (`auto`, `light`, `dark`) through `storage.ts`, because rule 2 of the lint list forbids `localStorage` elsewhere. Default is `auto` (follow the iPhone setting).
- `tests/setup.ts` stubs `window.matchMedia`, `ResizeObserver` and `scrollIntoView` for jsdom. `tests/renderWithProviders.tsx` renders any component inside the real providers, with an optional `accent` and `colorScheme`, and every component test uses it.

### 14.2 Theme defaults that enforce the iPhone rules

`src/theme/mantineTheme.ts` builds the static part of the theme with `createTheme`; the shop theme adds colors on top (Section 15.5).

| Rule | Theme setting |
| --- | --- |
| Tap targets of at least 44 px | Default `size` for `Button`, `ActionIcon`, `SegmentedControl`, `Tabs`, `Chip`, `Checkbox`, `Radio`, `Switch` and inputs set so the hit area is at least 44 px; where a Mantine size is smaller, set the component's height variable in `theme.components`. A test renders each and checks the computed size. |
| Input text at least 16 px | `TextInput`, `Textarea`, `NumberInput`, `Select`, `Autocomplete`, `PasswordInput`, `DatePickerInput` and `TimeInput` default to a size whose font size is 16 px, or override `--input-fz` to `16px`. A test checks it. |
| Legible at larger text sizes | Font sizes in `rem`; `scale: 1`; no fixed heights on text containers |
| One look | Body text is the self-hosted Source Sans 3 and headings are the self-hosted Caladea, the only font downloads (D-071); buttons, chips, badges and segmented controls are pills; other radius grows with size (inputs `md` 10 px, cards `lg` 14 px, sheets `xl` 20 px); badges are soft (`light`) in sentence case; `defaultRadius: 'md'`; `cursorType: 'pointer'`; `respectReducedMotion: true`; `focusRing: 'auto'` |
| Colors | `primaryColor: 'accent'`, `autoContrast: false` (contrast comes from Chromagentic), and no color values in this file |

### 14.3 Component choices

Use the Mantine component before writing a custom one. Custom components live in `src/components/` and are built from Mantine parts.

| Pattern | Mantine component |
| --- | --- |
| App frame, bottom tab bar, headers | `AppShell` with `header` and `footer`, safe-area padding; from `sm` up, `navbar` with `NavLink` instead of the footer |
| Segments (Requests, Open, Complete, All) | `SegmentedControl` with `Badge` counts |
| Order and goods cards | `Card`, `Group`, `Stack`, `Text`, `Badge` (status chip) |
| Search | `TextInput` with a search icon and `type="search"` |
| Bottom sheets (day sheet, good sheet) | `Drawer` with `position="bottom"` |
| Overflow menu | `Menu` |
| Quantity stepper | `NumberInput` with `min`, `max`, `step` |
| Option pickers | `Radio.Group` or `Chip.Group` for single choice, `Checkbox.Group` for multiple |
| Due date and availability calendar | `Calendar` or `DatePickerInput` with `excludeDate` and `getDayProps` fed by the availability logic |
| Request form | `Stepper` |
| FAQ on the storefront | `Accordion` |
| Reorder goods and FAQ | A drag handle per row (package to be approved) plus 'Move up' and 'Move down' `ActionIcon`s |
| Photo picker and preview | `FileButton`, `Image` with a fallback, `AspectRatio` |
| Zoomable inspiration photos | `Modal` with `fullScreen` |
| Loaders | `BakeryLoader` (`src/components/`) for a whole page; `Skeleton` for a part of an open page (D-123) |
| Toasts and undo | `@mantine/notifications` |
| Confirm dialogs | `@mantine/modals` |
| Copy link, Zelle contact | `CopyButton` |
| Offline and announcement banners | `Alert` |
| Report previews | `Table` (print styles from `print.css`) |
| Accent picker | `ColorInput` with `swatches` and a `ColorPicker` inside a `Popover` (Section 15.6) |
| Tabs on a good's detail | `Tabs` |

### 14.4 Styling rules

- Prefer component props, then `theme.components` defaults, then CSS Modules. Use style props only with theme tokens (for example `p="md"`, `c="dimmed"`), never raw values.
- CSS Modules read only variables: `--mantine-*` for Mantine values and `--bd-*` for BakeDesk roles (Section 15.5). No color literals (the color-literal check enforces it).
- Use Mantine's `classNames` and `vars` to restyle a component part; never target Mantine's internal class names.
- Every icon-only control has an `aria-label`. Every input has a visible `label`.
- Status chips pair color with text, never color alone.
- The look (D-042, revised by D-071 and D-072): one bold Caladea title per screen, everything else quiet. No lines between areas: background color and soft shadows separate them, and dividers are faint. Tint instead of fill. A filled button means the screen's one main action; other actions are `light`, `default` or `subtle`. Lists of records are iOS-style grouped lists with inset dividers. Motion only answers a tap.

## 15. Theming and color: Chromagentic in Mantine

### 15.1 Goal

Each baker picks **one accent color**. It is saved in their Google Sheet (`accent_color`, Section 4). Chromagentic turns it into a complete, accessible color system for light and dark mode: an accent scale, accent states, matching neutrals for backgrounds, surfaces, text and borders, and error, success, warning and info colors that suit the accent and stay distinguishable for color-blind people. That system becomes the Mantine theme, so every component, the storefront, the invoice page and emails use the baker's colors. The default is rust red (`#A4462A`). The neutrals are gray with a barely visible **background tint** that the baker picks separately (`tint_color`, default warm; D-097).

### 15.2 Pipeline

```mermaid
flowchart LR
  A["accent_color in the Sheet"] --> B["Theme.ts in the shop script"]
  B --> C["buildShopTheme() in src/logic/theme.ts (Chromagentic)"]
  C --> D["ShopTheme JSON, cached 6 h"]
  D --> E["storefront.get / invoice.get / settings.get"]
  E --> F["toMantine() in src/theme/shopTheme.ts"]
  F --> G["MantineProvider: theme.colors + cssVariablesResolver"]
  G --> H["Every Mantine component and CSS Module"]
  D --> I["Notify.ts email colors"]
```

- **Install:** a Git submodule at `vendor/chromagentic`, pinned to a commit. The `chromagentic` import is an alias (in `vite.config.ts` and `tsconfig.json`) to its TypeScript source, so no build step or npm publish is needed; `npm install` checks the submodule is present, and CI checks out with `submodules: true`. To update: `git -C vendor/chromagentic fetch && git -C vendor/chromagentic checkout <tag>`, run `npm run theme:default`, then commit. Only `src/logic/theme.ts` and `tools/` import it.
- **Default theme at build time:** `npm run theme:default` runs `tools/build-default-theme.ts`, which calls `buildShopTheme('#4F5D2F')` and writes `src/theme/generated/defaultTheme.ts`. The app uses it before any shop data arrives (Connect screen, landing page, first paint) and whenever a shop has no valid accent. A test fails if the file is stale.
- **Shop theme at run time:** the shop script builds and caches it (Section 6). The browser never runs Chromagentic except on the admin Appearance screen, where a lazy-loaded chunk gives a live preview using the same `buildShopTheme`.

### 15.3 Generation rules (`src/logic/theme.ts`)

`buildShopTheme(accentHex)` is a pure function. It builds one Chromagentic settings object and calls `generateTheme`. Constants live at the top of the file with `THEME_GENERATOR_VERSION`, which is bumped on any change.

| Setting | Value | Why |
| --- | --- | --- |
| `colors.brand` | The accent | The one chosen color |
| `colors.neutral` | Three key colors in OKLCH: the hue of the baker's `tint_color` (not the accent), chroma capped at 0.012, 0.02 and 0.012, lightness 0.96, 0.55 and 0.20. `none` or a grayish tint gives pure gray (D-097). Button colors always come from the pure-gray build, so the tint never changes them. The baker may instead keep their exact accent on buttons in light or dark mode (`exact_buttons_light`, `exact_buttons_dark`, D-108). | The app chrome has a barely visible tint, so the accent stays the only strong color |
| `background` | `{ color: 'neutral' }` | Backgrounds and surfaces are tinted by the neutral |
| `roles` | `text`, `text-subtle`, `text-disabled`, `border`, `border-strong`, `accent` with states `hover` and `active`, `text-on-accent` | The roles Mantine needs (15.5) |
| `status` | `true` | Error, success, warning and info harmonized with the accent and checked for color blindness, each with `-background` and `-border` |
| `steps` | Ten named steps `0`–`9` at WCAG contrasts 1.08, 1.25, 1.6, 2.2, 3, 4.5, 6, 8, 11, 14 | Mantine needs 10 shades per color |
| `modes` | `light` with `backgroundLightness: 0.97`, `dark` with `backgroundLightness: 0.15` | A warm off-white and a soft dark; Chromagentic adds dark-mode contrast compensation automatically |
| `output` | `{ gamut: 'srgb', format: 'hex' }` | Mantine's color helpers, emails and the measured contrast all use sRGB hex. Wide-gamut (Display P3) output is a later option. |
| `formula` | `wcag2` | Matches the WCAG AA rule in Section 8 |

The function then reshapes Chromagentic's output into a `ShopTheme` (15.4), copies its warnings and notes, and sets `adjusted: true` when the generated light-mode `accent` differs noticeably from the chosen color (CIEDE2000 ΔE above 5), so the picker can explain it. An invalid input returns the default theme with `fallback: true`.

**Verified starting point:** with these settings, `#4F5D2F` produced no contrast warnings. Light mode: background `#F8F5EE`, text `#322F28` (12.3:1), accent `#4C5A2C` (6.9:1) with `#F8F5EE` text on it. Dark mode: background `#100D08`, text `#CAC5BC` (11.3:1), accent `#586639` (3.1:1) with white text on it. These numbers become the snapshot for the default theme.

### 15.4 The `ShopTheme` contract (`src/logic/contracts.ts`)

A small JSON object (a few KB), validated with Zod on both sides and sent by the shop script:

- `accent`: the normalized chosen color; `generatorVersion`; `engineVersion`; `fallback`; `adjusted`; `warnings` (plain-English strings).
- `palettes`: ten sRGB hex values each, ordered lightest to darkest (Mantine's order): `accentLight`, `accentDark`, `gray`, `dark`, `red`, `green`, `orange`, `blue`.
- `roles.light` and `roles.dark`: hex values for `background`, `raised`, `floating`, `text`, `textSubtle`, `textDisabled`, `border`, `borderStrong`, `accent`, `accentHover`, `accentActive`, `textOnAccent`, and for each of `error`, `success`, `warning`, `info`: the color, its `Background` and its `Border`.
- `primaryShade`: `{ light, dark }`, the palette index closest to each mode's `accent` role.

### 15.5 Mapping into Mantine (`src/theme/shopTheme.ts`)

`toMantine(shopTheme)` returns a theme override and a `cssVariablesResolver`. `ShopThemeProvider` merges it with `mantineTheme.ts`, passes both to `MantineProvider`, and uses the cached theme for the active shop (from `storage.ts`) until fresh data arrives, so repeat visits paint in the right colors at once.

**Palettes (`theme.colors`):**

| Mantine color | Source | Notes |
| --- | --- | --- |
| `accent` | `virtualColor({ light: 'accent-light', dark: 'accent-dark' })` | `primaryColor`. `accent-dark` is the dark-mode scale reordered lightest to darkest. |
| `gray` | Light-mode neutral steps 0–9 | Mantine's light-mode grays (borders at index 4 hit 3:1, dimmed text at index 6 hits 6:1) |
| `dark` | Dark-mode roles and surfaces, in Mantine's order: 0 `text`, 1 neutral step 8, 2 `textSubtle`, 3 `textDisabled`, 4 `border`, 5 `floating`, 6 `raised`, 7 `background`, 8 and 9 the background darkened in two small OKLCH steps | Mantine's dark mode reads these indexes directly (body is `dark.7`, inputs `dark.6`, borders `dark.4`, text `dark.0`) |
| `red`, `green`, `orange`, `blue` | Chromagentic's harmonized error, success, warning and info scales | Replace Mantine's defaults so `color="red"` stays in the shop's palette. Code uses the names `error`, `success`, `warning` and `info` through small aliases, never raw hue names. |

Mantine's other default colors (grape, violet, cyan and so on) are removed from the theme so they cannot be used by accident.

**CSS variables (`cssVariablesResolver`, `light` and `dark` sections):**

| Mantine variable | Role |
| --- | --- |
| `--mantine-color-body` | `background` |
| `--mantine-color-text` | `text` |
| `--mantine-color-dimmed` | `textSubtle` |
| `--mantine-color-placeholder` | `textSubtle` |
| `--mantine-color-default-border` | `border` |
| `--mantine-color-default` / `-default-hover` / `-default-color` | `raised` / `floating` / `text` |
| `--mantine-primary-color-filled` / `-filled-hover` | `accent` / `accentHover` |
| `--mantine-primary-color-light` / `-light-hover` / `-light-color` | accent palette tint for the mode / one step stronger / `accent` (light) or `accentHover` (dark), chosen so text on the tint passes 4.5:1 |
| `--mantine-primary-color-contrast` | `textOnAccent` |
| `--mantine-color-accent-filled`, `-filled-hover`, `-light`, `-light-hover`, `-light-color`, `-outline`, `-outline-hover`, `-text` | Same values as the primary variables, so `color="accent"` matches |
| `--mantine-color-error` | `error` |
| `--mantine-color-anchor` | `accent` (light) or `accentHover` (dark), whichever passes 4.5:1 as link text |

**BakeDesk role variables** (also written by the resolver, for CSS Modules): `--bd-color-surface-background`, `--bd-color-surface-raised`, `--bd-color-surface-floating`, `--bd-color-text`, `--bd-color-text-subtle`, `--bd-color-text-disabled`, `--bd-color-border`, `--bd-color-border-strong`, `--bd-color-accent`, `--bd-color-accent-hover`, `--bd-color-accent-active`, `--bd-color-text-on-accent`, and `--bd-color-{error|success|warning|info}` with `-background` and `-border`.

**Component wiring:**

- A `variantColorResolver` wraps Mantine's default so the `filled` variant of `accent`, `error`, `success`, `warning` and `info` uses the matching on-color as text (`textOnAccent`, or white or black, whichever passes 4.5:1 for that feedback color), instead of Mantine's fixed white.
- `Card`, `Paper` and the `AppShell` footer use `raised`; `Menu`, `Popover`, `Drawer` and `Modal` use `raised` plus a shadow; status chips use the feedback `-background` with the feedback color as text.
- The runtime `theme-color` meta tags use each mode's `background`.
- Light and dark switch only through Mantine's `data-mantine-color-scheme` attribute. Do not use Chromagentic's static CSS or its `data-theme` switch, so there is only one switch.

### 15.6 Accent picker (More, Appearance)

- A `ColorInput` (hex) with a `ColorPicker` and swatches. The swatches are seed presets defined in `src/logic/theme.ts`: the olive default first, then a few earthy options (for example terracotta, clay, sage, wheat, cocoa, plum, slate blue). Presets are inputs to the engine, not UI colors.
- Choosing a color lazy-loads the engine chunk and shows a live preview panel (a button, a link, a status chip, a card and body text, in light and dark side by side) built from `buildShopTheme`, debounced about 150 ms.
- When `adjusted` is true, show: 'We adjusted your color slightly so text and buttons stay easy to read.' Show the chosen and adjusted swatches side by side. Show any `warnings` in plain words.
- **Save** calls `settings.save({ accent_color })`. The server validates it, rebuilds the theme and returns it; the app applies it at once and caches it. **Reset to default** saves `#4F5D2F`. The value is visible and editable in the Settings tab of the Sheet.
- A separate control sets this device's scheme: Automatic, Light or Dark. It is stored on the device only, not in the Sheet.

### 15.7 Tests

- `src/logic/theme.test.ts` runs a matrix of accents: `#4F5D2F` (default), `#FFFF00`, `#F5DEB3`, `#FFFFFF`, `#000000`, `#808080`, `#FF0000`, `#0000FF`, plus `#ABC` and bad input (`olive`, empty). For each, in both modes: every palette has 10 valid hex values ordered lightest to darkest; `text` and `textSubtle` are at least 4.5:1 on `background` and `raised`; `border` and `accent` are at least 3:1 on `background`; `textOnAccent` is at least 4.5:1 on `accent`, `accentHover` and `accentActive`; each feedback color is at least 4.5:1 on `background` and on its own `-background`; Chromagentic's color-blind check passes; bad input returns the default with `fallback: true`. Measure with Chromagentic's own `contrast()`.
- A snapshot test of the default theme (the values in 15.3).
- `src/theme/shopTheme.test.ts`: the Mantine override merges with Mantine's default theme without errors; `accent` is a virtual color; every resolver section contains each variable in 15.5; no default Mantine hue (grape, violet and so on) remains.
- A component test renders a filled `Button`, a `Badge` and a `TextInput` with a non-default accent in both schemes and checks the variables are applied.
- An Apps Script test against in-memory stores: `storefront.get` includes a valid `ShopTheme`; a second call hits the cache; `settings.save` with a bad hex returns `BAD_REQUEST`; a new accent clears both caches.
- Manual iPhone checklist: default and one custom accent, in light and dark, on the admin app, storefront, invoice and one email.
