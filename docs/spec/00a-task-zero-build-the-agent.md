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

