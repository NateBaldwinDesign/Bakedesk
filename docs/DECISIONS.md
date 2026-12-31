# Decisions

Newest entries go at the bottom of each list. `npm run check:deps` fails unless every package in `package.json` is named here in backticks.

## Entry template

```md
### D-NNN Title (YYYY-MM-DD)
- **Context:** what needed deciding and why.
- **Options:** the choices considered.
- **Decision:** what we chose.
- **Consequences:** what this makes easier or harder; follow-ups.
```

## Confirmed by the owner (from plan Section 1)

| ID | Topic | Decision |
| --- | --- | --- |
| D-001 | Hosting | GitHub Pages from a public repo, deployed by GitHub Actions |
| D-002 | Front end | Vite + React + TypeScript (strict) |
| D-003 | UI layer | Mantine 9: core, hooks, form, dates, notifications, modals, store |
| D-004 | Color engine | Chromagentic builds every color, pinned to one commit |
| D-005 | Shop theme | Each baker picks one accent color, saved in their Sheet; the full palette comes from it |
| D-006 | Default look | Deep olive accent `#4F5D2F` with muted, earthy neutrals |
| D-007 | Neutrals | Softly tinted by the baker's accent |
| D-008 | Color modes | Light and dark only (system setting or a per-device choice) |
| D-009 | Where colors are built | In the shop's Apps Script, sent with storefront and invoice data |
| D-010 | Users and data | The baker's data stays in their own Google account; no shared server or database (one shop in v1: D-019) |
| D-011 | Admin login | Google sign-in |
| D-012 | Device | iPhone, installed as a PWA from Safari |

Unconfirmed assumptions stay in plan Section 1 (marked ⚠️) until the owner answers them.

## Build decisions (2026-11-25)

### D-013 Chromagentic as a Git submodule
- **Context:** Chromagentic is not on npm. The owner asked for the quickest install that works.
- **Options:** npm `github:` dependency (needs a build step in Chromagentic); a copied folder (drifts); a Git submodule.
- **Decision:** Git submodule at `vendor/chromagentic`, pinned to v0.3.0 (`edbb25f`), now v1.0.0-beta.0 (`c31795b`, D-067). Vite, Vitest, TypeScript and esbuild import it through the alias `chromagentic` → `vendor/chromagentic/src/index.ts`. `tools/ensure-submodules.mjs` runs on `postinstall` and explains what to do if the folder is empty. The engine's runtime dependency `colorjs.io` is installed here.
- **Consequences:** clone with `git clone --recurse-submodules`; CI checks out with `submodules: true`. Upgrading means moving the submodule commit, running `npm run theme:default`, and reviewing the snapshot diff. No changes to Chromagentic were needed.

### D-014 Chromagentic 0.3 issues and workarounds (report to the owner, who maintains Chromagentic)
1. **`steps` plus `roles` in one call breaks the accent hover and active colors.** Still true in 1.0.0-beta.0 (D-067). Workaround: `src/logic/theme.ts` makes two engine calls, one for roles and one for the ten-step palettes.
2. **`steps` turns off status color harmonization.** Workaround: run `harmonizeFeedback` first and pass the results in as named colors.
3. **Status colors have no `-border` role.** Workaround: custom `{name}-border` and `text-on-{name}` roles.
4. **The color-blind adjustment can pull status colors down to about 4.5:1.** Workaround: status roles ask for a minimum contrast of 5.4 so they land above 4.5 after adjustment.
5. **The color-blind check misses by a hair for gray accents.** The test allows `CVD_ROUNDING_SLACK` of 0.1.

### D-015 Theme details that differ from the plan's first draft
- The generated default theme differs slightly from the sample values in plan Section 15.3. Generated light: background `#f7f5ec`, text `#2e2c25`, accent `#4b582b`. Dark: background `#0c0b06`, accent `#6e7d4e`. The generator is the source of truth; the snapshot test guards it.
- Three extra accent roles: `accentTint`, `accentTintHover`, `accentText` (for light, tinted surfaces and accent-colored text).
- Dark palette index 3 uses neutral step 5 so borders stay visible.
- Feedback colors use the same value for filled and filled-hover.
- Mantine hues the app does not use map to gray, so stray `color="blue"` props cannot introduce off-theme colors.
- Filled is the default variant for Button, ActionIcon, Chip, Badge and ThemeIcon. Selected options use the `option` class; Stepper sets `--stepper-icon-color` so text on the accent stays readable.

### D-016 Mantine theme without `Component.extend()`
- **Context:** `Component.extend()` imports each component's runtime code, which put every themed component into the first-load bundle (226 KB gzipped).
- **Decision:** `src/theme/mantineTheme.ts` uses plain objects with type-only imports and a small `sized()` helper for size variables.
- **Consequences:** the entry dropped to about 170 KB gzipped. Keep this pattern for new component defaults.

### D-017 Storefront and invoice bundle budget (closed by D-027)
- **Context:** plan Section 11 sets 120 KB gzipped JS for the storefront and invoice pages. Today each is about 181 KB. React plus React Router alone are about 96 KB; Mantine core about 78 KB.
- **Options:** switch to `zod/mini` (saves about 20 KB); move `ModalsProvider` and `DatesProvider` into the admin routes; per-component Mantine CSS instead of the full stylesheet (CSS is 41 KB gzipped); raise the budget.
- **Decision for now:** `tools/check-budget.ts` enforces the 200 KB admin budget and only reports the storefront and invoice numbers. Spike S8 decides; this is a stop-and-ask gate.

### D-018 Tooling choices
- Repo tools are TypeScript files run with `tsx` (not `.mjs`), so they can import `src/logic` directly.
- Apps Script globals are typed by hand in `apps-script/src/google-apps-script.d.ts` instead of adding `@types/google-apps-script`; only what we use is declared.
- `apps-script/appsscript.json` asks for `spreadsheets.currentonly` only. Phase 2 adds Drive, Docs and mail scopes when those features land.
- `ping` reports the shop name from the script property `shop_name`, else the spreadsheet name, else "My shop".
- `@mantine/store` is allowed in `src/api/`, the one exception to "Mantine only in UI folders". (The connected-shops store that first used it was removed in D-019; it stays for small app-wide state such as the offline flag.)
- Import boundaries are enforced with ESLint (`no-restricted-imports` and `no-restricted-globals`) instead of adding dependency-cruiser or eslint-plugin-boundaries.
- Placeholder app icons are drawn by `tools/build-icons.ts` from the default theme (no image library). Replace with real artwork later.

## One-shop pivot (2026-11-30)

### D-019 One shop in v1
- **Context:** the owner asked whether supporting many bakers was worth it. It costs nothing, but needs a setup wizard, a template Sheet, a shop switcher and per-shop links.
- **Options:** keep many shops; one shop now, more later.
- **Decision:** one shop (the owner's). The connected-shops store and Connect screen are removed. Every API call and saved session still takes the shop ID, so more shops can return later.
- **Consequences:** Phase 7 becomes an owner setup guide; the wizard, template Sheet and `TEMPLATE_SHEET_ID` are dropped for now.

### D-020 Site settings in GitHub repository variables
- **Context:** the client ID and shop link were placeholders edited in `src/config.ts`.
- **Decision:** the repository variables `SHOP_URL` and `GOOGLE_CLIENT_ID` are passed to the build as `VITE_SHOP_URL` and `VITE_GOOGLE_CLIENT_ID`. `readSiteConfig()` checks both; a missing or malformed value becomes null and the site shows "not set up yet" instead of calling anything. Locally, use `.env.local` (git-ignored).
- **Consequences:** changing a value means re-running the deploy workflow. Both values are public by design; no secrets go in variables or code.

### D-021 Storefront at the home page; admin manages its content
- **Context:** the owner wants a customer-facing site by default and a CMS-like admin, as in Bakesy.
- **Decision:** `#/` is the storefront and `#/i/TOKEN` the invoice; `#/admin` is the admin, reached from a small "Baker sign-in" link in the storefront footer. The installed app still opens at `#/admin`. Admin gains Storefront content (About, Policies and FAQ, contact and social links), featured goods and drag-to-reorder goods (plan Sections 4, 6, 7, 8, 10.1).
- **Consequences:** the admin lock arrives with sign-in (P1-T07); until then admin screens hold no shop data, and the shop script refuses admin actions without a session. Drag to reorder needs a package the owner must approve (with Move up and Move down buttons as the fallback).

### D-022 Sign-in sessions
- **Context:** P1-T07. The shop script must know the owner is signing in, and the Home Screen app on iPhone cannot share Safari's sign-in.
- **Options:** check a Google ID token on every request (it expires in an hour, so the baker would sign in again often); a shop-issued session token after one Google check.
- **Decision:** `auth.login` checks the Google ID token with Google's token-info address (`aud` is our client ID, the issuer is Google, not expired, email verified and equal to the owner's email), then returns a random 32-byte session token. The shop stores only its SHA-256 hash in a Sessions tab. Sessions slide to 30 days from last use (saved at most once an hour), at most 3 at once. `auth.pairCreate` makes an 8-character one-time code (5 minutes, 10 wrong tries) so a signed-in device can sign in another. The client ID is written into the script by `npm run build:script`. `auth.login` and `auth.pairRedeem` are public actions because they create the session; every other admin action goes through `requireSession`.
- **Consequences:** the script needs two more permissions (`script.external_request`, `userinfo.email`), so the owner re-approves on the next deploy. The sign-in screen is its own lazy chunk to keep the admin budget. Changing the client ID means rebuilding and re-pasting the script.

### D-023 Impeccable design skill
- **Context:** The owner asked for the Impeccable skill to raise the quality of the UI.
- **Decision:** Installed `pbakaus/impeccable` (free, Apache-2.0) for this project with `npx skills add pbakaus/impeccable --skill impeccable`. It lives in `.agents/skills/impeccable`, with a link at `.claude/skills/impeccable`, and its version is pinned in `skills-lock.json`. It is an agent skill, not a site package, so nothing ships to customers. Its helper program downloads from the author's GitHub releases and is checked against a checksum. ESLint ignores `.agents`.
- **Consequences:** Its advice sits under this project's rules: Mantine components first, colors only from Chromagentic roles, and the accessibility and mobile rules in `AGENTS.md`. Update with `npx skills update`.

### D-024 Offline reading from a saved cache
- **Context:** P1-T09. Plan Section 11: read-only offline mode from the persisted TanStack Query cache.
- **Options:** `@tanstack/query-sync-storage-persister` (talks to `localStorage` directly, which our lint rule forbids); a small persister of our own on top of `src/storage.ts`.
- **Decision:** add only `@tanstack/react-query-persist-client` (owner approved) and write the persister in `src/storage.ts`. Admin queries are saved for 7 days; a new app version or a sign-out clears them. Queries keep running offline only from the cache; nothing is queued for later.
- **Consequences:** about 2 KB more on the admin first load. Customer data saved on the baker's own device stays in that device's storage only.

### D-025 Icons
- **Context:** P1-T10. The bottom tabs were text only.
- **Decision:** `@tabler/icons-react` (owner approved), imported one icon at a time so only used icons ship. Icons sit above the text label; the label stays, so the tabs never rely on the icon alone.

### D-026 Phase 0 spike results (so far)
- **S1 Script round trip (computer):** `ping` and sign-in work from the live site and from `npm run dev` with no CORS errors. iPhone part still to do. The phone showed the natebaldw.in 404 page because GitHub Pages project addresses are case-sensitive: only `/Bakedesk/` works. The main site's 404 page now sends any other spelling (`/bakedesk`, `/BakeDesk`, ...) to `/Bakedesk/`, keeping the rest of the address.
- **S2 Google sign-in (computer):** works. The owner's sign-in succeeded, which proves `Session.getEffectiveUser().getEmail()` returns the owner inside the web app (the script compares it with the Google account). Found on the way: until the owner approves the script's permissions, `UrlFetchApp` fails, so the script now has an `authorize` function to run once and a plain error that names it. iPhone, relaunch and pairing still to do.
- **S7 Bundle check: passed.** The shop script's `checkTheme` function builds the default theme with Chromagentic and compares it with Node (the expected SHA-256 is built in). The owner's run in Apps Script: same colors, first build 220 ms (goal under 1 second), from cache 45 ms. The 1 MB unminified script pastes and saves fine, so no minifying is needed.
- **S8 Storefront budget, measured:** 183 KB gzipped JS (rough per-package share: react-dom 64, react-router 31, zod 25, Mantine core 17 plus a 14 KB shared chunk, TanStack Query 8, notifications and modals 6). React, React Router and Mantine alone are about 125 KB, so 120 KB cannot be met with the required stack. All card steps together (`zod/mini` about 15 KB, notifications and modals moved to admin about 7 KB) reach about 160 KB. CSS is 41 KB gzipped (the full Mantine stylesheet). The owner chose 185 KB (D-027).

### D-027 Storefront and invoice budget: 185 KB
- **Context:** spike S8 showed 120 KB can't be met with React, React Router and Mantine. The owner asked for a light trim and a 185 KB limit ("I just want the app to run fast").
- **Decision:** `tools/check-budget.ts` enforces 185 KB gzipped JS for the storefront and invoice first load. `ModalsProvider` moved from `AppProviders` to the admin shell (only admin uses confirm dialogs), taking the storefront from 183 KB to 172 KB and the invoice to 171 KB, with admin unchanged. `zod/mini` was skipped: the storefront needs zod as soon as it loads goods, so it would only shuffle the cost. `Notifications` stays app-wide because the update prompt uses it on every page.
- **Consequences:** plan Section 14.1 updated. Tests add `ModalsProvider` in `renderWithProviders`, since admin parts are tested without the shell.

### D-028 Unexpected shop script errors get a reference
- **Context:** the script turned every unexpected error into "Something went wrong in the shop script" and kept no record, so a failed sign-in on the iPhone couldn't be diagnosed.
- **Decision:** unexpected errors are written to the owner's Apps Script **Executions** log with a 6-character reference, and the reply shows only that reference and where to look. Customers never see the details (they could include Sheet or account information). Known failures get plain messages: the save lock timing out ("The shop is busy…") and a script not opened from its Sheet.
- **Consequences:** script version 0.2.1. `ShopEnv` gained `logError`.
- **Update (0.2.2):** Google keeps no Executions logs for web app runs (Cloud logs is greyed out), so the script also saves the newest 5 problems in its script properties. The owner reads them by running `showProblems` in the editor. (0.2.3) If saving there fails, the problem goes to the script cache for 6 hours, with the reason the save failed.

## D-029 What `setup` does first (P2-T01)

- **Context:** the plan's `setup()` also creates the Drive folders and the triggers. Drive needs a new permission and the photo spike (P0-S5); triggers belong to Phase 6.
- **Decision:** `setup` now adds the tabs, any missing columns and the default Settings rows, and marks the shop set up. The Drive folders come with P3-T01 (after P0-S5) and the triggers with Phase 6; each will add itself to `setup`, which stays safe to run again. The owner can run `setup` from the Apps Script editor or tap **Set up my Sheet** in the app (admin action `setup.run`, signed-in only).
- **Assumptions:** tabs with an ID column (Categories, Goods, Faq, FormQuestions, Adjustments, Customers, Orders, Payments) end with `created_at` and `updated_at`; the others don't. Starting values: `lead_time_days` 3, `max_orders_per_day` 5, `booking_horizon_months` 3, deposit 50 percent, currency USD, timezone from the Sheet, `business_name` from the Sheet name. The payment handles (`venmo_handle` and so on) are private; the invoice page will show them through `invoice.get`. The baker can change any of these in the Sheet.
- **Consequences:** script 0.3.0. `ShopEnv` gained `tabs`, `timezone` and `markSetupComplete`. Tab and column names live only in `src/logic/schema.ts`.
- **Date:** 2026-11-30

## D-030 How the shop script reads and writes Sheet cells (P2-T02)

- **Context:** the baker can type into the Sheet by hand, so cells may hold "$12", "yes", "9:00" or real date values. A bad cell must not break the whole shop.
- **Decision:** one helper layer, `apps-script/src/Table.ts` (`readTable`, `appendRow`, `updateRow`, `logLine`), finds columns by header name and checks every row with Zod cell rules from `src/logic/sheetCells.ts`. Money is read from dollars into integer cents; yes/no accepts TRUE/FALSE, yes/no, y/n and 1/0 (blank is FALSE); dates are `YYYY-MM-DD`, times `HH:MM`. A row that fails is skipped and a plain note naming the row and cell goes to the Log tab. A missing tab or column stops with "Run setup to add it back" instead of reading the wrong cells. `updateRow` writes only the changed cells, so the baker's own columns and formulas survive. Writes are plain text and go through `toCell`, which blocks formulas.
- **Deferred:** trimming the Log tab to 2,000 rows moves to P6-T02 (nightly cleanup).
- **Consequences:** script 0.3.1. `ShopEnv.tabs` gained `updateCells`. The real Sheet reader turns dates into text in the shop's timezone with `Utilities.formatDate`.
- **Date:** 2026-11-30

## D-031 Rules the plan left open in availability, totals and reports (P2-T04)

- **Context:** Section 6 gives the rules in one line each; a few details weren't stated.
- **Decision:**
  - **Stock:** with `stock_mode` `total`, the Sheet's `stock` is what is left now (the script will lower it when an order arrives and raise it on cancel). With `per_date`, it is each day's limit, less that day's non-canceled orders.
  - **Lead time and horizon:** a date can be ordered from today plus `lead_time_days` up to today plus `booking_horizon_months` (a shorter month uses its last day). "Today" is passed in, in the shop's timezone.
  - **Steps:** quantities must be the minimum plus whole steps (minimum 2, step 2 allows 2, 4, 6).
  - **Money:** percent amounts round half up to the cent, each adjustment on its own. Discounts never take the subtotal below zero. Percent fees apply to the subtotal after discounts. A flat deposit is capped at the total.
  - **Reports:** orders without a due time come last in their day. Names sort ignoring case.
- **Consequences:** the logic lives in `src/logic/` (`model.ts`, `availability.ts`, `totals.ts`, `reports.ts`), tested against `tests/fixtures/seed.json` (Section 9.5). The shop script and the app will use it from the next cards.
- **Date:** 2026-11-30

## D-032 How the shop script serves the theme (P2-T05)

- **Context:** Section 15.6 says the script builds the theme from `accent_color` and caches it. A few details weren't stated.
- **Decision:**
  - The theme is cached for 6 hours (the Apps Script maximum) under `theme:{accent}:{generator version}`. A damaged cached copy is ignored and rebuilt.
  - `accent_color` is read as `#RGB` or `#RRGGBB`, with or without the `#`, in any case, and used as uppercase `#RRGGBB`. A blank cell means the default olive. Anything else also uses the default, and `settings.get` says so (`accentInvalid: true`) so the Appearance screen can tell the baker. The Log tab gets one warning per bad value every 6 hours, not one per request.
  - `settings.get` returns every Settings row as text. Its schema uses `z.object({}).catchall(...)` rather than `z.record(...)`, because `z.record` added 1.2 KB to every page.
- **Consequences:** `apps-script/src/Theme.ts` and `Settings.ts`; script version 0.4.0. Clearing the caches on a new accent comes with `settings.save` (P2-T06); the storefront part with `storefront.get` (P3).
- **Date:** 2026-11-30

## D-033 Saving setup data from the app (P2-T03, P2-T06)

- **Context:** Section 6 lists the setup actions but not how saves, removals and checks work.
- **Decision:**
  - Each kind of setup data has a `.list` action and a `.save` action that saves one item and returns the whole new list, so the screen never has to guess.
  - Categories and adjustments are turned off with `active`, never deleted, because old orders still point at them. A blocked date is removed with `remove: true`, which deletes its row.
  - `settings.save` takes several settings at once. It checks every value first and saves nothing if any one is wrong, then writes them all inside one lock. Settings BakeDesk manages itself (order counter, versions, Drive folders, picked photo files, the ntfy topic) can't be saved this way. A deleted setting row is added back. A new accent clears the old and new theme caches; every setup save clears the storefront cache.
  - Errors name the setting and say what to do, for example `accent_color: use a color like #4F5D2F.`
  - `system.checkUpdate` reports the script version, the schema version the script expects, the one in the Sheet, and whether `setup` needs to run again (a missing tab, column or setting). It reads only the Sheet.
  - Every admin action is tested to refuse callers without a valid session (P2-T03).
  - The new request and reply shapes live in `src/logic/setupContracts.ts`, not `contracts.ts`, because every shape in `contracts.ts` ends up on every page.
- **Consequences:** `apps-script/src/SetupData.ts` and `Settings.ts`; `deleteRow` added to the Sheet tools; script version 0.5.0. The admin screens that use these come in Phase 3.
- **Date:** 2026-11-30

## D-034 Appearance screen (P3-T05)
- **Context:** Plan Section 15.6 asks for an accent picker with a live preview, a reset, and a light or dark choice for each device. The admin's first load is close to its 200 KB limit.
- **Decision:**
  - The Appearance screen is its own lazy route (`#/admin/more/appearance`). It imports `buildShopTheme` directly, so Chromagentic loads when the screen opens, not on the first color pick. Only this screen pays for it.
  - The color picker is always shown on the page, with a text box for typing a color, instead of Mantine's `ColorInput` pop-up. The pop-up code is shared with the sign-in screen, so the build moved it into the admin's first load (207 KB, over the limit). The page picker is also easier to use on a phone.
  - The preview paints plain elements with the preview theme's `--bd-color-*` variables, light and dark side by side. It does not use a second `MantineProvider` (only `ShopThemeProvider` renders one).
  - The admin reads `settings.get` when it opens and applies the Sheet's theme through `saveShopTheme`, which repaints the app at once and caches the theme on the device.
  - The light or dark choice stays on the device and is not saved in the Sheet.
- **Consequences:** The app now calls `settings.get` and `settings.save`, so the shop needs script 0.5.0. An older script answers "may be out of date", and the screen shows that message with a Try again button.
- **Date:** 2026-11-30

## D-035 Schedule screen (P3-T04)
- **Context:** Plan Section 8 asks for a month calendar with order counts per day. Tapping a day opens a sheet with that day's orders, capacity used, stock left, a block or unblock control and 'Print this day'. A 'Pause orders' switch sits at the top. Orders, goods and printing aren't built yet.
- **Decision:**
  - A new admin action, `schedule.get` (`apps-script/src/Schedule.ts`, `src/logic/scheduleContracts.ts`), returns one month's data: today in the shop's time zone, the pause switch, the daily limit, lead time, booking window, blocked dates, and how many orders are due on each day. It reads only the `due_date` and `status` cells, and canceled orders aren't counted.
  - Blocking and unblocking use `blocked.save`, and the pause switch uses `settings.save` (both from D-033).
  - `src/components/dates/` holds the shared `MonthCalendar` (Mantine `Calendar`) and `formatDate`. Dates are formatted in UTC from YYYY-MM-DD text, so the phone's own time zone can't move a day.
  - The day sheet says plainly that the order list, stock left and 'Print this day' will appear once orders and goods exist. They come with P3-T02, P3-T01 and P4-T01.
- **Consequences:** The shop needs script 0.6.0. An older script answers "may be out of date". The calendar shares date helpers with `DatesProvider`, which pulled about 1.3 KB into the admin's first load (199.4 of 200 KB). New admin screens must stay lazy and avoid adding shared code to the shell.
- **Date:** 2026-11-30

## D-036 Storefront content screen (P3-T06)
- **Context:** Plan Section 8 asks for a screen where the baker edits the About text, Policies, FAQ, contact details and social links shown on the storefront.
- **Decision:**
  - The words, contact details and links save together with one 'Save storefront details' button through `settings.save`. Social links are limited to 8, as plan Section 4 says (the script allowed 20 before).
  - New admin actions `faq.list`, `faq.save` and `faq.reorder` (`apps-script/src/SetupData.ts`). Reorder sends the full list of question ids. If it doesn't match the questions in the Sheet, the script refuses with "The questions have changed since you opened this screen" instead of guessing.
  - Questions move with Move up and Move down buttons. Drag-and-drop needs a new package, so it waits. While a new order saves, a loading overlay covers the list (the owner prefers this to disabled controls).
  - Hidden questions stay in the list with a 'Hidden' badge.
  - The About photo waits for the Drive spike (P0-S5).
- **Consequences:** The shop needs script 0.7.0. The screen is a lazy route, so the admin's first load doesn't grow.
- **Date:** 2026-11-30

## D-037 Orders list and order detail (P3-T02, part 1)
- **Context:** Plan Section 8 asks for an Orders list with Requests, Open, Complete and All, search, and an order detail screen. The card also includes the order editor, which is a large piece of work on its own.
- **Decision:**
  - The card is split. Part 1 (this one) adds the `orders.list` and `orders.get` admin actions (`apps-script/src/Orders.ts`), the Orders list and a read-only order detail screen. Part 2 adds the editor and `orders.save`. Payments and status changes stay in P3-T03.
  - Open orders are sorted soonest due first. Complete and All are sorted newest first. One reply holds at most 200 orders; a note says so and search finds the rest.
  - Search matches part of the customer name, the order number, or 3 or more digits of the phone number.
  - Rows the script can't read are listed on the Orders screen in plain words. They are not written to the Log, because the list refreshes every 60 seconds and would fill it.
  - The balance is worked out again from the total and the payments, not read from the `balance_due` cell.
  - Cards show "2 × Chocolate Chip +1" (quantity and good name). Unit labels wait for the Goods card (P3-T01).
  - Pull-to-refresh is a Refresh button plus a check every 60 seconds while the screen is open, with no new package. The Home Screen icon shows the number of new requests where the phone supports it (`navigator.setAppBadge`).
  - `answers_json` holds `[{label, value}]` and `adjustments_json` holds `[{name, kind, amount}]` in cents. Broken JSON shows as empty instead of failing the order.
  - Photos show as a count until the Drive spike (P0-S5).
  - The Orders tab (setup checklist and list) is its own chunk that loads just after the admin shell, with "Loading orders…" meanwhile. With it in the first load, the admin came to 213 KB, over the 200 KB limit. Changing the limit needs the owner (stop-and-ask), so this fallback keeps 200 KB until the owner decides.
- **Consequences:** The shop needs script 0.8.0. The detail screen is a lazy route.
- **Date:** 2026-11-30

## D-038 Responsive admin and two more design skills (UI-R01)
- **Context:** The admin only looked right on phones. The owner asked for a mobile-first responsive pass, guided by Anthropic's `frontend-design` skill and the UI/UX Pro Max skill.
- **Decision:**
  - Installed `anthropics/skills` → `frontend-design` (Apache-2.0) and `nextlevelbuilder/ui-ux-pro-max-skill` → `ui-ux-pro-max` (MIT) with `npx skills add`. Both are pinned in `skills-lock.json`. Like Impeccable (D-023), they are agent skills and nothing ships to customers. The installer also added six unrelated skills (slides, banners, brand and others); they were removed.
  - From Mantine's `sm` breakpoint (768 px) up, the admin shows a side navigation built from the same `UnstyledButton` router links as the phone tabs instead of the bottom tabs. Mantine's `NavLink` was tried first, but it put the admin first load 0.1 KB over 200 KB once the order editor (D-039) landed; D-040 brings it back in a lazy chunk. It always shows full labels and cannot be collapsed. Below 768 px, nothing changes.
  - The shell checks the screen width on its first render (`useMediaQuery` with `getInitialValueInEffect: false`), so only one navigation is ever on the page and the wrong one never flashes.
  - The active page uses the same accent bar as the phone tabs, turned to the left edge, on the accent tint. Everything else stays quiet.
  - Admin content is capped at 60 rem (960 px) and centered. Storefront and invoice pages widen from 540 px to 640 px (40 rem) on tablets, with more space at the top and bottom.
- **Consequences:** Admin screens should not assume the bottom tab bar is present. Use the design skills under this project's rules: Mantine first, Chromagentic colors only, and the accessibility rules in `AGENTS.md`.

## D-039 Order editor (P3-T02, part 2)
- **Context:** Plan Section 8 asks for an order editor: customer, due date and time, pickup or delivery, items with options, order form answers, adjustments, deposit and notes, with live totals and the shop script checking everything on save.
- **Decision:**
  - New admin actions `orders.editorData` (customers, goods, questions, active adjustments and schedule rules) and `orders.save` (`apps-script/src/OrderEditor.ts`). The script recomputes prices and totals; the app only shows them.
  - Goods are read straight from the Goods tab, without photos, until the Goods card (P3-T01). Option price changes in `options_json` are in cents. "+amount" add-ons on order form questions are not applied in the admin editor.
  - A new order is Confirmed when "Already agreed" is on, otherwise a Request. Orders made by the baker don't lower stock yet (P3-T01).
  - Date and capacity problems come back as warnings first; the baker can tap "Save anyway". An unchanged due date isn't warned about again. Required questions aren't enforced for the baker.
  - Adjustments that are no longer active are dropped when an old order is saved again. Answers to questions that were removed are kept and shown as text fields.
  - Dates and times use the phone's own date and time pickers, so the editor needs no date package.
  - Choices (options, "Add a good", choice questions) use Mantine `NativeSelect`, the phone's own picker, and the customer name uses the browser's own suggestions. Mantine's `Select` and `Autocomplete` would add about 10 KB to the admin first load: the shell's scroll area already loads part of the same positioning library file, so the bundler puts the whole file in the shell. That would pass the 200 KB limit (D-037).
- **Consequences:** The shop needs script 0.9.0. The editor is a lazy route at `#/admin/orders/new` and `#/admin/orders/ID/edit`.
- **Date:** 2026-11-30

## D-040 Goods list and editor (P3-T01, part 1)
- **Context:** Plan Section 7 asks for a Goods screen with photos, recipes and sale settings. Photos need the Drive photo test (P0-S5) and a new Drive permission; recipe previews need the DOMPurify package. Both need the owner first.
- **Decision:**
  - P3-T01 is split. Part 1 (this) is the Goods list (search, category, status, "Only goods for sale") and an editor with Overview and Sale settings tabs. Part 2 is Drive photos. Part 3 is recipe Docs and ingredients. The Orders tab on a good waits for later.
  - New admin actions `goods.list` and `goods.save` (`apps-script/src/Goods.ts`). `goods.save` writes only the columns the editor shows. It never touches the photo, recipe, featured or sort columns. A new good goes to the end of the list (P3-T07 adds reordering).
  - Two goods can't share a name, counting archived ones, so old orders stay clear. Duplicate option names and choices are refused too.
  - Blank cells typed by hand read as: status Active, for sale yes, price type from the price, and the yes-or-no columns no. The order editor now uses the same reader.
  - Choices use `NativeSelect` and dates use the phone's date picker, as in D-039.
- **Consequences:** The shop needs script 0.10.0. The screens are lazy routes at `#/admin/goods`, `#/admin/goods/new` and `#/admin/goods/ID`.
- **Date:** 2026-11-30

## D-041 Drive photos for goods use the narrow `drive.file` permission
- **Context:** P3-T01 part 2 saves good photos in the baker's Drive. Google's simple Drive tool (DriveApp) needs permission to see and change every file in the baker's Drive. The owner chose the safer option.
- **Options:** (1) DriveApp with full Drive access; (2) the advanced Drive service with `drive.file`, which only reaches files and folders BakeDesk itself creates.
- **Decision:** Option 2.
  - `appsscript.json` adds the `drive.file` permission and turns on the advanced Drive service (v3). All Drive calls stay in `apps-script/src/Google.ts`.
  - On the first upload, the script makes `BakeDesk - {shop name}/Photos/Goods` at the top of My Drive and saves the folder IDs in Settings (`drive_root_id`, `drive_goods_photos_id`). It never searches Drive by name. If a saved folder was deleted, it makes a new one. The baker can move the folder anywhere.
  - The browser shrinks each photo to at most 1,600 px on its longer side, as a JPEG, before sending it (`goods.uploadImage`, 4 MB limit). Each photo is shared as "anyone with the link can view" so the storefront can show it.
  - Replacing a photo moves the old file to the Drive trash. If that fails, a warning goes in the Log tab.
  - Photo links use the `drive.google.com/thumbnail` style. In the owner's iPhone test (P0-S5, 2026-11-30) both styles loaded in the Home Screen app; Style A was kept because it is Google's documented Drive address. The `lh3.googleusercontent.com` style stays in `src/logic/drive.ts` as a fallback.
- **Consequences:** The shop needs script 0.11.0, the new `appsscript.json`, and `authorize` run once more to approve Drive. Files made by hand in Drive can't be used as good photos.
- **Date:** 2026-11-30

## D-042 Visual refresh: "farmstand market sign" (UI-V01)
- **Context:** The owner found the look too much like an Android (Material) app. The app is used on the web and on iPhone, and should feel like a professional bakery or farmstand ordering app, inspired by the Annathan Farms logo's lettering. Designed with the `frontend-design` and UI/UX Pro Max skills.
- **Decision:**
  - Headings use **Bitter**, a free (OFL-1.1) slab serif close to the logo's lettering, self-hosted from `@fontsource-variable/bitter`. Only the Latin file (34 KB) is loaded and precached for offline use; body text stays the system font (SF on Apple devices). Fallbacks: Rockwell, Roboto Slab, Georgia.
  - Colors, color generation and the Appearance controls are unchanged; the default accent stays deep olive.
  - Less accent fill: badges are soft and in sentence case; only each screen's main action is a filled button.
  - Thin lines instead of shadows; corners grow with size (10, 14, 20 px). The Orders list is one grouped list with inset dividers and chevrons. Goods stay as cards because they have photos.
  - Phone tabs are iOS-style: the current tab is tinted, with no bar or weight change. Header and tab bar are frosted. The side navigation's current row is tinted, without the left bar.
  - Order totals are set in Bitter. Standalone pages use the large title size. Prints will use Bitter for titles (print-report skill).
- **Consequences:** One 34 KB font file; JS budgets are unchanged. The plan's "no custom fonts" rule now allows this one heading font.
- **Update:** D-071 replaces Bitter with Caladea and Source Sans 3, and D-071/D-072 replace the thin lines with background color and soft shadows.
- **Date:** 2026-11-30

## D-043 Page tabs as nested side navigation links (UI-R02)
- **Context:** On tablets and wider, the owner wants the Orders lists (Requests, Open, Complete, All) as Mantine nested `NavLink`s in the side navigation instead of segment tabs.
- **Decision:**
  - The side navigation is now Mantine `NavLink` in its own chunk (`src/admin/shell/SideNav.tsx`), loaded only on wide screens, so it stays out of the admin first load (D-038).
  - Orders is a parent that opens and closes, open by default; the four lists are links under it. Requests shows the new request count.
  - The chosen list lives in the address (`#/admin/orders?view=requests`), so both the side links and the phone's segment tabs use it. An unknown or missing view opens Open.
  - On wide screens the segment tabs are hidden and the heading names the list ("Open orders", "Order requests", ...). Phones are unchanged.
  - The request count in the side navigation is read from the Orders list already loaded, so no extra request is sent.
  - The same applies to every list page with view tabs: Goods has its status lists (All, Active, Hidden, Archived) nested under it (`?status=`). On wide screens it hides its tabs; the heading names the list ("Active goods", ...).
  - Focused flows keep their tabs on every screen size. Editing one good keeps its Overview, Sale settings and Recipe tabs (`?tab=`, so a reload keeps the tab); they never move into the side navigation.
  - Choices inside a form (pickup or delivery, how a good is priced, light or dark) are answers, not pages, so they stay as segment controls everywhere.
  - The current link is tinted, without a left bar, to match the visual refresh (D-042).
- **Consequences:** Admin first load stays under 200 KB; the side navigation and its links load only on wide screens.
- **Date:** 2026-11-30

## D-044 Recipes: ingredients in the Sheet, recipe Doc in Drive (P3-T01, part 3)
- **Context:** Each good can have a recipe. The baker wants batch scaling in the app, and a Google Doc they can still use outside the app.
- **Decision:**
  - Ingredients live in the RecipeIngredients tab, with the yield (`yield_qty`, `yield_unit`) on the Goods tab. They are the source for scaling (×½, ×1, ×2 or a custom amount), done by `scaleQty` in `src/logic/recipe.ts`.
  - "Make recipe Doc" builds a Google Doc from HTML with Drive's conversion, saved in `BakeDesk - {shop}/Recipes` and not shared. Its ingredient table is a snapshot: later ingredient changes don't update the Doc. The method and notes are edited in Google Docs.
  - The in-app preview uses Drive's HTML export with the script's own token, so no new permission is needed. Exports over 500 KB are refused with "open it in Google Docs".
  - The browser cleans the export with DOMPurify (no scripts, forms, frames, styles or classes) in `RecipePreview`, a separate chunk loaded only when the preview opens, so the admin first load stays under budget. Lint allows `dangerouslySetInnerHTML` only in that file.
  - Shop folders are made by one helper (`apps-script/src/DriveFolders.ts`) shared by photos and recipes.
- **Consequences:** Script 0.12.0. A Doc deleted or trashed in Drive can be made again from the app.
- **Date:** 2026-11-30

## D-045 Payments and status changes (P3-T03)
- **Context:** The baker needs to send the invoice, record deposits and payments, fix mistakes and move orders through their statuses (plan Section 4).
- **Decision:**
  - One set of status rules in `src/logic/payments.ts`, used by the shop script. Reaching the total makes an order Paid; reaching the deposit moves Request or Pending Deposit to Confirmed. Complete and Canceled never change on their own.
  - Removing a payment moves the status back (Paid to Confirmed or Pending Deposit; Confirmed to Pending Deposit only when the payment took it below the deposit), so orders confirmed by hand stay Confirmed. The owner asked for payment removal.
  - "Send invoice" (owner's choice: the light version) marks the invoice as sent, makes the invoice link code (32 random characters, kept if it already exists) and moves a Request on. It is refused for unpriced or canceled orders. Emailing and sharing the link wait for Phase 5.
  - A payment above the balance shows a warning with "Save anyway", like the order editor. The script recomputes the amount paid from the Payments tab every time.
  - The order screen shows one main button for the next step: Send invoice, Record deposit (filled in with what's still owed), Record payment (the balance) or Mark complete. "Change status" and "Cancel order" sit behind a ⋯ button. Canceling is a status change, not a separate action.
  - The ⋯ button opens a bottom sheet, not a dropdown Menu: Menu's positioning code pushed the admin first load 12 KB over budget.
  - Duplicate order is left out (owner's choice).
- **Consequences:** Script 0.13.0 adds `orders.addPayment`, `orders.deletePayment`, `orders.setStatus` and `orders.sendInvoice` (admin only). The admin first load is at 200.0 of 200 KB; the owner has said going over is fine ("It's ok if we go over 200kb"), so the next card that needs it raises the limit and logs it here.
- **Date:** 2026-12-01

## D-046 Clearer payment flow (P3-T03 follow-up)
- **Context:** The owner found the first version confusing: the "Already agreed with the customer" switch didn't say what it did, and after sending an invoice there was no obvious way to record money. He asked for two main choices, "Record deposit" or "Mark as paid", with only "Mark as paid" once the deposit is in.
- **Decision:**
  - The order screen's main buttons: Request shows "Send invoice"; Pending Deposit shows "Record deposit" plus a second "Mark as paid"; Confirmed shows "Mark as paid"; Paid shows "Mark complete". "Mark as paid" opens the payment form filled in with the balance.
  - New orders replace the switch with "Payment so far": Nothing yet (send an invoice), Deposit paid or Paid in full, plus "Paid by". The shop script records that payment itself (amount worked out from the order, never trusted from the browser) and sets the status with the same rules as any payment. It refuses "Deposit paid" when there is no deposit and any payment on an unpriced order. Edits ignore the choice.
- **Consequences:** Script 0.14.0 (`orders.save` takes `paidSoFar` and `paidMethod` instead of `alreadyAgreed`). Orders can no longer start Confirmed without a payment; "Change status" still can.
- **Date:** 2026-12-01

## D-047 Admin first-load budget raised to 210 KB
- **Context:** After D-046 the admin first load was 200.0 KB, and GitHub's build rounded it just over the 200 KB limit, so the deploy failed. The owner said: "It's ok if we go over 200kb."
- **Decision:** Raise the admin limit in `tools/check-budget.ts` to 210 KB. The storefront and invoice limits stay as they are.
- **Consequences:** There's room for P3-T07 and later Phase 3 screens. If the limit needs to go up again, log it here.
- **Date:** 2026-12-01

## D-048 Featured goods and reorder (P3-T07)
- **Context:** Plan Section 7 asks for a Featured star and a Reorder mode, with drag as an option that needs a package.
- **Decision:**
  - The owner chose Move up / Move down buttons only, so no drag package is added.
  - Reorder mode lists only the goods on the storefront (for sale and Active, owner's choice). `goods.reorder` puts them first in the baker's order and keeps every other good after them in its old order. If the storefront goods have changed since the screen opened, it refuses and asks the baker to refresh.
  - Featured can be set in two places (owner's choice): a star on each good in the grid, and a switch in the editor. The star uses a new admin action, `goods.setFeatured`, which isn't in the plan's list but saves sending the whole good. `goods.save` accepts `featured`; leaving it out keeps the Sheet's value.
- **Consequences:** Script 0.15.0. Both actions clear the storefront cache. The storefront's Featured section comes with P5-T01.
- **Date:** 2026-12-01

## D-049 Print Center, part 1: the Open Orders sheet (P4-T01)
- **Context:** Plan Section 9 asks for a Print Center with the Open Orders sheet and the Bake List. The iPhone printing check (P0-S4) hasn't been run yet.
- **Decision:**
  - The owner chose to build first and run the iPhone printing check on the finished screen, and to ship in two parts: the Open Orders sheet now, the Bake List next.
  - A new admin action, `reports.orders` (`apps-script/src/Reports.ts`), returns every order due in a range of up to 92 days, except canceled ones, with items, answers under each question's print label, notes and address. The screen picks statuses itself, so the Include requests and Include complete switches don't ask the shop again.
  - Filtering, sorting and totals stay in `src/logic/reports.ts`; presets, details text and the CSV are in `src/logic/printCenter.ts`. "This week" runs from today through Sunday. CSV cells that start with `=`, `+`, `-` or `@` get an apostrophe.
  - The preview is the printout: a white "paper" card styled by `src/styles/print.css` in both color schemes. Printing hides the app's header, tab bar, banners and controls. Landscape is asked for through a named `@page`; portrait still reads well.
  - The Schedule day sheet has a "Print this day" button (owner's choice) that opens the Print tab on that day.
- **Consequences:** Script 0.16.0. The Print tab loads on its own, so the admin first load is unchanged. The owner checks printing on the iPhone (AirPrint or Save as PDF) in light and dark mode.
- **Date:** 2026-12-01

## D-050 Print Center, part 2: the Bake List (P4-T01)
- **Context:** Plan Section 9.3 asks for a Bake List next to the Open Orders sheet.
- **Decision:**
  - A "Report" switch at the top of the Print tab picks Open Orders or Bake List. Dates and the Include requests and Include complete switches are shared.
  - The Bake List uses the same orders as the Open Orders sheet plus the existing `goods.list` reply (unit, pieces per unit and category order), so the shop script doesn't change. Goods load only when the Bake List is open. The totals come from `bakeList()` in `src/logic/reports.ts`.
  - Split by day is on by default and only shows when the dates cover more than one day. When it's on, each day is followed by "Total for" the whole range. (Replaced by D-212: a split list shows only the days.) Order count and Pieces start on; Item notes start off.
  - Quantity and unit are separate columns ("6 | loaf"), so the list never needs to guess plurals.
  - The Bake List prints in portrait. Its CSV has a Day column: the date for each day's rows and "Total" for the range total.
- **Consequences:** Script stays at 0.16.0. The admin first load is unchanged. The owner checks printing on the iPhone.
- **Date:** 2026-12-01

## D-051 Live report tabs in the Sheet (P4-T02)
- **Context:** Plan Section 9.4: `setup()` adds report tabs so the baker can print from Google Sheets without the app.
- **Decision:**
  - `setup` adds "Report: Open Orders" and "Report: Bake List" when they're missing, and never changes them afterwards. The baker may edit them; deleting one and running `setup` again gives a fresh copy.
  - Each tab has From (`=TODAY()`) and To (`=TODAY()+6`) in B3 and B4, and Include requests and Include complete (TRUE or FALSE) in B5 and B6. One `QUERY` formula fills in the rest from `OrderItems`, using its copies of due date and status.
  - Open Orders is one row per item (owner's choice): Due date, Customer (looked up on Orders), Item, Variant, Qty, Item note, Status. The Bake List totals Qty for each item and variant.
  - Formulas use column letters read from the Sheet's own headers when the tab is made (`src/logic/sheetReports.ts`), so a Sheet with moved columns still works. If the baker moves columns later, a fresh copy of the tab fixes it.
  - The report tabs are optional, so a missing one doesn't make the app ask for setup, and `schema_version` stays 1.
- **Consequences:** Script 0.17.0. The owner runs `setup` once in Apps Script to get the tabs, then checks both formulas in the real Sheet.
- **Date:** 2026-12-01

## D-052 Storefront page (P5-T01 part 1)
- Split into 4 parts (owner): 1 the read-only page, 2 the good sheet and request cart, 3 the request form and `order.submit`, 4 inspiration photos.
- New public action `storefront.get` (script 0.18.0) sends only what customers see: shop name, tagline, announcement (only when switched on), paused flag, currency, photos, About, Policies, contact, social links, theme, active categories, Active and sellable goods, and active FAQ entries. Public settings come from a fixed list in `apps-script/src/Storefront.ts`, not the Sheet's `public` column, so a mistaken cell can never leak a private setting.
- The reply is cached for 1 minute (owner), so hand edits in the Sheet show within a minute; every save from the app clears it at once.
- Sold-out goods stay on the menu with a "Sold out" label; "Only N left" shows at 5 or fewer (owner). Stock counts are sent only for goods with a total stock limit.
- Goods with no category, or a switched-off one, show under "More" ("Menu" when there are no categories). Empty categories are hidden.
- Category chips wrap onto new lines instead of scrolling sideways; this is easier on a phone and keeps ScrollArea (about 5 KB) out of the page.
- Storefront size limit raised from 185 KB to 225 KB (owner: "raise-225"), leaving room for the request form. Part 1 measures 196.5 KB.

## D-053 Good sheet and request cart (P5-T01 part 2)
- Tapping a good opens a bottom `Drawer` with photo, price, description, allergens, option pickers (`Radio.Group`; optional groups have "None"), a `NumberInput` for quantity and an optional note (500 characters). Required options must be chosen before "Add to request".
- Quantity starts at the good's minimum (or one step), moves in its step, and tops out at the smaller of its maximum and the stock left. A typed amount is rounded to the nearest allowed step.
- Adding the same good with the same options adds to the quantity already there; a new note is joined to the old one (owner).
- The request shows in a bar stuck to the bottom of the screen ("Your request · 3 items · about $36.00") that opens the list, where customers change quantities or remove items (owner). The total is labeled as an estimate the baker confirms; goods the baker prices are marked "Price set by the baker" and left out of the total.
- Paused shop or sold-out good: details still open, but "Add to request" is replaced by the reason (owner).
- The cart lives in memory and in this tab's sessionStorage under `cart:SHOP_ID` (new helpers in `src/storage.ts`). Goods that leave the menu drop out of it.
- The sheets load only on the first tap (`React.lazy`), keeping Drawer and NumberInput out of the first load (200.1 of 225 KB).

## D-054 Request form and `order.submit` (P5-T01 part 3)
- Scope (owner): this part checks dates, stock, prices and spam. Per-good questions, question price add-ons and instant invoices wait for P5-T02.
- The form is its own page, `#/request`, loaded only when opened, with a "Back to the menu" link (owner). Five steps: day, pickup or delivery, details (shop questions and notes), contact, and check and send.
- Delivery is a new public setting, `delivery_on` (off by default), set with the pickup address and terms in a new "Ordering" section of the admin Storefront screen (owner). There is no time picker; the baker adds a "Pickup time" question if they want one (owner).
- `storefront.get` now also sends `ordering`: today, the date rules, how full each future day is (counts only, no customer details), the active questions, pickup address, delivery flag and terms. The calendar uses the same availability rules as the shop script to grey out days that won't work for the whole cart; the script checks everything again.
- New public action `order.submit` (script 0.19.0). It re-reads goods, prices, dates and stock inside the lock, ignores any price or status sent by the browser, and saves a Request with source "storefront". Goods with total stock are lowered when the request is saved.
- Spam protection: a hidden "Website" field and a 3-second minimum fill time drop bots quietly (they see a success page with no number). The same email or phone can send once a minute (stored as a hash in the script cache), and the shop takes at most 60 storefront requests a day.
- On "day filled up" or "sold out" replies, the page reloads the menu, shows the shop's message and keeps everything typed; a date problem goes back to the calendar step.
- Success shows the request number and an "Add to calendar" (.ics) download, and empties the cart. Choice questions use the phone's own picker (`NativeSelect`).

## D-055 Updates load by themselves
- Owner: "just reload automatically" instead of the "Update available" toast, choosing "when safe".
- When a new version is ready, the app reloads straight away if nothing has been typed on the current screen. If something has, it waits until the app goes to the background or the person moves to another screen, so a half-typed order or request is never lost. No toast is shown.
- The service worker still waits for the app's go-ahead (`registerType: 'prompt'`), which is what lets the app pick a safe moment.

## D-056 Inspiration photos on requests (P5-T01 part 4)
- When a good in the request takes inspiration photos, step 3 of the request form offers up to 3. The phone shrinks each to 1,280 px JPEG; anything still over 800 KB is turned away with a plain message (plan Section 5.4).
- Photos travel inside `order.submit` (script 0.20.0) rather than through a separate upload, so an anonymous caller can't put files in the baker's Drive without a request that passes every check. The script checks the count, the JPEG type and the size, and ignores photos when no chosen good takes them.
- The request is written first; the photos are saved afterwards, outside the lock, to `Photos/Inspiration` (link-view, unlisted, unguessable IDs) and listed in `photo_file_ids`. A photo that fails to save is noted in the Log and the request still goes through.
- Owner: "Show the photos on the order page (tap to zoom)". The order page now shows them in an "Inspiration photos" section; tapping one opens it full screen. `orders.get` returns photo links (`photoUrls`) instead of a count.
- The photo shrinker moved to `src/components/photo.ts` so the storefront and the goods editor share it.

## D-057 Check for updates
- Owner: "When I open the PWA on my phone it's always behind". The Home Screen app on iPhone usually wakes up from memory without reloading, so the service worker never looked for a new version.
- The app now asks for a new version each time it comes back to the front and every hour while open. When one is found, it reloads by the D-055 rules.
- More has a "Check for updates" button under the app version. It says whether you have the latest version, a newer one is on its way, or the phone is offline.
- Phones still on an older version need one manual refresh to get this fix: swipe the app away and reopen it.
- **2026-12-29 (PERF-01, D-243):** these reload rules now apply only in the admin. Customer pages still check for new versions but never reload for one; the next visit loads it.

## D-058 A good's missing category no longer blocks saving
- Owner report: saving a good failed with "That category is no longer in the Sheet" even after refreshing. The good's category cell held a value that matched no category, so the picker showed "No category" while the old value was still sent.
- The good editor now matches the category by ID, or by name if it was typed into the Sheet. If nothing matches, it starts as "No category" with a note saying so. The script's check is unchanged.

## D-059 Full order.submit rules (P5-T02)
- Questions can be for certain goods or categories. In the FormQuestions tab, set `scope` to `good` or `category` and list the goods or categories in `scope_ids` by ID or name, separated by commas or `|`. Names the Sheet doesn't have are ignored. Shop-wide questions (`scope` blank or `all`) work as before.
- The request form, the script and the order editor all use one rule (`questionsFor` in `src/logic/questions.ts`). The script drops answers to questions the request wasn't asked. The order editor also keeps showing a question that already has an answer.
- Question price add-ons ("+5" on a choice) are skipped. Owner: "we could just skip the whole add-on feature for now." His idea for later: add-ons as goods of their own, set per good, with suggestions like a discount for 3 or more (BACKLOG, Later). Instant invoices stay in Phase 8.
- "Total" stock (`stock` is how many are left) is now held by every order that isn't canceled, including orders the baker adds or edits. Editing an order changes stock by the difference. Canceling gives the stock back; un-canceling takes it again. Stock never goes below 0; a shortfall is noted in the Log.
- Orders the baker added before script 0.21.0 never took stock, so canceling one of them gives back stock it never took. Check the Goods tab after canceling an old order.
- Script 0.21.0. The app accepts older scripts (questions without a scope count as shop-wide), so `MIN_SCRIPT_VERSION` is unchanged.

## D-060 Customers see and cancel their order through a private link
- Owner: customers "have no way to see their order again ... and no way to cancel within the app." Customer sign-in stays out of scope for v1 (plan Section 1): it would widen the security surface and shut out customers without Google accounts.
- Instead, P5-T03 gives each request its private order link (the invoice token, 24+ random characters) as soon as it is sent. The page shows the status, items and payments, and later the invoice.
- Owner chose: the customer can cancel directly until a deposit is paid. After that, the page says to contact the baker. Canceling gives back held stock (D-059).

## D-061 The customer's order page (P5-T03 part 1)
- Every new order (from the storefront or typed in by the baker) gets its private link code when it is made: 32 random letters and numbers, kept in the Orders `invoice_token` column. Older orders get one when their invoice is sent. The request "sent" screen shows **View your order**; the order page has **Copy customer link** for the baker.
- Three public actions, no sign-in: `invoice.get`, `invoice.markSent` and `invoice.cancel`. Each needs the exact code. A wrong, near or badly formed code all get the same "We couldn’t find that order" reply. The reply never includes the customer's email or phone, the baker's notes, or other orders.
- Before the invoice is sent, the page shows the items and an "estimated total" with no way to pay. After, it shows the deposit (or balance) due, a **Pay with** button for Venmo, Cash App and PayPal, and the Zelle details with a Copy button. Methods appear only when something is due.
- **I sent payment** asks how the customer paid and takes an optional note (up to 300 characters). It sets `customer_marked_paid_at` and writes the method and note to the Log only. Limited to once a minute per order.
- **Cancel my order** works only for a Request or Pending Deposit with nothing paid. It cancels the order, gives back held stock (D-059) and stamps a new Orders column, `canceled_by_customer_at`. The baker sees a **Canceled by customer** badge on the order and in the list. If the baker changes the status back, the stamp is cleared.
- The first time a customer opens a sent invoice, `invoice_first_viewed_at` is stamped and a Log row is added.
- The dropdown on the page is Mantine `NativeSelect` (the phone's own picker), which saves about 17 KB over `Select`.
- Bundle: the order page first load is about 201 KB, because the shared app shell alone is 176 KB. The owner said "It's ok if we go over 200kb", so the limit goes from 185 KB to 210 KB.
- Script 0.22.0. After pasting it, run `setup` once to add the `canceled_by_customer_at` column (until then the Orders list asks for setup).

## D-062 Payment methods screen (P5-T03 part 2)
- **More → Payment methods** edits the deposit (percent of the total, flat amount, or no deposit) and the Venmo, Cash App, PayPal and Zelle details, plus **Payment notes**. These were already Settings keys; before this they could be changed only in the Sheet.
- A new deposit setting applies to new invoices. Orders already priced keep their deposit.
- If a Venmo, Cash App or PayPal name can't make a pay link, the screen says so but still saves. Customers then see the name with a Copy button.
- Owner chose: Payment notes are shown to customers on their order page, below the payment methods, only when something is due. No "pay buttons" preview (owner chose to keep the screen simple).
- Script 0.23.0 adds `paymentNotes` to `invoice.get`. Older scripts leave it out and the page shows no notes, so `MIN_SCRIPT_VERSION` is unchanged. No setup run is needed.

## D-063 Receipt print (P5-T03 part 3)
- Plan Section 10.2: once any payment is recorded, the customer's order page shows **Print or save receipt**. Owner chose to add a **Print receipt** button on the baker's order screen too, shown at the same point.
- One shared receipt (`src/components/Receipt.tsx`) for both: shop name, order number, customer, items, subtotal, adjustments, total, each payment, paid so far, and balance due or "Paid in full". The baker's copy also shows each payment's method; the customer's page doesn't get methods from the script.
- The receipt is added to the page only when the button is pressed, and only shows on paper (`print.css`); while it's there it is the only thing printed. Always black on white. Saving a PDF uses the phone's print sheet; a PDF saved to Drive stays in Phase 8.
- A plain table instead of Mantine's Table keeps the invoice page small (202.3 of 210 KB). No script change.

## D-064 Customer emails and Text the link (P5-T04)
- Plan Section 10.4: emails go from the baker's own Gmail through `MailApp`, so no email service sees customer data. Replies go to the shop's `contact_email` when it's set.
- Owner chose: **Send invoice** shows "Email it to …" and the payment form shows "Email a receipt to …", both checkboxes **on by default**, shown only when the order has an email. With no email, the invoice box points to Text the link or Copy customer link.
- The invoice and payment-received emails use the light theme's `accent` and `textOnAccent` for the header band and button; body text stays dark. Both link to the customer's order page (`#/i/CODE`). The browser sends its own site address; the script accepts only `https://` addresses (or `http://localhost` for testing) with no `#` or quotes.
- An email never undoes the change. The notice says whether it was sent, there was no address, Gmail's daily limit was reached (checked first, with a Log row), or it failed (Log row).
- Owner chose: **Text the link** shows whenever the customer has a phone number. It opens Messages with "Hi NAME, here's your order NUMBER: LINK" ready to send.
- Script 0.24.1 needs the new "send email as you" permission: replace `appsscript.json`, paste the script, run `authorize` (it now touches `MailApp` too) and approve, then deploy. Google only asks when a function is run in the editor, not on deploy. Older scripts ignore the new fields and send nothing, so `MIN_SCRIPT_VERSION` is unchanged. Reminder emails stay in P6-T02.

## D-065 Owner alerts by email and ntfy (P6-T01)
- Plan Section 10.3 and spike P0-S3. Owner chose **ntfy** for phone alerts (free, no account, works on iPhone through the ntfy app). OneSignal was not added. The in-app badge already came with the Orders card.
- Alerts go out for a new request, the first time a customer opens their invoice (once per order), and when a customer taps "I sent payment". Email goes to the Google account that owns the shop from its own Gmail; it may include the customer's name, items and estimate. Owner chose: **phone alerts never include customer names**, because ntfy.sh is someone else's server. They carry only the order number, the date, the item count and the payment method.
- The ntfy topic is made by the script: `bakedesk-` plus 24 random characters (120 bits). Anyone with the topic can read the alerts, so the screen says to keep it private. It's stored in the `ntfy_topic` Settings key, which `settings.save` can't change.
- New Settings key `site_url`, written only by the admin action `alerts.save` (from the browser's own address, `https://` only). Alerts use it to link to `#/admin/orders/ID`. Public actions can't set it, so nobody can plant a fake link in the owner's alerts.
- New admin actions `alerts.save` and `alerts.test`. Owner chose: a **Send a test alert** button that says what happened to the email and the phone alert.
- An alert never stops the customer's action: failures go to the problem log, and a reached Gmail limit gets a Log row. Anonymous callers can only trigger alerts through paths that are already rate limited (requests: 1 per minute per contact, 60 a day; invoice open: once per order; "I sent payment": 1 per minute per order). Gmail quota guards come in P6-T02.
- ntfy uses the "connect to an external service" permission the script already has, so no new approval. Script 0.25.0. `MIN_SCRIPT_VERSION` is unchanged; on an older script the Alerts screen asks for a script update.
- Update (script 0.25.1): the owner's test email arrived but the phone alert didn't. ntfy.sh limits anonymous senders by address, and Google's servers share addresses, so alerts from the shop script often hit that limit. Owner chose: **an optional free ntfy.sh account access token**, pasted on the Alerts screen. It's stored in the private `ntfy_token` Settings key and sent only to ntfy.sh as an `Authorization` header. The app never gets it back (`settings.get` shows only `saved`), and `settings.save` can't change it. Leaving the field empty keeps the saved token; turning phone alerts off and saving removes it. A failed test alert now shows ntfy's own reason.
- Update (later the same day): the token didn't help. ntfy.sh still answered "429: daily message quota reached". Its free tier counts messages by the sender's address, even with a token (binwiederhier/ntfy#1726), and Google's shared servers use up that count. So ntfy is **not free for our use**: sending from the shop script. Owner chose: **replace ntfy with Telegram** (next change). Owner rule from this: check that a service is free for our exact use before recommending it (now in AGENTS.md).

## D-066 Weekly Sheet backups (P6-T02 part 1)
- Plan Section 6 (backups). The script only has `drive.file` (D-041) and the current Sheet, so it can't copy the Sheet file. Instead it builds a new spreadsheet, `BakeDesk backup YYYY-MM-DD`, with the Sheets service (allowed for files the script makes), copies every tab's values except Sessions, and moves it into the Backups Drive folder. Report tabs keep their formulas only in the real Sheet; the backup has plain values.
- Keeps the newest **4** backups. Older files named `BakeDesk backup …` in the Backups folder are moved to the Drive trash (not deleted), and only files BakeDesk made, since `drive.file` can't see others. Backups stay private, like receipts.
- Runs **Sunday at 9 pm** shop time from a time trigger, and on demand with **More > Backups > Back up now** (admin action `backup.run`). The last backup date is the private `backup_last_at` Settings key.
- New permission "run when you're not using it" (`script.scriptapp`) and the Sheets service in `appsscript.json`. Running `authorize` (or `setup`) installs the trigger once. Script 0.26.0.
- Not yet checked on the real script: whether the Sheets service creates the copy with only these permissions. Owner check after updating.

## D-067 Chromagentic 1.0.0-beta.0 (UI-C01)
- **Context:** the owner asked to move to the new Chromagentic beta and rebuild the colors with it. Upgrading from 0.3 changes several defaults (see Chromagentic's `docs/UPGRADING.md`).
- **Decision:** the submodule moves to v1.0.0-beta.0, and `theme.ts` follows the engine's recommendations wherever it has one. The role-to-Mantine mapping, the default accent and the earthy neutral tint (D-007) stay.
  - Removed our own levels: subtle text (was at least 5:1) and strong borders (was 4.5:1) now use the engine's tiers, which hold their minimums on cards and menus too.
  - The ten Mantine shades are ten of the engine's own contrast steps (1.06 to 14.8) instead of our hand-picked ones.
  - The light page is lighter: OKLCH lightness 0.99, chosen by the owner within the engine's recommended 0.98 to 1 (was 0.97). Dark stays at 0.15, the engine default.
  - Main `text` is softer: about 8:1 on the light page (was 13:1) and 10:1 in dark (was 12:1).
  - Faint colors (tints, status backgrounds) blend with the page, so they look calmer. Menus sit a touch lighter than the page.
  - The light accent is now exactly the chosen color (the olive was nudged before).
  - Kept, because the beta still needs them: `border` asks for `kind: 'border'` (the engine's plain `border` is a faint 1.6:1 divider, but ours outlines inputs, which need 3:1). Status colors keep their 5.4:1 setting (without it they drop below 4.5:1 on their own tint). The two engine runs stay (D-014 item 1 is still present).
  - The dark palette's middle shades are picked between their neighbors (main text, subtle text, border) instead of fixed neutral steps, so Mantine's light-to-dark order holds.
- **Consequences:** `THEME_GENERATOR_VERSION` is 2, so the shop script builds fresh themes instead of using cached ones. Script 0.26.1: paste the new script so the storefront and invoice get the new colors. Optionally run `checkTheme` in Apps Script again (spike S7).

## D-068 Customer reminders (P6-T02 part 2)
- Plan Section 10.4. The owner chose: a **balance reminder 2 days before** the order date (only once the invoice is sent and a balance is owed; at most once every 2 days), a **pickup or delivery reminder the day before**, both **on** by default, sent **daily at 8 am** shop time by a time trigger (`dailyReminders`). When both are due the customer gets one email.
- Only Pending Deposit, Confirmed and Paid orders get reminders. The rule is shared logic (`src/logic/reminders.ts`); the script stamps `balance_reminded_at` and `pickup_reminded_at` on the order so a reminder is never sent twice.
- **Gmail limit:** reminders never use the last **10** emails of the day; those stay for invoices and owner alerts. Reminders that wait are tried again the next morning, and the owner gets one alert saying how many wait (no customer names).
- Orders with no email show **Needs reminder** in the Orders list. The order page offers **Text reminder** (Messages with a ready-made text) or **Mark as reminded** when there is no phone; either clears the tag (`orders.markReminded`, admin only; the script works out which reminders it covers).
- The switches live in a new **Customer reminders** section on More > Alerts (`reminder_balance_on`, `reminder_pickup_on`).
- Script 0.27.0. After pasting, run `setup` once: it adds the two Orders columns and the 8 am trigger. Until then the Orders list asks for setup (as in D-060).
- Next: phone alerts move from ntfy to Telegram (P6-T03). The owner chose: paste the bot token, send the bot a message, tap Connect (the script finds the chat with `getUpdates`); phone alerts leave out customer names. The Telegram Bot API is free and its limits are per bot, not per server address.

## D-069 Phone alerts by Telegram (P6-T03) — superseded by D-113
- Replaces ntfy (D-065), which isn't free when sending from Google's shared servers. Checked first, as the owner asked: Telegram's Bot FAQ (https://core.telegram.org/bots/faq, "My bot is hitting limits") says bots message people at no cost, and its limits are per bot and per chat (about 1 message a second in one chat), not per server address. BakeDesk sends a few alerts a day. Its Bot API page (https://core.telegram.org/bots/api#getting-updates) says messages to a bot wait at most 24 hours, so the owner taps Connect within a day of tapping Start.
- The owner makes their own bot with @BotFather and pastes its token on More > Alerts. The script checks it with Telegram (`getMe`) before saving and stores the bot's name. The token is in the private `telegram_token` Settings key: the app only ever sees `saved`, `settings.save` can't change it, and it's taken out of any error text.
- **Connect** (new admin action `alerts.connectTelegram`) reads the bot's waiting messages (`getUpdates`), saves the newest private chat (`telegram_chat_id`, `telegram_chat_name`) and says hello there. The screen shows "Connected to NAME" so the owner can tell if a stranger messaged the bot first, and Connect again fixes it. A new token starts unconnected.
- Alerts are one message: the title, then the details, with an **Open in BakeDesk** button when the site address is saved. Invoice-opened alerts arrive without a sound. Still no customer names (D-065).
- Owner chose: turning phone alerts off **keeps** the bot and connection, so turning them back on needs no setup. And `setup` **clears the old ntfy rows**: it takes out `ntfy_topic` and `ntfy_token` and changes a `push_provider` of `ntfy` to `none` (Sheet schema version 2).
- No new permission: Telegram uses the "connect to an external service" permission the script already has. Script 0.28.0. `MIN_SCRIPT_VERSION` is unchanged; on an older script, saving Telegram or tapping Connect asks for a script update.
- The plan sections that still mention ntfy (spec 02, 03, 04, 10, 12, 13) are replaced by this decision.

## D-070 Keep Mantine and build a design layer; shadcn/ui only if the restyle trial fails (UI-L00)
- **Context:** The owner finds the UI generic and cheap-looking and asked whether to restyle Mantine or replace it with shadcn/ui. Full evaluation, measurements and both guides: `docs/UI_LIBRARY_EVALUATION.md`.
- **Findings:**
  - Five of the seven problems the owner listed come from settings we never made (spacing, font sizes, shadows, input, alert and toast styles), not from Mantine limits. shadcn/ui would need the same design work.
  - Mantine's visual parts are about 45 KB of admin JavaScript and 35 KB of storefront JavaScript (gzipped). A trial shadcn/ui build (Base UI, Tailwind 4, outside the repo) needed about 54 KB for the storefront's set of parts: about 19 KB more JavaScript, but about 26 KB less CSS. Admin has 2.4 KB of room, and a gradual switch would put every page about 50 KB over its limit. The owner asked to keep today's limits.
  - shadcn's real advantages: we own each component file, its bottom sheet swipes to close, and its CSS is smaller.
- **Decision:**
  - Keep Mantine. Build a BakeDesk design layer: one CSS file per component in `src/theme/parts/`, connected through `theme.components` `classNames`; `unstyled` where Mantine's CSS gets in the way; a full spacing, type and shadow scale; import only the Mantine component CSS files we use.
  - Direction: clean, minimal, modern, with Bitter headings and the accent as the brand twist. This revises D-042's "thin lines instead of shadows" to hairlines plus one soft depth level.
  - **Decision gate:** UI-L01 restyles Button, Card, Badge, the bottom sheet and the app frame. The owner compares it on an iPhone in light and dark. If it still looks cheap, switch to shadcn/ui (Base UI) with the guide in Section 9 of the evaluation, after approving its packages and a temporary budget.
- **Consequences:** No new packages and no JavaScript growth. Cards UI-L01 to UI-L05 in the backlog. Swipe-to-close sheets are decided in UI-L03.
- **Date:** 2026-12-01

## D-071 Restyle: Caladea and Source Sans 3, warm accents, pill buttons, no lines (UI-L01)
- **Context:** First step of D-070's restyle. The owner chose the fonts, colors and shapes.
- **Decision:**
  - **Fonts:** headings use **Caladea** (Google Fonts, OFL-1.1, from `@fontsource/caladea`), bold only, Latin file only (21 KB). Body text uses **Source Sans 3** (OFL-1.1, `@fontsource-variable/source-sans-3`), Latin variable file (29 KB). Their x-heights are close, so they sit well together. Bitter is removed (replaces that part of D-042). Fallbacks: Cambria and Georgia for headings, the system font for body text.
  - **Sizes:** body text is 17 px, because Source Sans 3 looks small at 16 px. Font sizes 13, 15, 17, 19 and 22 px. Spacing on a 4 px grid (4, 8, 12, 16, 24 px). Headings are weight 700, since Caladea has only regular and bold.
  - **Colors:** the default accent is **rust red `#A4462A`** (was deep olive). The swatches put warm colors first: Rust, Terracotta, Clay, Walnut, Cocoa, Honey, Wheat; then Olive, Sage, Plum and Slate blue. Grays no longer follow the accent: they have a fixed, barely-there warm hint (hue 70, chroma 0.004 to 0.006), so the app chrome is gray whatever accent is picked. `THEME_GENERATOR_VERSION` is 3.
  - **Shapes:** buttons, icon buttons, chips, badges and segmented controls are pills. Cards and menus have no outline; they stand apart by background color and a soft shadow. Dividers are faint (the border color at about 25%). Inputs keep their full 3:1 outline so they stay easy to find.
  - The design layer lives in `src/theme/design.css` (surface and shadow variables per color scheme) and `src/theme/parts/` (Button, ActionIcon, Card, menus, notifications, Divider).
- **Consequences:** Two font files (50 KB, precached); JavaScript budgets unchanged. Existing shops keep the accent saved in their Sheet: tap **Reset to rust red** on More > Appearance to switch. Script 0.28.1 (new default accent and theme version); paste it so the storefront gets the new colors. Not done yet: loading only the Mantine CSS files we use (D-070); it needs a browser check of every screen, so it's in the backlog (UI-L06).
- **Date:** 2026-12-01

## D-072 Admin frame and full-content loading overlay (UI-L01)
- **Frame (admin only):** no lines anywhere. The header and the side navigation sit on the gray chrome color. On phones the header is frosted chrome, and the tabs are a **floating pill** above the bottom edge with a soft shadow; the space around the pill can still be tapped through. On tablets and computers the side navigation has no background of its own, and each page sits in a **floating rounded panel** (page color, 20 px corners, soft shadow). The storefront and invoice pages are unchanged.
- **Saving overlay:** `ContentBusy` (`src/components/ContentBusy.tsx`) replaces the per-card `LoadingOverlay`. It covers the whole content area (everything except the header, side navigation and tab bar, which stay usable) and says what is happening to screen readers ("Saving the order"). It shows only while saving or uploading, never while reading data; reading still uses skeletons.
- **Date:** 2026-12-01

## D-073 Background loading of the main lists (UI-L01)
- Once the admin has the shop's settings and the device is online and idle, it quietly loads, one at a time: the Open orders list, this month's Schedule, the Goods list, today's Print Center orders and the FAQ. It also downloads each of those screens' code. Moving to another screen then shows data straight away (the cache already keeps data offline, D-024).
- Owner chose: **main lists only**. Single orders, the order editor and recipe previews still load when opened, to keep the shop script's daily quota for real work.
- A list that's already loaded and fresh is skipped. On Safari, which has no idle signal, it starts 1.5 seconds after the first data. The screen code and fetch settings load on demand, so the admin's first download grows by under 1 KB.
- **Date:** 2026-12-01

## D-074 Baker feedback from Bakesy: keep list and new cards
- **Context:** The owner interviewed the baker, who is moving from Bakesy to BakeDesk, about what she liked and didn't. Some things she likes BakeDesk already does; others are gaps.
- **Decision:**
  - What she relies on and BakeDesk already does is listed in `docs/BAKER_MUST_KEEP.md`, with the tests that guard it. Every task reads it (AGENTS.md); changing anything on it needs the owner's yes.
  - The gaps are cards BK-01 to BK-06 in `docs/BACKLOG.md`. Owner's answers: auto-complete covers Paid and Confirmed orders the day after their due date, and flags a balance still owed; "request for review" in her notes means the existing request review flow, not customer reviews; a pre-order is a **Drop** (goods, pickup date, order window), auto-approved and paid straight away, while everything else stays a Request; when ordering is closed each good shows Order, Sold out or "Message for availability"; "Message to order" is a short form saved in BakeDesk; min and max are per good, with per-drop overrides.
  - Drops replace Phase 8's "instant-invoice goods". The good editor's "Send the invoice right away" switch is saved but unused; BK-02 removes or reuses it.
  - BK-01 changes D-045 ("Complete never changes on its own"): the daily run may complete orders. Payments still never move an order out of Complete.
- **Consequences:** Docs only; no code or script change.
- **Date:** 2026-12-01

## D-075 Orders complete themselves (BK-01)
- **Context:** The baker had to move every finished order to Complete by hand.
- **Decision:** The daily 8 am job first marks Paid and Confirmed orders Complete once their due date has passed (shop time zone), then sends reminders. Rule: `completesToday` in `src/logic/autoComplete.ts`. Request, Pending Deposit, Complete and Canceled orders are never touched. The first run completes all older orders too (owner didn't answer; the baker's ask was "automatically", so old finished orders shouldn't keep cluttering Open). A Complete order with money still owed shows **Balance owed** (worked out from status and balance; no new Sheet column) until a payment clears it. One Log row lists the completed order numbers. This replaces D-045's "Complete never changes on its own" for this one case; payments still never move an order out of Complete.
- **Consequences:** Script 0.29.0: paste and deploy. The trigger already exists, so `setup` isn't needed. No emails to customers.
- **Date:** 2026-12-01

## D-076 Desktop layout: wide storefront, capped dialogs (UI-L07)
- **Context:** On a computer the storefront was a narrow 40rem column, bottom sheets stretched across the whole screen, and admin forms stretched across the page panel.
- **Decision:**
  - The storefront page is built from full-width **bands**. A band's background can fill the screen; its content keeps to a 72rem inner column (about 1150 px), and text keeps to about 42rem for easy reading. The cover photo runs edge to edge (cropped to a banner, at most 28rem tall). About sits on a tinted band with its photo beside the text from tablet size up. Policies and FAQ sit beside Contact on desktop. The footer is its own tinted band.
  - Goods grids show 2 across on phones, 3 on tablets and 4 on large screens. With a mouse, a good card gets a deeper shadow on hover. The request bar's button stops spanning the page from tablet size up.
  - Bottom sheets stay bottom sheets on phones. From tablet size up every sheet becomes a centered dialog at most 36rem wide, sized to its content (theme default, so every sheet gets it). Dialogs keep Mantine's sizes. The inspiration photo viewer is full screen on phones and a large dialog on wider screens.
  - Admin forms stop at 44rem wide (replaced by D-094: Save pages now use the full width); the goods list shows 3 across on large screens.
  - The request form and the customer's order page stay a narrow reading column: one task at a time reads best there.
- **Assumptions (owner was away):** the widths above, centered dialogs for sheets, and narrow request and order pages. All are one-line CSS changes if the owner prefers otherwise.
- **Date:** 2026-12-02

## D-077 Banner show-from and show-until dates (BK-04)
- **Context:** The baker had to remember to turn the News banner off by hand.
- **Decision:** Two optional Settings, `announcement_from` and `announcement_until` (YYYY-MM-DD, public), edited under the banner switch on Storefront content. `storefront.get` shows the banner only when it's on and today (shop time zone) is between the two dates, both days included (`bannerShowing` in `src/logic/banner.ts`). Blank means no limit. The script refuses a non-date or a last day before the first day. The switch stays, so the banner can still be turned off at once. One banner only.
- **Consequences:** Script 0.30.0: paste and deploy. New keys are added on first save, so `setup` isn't needed. The storefront's 1-minute cache means the banner can show for up to a minute past midnight on its last day.
- **Date:** 2026-12-01

## D-078 Clearer "when it's available" for goods (BK-05)
- **Context:** The baker couldn't say a good is "always available" and had to add dates one at a time.
- **Decision:**
  - The good editor's "When it's available" section asks **Offer it on**: Every open day, Certain days of the week, or Certain dates (stacked radios; three segments don't fit a phone). Saving sends only the list the choice uses, so Every open day saves both lists empty. No Sheet or script change.
  - Certain dates shows a calendar: tap the first day, then the last, and every day between is added. Tapping one day twice adds just that day. Each date can still be removed. The 60-date limit stays; a range that would pass it changes nothing and says so.
  - The calendar (`DateRangePicker` in `src/components/dates/`) loads only when Certain dates is open.
  - A good saved with both lists (they're combined, so it sells only on dates that fall on those weekdays) opens as Certain dates with just those dates, so it's exactly as available as before.
  - Picking Days of the week or Certain dates with nothing chosen can't be saved.
- **Assumptions (owner was away):** radios over a segmented control, and keeping the 60-date limit.
- **Date:** 2026-12-02

## D-079 Sold-out alerts to the baker (BK-06)
- **Context:** In Bakesy the baker liked being told when something sold out.
- **Decision:**
  - When a storefront request takes the last of a good's stock, the baker gets one alert, by email and Telegram like other alerts: "Sold out: Fudge", or "Sold out: Bread for Saturday, December 5" for a number per day. It links to Goods. No customer names.
  - It's found by comparing what was left before the request with what the request took (`newlySoldOut` in `src/logic/soldOut.ts`), so each sell-out alerts once. A sold-out good can't be ordered, so there's nothing to repeat until the baker restocks; selling out again alerts again.
  - A **Sold-out alerts** switch on More > Alerts (Setting `notify_sold_out_on`, on by default) turns it off.
- **Assumptions (owner was away):** only customer requests send it, not the baker's own edits to an order (she already knows); on by default because she asked for it.
- **Consequences:** Script 0.31.0: paste and deploy. Drops (BK-02) will reuse the same check.
- **Date:** 2026-12-02

## D-080 One Save button pattern for admin edit pages (UI-L09)
- **Context:** Every admin page that edits saved settings put its Save button at the bottom of a long form, so on a phone the baker had to scroll to the end to save, and each screen placed it a little differently.
- **Decision:**
  - Every admin page with a Save button is built from `EditPage` (`src/components/EditPage.tsx`). It has one Save button with a specific label ("Save order", "Save good").
  - On tablets and computers, the page title, back control and Save sit in a header row that sticks to the top while the page scrolls, with Save at the top right.
  - On phones, Save floats just above the tab pill (CSS `position: sticky`, not fixed) and settles into its own place at the end of the form when that place scrolls into view, so it never covers the last field.
  - Save stays greyed out until something changes. There is no separate "Unsaved changes" label.
  - Leaving the page with unsaved changes asks **Leave without saving?** (Leave / Keep editing). Switching tabs within the same page doesn't ask. Closing or reloading the browser tab shows the browser's own warning.
  - Forms inside sheets use `SheetSave`, a full-width Save pinned to the sheet's bottom edge.
  - A second, smaller save on the same page (the recipe's Save ingredients) stays next to its own fields. On the good's Recipe tab the good's Save is hidden, because that tab saves on its own.
  - Lint blocks `<Button type="submit">` in `src/admin/`; the two exceptions (the sign-in code step and Save ingredients) are marked in the code with the reason.
- **Assumptions:** a Sheet category that no longer exists is cleared on open and counts as a change, so the good can be saved straight away.
- **Date:** 2026-12-03

## D-081 Pure neutral grays, and More becomes a Settings grid (UI-L10)
- **Context:** The owner found the warm tint in the gray app chrome (D-071) a bit garish and asked for fully neutral grays. The More screen was a column of full-width buttons, which looked fine on a phone but poor on a computer, and the owner asked to call the section Settings.
- **Decision:**
  - The neutral keys in `src/logic/theme.ts` have zero chroma, so every background, surface and text gray is a pure gray. The accent is unchanged. `THEME_GENERATOR_VERSION` goes to 4 so cached shop themes rebuild, and the shop script goes to 0.32.1 because it bundles the theme code.
  - The More tab is now **Settings** (gear icon). Its screen is a grid of link cards, each with an icon, a title and one line saying what's inside: one column on phones, two on tablets, three on wide screens. Cards have no outline and lift with a soft shadow on hover.
  - Devices sits in its own card below the grid, with its buttons side by side at their natural width.
  - The back control on settings screens reads **Back to Settings**. The address stays `#/admin/more` so saved links and the Home Screen app keep working.
- **Date:** 2026-12-03

## D-082 Drops: pre-orders paid straight away (BK-02)
- **Superseded in part by D-175 (owner-approved):** new drops now require manual review before invoicing or payment. The original decision below is historical; pickup, pricing, stock and cancellation rules otherwise remain.
- **Context:** The baker wants pre-orders paid when they're placed, with no review, while every other order stays a Request she approves (K1, K2). Bakesy's drop workflow was confusing.
- **Decision:**
  - A **Drop** is a row on a new **Drops** tab: name, message to customers, `opens_on`, `closes_on`, one `pickup_date`, goods with optional least, most and "in all" (`goods_json`), and `ended`. Its state (Upcoming, Open, Closed) comes from those dates and `ended` (`src/logic/drops.ts`); nothing has to be closed by hand.
  - Admin: Settings > **Drops** lists drops with their state; the editor sets the name, message, the three dates and the goods, and **End drop now** closes it early.
  - Storefront: each open or upcoming drop gets its own section, built only from that drop's dates ("Order by … · Pickup …", K10). Upcoming goods can be looked at but not ordered. Drop items go in a separate drop cart; one order covers one drop.
  - A drop order skips the date and pickup steps and is saved as **Pending Deposit** with the full amount due and the invoice already sent; the customer goes straight to their order page with the Pay buttons (K3). The script checks the drop is open, the good is in it and the drop's limits; drop goods can't be ordered as normal requests while the drop is open.
  - Per-drop least and most win over the good's; with none set, the good's apply (K8). "In all" is a stock cap for the drop and sends the sold-out alert (K13).
  - The unused **Send the invoice right away** switch is removed from the good editor; its `instant_invoice` column stays and keeps its values.
  - New `drop_id` column on Orders. `SCHEMA_VERSION` 3.
- **Assumptions (owner was away):** drop orders owe the full amount (no deposit); customers can't cancel a drop order themselves; unpaid drop orders don't expire on their own (the baker cancels them); one pickup day per drop, pickup only; a good can be in only one drop that isn't closed; drop goods need a fixed price.
- **Consequences:** Script 0.32.0: paste, deploy and run `setup()` once to add the Drops tab and the `drop_id` column (the script refuses to run without them).
- **Date:** 2026-12-02

## D-083 Gallery storefront and Message to order (BK-03)
- **Context:** On Bakesy, nothing showed when no pre-order was open. The baker wants every good visible, Featured goods not tied to dates, and a way for customers to ask about a good.
- **Decision:**
  - Every good on the storefront gets one of three states (`src/storefront/goodAction.ts`): **Order** if some open day in the booking window takes it, **Sold out** if it's offered but full on every such day, and **Message for availability** otherwise (off its dates, the shop paused, or no open day). The storefront only shows this; the shop script still checks every request.
  - Goods without Order show a badge and a **Message for availability** button that opens a short form: name, email or phone, message. It has the same honeypot and time check as requests.
  - New public action `message.send` (script 0.33.0). It keeps one message a minute per email and per phone, and at most 30 messages a day per shop. Spam is dropped quietly. It saves to a new **Messages** tab (`SCHEMA_VERSION` 4) and sends the owner alert ("New message about …"). Phone alerts leave out the customer's name.
  - Messages have **their own list** on Settings > **Messages**, not in Requests (answering the card's open question). They're newest first, with mailto and tel links and a **Mark answered** button. Replies happen by email or text; there's no chat.
  - To fit the admin budget, the new-drop and drop routes share one route (`more/drops/:dropId`, where `new` means a new drop).
- **Assumptions (owner was away):** own list instead of Requests; daily cap of 30; messages aren't deleted from BakeDesk (the baker can delete rows in the Sheet).
- **Consequences:** Script 0.33.0: paste, deploy and run `setup()` once to add the Messages tab.
- **Date:** 2026-12-02

## D-084 Shop logo, sticky storefront header and Featured items (SF-01)
- **Context:** The owner asked for a logo the baker uploads, a sticky storefront header with the links beside the shop name (looking like navigation, not buttons), a "Featured items" section before the Menu, more room between sections on desktop, and the logo as the site icon where possible.
- **Decision:**
  - New admin actions `settings.uploadLogo` and `settings.removeLogo` (script 0.34.0). The logo is resized in the browser to at most 512 px: JPEG stays JPEG, PNG and SVG become PNG (keeping see-through backgrounds), at most 1 MB. The script saves it as `logo.png` or `logo.jpg` in the shop's Drive folder, stores its ID in the existing `logo_file_id` setting and moves the old logo to the Drive trash. The picker is on **Settings > Storefront content**.
  - The storefront header is a sticky bar: logo, shop name (one line, cut short if very long) and tab-style links that underline the section in view (Mantine `useScrollSpy`). Phones get a menu button (Mantine `Burger`) that opens the links in a side `Drawer`, loaded only when tapped so the page stays small. The tagline moves just under the bar.
  - "Featured" is renamed **Featured items**, gets its own link, and its goods still show in the Menu (K7 unchanged).
  - From desktop width up, bands and sections get more space between them.
  - `useShopIcon` (`src/components/`) points the page's icon links at the logo on the storefront and the admin. Android and desktop installed-app icons come from the build-time manifest, so they stay the BakeDesk icon for now (owner: "If not possible, I'll fix that later").
- **Consequences:** Script 0.34.0: paste and deploy to use logo upload (no `setup` needed). The cover photo still sits above the header bar, so the bar sticks once the cover scrolls away.
- **Date:** 2026-12-03

## D-085 Order detail: clear status colors, one action row, grouping by space (UI-L11)
- **Context:** The owner found the Pending Deposit tag nearly invisible and the order page cluttered. Each status already had a color, but the faint "light" badge style washed out (worst in dark mode), the warning orange is shifted toward the shop accent so with a gold accent Pending Deposit and Confirmed looked the same, and Complete asked for a color that does not exist.
- **Decision:** Status badges are filled for open stages and outlined for finished ones: Request blue (info), Pending Deposit orange (warning), Confirmed gray (Mantine's `default` look: raised surface, body text, border; a filled gray has no matching text color and was unreadable in dark mode), Paid green (success), Complete gray outline, Canceled red outline. No status uses the accent, which stays for buttons. The order page leads with the customer name as the page title and one plain sentence (order number, due date, pickup or delivery) with the status beside it. Actions are one row: the next step as the main button, Edit order, and ⋯ for the rest; "Mark as paid" before the deposit moves under ⋯. Copy customer link and Text the link move into the Contact group with Call, Text and Email. Sections are headed groups set apart by space, not boxes; only Totals keeps a soft card. On wide screens Contact, Due and Notes sit in a right column beside Items, Totals and Payments. The theme's color roles are unchanged; `neutral` is now registered as another name for the gray palette, which also fixes the gray badges on Drops, Goods and Messages that already asked for it.
- **Consequences:** The Orders list uses the same badges. The UX skills (`ui-ux-pro-max`, `impeccable`, `frontend-design`) were already installed; nothing new was added.
- **Date:** 2026-12-03

## D-086 Admin first-load budget raised to 220 KB
- **Context:** After the restyle, Drops, Messages and the storefront header work, admin first load reached about 212 KB, over the 210 KB limit (D-047).
- **Decision:** The owner raised the admin first-load limit to 220 KB (`tools/check-budget.ts`). New admin screens still load lazily.
- **Date:** 2026-12-02

## D-087 Categories and tags are managed in the app
- **Context:** Categories could only be added by typing in the Sheet. The baker wants to add one while editing a good, and customers want to filter the menu by things like "Gluten free" (BK-07).
- **Decision:** Settings > **Categories and tags** lists both, with add, edit, hide (never delete) and up/down order. The good editor's Category list ends with **Add new category…**, and its Tags chips with **Add new tag…**. A new **Tags** tab holds the baker's tags; each good keeps its tag IDs in `tag_ids` (separated by `|`). They are called tags, not labels, because "labels" already means the status badges on goods. Unlike categories (D-058), the script quietly drops tag IDs it doesn't know instead of refusing the save. A **Show ingredients on the storefront** switch per good (`show_ingredients`, off by default) prepares BK-08. Script 0.35.0, schema version 5; the owner runs `setup` once.
- **Date:** 2026-12-03

## D-088 A drop takes over the storefront; outside drops, customers message to order (DR-01)
- **Context:** The owner couldn't tell what a drop did on the storefront: it was a plain section above Featured, the regular menu stayed, and several drops could overlap. She wants each drop to bring its own banner or photo, the menu limited to the drop, and no storefront Requests at all.
- **Decision:**
  - **One drop at a time.** `drops.save` refuses (CONFLICT) a drop whose dates, from its open day to its pickup day, overlap another drop that isn't ended. The storefront shows one drop: the open one, else the next one to open (`showingDrop` in `src/logic/drops.ts`). `storefront.get` still sends `drops` as a list, now of at most one, so older pages keep working.
  - **Drop hero.** The drop replaces the cover at the top of the page (`src/storefront/DropHero.tsx`): its name, a dates line built from the drop (K10), its message and a **Shop the drop** button. An optional **drop photo** (Drive folder Photos/Drops, `photo_file_id` on the Drops tab, actions `drops.uploadPhoto` and `drops.removePhoto`) shows behind the words under an accent wash, so the text keeps the accent's contrast on any photo. With no photo the hero is a plain accent panel.
  - **While a drop is open** the page shows the hero, the News banner, the drop's own **Featured items** (a **Feature it** switch per good in the drop editor) and the drop's goods as the Menu. The regular Featured items and Menu are hidden.
  - **Upcoming drop:** a teaser hero (**Coming soon**, **See what's coming**) above the normal page, with the drop's goods to look at but not order.
  - **No drop:** the cover and the full menu, and every good offers only **Message to order**. A new Settings key `storefront_requests` (default FALSE, no screen yet) turns the old storefront Request path off: `order.submit` refuses non-drop orders and `ordering.requestsOn` tells the page. The Request code stays, tested with the key on, so the baker can bring it back without a rebuild.
- **Consequences:** Script 0.37.0, schema version 6: the owner pastes the script, deploys and runs `setup` once (it adds the Drops column and the new setting; the Photos/Drops folder is made with the first drop photo). K1, K2, K5, K6, K7, K14 and K15 in `docs/BAKER_MUST_KEEP.md` are updated with the owner's approval.
- **Date:** 2026-12-04

## D-089 Each good has its own page, and the menu has filters (BK-08)
- **Context:** The owner wants tapping a good to show more than a sheet can hold (ingredients, allergens, dates and how many are left), and customers to narrow the menu by category or by features such as Gluten free.
- **Decision:** A good opens at `#/good/GOOD_ID` (`?drop=DROP_ID` for a drop's good), a separate lazy route, so the storefront's first load stays small. Adding goes back to the menu, which remembers its scroll spot; filters live in the page address (`?category=…&tag=…`) so they survive the visit. Filters: one category or All, plus any number of tags that must all match. Featured items ignore filters (K7). `storefront.get` sends each good's turned-on `tagIds`, `ingredients` (names only, in recipe order, no amounts, and only when **Show ingredients** is on) and the shop's `tags` that at least one menu good uses. Both default to empty, so older scripts still work.
- **Consequences:** Script 0.36.0 (paste and deploy; no `setup`). The good sheet is gone; K5, K8 and K15 now live on the good page.
- **Date:** 2026-12-04

## D-090 The request bar (BK-09)
- **Context:** The owner wants the floating request button replaced by a full-width Mantine Action Bar with large buttons that shows the item count and total, with **View request**, **Submit request** and **Cancel**.
- **Decision:** `RequestBar.tsx` uses Mantine's `Affix` with a `Transition` (`slide-up`, as in Mantine's Affix demo; it used `ActionBar` until 2026-12-02), stretched across the bottom of the screen (safe area included) and kept below dialogs (`app` z-index). Each cart has a row: the drop order's (**View order**, **Place order**) above the request's (**View request**, **Submit request**). **Cancel** asks first in a dialog, then empties only that cart. While the shop is paused there is no Submit or Place order (K1, K6). The bar shows on the menu and on good pages, and a spacer its height keeps it from covering the end of the page. The Cancel dialog is a plain `Modal` in the lazy `RequestSheets.tsx`, not `@mantine/modals`, so customer pages don't download it until it's needed (D-027). No script change.
- **Consequences:** The storefront's first load grows about 2 KB (211.7 of 225 KB).
- **Date:** 2026-12-04

## D-091 The baker sets the storefront hero image (SF-02)
- **Context:** The owner wants a hero image on the storefront, set on Storefront content, that shows by default and gives way to an open drop's own hero. The storefront already showed a cover photo from `cover_file_id` and hid it while a drop is open (D-076, D-088), but the admin had no way to add one.
- **Decision:** The hero image is the existing public `cover_file_id` setting, so the Sheet layout doesn't change. Settings > Storefront content gets a **Hero image** section (add, replace, remove) below the logo. New admin actions `settings.uploadHero` and `settings.removeHero` work like the logo's (SF-01): the app shrinks the photo to a 1,600 px JPEG, the script saves it as `hero.jpg` in the shop's Drive folder (link-view), trashes the one it replaces and clears the storefront cache. The storefront keeps its place for it (edge to edge above the header bar); an upcoming drop's teaser still shows below it. Script 0.38.0.
- **Consequences:** The owner pastes and deploys script 0.38.0; no `setup` run is needed.
- **Date:** 2026-12-04

## D-092 Customers see "cart" and "order", not "request" (SF-03)
- **Context:** The owner wants the storefront to read like a normal shopping app. Customers saw "Add to request", "View request" and "Send request".
- **Decision:** Customer-facing text on the storefront, good page, checkout page, invoice page and the script's customer error messages now says **Add to order**, **Your cart**, **View cart**, **Submit order**, "Order sent", "Order received" and "Your cart is empty". The cart sheet has a heading-size title, roomier padding and a **Cancel order** button under **Submit order**; Cancel (in the sheet or on the bar) asks "Cancel your order?" first. The checkout note still says the baker reviews the order and sends an invoice with the final price, so nothing reads as confirmed early (K1). "Request" stays the baker's word: the admin status, code names, the `#/request` link and the Sheet are unchanged.
- **Consequences:** Wording only; behavior is the same. The script's customer messages ship in script 0.38.0. A storefront test checks the cart shows no "request" wording.
- **Date:** 2026-12-04

## D-093 Goods have no options; a variant is its own good (GD-01)
- **Context:** Goods had options (such as Size or Flavor) whose choices could change the price. The owner: an option would give a different ingredient list, which contradicts how a good is classified. A variant would have its own ingredients, recipe, photos and price, so the baker makes it a new good instead.
- **Decision:** Options are removed everywhere: the good editor, the storefront good page and cart, the admin order editor, the shared logic (`Good.options`, `unitPrice` choices, the option availability problems, `variantText`) and the shop script (goods, storefront, order submit and order save). A good's price is just its price.
- **Consequences:** No data is deleted. The `options_json` column stays in the Goods tab but is no longer read or written; saving a good leaves that cell as it was. Old order lines keep their saved choice text in `variant`, so prints, the Bake List, reports and invoices still show it; when the baker re-saves an order, a line that still has its saved choice keeps that text and its saved price. New lines always have an empty `variant`. Older storefront pages that still send `choices` are accepted and the choices are ignored; a cart saved in the browser with choices loads without them. Ships in script 0.39.0 (paste and deploy, no setup).
- **Date:** 2026-12-05

## D-094 Good editor layout, small helper buttons and an outlined switch
- **Context:** The owner found the good editor hard to read: tabs sat above the name, the Save button seemed to float outside a narrow 44rem column, helper buttons (Replace photo, Add new tag) were as big as Save, cards were cramped, and the switch had no outline when off, so it looked like a radio.
- **Decision:**
  - Photo, Name, Description and Category sit above the tabs, beside the photo from tablet size up and below it on phones. Tabs hug their labels.
  - Every admin Save page (`EditPage`) uses the full content width.
  - Sale settings cards are spaced up to 40px apart and have larger, full-contrast headings. Paired fields (Sold by / Pieces in each) sit side by side and the three quantity fields three in a row on wider screens.
  - "When it's available" is a segmented control on wider screens and a picker on phones. Chosen dates no longer show as a list: tap a chosen day to take it off, or use **Clear all dates**.
  - The Recipe tab keeps **Save good**; it's disabled while ingredients are being edited, with a line saying why. Open in Google Docs is no longer the filled style.
  - Size follows importance (AGENTS.md, `mantine-ui` skill): helper buttons use `compact-sm`/`xs`. They draw small but keep a 44px tap area through an invisible hit area.
  - App-wide switches are the `sm` size with no thumb dot, and the track has an outline when off.
- **Consequences:** Theme change applies to every switch and small button. Tests cover the button heights, switch defaults, Clear all dates, tapping a day off and Save good being disabled while editing ingredients.
- **Date:** 2026-12-05

## D-095 Help text sits under fields; the good editor has no Overview tab
- **Context:** On Sale settings, fields with help text (Pieces in each, Order in steps of) were pushed down below their neighbours, because Mantine puts help text between the label and the field. The Overview tab also held only a few fields that belong elsewhere.
- **Decision:**
  - App-wide, help text (`description`) shows under the field, above any error (theme default on `InputWrapper`). Fields in a row line up whether or not they have help.
  - Good editor: Tags sit under Category, above the tabs. Allergens and Show ingredients on the storefront move to the top of the Recipe tab (still saved by **Save good**). The Overview tab is gone; Sale settings opens first, and old `?tab=overview` links open it.
  - "Your notes" is no longer on screen. A good's existing notes stay in the Sheet and are kept when the good is saved.
- **Consequences:** Every text input, select and number field changes look slightly. A theme test checks help text follows the field.
- **Date:** 2026-12-02

## D-096 One H1 per admin page; headings grow with the screen
- **Context:** Admin page titles were H2 and section titles H3, so no admin page had an H1 (the shop name in the top bar was the H1 on every page). Headings were also the same size on a phone and a desktop.
- **Decision:**
  - Every admin page title is its one H1, shown at H1 size. Section and card titles are H2 but keep their earlier, smaller look (mostly H4 size) so cards don't get oversized headings.
  - The shop name in the top bar is plain bold text, not a heading.
  - Heading sizes (H1 to H5, in rem) step up with the screen, set in `src/theme/design.css`:
    - Phones under 420 px wide: 2 / 1.75 / 1.25 / 1.0625 / 1 (the theme's own sizes).
    - Larger phones (420 px, like iPhone Pro Max) and tablets: 2.44 / 1.95 / 1.5625 / 1.2 / 1.
    - 1200 px wide and up: 3 / 2.26 / 1.723 / 1.3125 / 1.
- **Consequences:** Page titles are bigger on every admin page. Because section titles use H4 size, they grow a little on larger screens too. Prints and the storefront keep their heading levels. Tests check the Orders page has exactly one H1 and that Save pages use an H1 title.
- **Date:** 2026-12-02

## D-097 A barely visible background tint, picked apart from the accent (UI-T01)
- **Context:** Fully neutral grays (D-081) felt flat. The owner wanted the barely visible tint back, with guardrails so it never looks bad, and chosen separately from the accent so the baker has more control.
- **Decision:**
  - New public Settings key `tint_color`: `#RRGGBB` or `none`. Blank means the default **Warm** tint `#A37640` (the old earthy look). Appearance gets a **Background tint** section with ready-made tints (None, Warm, Sand, Sage, Rose, Slate, Lavender) and a color input for any other color. One fixed strength; no slider.
  - Guardrails in `src/logic/theme.ts`: only the tint's hue is used; chroma is capped at 0.012 / 0.02 / 0.012 for the light, middle and dark neutral keys; `none` or a grayish tint gives pure gray; the accent button colors (and text on them) always come from a second, pure-gray engine pass, so a tint never changes the buttons. Tests check contrast for every ready-made tint and for loud colors like magenta and green.
  - `THEME_GENERATOR_VERSION` goes to 5; the cache key includes the tint. Script 0.40.0 (paste and deploy, no setup: saving adds the row). The `ShopTheme` contract is unchanged, so older cached themes still load.
- **Consequences:** Existing shops turn warm-tinted after updating the script, until the baker picks None or another tint. Revises D-081.
- **Date:** 2026-12-04

## D-098 Storefront revamp: split hero, News strip, display headings and menu search (SF-R01)
- **Context:** The owner compared the storefront with two other bakery sites and wanted a calmer, more inviting page: a clear hero, bigger section headings with more space, richer good cards, and a way to search the menu. The aim was to borrow what works, not copy.
- **Decision:**
  - **News banner (K4)** moves to a thin accent strip across the very top of the page, above the sticky header. It scrolls away with the page. What it says and when it shows are unchanged.
  - **Split hero:** words on the left and the cover photo (4:5) on the right; on phones the photo sits on top. The baker's **tagline is the H1**, with the shop name as a small accent label above it; with no tagline, the shop name is the H1. Under it: "See the menu" and "Our story" buttons (each only when that section exists) and quick facts (how many days ahead to order, Pickup only or Pickup or delivery). The pickup address is not shown here. An open drop's hero still replaces it, and the drop name becomes the H1.
  - The sticky header shows the shop name as plain text (not a heading), a step smaller.
  - **Display headings:** the storefront hero and section headings use the regular Caladea weight with a small spaced-out capital label ("Baker’s picks", "Our story", "Good to know", ...) above each. This revises D-071 for the storefront only; the admin keeps bold headings. The Caladea 400 font file is added from the existing `@fontsource/caladea` package; it downloads only on pages that use it.
  - More space between sections (`clamp(3.5rem, 8vw, 7rem)`), good cards with a square photo, the stock note on the photo, a two-line description and the price on a divider line. The grid is 2 across on phones and **3 on tablets and up** (revises D-076's 4 across on large screens).
  - **Menu search:** a search box matches every word against the name, description and ingredients (ignoring case and accents). It is kept in the link (`?q=`) like the filters, so it survives opening a good. Category chips show how many goods match; chips scroll sideways on phones. A live count says how many goods show; Clear filters also clears the search.
  - Policies and FAQ each get their own full-width band; the FAQ is a plain list with questions in the heading font. Policies hides when its field is blank (the admin field says so); no separate switch.
  - Contact moves into the footer, above the shop name and Baker sign-in. An accent panel "Have something special in mind?" just before the footer jumps to it (both only when the shop has contact details).
- **Consequences:** No new packages, no Sheet or script changes. Storefront JS stays under budget (D-027). Subscribing for drop emails is a separate card (SF-R02).
- **Date:** 2026-12-05

## D-099 The baker edits everything the new storefront shows (SF-R06)
- **Context:** After SF-R01 the hero headline, quick facts, notice period, special request panel and Our story photo could only be changed in the Sheet, or not at all.
- **Decision:**
  - **Settings > Storefront content** gets a **Top of your storefront** section: **Headline** (`tagline`, 140 characters; blank uses the shop name), **Description** (new `hero_text`, 400 characters, shown under the headline) and two switches for the quick facts (new `hero_show_lead_time`, `hero_show_handoff`, default on). The switch labels show the exact words customers see, and follow the days and delivery choices on the same page.
  - **Ordering** gets **Days ahead to order** (`lead_time_days`, 0 to 365). It was only editable in the Sheet before. Saving refreshes the Schedule screen.
  - A **Special request panel** section: a switch (new `cta_on`, default on) and optional heading, text and button words (new `cta_title` 80, `cta_text` 280, `cta_button` 30). Blank fields keep the default wording, shown as greyed hints. The panel still needs contact details to show.
  - **Our story photo:** new `settings.uploadAboutPhoto` and `settings.removeAboutPhoto`, the same rules as the hero image (JPEG, shrunk by the app, link-shared, old file trashed), saved as `about_image_file_id`. The admin photo pickers share one component.
  - New keys are public. Missing rows count as on (or blank), so shops work before setup runs; saving adds the row. The storefront contract gives each new field a default, so cached pages and older scripts still load. Script 0.41.0.
  - The small section labels ("Baker’s picks", "Our story", ...) and the hero button words stay fixed for now.
- **Consequences:** Paste and deploy the new script; no setup needed. No new packages; storefront JS stays under budget.
- **Date:** 2026-12-05

## D-100 The baker names the shop; the spreadsheet's file name is only a fallback (SF-R07)
- **Context:** The admin header and printouts showed the Google Sheet's file name (from `ping`), and no screen could change `business_name`, so a test file name like "BakeDesk test inventory" appeared everywhere.
- **Decision:**
  - **Settings > Storefront content** gets a required **Shop name** field (`business_name`, 80 characters) at the top of **Top of your storefront**.
  - One script helper, `shopDisplayName`, gives `business_name`, or the file name only when it is blank. `ping`, `storefront.get`, the invoice page and emails all use it. Before setup, `ping` still uses the file name, because there is no Settings tab yet.
  - Saving refreshes the admin's `ping` data, so the header changes straight away. The Drive folder keeps its original name. Script 0.42.0.
- **Consequences:** Paste and deploy the new script; no setup needed.
- **Date:** 2026-12-02
- **Superseded in part by D-111:** the file name is no longer a fallback anywhere.

## D-103 Softer surfaces and stronger headings (owner test values)
- **Context:** The owner found the steps between the page, cards (raised) and dialogs (floating) too strong in light and dark mode, and wanted headings to stand out more than body text.
- **Decision:** `src/logic/theme.ts` sets Chromagentic `surfaces`: raised 1.05:1 against the page and floating 1.05:1 against raised (Chromagentic's defaults were 1.1 and 1.15). A new `text-heading` role at 12:1 against the page colors every `Title` through `--bd-color-text-heading` (body text stays about 8:1). The role is optional in the contract, so themes saved by older scripts fall back to body text.
- **Consequences:** Chromagentic makes a surface lighter when there's room to reach its contrast that way. In light mode, floating at 1.05 from raised goes lighter and matches the page background (1.00:1), so dialogs rely on their shadow. Values are for the owner to try; change `SURFACES` and `HEADING_CONTRAST`, then run `npm run theme:default`. Script 0.43.0.
- **Date:** 2026-12-02

## D-104 Dark mode and High contrast switches on the storefront (SF-04)
- The storefront header has two on/off buttons: **Dark mode** and **High contrast**. Each choice is saved on the device only (the dark mode choice is the same one Settings > Appearance sets).
- The high-contrast colors are Chromagentic's own `light-high-contrast` and `dark-high-contrast` schemes, built by the shop script with the rest of the theme and stored as an optional `highContrast` part of the shop theme. Older scripts' themes lack it, so the switch always shows and, until script 0.44.0, keeps the shop's own colors with the default theme's high-contrast text and borders (near-black or near-white, readable on any shop background).
- Multiplier 3, Chromagentic's maximum. It started at 2.3 because the default 2.5 failed the color-blind check, but at 2.3 the change from regular was too small. The owner asked for twice as much increase (3.6), which the engine doesn't accept. At 3, the color-blind check passes for every test accent.
- It is switched by `<html data-contrast="more">`, Chromagentic's own attribute (`src/theme/contrast.ts`). With no saved choice it follows the device's Increase Contrast setting (`prefers-contrast: more`), which also applies in the admin.
- Only the role colors (`--bd-color-*` and Mantine's color variables) change; Mantine's ten-shade palettes stay the regular ones.
- The theme generator version went to 6, so the script's cached themes are rebuilt.

## D-105 A clearer segmented control
- Mantine's selected segment was nearly invisible in light mode: its "white" is our raised card color, barely different from the gray track.
- Now the track is the raised surface with a `border` outline; the selected segment is the floating surface outlined in `border-strong`, with bold full-strength text; unselected labels use subtle text (`src/theme/components.module.css`, `mantineTheme.ts`).
- `theme.test.ts` checks, for every test accent, regular and high contrast: outline at least 3:1 on the track and on the selected fill, unselected text at least 4.5:1 on the track.

## Packages

| Package | Why |
| --- | --- |
| `react`, `react-dom` | UI runtime (D-002) |
| `react-router` | Routing with clean addresses on GitHub Pages (D-136) |
| `@tanstack/react-query` | Data fetching and caching |
| `@tanstack/react-query-persist-client` | Keeps the admin's last data so it can be read offline (P1-T09, D-024) |
| `@tabler/icons-react` | Tab bar icons; free, MIT, the icon set Mantine's docs use (P1-T10, D-025) |
| `@mantine/core`, `@mantine/hooks`, `@mantine/form`, `@mantine/dates`, `@mantine/notifications`, `@mantine/modals`, `@mantine/store` | UI layer (D-003) |
| `dayjs` | Required by `@mantine/dates`; used only in `src/components/dates/` |
| `zod` | Request and response validation, shared with Apps Script |
| `dompurify` | Cleans the recipe Doc HTML before `RecipePreview` shows it, and a post's writing in the blog build and the blog admin's post preview; loaded only when a preview opens (P3-T01 part 3, D-044, D-260) |
| `@fontsource/caladea` | Self-hosted Caladea heading font, OFL-1.1, bold Latin file only (UI-L01, D-071) |
| `@fontsource-variable/source-sans-3` | Self-hosted Source Sans 3 body font, OFL-1.1, Latin variable file only (UI-L01, D-071) |
| `@fontsource-variable/fraunces` | Self-hosted Fraunces storefront display font, OFL-1.1, soft Latin variable file only (SF-C2-01, D-150) |
| `colorjs.io` | Runtime dependency of Chromagentic (D-013) |
| `vite`, `@vitejs/plugin-react` | Dev server and production build |
| `vite-plugin-pwa` | Service worker and web app manifest |
| `postcss`, `postcss-preset-mantine`, `postcss-simple-vars` | Mantine's CSS setup |
| `typescript`, `@types/node`, `@types/react`, `@types/react-dom` | Type checking |
| `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event` | Tests |
| `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `globals` | Linting and the architecture rules |
| `esbuild` | Bundles `src/logic` and the shop script into one Apps Script file |
| `tsx` | Runs the TypeScript tools in `tools/` |

## D-106 A drop ended early reopens when its dates change (BUG-D01)
- **Context:** After **End drop now**, moving the close day later did nothing: the drop stayed closed because saving kept its "ended" mark. The baker expects a new close day to open it again.
- **Decision:** In the drop editor, saving with a different open or close day clears the mark, so the dates decide again (`staysEnded` in `src/admin/drops/dropForm.ts`). An ended drop also shows "You ended this drop early" with a **Reopen drop** button. A drop closed only because its close day passed already reopens when the day moves (`dropState`). A separate Draft or manual Open/Closed status was not added.
- **Consequences:** No Sheet or script change; the script already checks overlaps when a drop is saved as not ended.
- **Date:** 2026-12-02

## D-101 Drops fit the new storefront design (SF-R08)
- **Context:** After the storefront revamp (SF-R01), the old full-width colored drop hero clashed with the new split hero. An upcoming drop added a second heavy hero, and a drop's menu had no search or filters.
- **Decision:** An open drop takes over the normal split hero. It shows a "Now taking orders" label, the drop name as the page title, its message, and "Shop the drop" and "Our story" buttons. The order-by and pickup dates appear as quick facts. The drop photo shows, or the shop's cover photo when the drop has none. An upcoming drop gets a slim "Coming soon" section under the usual hero; its goods are shown but can't be ordered. The News strip shows an automatic drop line ("Holiday pies is open · Order by …") unless the baker has written her own News. A drop's menu uses the same search and filters as the usual menu. `DropHero.module.css` is removed.
- **Why:** This keeps K14 (the drop leads the storefront with its own hero) while matching the new look. It also adds no new setting for the baker to manage. The owner was away, so this option was chosen in autopilot and can be revisited.
- **Consequences:** No Sheet or script change. Storefront first load stays at 218.7 KB of 225 KB.
- **Date:** 2026-12-02

## D-102 Goods and the cart open in a side panel (SF-R09)
- **Context:** Tapping a good opened a full page, which lost the customer's place on the storefront. The cart already opened in a bottom sheet.
- **Decision:** A shared `SidePanel` (`src/components/`) is a Mantine Drawer from the right, 16 px from the screen edges, with a 4 px blurred backdrop. Its middle scrolls (`ScrollArea`) while the title and the footer buttons stay put. The good panel and the cart both use it. The open good is kept in the address (`#/?good=ID`, plus `&drop=ID` for a drop's good), so a shared link opens the panel, the phone's back gesture closes it, and the menu's search and filters stay as they were. Old `#/good/ID` links redirect to the new address. The panel closes after Add to order and a short "Added …" note appears. The Message for availability form stays in the scrolling part, with its own Send button. The panel opens one frame after it appears, so it always slides in, even though the good panel and the cart are added to the page already open. The panel is Mantine's large size (620 px wide; full width on phones). Its inside padding is doubled from tablet size up; phones keep the normal padding so text has room (owner request; the phone part is our assumption).
- **Why:** The customer never leaves the menu, and one panel style serves both goods and the cart.
- **Consequences:** The theme's rounded "sheet" look for drawers now applies only to drawers that come up from the bottom. The admin's right-side menu drawer (NavDrawer) now stays a side panel on tablets instead of turning into a centered box. No Sheet or script change.
- **Date:** 2026-12-02

## D-105 Settings links grouped into sections (UI-S01)
- **Context:** The Settings page was one long grid of links, which got harder to scan as areas were added.
- **Decision:** Group the links under H2 headings: **Selling** (Drops, Categories and tags), **Messaging** (Messages, Alerts), **Storefront** (Storefront content, Appearance, Payment methods) and **Admin** (Backups, Devices, app version and updates). Backups sits under Admin, not Storefront, because it copies the Sheet and customers never see it. The Devices heading becomes an H3 inside Admin.
- **Consequence:** New settings areas must be added to one of these groups in `src/admin/settings/MoreScreen.tsx`. Drops later moved to Schedule (D-107), so Selling held only Categories and tags. On 2026-12-02 the owner moved Categories and tags under Storefront (after Storefront content) and the Selling group was removed.

## D-107 Schedule gets Calendar and Drops pages, and a List view (SC-01)
- **Context:** The Schedule was only a month of order counts, and Drops lived in Settings even though a drop is about dates. Bakesy lets the baker switch between a calendar and a list of upcoming orders.
- **Decision:** Schedule has two pages, **Calendar** (`/admin/schedule`) and **Drops** (`/admin/schedule/drops`). On phones a switch under the title picks the page; on wider screens they are links under Schedule in the side navigation. The Calendar page has a Calendar/List switch kept in the link (`?view=list`). The **List view** shows unfinished orders (Requests, Pending Deposit, Confirmed, Paid) grouped by due date, nearest first, with overdue orders on top, orders with no due date last, and each upcoming drop's pickup under its day. The calendar marks a drop's pickup day with a dot, colors full and blocked days, and the day sheet lists that day's orders and drop. Drops left Settings; old `more/drops` links redirect. No script change: the screen reuses the Orders lists (`orders.list`, which polls every minute) and `drops.list`.
- **Consequence:** A list holds at most `ORDER_LIST_LIMIT` orders per view; the List view says so and points to the Orders tab. Finished orders are counted on the calendar but not listed in the day sheet. Order rows are shared from `src/admin/orders/OrderRow.tsx`.

## D-108 Buttons can keep the baker's exact color in light or dark mode (UI-T02)
- **Context:** Chromagentic moves the accent until buttons stand out from the page (3:1). A yellow accent looks right in dark mode but turns a dark olive in light mode, which the owner found unattractive.
- **Decision:** Settings > Appearance > **Button color** has a **Light mode buttons** and a **Dark mode buttons** switch: **Adjusted** (the default) or **My color**. They are saved as `exact_buttons_light` and `exact_buttons_dark` (`TRUE` or `FALSE`). With My color, `buildShopTheme` puts the exact accent on buttons and other accent fills in that mode. Hover and pressed step 0.05 OKLCH lightness each away from the page, or toward it if that reads better. Button text is the engine's own choice, the page color, the main text color, white or black, whichever reads best on all three; it must reach 4.5:1, or the adjusted color stays. Links (accent text), tints and high-contrast modes keep the adjusted colors. The theme cache key gains an `exact-…` part only when a switch is on, so existing keys don't change.
- **Why:** The baker gets the look they chose, and button text stays readable. Button text is worked out when the theme is built rather than with CSS `contrast-color()`, which not every browser the shop needs supports yet, and the result is the same: dark or light text, whichever reads better.
- **Consequences:** With My color, a pale button can sit close to the page color, so it stands out less (its text still identifies it). Order emails use the light-mode choice. Script 0.45.0; no setup step, since saving adds the rows.
- **Date:** 2026-12-02

## D-109 Major sections get the section gap (UI-SP01)
- **Context:** The owner kept asking, one screen at a time, for more space between sections (most recently the order details). Sections were 12 to 24 px apart, about the same as the space inside them, so screens read as one long block.
- **Decision:** The theme has a spacing step called `section`: `clamp(2rem, 1rem + 4vw, 3rem)`, which is 48 px (3 times the default 16 px) from tablet width up and shrinks to 32 px on phones. Major sections of related content (a block with its own heading or its own job, in a card or not) are spaced with it, both stacked and side by side: `gap="section"` in components, `var(--mantine-spacing-section)` in CSS. Space inside a section stays `xs` to `lg`; blocks that belong together are wrapped in an inner `Stack` so they stay close. Applied to `EditPage` and every admin edit page, the order details (both columns and the gap between them), order editor, Orders tab, good editor, drop editor, Schedule and its day sheet, Print, the Settings pages, Appearance, the invoice, the storefront (first band's sections, footer dividers), the request form, the good sheet and the list pages.
- **List pages:** the title, search and filters are one section and the list is the next, so the list sits a section gap below them (Orders, Goods, Drops, Photo check; Messages through `EditPage`). Cards inside a list keep their small gap.
- **Left alone:** small single-task sheets and dialogs, Backup and sign-in, tab content under its tabs, the storefront's bands (already larger), and prints. No lint rule; the rule lives in AGENTS.md and the `mantine-ui` skill.
- **Date:** 2026-12-03

## D-110 A Brand page under Settings > Storefront (UI-T03)
- **Context:** Storefront content had grown long. The owner asked to move the details about who the shop is onto their own page.
- **Decision:** New **Brand** page (`#/admin/more/brand`, first card under Storefront) holds the logo, shop name, **Our story** (the field was "About your shop") with its photo, contact email and phone, and social links. It saves only those Settings keys (`business_name`, `about_text`, `contact_email`, `contact_phone`, `social_links_json`) with its own **Save brand** button; the logo and photo still save as soon as they're picked. Storefront content keeps the top of the storefront, hero image, banner, Policies, ordering, the special request panel and FAQ.
- **Why:** Shorter pages, grouped the way the baker thinks about them. No Sheet or script change: the same keys are saved through `settings.save`.
- **Consequences:** None for customers. Old `#/admin/more/storefront` links still work.
- **Date:** 2026-12-02

## D-111 The spreadsheet's file name never shows anywhere (SF-06)
- **Context:** The owner saw the Sheet's file name in the admin header and on printouts. D-100 still used it as a fallback: before setup, when **Shop name** was blank, for the Drive folder, and first-time setup copied it into **Shop name**.
- **Decision:**
  - The shop script can no longer read the file name: `shopName()` is gone from `ShopEnv` and `Google.ts`.
  - `shopDisplayName` gives **Shop name** (`business_name`) or "Your shop" when it is blank. `ping`, the storefront, invoices, emails and the new Drive folder name all use it.
  - Setup leaves **Shop name** blank instead of copying the file name. Existing values are not changed.
  - Script 0.46.0.
- **Consequences:** Paste and deploy the new script. If **Settings > Brand > Shop name** still holds the old file name (copied by an earlier setup), the baker types the real name once.
- **Date:** 2026-12-04

## D-112 Emails in the shop's own design (EM-01)
- **Context:** The owner asked for every email to name the shop in its subject, follow the storefront's colors, spacing and fonts, show the shop name on top and the logo at the bottom, and go dark in dark mode where possible, with some choices left to the baker.
- **Decision:**
  - One email builder in `src/logic/email.ts`, shared by the shop script and the admin preview, so the preview is exactly what is sent. `apps-script/src/Notify.ts` keeps only the sending.
  - Every subject is "Shop name: …", for example "Annathan Farms: Invoice 2026-0006". Owner alerts were reworded so they don't get a second colon ("Sam opened the invoice for order 2026-0006", "Cookies sold out").
  - Table-based HTML with inline light colors and a `prefers-color-scheme: dark` style block for mail apps that support it. 560 px card, 32 px section gaps, 10 px button corners, Caladea headings and Source Sans 3 text, with system font fallbacks.
  - Colors are picked from the theme, not typed: header **Soft accent** (default), **Accent**, **Neutral** or **High contrast**; buttons **Accent** (default, follows the Appearance button setting) or **High contrast**. Every pair is one the theme already makes readable in both modes. Header style **Color band** (default) or **Plain**. Sign-off defaults to "Thank you"; blank means none. Owner alerts have no sign-off.
  - Footer: logo, shop name, contact email and phone, social links, and "Questions? Just reply to this email."
  - **Background** (the color around the email card): **Page** (default, the storefront page color), **Soft accent**, **Accent**, or a **Custom color** typed as #RRGGBB or picked. Only the page behind the card changes; the card, its text and the footer stay on the card color, so a custom color can never make the email hard to read. In dark mode a custom color shows as a dark blend (one fifth of it over the theme’s dark page color), so it keeps its hue without turning the whole screen bright. Added at the owner’s request after the first version.
  - New Settings rows `email_header_style`, `email_header_color`, `email_button_color`, `email_signoff`, `email_background`, checked by `settings.save`. Missing rows use the defaults, so no setup run is needed.
  - New admin action `emails.test` sends a sample invoice to the owner. Script 0.47.0.
- **Fonts:** linked from Google Fonts, which is free with no account or key (https://developers.google.com/fonts/faq). The recipient's mail app fetches the font; no customer data is sent.
- **Limits (best effort, owner agreed):** Gmail and Outlook ignore web fonts and often ignore the dark-mode styles, so they show system fonts and light colors. A logo with a transparent background may look poor on a dark page.
- **K10:** the sign-off is one fixed line chosen by the baker, with no order details, so reminders are still filled only from each order's own row.
- **Date:** 2026-12-05

## D-113 Telegram removed; Text a reminder on orders (AL-02, OR-02)
- **Context:** The owner expected Telegram to send real text messages to their phone and to customers. It only sends Telegram app messages, no different from the alert emails. Real automatic texting needs a paid service (for example Twilio), which the $0 rule rules out.
- **Decision:**
  - Telegram phone alerts are removed completely (supersedes D-069). Owner alerts go by email only. The `alerts.connectTelegram` action is gone; `alerts.save` no longer takes `push` or `telegramToken` (old fields are ignored, so an older app still saves).
  - Schema version 7: `setup` takes out the `push_provider` and `telegram_*` Settings rows, as it did for ntfy. They held only the bot's settings, never customer data. "Completely get rid of" was taken as the owner's OK to remove these rows.
  - New **Text a reminder** button on an order's page. It opens the baker's own Messages app with a reminder filled in (an `sms:` link; nothing is sent by BakeDesk and nothing is written to the Sheet). It shows when the order has a phone number and at least one reason: **Deposit not paid** (Pending Deposit), **Money still owed** (balance due, including Complete orders), **Due soon** (open order due today to 2 days from now) or **Date has passed** (open order whose date is before today). Requests and Canceled orders never show it. When the order already shows **Needs reminder**, that takes its place. Rules live in `textReminderReasons` in `src/logic/reminders.ts`.
  - Folded into script 0.47.0 (unreleased).
- **Date:** 2026-12-05

## D-114 Saves show up right away, and the saved message says when (UI-SY01)
- **Context:** After a save, the admin, other tabs and other devices kept showing old data for about 40 seconds. The script already clears its storefront copy on every save; the delay was the app reusing data it fetched up to 30 seconds earlier, with nothing telling other tabs or devices to look again. The owner kept redoing work, thinking the save had failed.
- **Decision:**
  - `src/logic/actionKinds.ts` lists every admin action as `read`, `none`, `change` or `storefront` (changes what customers see). A shop script test fails if an action is missing, so new actions must be listed.
  - `callShop` tells listeners (`onShopAnswer`) about every successful signed-in call, before the screen gets the answer; `LiveUpdates` uses the list above to pick out the saves.
  - `LiveUpdates` (`src/admin/shell/`, mounted by the admin shell) reloads every screen's data after a save and writes a `shop-changed` stamp in local storage. `OtherTabSaves` (tiny, mounted in `AppProviders` on every page) reloads a tab's data when that stamp changes, so the shop's other open tabs, admin or storefront, update too.
  - One saved toast (`src/components/savedToast.ts`, `showSaved`) that changes in place. Screens name what they saved (use `showSaved`, not `notifications.show`, for save messages). For storefront saves it says **Updating your storefront…**, then asks the script for the storefront again and says **Your storefront is up to date.** That proof is honest because the script clears its copy before it answers the save, and each check is a new request. If it can't check (offline or an error) it says **Your storefront will show it the next time it loads.** A second save restarts the check; only the newest result counts. Admin-only saves show just the screen's message.
  - Size: the admin's first download grows 0.8 KB, the storefront and invoice 0.1 KB. Loading the storefront code for the check, or loading `LiveUpdates` later, made every page about 3 KB bigger, because the build splits shared code into more files.
  - The storefront always checks for new data when it opens and every 30 seconds while it is open (`staleTime: 0`, `refetchInterval`), which covers other devices. Free: Apps Script web apps have no daily call limit, only 30 runs at once per user, and the script answers most of these from its 1-minute copy (https://developers.google.com/apps-script/guides/services/quotas). *Update: with a published copy, D-164 slows this check to every 5 minutes and follows the copy live instead.*
  - No script change. Known gap: saving a good's ingredients doesn't clear the script's storefront copy, so ingredient changes reach the storefront within a minute; it is marked `change`, not `storefront`, so the toast doesn't claim otherwise.
- **Date:** 2026-12-05

## D-115 Telling the customer when the baker changes their order or their payment hasn't arrived (OR-03, OR-04)
- **Context:** A customer could tap **I sent payment** on their invoice without paying. The baker saw the flag but had no way to clear it; changing the deposit by hand didn't touch it, so the customer's invoice kept saying "waiting to confirm". And when the baker edited an order for a customer, the customer heard nothing.
- **Decision:**
  - New admin action `orders.paymentNotReceived` (script 0.47.0). It clears `customer_marked_paid_at`, so the invoice page asks for payment again, and logs it. It refuses when the customer never said they paid. The order page shows a small **Payment hasn't arrived** button inside the "The customer says they sent payment" box; its confirm box has **Email … that it hasn't arrived**, on by default. The email says thanks, it hasn't arrived yet, please check or reply, with what's still due and **View and pay**.
  - `orders.save` takes `email` and `siteUrl`. When editing an order whose invoice was already sent (not Canceled, and priced), the editor shows **Email the customer the updated invoice**, on by default. The script compares the order before and after (`orderChanges` in `src/logic/orderChanges.ts`) and emails only if something the customer sees changed: date, time, pickup or delivery, address, items, total or deposit. Notes for the baker never count. The email lists what changed (old → new), the new total, what's due now, and a link to their invoice.
  - Orders whose invoice hasn't been sent get no email; the baker sends the invoice as usual. Removing a payment sends no email. (Changed by D-210: edits can email whether or not the invoice was sent.)
  - The update email uses the order's existing invoice link, so the customer's link never changes.
  - Admin only; no new public action. Emails go only to that order's customer, through the existing `emailCustomer` (Gmail's daily limit applies).
- **Assumptions (owner was away; recommended answers taken):** both emails are on by default with a way to skip; the update email lists changes rather than resending the full invoice; no email when a payment is removed.
- **Date:** 2026-12-05

## D-116 Storefront Gallery and Customer reviews (SF-R03, SF-R10)
- **Context:** The owner asked for a Gallery of 3 to 6 photos before the FAQ, each titled with one of her goods so nothing is custom, and a Customer reviews section where customers leave 1 to 5 stars (5 by default), a name and a review; the baker gets an email "{name} left you a review" and picks up to 6 to show, best stars first.
- **Decision:**
  - Storefront order: About → Reviews → Gallery → Policies → FAQ. Tapping a gallery photo does nothing. Captions sit under each photo (the color check forbids a hand-made dark scrim, and there is no theme variable for one).
  - **Gallery** is a new **Gallery** tab (gallery_id, good_id, image_file_id, sort), not a Settings value, so each row can point at a good and its own upload. A photo is the good's own photo or a JPEG uploaded to `Photos/Gallery` in Drive. The name always comes from the good, read fresh each time. Photos of goods that are archived, hidden or gone drop out; the whole section hides below 3. Admin actions: `gallery.list`, `gallery.add` (refuses a 7th, a good that isn't Active, or "use its photo" when it has none), `gallery.remove` (also trashes an uploaded file), `gallery.reorder` (the full list of ids, so a stale screen can't scramble it). Managed in **Storefront content > Gallery**.
  - **Reviews** live on a new **Reviews** tab. `review.submit` is public, so it keeps the same spam limits as messages: hidden honeypot and too-fast fill dropped quietly, one per name a minute, 20 a day, text capped at 1,000 characters, formula-safe cells. New reviews are never shown until the baker turns on **Show on storefront**; at most 6 (a 7th is refused). The storefront gets only name, stars and text, never the date or id. The baker can delete a review (asks first). The email follows the Alerts email switch.
  - A **Take reviews** switch (`reviews_on`, on by default) on Settings > Reviews hides the button and section and makes the script refuse new reviews. No average rating.
  - Schema version 8 adds both tabs; script 0.48.0. Run `setup` once after updating.
- **Plan changes:** the plan had the gallery in a Settings JSON value and a `gallery.move` action; a tab and `gallery.reorder` were simpler and safer. The storefront sends `shop.reviewsOn` and a top-level `reviews` list rather than one nested object.
- **Date:** 2026-12-05


## D-117 Faster page switching and the bakery loader (PERF-01)
- **Context:** Moving between pages felt slow, because each page's code downloaded only when it was tapped and nothing showed while it did. The owner asked for a cute loader and for pages to load in the background, and asked how a bigger shop (24+ goods, 50+ reviews, many photos) would affect speed.
- **Decision:**
  - **Progress line** (`src/components/RouteProgress.tsx`, in the root route): a 3 px line in the accent color across the top, shown only when a page takes longer than 150 ms to open, so quick switches don't flicker. Still (not sliding) when the phone asks for reduced motion.
  - **Bakery loader** (`src/components/BakeryLoader.tsx`): carrot → wheat → egg → bread → cake with "Getting your shop ready…" (a hen now comes first, D-148). Admin only, and only on a cold start (no saved data yet and it is loading). Customers never see it: the storefront already shows its content as soon as it arrives. With reduced motion it shows one still icon. It loads as its own small file, so it adds nothing to the first download.
  - **Background code loading:** after the admin's five main lists (D-073), the admin downloads every other screen's code while the phone is idle (`SCREEN_CODE` in `usePrefetchAdminData.ts`; a test checks it lists every admin route). Data is still loaded only for the five main lists. Appearance is left out because Chromagentic may load only on that screen. The storefront, once its menu shows, downloads the good panel and the order form the same way (`usePreloadStorefrontCode`). `whenIdle` moved to `src/components/` so both can use it.
  - **Smaller photos** (`photoAtWidth` in `src/logic/drive.ts`): goods cards and the gallery ask Drive for 640 px photos, small thumbnails for 200 px. Full-size photos stay where a photo is shown large (good panel, hero, About).
- **Measured** (production build, slow 4G, 390 px phone): storefront → order form 585 ms → 11–24 ms; photo download 846 KB → 637 KB; storefront heading and admin first screen unchanged (they wait on the shop script, about 5–6 s and 2.4 s). The extra background code (about 110 KB) downloads after the page is showing.
- **Bigger shop:** text data is low risk (24 goods is about 20 KB; the script's 1-minute copy holds up to about 80–100 goods before it stops caching). Reviews are low risk (only 6 are ever sent). Photos were the main risk and are now smaller. Admin lists cost script time, not size.
- **Not done (idea for later):** combining the admin's start-up script calls into one would cut the cold start further; it needs a new script action.
- **Date:** 2026-12-05

## D-118 Shop location in the storefront hero (SF-12)
- **Context:** The owner asked for a switch in the admin that shows a location pin and the shop's town (for them, Prescott Valley, AZ) on the storefront.
- **Decision:**
  - Two new public Settings keys: `hero_show_location` (off by default) and `hero_location` (one line, 60 characters). A save adds the rows, so no `setup` run is needed. Script 0.49.0.
  - The script sends `shop.location` only while the switch is on, otherwise blank. Older scripts and cached pages read as blank.
  - The town shows last in the quick facts under the hero buttons, with a map pin, on the shop's own hero and on an open drop's hero.
  - **Settings > Storefront content > Top of your storefront** gets **Show your location**; turning it on shows a **Location** box, which can't be left blank. The help text says to type only the town: the pickup address stays private, because it is often the baker's home.
- **Assumptions (owner away; autopilot):** off by default; town text typed by the baker rather than taken from the pickup address; shown on the drop hero too, since the owner's screenshot was a drop.
- **Date:** 2026-12-05

## D-119 Admin and storefront first-load budgets raised to 240 KB
- **Context:** After EM-01, PERF-01 and SF-12 the deploy failed its size check: admin 231.5 of 220 KB, storefront 226.6 of 225 KB (gzipped JS). Most of the admin growth is popup-positioning code (`@floating-ui`) that Mantine's dialogs and scroll areas share, which the build now groups into the first download.
- **Decision:** The owner raised both limits to 240 KB ("Just up the budget perhaps? it's not that much more"). The invoice limit stays at 210 KB. New screens still load lazily.
- **Tried:** moving `@floating-ui` into its own file made every page download it earlier, so it was dropped.
- **Date:** 2026-12-05

## D-120 Tidier Drive folders
- **Context:** The owner found two "Photos" folders (one holding Goods, one holding Inspiration) and a layout that was hard to follow. Each kind of file made its whole folder path on first use, so shared parents like Photos were made twice. The main folder kept the name it had on day one.
- **Decision (owner's layout):** `BakeDesk - {shop name}/` holds `Goods/{good name}/` (the good's recipe Doc, and a `Photos/` folder for the baker's photos), `Customer inspiration/{order number}/`, `Storefront/` (logo, hero, Our story) with `Drops/` and `Gallery/` inside, and `Backups/`. A folder's parent is looked up and reused, never made twice. Folder IDs live in Settings (`drive_goods_id`, `drive_customer_photos_id`, `drive_storefront_id`, `drive_storefront_drops_id`, `drive_storefront_gallery_id`, plus the existing `drive_root_id` and `drive_backups_id`) and on each good's row (`folder_id`, `photos_folder_id`; schema 9). Saving a new shop name renames the main folder; renaming a good renames its folder. A rename that fails is noted in the Log and never stops the save.
- **Assumptions (owner away, made in autopilot):** only new files use the new layout; existing files are not moved (moving needs the owner's OK, card DRIVE-02). Gallery uploads go in `Storefront/Gallery`. Old Settings keys (`drive_goods_photos_id`, `drive_recipes_id`, `drive_inspiration_id`, ...) are no longer written but are left in the Sheet, not deleted.
- **Limits:** BakeDesk can only rename folders it made (`drive.file` access). A main folder the baker made by hand must be renamed in Drive.
- **Consequences:** Script 0.50.0: paste, deploy, run `setup` once for the two Goods columns.
- **Date:** 2026-12-05

## D-121 Phone hero photo is full-bleed (SF-13)
- **Context:** On phones the hero photo sat inside the page margin with rounded corners and a 4:5 shape, so it looked small and boxed in.
- **Decision:** Below the `sm` breakpoint the hero photo (store hero and drop hero, which share `.hero .heroPhoto`) breaks out of `.inner` with negative side margins that match its padding (safe areas included), pulls up over the hero's top padding to meet the header, has square corners and a fixed 20rem height with `object-fit: cover`. From `sm` up it keeps the old rounded, 4:5 look. Margin and corner changes ease over 300 ms; off with `prefers-reduced-motion`.
- **Limits:** CSS can't animate a height to `auto` or a grid column change, so the height and the move to two columns still snap when crossing the breakpoint. The loading skeleton keeps its old shape (it isn't inside `.hero`).
- **Date:** 2026-12-03

## D-122 Google Calendar sync and delivery routes (CAL-01, CAL-02)
- **Context:** The baker wanted the shop's schedule in Google Calendar: pickups and deliveries that block time, and drops as reminders that don't. They also wanted each day's deliveries in a sensible driving order.
- **Decision (owner's choices):** Off by default; turned on under **Settings > Google Calendar**. Events go on a separate "BakeDesk" calendar (default) or the baker's main calendar. Only Confirmed, Paid and Complete orders appear. An order with a time is a Busy 60-minute event; an order with no time is a Free all-day reminder. A drop gets a Busy all-day event on its pickup day and a Free all-day event across its order window. Each day with deliveries gets one "Deliveries" event listing stops in driving order, starting and ending at the pickup address, with Google Maps directions. Event text has names, items and addresses, never phone numbers or money.
- **How it syncs:** The shop script works out the events it wants (in `src/logic/calendar.ts`, tested once) and compares them with BakeDesk's events on the calendar, found by private tags (`bakedesk_key`, `bakedesk_fp`), so nothing is stored in the Sheet. Changed events are removed and remade. It syncs after any order, drop or settings change (quietly; a failure goes to the Log tab and never stops the save), every morning with the daily reminders, and on **Sync now**. At most 60 changes per sync; the rest follow next time. Window: 7 days back to 400 days ahead. Turning sync off or switching calendars clears BakeDesk's events from the old calendar; the baker's own events are never touched.
- **Routes:** The script's built-in Maps service (`Maps.newDirectionFinder` with `setOptimizeWaypoints`) sorts up to 23 stops; answers are kept 6 hours in the script cache. If Google can't sort them, stops stay in time order. Directions links split into parts of 3 stops, the most Google Maps links take on phones. On the Schedule, the route loads only when the baker taps **Plan delivery route**, to save lookups.
- **Cost ($0, D-065):** Both services are built into Apps Script and free on a personal account: 5,000 calendar events created a day and 1,000 Maps direction lookups a day (https://developers.google.com/apps-script/guides/services/quotas). Link format and the 3-stop phone limit: https://developers.google.com/maps/documentation/urls/get-started. Addresses go only to Google's own Maps service, inside the baker's account.
- **Consequences:** Script 0.51.0 needs the new `appsscript.json` (adds the calendar permission) and `authorize` run again. Order summaries now carry `delivery`.
- **Assumptions (autopilot):** The Maps service needs no extra permission (its docs list none). All-day events are placed by date at noon in the script's time zone so they don't slip a day.
- **Date:** 2026-12-06

## D-123 The bakery loader for whole pages (UI-LD01)
- **Context:** The owner found grey skeleton blocks unfriendly when a whole page loads, especially when the storefront reloads, and asked for the bakery loader (D-117) instead. Skeletons are still fine for a part of a page that is already open.
- **Decision:** `BakeryLoader` takes a `label` (the words under the icon, default "Just a moment…"), a `name` (what screen readers hear, such as "Loading orders") and `fullScreen`. Full screen: the storefront ("Getting the menu ready…"), order form ("Getting the order form ready…"), order page ("Finding your order…"), the first-load route fallback and the admin cold start ("Getting your shop ready…"). In the page area: every admin screen whose main content is loading. Its words and icon fade in after 0.3 s so fast pages don't flash it; off with reduced motion. This replaces D-117's "customers never see it".
- **Skeletons kept** for parts of an open page: the FAQ list in Storefront content, the print report, the delivery route, a day's orders, the recipe preview, the good's calendar and the gallery.
- **Size:** the loader is now in every first load (about 1 KB): storefront 227.0 KB, admin 232.6 KB, invoice 206.9 of 210 KB.
- **Assumptions (owner away, made in autopilot):** in-page for admin (tabs stay usable), one admin phrase, the customer wording above, and the 0.3 s wait.
- **Date:** 2026-12-03

## D-124 Move the shop to the baker's Google account; a second account can sign in (HANDOFF-01)
- **Context:** Everything so far ran in the owner's own Google account as a test. The real shop moves to the baker's account (her Sheet, Drive, calendar and email), and both the owner and the baker want to sign in to admin. The test data is not kept (owner's choice).
- **Decision (owner's choices):** No code points at a particular Sheet or Drive: the shop script lives in a Sheet and runs as the account that deploys it, so the move is done by building the shop while signed in as her (steps in `docs/SETUP.md`, "Move the shop to another Google account"). Sign-in accepts the account the script runs as plus any address in a new private Settings row, `admin_emails` (blank by default; commas, semicolons, spaces or new lines between addresses; capital letters ignored). It is edited in the Sheet only, not in the app. Alerts still go only to the script's own account. Up to 6 devices stay signed in (was 3), since two people now sign in.
- **Security:** Google still confirms every sign-in (audience, issuer, expiry, verified email). Only someone who can edit her Sheet can add an address, and the row is private (never in the storefront reply). Sign-in reads the Settings tab directly, so a brand-new Sheet allows only the script's own account until `setup` runs. Each added person must also be a test user on the Google client.
- **Calendar and routes (D-122):** Unchanged. After the move they use her calendar and her Maps allowance; turn calendar sync off in the old test shop first so its events are cleared from the owner's calendar.
- **Consequences:** Script 0.52.0. `setup` adds the `admin_emails` row; no schema-version change (setup already adds missing keys).
- **Date:** 2026-12-03

## D-125 Recipe images become reviewed Hidden Goods (GOODS-IMPORT-01)
- **Context:** The owner wants agents to read differently formatted recipe images, standardize ingredient measurements and populate the existing Google-owned catalog without duplicate measurement names or guessed recipe details.
- **Decision (owner approved):** Add a reusable `recipe-image-import` skill and a create-only importer run from the existing Apps Script editor. Images are attached in chat; there is no new app upload screen or OCR service. Use printed grams when present, otherwise the source measure with canonical units. Preserve original readings, optional components, sections, ranges and missing values for owner review. Recipe-content approval is separate from implementation approval.
- **Compatibility:** Existing Goods and ingredient schemas/limits remain authoritative. No tabs, columns, permissions, sign-in or HTTP actions change. New records are Hidden, unfeatured, unpriced (`variable` with null price), with customer ingredient display off. Sale settings, categories and allergens stay unreviewed. Quantities remain numeric; existing two-decimal display/scaling is unchanged. Current D-120 per-good folders hold the private Docs.
- **Safety:** A side-effect-free preview reports the bound Sheet ID; apply requires that destination ID. Validate the whole approved batch first and recheck names/import markers under the same lock as record reservation. Existing names or import markers block a batch; no overwrite, auto-resume, rollback deletion or uncertain-write retry. Partial results identify known rows/Docs for reconciliation. Formula protection uses existing Table writers; Doc text is escaped.
- **Privacy:** Real images, extraction JSON, reviews and generated `.gs` batch files stay in session artifacts/the owner's Google account, not Git or the public site. Only synthetic fixtures are committed. Remove the separate private batch file from the script editor before a subsequent deployment.
- **Consequences:** Script 0.53.0, no schema/minimum app version bump. The owner updates the script once, approves each recipe batch, then runs preview and apply. Automated tests prove validation/save behavior, not perfect image reading or a live Google import; owner review and Google readback remain necessary.
- **Date:** 2026-12-03

## D-126 Explicit publication of an approved recipe batch (GOODS-IMPORT-01)
- **Context:** After reviewing the first batch, the owner explicitly approved all ten recipes as-is, accepted correcting the documented gaps later, and requested publication rather than Hidden Goods.
- **Decision:** Preserve Hidden as the default in D-125, but allow a strictly validated batch-level `publish: true` when explicitly requested. Create and verify every recipe while Hidden first, then set only those new Goods Active under the script lock and read back their statuses. Keep Docs private, ingredient display off, and missing prices, amounts and sale settings unset. Do not invent optional choices or fill missing source text.
- **Failure handling:** Do not start publication if any recipe fails verification. Publication is not a cross-row transaction: an interruption can leave some new Goods Active. Report intermediate `publishing` versus completed `published` states, clear the storefront cache even on publication failure, and never retry or overwrite automatically.
- **Compatibility:** Script 0.53.1; no new HTTP action, sign-in change, package, service, permission, Sheet column or minimum app version. A clear approval of all reviewed recipes as-is accepts their documented gaps; it does not require repeated per-recipe approval.
- **Live follow-up:** A supplied Google Doc export preserved every expected text section, but encoded its degree symbol as `&deg;`. Script 0.53.2 decodes that entity while preserving exact temperature/content checks. Publication warnings now depend on attempted writes rather than the requested flag. Updating the checker does not authorize rerunning a partial batch or modifying its existing records.
- **Date:** 2026-12-03

## D-127 Owner-approved guarded recovery of a stopped recipe import (GOODS-IMPORT-01)
- **Context:** The first live import created its Goods and first Doc, then stopped on the degree-entity comparison bug. After the cause was confirmed, the owner requested proceeding with the proposed recovery instead of restarting the create-only import.
- **Decision:** Add separate editor-only recovery preview/apply modes with the exact destination, approved recipe data and previously reported Good/Doc IDs. Require a one-to-one mapping covering all Goods marked as part of the original batch, original import markers and Hidden records. Verify completed recipes without rewriting them; incomplete targets must still have no Doc, ingredients or yield before adding the missing details. Reject mismatches instead of guessing or overwriting.
- **One attempt:** Recheck the whole plan under the lock, append a recovery reservation to the first mapped Good's existing internal notes and read it back before creating assets. An existing reservation blocks another attempt even after an uncertain write. Report all known IDs and warn about unreported writes; no automatic retry, deletion or replacement of recipe content.
- **Publication:** Re-verify the whole batch before the existing opt-in publication path. Preserve existing Good IDs, completed ingredients and Docs, unrelated records, private sharing and ordinary storefront/order rules. Publication can still be partial if interrupted; reconcile rather than rerun.
- **Compatibility:** Script 0.53.3, no new HTTP action, permission, service, package or Sheet column. The recovery file contains private data and stays outside Git and deployed script snapshots. After recovery is reconciled, remove it before updating the existing web app deployment.
- **Date:** 2026-12-03

## D-128 Confirm recipe-import destination independently of execution logs (GOODS-IMPORT-01)
- **Context:** The recovery result correctly identified the Sheet it changed, but that was the old shop's Sheet, not the owner's intended migration destination. Treating the failed-run destination as the desired destination was an agent workflow error. The owner has now supplied the new Sheet's actual URL.
- **Decision:** Confirm the intended Sheet from the owner's URL before generating an import. Add an optional destination guard to ordinary preview and `--sheet-id` to the private generator, pinning both modes without manual owner edits. Reject a mismatch before reading shop rows. Keep legacy unpinned preview compatible, but use pinned generation for owner handoffs.
- **Migration boundary:** Recovery maps belong to their original Sheet. For the confirmed new shop, reuse only the unchanged approved recipe content in a fresh create-only import. Use that shop's own configured folders and new private Docs. Do not edit/delete old records, move Drive files, change website configuration or alter sign-in as part of this correction.
- **Compatibility:** Script 0.53.4; no new HTTP action, permission, service, dependency or Sheet column. Actual IDs, execution results and recipe content stay in private session artifacts.
- **Date:** 2026-12-03

## D-129 Bulk edit goods (GOODS-BULK-01)
- **Context:** The owner wants to change the same values (tags, category, for sale, featured, quantities and so on) on many goods at once, for example several cookie recipes.
- **Decision:** A new admin action `goods.bulkUpdate` takes up to 500 good IDs and only the fields to change. The shop script merges the changes into each good under the lock with the shared `applyBulkChanges` (`src/logic/goodsBulk.ts`) and writes only the changed columns, so other fields keep each good's own value.
- **Skip and report (owner):** a good that can't take the change (it would have more than 20 tags, its smallest order would be more than its largest, or it's gone from the Sheet) is skipped and listed with the reason; the others are saved.
- **Screen:** every field starts at **Leave as is**. Blank quantities and a blank unit keep each good's own; bulk edit can't clear a quantity limit. Allergens change only when **Change allergens** is ticked, because blank is a real value. Tags can be added or taken off, or replaced (replace with none takes all tags off). Save asks to confirm first.
- **Left out:** the unused instant invoice field stays out of bulk edit, like the good editor (D-082). Name, description, photo, recipe and pieces per unit stay per good.
- **Compatibility:** Script 0.54.0. An older script answers "not found", and the page asks the baker to update it. No Sheet columns, permissions or packages change.
- **Date:** 2026-12-04

## D-130 Keep the baker's email and phone off the storefront
- **Context:** The owner doesn't want their email address and phone number public on the storefront.
- **Decision:** The storefront's Contact section shows only social links, and appears (with its "Get in touch" panel) only when there are some. Shop script 0.55.0 sends a blank email and phone in `storefront.get`, so they aren't in the public data either. Invoices and emails still show them, because those go only to the customer with an order. A contact form may come later.
- **Compatibility:** Script 0.55.0. An older script still sends them, but the website doesn't show them. No Sheet columns, permissions or packages change.
- **Date:** 2026-12-03

## D-131 A drop can have its own colors for a while
- **Context:** The owner wants a drop to look special: the banner before it opens and the whole customer site while it's open use different colors, then the shop's own colors return.
- **Decision:** The drop editor has **Use special colors for this drop**, with the same accent, background tint and button color choices as **Settings > Appearance** and a live preview. The shop script saves them in four new Drops columns and builds the drop's theme itself (cached like the shop's). Before the drop opens, only the top strip of the storefront (the drop line or the baker's own News) uses them. While it's open, the storefront, request page and order pages use them. After the closing day, or once the baker taps **End drop now**, everything goes back to the shop's colors. The admin and emails always keep the shop's colors. With **High contrast** on, the strip keeps the shop's high-contrast colors.
- **How:** `storefront.get` sends each drop's `theme`; `invoice.get` sends `dropTheme` for the open drop. `useDropTheme` in `ShopThemeProvider.tsx` lays it over the shop theme on customer pages only, and keeps a copy on the device until the closing day so the first paint after a reload doesn't flash (it uses the phone's date for that copy only). The color choices are one shared `ColorChoices` piece; on the drop editor it loads only when the switch is on, so Chromagentic still stays off customer pages and out of the admin's first load (exception to "only on Appearance", D-034).
- **Compatibility:** Script 0.56.0, schema 10: paste, deploy and run `setup`. With an older script, drops simply keep the shop's colors. No permissions or packages change.
- **Date:** 2026-12-04

## D-133 A separate custom domain for BakeDesk (DOMAIN-01)
- **Context:** The owner wants customers to use `https://shop.annathanfarms.com` while the separate `natebaldw.in` GitHub Pages website keeps its existing domain and DNS.
- **Options:** GoDaddy masked forwarding, which embeds the existing site in a frame; or a project-specific GitHub Pages custom domain, which serves BakeDesk directly at its own origin.
- **Decision:** The owner chose the project-specific custom domain and local preparation only. Build for `/` with the existing `VITE_BASE` setting. Keep the relative PWA manifest and existing app routes. No `CNAME` file is needed because deployment uses GitHub Actions.
- **Owner cutover:** Assign `shop.annathanfarms.com` only to the BakeDesk repository, add only `shop CNAME natebaldwindesign.github.io` in the bakery domain's DNS, and enable GitHub Pages HTTPS. Add the new OAuth JavaScript origin to the existing client without removing old origins. Review the local domain changes independently of the checkout's unrelated work before committing and pushing. The repository domain and root-path build must be switched together; either alone can temporarily break BakeDesk.
- **Compatibility:** The shop script, client ID, `SHOP_URL`, customer data and Google files do not change. Save Alerts and, if enabled, Google Calendar from the new origin to refresh stored links. Existing browser storage and Home Screen installations do not migrate; install again and sign in from the new address. Already-sent links are not rewritten.
- **Cost:** Uses the existing free GitHub Pages hosting and the owner's existing domain; no new service, package or paid feature. GitHub documents project-specific domain overrides and HTTPS in its [custom-domain guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).
- **Status:** Prepared locally only; publication, DNS, account changes and on-device checks remain pending with the owner.
- **Date:** 2026-12-03

## D-134 Instant saves: the screen changes first, the Sheet catches up (SYNC-01)
- **Context:** The owner found waiting for each change to reach the Sheet, and the reload after it, too slow.
- **Decision:** Quick changes to things that already exist go on a **save list** on the device. The screen changes at once and the list sends them to the shop script one at a time, in the background, without reloading. It replaces the "no write queue" rule (D-024): changes made offline are kept and sent when the device is back online, and unsent changes stay on the device if the app closes. Quick changes include marking messages, showing or deleting reviews, settings screens, editing existing goods, drops, orders, categories, tags and FAQs, reorders, payments and order status without an email. The full list is in the session report.
- **Still waits for the Sheet:** (updated by D-188: payments with a receipt, **Send invoice** and **Payment hasn't arrived** now use the save list too) anything that creates a new item (its ID comes from the script, and save answers return whole lists rather than the new ID, so the plan's "IDs made on the device" was dropped), emails and invoices, photo uploads and anything in Drive, setup, backups, calendar sync, sign-in and pairing. These stay turned off while offline.
- **When a change fails:** network and server problems are tried again after 2, 5 and 15 seconds. Then, or straight away when the script refuses the change, it moves to **Didn't save** in the header with the reason and **Try again** (when trying again can help). All data then reloads, which puts the screen back to what the Sheet holds. That reload is the undo; no copies of old data are kept.
- **Conflicts:** each change sends `seenAt`, when the device loaded what it changed (adjusted to the script's clock). Script 0.57.0 refuses a change to a good, order, drop, message, review, category, tag, FAQ or adjustment whose `updated_at` is later (`CONFLICT`: "This was changed somewhere else after you opened it."). The device's own earlier changes don't count. Not covered: Settings, reorders and blocked dates (last save wins), edits typed straight into the Sheet (they don't change `updated_at`), and a short gap because the check runs before the script's lock.
- **One sender:** with several tabs open, one tab sends (a lock in `localStorage`, stale after 60 seconds); the others show the same list. Reads wait until the list is empty (up to 60 seconds), so a reload never brings back old data over a change. Once the list empties, the admin reloads its data and checks the storefront once (updates D-114).
- **Leaving:** the browser warns before the tab closes with unsent changes. Signing out with unsent changes asks first and then throws them away.
- **Privacy:** the list holds the same shop data the admin already keeps on the device (D-024 caches), only under the shop's own `localStorage` key, and is deleted on sign-out.
- **Compatibility:** Script 0.57.0: paste and deploy, no `setup`. An older script ignores `seenAt`, so instant saves still work without the conflict check. No Sheet columns, permissions or packages change.
- **Date:** 2026-12-05

## D-135 Wheat as the default browser favicon (FAVICON-01)
- **Superseded by D-140:** the tab icon is now drawn from the shop logo.
- **Context:** The owner wants the loader's Wheat icon instead of the blank-circle default favicon, without changing custom shop-logo overrides.
- **Decision:** Generate `public/icons/favicon.svg` from the existing Tabler `IconWheat`, using the generated default theme's light `accent` and `textOnAccent` roles. Point only the browser favicon link in `index.html` to it. The existing `useShopIcon` hook is unchanged: a shop logo replaces the favicon, and cleanup restores the SVG and its type.
- **Scope:** Browser tab only. The owner was unavailable for a scope clarification, so follow the explicitly requested favicon scope and leave the existing Home Screen and manifest PNG assets unchanged. `npm run icons` also regenerates the SVG for future default-theme changes. No new package, color decision, browser runtime import or shop script update.
- **Verification:** Generator tests compare the SVG paths with the loader's Wheat component and check the committed asset against the default theme. Override tests read the actual HTML head and cover default, custom logo and restoration.
- **Date:** 2026-12-03

## D-136 Clean addresses without `#/` (URL-01)
- **Context:** The owner wants addresses without `/#/`. GitHub Pages can't send unknown addresses to the app, which is why hash routing was used. The common `404.html` trick was turned down, because every first visit would report "not found". Moving to Cloudflare Pages (free, proper address handling) was offered and declined in favor of staying on GitHub Pages with no new service.
- **Decision:** React Router uses browser routing with `basename` from the Vite base. A small Vite plugin (`tools/route-pages.ts`) copies `index.html` to `PATH/index.html` for every address in `src/routePaths.ts`, so each one is a real page that returns OK. A page about one record takes its ID after `?`, because GitHub Pages serves only fixed addresses: `/admin/order?id=ID`, `/admin/order/edit?id=ID`, `/admin/good?id=ID` (plus `&tab=`), `/admin/schedule/drop?id=ID`. `src/logic/siteLinks.ts` builds these for the app, calendar events and alerts. A route test fails if the route table and the address list drift apart, or if a route has a `:param`.
- **Customer order links stay `/#/i/CODE`:** anything after `#` never reaches the web host, so the private code stays out of GitHub's request logs. The home page shows the order page when the address has `#/i/CODE`, otherwise the storefront. Emails are unchanged.
- **Old links:** before the router starts, an old `#/...` address is swapped for its clean form in place, with no reload (`src/legacyAddress.ts`). Old ID paths (`#/admin/orders/ID`, `#/admin/goods/ID`, `#/admin/more/drops/ID`, `#/good/ID` and so on) map to the new shapes. Sent alerts, calendar events, bookmarks and the current Home Screen app keep working. The old `OldGoodLink` and `OldDropLink` routes are folded into this.
- **Consequences:** The site address sent to the shop script is now the site's home (`origin` + base), not the current page. The manifest `start_url` is `./admin/`. The service worker doesn't precache the copied pages; it serves `index.html` for them. Shop script 0.58.0 writes clean alert and calendar links. Older scripts still work, because their `#/` links redirect. A missing entry in `routePaths.ts` would make a reload of that address show GitHub's 404; the drift test guards this.
- **Date:** 2026-12-03

## D-137 Boxes: a good made of other goods (BOX-01)
- **Context:** The owner sells boxes and flights, like a cookie box with 3 to 8 kinds of cookies that already have recipes. A box needs its own price and page, but its ingredients should come from the goods in it.
- **Decision:** A box is a good with `kind` = `box` on the Goods tab. What's in it lives on a new **BoxContents** tab (`box_id`, `line_no`, `good_id`, `qty`), saved with the admin-only action `goods.saveBox`, which replaces the box's rows under the lock. Boxes have their own **Boxes** tab on the Goods screen (`?type=boxes`) and a **Contents** tab in the editor instead of **Recipe**.
- **Kind is fixed:** it's chosen when the good is added (**Add a box** on the Boxes tab) and never changes, so a good with a recipe never turns into a box or back.
- **Quantities are single pieces:** "4" means 4 cookies, even if that cookie is sold by the dozen on its own. This is how the Bake List adds box contents into each good's total (as pieces when the good has pieces per unit, otherwise as its own unit), with a note "Includes N for boxes".
- **Combined ingredients and allergens are worked out when read, not stored:** the box shows its goods' ingredient names (each name once, ignoring case and spacing, never amounts) and their allergens plus anything typed on the box itself. They stay current when a good's recipe changes. The storefront shows **In this box: 4 Chocolate chip, 2 Snickerdoodle**, the combined allergens, and the combined ingredients when Show ingredients is on.
- **Rules the script enforces:** only a box holds goods; no box inside a box; no archived goods; no good twice; 1 to 1000 of each; up to 20 goods per box; a box can't have its own ingredient list.
- **Owner choices:** a box doesn't use up its goods' stock; the Bake List shows the box line and adds its goods into each good's totals.
- **Compatibility:** Script 0.59.0: paste, deploy and run `setup`. Older scripts send no box contents, and the app treats every good as a plain good.
- **Date:** 2026-12-06

## D-138 Allergens filled in from the recipe (ALLERGEN-01)
- **Context:** The owner wants allergens added automatically from a good's ingredients, without duplicates, and the placeholder text gone from the field.
- **Decision:** `src/logic/allergens.ts` matches ingredient names against a built-in list of the major allergens (wheat, milk, eggs, peanuts, tree nuts, soy, fish, shellfish, sesame) and their common forms (butter, cream, almonds, pecans, tahini and so on). It writes detailed names, like "Tree nuts (pecans, almonds)". Saving ingredients (in the app or by recipe import) merges the result into the good's Allergens: anything the baker typed stays, and a name already there, in any case, is not added again. When an ingredient is removed, the allergen it brought is taken out too. Script 0.59.0's `setup` fills Allergens on existing goods once.
- **Known limits:** if the baker typed "Milk" and later removes the butter that also brought it, "Milk" goes too. An allergen the baker deletes by hand comes back on the next ingredient save while its ingredient is still in the recipe; reword the ingredient (or add the note elsewhere) to stop it. The list is a helper, not a guarantee; the baker still checks.
- **Date:** 2026-12-06

## D-139 Look-only box goods and an automatic Coming soon (BOX-02)
- **Replaced in part by D-142:** the **Part of a box** cards are gone; a box's goods now show inside the box's own panel.
- **Context:** The baker will sell a cookie box during a drop. Customers should still see each flavor in it, with its ingredients, but not order the flavors on their own. Before this, a good not for sale (or not in the open drop) disappeared from the storefront.
- **Decision:** A good that is **Active** with **For sale** off, and sits in a box that is on the menu (or in a drop), shows as its own card marked **Part of a box**. Its panel shows the photo, description, allergens, ingredients and **Comes in: Cookie box**, with **Only sold in the Cookie box** instead of a quantity, Add to order or Message. Hidden and archived goods never show. **Coming soon** is not a status the baker picks: the script sets it when all of a good's set dates are later than today, for every good in an upcoming drop, and for a box's flavors when every box holding them is coming soon. A coming-soon good that can already be ordered for its future dates keeps its Add to order.
- **Owner approval:** this is an exception to K15 ("every good offers Order, Sold out or Message"); the owner asked for no Message on these goods.
- **Safety:** the script still refuses any order for a good that isn't Active and For sale, or isn't in the drop. Look-only goods are sent with no stock numbers.
- **Compatibility:** Script 0.60.0: paste and deploy, no `setup`. Older scripts send no look-only goods, and the app reads the new fields as off.
- **Date:** 2026-12-06

## D-140 Annathan Farms brand built into the site (BRAND-01)
- **Context:** On a first visit to shop.annathanfarms.com the page painted in the built-in rust red with the BakeDesk icon, and every tab said "BakeDesk". The shop's real colors and logo live in the Sheet and Drive, so they only arrived after loading. The site serves one shop (D-019), so the owner asked for that shop's look to be the default.
- **Decision:**
  - `SITE_THEME_INPUT` in `src/logic/theme.ts` holds the site's built-in colors: accent `#667849`, tint `#E3D9B6`, exact buttons in dark mode only (the same as Appearance). `npm run theme:default` builds the default theme from it, so the first paint, the no-white-flash background, the browser toolbar color and the Home Screen app colors all match the shop. `DEFAULT_ACCENT` and `DEFAULT_TINT` keep their old meaning (a new shop's starting accent and the Warm tint preset) and the Sheet's Appearance settings still win once loaded.
  - The logo is kept at `brand/icon-source.png` (512 px). `npm run icons` reads it with a small built-in PNG reader (no new package) and draws the see-through browser tab icon (`favicon.png`, 64 px) and the Home Screen and app icons on the default light background (cream), because iPhone turns see-through parts of Home Screen icons black. The maskable icon keeps the round logo inside Android's 80% safe circle. The Wheat favicon (D-135) and disc icons are retired. The 512 px app icons are no longer kept for offline use; the browser fetches them when installing.
  - Page titles come from `src/siteBrand.ts`: **Shop Annathan Farms** on the storefront, request and customer order pages, **Annathan Farms - Admin** on admin pages. The build writes the right title into each address's page copy (D-136), and the app keeps the tab title right as you move between them.
  - `displayName` in `package.json` is now **Annathan Farms**: the Home Screen name, install banner and app text that used to say BakeDesk. Names already made in Google keep "BakeDesk": the separate calendar, the Drive folder, backup file names, email footers and recipe Doc text (owner choice, so no duplicates are left behind).
- **Consequences:** Changing the brand later means editing `SITE_THEME_INPUT`, `src/siteBrand.ts`, `displayName` or `brand/icon-source.png`, then running `npm run theme:default` and `npm run icons`; tests fail if the generated files are stale. Phones that already added the app to the Home Screen keep the old icon and name until it is removed and added again.
- **Date:** 2026-12-04

## D-141 Deleting archived goods and boxes (GOODS-DELETE-01)
- **Context:** Archiving put a good or box away, but the baker also needs to remove ones made by mistake or no longer wanted.
- **Decision:** A good or box can be deleted only once it is saved as **Archived**, one at a time, from a **Delete good** (or **Delete box**) card at the bottom of its Sale settings tab, after a confirm prompt. There is no bulk delete. The script refuses while the good is in a box, in a drop that isn't over, or in an order that isn't Complete or Canceled, and says which one. It removes the Goods row, its recipe lines and (for a box) its contents list. Its Drive folder, photo and recipe Doc go to the Drive trash, where the baker can restore them for 30 days; if a file can't be trashed, the delete still happens and the Log says so. Past orders, messages and gallery photos keep the good's name, and past drops show "A good that was removed".
- **Why:** archiving first and the refusals keep a single tap from breaking an open order, drop or box. The Drive trash keeps photos and recipes recoverable.
- **Compatibility:** Script 0.61.0: paste and deploy, no `setup`. With an older script, Delete says the shop doesn't know the action.
- **Date:** 2026-12-06

## D-142 Boxes open like goods, and a drop sets its goods' visibility (BOX-03)
- **Context:** The baker's "Holiday cookies" box couldn't be opened on the storefront, and to show its cookies she had to mark them Active, which made each cookie look orderable on its own. She wants to leave goods Hidden and let the drop decide when they show.
- **Decision:**
  - A box opens the same panel as any good, with quantity, note and Add to order. Its panel lists **In this box**; tapping a good opens a preview of it (photo, how many in the box, tags, description, allergens, and ingredients when Show ingredients is on) with no price or Add to order, and **Back to box** returns without losing the quantity or note. The separate **Part of a box** cards (D-139) are removed.
  - A drop that is upcoming or open shows and sells every good in it, even one that is **Hidden** or has **For sale** off. **Archived** goods never show. Goods in an upcoming drop can be opened to look at, with no Add to order until the drop opens.
  - While a drop isn't over, the good editor shows an **In a drop** card (name, Open or Upcoming, dates, Open the drop) and locks **Status**, **For sale** and **Offer it on**. The script refuses those changes (`CONFLICT`), and bulk edit skips those goods with the reason. Other fields stay editable. When the drop is over, the good's own settings apply again.
- **Owner approval:** changes K5, K14 and K15 as asked (BOX-03).
- **Safety:** the script still checks every order. Outside a drop, a good in an upcoming or open drop is refused; inside it, the drop's numbers and dates apply.
- **Compatibility:** Script 0.62.0: paste and deploy, no `setup`. With an older script, boxes still open but goods held by a drop aren't locked, and Hidden goods in a drop stay off the storefront.
- **Date:** 2026-12-07

## D-143 An icon for its kind stands in for a missing photo (PHOTO-ICON-01)
- **Context:** Goods without a photo showed nothing on storefront and admin cards, and a box's **In this box** rows showed an empty avatar circle, which looked unfinished.
- **Decision:** where a good has no photo, its card, panel and box rows show an icon on a soft accent tint (the **Photo stand-in**). A box always shows a gift box. Otherwise the baker's category name decides, then the good's name: cookie (cookie, biscuit, shortbread, brownie, ...), cake, pie (shown as cherries, since there's no pie icon), bread, candy, pizza; anything else shows a chef's hat. Words are checked in that order, so "Shortbread" is a cookie, not bread. Goods inside a box are matched by their own name, because box items don't carry a category; adding one would need a script update.
- **Where:** storefront good cards (the stock note sits on the stand-in like on a photo), the good panel, box rows and box previews, and admin good cards. The cart rows and the editor's Photo section are unchanged.
- **Colors:** theme variables only (`--mantine-primary-color-light` background, `-light-color` icon), so it follows the shop accent in light and dark. The icon is decorative (`aria-hidden`).
- **Date:** 2026-12-07

## D-144 A secondary color for section labels, with an icon on each (SF-SECONDARY-01)
- **Context:** The owner wanted each storefront section label (the small word over a section heading) to have an icon, and a second shop color for those labels and icons.
- **Decision:**
  - New optional **Secondary color** on **Settings > Appearance** (None, the ready-made colors, typed or picked), saved as `secondary_color`. Blank means none. A drop with its own colors can pick its own secondary color too (`secondary_color` on **Drops**).
  - The theme builds `secondaryText` from it for light, dark and high contrast, nudging lightness until it is at least 4.5:1 (7:1 in high contrast) on the background, cards and floating surfaces, so it always stays readable. With no secondary color, labels keep the current gray (`text-subtle`). CSS: `--bd-color-secondary-text`.
  - Section labels show a Tabler icon in the same color, hidden from screen readers: Menu chef hat, Our story book, Reviews message, Say hello hand pointing right, Gallery photo, Baker's picks heart, Good to know (FAQ) help circle, Coming soon calendar. The hero labels keep the accent color and have no icon. *Update: D-150 removes these label icons; sections now have one large faint icon each.*
- **Compatibility:** Script 0.63.0, then run `setup`. Older scripts and cached themes have no secondary color, so labels stay gray. `THEME_GENERATOR_VERSION` 7, `schema_version` 12.
- **Date:** 2026-12-07

## D-172 A loader covers the app while a new version downloads (UPDATE-02)
- **Context:** Owner: on reopening the app or an old tab, the small loader showed, then "about a second later it seems the whole app reloads" while editing. Every deploy is a new version. On return the app finds it (D-057), downloads it in the background and, since tapping isn't typing, reloads straight away by the D-055 rules, in the middle of the baker's work. Also, "wait for the next screen" still listened for `#` address changes, which stopped happening with clean addresses (D-136), so it never fired.
- **Decision:**
  - When a new version starts downloading and nothing has been typed, the full-screen bakery loader ("Getting the newest version…") covers the app until it reloads. Nothing can be started and lost. It shows only when there really is a new version, so a return with no update is not slowed down.
  - The cover lifts if the download fails or takes over 15 seconds; the D-055 rules then apply as before. The very first install (a first visit) never shows it.
  - The "next screen" rule now follows the router's page address instead of `#` changes.
- **2026-12-29 (PERF-01, D-243):** the cover now shows only in the admin. Customer pages are never covered (the storefront's own loader is no longer used for updates).
- **Date:** 2026-12-06

## D-171 A new good stays open after its first save; admin pages start at the top (GOODS-SAVE-02)
- **Context:** After saving a new good, the baker went back to the Goods list and had to find the good again to add its photo. Opening another admin page or view also kept the old scroll spot, so it could open halfway down.
- **Decision:**
  - Saving a new good or box opens it as its edit page (same tab, replacing the New page in history). The photo can be added straight away, and the next Save changes that good instead of adding another. Saving changes to an existing good still goes back to the list.
  - Every admin page or record change starts at the top. The phone's Back gesture and the browser's Back button keep their place.
  - **2026-12-08 correction (SCROLL-TABS-01):** tabs and filters within the same page must not reset scrolling. The reset follows only the page path and record `?id=`, not tab/filter query changes. Opening a different good, order or drop still starts at the top.
- **Date:** 2026-12-06

## D-170 Business details in the storefront footer (BRAND-DETAILS-01)
- **Context:** cottage food bakers often must, or want to, show a license or permit number, their LLC name, or a notice their state requires. There was nowhere to put it.
- **Decision:** one optional **License and business details** box under a new **Business details** heading at the bottom of **Settings > Brand**, saved with **Save brand** as the public Settings key `business_details` (up to 500 characters; line breaks kept). One free-text box rather than separate fields, because each state asks for different things. The storefront shows it in small, dimmed text in the footer, line by line, just above the © line; blank shows nothing. Invoices and emails are unchanged.
- **Compatibility:** script 0.77.0. Saving adds the Settings row; no `setup` needed. Brand sends `business_details` only when it changed, so Brand keeps saving on older scripts (which refuse the new key) until the box is filled in. Older storefront copies have no details, so the footer shows none.
- **Packages:** none.
- **Date:** 2026-12-08

## D-169 Admin reads run on the device from Firestore (FB-05)
- **Context:** every admin screen waited 2 to 4 seconds for the shop script. Firestore answers in well under half a second, and since FB-03 it holds a copy of every tab.
- **Decision:** the admin answers 15 reads on the device: categories, tags, FAQ, drops, messages, gallery, reviews, adjustments, blocked dates, goods, schedule, orders list, one order, the order editor's data and the orders report (`LOCAL_READ_ACTIONS` in `src/admin/local/localGate.ts`).
  - It runs the shop script's **own** read handlers in the browser against Firestore's tabs (`browserEnv` in `localReads.ts`), so the answers are the same; a test compares all 15 with the script's.
  - `snapshot.ts` reads `meta/changes` (one document) on each read and loads only the tabs whose change number moved, with the same "tab and pages read at the same save" check the script makes.
  - Every save, Settings, sign-in, Route, Calendar, recipe preview and update check still go to the script. Anything a handler needs that only the script has (Drive, mail, Settings, Sessions) throws `ScriptOnly`, and the script answers instead.
  - The device renews its Firebase pass at `securetoken.googleapis.com` and reads with `documents:batchGet` (`firebaseRenew` and `firestoreGet` in `client.ts`). It only tries when Firebase is set up and the shop listed this device for this sign-in (D-168). If Firebase refuses the renewal key, the device forgets its Firebase sign-in; if the rules refuse it, the shop is asked to list it again. Any other problem lets the script answer for the next minute. The app never shows a Firebase error.
  - The device code (`deviceReads`, 12 KB gzipped) loads only on a listed device.
- **Accepted risk (owner told):** edits made straight in the Sheet show in the admin only after the nightly 2 am copy, or the next save to that tab.
- **Keeping Chromagentic on Appearance only:** the script handlers import `theme.ts`. The engine-free parts (accent, tint, background and button settings checks, `THEME_GENERATOR_VERSION`) moved to `src/logic/colorInput.ts`; `theme.ts` re-exports them, so nothing else changes. In the site build only, `vite.config.ts` swaps `theme.ts` for `src/admin/local/themeStandIn.ts` when imported from `apps-script/src/`; its `buildShopTheme` throws `ScriptOnly`. The shop script's own bundle (esbuild) is unchanged. `colorInput.ts` may hold color literals like `theme.ts`.
- **Cost:** free. Each admin read costs 1 Firestore read, plus the documents of any changed tab, plus 1 rules read; well inside the free 50,000 a day.
- **Packages:** none. No script update.
- **Date:** 2026-12-08

## D-168 Each admin device signs in to Firebase on its own (FB-04)
- **Context:** FB-05 has the admin read the shop's tabs straight from Firestore, so Firestore needs to know which browsers are the owner's. The plan (Section 3.4) said to trade the Google sign-in for a Firebase one (`signInWithIdp`).
- **Change from the plan (owner to review):** the Google trade would need a fresh Google sign-in on every device, every time the Firebase pass lapsed, and wouldn't cover paired iPhones (they sign in with a code, not Google). Instead:
  - Each signed-in admin device makes its own **anonymous** Firebase sign-in over REST (`accounts:signUp` with the public Web API key) and keeps its ID and renewal key in `localStorage` (`bakedesk:firebase:{shopId}`, through `src/storage.ts`). Signing out clears it with the session token.
  - The device sends its Firebase ID to the new admin action `auth.device` (session required). The script lists it in the Firestore document `devices/main` as *Firebase ID → the session's token hash*. One ID per session; IDs whose session has ended are dropped on every change, so the list holds at most `MAX_SESSIONS` (6). Saves use Firestore's "only if unchanged" check and retry, like D-166.
  - `auth.logout` removes that session's device. The nightly `copyToFirestore` also drops devices whose session ended (for example after 30 days unused).
  - The device asks once per sign-in: it remembers the SHA-256 of the session token it was listed under. Devices already signed in are listed on their next app start, so nobody signs in again.
- **Why this is safe:** an anonymous Firebase sign-in on its own reads nothing. Only the shop script can add an ID to the list, and only for a caller with a live owner session, who could already read everything through the script. The script doesn't check the ID with Google for that reason. `devices/main` sits outside `shops/`, so no browser can read the list.
- **Rules:** the script installs them through the Firebase Rules API when `setup` or `authorize` runs (skipped when the live rules already match). This needs the new `firebase` permission and the `X-Goog-User-Project` header (D-165). The rules: anyone may `get` `storefront/current`; a signed-in Firebase user whose ID is a field of `devices/main` may read `shops/main/**`; nothing else, and no browser writes. FB-07 adds invoices and FB-08 adds writes.
- **Site setting:** new optional GitHub variable `FIREBASE_API_KEY`, checked against `AIza` + 35 characters before it goes in a URL. The admin may now call `identitytoolkit.googleapis.com` and (from FB-05) `securetoken.googleapis.com`; AGENTS.md lists them.
- **Cost:** free. Anonymous sign-ins are free and unlimited on the Spark plan; each listing is one Firestore read and one write; each rules check later costs one extra read of `devices/main` per request.
- **Packages:** none. Script 0.76.0; the owner runs `authorize` once and turns on Anonymous sign-in.
- **Date:** 2026-12-08

## D-167 The script keeps a Firestore copy of the tabs (FB-03)
- **Context:** before the admin can read from Firestore (FB-05), Firestore must hold the same tabs as the Sheet. The Sheet stays the main copy in Phase B.
- **Decision:** the script copies whole tabs, not single edits. Copying single edits would rely on row numbers that a hand edit in the Sheet could shift.
  - `Mirror.ts` wraps the Sheet `tabs` and notes every tab a run writes. When a save (`doPost`), the daily job or a recipe import ends, `Google.ts` copies those tabs while holding the script lock, so the Sheet can't change mid-copy.
  - `copyTabToFirestore` (FirestoreTabs.ts) rewrites a tab's pages in one all-or-nothing save, removes pages it no longer needs and raises the tab's change number. It keeps a fingerprint (SHA-256) of the copied tab, so an unchanged tab costs one read and no write. Normal saves drop the fingerprint.
  - A failed copy never fails the save. Its tabs go in the `firestore_copy_pending` script property, and the 10-minute `publishStorefront` job tries them again. `copyToFirestore` (editor, and nightly at 2 am in the shop's time zone) copies every tab, so hand edits arrive by morning. It also reads each copy back and compares it with the Sheet, which checks the real `commit` and `batchGet` calls on the owner's project.
  - Copied tabs: every tab in `TABS` except **Sessions** (private sign-in records) and **Log**. Report tabs aren't copied.
- **Where:** `shops/main` (`SHOP_DATA_PATH` in `src/logic/publishedMenu.ts`). The Firebase project already belongs to the one shop, so the path is fixed, and the browser can use the same constant in FB-05. Firestore rules stay as they are: nothing under `shops/` is readable or writable from a browser. The script writes with its own `datastore` access, which rules don't limit.
- **Cost:** each save adds one Sheet read of the changed tabs and one Firestore save of about pages + 2 writes. That is roughly a second on saves to a big tab, which Phase C removes. The free plan allows 20,000 writes a day; a busy bakery day stays in the hundreds. The nightly copy writes only changed tabs.
- **Packages and permissions:** none new. Script 0.75.0; the owner runs `setup` (adds the nightly job) and `copyToFirestore` once.
- **Date:** 2026-12-07

## D-166 How the shop's tabs are kept in Firestore (FB-02)
- **Context:** Phase B of the Firebase move needs the shop's tabs in Firestore, working exactly like the Sheet `tabs` in `Env.ts`, so every handler and test keeps working unchanged.
- **Decision:** `apps-script/src/FirestoreTabs.ts` gives a Firestore `tabs`. Under a shop path (for example `shops/{shopId}`):
  - `tabs/{Tab}` holds the header row, the list of pages, each page's row count and the tab's change number.
  - `tabs/{Tab}/pages/{id}` holds up to 400 rows (and under 900,000 bytes) as one JSON text of cell lists. Firestore can't keep lists inside lists, and one text field avoids an index entry per cell. A whole tab reads in two calls; a cell change rewrites one page.
  - `meta/changes` holds each tab's latest change number, for FB-06's one-read check.
- **Safe saves:** every save rewrites the tab document on the condition that no one saved it since it was read (D-165, check 5), in one all-or-nothing Firestore `commit` with the page changes. Saves to one tab therefore take turns, like the script lock. A save that loses tries again, up to 3 more times, then says "The shop is busy saving something else". Reads compare the tab document before and after reading pages and read again if it changed.
- **Cells:** stored exactly as given, as text. The apostrophe the script adds before `=`, `+`, `-` and `@` (formula guard) is kept; it only matters in the Sheet. Report cells starting with `=` stay text in Firestore.
- **Seams:** `FirestoreRest.ts` turns the documents into Firestore's REST format through an injected `send`, so neither file touches Google services. Tests use `memoryDocStore()` in `testEnv.ts`; one contract suite runs against both the Sheet stand-in and Firestore.
- **Not yet:** nothing uses it until FB-03 wires it into `Google.ts` (with an editor check against the real database, since the `commit` call itself is untested on the owner's project). Row numbers stay safe in Phase B because only the script saves, under its lock; FB-08 must find rows by ID before the browser saves too.
- **Packages:** none.
- **Date:** 2026-12-05

## D-165 Firebase checks before Phase B (FB-01)
- **Context:** before moving the admin's data to Firestore (plan Phases B and C), five unknowns had to be checked on the owner's real accounts.
- **Results (2026-12-05), all passed:**
  1. **Google sign-in trade:** the admin's Google ID token (client `909909443732-…`) trades for a Firebase sign-in with plain REST (`accounts:signInWithIdp`), giving the owner's verified email. Firestore accepts it and the key renews. Needs, in the Firebase console: Authentication on, Google enabled, and the client ID under **Safelist client IDs from external projects**.
  2. **Device sign-in:** anonymous sign-in (`accounts:signUp`) works with plain REST, is refused anything but the public menu under today's rules, and renews. It is plain `fetch`, so the Home Screen app behaves the same; confirmed on an iPhone in FB-04.
  3. **Handler size:** the shop script's read handlers bundled for the browser add about 22 KB gzipped, loaded only on admin screens, if the color engine stays out (`Settings.ts` and `Drops.ts` import the theme today; split them in FB-05). Without the split: 83 KB.
  4. **Rules from the script:** the script can read and install Firestore rules with the Firebase Rules API. It needs the `https://www.googleapis.com/auth/firebase` scope (the owner re-authorizes once) and the header `X-Goog-User-Project: <project ID>`, because the API isn't on in the script's own Google Cloud project.
  5. **Two writers:** a save with the `currentDocument.updateTime` condition is refused (400 `FAILED_PRECONDITION`) when someone saved first, and succeeds after re-reading. `currentDocument.exists=false` refuses a second create (409). This replaces the script lock for Firestore writes.
- **Setup:** the Firebase project has a web app registered; its public Web API key goes in a new site variable in FB-04 (with SETUP steps).
- **Packages:** none. The checks ran from a throwaway page and a throwaway Apps Script project, not the app.
- **Date:** 2026-12-05

## D-164 The storefront follows the published menu copy live (FB-00b)
- **Context:** Customers saw the baker's saves 6 to 36 seconds later: the admin's save list sends in about 3 s, then the storefront's 30-second check asks the shop script, which takes about 3 s more. A Firestore read takes 0.13 to 0.36 s. This is Phase A of the Firebase move (owner-approved plan, cards FB-00 to FB-11).
- **Decision (owner):** the storefront listens to the published copy (`storefront/current`, D-149) with the free `firebase` package (Apache-2.0), so a change shows in a second or two.
  - Only `src/api/publishedMenuLive.ts` may import `firebase` (lint enforced). It loads Firebase with dynamic imports after the page shows, so the first download is unchanged (checked by `check:budget`; storefront 240.9 of 260 KB). Firebase itself is about 180 KB gzipped, fetched in the background after the menu shows, and the service worker keeps it for offline use. It uses Firestore's memory cache only: nothing new is stored on the device.
  - Copies served from Firebase's memory are skipped; each server copy is checked with `storefrontDataSchema`. If the listener can't start or stops, the page reads the copy over REST every 10 seconds instead; once the listener works, the REST read runs once a minute as a safety net.
  - With a project ID set, the slow shop script check runs every 5 minutes instead of every 30 seconds (updates D-114). Without one, nothing changes.
  - The page shows whichever is newer: the shop script's answer (or the device copy) or the published copy, compared in the script's clock (`serverClockOffset`). This replaces "only live data after the script answers" (updates D-149). **Submit order** still waits for the script, which checks every order.
  - A shown published copy is saved as the device copy, dated by its publish time, so a newer copy still wins on the next visit.
- **Dates:** the date-based parts of the menu (today, which drops are open or coming soon, goods locked to drops) come from the script's clock when it publishes. The 10-minute republish timer (D-149) keeps them at most 10 minutes behind a change of day; the farmstand closing time is already compared on the device. No other change needed.
- **Package audit:** `npm audit` reports 4 high warnings through `@grpc/grpc-js`, which Firebase uses only when run on a server (Node). The browser build never loads it, so no override.
- **$0 check (D-065):** Spark plan, no payment method: 50,000 reads a day ([Firebase pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)). A listener costs 1 read to connect and 1 per change; the safety-net REST read adds at most 1 a minute per open page.
- **Owner step:** set the `FIREBASE_PROJECT_ID` GitHub variable (FB-00). Without it, the storefront works as before.
- **Date:** 2026-12-11

## D-163 Gallery captions over photos (SF-GALLERY-03)
- **Context:** The owner requested **Life at Annathan Farms** above **Gallery**, smaller sans-serif captions over the images, 80%-opaque white text and a black fade limited to the caption container. After the initial 25% fade was identified as too light over white photos, the owner asked us to choose an opacity that keeps the text readable.
- **Decision:** Use Source Sans 3 at the theme's small text size. Fade from transparent in the caption's top padding to 65%-opaque black, then keep that opacity behind every line of text. This passes the 4.5:1 text contrast minimum even over white photo pixels. Shared grid cells let long captions grow the image instead of clipping them.
- **Colors:** Add photo-only CSS variables using the generated default theme's high-contrast dark and light text colors (white and black). These fixed neutrals remain independent of the current accent, light/dark mode and increased-contrast switch. No hand-written color values, generator changes, runtime color engine or shop script update.

## D-162 Gallery photos do not have to be goods (SF-GALLERY-02)
- **Context:** The owner asked to show photos of the farm or farmstand, not just goods. This extends D-116's good-linked gallery.
- **Decision:** Keep the existing good photo choices and add a standalone upload with a required caption (up to 160 characters). Standalone photos have no good ID and remain visible regardless of changes to goods. Keep the existing 3-photo minimum, 6-photo maximum, ordering and removal controls.
- **Compatibility:** Script 0.74.0 and schema 14. Run `setup` before updating the deployment; it only adds the missing Gallery caption column. Existing good-linked rows are unchanged. Public replies keep the existing `goodName` field, using the caption for standalone photos, so older storefronts can display them too.
- **Safety:** Uploads remain admin-only, resized to JPEG in the browser, checked again by the script, and stored link-view and unlisted in the baker's existing Gallery folder. Captions are formula-protected on Sheet writes and escaped by React. No new package, service or permission.

## D-161 Storefront and invoice first-load budgets raised (BUDGET-02)
- **Context:** After the farmstand work the GitHub Pages build measured the invoice page at 210.0 KB, just over its 210 KB limit, and the storefront at 240.0 of 240 KB, so the site stopped deploying.
- **Decision:** The owner raised the limits ("I'm ok to increase limits, they're supposed to be suggestions anyway"): storefront 240 KB to 260 KB, invoice 210 KB to 230 KB. The admin limit stays at 240 KB. The check still runs and still fails a deploy that goes over.
- **Consequences:** about 20 KB of room on each public page again. Keep loading new screens lazily and keep admin-only code out of shared files.
- **Date:** 2026-12-05

## D-160 Bundle trims for the farmstand work (FS-02, FS-03)
- **Context:** The farmstand switch, the Farmstand section and the banner pushed the first-load sizes over budget (storefront 240 KB, invoice 210 KB).
- **Decision:**
  - The admin loads Mantine's modals provider only when a confirm dialog first opens.
  - Zod schemas that only some pages need go in their own shared "schemas" chunk.
  - The open/closed check and banner words (`src/logic/farmstandStatus.ts`) are split from the rest of the farmstand logic, so the storefront doesn't load the admin's list rules.
  - Tried and dropped: loading the review cards later. The bundler then moved React DOM into a new chunk and the invoice page went over (211.1 KB).
- **Result:** admin 213.2 / 240 KB, storefront 239.9 / 240 KB, invoice 210.0 / 210 KB. The storefront and invoice are at their limits; the next addition to either needs a trim first.
- **Date:** 2026-12-11

## D-159 One shop script version for the farmstand cards (FS-01 to VIS-01)
- **Context:** The plan gave FS-01, BANNER-02 and VIS-01 a script version each (0.73, 0.74, 0.75). The script parts were all built in FS-01.
- **Decision:** one script, 0.73.0, carries all of them, so the baker pastes and deploys once. No `setup` run: a new Settings row is added the first time it's saved, and blank rows read as their defaults.
- **Date:** 2026-12-11

## D-158 Visible sections (VIS-01)
- **Context:** The owner wanted to turn storefront sections on and off, both from one list and from each section's own page.
- **Decision:**
  - One public Settings row per section: `section_upcoming_drop_on`, `section_featured_on`, `section_menu_on`, `section_farmstand_on`, `section_about_on`, `section_gallery_on`, `section_policies_on`, `section_faq_on`. Reviews keeps `reviews_on` and the special request panel keeps `cta_on`. Blank counts as on, so existing shops look the same.
  - **Settings > Storefront content > Visible sections** lists all ten. The same switch, labelled **Show on storefront**, sits on each section's own page: Drops (coming soon drops), the Goods list (Featured items and Menu), the Farmstand tab, Brand > Our story (About), Reviews, and the Gallery, Policies, FAQ and special request parts of Storefront content.
  - The switches save at once (instant save) and update the saved settings on screen, so both places always agree. The **Save storefront details** button no longer sends `cta_on`, so it can't undo a switch flipped a moment earlier.
  - The script sends the list to the storefront (`shop.sections`); older scripts send none and everything shows.
  - The hero and footer always show. An open drop's goods always show, even with Menu off (keeps K6). Turning Reviews off still stops new reviews, as before.
- **Date:** 2026-12-11

## D-157 The farmstand banner replaces the News banner; open drops get a badge (BANNER-02)
- **Context:** The owner wanted the top strip only for the farmstand, a slightly taller strip, no banner the baker writes herself, and open drops marked in the hero instead of the strip.
- **Decision:**
  - The strip says "Farmstand is currently open!" or "Farmstand is closed, come back soon!". The whole strip is a button that scrolls to the Farmstand section. It can't be closed. It shows only when the Farmstand section shows.
  - The strip is about 8 px taller (`calc(xs + 0.25rem)` padding top and bottom).
  - An open drop's hero shows a **Now taking orders** badge. Drop colors now apply only while a drop is open; the strip no longer takes an upcoming drop's colors.
  - The News banner fields are gone from Storefront content and `src/logic/banner.ts` is deleted. Old `announcement_*` rows stay in the Sheet untouched; the script sends a blank announcement.
- **Owner approved:** the change to K4 in `docs/BAKER_MUST_KEEP.md`.
- **Date:** 2026-12-11

## D-156 The Farmstand tab and the top-bar switch (FS-02)
- **Context:** The farmstand is a second way of selling, beside drops, and the owner wanted to open and close it in one tap without it getting in the way.
- **Decision:**
  - **Farmstand** is its own main admin tab (six tabs on phones).
  - A **Farmstand switch** sits in the admin top bar: a labelled switch on wide screens, a small Open/Closed pill on phones. It saves at once.
  - The Farmstand tab holds the same Open/Close control, **Show on storefront**, **Usual closing time** (picked from a list), a location line, a small photo and the farmstand items with a status and optional count.
- **Date:** 2026-12-11

## D-155 Farmstand data lives in Settings; open is checked against the clock (FS-01)
- **Context:** The farmstand needs a short list of goods, an open/closed state that can't get stuck on "open", and no online buying (owner's choice: **Buy in person only**).
- **Decision:**
  - Settings rows, no new tab: `farmstand_goods_json` (good ID, status, optional count), `farmstand_open_until`, `farmstand_close_time` (default 18:00), `farmstand_location`, `farmstand_photo_file_id`, and the public `section_farmstand_on`.
  - Opening sets **Open until** to today's usual closing time in the shop's time zone (the script works it out). Closing clears it. The storefront and admin treat the farmstand as open only while the device clock is before that time, so a stale or cached copy never says "open" after closing time. No reminders are sent.
  - The storefront gets each item's photo, name and price from Goods, plus its status and count. Goods that are no longer Active with a set price are left out. Nothing can be ordered; each item shows **Buy in person only**.
  - The farmstand photo is shown small beside the section heading, so it never competes with the goods' photos. The section's floating icon is the building-store icon.
  - The section heading is **Farmstand**, with the eyebrow "First come, first served".
- **Security:** only the signed-in baker can change the farmstand. The public reply holds only what the storefront shows; the script checks every status, count and good ID it saves.
- **Date:** 2026-12-11

## D-154 Storefront bands always take turns (SF-C2-04)
- **Context:** Only the bands after the menu took turns. The top band (notices, Coming soon, Featured items) was always shaded, the menu and the special request panel were always plain, and the footer was always shaded. Hiding a section left two bands of the same color touching, with nothing setting them apart.
- **Decision (owner):** every band after the hero takes turns, the same way the section icons do (D-150). The first band after the plain hero is shaded (raised), the next plain, and so on through the menu, About, Reviews, Gallery, Policies, FAQ, the special request panel and the footer. Hidden sections drop out of the count.
- **Date:** 2026-12-09

## D-152 An SVG header logo in the baker's color (SF-HEADER-03)
- **Context:** The owner wanted to pick a light and a dark mode color for the header logo when it's an SVG. The app turns SVG logos into PNG before upload, and the storefront can't use raw SVG markup (only RecipePreview may set HTML).
- **Decision:**
  - On upload, the app draws the SVG a second time as a small see-through PNG (at most 96 px tall and 4 times as wide; 48 px tall if that's over 20,000 characters, otherwise none). The script saves it in the Sheet beside the logo's file ID (`logo_mask`, `header_logo_mask`, `header_logo_2_mask`).
  - The storefront uses that outline as a CSS mask filled with the picked color. It comes inside the storefront reply as a `data:` link, so nothing is fetched from Drive and no markup is added to the page. A Drive link as the mask was rejected: browsers fetch masks with cross-site rules we couldn't confirm Drive allows.
  - `header_logo_color` and `header_logo_color_dark` are separate; blank keeps the logo's own colors in that mode. The script sends the outline and color only when the picked logo has an outline and the color is valid.
  - The whole logo turns one color; a many-colored logo becomes a single-color silhouette.
- **Security:** only the signed-in baker can upload; the outline must be PNG base64 within 20,000 characters, and colors must be `#RRGGBB`. The logo is already public.
- **Compatibility:** Script 0.72.0, no `setup`. SVG logos uploaded earlier have no outline, so the color option shows only after adding them again. Older scripts send no outline, so the header shows the logo as before.
- **Date:** 2026-12-09

## D-151 The baker picks the hero icons, for the shop and for each drop (SF-HEROICONS-01)
- **Context:** The new arc of three faint icons behind the storefront hero (D-150) uses an apple, wheat and a carrot. The owner wanted the baker to choose them, and a drop to have its own, like a pumpkin for a fall drop.
- **Decision:**
  - A fixed list of 19 names (`HERO_ICON_NAMES` in `src/logic/heroIcons.ts`): apple, wheat, carrot, bread, baguette, cake, cookie, gingerbread man, egg, chef's hat, jack-o'-lantern, lemon, cherries, leaf, sprout, sun, heart, star and chicken. Saved as three comma-separated names, left to right.
  - Shop: a public setting `hero_icons` on **Settings > Storefront content > Top of your storefront** (three pickers: Left, Middle, Right). Blank means the usual apple, wheat and carrot; the screen saves blank when the baker picks those.
  - Drop: a new `hero_icons` column on **Drops**, set with **Use special hero icons for this drop** in the drop editor. Blank means the shop's own.
  - An open drop's hero uses the drop's icons, then the shop's, then the usual three (`shownHeroIcons`).
  - The script saves only three known names; anything else is refused ("pick three icons from the list."). The storefront ignores a bad value and shows the usual three.
  - The browser maps names to pictures in `src/components/heroIconGlyphs.ts`, shared by the storefront and the admin picker.
- **Security:** the setting and the column only hold names from the list; only the signed-in baker can save them.
- **Compatibility:** Script 0.69.0, then run `setup` (adds the Drops column). `schema_version` 13. Older scripts send no icons, so the storefront shows the usual three.
- **Date:** 2026-12-08

## D-150 A warmer storefront: label fonts, faint section icons and wheat separators (SF-C2-01)
- **Context:** The client found the storefront "too sterile". The owner compared three mockups and picked the "Quiet blend" (C2), taking its type from the farm-stand labels.
- **Decision (owner):**
  - **Type:** storefront shop name, good names and section headings (including the special request panel heading) use **Fraunces** (soft variable file, weight 600 for names and 500 for headings, `--bd-font-display`). Section labels (eyebrows) use **Parisienne** script in normal case, larger than before, in the secondary color or else the accent text color (`--bd-color-label-text`); this includes the hero eyebrow on the default hero and the drop hero. The small icon beside each label is gone (updates D-144). The admin keeps Caladea and Source Sans 3 (D-071); only storefront CSS classes use the new fonts.
  - **Section icons:** each shown section gets one large faint icon (9% opacity, 320 px, 200 px on phones) cropped by the page edge, taking turns left and right down the page whatever sections are hidden (`decorSides`). Coming soon cookie man, Featured heart, Menu chef hat, Our story book, Reviews message, Gallery photo, FAQ help circle, special request panel chicken. About 35% sits off-screen on wide screens and about 55% on phones (`vw` offsets).
  - **Separators:** a wheat icon in the accent (primary) color between two short double rules at the top of each content band, with the same space above and below it. Not in the hero, the footer or the error state.
  - **Hero arc:** three faint icons in an arc behind the hero words, cropped by the hero's bottom edge (D-151 lets the baker pick them). On phones the hero words get 48 px more space below so the arc shows.
  - Bands and the hero use `overflow: clip` on both sides so the decoration never makes the page scroll sideways.
  - All decoration is hidden from screen readers.
- **Packages:** `@fontsource-variable/fraunces` (the 62 KB soft Latin file only; the full one is 121 KB) and `@fontsource/parisienne` (Latin 400, 23 KB), both OFL-1.1 and free.
- **Date:** 2026-12-08

## D-149 A faster storefront: show a saved menu first, then check live (STORE-FAST-01)
- **Context:** Customers waited 5 to 10 s for the storefront. Measured on the live shop (2026-12-04): the site loads in about 0.16 s, but every shop script call takes about 3 s, even `ping`, which does nothing, and even with the 1-minute storefront cache. The time is Google starting the script, so a faster script can't fix it. The storefront showed nothing until that call ended. The device copy from D-024 was dropped on every site update (its key includes the build), so most customers never got it. Photos from Drive take about 0.6 s each (about 300 KB at 1,000 px) and load side by side after the menu, so they are not the main wait.
- **Decision (owner):** show a ready copy of the menu at once, then check the live shop script in the background (it already re-checks every 30 s, D-114). Sheets, Docs, Drive and the shop script stay the authority, and the script still checks every order.
  - **Copy on the device (done):** the storefront saves its menu under `storefront-copy:{shopId}`, kept across site updates for up to 7 days and checked against the current schema before use. A return visit shows it straight away. The general saved cache no longer holds the storefront.
  - **Send waits for live (done):** customers can browse and fill in the request form from the copy, but **Submit order** / **Place order** reads "Checking today’s menu…" and stays off until the live shop has answered (or failed, since the script rejects anything wrong). Goods no longer on the menu already drop out of the cart (`cartLines`).
  - **Published copy (done):** the shop script keeps one public document, `storefront/current`, in the baker's own Firebase project (Firestore): the same public data as `storefront.get`, as JSON text, plus `publishedAt`. The storefront reads it with plain REST (`fetchPublishedMenu` in `src/api/client.ts`, so no new package) from the one address `publishedMenuUrl` builds from a checked project ID, and checks it with `storefrontDataSchema`. Until the live shop answers, it shows the newer of the device copy and the published copy; after that, only live data. Any problem with the copy is ignored. *Update: D-164 keeps following the copy and shows whichever is newest, even after the live answer.*
  - **Publishing:** after any web request that clears the storefront cache (every admin save and `order.submit`), plus a 10-minute timer installed by `authorize`/`setup` when the `FIREBASE_PROJECT_ID` script property is set. It writes only when the menu's SHA-256 changed (saved in the `published_menu_hash` script property), and a failure is logged (`showProblems`) without failing the save. The cost is about 0.5 to 1 s added to saves and orders that change the menu.
  - **Settings:** the project ID is a script property (`FIREBASE_PROJECT_ID`) and a site GitHub variable of the same name, not a Sheet setting, so no `setup` run or schema change is needed. Without either, everything works as before.
- **Security:** the document holds only what `storefront.get` already gives anyone, with no customer data. Rules allow public `get` of that one document; nothing can be listed or written from a browser. The script writes with the owner's own Google sign-in (IAM), which skips the rules. The browser now calls one more address, `firestore.googleapis.com`, only for a validated project ID and without cookies.
- **$0 check (D-065):** Firestore on Firebase's Spark plan needs no payment method and allows 50,000 reads and 20,000 writes a day, enforced daily ([Firebase pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)). Use is 1 read per customer visit and 1 write per change, plus at most 144 timer checks a day that write only on change.
- **Spike (2026-12-04):** `checkFirestore` passed on the live shop once the shop's Google account was added as an Owner of the Firebase project. The first run gave 403 "Missing or insufficient permissions" because it wasn't a member; the setup guide covers this.
- **Switched on (FB-00, 2026-12-05):** the site's `FIREBASE_PROJECT_ID` variable is set to `bakedesk-374e2`. The published copy answers in 0.20 to 0.38 s, against about 3 s for the shop script.
- **Dropped:** starting the call from `index.html`, a GitHub Pages copy (owner: can't republish on every change), Cloudflare (a new outside account), moving off Apps Script.
- **Date:** 2026-12-04

## D-148 Custom icons drawn to match Tabler; a hen opens the bakery loader (ICON-01)
- **Context:** The owner wanted a chicken in the bakery loader. Tabler has no chicken, and future custom icons should look like Tabler's and follow the same settings.
- **Decision:**
  - Custom icons live in `src/components/icons/` and are built with Tabler's own `createReactComponent`, so `size`, `stroke`, `color`, `className` and the outline or filled style work exactly as on Tabler icons. Each has an outline and a filled version.
  - Rules for drawing them (24 grid, 2 px safe margin, stroke 2, round ends, paths only, filled traced on the outline's outer edge) are in the new `custom-icon` skill. A test checks each one against a Tabler icon and keeps it inside the margin.
  - The first is `IconChicken`: a hen in side view with comb, beak, tail and one leg. The loader now runs hen → carrot → wheat → egg → bread → cake (updates D-117 and D-123). With reduced motion it shows the hen.
- **Packages:** none.
- **Date:** 2026-12-04

## D-147 Background lightness and card contrast (APPEARANCE-BG-01)
- **Context:** The owner wanted the baker to choose how light the background is and how much the cards (raised) and pop-ups (floating) stand out from it.
- **Decision:** a **Background** section on **Settings > Appearance** with three sliders, saved as public settings that are blank when standard:
  - **Light mode background** `background_light`, 90 to 100 (standard 99): the page's lightness in percent.
  - **Dark mode background** `background_dark`, 10 to 25 (standard 15). Below 10 looks black and leaves no room for darker cards.
  - **Card contrast** `card_contrast`, 0 to 15 (standard 5, meaning a 1.05 step). Above 15, increased-contrast mode (which triples the steps) can't keep text readable.
  - `buildShopTheme` takes the levels as a 5th argument and passes them to Chromagentic's modes and surfaces. Text is still measured by the engine. Because the engine measures status colors (error, success, warning, info) against the page only, the theme nudges them to 4.5:1 on cards and pop-ups too, but only when the background isn't standard. A test checks every limit with four accents in all four modes.
  - The standard values give exactly the same theme as before, so `THEME_GENERATOR_VERSION` stays 7 and only changed backgrounds add a part to the theme cache key.
  - A drop with its own colors keeps the shop's background settings, and the drop editor's preview shows them.
- **Compatibility:** Script 0.66.0: paste and deploy, no `setup` (saving adds the Settings rows). With an older script, the save is refused.
- **Date:** 2026-12-07

## D-146 The shop logo on the hero cover photo (HERO-LOGO-01)
- **Context:** The owner wanted the shop logo to sit over the bottom edge of the storefront cover photo, in a shape they choose.
- **Decision:** a **Show your logo on your cover photo** switch in **Settings > Storefront content** (public setting `hero_logo_on`, off by default) with a **Logo shape** choice of Circle (default), Rounded square or Square (`hero_logo_shape`). The storefront shows the Brand logo centered on the photo's bottom edge, half hanging below it, only when the switch is on and the shop has both a logo and a cover photo. It has a shadow 4 px down with a 16 px blur. The shadow color is the theme's shadow color at 20% (close to black in light mode) because color literals aren't allowed outside the theme files. An open drop's own hero doesn't show it.
- **Compatibility:** Script 0.65.0: paste and deploy, no `setup` (saving adds the Settings rows). With an older script, the logo doesn't show.
- **Date:** 2026-12-07

## D-145 The baker writes the hero eyebrow (SF-EYEBROW-01)
- **Context:** The small line above the storefront headline always showed the shop name. The owner wanted to choose those words.
- **Decision:** a new **Eyebrow** field above **Headline** in **Settings > Storefront content**, saved as the public setting `hero_eyebrow` (up to 60 characters). When it's blank, the hero works as before: the shop name shows above a headline, and nothing shows when there is no headline. When it's set, it shows even without a headline (over the shop name). It keeps the accent color. A drop's own hero is unchanged.
- **Compatibility:** Script 0.64.0: paste and deploy, no `setup` (saving adds the Settings row; `setup` also adds it). With an older script, the storefront keeps showing the shop name.
- **Date:** 2026-12-07

## D-153 The Home Screen icon is drawn from the uploaded logo (BRAND-02)
- **Superseded:** D-205 removes runtime Home Screen icon generation at the owner's request. Uploaded logos still replace the tab icon.
- **Context:** The storefront pointed the iPhone Home Screen icon at the logo's Drive link. That link redirects to Google's image server, and the logo is a see-through PNG, so iPhone saved a blank icon.
- **Decision:** the browser loads the logo straight from Google's image server (`lh3.googleusercontent.com`, which allows pages to read it), draws it centered on a 180 px square in the default light background (the same size and margin as the built-in icon), and uses that PNG as the Home Screen icon. The tab icon still uses the Drive link. If drawing fails, the built-in icon from `brand/icon-source.png` stays.
- **Limits:** the installed-app icon on Android and desktop comes from the web app manifest, which is fixed when the site is built, so it stays the built-in round logo.
- **Date:** 2026-12-09

## D-173 Move the current shop by transferring ownership, not rebuilding it (ACCOUNT-MOVE-01)
- **Context:** the owner wants a new personal Google account to own the shop and send its email, without losing uploaded photos or data. The former owner and existing additional editor must retain sign-in and editing access.
- **Options:** start an empty shop; copy data/assets and rewrite IDs; transfer the existing Sheet, bound script and referenced files.
- **Decision (owner):** transfer only the current live shop, preserving object IDs, original records and the existing Firebase/sign-in projects. Do not merge old/test Sheets or rerun recipe imports. Add the new account to `admin_emails`, Google sign-in test users where applicable and existing Cloud/Firebase membership; explicitly retain old editors.
- **Email:** create a new web deployment under the new account, because existing deployment ownership does not transfer. Customers keep receiving their own emails; owner alerts use the new executing account, and the shop's contact email sets customer Reply-To.
- **Preservation gates:** inventory and back up first; transfer folder contents individually; verify old private Doc exports and new uploads into the existing folder tree under narrow `drive.file` access before switching `SHOP_URL`. Stop for a separately approved repair if app-level file access fails; do not broaden permissions or re-upload originals as a shortcut.
- **Jobs and calendar:** install scheduled jobs only under the new account after validation, removing old per-user jobs. Preserve the existing separate calendar and export; create the new owner's synced calendar without importing duplicate events or deleting history.
- **Consequences:** the old empty-shop instructions are replaced with a staged, non-destructive guide and rollback. No runtime/security policy, new package, paid service or domain change is required. Live ownership transfer, email headers, asset access and iPhone checks remain owner work; the documentation does not claim these checks passed.
- **Sources:** [Drive ownership](https://support.google.com/drive/answer/2494892), [bound scripts and triggers](https://developers.google.com/apps-script/guides/collaborating), [deployment ownership](https://developers.google.com/apps-script/concepts/deployments), [per-file app access](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).
- **Date:** 2026-12-07

## D-174 Test mode on the live site, opened by a secret link (TEST-01)
- **Decision:** no separate staging site or service. The live site has a hidden test mode, turned on by a secret link (`#/?test=CODE`) that works without sign-in on any phone. The code is a 32-character random value saved as the private `test_link_code` setting; making a new one stops the old link.
- **What test mode does:** shows drops marked Test (always open until pickup day or ended), takes requests even when storefront requests are off or the shop is paused, and skips the abuse limits. Every order made this way is saved with `is_test` TRUE.
- **Test orders:** real orders with real invoices, order pages and emails, each email starting with a Test order note. They are left out of stock, reports, prints, schedule counts, the calendar, reminders, auto-complete and the daily limit. **Delete test orders** removes them with their items and payments when the baker asks (her own test data only).
- **Going live:** turn off the drop's Test switch.
- **Where:** the Test link card is on the Drops screen (not Settings), next to the drops it is for.
- **Security:** the code is only returned to signed-in admins; the shop script checks it with a constant-time compare and refuses codes shorter than 24 characters. A wrong or old code just shows the normal storefront. The published storefront copy never includes test drops.
- **Known limit:** test orders still add the customer to the Customers tab.
- **Update (TEST-02, owner request):** the test code now stays in the address (`/?test=CODE`) so the baker can see she is on a test page; pages reached by a plain link, such as the request form, get it back. Anyone she shares a copied address with also gets test mode, so make a new test link if one is shared by mistake.
- **Date:** 2026-12-08

## D-175 Every new storefront order needs manual review (ORDER-REVIEW-01)
- **Owner approval:** "Yeah we need to change that rule. Drops still need a manual review by the admin just like any other order".
- **Decision:** remove D-074/D-082's drop auto-approval exception and update protected K1, K2 and K14. Real and test drop submissions now save `Request` in Orders and OrderItems, leaving both invoice timestamps blank. They belong in Requests, not Open.
- **Approval and payment:** reuse the existing admin-only **Send invoice** action. Until then the private order page shows an estimate without payment methods, payment notes or an amount due; it refuses **I sent payment** and does not send an invoice-view alert. Sending the invoice moves the order to Open with the drop's full amount due.
- **Copy:** drop checkout and cart explain review first; the confirmation says **View your order**. Owner alerts say **View the order** and ask the baker to review, not claim an invoice is ready.
- **Unchanged:** existing orders, payments, invoice tokens, files, drop pickup/quantity/stock checks, full-amount pricing and the current drop cancellation policy. No automatic customer email on submission (replaced by D-177), new service, package, permission or schema change.
- **Release:** script 0.78.2 plus the site update; redeploy the existing script URL. When coming from before 0.78.0, complete its Test mode setup separately. Retest with a fresh order; this is not a migration of older open orders.

## D-176 Optional Brand logo for email headings (EM-02)
- **Owner request:** emails can use one of the shop's logos instead of the text heading, with the shop name as alt text.
- **Decision:** one private `email_header_logo` setting: blank keeps the shop name (the existing default); `logo`, `header` and `header2` reuse the three files already uploaded in Brand. This is independent of the storefront header choice. Both customer emails and owner alerts use the shared builder and live preview.
- **Fallback:** a missing or invalid selected file shows the shop name, not another logo. Image alt text is the escaped shop name; subjects, plain text and the existing logo/contact footer are unchanged.
- **Rendering:** keep the logo's original colors and proportions, with a 96 px height limit and responsive width. No SVG masks, recoloring, dark-mode asset switching, uploads, file sharing or new network service. Actual blocked-image display varies by mail app.
- **Update:** EM-03 (D-181) makes the heading logo height and position adjustable; the other rules are unchanged.
- **Release:** script 0.79.0 and the site update. Saving adds the private setting; no required `setup`, schema migration or new permission. The global minimum script version stays unchanged, following the existing optional Emails feature's update workflow.
- **Date:** 2026-12-07

## D-177 Customers get an "Order request received" email (REQ-EMAIL-01)
- **Owner request:** "I need this email to send for any drop or normal (non drop) order request. Period." It must also work for test orders, sent to the email entered during the test order.
- **Decision:** after `order.submit` saves an order (request or drop, real or test), the shop script emails the customer **Order request received** with the day, items, estimated total (or "We’ll confirm the price"), a note that the invoice follows review and a **View your order** link. Test orders use the existing Test order note (D-174). This replaces D-175's "no automatic customer email on submission".
- **Safety:** sent through `emailCustomer`, so a bad address, Gmail's daily limit or a send error is logged and never undoes the order. No email address means no email. The owner alert is unchanged and is sent first. The link is left out when the shop's site address isn't saved yet.
- **Anonymous callers:** anyone can type any address on the public form, so the shop may email someone who didn't ask. The existing form limits cap this (honeypot, 3-second minimum, one request a minute per contact, 60 a day for the shop). The email includes only that order's own details, never other customers' data or the owner's address. Test orders skip the limits but need the secret test link.
- **Release:** script 0.80.0; no schema change, permission or new service.
- **Date:** 2026-12-07
- **Update:** D-178 adds a per-address daily cap.

## D-178 At most 4 request-received emails per address a day (REQ-EMAIL-02)
- **Owner request:** "Cap emails per address at 4 times per day… It's important we give users a confirmation that their request was received."
- **Decision:** the cap applies only to the email a stranger can trigger: **Order request received**. Before sending it, the script counts storefront orders (not test orders) with the same email, compared without case or spaces, created in the last 24 hours. If that count, including the new order, is over 4, the email is skipped and a Log row says why. The order is still saved and the owner alert still goes out.
- **Why not cap every customer email:** invoices, receipts, payment notes, updated invoices and reminders are only sent by the baker or the daily job, not by anonymous callers. Capping them would let a prankster block a real customer's invoice by sending requests in their name.
- **Why count Orders rows:** they are already the record of who asked when, so no new counter, setting or storage is needed, and it can't drift.
- **Release:** script 0.81.0; no schema change, permission or new service.
- **Date:** 2026-12-07

## D-179 Cash on the order page and the storefront header there (PAY-CASH-01, INV-HEADER-01)
- **Owner request:** customers landing on the order page saw only "I sent payment" with no ways to pay, and the page should carry the storefront's header logo and shop-name setting.
- **Finding:** link methods (Venmo, Cash App, PayPal, Zelle) already show when their Settings are filled in; the shop's were blank. Cash had no setting at all.
- **Decision:** add a private `cash_note` Setting (200 characters, edited in **Settings > Payment methods**). The invoice reply sends it as `cashNote` only when the invoice is sent and money is due, like the other methods; the page shows it under **Cash**. The order page header reuses the storefront's header-logo rules through the shared `ShopBrand` component and `shopHeader()` in `src/logic/headerLogo.ts`, so both pages always match.
- **Anonymous callers:** the invoice reply gains only public brand fields the storefront already shows and the baker's own cash wording; nothing about other customers or the owner.
- **Release:** script 0.82.0 and a site update; new Setting added on save, no permission or new service.
- **Date:** 2026-12-07

## D-180 Shared customer search and filter pickers (SF-FILTER-01)
- **Owner request:** replace Menu's chip-button filters with category/tag multi-selects, then reuse the completed pattern in Farmstand in the same change.
- **Decision:** names and descriptions supply name/flavor search; ingredient arrays never do. There is no separate flavor field. A word written in a description still matches even if it is also an ingredient.
- **Update:** SF-FILTER-02 (D-182) makes the category picker single-choice, removes the tags picker and adds tag names to search.
- **Matching:** any selected category AND any selected tag, plus every search word; an empty picker adds no restriction. This replaces BK-08/D-089's one-category/all-selected-tags behavior. Case/accent-insensitive search is retained.
- **Choices:** derive them separately from each section's top-level visible goods before search/filtering, in the baker's order. Visible sold-out/coming-soon goods still contribute choices. Menu uses the open drop's goods while a drop is open. Do not offer unused categories/tags or tags used only inside a box.
- **Presentation:** a shared Mantine search row with labeled Categories/Tags multi-selects on larger screens. On phones, keep search beside one 44 px filter-icon button with a selection count; it opens both pickers in a focus-managed popover. Changes apply immediately; clear controls and result/empty messages remain.
- **Load size:** load Mantine's option menus on the first picker interaction, not with the storefront. Before interaction, desktop pickers show their labels and current selections using Mantine input buttons with combobox semantics. Clicking or using Enter/Space/Arrow down loads and opens the requested multi-select; the phone filter button loads its popover on demand with a loading indicator. Search works without loading these menus. Keep the 260 KB storefront budget unchanged.
- **Navigation:** Menu keeps `category` (now repeatable), `tag` and `q`; Farmstand uses `standCategory`, `standTag` and `standQ`, avoiding the existing `farmstand=1` view-only marker. Updating/clearing one section preserves the other's parameters and unrelated link parameters.
- **Unchanged:** gallery/availability rules, Featured, ordering, Farmstand stock/status notes and view-only details. Existing public metadata is sufficient; no script release, schema change, package or service.
- **Date:** 2026-12-07

## D-182 One category and tag search (SF-FILTER-02)
- **Owner request:** the category picker picks one category only; remove the tags picker and let search look at titles, descriptions and tags.
- **Decision:** Menu and Farmstand each have one clearable **Category** select (placeholder "All categories"). Search matches every word against the good's name, description and its tag names, still never ingredient lists. This replaces D-180's multi-select matching and tags picker; the rest of D-180 (lazy loading, phone popover, scoped choices, independent page address) stands.
- **Page address:** `category` / `standCategory` hold one value; the old `tag` / `standTag` parameters are ignored and removed on the next change. Old links with several categories use the first.
- **Unchanged:** no script release, schema change, package or service.
- **Simplification (SF-FILTER-03):** the owner wants a plain category list, not a custom filter interface. Use one Mantine `NativeSelect` beside search on phones and larger screens, with **All categories** and category names only. Remove the lazy picker module, phone filter button, popover and associated state. This supersedes D-180's loading and phone presentation rules; search, scoped choices and independent page addresses remain unchanged.
- **Date:** 2026-12-07

## D-181 Email heading logo height and position (EM-03)
- **Owner request:** resize the email logo and choose between centered and its current left position.
- **Decision:** show a labeled number input for Logo height (pixels), whole numbers 32 to 192, and Left / Center radio choices when a heading logo is selected. Defaults remain 96 and Left. Store them as private `email_header_logo_height` and `email_header_logo_align` Settings. The form preview and every outgoing email share the same builder.
- **Rendering:** specify the height in HTML and inline CSS, with automatic width, a responsive width limit and contain sizing to preserve proportions. Use both the header cell's alignment and image margins for centering; keep body text, text-heading fallbacks and the 64 px footer logo unchanged. No logo upload, recoloring, dark-mode asset or file-sharing changes.
- **Validation:** the number input and server use the same height schema. Invalid saves are refused; missing or unreadable Sheet values use 96 and Left. Selecting Shop name leaves saved logo-layout settings untouched.
- **Release:** script 0.83.0 plus the site update. Saving adds the two settings; no required setup, tab/column migration, permission, service or package. Existing optional feature update workflow and global minimum script version remain unchanged.
- **Date:** 2026-12-07

## D-183 Shadows Into Light Two for storefront eyebrows (SF-FONT-01)
- **Owner request:** replace the storefront eyebrow font with **Shadows Into Light Two**.
- **Decision:** replace Parisienne only on the shared storefront eyebrow class, including the shop hero and section labels. Keep Fraunces headings, Source Sans 3 body text, existing sizes, colors and responsive layout unchanged. The drop's **Now taking orders** badge stays a badge, not an eyebrow.
- **Delivery:** self-host Google's unmodified Latin regular-400 WOFF2 file (15,832 bytes) under `public/fonts/shadows-into-light-two/`, alongside its copyright notice and SIL Open Font License. Keep `font-display: swap`; the existing service worker precaches WOFF2 files for offline use. Remove the unused Parisienne package. No new package, runtime Google request, paid service or script update.
- **Why a local asset:** package approval was unavailable; a bundled font file meets the request without adding an unapproved dependency. This replaces D-150's eyebrow font choice, not its heading font or decoration.
- **Free-use sources:** [Google's font stylesheet](https://fonts.googleapis.com/css2?family=Shadows+Into+Light+Two:wght@400&display=swap) supplies the regular font; [Google Fonts' license](https://github.com/google/fonts/blob/main/ofl/shadowsintolighttwo/OFL.txt) explicitly permits free embedding and redistribution with the license retained.
- **Date:** 2026-12-07

## D-184 Payment first, with manual full-payment verification (PAY-WORKFLOW-01)
- **Owner approval:** replace review-before-invoice for regular, drop, test and manual orders. This explicitly supersedes D-175 and protected K1/K2/K14, and tightens K11. Farmstand and the existing outside-drop ordering switch stay unchanged.
- **Decision:** known positive totals offer Pay now immediately, without Pay Later. Orders remain Requests until actual Payments cover the full server-calculated total; claims, invoice issuance and cached amount/status cells do not count. Partial, zero and unpriced work never becomes Open automatically. Only fully paid work enters production reports, calendars, delivery routes, pickup reminders or completion. Preserve Complete/Canceled history and legacy deposit data; no bulk status/data rewrite.
- **Policy:** whole-number payment days 0–365, default 3. Save the deadline per order, inclusive through the end of that day in the shop timezone. Later policy/pickup changes do not move it; an explicit deadline edit resets its reminder/alert stamps. Old blanks stay blank until assigned by the baker. New checkout closes after the deadline, including drops, without claiming stock is sold out.
- **Follow-up:** one customer reminder the day before the saved deadline, retryable through the due day after failure/quota exhaustion; pickup reminders require full payment. Overdue warnings appear on admin reads and stay despite claims/partial payments. The daily job emails the owner once successfully for each deadline. Cancellation is manual: check the receiving account, then record money or cancel. Unpaid stock stays reserved until cancellation.
- **Customer copy:** “Payment must be received by [date]. Unpaid orders will be canceled and cannot be fulfilled.” This is a policy, not a promise of timed automatic cancellation.
- **Provider investigation:** no supported, reliably fee-free automatic confirmation path was established for the current payment-link workflow. PayPal's [merchant pricing](https://www.paypal.com/us/business/paypal-business-fees) and [published fee document](https://www.paypalobjects.com/marketing/ua/OA/paypal-business-fees/en-US-062926.pdf) list commercial transaction fees; [webhooks](https://developer.paypal.com/api/webhooks/overview/) concern associated app transactions, not a universal payment-link receipt feed. [Venmo business-profile help](https://help.venmo.com/cs/articles/business-profile-transaction-fees-vhel221) lists seller fees. [Zelle](https://www.zelle.com/business) requires an eligible bank; [fees depend on the bank](https://www.zelle.com/faq/im-small-business-using-zelle). Keep existing methods and manual checking; add no processor, webhook, inbox/bank access, service, package or fee.
- **Evidence limits:** PayPal direct fetches were blocked or incomplete; official indexed results supplied its pricing/webhook findings. Venmo/Zelle guidance was read directly. No receiving account, bank or live transaction was inspected. Existing methods are not promised fee-free, and commercial sales must not be reclassified as friends-and-family to avoid fees.
- **Compatibility and release:** script/minimum 0.84.0, additive schema 16. Existing private links remain valid. New Sheet report formulas aggregate Payments and exclude unpaid/test work; setup preserves customized old report tabs. Use the app's Print Center until the owner explicitly preserves and regenerates old report tabs. Coordinate the script/site release while ordering is paused; no live changes or publishing were authorized in this task.

## D-185 Checkout leads to payment, not an order confirmation (PAY-CHECKOUT-01)
- **Timing superseded:** D-187 moves the dialog to the order screen immediately on button press; payment safety and invoice clarity below remain unchanged.
- **Context:** the owner's screenshots showed that **Order sent**, thank-you copy and an **Order received** badge looked finished even though payment was still due. The invoice also put payment below pickup and the item list. This obscured the baker's requirement to receive full payment before fulfillment.
- **Decision:** known positive estimates use **Place order and pay**. After successful submission, replace checkout with the private invoice and automatically open **Payment required** using its server-returned amount, saved deadline and existing payment options. The prompt says the order will not be fulfilled until full payment is received and verified. **View invoice** is a quiet dismissal, not Pay Later or an acceptance of unpaid fulfillment.
- **Approach:** show payment choices after the order exists, rather than in a pre-submit dialog: this gives every payment its real order reference and authoritative amount, and avoids collecting money for a rejected submission. The private token stays in the URL fragment; a browser-history flag requests the prompt without adding a public query parameter or API write.
- **Persistent clarity:** payment comes before pickup/delivery and items, including on saved-link visits. Unpaid issued work says **Payment required** instead of **Order received** or a legacy **Confirmed** label. Claims remain **Payment reported - awaiting verification**. Provider links and dismissal never call payment-write or claim actions.
- **Guards:** no fresh-payment prompt for canceled, Complete, overdue, unissued, unpriced/zero, already-reported or offline work. Saved links remain usable without the checkout prompt. Existing error recovery, configured cash instructions, reminders/deadlines, manual verification and paid-only production remain unchanged.
- **Load size:** load the payment sheet only for checkout. Direct invoice links do not download its dialog dependencies; the unchanged 230 KB invoice first-load limit still applies.
- **Release:** site-only follow-up on script 0.84.0; no package, service, fee, schema, permission or Google deployment change. Browser/device payment-app checks remain owner work.
- **Date:** 2026-12-07

## D-187 Open the payment dialog before backend preparation (PAY-CHECKOUT-02)
- **Context:** waiting for order submission, navigating, then loading the invoice delayed the payment prompt. The owner requested immediate feedback on the order screen while preparation continues in the background.
- **Decision:** mount the existing payment dialog with checkout and open it on **Place order and pay**, before either network response. Initially label the amount as estimated; fill the same dialog with the accepted order's amount and validated invoice payment instructions.
- **Payment safety:** links still require the real order reference and authoritative amount. They cannot safely collect money for a submission rejected for stock, dates or price. No payment/deadline/verification rules or provider integrations change.
- **Background preparation:** use the existing `order.submit` and `invoice.get` actions. Fetch the invoice and load its page code in the background; share its query/cache and existing payment controls. **View invoice** opens the prepared page without another initial fetch or payment prompt. This changes when feedback appears, not the shop script's execution time.
- **Recovery:** a failed submission closes the prompt and preserves typed values/cart. A failed invoice read offers retry without placing the saved order again. Closing during preparation does not cancel, resubmit or automatically reopen the prompt. Already-paid, canceled, Complete, overdue, unpriced/zero, unissued, claimed and offline work receives no fresh payment links.
- **Release:** site-only; no script update, schema, service, package, permission or publishing action.

## D-188 Customer emails send in the background (SYNC-02)
- **Context:** confirming a payment with **Email a receipt** ticked kept the drawer's button spinning until the shop script had saved the payment, sent the email and updated the calendar. **Send invoice** and **Payment hasn't arrived** waited the same way. The owner asked to keep moving around the admin while this finishes.
- **Decision:** these three actions go on the save list (updates D-134). The order changes on screen at once and the notice says "The email to the customer is on its way." They also work offline and are sent when the device is back online.
- **Email problems only:** a change on the list can carry what it emails, such as "a receipt for order 1001". When the script answers that the email didn't go out (no address, Gmail's daily limit, or a send failure), a warning pop-up stays until the baker closes it. Sent or turned-off emails show nothing more.
- **No double emails:** script 0.85.0 adds the conflict check to `orders.sendInvoice` and `orders.paymentNotReceived` (`orders.addPayment` already had it). If the answer is lost and the list tries again, the order's newer `updated_at` makes the script refuse the retry, so the customer gets one email. The refused retry shows under **Didn't save**, and the reload shows the order as saved. Older scripts ignore the check, so a retry after a lost answer could email twice; update the script.
- **Customer side:** only **I sent payment > Let them know** changes. The invoice shows "Payment reported - awaiting verification" at once. The request uses the browser's `keepalive`, so it finishes even if the customer closes the page. If the shop refuses it, the form comes back with the message and the typed note. The shop's "we already got your note" counts as sent. Other customer buttons still wait.
- **Risk:** `keepalive` with Google's redirect is untested on iPhone. If Safari reports an error after the note actually saved, the customer sees the form again; tapping again gets "we already got your note", which now counts as sent. Fallback: drop `keepalive`.
- **Release:** script 0.85.0: paste and deploy, no `setup`. `MIN_SCRIPT_VERSION` stays 0.84.0. No package, service, schema or permission change.
- **Date:** 2026-12-08

## D-189 Send payment details with the order (PAY-CHECKOUT-03)
- **Context:** after **Place order and pay**, the customer's invoice email arrived and the checkout showed the saved order about 4 seconds before the dialog showed payment options. Checkout waited for a second shop-script call (`invoice.get`) and for the invoice page code. That call also counted as the customer opening the invoice, so the baker could get a false "opened the invoice" alert.
- **Decision:** `order.submit` adds the saved order's invoice data (the same `invoiceDataSchema` as `invoice.get`) to its reply for priced orders. Checkout uses it straight away and puts it in the invoice cache, so **View invoice** needs no call either. The invoice page code preloads separately and never holds back payment options. If building the details fails after saving, the script logs it and leaves them out; the order is never refused for it.
- **Older scripts:** with no details in the reply, checkout falls back to `invoice.get` with `checkout: true`, which skips the first-view stamp, Log line and owner alert. `MIN_SCRIPT_VERSION` doesn't change.
- **Loader:** while waiting, the dialog shows the animated `BakeryLoader` (a compact size for dialogs) instead of skeletons. Its words name only steps the browser can see: "Saving your order and writing up your invoice…" during submission, and "Your order is in! Getting your payment options ready…" only during the older-script fallback. No timed or invented steps, so it never claims an email went out.
- **Payment safety:** unchanged. Links still need the accepted order's validated invoice; the same paid, canceled, Complete, overdue, unissued, claimed and offline guards apply.
- **Release:** script 0.87.0: paste and deploy a new version, no `setup`. No package, service, schema or permission change.
- **Date:** 2026-12-07

## D-190 The admin is built around drops (NAV-DROPS-01)
- **Context:** customers can order only during a drop, and the baker never prints or plans across two drops. Orders, Schedule and Print as separate tabs made the baker pick dates and filters that a drop already answers.
- **Decision:** the tabs are **Drops**, **Farmstand**, **Goods**, **Inbox** and **Settings**. Each drop has a page (`#/admin/drop?id=`) with **Orders**, **Bake & print** and **Details** tabs. `/admin` opens the current drop (open now, or closed with pickup still to come), else the next one, else the Drops list. The Drops list adds **Find an order** across every drop and an **Orders without a drop** list for older orders.
- **Orders:** `orders.list` and `reports.orders` take a `dropId` (or `null` for orders without one); the list and editor carry each order's `dropId`. Every new order picks a current or upcoming drop; the pickup day fills an empty due date. Drop limits still don't apply to orders the baker adds.
- **Moved:** pause and blocked days go to Settings › Ordering rules. The month calendar is removed; the delivery route moves to a drop's Bake & print tab. Messages and Reviews share the Inbox tab, which counts unanswered messages; the Drops tab counts requests waiting in every drop.
- **Old links:** `#/admin/orders`, `#/admin/schedule…`, `#/admin/print`, `#/admin/messages` and `#/admin/reviews` redirect to their new places, so emails and bookmarks keep working.
- **Release:** script 0.86.0 adds the `dropId` filters; `MIN_SCRIPT_VERSION` is 0.86.0. Paste and deploy a new version, no `setup`. No package, service, schema or permission change.
- **Budget:** the admin first load is measured as the shell, the landing route and the drop page (236.7 / 240 KB). The drop's Orders list and Details editor load just after, as the Orders list did before (D-037).
- **Date:** 2026-12-08

## D-191 Reliable app updates on mobile and in open tabs (UPDATE-03)
- **Context:** refreshing can still return the old app because the service worker serves the cached index for both storefront and admin. The code explicitly checked only on `visibilitychange` and every hour; it missed browser page restores (`pageshow`), focus and reconnect. The plugin attaches its reload listener only after a waiting-worker notification, so a tab can miss a worker activated by another tab. These are verified code gaps, not a reproduced failure on the owner's device.
- **Hosting check:** the live domain's index and `sw.js` both returned `Cache-Control: max-age=600` on 2026-12-07. This is a separate HTTP cache from the service worker's offline cache. The default registration policy fetches the main worker from the network; imported Workbox code already has a content-hashed URL. Do not add query-string cache busting, unregister workers, clear sign-in/cart storage, or replace offline navigation with network-only loading.
- **Decision:** keep the prompt-mode worker and D-055's safe reload rules. Explicitly check after registration and on visible page restore, focus, reconnect and every visible minute. Observe native controller changes as well as the plugin reload callback, and route both through the typing guard. Compare the controller again on page restore and visibility changes, because the browser can freeze a page while another tab updates. Ignore first installation and duplicate controller notifications; remove listeners on unmount.
- **Consequences:** applies once at the app root to storefront, invoice and admin, in browser tabs and installed apps, without any device-specific detection. A device cannot update while offline or suspended, and a check cannot see a deployment the host has not started serving. Typed work still defers a reload until backgrounding or leaving the screen, as previously approved. One small worker check per visible minute replaces hourly checks; no new service, package, script deployment or permission.
- **First rollout:** devices on old app code still use the old checks until they receive this release. After publishing, finish edits and use **Settings > Check for updates**, or fully close and reopen the site/app while online. Do not promise that one ordinary refresh can bypass an old worker.
- **2026-12-29 (PERF-01, D-243), with the owner's OK:** customer page loads now come from the network, with the kept page only when offline (or the network fails). Admin addresses still open from the kept page, so the installed admin opens offline as before. Customer pages no longer reload for an update.
- **Sources:** [MDN: page restores and mobile frozen pages](https://developer.mozilla.org/en-US/docs/Web/API/Window/pageshow_event), [MDN: worker registration and HTTP cache policy](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register). Reviewed the installed `vite-plugin-pwa` and Workbox runtime against the published worker.
- **Date:** 2026-12-07

## D-192 Add-ons for goods and boxes (ADDON-01)
- **Context:** the baker wants extras, like a Gift box, that customers can add to a specific good or box for an extra charge, but that are never sold on their own.
- **Decision:** an add-on is a Goods row with `kind = addon`, made on the Goods screen's new **Add-ons** tab. The shop script always saves it with `sellable` and `featured` off. Each good or box picks its **Add-on options** (`addon_ids`, at most 10, in order). In the good panel, customers tick add-ons; each costs its own fixed price × the good's quantity. Order lines store add-ons as their own OrderItems rows with `addon_for` set to the parent's `line_no`, so receipts, invoices, emails, the order screens and the Open Orders sheet list them just under their good as `+ 3 × Gift box`, and the Bake List gives them their own rows.
- **Owner choices:** quantity follows the good; price is fixed and $0 shows as **Free**; status is Active, Hidden (no longer offered, but kept on old orders) or Archived; stock works as for goods, and a sold-out add-on shows greyed out with **Sold out** and sends the sold-out alert; drop goods offer their add-ons; tags show as small labels; the baker can add or remove a line's add-ons in the order editor.
- **Authority:** `order.submit` and `orders.save` recompute everything. A new add-on must be offered on that good, Active and in stock; otherwise `CONFLICT` with a plain reason. Add-ons already on an order are kept when the baker edits it, even if since hidden or removed from the good. Prices never come from the browser.
- **Storefront:** add-ons are outside "every good stays on the page" (K6, K7, K15): they never appear on the Menu, in Featured, in drops, on the Farmstand, in the Gallery or inside box contents. The cart count counts goods only; the total includes add-ons. Carts saved before this read as having no add-ons, and add-ons a good stops offering are dropped before sending.
- **Release:** script 0.88.0, `SCHEMA_VERSION` 17, `MIN_SCRIPT_VERSION` 0.88.0. Paste, run `setup` once for the new columns, deploy a new version. No package, service or permission change. Storefront stays within budget (247.7 / 260 KB).
- **Date:** 2026-12-08

## D-193 Always included free-gift add-ons (ADDON-02)
- **Context:** the baker gives a free ornament with a box. It isn't food, so it belongs as an add-on, but customers shouldn't be able to tick or untick it.
- **Decision:** an add-on can be **Always included (free gift)** (Goods column `addon_included`). The setting belongs to the add-on, so it is a gift on every good that offers it. The shop script saves and reads it at $0 whatever the price cell says. On `order.submit` the script adds it to every line of a good that offers it, whether or not the browser sent it; if it has run out, it is left off quietly instead of refusing the order. Stock still counts down as for other add-ons.
- **Storefront:** the good panel shows it with a gift icon as "Free gift: Ornament · Included with every one you order, on us." with no tick box; a sold-out gift is hidden. The cart and checkout list it under its good as "+ Ornament · Free gift". Receipts, invoices, emails and prints show it as a $0 add-on line (**Free**), as before.
- **Look (ADDON-03, owner request):** add-ons in the good panel are drawn like **In this box** rows (photo, name, tap for a look-only preview) set in behind a **+**. A free gift sits under an **Add-on** heading with a **Free** label instead of the gift note; optional add-ons keep a tick box beside the row. On a box, add-ons come right after its contents and **Ingredients** moves below the note.
- **Admin:** a switch on the add-on's Price section hides the price; its Add-ons card says "Free gift, always included". The order editor is unchanged: the baker adds or removes it by hand there.
- **Release:** script 0.89.0, `SCHEMA_VERSION` 18, `MIN_SCRIPT_VERSION` 0.89.0. Paste, run `setup` once for the new Goods column, deploy a new version. No package, service or permission change.
- **Date:** 2026-12-08

## D-194 Customer item notes are off unless enabled for a good (GOOD-NOTES-01)
- **Context:** the owner sells most goods as described and wants only selected goods to accept a customer note.
- **Decision:** add **Allow customer notes** to each good or box's Sale settings. Save it as `allow_customer_notes` on Goods; blank, missing in an older API reply and `FALSE` all mean off. New goods default off. Add-ons cannot accept their own notes. The public menu sends only this boolean, not any private notes.
- **Authority:** `order.submit` checks the current saved setting under the existing lock, including drop orders. A nonempty item note for a good without permission is refused with `CONFLICT`, asking the customer to remove and re-add it without the note. The site hides the field unless explicitly enabled and never submits a hidden good-panel note. Existing order notes, order-level notes, form questions and inspiration photos are unchanged.
- **Release:** script 0.90.0, `SCHEMA_VERSION` 19, `MIN_SCRIPT_VERSION` 0.90.0. Run `setup` once to add the column without rewriting existing goods, then redeploy the script at the same URL. No package, service or permission change.
- **Date:** 2026-12-08

## D-195 Delete a drop, and keep past drops on their own tab (DROP-DELETE-01)
- **Context:** the owner makes drops to test or that get called off, and had no way to remove them. Past drops crowded the top of the Drops list.
- **Decision:** a saved drop's Details tab has **Delete drop**, with a confirm. The new admin action `drops.delete` removes the Drops row. It refuses (`CONFLICT`) while the drop has any real order that isn't Canceled, telling the baker to cancel those orders or end the drop instead. The drop's test orders are deleted with their items and payments; its canceled real orders stay and move to **Orders without a drop** (`drop_id` cleared) so their history remains. Its photo goes to the Drive trash. Calendar sync runs after it so the drop's events go away.
- **Drops list:** **Current & upcoming** shows first; **Past** (pickup day gone by) is a second tab, kept in the address as `?show=past`.
- **Release:** script 0.91.0 or later, `MIN_SCRIPT_VERSION` 0.91.0. No Sheet column, package, service or permission change. Redeploy the script at the same URL.
- **Date:** 2026-12-08

## D-196 A short special-request form (SF-SPECIAL-01)
- **Context:** the special-request button only jumped to Contact. The owner wants customers to leave their name, email, optional phone and what they are looking for without waiting on the form.
- **Decision:** open an on-demand bottom sheet, centered as a dialog on larger screens. Submit immediately shows the existing compact animated bakery loader with **Sending your request…**. After the shop confirms the saved message, show **Request sent** and **Your request has been sent. The baker will get back to you shortly.** Use the existing `message.send` action with no linked good, Messages inbox and configured owner email alert.
- **Owner choices:** name, valid email and request text are required; phone is optional. Closing/reopening the dialog retains draft and submission state while the storefront remains mounted. Customers can keep browsing that page; completion does not reopen a dismissed dialog. The panel appears whenever its saved switch is on, even without social links; custom wording and Contact stay unchanged.
- **Reliability:** prevent duplicate in-flight sends and automatic mutation retries. Errors preserve fields for a deliberate retry; offline submission is disabled. Success means the shop accepted the message, not that an email alert was delivered. Leaving the page, reloads or mobile suspension can interrupt sending; no durable write queue or guaranteed delivery after closing the app is added.
- **Privacy and compatibility:** keep the existing field caps, hidden honeypot, minimum fill time, locked writes, formula escaping and message rate limits (one per contact per minute, 30 per shop per day). Email is required only in this new form; existing phone-only Message to order remains available. No new service, package, permissions, Sheet change or shop-script update.
- **Date:** 2026-12-08

## D-197 Up to six photos per catalog item (GOOD-PHOTOS-01)
- **Context:** goods, boxes and add-ons need more than one photo in their storefront details.
- **Owner choices:** up to six photos including the cover; add, remove and reorder, with the first photo as cover. Removing detaches the photo but keeps its file and existing link sharing in Drive. No autoplay or thumbnail strip.
- **Presentation:** a shared 4:3 gallery in the existing good panel and box-item/add-on previews. Native horizontal scroll snapping with existing Mantine controls supplies swipe, arrows, position dots and keyboard access. One photo has no controls; no photos keeps the item's stand-in. Cards and small rows remain cover-only.
- **Dependencies:** Mantine Carousel exists but requires `@mantine/carousel`, `embla-carousel` and `embla-carousel-react` ([official installation](https://mantine.dev/x/carousel/)). The owner chose no new packages; this small gallery uses existing Mantine parts.
- **Storage and authority:** one additive Goods `images_json` column stores ordered `{fileId, url}` entries. Legacy cover fields stay synchronized; old rows and menu copies remain readable. Admin-only photo actions validate under the existing lock, cap the list at six and reject stale/foreign edits. Files stay in the baker's existing Drive folders with existing sharing restrictions. The old single-photo replacement action remains compatible.
- **Runtime correction (GOOD-PHOTOS-02):** shared photo-link validation must not use Zod's `.url()` or the browser `URL` global: [Google lists `URL` as unavailable in Apps Script](https://developers.google.com/apps-script/guides/v8-runtime#unavailable_apis). Script 0.92.1 uses bounded HTTPS-link validation without browser APIs. A real-bundle regression adds a second photo in the browser-API-free script VM. This reproduces a valid-link `BAD_REQUEST`, not the owner's exact connection-error wording.
- **Release:** script 0.92.0, schema 20, site update and one additive setup run; no new permissions, services or packages.
- **Date:** 2026-12-08

## D-198 Archive Inbox items before permanent deletion (INBOX-ARCHIVE-01)
- **Context:** the owner needs to tidy messages and reviews without immediately losing them.
- **Owner choices:** one shared **Archived** tab beside Messages and Reviews; **Archive** is immediate without a dialog. Archived items offer **Restore** and **Delete**. Only Delete opens **You want to delete this?** with **Delete** and **Cancel**. This explicitly replaces the general archive-confirmation rule for Inbox only.
- **Behavior:** archived items leave the active lists and unanswered-message badge. Archiving a review also clears its storefront selection. Restoring keeps the message's answered state and never republishes a review automatically. Public review selection always excludes archived records, even if a Sheet cell was manually left shown.
- **Storage and safety:** additive `archived` booleans in Messages and Reviews, blank meaning active. Session-protected archive/restore and delete actions validate payloads and write under the existing lock. Delete rechecks archived state under that lock; active deletion is refused. Existing conflict guards and the save list retain pending/error handling and cross-device refresh. No bulk deletion or live data operation is part of implementation.
- **Release:** script 0.93.0, minimum script 0.93.0, schema 21 and one setup run. No new package, service, permission, sign-in or Drive change.
- **Date:** 2026-12-09

## D-199 Checkout details only with a customization request (SF-CHECKOUT-01)
- **Context:** the owner doesn't want customers typing free-form requests the baker can't accept. Notes only make sense when a good can be customized, and then inspiration photos do too.
- **Decision:** a good's **Allow inspiration photos** switch becomes **Allow customization requests** (same `allow_inspiration_photos` column). The checkout's details step (order questions, notes, photos) shows only when a good in the cart has it on. When none does, the shop script saves no notes, answers or photos and asks no questions; it drops them quietly rather than refusing the order (owner's choice).
- **Release:** script 0.94.0. No schema, package or service change.
- **Date:** 2026-12-09

## D-200 A drop can hide the farmstand (SF-DROP-FARMSTAND-01)
- **Context:** during a drop the baker wants customers focused on the drop's goods.
- **Decision:** each drop has **Hide farmstand while this drop is open**, off by default (new Drops column `hide_farmstand`, schema 22). While that drop is open, the storefront leaves out the Farmstand section, its page link and its icon. The farmstand banner stays at the top as plain text, since there's nothing to jump to (owner's choice). Upcoming or ended drops never hide it.
- **Release:** script 0.94.0 with D-199. Older scripts send nothing, which shows the farmstand.

## D-201 Orders is the first tab again (ADMIN-ORDERS-02)
- **Context:** D-190 put orders inside each drop. While taking orders, the baker found them buried a few taps deep.
- **Decision:** **Orders** is back as the first tab and the admin's home, with its original layout plus **Filter by drop** (All orders, each drop, No drop) beside search. While a drop is open (not a test drop) the filter starts on it; the baker's choice is kept in the address until they leave Orders. Drop orders carry a badge in the drop's color with its first icon and name. **Bake & print** is a button on Orders that opens the Print Center for one drop (starting on the open drop) or for dates. A drop's page is details only, with a **See orders** link. Find an order and Orders without a drop leave the Drops page; old `/admin/drops/none` links open Orders on No drop. This partly reverses D-190; printing per drop and every new order picking a drop stay.

## D-202 Simple, same-price options within a good (GOOD-OPTIONS-01)
- **Context:** focaccia can have the same ingredients and recipe but differ in presentation or ingredient amounts. Separate goods are unnecessary for these types. This supersedes D-093's removal of all options, not the rule that different recipes are separate goods.
- **Owner choices:** one list per good; customers choose exactly one when a list exists. No option-specific price changes. Stock and quantity limits are shared. Recipes, ingredients and photos remain on the good. Boxes and add-ons are unchanged.
- **Editing:** **Sale settings > Options** accepts one name per line, up to 20 distinct names of 80 characters each. Blank lines are ignored; duplicate names are refused without regard to case. All choices use the good's price. Per-line minimum/step rules still apply; stock and the largest order are checked across choices together.
- **Storage and history:** reuse `options_json` with an object `{ "choices": ["Round", "Square"] }`, deliberately different from historical arrays of price-changing groups. Old groups remain inactive; unrelated saves omit options and preserve those cells. Only explicitly editing the list replaces its value. No bulk rewrite or migration. Save `Option: Round` in the existing order-line `variant` snapshot. Old and new order snapshots, including their agreed prices, stay unless the baker deliberately chooses a replacement.
- **Ordering:** matching good, option and add-ons merge in the cart; different choices stay separate. Current choices are validated inside the write lock for public and new admin lines. Public stale/missing choices get `CONFLICT` with instructions to re-add the good; admin choice errors cannot be bypassed with Save anyway. Saved historical variants can remain. Existing invoice, email and report rendering already carries variants, and Bake List aggregation separates them.
- **Safety and release:** no new public action, authorization change, service, package, permission or schema bump. Anonymous callers can read only public choice labels and submit offered choices at script-calculated prices. The existing abuse controls, payment-first rules, escaping, locks and cache clearing remain. Script and minimum version 0.95.0; paste, save and redeploy at the same URL. No live data operation was run.
- **Date:** 2026-12-09

## D-203 Ingredient suggestions and renaming ingredients (INGREDIENTS-01)
- **Context:** the Recipe tab's Ingredient name was free text, so the same ingredient got different spellings ("AP flour", "All-purpose flour"). That splits totals and can hide allergens.
- **Owner choices:** suggestions come from names the shop's recipes already use plus a built-in starter list of about 130 common baking ingredients. They show after 3 letters. Any new name can still be typed. Picking a name does not fill the unit. A tool to rename and combine names is included.
- **How it works:** no new Sheet tab or column; the list is built from the RecipeIngredients rows the app already loads. Names match ignoring capitals and extra spaces. Starts-with matches come first, then word matches, then other matches; names the shop uses come before starter names. The field uses Mantine `Autocomplete`. D-037 avoided it because of the admin first-load size, but the good editor and Settings screens load on their own, so the shell doesn't grow.
- **Renaming:** **Settings > Ingredients** lists every used name with its goods. Renaming changes every matching row, re-checks those goods' allergens and logs the change; picking a name already in use makes them one ingredient. Recipe Docs don't change. New admin action `goods.renameIngredient` (session required, lock held, formula-safe cells). FB-08 must move it to Firestore too.
- **Safety and release:** no public action, package, service or schema change. Script and minimum version 0.96.0; paste, save and redeploy at the same URL.
- **Date:** 2026-12-09

## D-204 Order goods photos and consistent customer option names (ADMIN-ORDER-GOODS-01)
- **Owner choices:** both new and edited admin orders show each good's photo on the left like the Drop editor. After adding a good with options, a new line requires an explicit dropdown choice; never choose the first option automatically. Order-received and updated-invoice emails use checkout's `Good (Choice)` names.
- **Display and history:** share a small formatter between checkout and those two email callers. Only the saved `Option: ` marker is removed for display; historical descriptive labels stay. Emails use the saved choice rather than today's catalog. Stored variants, agreed prices, quantities, add-ons, report formatting and owner alerts are unchanged.
- **Editor data:** only the editor response gains optional cover-photo and good/box-kind metadata. Older replies still parse. Reuse existing Drive photos and placeholders; no uploads, permission changes or schema migration.
- **Diagnosis:** regressions saving options through the real goods handler, parsing the editor response, reading the Firestore copy and selecting/saving through the UI all pass. The reported missing dropdown was not reproduced in the current source; do not infer a live script or data cause without evidence. The setup guide lists the existing-version and saved-options checks.
- **Safety and release:** script 0.97.0; minimum stays 0.96.0 because older replies remain compatible. No new action, sign-in change, package or service. Customer HTML is escaped by the existing email builder. No live shop, browser or email operation was performed.
- **Date:** 2026-12-09

## D-205 Use the static opaque Apple touch icon on every page (BRAND-03)
- **Cause:** `useShopIcon` loaded the uploaded shop logo, drew a canvas and called `toDataURL('image/jpeg', 0.92)`, then replaced every `apple-touch-icon` href. Its comment described PNG output, but the actual output was a JPEG data URI. This explains why inspecting `dist` alone did not reveal the live href.
- **Owner choice:** remove that override rather than generating another runtime icon. Keep uploaded-logo favicon updates and cleanup unchanged. This supersedes the Home Screen portions of D-153 and SF-01.
- **Static asset:** `index.html` uses `%BASE_URL%icons/apple-touch-icon-180.png` with `sizes="180x180"` and `type="image/png"`. Vite resolves the deployment base before copying the HTML to nested routes. The existing generator already composites the logo onto the default light off-white background and exports opaque RGB PNG pixels; no image regeneration or theme change is needed.
- **Evidence:** regressions check logo changes/removal, favicon preservation, every generated route's link and all alpha values in the actual 180x180 PNG. Local browser inspection after React renders, including exercising the actual hook with a local logo fixture, confirms the static href remains.
- **Release:** site-only change. No script update, package, service, permission or shop-data change. No live deployment or real-device install was performed; existing iPhone shortcuts may retain their cached icon.

## D-206 Google Tag Manager on customer pages (ANALYTICS-01)
- **Owner choice:** add the owner's Google Tag Manager container (`GTM-WMMJW5J6`) to customer pages, the storefront, checkout and invoice, and never to the admin. This narrows the "no analytics" rule in `AGENTS.md`. GTM and Google Analytics are free with no card for this use.
- **How:** `src/analytics.ts` adds the tag once from `RootLayout` on every route outside `/admin`, and is the only place that writes to `window.dataLayer`. Google's code can't be unloaded, so the links between customer pages and the admin (Baker sign-in, View storefront, Back to the storefront) are full page loads (`reloadDocument`).
- **Events:** GA4's standard ecommerce events (`view_item`, `add_to_cart`, `remove_from_cart`, `begin_checkout`, `purchase`) plus `checkout_step`, `generate_lead`, `payment_link_click`, `payment_reported` and `social_click`. Amounts are sent in dollars; a price the baker sets is left out. Test orders and dropped spam don't count as purchases. The list and the GTM setup steps are in `docs/SETUP.md`.
- **Privacy:** events carry goods, amounts, order numbers, steps and payment methods only, never names, contact details, addresses, notes or invoice links (tests check this). The checkout and message privacy notes now say Google Analytics counts visits.
- **Safety and release:** site-only change. No package, shop script, Sheet or sign-in change. The owner must set up the GA4 tags in GTM and check them in GTM Preview.
- **Date:** 2026-12-10

## D-207 The Bake List shows only Qty, and boxes are packed, not baked (BAKE-LIST-01)
- **Cause:** the Bake List had Qty, Unit and Pieces columns. Goods inside boxes were added to Pieces when the good had "Pieces in each" saved, or to Qty when it didn't, so Tuxedo cookies in a box showed Qty 0 and Pieces 3. Clearing "Sold by the" didn't clear "Pieces in each". Boxes also appeared as something to bake.
- **Owner choice:** columns are Item, Qty and (optional) Orders. Qty is what was ordered plus what goes into boxes, with an "Includes N for boxes" note. Boxes leave the bake rows and get their own **Boxes to pack** table at the bottom with how many to fill and what goes in one box. The Pieces switch is gone. The Open Orders sheet is unchanged.
- **Pieces in each:** hidden from the good editor because nothing else uses it. The Sheet column and saved values stay untouched (kept for later ingredient math, Section 7) and are carried through on save.
- **Safety and release:** site-only change. No package, shop script, Sheet or sign-in change.
- **Date:** 2026-12-14

## D-208 Each drop shows its total sales from recorded payments (DROP-SALES-01)
- **Owner choice:** each drop card on the Drops list and the drop's details show **Total sales**: the money actually received for that drop's orders. It adds up the Payments rows (refunds subtract), never the cached "amount paid" on the order (Section 4 payment authority). Money kept from canceled orders still counts. Test orders count only while their drop is still marked Test, like ordered counts. No order count is added beside it.
- **Contract:** `drops.list` gains an optional `sales` (integer cents) per drop. Older scripts send nothing, and the site hides the line.
- **Safety and release:** script 0.98.0; minimum stays 0.96.0. Admin-only, behind the existing sign-in; no new action, Sheet column, setup run, permission, package or service.
- **Date:** 2026-12-14

## D-209 The baker can add one-off orders with any good, in or out of a drop (ORDER-ONEOFF-01)
- **Context:** the baker takes special requests, like Pretzels that are Hidden and not in the open drop, with their own due date. The order editor forced every new order into a drop (D-190) and offered only Active, for-sale goods.
- **Owner choices:** the Drop list adds **No drop (one-off order)**; a new order from outside a drop page starts with nothing chosen and must pick a drop or No drop. **Add a good** lists Active and Hidden goods, for sale or not, but not Archived goods (add-ons stay with their goods), labelled "· Hidden" or "· Not for sale". These goods save without the "not for sale" warning; dates, days, stock, min/max and due-date warnings stay, with **Save anyway**. Edits can move an order into another current or upcoming drop, or out of its drop.
- **Contract:** `orders.save` takes `dropId` as an ID, `null` (no drop) or left out. A new order must send an ID or `null`; an edit that leaves it out keeps its drop, so older app versions behave as before. A chosen drop must be in the Sheet (the order's own drop is always allowed). A drop change saves through the script, not the instant edit path (D-134), so each drop's Orders list refreshes.
- **Unchanged:** customer ordering and K5: customers still can't order Hidden or not-for-sale goods. Drop limits still don't apply to orders the baker adds. Stock still counts for goods that track it.
- **Release:** script 0.99.0; `MIN_SCRIPT_VERSION` 0.99.0, because an older script refuses No drop. Paste and deploy a New version; no setup run, Sheet column, permission, package or service.
- **Date:** 2026-12-17

## D-210 Enter never saves an admin page; manual orders email the customer, after asking (ORDER-EMAIL-01)
- **Context:** while the baker typed a manual order, pressing Enter (or iPhone's Go key) saved and closed it. A new manual order sent the customer nothing, so they never got the "Order received" email storefront customers get. An edit's **Email the customer the updated invoice** appeared only after the invoice had gone out (D-115), and the baker reported adding items with it on but no email arriving.
- **Decision:**
  - On every `EditPage` admin page, Enter in a one-line field does nothing. Enter still adds a line in a multi-line box and still presses a focused button, including **Save**. Fields in sheets opened from the page aren't affected.
  - A new order has **Email the customer their order**, on by default (off and greyed out with no email address). It sends the same **Order received** email as the storefront (`requestReceivedEmail`, now shared through `sendRequestReceived` in `Notify.ts`), with a link to their order. The per-address daily limit still applies to storefront orders only.
  - An edit offers **Email the customer the updated invoice** whether or not the invoice was sent; the `invoice_sent_at` condition is gone from the app and the script. Canceled and unpriced orders still send nothing.
  - Before any of these emails, a dialog asks **Send the customer an email?** with **Send email and save**, **Save without email** and **Cancel** (nothing saved). It shows only when an email would really go out: for edits, the app runs the same `orderChanges` check as the script and skips the dialog when nothing the customer sees changed. Then the saved message says "No email sent: nothing the customer sees changed." (or that the order has no price yet).
- **Email bug finding:** the script and tests send the update email for added items when asked. The likely cause was the hidden switch (the order's invoice hadn't been sent) rather than a send failure; the app now offers the email and always says what happened. The Sheet's Log tab shows "Emailed the updated invoice for order …" when one goes out.
- **Contract:** unchanged shape. `orders.save` `email` now also applies to new orders; replies keep the same `EMAIL_RESULTS`, so older app versions still read them.
- **Release:** script 0.100.0; `MIN_SCRIPT_VERSION` 0.100.0, because an older script ignores the new-order email. Paste and deploy a New version; no setup run, Sheet column, permission, package or service.
- **Date:** 2026-12-17

## D-211 A searchable sheet replaces the long goods dropdowns (GOODS-PICKER-01)
- **Context:** with hundreds of goods, the plain **Add a good** dropdowns on Farmstand, Drops, Orders, Box contents and the Gallery were hard to scan, especially on a phone.
- **Owner choices:** one shared picker for all five screens. Tapping **Choose goods** opens a bottom sheet on phones and a centered dialog from tablet width up (D-076). It has a search box (name, description and allergens), category chips (one at a time, with **All**), tag chips (a good must have every picked tag), a count and **Clear filters**. On Farmstand, Drops, Orders and Box contents the baker ticks several goods and taps **Add N goods**; goods already added show ticked, greyed out and "Added", and ticking stops at the screen's limit. The Gallery picks one good and closes. Rows show name and price on phones, plus a small photo on wider screens.
- **Why not Mantine Select or Combobox:** they would push the admin bundle over its budget (D-039). The picker uses only Drawer, Chip, Checkbox and TextInput, which the admin already loads; admin first load stays under 240 KB.
- **Unchanged:** which goods each screen offers, every limit and how lines are saved. The order editor still lets a good be added twice (for another option). No script, Sheet, package or service change.
- **Date:** 2026-12-20

## D-212 A split Bake List shows only the days; the app explains when the iPhone won't print (PRINT-FIX-01)
- **Context:** with Split by day on, the Bake List added "Total for" the whole range after the days (D-050). For a drop due on one day but printed for a week, every quantity showed twice. Separately, Print did nothing in the Home Screen app on the owner's iPhone while it still worked on a computer. The app code hadn't changed. iOS 27.0 to 27.2 ignore `window.print()` in Home Screen apps: no print sheet, no error, no `beforeprint` event (WebKit bug 327504, https://bugs.webkit.org/show_bug.cgi?id=327504). A public test reports it fixed in iOS 27.3 (https://tips.ojapp.app/en/ios-pwa-window-print-2/).
- **Owner choices:**
  - Split by day on: the Bake List, its Boxes to pack table and its CSV list only the days, with no range total. Off: only the range total, as before.
  - Print stays `window.print()`. If the print sheet hasn't opened 1.5 seconds after tapping Print (no `beforeprint`) and BakeDesk is running from the Home Screen, a closable warning explains the Apple bug and says to update to iOS 27.3 or later, or print from Safari, or use Download CSV. The same check runs for Print receipt. Browser tabs never show it.
- **Unchanged:** what each report counts, the Open Orders sheet, `print.css`. No script, Sheet, package or service change.
- **Date:** 2026-12-21

## D-223 While a drop is open, the farmstand has its own page (SITE-01, Phase 3)
- **Status:** approved by the owner on 2026-12-27 (Phase 3 question 1, which changes K4).
- **Context:** with a drop open, the storefront showed the drop's menu and the Farmstand on one long page, separated only by About (SF-LAYOUT-01). Customers could still mix them up, and the plan gives drops and the farmstand separate pages.
- **Decision:**
  - While a drop is open and doesn't hide the farmstand, the home page shows only the drop. The farmstand moves to `/farmstand`, and the top strip opens that page (K4).
  - The farmstand page has the shop's hero without the ordering facts, any notices, a "Now taking orders" box naming the drop with a **See the drop** button, and the Farmstand section. Opening a farmstand good keeps the customer on that page.
  - With no drop open, or a drop that hides the farmstand, `/farmstand` sends the customer to the home page, and the home page is unchanged. SF-LAYOUT-01's About move is removed.
  - `/farmstand` is added to the copied pages (D-136) so it also works on GitHub Pages.
- **Unchanged:** the shop script, Settings, what can be ordered and how.
- **Date:** 2026-12-28

## D-222 The site also deploys to Cloudflare Pages from the same workflow (HOST-01, Phase 2)
- **Context:** the plan moves hosting to Cloudflare Pages so the landing page, drop pages and blog (Phases 3 to 5) can live on their own addresses, with proper address handling. The owner OK'd the move to free Cloudflare hosting in the plan. The deploy step stays off until the owner chooses to add the Cloudflare keys, so nothing changes without their say. A Cloudflare dashboard connection was turned down because it can't use the GitHub run counter, which would break version numbers (D-214).
- **Decision:** the Verify and deploy workflow keeps building and checking once. After `verify`, a new `cloudflare` job downloads that same `dist/` and sends it with `cloudflare/wrangler-action@v3` (`pages deploy`), creating the project on its first run. It needs the secrets `CLOUDFLARE_API_TOKEN` (Cloudflare Pages Edit only) and `CLOUDFLARE_ACCOUNT_ID`, and runs only when the repository variable `CLOUDFLARE_PROJECT_NAME` is set. No npm package is added; the action runs wrangler on GitHub's machine.
- **Free check:** Cloudflare Pages Free has no card and allows 500 deployments a month, 20,000 files and 100 projects; we use about 30 deployments and a few hundred files ([limits](https://developers.cloudflare.com/pages/platform/limits/)). A subdomain only needs a CNAME at GoDaddy; nameservers move only when `annathanfarms.com` itself is served (Phase 3).
- **Rollback:** GitHub Pages keeps every deployment. The `shop` CNAME pointing back at `natebaldwindesign.github.io` undoes the switch.
- **Not changed yet:** the D-136 copied pages and `?id=` addresses stay, so both hosts serve the same build. Cloudflare serves `index.html` for unknown addresses (no top-level `404.html`), so missing pages no longer show a "not found" there. Splitting the code into separate apps waits until Phase 3 needs a second site.
- **Date:** 2026-12-28

## D-221 Recipe method and notes live in BakeDesk; Google Docs are made only when printing or asked for (FB-11)
- **Status:** approved by the owner on 2026-12-28 (option A: "especially if it sets things up nicely for blog posts later on"). Built in script 0.107.0.
- **Context:** with Firestore as the main database, the only reason to make a Google Doc for every recipe was to hold its method and notes. That bloats Drive and leaves the steps where BakeDesk can't read or reuse them (for example in a future blog post).
- **Decision:**
  - Goods get two text columns, `recipe_method` (one step per line; a line starting with `## ` is a heading) and `recipe_notes` (one note per line), saved with `goods.saveRecipeText` and up to 20,000 characters each. They are admin-only: `publicGood` lists customer fields one by one, so they never reach the storefront.
  - `goods.createRecipeDoc` makes the good's private Doc from the yield, ingredients, method and notes, or rewrites the Doc it already has in place (`Drive.Files.update`), so each good keeps one Doc and one link. It refuses (CONFLICT) to rewrite a Doc while BakeDesk has no method or notes, so steps typed only in an older Doc are never lost.
  - BakeDesk is the only place recipes are written (owner, 2026-12-27: "I only want BakeDesk to be the source"); a Doc is only ever made from it. The steps already in the 10 older Docs are brought in once by the editor step `copyRecipesFromDocs`, which fills only goods with no method or notes yet and never changes a Doc. Until it has run for a good, that good's recipe can't be edited or printed. It reads the method and notes out of each Doc by their labels (headings, or a line such as "Directions:"; Method, Instructions, Directions, Steps, Procedure, Preparation; Notes, Tips, Storage). Ingredients (any table, and anything under an Ingredients, Yield, Makes or Serves label) are always left out, because BakeDesk already keeps them as rows. If there is no Method label, numbered steps become the method and the other lines go to Notes, leaving out lines that start with an amount (the owner found ingredients landing in Notes on 2026-12-27).
  - The editor log lists goods to check (no Method label found), Docs with nothing in them and Docs that couldn't be opened.
  - **Print recipe** updates the Doc, then offers its PDF link (`/export?format=pdf`) to open and print. **Make/Update Google Doc** does the same without printing.
  - The recipe image import saves the method and notes into these columns and makes no Doc. Older imports with a Doc still verify against it.
  - Order reports still make no Docs. A "Make Google Doc" button for them is left as an option for the owner.
- **Unchanged:** sign-in, Firestore rules, public actions, permissions, packages and services. `MIN_SCRIPT_VERSION` stays 0.102.0 because the new fields are optional.
- **Date:** 2026-12-28

## D-220 Goods, drops, Settings and the other shop tabs are saved in Firestore first; the Sheet becomes a backup copy (FB-09, FB-10)
- **Status:** the owner asked to finish the Firebase plan on 2026-12-27; same approach as option A (D-219). Built in script 0.106.0, off until the owner runs `switchShopToFirestore`.
- **Context:** after D-219 only orders and payments skipped the Sheet. Saving a good, a drop or a setting still waited on the Sheet before the next step (for example adding a photo to a new good).
- **Decision:**
  - Every copied tab except the order tabs (Settings, Categories, Tags, Goods, Faq, RecipeIngredients, BoxContents, FormQuestions, BlockedDates, Adjustments, Messages, Gallery, Reviews, Drops, Customers) is read and saved through its Firestore pages (`ShopTabs.ts` over `firestoreTabs`). Sessions, Log and the Sheet's report tabs stay in the Sheet.
  - Each tab is kept in the script cache under its change number from `meta/changes`, so a request costs about one Firestore read plus any saves. The script lock reads the change numbers again, so a save never works from an old copy.
  - The 10-minute job rewrites only the Sheet tabs whose change number moved on (header row included); the nightly job does the same. Those Sheet tabs get a warning-only protection that says they're a backup copy. The weekly backup and **Back up now** already read through the shop's tabs, so they now come from Firestore.
  - `setup()` adds new tabs, columns and Settings keys to Firestore once switched; they reach the Sheet with the next export.
  - `switchShopToFirestore` copies and checks every tab first and changes nothing if one doesn't match. It also runs `switchOrdersToFirestore` if orders aren't moved yet. `switchShopToSheet` writes everything back to the Sheet, checks it, and makes the Sheet the main copy again.
- **Unchanged:** phones still send every save through the script; Firestore rules, public actions, sign-in, packages and services. Photos and recipe Docs stay in Drive.
- **Date:** 2026-12-27

## D-219 Orders and payments are saved in Firestore first; the Sheet's order tabs become a copy (FB-08 step 4, option A)
- **Status:** approved by the owner on 2026-12-27 (option A). Built in script 0.105.0, off until the owner runs `switchOrdersToFirestore`.
- **Context:** step 4 was to let phones save orders and payments straight into Firestore. That needs new Firestore write rules and a second copy of every order rule on the phone. The owner chose option A instead: the script keeps doing every save, but saves to Firestore first.
- **Decision:**
  - With the switch on (script property `orders_in_firestore`), the script reads and saves the Orders, OrderItems and Payments tabs through the order and payment records (D-218). Every other tab still uses the Sheet.
  - Each request first asks Firestore only for records changed since the script last looked (kept in the script cache for up to 6 hours, or read in full when it's gone). Saves are held until the request finishes, then sent in one commit, each record "only if unchanged". If someone else changed a record first, the request answers "busy" and saves nothing.
  - Order numbers still come from the Settings counter, under the same lock as before. All price, date and status checks are unchanged.
  - The 10-minute job rewrites the Sheet's three order tabs from the records when they changed, so the Sheet stays a readable copy. Hand edits there are replaced. The 2 am job and the weekly backup read the records.
  - `switchOrdersToFirestore` copies every row in, reads everything back and compares it with the Sheet, and changes nothing if any tab differs. Then it sets `meta/changes.recordsMain` to 1, so phones fetch only changed records (step 3). `switchOrdersToSheet` writes every record back to the Sheet, checks it, and turns it all off again.
- **Unchanged:** Firestore rules (phones still can't write), public actions, the Sheet layout and `MIN_SCRIPT_VERSION`. No package, service or permission. Reads stay within the free 50,000 a day (about 4 per save).
- **Partly pulls forward FB-09:** customer orders, invoices and scheduled jobs already read orders from Firestore while the switch is on.
- **Date:** 2026-12-27

## D-218 How order and payment records are laid out, and how phones will fetch only what changed (FB-08 step 1)
- **Status:** step 1 built as a module (`apps-script/src/OrderRecords.ts`). Step 2 in script 0.104.0: the script copies the Sheet's orders and payments into records in its background jobs. Step 3 built in the admin, switched off until step 4 sets `recordsMain` in `meta/changes`.
- **Context:** D-216 gives each order and each payment its own Firestore record. A phone reading every order record one by one would cost one read per order every time, instead of about 2 reads for today's pages of 400 rows.
- **Decision:**
  - `shops/main/orders/{order_id}` holds the Orders row and its OrderItems rows (as JSON text), so an order and its items always save together. `shops/main/payments/{payment_id}` holds one Payments row. `shops/main/meta/orderCounter` holds the last order number used; it starts from the Sheet's `order_counter` the first time.
  - A new order and the counter save together, each "only if unchanged". On a clash the script reads again and takes the next number (up to 4 tries). Sending the same order or payment twice saves it once and keeps its first number.
  - Every save asks Firestore to stamp `changedAt` with its own clock. Later (step 3) a phone keeps its copy of the orders and asks only for records changed since it last looked. That keeps reads low without a shared change counter, which would bring back the clashes D-216 removed.
  - A record over 100 KB is refused with a plain message (a real order is a few KB). Record IDs must be letters, digits, `_` or `-`.
- **Step 2 (script 0.104.0):** saves only note that records are due (a script property), so saving stays fast. The 10-minute job copies the changed rows into records, and the 2 am copy checks every record against the Sheet. A deleted row becomes a small "removed" marker rather than vanishing, so phones hear about it. Notes in `meta/recordHashes` remember what was copied, so unchanged rows cost nothing. The order counter is only ever raised to the Sheet's `order_counter`.
- **Step 3 (admin):** the phone keeps orders and payments in memory and asks Firestore (`documents:runQuery`, read-only, owner approved 2026-12-27) only for records changed since a minute before the last one it saw. It does this only once `meta/changes.recordsMain` is 1; until then the pages are cheaper to read. Any failure falls back to the script. The phone also keeps its copy between app opens (`records:{shopId}` in storage.ts; owner approved 2026-12-27), saved only when something changed, and wiped at sign-out or when the shop stops listing the device. If the phone's storage is full, the next open just fetches everything again.
- **Date:** 2026-12-27

## D-217 Copy the old account's Drive files once, with a short-lived read-only permission (ACCOUNT-MOVE-01)
- **Status:** approved by the owner on 2026-12-27 (option B). Built in script 0.103.0 and run on 2026-12-27: it copied 10 recipe Docs, 16 goods photos, 5 storefront pictures and 6 gallery photos and replaced 38 old folders, with no failures. Script 0.103.1 removes the permission again.
- **Context:** `checkFiles` (script 0.102.1, run as annathanfarms@gmail.com) showed that the script can't open any of the 10 recipe Docs, 16 goods photos, 21 goods folders, 5 storefront pictures or the Gallery folder. All were made while it ran as annaleebaldwinphotography@gmail.com, and `drive.file` only covers files made under the same account. Transferring ownership doesn't change that. Customers still see the photos (shared by link), but recipe previews fail, new files land in new folders, and the photos would vanish if the old account went away.
- **Options:** A) leave the files with the old account forever; B) copy them once into the new account.
- **Decision (owner):** B.
  - Add `drive.readonly` to the shop script for one run. It can read the old files but can't change or delete anything.
  - `adoptOldFiles` copies each file the shop uses that this account doesn't own into this account's BakeDesk folders. That covers recipe Docs (kept private), goods photos, storefront pictures, drop photos and gallery photos (shared by link as before). It points the Sheet at each copy and makes new folders for old ones.
  - The old files are left alone. Running it again does nothing more.
  - The next script release removes `drive.readonly` again.
  - This changes D-173 for files only: their IDs and photo links change once. The Sheet, bound script and Firebase projects stay as they are.
- **Why:** everything ends up owned by one account, the old account can be retired, and the wider permission exists only briefly. It is only used from the editor, never by the web app.
- **Date:** 2026-12-27

## D-216 Orders and payments get one Firestore record each before the Firestore switch (Phase 1b spike)
- **Status:** approved by the owner on 2026-12-27. Built as the first step of FB-08; nothing live changed yet.
- **Context:** the Phase 1b spike (`apps-script/src/DropRush.test.ts`) ran a drop-day rush against today's Firestore design, where each tab is stored as pages of up to 400 rows (FB-02).
- **What it showed:**
  - One customer order is 6 separate saves (Orders, OrderItems, Customers, the Settings order counter and others), about 18 documents. If the script stops halfway, half an order can be left behind.
  - Every save rewrites the whole page: about 7 KB for the first order of the day, about 96 KB once 55 orders are on the page. Still far below Firestore's 1 MiB limit, so size is not the problem.
  - About 90 documents are read per order. The script already caps customer orders at 60 a day, so a full drop day is about 5,400 of the free 50,000 daily reads.
  - The script's lock keeps customer orders from clashing with each other. But once admin phones save straight to Firestore (FB-08), a phone saving Orders while the script saves an order forces the script to try again, and a steady stream of phone saves makes the order fail after 4 tries.
- **Owner choice:** before FB-08 lets phones save Orders or Payments, store each order (with its items) and each payment as its own record, created only if it doesn't already exist. Order numbers come from one counter record updated with an "only if unchanged" check. Goods, Settings and the other small tabs can stay as pages. Phone write rules: listed devices only, no deletes, a size cap per record.
- **Why:** an order is then saved all at once or not at all, phones and the script never fight over the same page, and each save stays small.
- **Date:** 2026-12-27

## D-215 The admin feels instant: device-made IDs, queued photos, order page copies and the emails-left count (Phase 1a)
- **Context:** every new good, drop, order and photo waited 2 to 6 seconds for the shop script and the Sheet before the baker could carry on. Customer order pages waited for the script too.
- **Owner choice:** Phase 1a of the Firebase move plan: make the admin feel instant before moving the main data (FB-08 onwards).
- **How:**
  - FB-06: the admin reads `meta/changes` from Firestore every 15 seconds and reloads only when a number changed; it falls back to the old script check.
  - FB-07: the script keeps a copy of each customer order page at `invoices/{token}`. Anyone with the link may `get` that one document (the same as asking the script with the link); nobody may list them. The page reads the copy first and asks the script when it's missing. Rules install when `setup` or `authorize` runs.
  - New goods, drops and orders get a random ID on the device and are sent with `isNew`. The script checks the ID's format, refuses one already in use, and still checks every price, date and quantity. New orders with options, add-ons or per-date stock wait for the script.
  - Goods and drop photos are shrunk, kept on the device (IndexedDB, only in `src/storage.ts`) and sent through the save list. A photo is removed from the device only after it saves, or when the baker discards the change.
  - `emails.today` (admin, read) returns Gmail's remaining daily quota from the script, since only the script can ask Gmail. Orders warns at 20 or fewer.
- **Consequences:** a new item the script refuses disappears after the reload, and the save list says why. A lost reply after Drive stored a photo can add a duplicate photo the baker can remove. Settings photos (logo, hero and so on) still upload directly. Shop script 0.102.0, now the minimum. No new permission, package or service.
- **Date:** 2026-12-27

## D-214 Each app deployment advances its semantic patch version (APP-VERSION-01)
- **Context:** Settings read `package.json` version `0.1.0` on every deployment. Only the commit build ID changed, making installed releases hard to identify.
- **Owner choice:** automatically advance the patch on each new deployment; deliberately choose minor/major releases for larger changes.
- **Implementation:** the existing Verify and deploy workflow passes `github.run_number` as build-only `BAKEDESK_DEPLOYMENT_NUMBER`. Vite sets the app version to the package major/minor and package patch plus that counter. Local builds without the counter retain the package version. Invalid or unsafe numbers fail the build. No new package, service, repository write permission, release tag or automatic commit is needed.
- **2026-12-29 (PERF-01, D-243):** the counter is now the number of commits on main (`git rev-list --count HEAD`, with a full-history checkout), not the workflow run number. Rebuilding the same commit (a blog Publish, a retry) gives the same version. The next version jumps forward once, from about 0.1.237 to about 0.1.270.
- **Consequences:** versions increase across new workflow runs, including manual runs of the same commit. Pull requests, failed and canceled runs can leave gaps; retries of one run keep its version. The counter continues across deliberate minor/major bumps; do not reset it or replace the workflow with a new counter. Failed deployments leave the previous version live. The build ID and cache-buster remain; the separately maintained shop script version is unchanged.
- **Date:** 2026-12-21

## D-213 A closed notice says why the farmstand is closed (FS-NOTICE-01)
- **Context:** the farmstand sometimes closes on a normal open day because of wind, rain or an event. The storefront only said "Farmstand is closed, come back soon!", so customers didn't know why.
- **Owner choices:**
  - On the Farmstand tab, **Close for weather or an event** sets a closed notice: a reason with an icon (Too windy, Rain, Storms, Snow or ice, Weather, An event, We’re away, or Other with an icon the baker picks), an optional message of up to 140 characters (needed for Other) and a last day, from today up to 60 days ahead.
  - The notice ends by itself at 11:59:59 PM of its last day in the shop's time zone. The baker can end it early with **End notice**, or extend it by picking a later day. Opening the farmstand ends it. Setting it closes the farmstand.
  - While it runs, the banner says "Farmstand closed today: too windy" (or "closed through Thu") with the icon on a soft warning tint (the theme’s warning background, not red), and the Farmstand section shows the reason and message in a box with the same tint. This changes BAKER_MUST_KEEP K4, with the owner's OK. When it ends, the usual closed words come back.
- **How:** four managed Settings keys (`farmstand_notice_until`, `_reason`, `_icon`, `_message`), written only by the new admin action `farmstand.setNotice` (and cleared by `farmstand.setOpen`). The script works out the end time and checks the reason, icon, message length and day; the browser never sends a time. The message gets the formula apostrophe and is shown as plain text. The public storefront reply adds `farmstand.notice` (or null) only while it's running. Shop script 0.101.0, now the minimum. No setup run, package or service.
- **Date:** 2026-12-22

## D-224 Each drop has its own page at `/drops/{short name}` (SITE-02, Phase 3)
- **Status:** approved by the owner on 2026-12-27 (Phase 3 questions on drop addresses).
- **Context:** drops shared the home page address, so a link posted for one drop pointed somewhere else once it ended. Phase 3 gives each drop its own address.
- **Decision:**
  - Each drop gets a short name (slug) made from its name and pickup year, like `holiday-pies-2026`, saved in a new Drops column `slug`. A second drop with the same name gets `-2`, `-3`. Drops saved before this update get one made the same way when read.
  - **The owner can edit it** (owner's answer, 2026-12-27): the drop editor has a **Page address** field. Blank makes one from the name; a saved one stays the same when the drop is renamed. Only lowercase letters, numbers and dashes; the shop script refuses one another drop uses (CONFLICT). `setup` saves a short name for every older drop without one (so the Holiday Drop gets one to test).
  - `/drops/{slug}` shows the open or upcoming drop exactly like the home page. Once the drop is over, by default the page stays up and **reuses the drop page** (owner's correction, 2026-12-27): the same drop hero (`DropHero`, photo beside the words, the drop's colors) saying **This drop has ended** with the pickup date and links to the current drop and the shop, then the drop's goods in the same menu, to look at but not order. (The first version used a separate, plainer layout without the goods; the owner rejected it because the project reuses existing parts.) No ordering. An unknown address goes to the home page. Test drops never get an ended page.
  - A new storefront setting on the Drops screen, **Keep ended drop pages up** (`ended_drop_pages_on`, on by default; owner's choice), sends ended drops' links to the home page when off. The script then leaves `pastDrops` empty.
  - The storefront reply lists the 24 most recent ended drops (`pastDrops`) with the same details as a drop on sale, goods included (script 0.108.1); links to older drops go to the home page. The owner kept 24 over a suggested 6 (2026-12-27). Each good is about 1 KB, so 24 drops of about 15 goods add roughly 400 KB to the menu, still well under Firestore's 1 MB limit for the published copy; each drop's colors are cached by the script. Copies from script 0.108.0 (name, pickup date and photo only) still show the ended hero.
  - The drop editor shows the drop page link with **Copy link** (not for test drops).
  - The route has a `:slug` part, which only works on Cloudflare Pages (it serves the app for any address). The GitHub Pages fallback has no copy for it (D-136).
- **Unchanged:** the home page, the farmstand page, orders and the order form. `MIN_SCRIPT_VERSION` stays 0.102.0 because every new field is optional. No package or service.
- **Date:** 2026-12-27

## D-225 Drop links show the drop when shared (SITE-03, Phase 3)
- **Status:** part of the Phase 3 plan the owner approved (share previews through a free Cloudflare Pages Function).
- **Context:** Messages, Instagram and Facebook build a link's preview card from the page's `og:` tags without running JavaScript. The site is one app page, so every drop link showed the same generic card.
- **Decision:**
  - A Cloudflare Pages Function, `functions/drops/[slug].ts`, runs only for `/drops/{slug}`. It takes the app page, reads the published menu copy (the same public Firestore document customers already read, `publishedMenuUrl`) and writes the drop's title ("Holiday Drop · Annathan Farms"), a description (the drop's message plus order-by and pickup dates, or "This drop has ended" with the pickup date) and photo (the drop's photo, else the shop's cover) into the title, description, `og:` and `twitter:` tags. Unknown drops, a failed read or any error send the plain page.
  - The work is in `src/logic/sharePreview.ts` (tested). Every value is HTML-escaped and only `https://` photo addresses are used.
  - The build names the Firebase project in `<meta name="bd-firebase-project">` (the project ID is already public in the app's code), so the function needs no Cloudflare setting. Without it, the function does nothing.
  - Cloudflare keeps the menu copy for 5 minutes (`cacheTtl`), so previews hardly add Firestore reads and a new drop's card can take up to 5 minutes to appear.
  - ESLint allows `fetch` in `functions/` (it runs on Cloudflare, not in the browser); it still calls only `publishedMenuUrl`.
- **Cost ($0, D-065):** Pages Functions requests count toward the Workers free plan, 100,000 requests a day; requests that don't run a function (every other page and file) stay free and unlimited ([Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)). Only drop page visits run it. No credit card, package or new account; the existing deploy token covers it.
- **Unchanged:** the app page itself, the GitHub Pages fallback (no previews there), the shop script.
- **Date:** 2026-12-27

## D-226 The landing page is part of the shop app for now (SITE-04, Phase 3)
- **Partly replaced by D-270:** the landing page no longer sends visitors to an open drop, reuses the shop's hero or shows a short menu.
- **Status:** owner approved (2026-12-28): "Option A for now", the proposed sections, and "take visitors straight to an open drop".
- **Context:** `annathanfarms.com` needs a front page that points to the open or coming drop and the farmstand. The blog (Phase 4) will later live on the same address.
- **Decision:**
  - The landing page is a page of the existing storefront (`Storefront` with `page="landing"`), built only from the storefront's own parts: the farmstand strip, `StoreHeader`, `StoreHero` (always the shop's own hero), the coming-drop section with a **See the drop** button (or the "Now taking orders" box while a drop is open), a short menu of 6 goods (featured first) with **See everything**, About, and the footer. No new design.
  - The same build answers both addresses. On `annathanfarms.com` (and `www`) the home page is the landing page; every other address there (drop pages, the farmstand, admin, order links) moves to the same address on `shop.annathanfarms.com`, so carts, sign-in and saved menus stay on one site. Its links go to the shop.
  - While a drop is open, visitors to `annathanfarms.com` go straight to the shop (`redirectToOpenDrop`).
  - `shop.annathanfarms.com/landing` shows the landing page on the shop's own address, so the owner can check it before the domain moves (SITE-05). It never redirects.
  - Site switches live in `site.config.json` (`shopOrigin`, `landingHosts`, `redirectToOpenDrop`, `landingMenuPreview`), checked by `src/siteConfig.ts`; a missing or misspelled setting fails the tests. `shopHomeShowsOpenDrop` from the plan waits until it's needed: the shop home already shows the open drop.
- **Owner requirement for Phase 4:** when the blog moves `annathanfarms.com` to its own Astro site, that site must share this front-end code: the same sections, hero, header, footer, components and styles (and the shop theme), not copies or look-alikes. Plan the Astro work around importing these parts.
- **Cost:** $0. No package, service or shop script change.
- **Date:** 2026-12-28

## D-227 How the blog is built (Phase 4)
- **Status:** owner approved (2026-12-28): "No new package", "a simple blog admin for now", keep `/blog`, categories like WordPress, ad spaces balanced against reader experience, no ads on the shop, drop pages or landing page.
- **Context:** D-226 requires the blog to share the shop's front-end code (sections, hero, header, footer, components, styles, theme). Astro would add two packages and run Mantine parts as separate "islands" with extra wiring.
- **Decision:**
  - **No Astro.** The blog's pages are pre-rendered at deploy time from the shop's own React and Mantine parts (`react-dom/server`, already installed; Mantine supports it), in the same build and Cloudflare Pages project. Finished HTML lives at `/blog/...`; readers never touch Firestore. No new package.
  - **Address:** `annathanfarms.com/blog/{post}`, not a `blog.` subdomain. A folder shares the main domain's search standing; a subdomain is ranked largely on its own and starts from zero. Ad networks also judge the site as a whole (traffic and content), so one domain helps approval. `/blog`, `/admin`, `/sitemap.xml`, `/robots.txt`, `/rss.xml` and `/ads.txt` on `annathanfarms.com` are never redirected to the shop.
  - **Categories** work like WordPress categories: the owner adds, renames and orders them in the blog admin; each gets its own page at `/blog/category/{slug}` made at build time; a post has one main category. Starting categories: Homesteading and Recipes.
  - **Simple blog admin in Phase 4:** a separate installable app at `annathanfarms.com/admin` (own build, manifest, icon and screens; the shop admin stays at `shop.annathanfarms.com/#/admin`). Write, add photos, choose a category, preview and publish. Scheduling, ads settings and "Start from a recipe" stay in Phase 5. Its rich-text editor package is asked about at that card.
  - **Photos** are shrunk on the device before upload, as the shop admin already does (`src/components/photo.ts`), stored in Drive and copied onto the site at build. No image package.
  - **Publish** saves the post in Firestore, refreshes a public "published posts" copy (like the menu copy) and asks GitHub to run the existing "Verify and deploy" workflow. Live in a few minutes.
  - **Ad spaces** (filled in Phase 5): reserved at fixed sizes so nothing jumps, hidden until ads are switched on. Inside a post: one after the intro, then at most one every ~3 phone screens of text, one before the recipe card, one at the end; at most 4 in the article. Never inside the ingredients or steps, never beside **Jump to recipe** or **Print**, no pop-ups or sticky ads that cover text, and ad height stays under 30% of the page on phones (the Better Ads Standard Google follows). Short posts get fewer. No ads on the shop, drop pages or landing page; per-page "Show ads" switches are a later idea.
- **Cost:** $0. No new package or service. GitHub Actions and Cloudflare Pages free tiers already in use.
- **Sources:** [Google: subdomains vs subfolders](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites), [Better Ads Standards](https://www.betterads.org/standards/), [AdSense ad placement policies](https://support.google.com/adsense/answer/1346295), [React `renderToString`](https://react.dev/reference/react-dom/server/renderToString), [Mantine server-side rendering](https://mantine.dev/guides/ssr/).
- **Date:** 2026-12-28

## D-228 The blog header's switches (a small script on blog pages)
- **Status:** owner asked (2026-12-28): "honor user settings, but still offer the light/dark and regular/high contrast buttons. Again, the header should reuse design/functions from the shop too."
- **Context:** D-227 made blog pages plain HTML with no script, so the shop header's Dark mode and High contrast buttons could not work there.
- **Decision:** Blog pages use the shop's own `StoreHeader` (new optional `homeHref` and `actions` props: the logo links to `/blog/` and a **Shop** link sits beside the switches). The header is built into the page like the rest, then one small script (`src/blog/client.tsx`) takes over just the header so its switches work, using the header data written into the page. The rest of the page stays plain HTML. Saved choices are the shop's (`bakedesk:color-scheme` and the contrast setting), so a reader's choice carries between the shop's address and the blog only within the same address (browsers keep saved settings per address). If the script fails, the built header still shows and links.
- The script is built on its own by `tools/build-blog.ts`, not with the shop, because adding it to the shop build reshuffled the shop's shared files and pushed the order page over its limit (232.2 of 230 KB). Its own limit is **150 KB** compressed (about 129 KB now: React, Mantine and the data checks), enforced by `npm run check:budget` when the blog is built.
- **Cost:** $0. No new package.
- **Date:** 2026-12-28

## D-229: Blog posts and categories are shop tabs with public copies (BLOG-02)
- **Context:** The blog needs posts and categories the baker writes, a backup like everything else, and a way for the blog build to read published posts without signing in.
- **Decision:** Two new tabs, `BlogCategories` and `Posts` (Sheet layout 23), stored like every other shop tab: main copy in Firestore, backed up to the Sheet. Setup adds **Homesteading** and **Recipes** the first time it makes the categories tab; categories work like WordPress categories and their pages will be made from this list (no hand-built pages). Admin actions `blog.list`, `blog.savePost` and `blog.saveCategory` (signed-in only, with the usual "changed somewhere else" check). There is no delete: unpublishing sets a post back to draft.
- Each save rewrites two public copies anyone may read (new Firestore rules): `blog/current` (every published post's title, summary, category, cover and dates, plus the categories) and `blogPosts/{slug}` (one post's body). An unpublished post's copy, or one left at an old address, is removed. The post copy holds only the body, so renaming a category never leaves old copies out of date.
- Limits: title 150 characters, summary 300, body 45,000 (fits one Sheet cell of 50,000 for the backup), address 80 (lowercase letters, numbers and dashes, unique; made from the title when blank). A post needs some writing before it can be published. The body is HTML and is cleaned again when the blog is built (BLOG-03).
- **Cost:** $0. No new package. The shop script update can wait and go out with BLOG-05 or BLOG-06.
- **Date:** 2026-12-28

## D-230: Blog pages, ad spaces and newest posts (BLOG-03)
- **Context:** D-227 asked for post, category and author pages built at deploy time, hidden ad spaces placed to balance earnings and reading, and the newest posts on the landing page, without new packages or a new address for the browser to call.
- **Decision:**
  - **Pages:** `/blog/`, `/blog/{post}/`, `/blog/category/{slug}/` (only categories that have posts) and `/blog/about/` (only when the shop has About words). A post whose writing can't be read at build time is left out everywhere, so no link points to a missing page. A missing or broken `blog/current` means "no posts yet"; it never stops the deploy.
  - **Post writing** is cleaned at build time with DOMPurify (already installed) on a jsdom window: no scripts, styles, forms, frames or pasted fonts, classes or colors; an `h1` becomes `h2` (one h1 per page); pictures load lazily; new-tab links get `rel="noopener"`. Because lint allows `dangerouslySetInnerHTML` only in `RecipePreview`, the page is rendered with a marker in the post's place and the cleaned writing replaces the marker in the finished HTML, once, inside the post's own element.
  - **Ad spaces** (`src/blog/adSlots.ts`): at most 4 per post; the first after about 400 characters of intro; then at least about 3,000 characters (about 3 phone screens) apart; none in the last 1,000 characters except the end space; never right after a heading or right before a list (ingredients and steps stay whole). Posts under 1,000 characters get none; under 2,000, only the end space. Each space is an empty `<aside data-ad-slot hidden aria-hidden="true">` with a fixed reserved height for when ads are switched on (Phase 5), so nothing jumps.
  - **Post days:** the shop script adds `publishedOn`, the day in the shop's time zone, to each post in `blog/current`, because the blog build doesn't know the shop's time zone.
  - **Newest posts:** the 3 newest published posts ride in the published menu data (`blogLatest`), so the landing page needs no new fetch address. Saving a post or category clears the menu cache so the landing page updates. The small `latestPostSchema` lives in `storefrontContracts.ts` so the invoice page stays under its 230 KB limit.
  - `Band` moved to `src/storefront/Band.tsx` so blog pages don't load the whole storefront file. `tools/jsdom.d.ts` is a tiny local type file for jsdom (no `@types/jsdom` package added).
- **Cost:** $0. No new package.
- **Date:** 2026-12-28

## D-231: Blog search and sharing (BLOG-04)
- **Context:** D-227 asked for the blog to be easy to find and share: previews when a link is pasted into Messages, Facebook or Pinterest, structured data for Google, a sitemap, an RSS feed and `robots.txt`, all without new packages.
- **Decision:**
  - **Every blog page** gets `og:` and Twitter tags (the post's cover, or the shop's cover photo), its canonical address on the landing domain, and a link to the feed. Only `https://` pictures are used.
  - **Structured data (JSON-LD):** the front page is a `Blog`; each post is a `BlogPosting` (headline up to 110 characters, cover, published and changed dates, category, the shop as author and publisher, linked to the About page when it exists) plus breadcrumbs; category pages have breadcrumbs. `<` is escaped so no title can end the script early.
  - **Recipe structured data waits** until posts have recipe fields (ingredients, steps, times). Marking a post as a recipe without them would get warnings from Google, not rich results. It comes with "Start from a recipe" in Phase 5.
  - **Files at the site root, written by the blog build:** `/sitemap.xml` (the landing page, the blog, posts, used categories and About, with change dates), `/rss.xml` (the newest 20 posts) and `/robots.txt` (everything open except `/admin`, pointing to the sitemap on the landing address). The shop and landing addresses share one Cloudflare Pages project, so both serve the same files. When the blog build is skipped, `public/robots.txt` (without the sitemap line) stands in.
  - Real files win over the app's fallback on Cloudflare Pages, and the service worker's fallback skips these three addresses, so they never show the app or redirect to the shop.
- **Cost:** $0. No new package.
- **Date:** 2026-12-29

## D-232: The blog admin and its writing editor (BLOG-05)
- **Context:** D-227 planned a separate blog admin at `annathanfarms.com/admin`, as its own Home Screen app, with no change to the shop admin. Posts need headings, lists, links and photos, which a plain text box can't do. The owner approved Tiptap on 2026-12-29 ("Yes use Tiptap").
- **Decision:**
  - **Same build, its own routes.** D-227 said "its own build"; instead the one site build serves it. On the landing address (`annathanfarms.com`), `createAppRouter` uses `landingRoutes`: the landing page at `/`, the blog admin at `/admin` (Posts), `/admin/post` and `/admin/categories`. `landingRedirect` no longer sends `/admin` to the shop there. The shop admin on `shop.annathanfarms.com` is unchanged. One build means one deploy and shared sign-in, theme and save parts, with no second app to keep in step.
  - **Its own Home Screen app.** The build writes `blog-admin.webmanifest` (name "Annathan Farms Blog", start and scope `/admin/`). The blog admin points the page at it and changes the Apple Home Screen name, so adding it to the Home Screen gives a separate "Blog" app.
  - **Sign-in** is the shop admin's Google sign-in and sessions; each address keeps its own sign-in, so the owner signs in once on `annathanfarms.com`. The address must be added to the Google sign-in client's authorized JavaScript origins. Firebase device sign-in isn't used here.
  - **Writing editor:** Mantine's `RichTextEditor` on Tiptap. It loads only with a post (its own chunk), so the posts list stays small (budget "Blog admin first load", 240 KB). Headings are limited to H2 and H3 (the title is the page's H1). Photos inside a post are shrunk on the device and saved through `blog.uploadPhoto`; the cover through `blog.uploadCover` / `blog.removeCover` (shop script 0.111.0), all in a new **Blog** Drive folder (`drive_blog_id`). The blog build still cleans every post with DOMPurify, so the editor's HTML is never trusted as-is.
  - **One first-load file.** Adding the blog admin's pages made the bundler split the shared start-up code into dozens of small files, which compress worse: every first load grew about 8 KB and three budgets failed. A `codeSplitting` group (`app`, tag `$initial`) in `vite.config.ts` keeps that code in one file. First loads are now smaller than before: admin 229 KB, storefront 252 KB, order page 226 KB, blog admin 224 KB.
  - **No separate preview.** The editor already shows headings, lists and photos as they'll look; the published page is one tap away ("View on the blog").
  - **Publishing** marks the post Published; its page appears after the next site deploy until BLOG-06 adds the Publish-to-site step.
- **Packages (all free, MIT):** `@mantine/tiptap` (9.8.2, matching Mantine), `@tiptap/react`, `@tiptap/pm`, `@tiptap/core`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-image` (3.35.3). Pinned exactly.
- **Cost:** $0.
- **Date:** 2026-12-29

## D-233: Publishing updates the blog on its own (BLOG-06)
- **Context:** The blog is plain pages built at deploy time (D-227, D-230), so a published post showed only after someone ran the deploy by hand. Its photos also loaded from Google Drive, which is slow and can stop serving a busy picture. D-227 approved "a free GitHub key saved in the shop script" for this.
- **Decision:**
  - **The shop script starts the deploy.** After a save that changes what readers see (a published post is saved, published or unpublished; a published post's cover changes; a category changes while posts are published), shop script 0.112.0 asks GitHub to run the **Verify and deploy** workflow on `main`. Drafts never start one. The reply's `siteUpdate` (`started`, `off` with no key, `failed`) adds a line to the toast, like "The blog updates in about 10 minutes."
  - **The GitHub key** is a fine-grained key for this one repository with only **Actions: Read and write**. It lives in the script property `GITHUB_DEPLOY_KEY`, is checked for the GitHub key format, and is never sent to a browser. The repository name is built into the script from CI's `GITHUB_REPOSITORY`, so the copy pasted from the site always points at the right one. Only `https://api.github.com/repos/{owner}/{repo}/actions/workflows/deploy.yml/dispatches` is called.
  - **Never fails a save.** The post is already saved when the deploy is asked for; a refused key or GitHub outage is logged (Apps Script, Executions, and the shop's problem list) and the toast says to try again.
  - **Update the blog** (a small button on the Posts page, shown once a post is published) starts the deploy by hand through the admin-only `blog.updateSite`, for when the automatic one didn't start or after a change made straight in the Sheet. An anonymous caller can't start a deploy. Saves close together restart the run (the workflow cancels the older one), so the last save wins.
  - **Photos are copied into the site at build time.** The blog build downloads each Drive photo in a post (cover and writing) once, 1600 px wide, to `/blog/photos/{id}.jpg|png|webp`, and the pages use those copies. Covers get full addresses because share previews need them. A photo that can't be copied keeps its Drive address; the deploy never stops for a photo. The landing page's newest-post covers stay on Drive for now.
- **Security:** the key can only start or read workflow runs in this repository; it can't change code or settings. The repository is public, so a run costs nothing. If the key leaks, delete it on GitHub and make a new one.
- **Cost:** $0. GitHub Actions is free for public repositories; the key is free. No new package.
- **Date:** 2026-12-29

## D-234: Blog post header, photo rows and cropping (BLOG-08, BLOG-09)
- **Context:** The owner's research on top recipe and homesteading blogs asked for a clear post header, photos with captions, rows of 2 or 3 process photos, and cropping (owner chose option A, a real crop tool, 2026-12-28).
- **Decision:**
  - **Post header band.** Breadcrumbs, title, byline (with the About photo when there is one) and share buttons sit in a full-width raised `Band`, the same section look as the storefront, so its color follows the shop's Tint color from Appearance. The cover photo and writing follow in the 48rem column. Share buttons use short words (Pin, Share, Email) with full names for screen readers.
  - **Photos block.** A Tiptap node saved as `<figure data-photos data-count data-shape>` with 1 to 3 `img`s and an optional `figcaption`. Shapes: original, square, wide (3:2), tall (4:5). The build's DOMPurify pass keeps it (figure, figcaption and data attributes are allowed; event handlers are not). Older inline photos keep working.
  - **Cropping only when adding a photo.** The browser can't redraw a photo already stored in Drive, so a photo is cropped (and shrunk) before upload with `cropPhoto` in `src/components/photo.ts`. To re-crop, remove the photo and add it again.
  - **Package:** `react-easy-crop` (6.3.0, MIT, $0), loaded only when the Photos dialog opens, so the blog admin's first load stays under budget. Never on customer pages.
- **Date:** 2026-12-29

## D-235: YouTube videos and the affiliate disclosure (BLOG-10)
- **Context:** The owner's research asked for optional videos and a per-post disclosure toggle (approved 2026-12-28, with the default wording below).
- **Decision:**
  - **Videos are a placeholder, never a frame.** The editor saves `<div data-video="ID">` with an 11-character YouTube ID read from a pasted link (`youtubeId` in `src/blog/video.ts`: watch, youtu.be, Shorts, live and embed links on YouTube's own hosts only). The build keeps the cleaner's ban on `iframe`, then swaps each valid placeholder for `https://www.youtube-nocookie.com/embed/ID` with `loading="lazy"`, a title and a limited `allow` list. Anything else marked as a video is dropped, so a post can't carry any other frame. The admin shows a labeled box, not a player.
  - **Disclosure** is a `disclosure` column on the Posts tab (`TRUE`/`FALSE`, added on its own like the other blog columns; a mistyped cell reads as no). When ticked, the post shows: "This post may contain affiliate links. If you buy through them, we may earn a small commission at no extra cost to you." (`DISCLOSURE_TEXT`).
- **Security:** YouTube's privacy-enhanced player sets no cookies until a reader presses play. No new package, no new address the app itself calls.
- **Cost:** $0.
- **Date:** 2026-12-29

## D-236: About the author section (BLOG-14)
- **Context:** The owner wanted the small author box under each post replaced by a section like the storefront's About, with words and a photo set from the blog admin.
- **Decision:**
  - **Section.** A full-width `Band` after the post, before More from the blog: the eyebrow "About the author", the shop name as the heading, then the photo and words in the storefront's About grid, and "More about us" when the shop has About words.
  - **Settings.** Two private Settings keys, `blog_author_text` (up to 1,500 characters) and `blog_author_image_file_id`, added by `setup()` and saved only by the admin action `blog.saveAuthor`. The photo must be in the Blog folder, like covers; a replaced photo is trashed.
  - **Fallback.** Blank words use the start of the shop's Our story (`shortBio`); a blank photo uses the Our story photo. So nothing changes for readers until the baker writes their own.
  - **Public copy.** `blog/current` gets an optional `author: { text, imageUrl }`; older copies read as blank. The build copies the photo into the site like covers. Saving rebuilds the site when any post is published.
- **Security:** admin only, behind the session check. Only the words and photo address become public, which the baker chose to publish.
- **Cost:** $0. No new package.
- **Date:** 2026-12-29

## D-237: A blog Publish only rebuilds the site (BLOG-15)
- **Context:** Each Publish ran the whole **Verify and deploy** check (typecheck, lint and about 2,900 tests) before deploying, so a post took 6 to 9 minutes to show. The owner asked why every post change takes 10 minutes.
- **Decision:** When the workflow is started by hand (`workflow_dispatch`, which is how the shop script starts it, D-233), the verify job runs only `npm run build:script && npm run build && npm run check:budget`. The code on `main` was already fully checked when it was pushed, and a Publish changes only posts, not code. Pushes and pull requests still run `npm run verify`. The baker's message now says "about 3 minutes".
- **Risk:** someone pressing **Run workflow** by hand on GitHub after a push that failed its checks would deploy that code. Only the owner can do that, and the failed push run is still shown.
- **Cost:** $0; fewer GitHub Actions minutes.
- **Date:** 2026-12-28

## D-238: Reload once when an update replaced a piece of the app (UPDATE-04)
- **Context:** Each deploy gives the app's pieces new file names. A page opened before an update (or during one) can ask for a piece by its old name and fail with "Failed to fetch dynamically imported module". The owner saw this on the blog admin right after a Publish.
- **Decision:** `RouteError` checks the message (`src/pwa/missingPiece.ts`, with Chrome, Safari and Firefox wording). For a missing piece it shows "Loading the latest version" and reloads once, remembering the time in this tab's sessionStorage. Another failure within a minute shows the normal error page, so it can never loop.

## D-239: Blog admin navigation, shared Settings screens and blog updates from Brand and Appearance (BLOG-16)
- **Context:** The owner asked for the blog admin to navigate like the shop admin (side menu, phone tab bar), for About the author, Brand and Appearance as Settings cards, for fewer segmented controls, and for the same logo and icons as the shop admin.
- **Decision:**
  - The blog admin reuses the shop admin's frame styles (`AdminShell.module.css`, `SideNav.module.css`) with its own tabs: Posts (`/admin`, also active while writing a post), Categories and Settings. The side menu is its own chunk so `NavLink` stays out of the first load.
  - `SettingsLinkCard` moved to `src/components/` and is shared by both Settings pages. `BackToMore` goes up one level (`..`), so it returns to `/admin/more` in the shop admin and `/admin/settings` in the blog admin.
  - Brand and Appearance in the blog admin are the shop's own screens (not copies), lazily loaded at `/admin/settings/brand` and `/admin/settings/appearance`. `useAdminContext` moved to `src/admin/shell/adminContext.ts` so they don't pull the shop admin frame in. The blog admin keeps their instant saves going (resumes the save list on open and when back online) and shows the unsent-changes button in its header.
  - The shop script rebuilds the blog after `settings.save` and the logo, header logo, hero and Our story photo actions when a setting the blog shows changed and at least one post is published (`withShopSiteUpdate` in `Blog.ts`). The keys: `business_name`, `tagline`, `hero_text`, `hero_eyebrow`, `hero_icons`, `hero_logo_on`, `hero_logo_shape`, `logo_file_id`, `logo_mask`, `cover_file_id`, `about_text`, `about_image_file_id`, every `header_*` key, `accent_color`, `tint_color`, `secondary_color`, `background_light`, `background_dark`, `card_contrast`, `exact_buttons_light` and `exact_buttons_dark`. Contact details, links, policies and ordering rules aren't on the blog, so they don't. The reply gets an optional `siteUpdate`; a failed or switched-off update never fails the save.
  - The photo Shape picker is a `Chip.Group` (an option picker, plan Section 14), not a segmented control.
  - `index.html` names the favicon with `%BASE_URL%`, so pages under `/admin/` no longer ask for `/admin/icons/favicon.png`. The Home Screen icons were already shared.
- **Risk:** several Brand or Appearance changes in a row start several blog updates; the deploy workflow cancels the older run (`cancel-in-progress`), so the last one wins and the extra runs cost only a few free minutes.
- **Cost:** $0.
- **Date:** 2026-12-29

## D-240: Category pictures, category headings and the blog front page (BLOG-17)
- **Context:** The owner asked for category pages with their own title section (larger than a post's, on the page background or a dark accent, with an icon arc like the shop hero's), a grid of category cards on the blog's front page, pictures or icons for categories, and post cards with a cover, title, first lines and Read more. The owner was away, so these defaults were chosen; each can be changed.
- **Decision:**
  - **Category picture:** each category has an optional cover photo (uploaded like a post cover, checked by the shop script the same way) and 0 or 3 icons from the hero icon list (the admin's picker always has three; the script accepts up to 3 known names and drops the rest). The cover shows on the category's card; the icons show in its heading's arc and on its card when there is no cover. New columns `cover_file_id`, `icons`, `heading_style` on BlogCategories, added by `ensureBlogTabs`; old records and old public copies read as no picture and Page background.
  - **Heading background:** per category, **Page background** (default) or **Dark accent**. Dark accent paints the heading with accent-dark shade 9 and sets the shop's dark-mode role colors on that section only (`data-mantine-color-scheme="dark"` plus the dark role variables inline), whatever mode the reader picked. Shade 9 is the lightest that keeps text at 7:1 and dimmed words and links at 4.5:1 for every accent in the test matrix (shade 8 missed by a hair for an olive accent). High contrast mode isn't applied inside that section.
  - **Category heading:** a `categoryHeading` Band with the post heading's padding, breadcrumbs, the name at the shop hero's title size, the description and the post count. The icon arc sits on the right on wide screens and faintly behind the words on phones; it is decoration only (hidden from screen readers) and absent with no icons. Below it, the category's posts as cards, then "Other categories" links when there are two or more.
  - **Front page:** after the hero, **Browse by category** cards (cover or icons, name, description cut to 2 lines, post count; only categories with posts), then **Latest posts** (the 6 newest). Posts with no category are only reachable from Latest posts, related posts, the sitemap and the feed.
  - **Read more:** post cards end with a Read more that looks like a small light button but is part of the card's one link (hidden from screen readers so the link isn't read twice). The public copy gains a `summary` per post: the post's plain text (photos, embeds and code removed) cut at about 200 characters on a word boundary with "…", used when the baker wrote no summary of their own.
  - SCRIPT_VERSION 0.118.0; MIN_SCRIPT_VERSION stays, because older scripts ignore the new fields.
- **Risk:** a blog built from an older public copy has no first-lines summaries until the script is updated and the blog rebuilt.
- **Cost:** $0.
- **Date:** 2026-12-29

## D-241: One site menu on the shop, drop pages, landing page and blog (NAV-01)
- **Context:** The owner accepted defaults for one site menu ("Works for me", 2026-12-29): Pages that are the same everywhere (Shop, Farmstand only while a drop is open, Blog), On this page jumps, the blog's categories, and a menu on drop pages, which had none.
- **Decision:**
  - **One header for every customer page.** `StoreHeader` gained `pages` (real links) and `groups` (titled link lists); the blog's header is the same component, built into the HTML and brought to life by the existing blog script. The Pages come from `sitePages` in `src/siteMenu.ts`.
  - **Where things sit:** phones get one menu button; its panel lists the Pages first, then On this page. From tablet size up the Pages sit in the header bar. The On this page jumps join the bar from large screens up (1200 px); between tablet and large screens they stay in the menu so the bar doesn't overflow. Before, the jumps were in the bar from tablet size up.
  - **Shop** goes to the shop's home (`/`), which shows the open drop or, with none open, the menu and farmstand. **Farmstand** shows only when the farmstand has its own page (a drop is open and doesn't hide it, same rule as the farmstand page itself). **Blog** goes to `/blog/` on the landing domain (the first `landingHosts` entry in `site.config.json`); it is left out if there is no landing domain.
  - **Current page:** `aria-current="page"` on the page you're on (Shop on the home page, Farmstand on its page, Blog on the blog's front page, a category on its page); `aria-current="true"` for the part of the site you're in (Shop on a drop's own page, Blog and the post's category on a post).
  - **Links inside the shop app** (Shop, Farmstand on the shop's own address) open without reloading the page; links to another address (the landing page's links to the shop, the blog) are plain links.
  - **Blog menu:** its categories with posts, then the Pages. Whether a drop is open is decided when the blog is built, from the published menu it already reads. The blog isn't rebuilt when a drop opens or ends, so Farmstand can be missing or left over until the next blog update; a left-over link lands on the shop's home page, which is safe. Search waits until there are about 20 posts.
  - **Landing page:** the same Pages (it forwards to the drop while one is open, so normally Shop and Blog) and its own jumps, now with Contact. Its jump to the latest posts is called **From the blog** (the section's title) so it isn't confused with the Blog page.
  - **Ended drop pages and the farmstand page** now get On this page jumps too (Menu or Farmstand, and Contact).
- **Risk:** tablet-size screens no longer show the section jumps in the bar; they're one tap away in the menu.
- **Cost:** $0. No new packages; no shop script change.
- **Date:** 2026-12-29

## D-242: The blog front page has its own hero (BLOG-20)
- **Context:** The owner asked for a Settings sub-page for the blog's home page content, "the hero, eyebrow, heading, content, and action buttons", and said "We should not be reusing the storefront homepage content at all for the blog hero section". Then: "Buttons now, go with your suggestions".
- **Decision:**
  - **Own hero, no fallback.** The blog's front page shows `BlogHero`, driven only by the new Home page settings. It never uses the shop's tagline, hero words, eyebrow, cover photo, logo or hero icons. Defaults: eyebrow blank, heading **From the farm**, content blank, no photo, icons off, no buttons. The shop's own hero (`StoreHero`) is unchanged. It uses the storefront hero's classes so it looks like the same site.
  - **Stored** in Settings keys `blog_home_eyebrow`, `blog_home_heading`, `blog_home_text`, `blog_home_image_file_id`, `blog_home_icons` and `blog_home_buttons_json` (a JSON list), saved by the admin-only action `blog.saveHome` (Zod-checked, under the lock, apostrophe-prefixed like every Settings write). The photo must be in the Blog folder, like the author photo; a replaced photo goes to the trash. Saving republishes the public copy and rebuilds the blog.
  - **Buttons:** up to 2; the first filled, the second outlined; plain links since the blog is pre-rendered. Destinations: a **category** (stored by id, published as its address name; shown only while it has posts so the link never goes to a missing page), **See what's new** (`#blog-latest`, shown only when there are posts), **the shop** (the shop address the blog is built with, as the menu's Shop link), or **a web address**. A button with no words isn't shown.
  - **https only:** web addresses must start with `https://` (checked by a pattern, as Apps Script has no `URL`), in the admin, in the script and again when the page is built, so a hand-edited Sheet can't add a `javascript:` or `http:` link. Saving a labelled button whose category was deleted is refused with "That category is no longer there. Pick another one."
  - The front page's share picture is the hero photo when there is one, otherwise the shop's cover as before.
  - SCRIPT_VERSION 0.119.0; MIN_SCRIPT_VERSION stays. An older script answers the new action with "Update your shop script" (as BLOG-14), and its public copy without `home` reads as the defaults.
- **Risk:** until the script is updated and the blog rebuilt, the blog's front page shows only "From the farm" where it used to show the shop's hero.
- **Cost:** $0. No new packages.
- **Date:** 2026-12-29

## D-243: Customer pages update quietly and keep only their own files (PERF-01)
- **Context:** the owner measured the live site: a returning customer saw the shop loader for a long time, then a reload, then the loader again. On every deploy (about 40 a day) the old service worker found the new version; D-172's cover hid the page for up to 15 s while all 271 precached files (about 1.3 MB gzipped, most of it the admin) downloaded, then D-055 reloaded. First visits were fast. Also, every blog Publish (a `workflow_dispatch` rebuild, D-237) got a new run number, so a new app version (D-214), and that number changed almost every file's hash.
- **Decision (owner approved):**
  - **Quiet updates on customer pages.** `UpdatePrompt` applies the cover (D-172) and the reload rules (D-055, D-057, D-191) only on `/admin` addresses. It still checks for new versions everywhere, so the service worker is ready, but customer pages never cover or reload. Moving from a customer page into the admin in the same tab applies the admin rules from then on. UPDATE-04's one-time reload for a missing piece is unchanged. The shop script never refuses an old page (there is no "app too old" check; `MIN_SCRIPT_VERSION` only stops the app using an old script), so an older open page can still send a request.
  - **Fresh pages for customers.** Customer page loads (anything but `/admin`, `/script`, `/blog` and the sitemap, feed and robots.txt) go to the network (`NetworkOnly`), with the kept `index.html` only when the network fails (`precacheFallback`), so offline still works. `directoryIndex: null` and `navigateFallbackAllowlist: [/^\/admin(\/|$)/]` keep the kept page for the admin only. A new service worker waits until the customer's tabs close; the page itself is already new.
  - **Customers keep only their files.** `tools/appFiles.ts` walks the built chunk graph from the entry, following every import but not into dynamic imports of `src/admin/` or `src/blogAdmin/`. The precache keeps those files plus every page, picture and font (`manifestTransforms`): 126 files, 2.26 MB raw, 0.83 MB gzipped, down from 271 files, 3.65 MB raw, 1.32 MB gzipped. Files the baker's screens share with customer pages stay in the precache.
  - **The baker's devices keep everything.** The other 146 files are listed in `sw-app-files.js`, loaded by the service worker (`importScripts`, and precached so the worker changes when the list does). It keeps them in an `app-files` cache, answers them from there first, and drops files no longer listed when a new version takes over. A device counts as the baker's (an `admin-device` cache) once the admin opens and asks for them (`KEEP_APP_FILES`, `src/pwa/keepAppFiles.ts`). After that, each new version downloads all of them before it takes over, like the old precache, so the D-172 cover still covers the whole download and the admin opens offline (D-191).
  - **Same code, same version.** The deploy now checks out the full history and sets `BAKEDESK_DEPLOYMENT_NUMBER` to `git rev-list --count HEAD`. Building the same commit twice gives an identical `dist` (checked: `sw.js` and every file byte-for-byte). Blog files are written after the service worker is made and were never in it.
- **First rollout:** phones on the current version go through one last old-style cover and reload to get this one. On the baker's devices, the admin's other files are downloaded the first time the admin opens after this release (or straight away if it is open when the update arrives); until then an admin screen not yet visited needs a connection.
- **Risk:** on GitHub Pages (10-minute HTTP cache) the list file can be up to 10 minutes old during an update; a missed file still loads from the network. A customer offline on a screen they haven't opened may miss a piece, as before.
- **Cost:** $0. No new packages, services or shop script change.
- **Date:** 2026-12-29

## D-245: One integrated menu on pages with sections (NAV-02)
- **Context:** NAV-01 (D-241) put the Pages (Shop, Farmstand, Blog) in their own group ahead of the page's section jumps, with a divider in the bar, two underlines (the page you're on and the section on screen) and an On this page heading in the phone menu. The owner: "The existing items for the shop need to remain. ADDING items like 'Blog' and 'Farmstand' are fine but it needs to be integrated."
- **Decision:** on a page with section jumps, `StoreHeader` and `NavDrawer` show one list (`nav` named Site): the sections first (Menu, About, Reviews, Contact...), then the other pages in the same style. The page you're on is left out (no Shop on the shop), a page with the same name as a section is left out, and pages carry no `aria-current`, so the only underline is the section on screen. No divider, no heading. The list sits in the bar from large screens (1200 px) and in the menu below that, as the jumps did. Pages without sections (the blog) keep D-241's Pages bar and categories menu. Supersedes D-241's "Where things sit" and "Current page" for pages with sections.
- **Risk:** on tablet-size screens the Pages are now in the menu rather than the bar.
- **Cost:** $0. No packages; no shop script change.
- **Date:** 2026-12-29

## D-244: Our story on the blog, with an optional Full story link (BLOG-26)
- **Context:** the owner: "This could be the 'our story' section from the storefront, and we could enhance it universally with a button to a future 'about us' page on annathanfarms.com for the fuller story."
- **Decision:**
  - **One Our story.** The blog's front page reuses the shop's Our story words and photo (`OurStory`, shared with the storefront and landing page), so the baker writes it once. It sits last, after Latest posts, on a raised band, and is hidden when the story is blank (the same rule as the blog's About page).
  - **Full story link:** one new public Setting, `about_link_url`, blank by default, edited under Our story in Brand. When set, a **Read our full story** outlined button (quiet next to the filled buttons, still clearly a button) shows under Our story everywhere it's shown: the shop, the landing page, the blog's front page and the blog's About page. The About us page itself is not built now.
  - **https only**, checked by one pattern (`src/logic/webAddress.ts`, moved from the blog contracts so the shop's pages don't load the blog's) in the admin, in the script's Settings rule, again when the script publishes the storefront data, and again when a page shows the button, so a hand-edited Sheet can't add a `javascript:` or `http:` link.
  - Brand sends the link only when it changed, so Brand still saves on older scripts (as D-170). The storefront data's `aboutLinkUrl` is optional, so older scripts and published copies read as no button.
  - SCRIPT_VERSION 0.120.0; MIN_SCRIPT_VERSION stays.
- **Cost:** $0. No new packages.
- **Date:** 2026-12-29

## D-246: A Featured story on the blog's front page (BLOG-27)
- **Context:** the owner: "Yes +1 to featured post, would this have its own section for its introduction? That may be a nice way to introduce the topic/contents."
- **Decision:**
  - **Its own section.** The Featured story is a band right after the hero, before Categories: an eyebrow, a heading and optional words from the baker, then one post shown large (photo beside the words from 768 px, stacked below). It's hidden when no post is picked or the post isn't published.
  - **Stored as the post's ID** in own Settings (`blog_featured_*`), so renaming a post's address doesn't lose the pick; readers get its address name only while it's published. The admin can pick only published posts, but keeps showing a pick that went back to a draft, marked hidden, so the baker sees why.
  - **Not repeated.** The featured post is left out of Latest posts (which still shows six).
  - **Bands alternate** raised and plain in order (Featured, Categories, Latest posts, Our story), so two neighbors never share a background. Without a Featured story the page looks as before.
  - `featured` in `blog.saveHome` is optional (left out keeps what's saved), and lists and copies without it read as none, so older scripts and copies keep working. SCRIPT_VERSION stays 0.120.0 (one bump for BLOG-26 to BLOG-29).
- **Cost:** $0. No new packages.
- **Date:** 2026-12-29

## D-247: Keep reading stays in the post's category (BLOG-29)
- **Context:** the owner: "Yes, 'Keep reading' sounds great" and "Sure" to a category label on post cards with a "More from <category>" link. BLOG-08's related posts filled up with other categories when a category had few posts.
- **Decision:**
  - **Same category only.** Keep reading shows up to 3 other published posts from the post's category, newest first, and hides when there are none; it never pads with other categories. "More from <Category> →" always follows when the post has a category, so readers still have a next step. A post with no category keeps See all posts.
  - **Category labels only where categories mix.** Post cards name their category beside the date (plain subtle text, not a link or pill, because the whole card is one link) on Latest posts and the landing page's From the blog. Category pages and Keep reading leave it out, since every card shares one category.
  - The landing page gets the name from the shop script (`blogLatest[].categoryName`, optional), so older scripts and cached pages simply show no label. SCRIPT_VERSION stays 0.120.0 (one bump for BLOG-26 to BLOG-29).
- **Cost:** $0. No new packages.
- **Date:** 2026-12-29

## D-248: Missing app files get a real 404, and the error screen refetches them (FIX-LOAD-01)

- **Why:** Cloudflare Pages serves the app page (status 200) for any missing path when there's no top-level `404.html`. During a deploy a browser could ask for a new piece before it was everywhere, get HTML back, and save it for the zone's 4-hour Browser Cache TTL (and at the edge, and in the service worker's precache). Every later load reused that copy and failed; `location.reload()` didn't bypass it.
- **Decision:** the build writes `404.html` (a copy of `index.html`, not precached) so missing files answer 404 and are never saved. `public/_headers` marks `/assets/*` `public, max-age=31536000, immutable` (file names carry a content hash) and `sw.js` / `sw-app-files.js` `no-cache`. `RouteError` takes the file named in the error (same site, `/assets/*.js|css` only, `missingPieceUrl`), deletes it from every Cache Storage cache and refetches it with `cache: 'reload'` (`refreshAppFile` in `src/api/client.ts`) before reloading, on the automatic reload and on Reload. The one-reload-a-minute guard stays.
- **Owner steps:** Cloudflare > Caching > Configuration > Purge Everything once; Browser Cache TTL set to Respect existing headers so `_headers` applies.
- **Trade-off:** blog-admin deep links on the landing host that have no page copy now load with a 404 status (they still open the app; the service worker usually serves them anyway). They're private admin pages, so search engines don't matter there.

## D-249: A scheduled post is a draft with a time, published by the existing 10-minute timer (BLOG-22)
- **Why:** the owner wants to write a post ahead and have it go live by itself ("publishAt, and the script timer publishes the post and triggers a GitHub dispatch").
- **Decision:** no new status. A scheduled post is `status: draft` with a non-blank `publish_at` (an ISO time). Everything readers see already filters on `published`, so it stays private with no other changes, and older admins and data still read. The baker picks a day and a time in the shop's time zone (the Sheet's, the same zone post days use); the script turns it into an instant (`instantIn`), refuses one that isn't in the future or a post with no writing, and keeps the saved time when an older admin leaves it out. Publishing now clears it; `null` cancels it.
- **Timer:** `publishDuePosts` runs at the start of the existing `publishStorefront` trigger (every 10 minutes, installed with the fast menu copy), so the owner installs nothing new. A post goes out within about 10 minutes of its time, dated the time it was scheduled for (not the run time), so the blog's order matches what the baker picked. All posts due in one run share one public-copy write and one GitHub dispatch; a run with nothing due does nothing. It notes the next scheduled time (or none) in the script cache for up to an hour, and every post save clears the note, so most runs don't read the Posts tab. Apps Script's free quota for timers (90 minutes a day of trigger time) is barely touched: one extra cache read per run.
- **Failures:** the posts stay published when the site can't update. GitHub not set up writes a Log warning that says to tap Update the blog; a GitHub error goes to Problems, as other site updates do.
- **Trade-off:** a schedule changed by hand in the Sheet may wait up to an hour for the timer to notice; saving from the admin is noticed at once. Without the Firestore project (no 10-minute timer), scheduled posts don't publish by themselves; the blog already needs Firestore, so that shop has no blog to schedule for.

## D-250: A recipe card is the post's own copy, saved as JSON in one cell (BLOG-24)
- **Why:** the owner wants **Jump to recipe** on recipe posts ("Yes, 100% necessary") and recipe posts built out. Readers who come back want the recipe without the story; search engines show recipes richly only with schema.org `Recipe` data.
- **Storage:** one recipe card per post, saved as JSON in a new Posts column `recipe_json` (blank for none), checked by `postRecipeSchema` with `RECIPE_LIMITS` (20,000 characters at most, well inside a Sheet cell). JSON starts with `{`, so it never needs the formula apostrophe; the words inside are checked and trimmed by the script. An unreadable cell reads as no card, so a hand edit can't break the post. `blog.savePost` treats a missing `recipe` as "keep", so an older blog admin can't wipe a card.
- **A copy, not a link:** **Start from a recipe** copies a good's ingredient rows, method and notes into the card once. Editing the card never changes the shop's recipe, and later changes to the good don't reach the post. The shop's recipes stay private: the two new actions are admin-only and read-only, and only what the baker saves on the post becomes public. An older good whose steps are only in its recipe Google Doc has them read by the script and returned as plain words (no HTML leaves the script); a Doc that can't be read gives ingredients only.
- **Older scripts:** `blog.list` says `recipeCards: true` from 0.122.0. Without it the editor hides the section and never sends `recipe`.
- **The page:** **Jump to recipe** is a plain link to `#recipe`, so it works with JavaScript off; the id `recipe` is reserved in the body's heading ids. The card sits at the end of the post. **Print recipe** is shown only once the page script runs: it sets `data-print="recipe"` on the page, and `print.css` then hides everything that isn't the card or holds it (`:has`), black on white; the attribute is removed after printing, so the browser's own Print still prints the whole post.
- **Search data:** `recipeData` adds a `Recipe` (name, cover image, description, author, date, ISO 8601 prep, cook and total times, yield, ingredients, `HowToStep` steps or `HowToSection` groups when there are headings, the category) beside the `BlogPosting`, escaped the same safe way (`<` as `\u003c`).
- **Ads (BLOG-23):** the last ad slot sits after the body and before the card. Ads must never go inside the card or beside Jump to recipe or Print recipe.

## D-251: Google AdSense on blog posts only, off until Google approves (BLOG-23)
- **Why:** the owner wants the blog to help pay for itself. Google AdSense is free to join and pays the publisher; no paid service or package is added ($0 rule, D-065). Sources: AdSense site connection https://support.google.com/adsense/answer/7584263, ad units https://support.google.com/adsense/answer/9274025.
- **Off by default:** the blog admin's **Settings > Ads** saves the publisher ID, the in-article ad unit ID and a **Show ads on blog posts** switch (Settings keys `blog_ads_publisher_id`, `blog_ads_slot_id`, `blog_ads_on`). Ads show only when the switch is on and both IDs match Google's shapes (`ca-pub-` and 16 digits; digits). Anything else means no ad code and no reserved space on any page. The script checks the IDs on save, and blanks a hand-typed bad ID in the public copy, so nothing unchecked ever reaches a page's HTML.
- **Where:** only blog post pages. Never the shop, landing page, blog front page, category pages, About, Privacy or either admin. A post with **No ads** (Posts column `no_ads`) shows none.
- **How many and where in the post:** the D-227 rule, unchanged: at most 4; none on posts under 1,000 characters of text, only the end one under 2,000; one after the intro (about 400 characters in), then at least about 3,000 characters (about 3 phone screens) apart, never right after a heading or before a list, and one at the end. The end space sits after the writing and before a recipe card. Nothing goes inside or after the card, so ads are never beside Jump to recipe, Print recipe, the author box, Keep reading or shop buttons.
- **How it looks:** a plain space (no border or background, so it never looks like a post card) with a quiet **Advertisement** label, and 280 px held so the text doesn't jump when the ad arrives. In-article units (`data-ad-layout="in-article"`, `data-ad-format="fluid"`), each pushed once. No pop-ups, sticky, anchor or vignette ads: we only place in-article units; the owner must leave Auto ads off in AdSense.
- **Loading:** Google's script (`adsbygoogle.js?client=…`, async, `crossorigin="anonymous"`) loads only on a post page with at least one ad. There is no Content-Security-Policy to change (`public/_headers` sets only caching).
- **Approval:** Google checks `ads.txt` and the site before approving, so the build writes `/ads.txt` (`google.com, pub-…, DIRECT, f08c47fec0942fa0`) and a `google-adsense-account` meta tag on blog pages as soon as a valid publisher ID is saved, even with ads off. Neither loads anything. Every host of the Cloudflare Pages project serves the root file; the service worker never caches it.
- **Consent:** no custom banner. AdSense's free **Privacy & messaging** tool shows Google's own consent message to visitors in the EEA, UK and Switzerland once the owner publishes a European regulations message (https://support.google.com/adsense/answer/10961068, https://support.google.com/adsense/answer/10960768). The setup guide gives the steps.
- **Privacy page:** there wasn't one, so `/blog/privacy/` is new, linked in every blog footer and in the sitemap. It says orders stay in the baker's Google account, the shop's pages use Google Analytics through Tag Manager with no customer details, and videos use YouTube's privacy-enhanced mode. Once a publisher ID is saved it also explains Google's ads and cookies, linking Google's "How Google uses information from sites or apps that use our services" and ad settings.
- **Rebuilds:** `blog.saveAds` rebuilds the site when the publisher ID changes (ads.txt, the meta tag and the Privacy page), or when what posts show changes and at least one post is published.

## D-252: A post's recipe card is a live link to a good, not a copy (RECIPE-LINK-01; replaces the typed card in D-250)
- **Why:** the owner, on BLOG-24's typed card and Start from a recipe: "THIS SHOULD NOT EXIST, especially for goods that ALREADY HAVE INGREDIENT LISTS. The Goods data is where all of the recipe data should exist initially. Adding them to a post should IMPORT that data, never make the admin duplicate information or processes."
- **Decision:** a post links one good in a new Posts column `recipe_good_id`. The post editor has a **Recipe** picker (None, or a good with ingredient rows, a method, notes or a recipe Doc) and a read-only preview of the card with **Edit in Goods**, which opens the good's Recipe tab in the shop admin. Nothing about the recipe is typed in the blog admin. `blog.savePost` refuses an ID that isn't a good in the shop; blank removes the link and leaving it out keeps it.
- **Built from the good:** `recipeCardFromGood` (`src/logic/postRecipe.ts`) makes the card from the good's name, description, yield, prep and bake minutes, ingredient rows (`formatQty`, "1,000 g Flour, bread flour") and its method (`## ` lines are headings) and notes, clipped to `RECIPE_LIMITS`. It's the same `PostRecipe` shape as D-250, so the blog's card, Jump to recipe, Print recipe, Recipe search data and the ad slot before the card are unchanged. A good needs at least one ingredient and one step to have a card; until then the post shows none and the editor says why.
- **Private stays private:** the blog build can't read Goods, so the shop script builds the card when it writes a post's public copy. Only what the card shows goes out: never costs, internal notes, suppliers, the recipe Doc or photos. The formula-blocking apostrophe is removed. Docs are never read at publish time: a good whose steps are only in its recipe Doc has no card, and the editor points the baker to Goods' existing bring-in-from-Doc step.
- **Keeping up:** the goods actions that can change a card (`goods.save`, `goods.bulkUpdate`, `goods.saveIngredients`, `goods.renameIngredient`, `goods.delete`, `goods.saveRecipeText`) go through `withRecipeSiteUpdate`. It compares each published linked post's card before and after the save, rewrites only the copies that changed and starts one site rebuild, like `withShopSiteUpdate`. It never fails the save, and costs nothing extra when no published post links a recipe.
- **Times:** prep and bake minutes move to the good's recipe (Goods columns `prep_minutes`, `bake_minutes`; whole minutes up to a week, checked by the script). Bake time is the card's cook time in the search data. So that the baker needn't run setup, these two columns are "self-added" (`SELF_ADDED_COLUMNS`): Check for updates doesn't ask for setup when they're missing, reads treat them as blank, and the first recipe save that sets one adds them. Setup still adds them.
- **Old data:** `recipe_json` is no longer read or written; it stays in the Sheet (never delete columns). A post that had a typed card shows none until a good is picked. `blog.recipeSources`, `blog.recipeFromGood` and their contracts are removed; `blog.recipeGoods` (admin-only, read) lists the goods for the picker with the card each would show.
- **Older scripts:** `blog.list` says `recipeLinks: true` from 0.124.0. Without it the editor hides the picker and never sends `recipeGoodId`. Older scripts ignore the times the shop admin sends.

## D-253: A post's recipe card shows the linked good's main photo, not on paper (RECIPE-PHOTO-01)
- **Why:** the owner: "Our recipe card needs to have the image of the good at the top", with more padding and softer borders.
- **Decision:** the shop script adds `imageUrl` to the public card: the good's first photo (the same public link the storefront shows), only if it's a valid https link, else blank. Older public copies without it read as blank. The blog card shows it flush at the top (3:2, cropped to fit); the blog admin's preview shows it too.
- **Keeping up:** the photo actions (`goods.uploadImage`, `goods.addImage`, `goods.removeImage`, `goods.reorderImages`) now also go through `withRecipeSiteUpdate`, so changing or reordering a good's photos refreshes linked posts.
- **Search:** the Recipe structured data lists the good's photo first, then the post cover, each once.
- **Print:** Print recipe leaves the photo off to save ink; prints stay black on white.
- **Look:** the card has more padding (xl, more on wide screens), a thinner, softer border (`--bd-color-border` mixed at 55%) and no accent stripe on top.

## D-254: Pages, starting with Our story, live in the blog (PAGES-01)
- **Why:** the owner wanted a fuller "Our story" page the short About sections can link to, edited on its own in the blog admin, and room for more custom pages "like a WordPress site".
- **Decision:** a page is a row on the **Posts** tab with the new column `kind` = `page` (blank or `post` on older rows means a post), so pages reuse the post editor, photos, body cleaning, public copies and blog rebuilds. New column `show_in_menu`. Pages have no date, category, recipe card, schedule or disclosure, start with ads off (the No ads switch can turn them on), and stay out of featured and Latest posts, category pages and the feed; they are in the sitemap.
- **Our story:** found by its fixed web address `our-story`, which the shop script won't let any page or post change to or from. There is no delete for posts or pages, so it can't be removed. `blog.list` adds it as a draft, in the menu and with no ads, only while no row uses `our-story` (under the lock, so running twice never makes two). No setup run is needed: the two columns are added on the next write, like other new columns.
- **Addresses:** pages live at `/blog/<slug>/`, no top-level addresses or redirects. A page and a post can never share a web address; `about`, `privacy` and `category` are kept for the blog's own pages and are refused with a plain-English message.
- **Menu:** published pages with Show in menu appear after Shop, Farmstand and Blog in the one site menu on every site. The storefront learns them from the published menu copy's new `blogPages` list (older copies read as none).
- **Full story link retired:** the Brand screen's Full story link (BLOG-26) is gone. Read our full story, and the blog byline's More about us, go to `/blog/our-story/` while Our story is published; otherwise the button is hidden and More about us goes to `/blog/about/` as before. The `about_link_url` Setting stays in the Sheet, unread.
- **Words:** the short About sections keep the heading About, with the small eyebrow above it changed from "Our story" to "Who we are", so "Our story" now means the full page. The storefront hero buttons labelled "Our story" still scroll to the About section; left as is (conservative, not asked for).
- **Older scripts:** before 0.126.0 `blog.list` sends no `pages`, so the blog admin's Pages screen asks for the update and hides New page.

## D-255: One set of footer links on every site (FOOTER-01)
- **Why:** the owner noticed the blog footer had page links but no Baker sign-in, while the shop footer had Baker sign-in and no page links.
- **Decision:** every footer (shop, drop pages, farmstand, landing page and blog) shows the same links from `footerLinks` in `src/siteMenu.ts`: **Shop**, **Blog**, **Our story** (only once published), **Privacy**, then **Baker sign-in**. Blog and Privacy are left out when the site has no landing domain.
- **Sign-in goes to the admin on the same domain:** on the shop it opens the shop admin (a full page load, D-206); on the blog and the landing page it opens the blog admin at `annathanfarms.com/admin`.
- **About left out of the footer:** the blog's author page (`/blog/about/`) is still linked from each post's byline and More about us, but not the footer, so the footer matches everywhere and doesn't mix About with Our story.
- **Request and invoice pages** keep just Baker sign-in, as before.

## D-256: The blog tells search the shop is a bakery (LOCAL-01)
- **Why:** the plan's last Phase 5 item: farm details (LocalBusiness data) for local and AI search, next to a Google Business Profile.
- **Decision:** the blog's front page, About page and Our story page carry a schema.org `Bakery` description (`bakeryData` in `src/blog/seo.ts`) with one `@id` (`https://annathanfarms.com/#bakery`): name, web address, logo, and only the contact email, phone and social pages the shop already shows customers. No street address, opening hours or prices: it's a home bakery, and the Google Business Profile (an owner step in `docs/SETUP.md`) is the place to choose what to show.
- **Not on the landing page or shop:** those are built in the browser, not into finished HTML, so the blog's static pages on the same domain carry it. No new package or service.

## D-257: Blog admin saves belong to the app, not the screen (SAVE-APP-01)
- **Why:** the owner: a save "should persist through navigating to other areas of the admin site … otherwise we need alert dialogs". The saves already kept running after leaving, but nothing said so, a failure went unseen, and a Posts list loaded during the save could show the old state.
- **Decision:** every blog admin save goes through `useBlogSave`, keyed under `['blogSave', shopId]`. The header shows Saving… while any is running (`SavingNow`) and the browser asks before closing the tab. A failure after leaving shows a toast that stays. A screen only updates its own form, or moves to the new post, while it's still open. A `blog.list` read that started before a save finished keeps the save's copy.
- **Not chosen:** a "Saving, leave anyway?" prompt. Letting the save finish is simpler for the baker. The shop admin already keeps its saves going with `saveQueue` (FB-08), so it isn't changed.

## D-258: Wait for a just-updated file before reloading (LOAD-02)
- **Why:** right after a deploy, a page could load before all of its new files reached every Cloudflare server. The one quick reload (D-248) could fail the same way, leaving "Something went wrong".
- **Decision:** `refreshAppFile` tries the missing file again after 1, 2, 4 and 8 seconds until a real script or style file comes back (not a page), then reloads. When the browser doesn't name the file (Safari), it waits 3 seconds before reloading. No new package or service.

## D-259: The shop and the blog get separate menus, by audience (NAV-03)
- **Why:** the owner: the shop and blog menus "need to be completely separate. There's too much potential inconsistency or requirements for UX changes that I do not want to unify between them." The bakery and farmstand serve **local** customers; the blog serves a **national or global** audience who can't order from a drop or visit the farmstand.
- **Decision:** replaces the one shared site menu of NAV-01 (D-241) once NAV-03 is built. The shop, drop and farmstand pages keep a one-page menu of section jumps, ending with one Blog link. The blog gets a page-to-page menu: Home, its categories and its menu pages (Our story), which leave the shop menu. The farmstand and drops appear on the blog only in the footer. The footer stays one shared set (D-255), with "Shop" renamed Farmstand. Every link that crosses between the shop and the blog opens a new tab and shows an "opens another site" icon; links within a site stay in the same tab. The owner chose new tabs for the shop's Blog link and the blog's Farmstand link; applying it to every cross-site link keeps it predictable.
- **No blog Shop link yet:** an Amazon storefront can't be read by any allowed means. Amazon's Creators API (replacing the Product Advertising API) is free but needs 10 qualifying sales in 30 days and daily price refreshes, and scraping is against Amazon's rules. The owner: if it needs hacks, no Shop link for now.
- **Built (2026-12-29):** `shopMenuPages` and `footerLinks({ site })` in `src/siteMenu.ts`, `blogMenu` in `src/blog/blogMenu.ts`, and `NewTabMark` in `src/components/`. The footer's Farmstand link goes to `/farmstand` rather than the shop's home page, so it lands on the farmstand while a drop is open (the page shows the home page otherwise).

## D-260: Preview a post in the blog admin without a site build (PREVIEW-01)
- **Why:** the owner wanted to see an unpublished post as it will look "without triggering a full site build … no static HTML, no indexing".
- **Decision:** the post editor's Preview opens a full-screen view inside the blog admin, built from the form's unsaved values with the blog's own header and post page. The writing goes through DOMPurify and the same steps the build uses (`src/blog/postBody.ts`, now shared by `tools/blogContent.ts` and the preview), then is set as HTML. This is the second place allowed to set HTML (after `RecipePreview`; AGENTS.md, ESLint), and only the signed-in baker sees it, showing their own writing. The dompurify package is now used by the blog build and this preview as well. Ad spaces show as labelled empty boxes; no Google ad code loads. Links are switched off so the baker stays in the editor. Posts only; pages have no preview. The preview loads only when opened, so the blog admin's first load is unchanged.
- **Not chosen:** a private web address that renders drafts (it would need the draft to leave the admin, and could be shared or found), or building a hidden static page (needs a site build, which is what the owner wanted to avoid).

## D-261: A short farmstand section on the open drop's page (FS-DROP-01)
- **Why:** after NAV-03 the drop page had no Farmstand jump and no farmstand content. The owner asked for the same idea as the farmstand page's drop callout: "a section that says more items available locally at the farmstand … show the top 3-4 items in that section with a 'view more' button (i prefer that approach)".
- **Decision:** the drop page keeps a Farmstand section in its old place: open or closed status (or the closed notice), location, the first 4 goods with ones still for sale before sold-out ones, and a button to `/farmstand`. It has no search or filters. A Farmstand jump in the menu scrolls to it. The banner still opens the farmstand page, as BAKER_MUST_KEEP K4 says. The section loads with the farmstand's own code, after the page shows.
- **Not chosen:** pointing the banner at the new section (K4 says it opens the farmstand page), or a text-only callout (the owner preferred showing goods).
- **Changed (FS-DROP-02, owner's choice):** the full-size cards competed with the drop's goods. The section now shows 3 goods on small vertical cards and a filled **View all farmstand items** card in the fourth spot, 2 by 2 on phones and one row of 4 on wider screens. The owner asked for "only show 3 items so the fourth card is the 'view all items' card". The View all card shows even when the farmstand has 3 goods or fewer.

## D-262: The farmstand page during a drop has no hero (FS-PAGE-01)
- **Decision:** while a drop is open, `/farmstand` starts with the Farmstand section (the page's only h1), then the open drop callout, then About and the footer. The menu reads Farmstand, Drop, About, Contact.
- **Why:** the owner asked: "I'm not sure it needs the hero section… 1. Farmstand (full menu) 2. Open order for drop (Menu anchor link should say 'Drop'…) 3. About us section 4. Footer". Visitors reach this page on purpose from the banner or the drop page, so the welcome hero repeats what they just saw and pushes the goods down. The header still shows the shop's name and logo, and the drop page keeps its hero.
- **Kept:** BAKER_MUST_KEEP K4, the banner opens the farmstand page.

## D-263: The blog front page's hero can sit on the accent tint (HOME-BG-01)
- **Decision:** the blog admin's Home page has an **Accent background** switch. On, the hero is filled with the same light accent shade as post and page headings (`--mantine-color-accent-1`); off (the default) it sits on the page's background as before. It works with or without a photo.
- **Why:** the owner asked for "an option… to choose whether the Blog homepage hero section is given an accent color, which should be the accent color we use on blog page headings", so a hero without a photo stands out. Reusing the heading shade keeps one accent look across the blog and needs no new colors.
- **Stored as:** Settings key `blog_home_background` (`plain` or `accent`; anything else reads as plain). `blog.saveHome` takes it as optional, so an older app that leaves it out keeps what's saved.
- **Older scripts:** before 0.127.0 the script ignores it, so the switch doesn't stay on after saving.

## D-264: No email sign-ups or Pinterest auto-pins for now (Phase 6 parked)
- **Decision:** no drop-alert emails, no blog newsletter and no Pinterest auto-pinning. Drop news stays on social media; blog readers can follow `/blog/rss.xml` in a feed reader. Order emails are unchanged.
- **Why:** US law (CAN-SPAM) requires a postal address in every marketing email ([FTC guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)). The business is run from home and the owner won't put the home address in newsletters. A USPS PO Box or a registered private mailbox would satisfy the law but costs money, so the owner chose to wait (2026-12-29). The owner also doesn't want Pinterest pins made automatically.
- **If picked up later:** the research favored Brevo's free plan (300 emails a day, 100,000 contacts, no card, RSS campaigns that send only when there's something new, free API). Order emails would stay on the shop script's Gmail so they never share a quota. Get a PO Box first and enter it in Brevo, never the home address. Subscriber emails would be stored at Brevo, an exception to the customer-data rule, which needs the owner's OK.

## D-265: Pickup times on drops, and emailing a drop's customers (DROP-PICKUP-01)
- **Decision:** a drop can have an optional **Pickup from** and **Pickup until**; only the first means one set time. It shows on the drop's page, at checkout, on the customer's order page and in pickup emails. An order's own time wins over the drop's, and the drop's time isn't used for deliveries or for an order moved to another day.
- **Decision:** a **Pickup is ready** email goes out by itself around 8 am on a drop's pickup day. **Email customers** on the drop's page sends a pickup reminder, a pickup is ready email or the baker's own message by hand, to the people she ticks. Send first shows the full email, who gets it and the emails left today; nothing goes out until the second Send.
- **Why:** a customer planned to come at noon when pickup was 2 to 4 pm, and there was no way to say so in the app. The owner chose (2026-12-31): both automatic and by-hand ready emails, times shown everywhere, only fully paid orders, and a checklist of people.
- **Change to K10:** typed words are allowed only in an email sent by hand. The message starts blank every time and is never saved, so an old message can't be repeated. Automatic emails still come only from each order's saved details.
- **Limits:** Gmail's daily limit is shared by every email the shop sends. If there aren't enough left for everyone chosen, nothing is sent. The 10-email reserve (D-067) stops automatic emails only; a send by hand that goes below it gets a warning.
- **No double emails:** the ready email shares the **Pickup and delivery reminders** switch. A ready email sent by hand stops the automatic one; a reminder sent by hand stops the automatic one only from the day before pickup. Each send has a request ID the script remembers for 6 hours, so pressing Send again after a dropped connection emails nobody twice.
- **Test orders:** automatic emails skip them. By hand, a test drop's paid test orders can be emailed, marked Test, so the baker can try it.
- **Stored as:** `pickup_from` and `pickup_until` (`HH:MM`) on Drops, `pickup_ready_sent_at` on Orders (schema 24). The columns add themselves on the first save. The message itself isn't stored.
- **Older scripts:** before 0.128.0 the script ignores the times, and Email customers asks for the newest script.

## D-266: Changing and deleting blog posts in bulk (BLOG-BULK-01)
- **Decision:** the blog admin's Posts page selects posts the way Goods does, with the same bar (now shared as `src/components/SelectionBar.tsx`). One **Actions** button opens Publish, Schedule, Set as draft and Delete. Every action asks first; Delete lists the titles.
- **Decision:** posts and pages can now be deleted, in bulk (posts only) or from the bottom of the editor. Our story can't be, because `blog.list` would only make it again.
- **Why:** the owner asked for both, and chose: one day and time for every scheduled post, unused photos to the Drive trash, Delete page as well, confirming every bulk action, and one Actions button.
- **Skipped, not failed:** a post that can't change (already published, no writing, already gone) is left alone and named with the reason; the rest still change. A published post can't be scheduled until it's set as a draft, as in the editor.
- **Photos:** only photos in the Blog folder that no other post, page, category or setting uses go to the trash. If that step fails, the posts are still deleted and the photos stay.
- **Limit:** 100 posts at a time, so the script finishes in the time Google allows. All of them share one blog update.
- **Older scripts:** before 0.129.0 these actions ask for the newest script.

## D-267: The pickup address is private (DELIVERY-01)
- **Context:** the pickup address was in the storefront's public data and the public menu copy, and checkout showed it. It's the owner's home.
- **Decision:** only a customer whose pickup order is **Paid** (paid in full, not Complete or Canceled) sees it: on their private order page, and in the Payment confirmed, Pickup reminder, Pickup is ready and drop emails, with a maps link. **Pickup instructions** (a shop default a drop can replace) follow the same rule, because they may hold a gate code. Everyone else reads "We'll send the pickup address once your payment is confirmed."
- **Never in:** the storefront reply, the menu copy, request received, invoices, balance reminders, payment not received or the thank-you.
- **How:** one function decides (`src/logic/pickupPlace.ts`, `apps-script/src/OrderPlace.ts`). `setup` marks `default_pickup_address` private, republishes the menu copy and deletes the saved order page copies once. Those copies are only for speed and are rebuilt when needed; no order changes.
- **Consequences:** the baker's own route screen and Google Calendar still use the address. An address that was already public can't be taken back from anyone who saved it.

## D-268: Delivery in an area the baker draws (DELIVERY-01)
- **Decision:** delivery is off by default. The shop sets an area, fee, limit and delivery notes under **Settings > Ordering rules**; each drop can use the shop's choice, offer delivery or not, and have its own fee, limit and time. The area is drawn on a map from a circle, with **no-delivery patches** inside it for places that are hard to reach.
- **One place for pickup and delivery (DELIVERY-02, owner asked):** the switch that shows “Pickup only” or “Pickup or delivery” on the storefront (`hero_show_handoff`) moved from Storefront content to sit under **Offer delivery**. The separate Pickup and delivery page is now part of **Settings > Ordering rules**, so every ordering setting is in one place and the private address is away from website content. Pausing and blocking days still save at once; pickup and delivery use Save. The old page address redirects. Its label changes with that switch.
- **Checkout:** customers choose Pickup or Delivery. Delivery asks for the address and checks it before going on; if it's outside, only Pickup is left. The last screen lets them change the address or switch to Pickup, and shows the fee and the notes with one tick box. The script checks the area, fee, limit and tick again on every order.
- **Not found is not outside:** when the lookup doesn't know an address, or gives matches that disagree, the customer can fix it, choose Pickup or message the baker.
- **Fee:** a flat amount added after tax, shown as its own line. Changing the shop's fee never changes a saved order. The baker can set any fee on an order she enters, and gets a warning, not a stop, for an address outside the area or a full drop.
- **Hand over in person:** a good can be marked **Hand to customer in person**. Its orders swap the "nobody home" note for "please be home", and the order and route remind the baker. The reason is [A.R.S. 36-932](https://www.azleg.gov/ars/36/00932.htm): Arizona wants some home-made foods handed over in person. This isn't legal advice; the owner should ask the health department which goods count.
- **Address lookup:** the [US Census Bureau geocoder](https://geocoding.geo.census.gov/geocoder/), free with no key. Google's own geocoder was ruled out because its terms limit using results with another company's map. Only the street address is sent, from the shop script, never a name, email or order. This is an owner-approved exception to "customer data never leaves the baker's Google account". Checked addresses aren't saved or logged; the answer is remembered for up to an hour under a scrambled key.
- **What a stranger can do:** `delivery.check` answers one word (inside, outside, notFound, unavailable or full), never the area, a distance or the home address. It has the hidden bot field, length limits, 20 new lookups a minute and 300 a day for the whole shop. Reaching a cap stops delivery only, never Pickup. By trying many addresses, someone could slowly guess the area's rough shape; it shouldn't be drawn as a neat circle around home.
- **Not proven yet:** nobody has run the lookup from Google's servers. **Test an address** on the settings screen shows whether it works before delivery is turned on. The lookup is one replaceable function in `Google.ts`.
- **Packages:** `leaflet` 1.9.4 (BSD-2-Clause) draws the map and `@types/leaflet` 1.9.23 (MIT) gives it types. Leaflet loads only when the area map opens in the admin. Map images come from OpenStreetMap under its [tile policy](https://operations.osmfoundation.org/policies/tiles/), with credit shown; one baker drawing an area is light use. If the images don't load, the saved area still works.
- **Stored as:** new private Settings keys, except `delivery_on`; new columns on Drops, Orders and Goods (schema 25). Nothing is renamed or removed.
- **Change to K14:** a drop can offer delivery as well as pickup (owner approved).
- **Older scripts:** before 0.130.0 there's no delivery and the settings page asks for the newest script.

## D-269: A thank-you email that asks for a review (DELIVERY-01)
- **Decision:** the morning after pickup or delivery, once an order is Complete, the customer gets one thank-you email. The main button is **Leave a review**, which opens the storefront's review form. A small line below it offers a tip with the shop's own payment links. Tips are never mentioned before that.
- **Editable words:** the baker edits the subject and message under **Settings > Emails**, with fill-ins for first name, what they ordered and the shop name. This is an owner-approved exception to K10, for this email only. The words are plain text, mistyped fill-ins can't be saved, and the names and items still come from each order.
- **Off until checked:** the switch starts off. Orders more than 3 days past their day never get one, so turning it on doesn't email old customers. Each order gets one at most; test orders get none.
- **Email limit:** thank-yous go last and keep the 10-email reserve (D-067). One that doesn't fit goes the next morning, within the 3 days.
- **No reward for a review**, and the wording doesn't ask for a good one.

## D-270: The landing page is a front door for two audiences (LANDING-01)
- **Problem:** the landing page and the shop had the same hero, so they looked like the same page. Blog readers got one link, and neighbors had no way to the farmstand. While a drop was open, everyone was sent to the shop, including blog readers far away who can't buy.
- **Decision (owner approved):** `annathanfarms.com` has its own full-width photo hero with two equal buttons, **Read the blog** and **Visit the farmstand**. Then come the three newest posts, a Farmstand section for neighbors, About and Contact.
- **Drops:** the landing page never forwards. An open or coming drop is one line at the very top with **See the drop**. This replaces D-226's `redirectToOpenDrop` and `landingMenuPreview`, which are gone from `site.config.json`.
- **Only on the shop now:** the farmstand strip (K4 updated), the gallery and the short menu.
- **Farmstand hidden:** when it's off, or an open drop hides it, its section and link go away and the second button becomes **Visit the shop**.
- **The words stay readable on any photo:** they keep dark-mode colors in both modes, over a deep accent shade that's part of the words' own box. Measured over a pure white photo with six accents, the text is about 5 to 1. The softer text color fell to about 3 to 1, so the hero doesn't use it.
- **Menu:** Blog and Farmstand only, both in the same tab. The landing page belongs to both sites, so D-259's new tabs don't apply here.
- **Stored as:** three new public Settings keys, all optional. A missing key reads as blank, so no setup run is needed. With an older script the page shows its built-in words and no photo.
- **Share preview:** both sites are one build, so `functions/index.ts` writes the landing page's title, words and photo into `/` on the landing address. It uses the public menu copy and falls back to the plain page. Opening `/` on either address now uses one of the 100,000 free [Pages Functions requests a day](https://developers.cloudflare.com/pages/functions/pricing/).
- **Links to a section:** the menu loads after the page, so the browser couldn't find `#farmstand` in time. The storefront now jumps there once the menu has loaded, only for its own section names.

## D-271: A post has an author picked from a list (BLOG-AUTHORS-01)
- **Problem:** every post showed the same About the author section, but more than one person writes.
- **Decision (owner picked):** a list of authors in the blog admin, and an **Author** menu in the post editor. Authors aren't tied to Google accounts, so one person can post for another, and an author needs no access to the admin.
- **New posts start with the author last picked on that device.** A saved post never changes author by itself.
- **The default author** is the section from D-236, with the shop's name. It shows when no author is picked. Its fallback to Our story stays only there: an author never borrows the shop's photo or words, because they'd be shown as that person's.
- **Deleting an author** gives their posts back to the default author and doesn't change the posts' "Updated" dates, because the writing didn't change.
- **What's public:** only authors of published posts, and only their name, words and photo.
- **Stored as:** a `BlogAuthors` tab and `Posts.author_id`. The script adds both on the next blog save, so no setup run is needed. With a script older than 0.132.0 the blog admin hides the list and the menu. `MIN_SCRIPT_VERSION` stays.
- **Not included:** Google account linking, a page for each author, several authors on one post, names on post cards.
