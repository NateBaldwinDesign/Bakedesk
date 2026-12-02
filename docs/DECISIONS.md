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
  - Split by day is on by default and only shows when the dates cover more than one day. When it's on, each day is followed by "Total for" the whole range. Order count and Pieces start on; Item notes start off.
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

## D-069 Phone alerts by Telegram (P6-T03)
- Replaces ntfy (D-065), which isn't free when sending from Google's shared servers. Checked first, as the owner asked: Telegram's Bot FAQ (https://core.telegram.org/bots/faq, "My bot is hitting limits") says bots message people at no cost, and its limits are per bot and per chat (about 1 message a second in one chat), not per server address. BakeDesk sends a few alerts a day. Its Bot API page (https://core.telegram.org/bots/api#getting-updates) says messages to a bot wait at most 24 hours, so the owner taps Connect within a day of tapping Start.
- The owner makes their own bot with @BotFather and pastes its token on More > Alerts. The script checks it with Telegram (`getMe`) before saving and stores the bot's name. The token is in the private `telegram_token` Settings key: the app only ever sees `saved`, `settings.save` can't change it, and it's taken out of any error text.
- **Connect** (new admin action `alerts.connectTelegram`) reads the bot's waiting messages (`getUpdates`), saves the newest private chat (`telegram_chat_id`, `telegram_chat_name`) and says hello there. The screen shows "Connected to NAME" so the owner can tell if a stranger messaged the bot first, and Connect again fixes it. A new token starts unconnected.
- Alerts are one message: the title, then the details, with an **Open in BakeDesk** button when the site address is saved. Invoice-opened alerts arrive without a sound. Still no customer names (D-065).
- Owner chose: turning phone alerts off **keeps** the bot and connection, so turning them back on needs no setup. And `setup` **clears the old ntfy rows**: it takes out `ntfy_topic` and `ntfy_token` and changes a `push_provider` of `ntfy` to `none` (Sheet schema version 2).
- No new permission: Telegram uses the "connect to an external service" permission the script already has. Script 0.28.0. `MIN_SCRIPT_VERSION` is unchanged; on an older script, saving Telegram or tapping Connect asks for a script update.
- The plan sections that still mention ntfy (spec 02, 03, 04, 10, 12, 13) are replaced by this decision.

## Packages

| Package | Why |
| --- | --- |
| `react`, `react-dom` | UI runtime (D-002) |
| `react-router` | Hash routing for GitHub Pages |
| `@tanstack/react-query` | Data fetching and caching |
| `@tanstack/react-query-persist-client` | Keeps the admin's last data so it can be read offline (P1-T09, D-024) |
| `@tabler/icons-react` | Tab bar icons; free, MIT, the icon set Mantine's docs use (P1-T10, D-025) |
| `@mantine/core`, `@mantine/hooks`, `@mantine/form`, `@mantine/dates`, `@mantine/notifications`, `@mantine/modals`, `@mantine/store` | UI layer (D-003) |
| `dayjs` | Required by `@mantine/dates`; used only in `src/components/dates/` |
| `zod` | Request and response validation, shared with Apps Script |
| `dompurify` | Cleans the recipe Doc HTML before `RecipePreview` shows it; loaded only when a preview opens (P3-T01 part 3, D-044) |
| `@fontsource-variable/bitter` | Self-hosted Bitter heading font, OFL-1.1, Latin file only (UI-V01, D-042) |
| `colorjs.io` | Runtime dependency of Chromagentic (D-013) |
| `vite`, `@vitejs/plugin-react` | Dev server and production build |
| `vite-plugin-pwa` | Service worker and web app manifest |
| `postcss`, `postcss-preset-mantine`, `postcss-simple-vars` | Mantine's CSS setup |
| `typescript`, `@types/node`, `@types/react`, `@types/react-dom` | Type checking |
| `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event` | Tests |
| `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `globals` | Linting and the architecture rules |
| `esbuild` | Bundles `src/logic` and the shop script into one Apps Script file |
| `tsx` | Runs the TypeScript tools in `tools/` |
