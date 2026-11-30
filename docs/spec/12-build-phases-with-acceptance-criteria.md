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

