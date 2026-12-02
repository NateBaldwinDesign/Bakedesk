# Backlog

Cards follow `docs/templates/task-card.md`. Work top to bottom; a card may start when every card it depends on is done. Later-phase cards are stubs: expand each into a full card (goal, spec files, skills, files, acceptance criteria) at the start of its phase.

## Done

| ID | Title | Notes |
| --- | --- | --- |
| T0-01 | Agent operating system | `AGENTS.md`, `CLAUDE.md`, `docs/spec/`, glossary, decisions, backlog, templates, first skills |
| T0-02 | Guardrails | `npm run verify`, ESLint architecture rules, color-literal check, package check, bundle budget, CI deploy |
| P1-T01 | Project scaffold | Vite, React, TypeScript strict, Chromagentic submodule (D-013) |
| P1-T02 | Theme pipeline | `buildShopTheme()`, `npm run theme:default`, generated olive theme, contrast and color-blind tests |
| P1-T03 | Mantine layer | `mantineTheme.ts`, `ShopThemeProvider`, color-scheme manager, notifications and modals providers |
| P1-T04 | App shell and routing | Hash routes, `AppShell` with the bottom tab bar, placeholder screens, storefront and invoice route shells |
| P1-T05 | PWA shell | Manifest, placeholder icons, iOS head tags, service worker with update prompt, version under More |
| P1-T06 | API client and Connect | Envelope and error handling, connected-shops store, Connect screen (replaced by P1-T06b) |
| P1-T06b | One shop, storefront home (D-019 to D-021) | Site settings from GitHub variables (`readSiteConfig`), storefront at `#/` with a 'Baker sign-in' footer link, invoice at `#/i/:token`, admin 'not set up' screen and shop name from `ping`; Connect screen and shop store removed; plan updated with Storefront content, FAQ, featured goods and reorder |
| P2-T01 (part) | Script bundle and `ping` | `npm run build:script`, `apps-script/src/Main.ts` with `ping`, Google adapter |
| P2-T01 | `setup()`: tabs, columns, default Settings | `src/logic/schema.ts` (tabs, columns, default Settings), `apps-script/src/Setup.ts`, `setup` editor function, `setup.run` admin action and the **Set up my Sheet** button. Drive folders and triggers moved to later cards (D-029). Script 0.3.0. Owner confirmed the tabs and columns in his Sheet. The button hides once setup is done; a second run is checked by running `setup` in the Apps Script editor |
| P2-T02 | Sheet helper layer | `src/logic/sheetCells.ts` (cell rules: money in cents, yes/no, dates, times, JSON, formula blocking), `apps-script/src/Table.ts` (`readTable`, `appendRow`, `updateRow`, `logLine`). Bad rows are skipped and logged (D-030). Script 0.3.1 |
| P2-T04 | Logic: availability, totals, aggregation | `src/logic/model.ts`, `availability.ts`, `totals.ts`, `reports.ts`, tested against the Section 9.5 fixture in `tests/fixtures/seed.json`. Open details decided in D-031 |
| P2-T05 | Theme in the shop script, cached 6 hours; admin `settings.get` returns the settings and theme | `apps-script/src/Theme.ts`, `Settings.ts`, script 0.4.0. A bad `accent_color` falls back to olive with one Log warning. Details in D-032 |
| P2-T03 | Every admin action refuses callers without a valid session | Tested for all admin actions in `apps-script/src/SetupData.test.ts` |
| P2-T06 | Saves for settings, categories, adjustments and blocked dates; `system.checkUpdate` | `apps-script/src/SetupData.ts`, `Settings.ts`, `src/logic/setupContracts.ts`, script 0.5.0. Details in D-033 |
| P3-T05 | Appearance: accent picker, light and dark preview, reset, light or dark per device; the admin repaints in the Sheet's accent | `src/admin/settings/AppearanceScreen.tsx`, `settingsApi.ts`, `saveShopTheme`. Logo and cover photos wait for Drive (P0-S5). Details in D-034 |
| P3-T04 | Schedule: pause switch, month calendar with order counts, day sheet with capacity used and block or unblock | `src/admin/schedule/`, `src/components/dates/`, `schedule.get` in `apps-script/src/Schedule.ts`, script 0.6.0. The day's order list, stock left and Print this day wait for P3-T02, P3-T01 and P4-T01. Details in D-035 |
| P3-T06 | Storefront content: About, Policies, FAQ, contact and social links | `src/admin/settings/StorefrontContentScreen.tsx`, `faq.list`, `faq.save`, `faq.reorder` in `apps-script/src/SetupData.ts`, script 0.7.0. The About photo waits for P0-S5. Details in D-036 |
| P3-T02 (part 1) | Orders list (Requests, Open, Complete, All, search, refresh) and read-only order detail | `src/admin/orders/`, `orders.list` and `orders.get` in `apps-script/src/Orders.ts`, script 0.8.0. The editor is part 2. Details in D-037 |
| P3-T02 (part 2) | Order editor: new and edit, customer suggestions, items with options, answers, adjustments, deposit, live totals, warnings with "Save anyway" | `src/admin/orders/OrderEditorScreen.tsx`, `orderForm.ts`, `orders.editorData` and `orders.save` in `apps-script/src/OrderEditor.ts`, script 0.9.0. Details in D-039 |
| UI-R01 | Responsive admin: side navigation from tablet size up | `NavLink` side navigation from 768 px, bottom tabs on phones, content capped at 960 px, wider storefront and invoice on tablets. `frontend-design` and UI/UX Pro Max skills added. Details in D-038 |
| UI-V01 | Visual refresh: "farmstand market sign" | Bitter heading font, soft badges, grouped Orders list, iOS-style tabs, frosted bars, radius by size. Details in D-042 |
| P3-T01 (part 1) | Goods list (search, category, status, for sale) and good editor (Overview and Sale settings: price, quantity, options, available days and dates, stock) | `src/admin/goods/`, `goods.list` and `goods.save` in `apps-script/src/Goods.ts`, script 0.10.0. Photos (part 2) and recipes (part 3) wait for the owner. Details in D-040 |
| P3-T01 (part 2) | Goods: add or replace a photo, saved in the baker's Drive; Test photo links screen for P0-S5 | `src/admin/goods/GoodPhoto.tsx`, `PhotoCheckScreen.tsx`, `photo.ts`, `goods.uploadImage` in `apps-script/src/GoodPhotos.ts`, `src/logic/drive.ts`, script 0.11.0. Details in D-041 |
| P3-T01 (part 3) | Goods: Recipe tab with ingredients scaled by batch, "Make recipe Doc" in the baker's Drive, and a cleaned preview | `src/admin/goods/RecipeTab.tsx`, `RecipePreview.tsx`, `recipeForm.ts`, `apps-script/src/Recipes.ts`, `DriveFolders.ts`, `src/logic/recipe.ts`, script 0.12.0. Details in D-044 |
| UI-R02 | Page tabs as nested side navigation links on tablets and wider | Orders lists (`?view=`), Goods lists (`?status=`) nest under their section; the good editor keeps its own tabs in `src/admin/shell/SideNav.tsx` (lazy); tabs only on phones. Details in D-043 |
| P3-T03 | Payments and status changes: Send invoice, record deposit or payment (with "Save anyway" above the balance), remove a payment, Mark complete, Change status, Cancel order | `src/logic/payments.ts`, `src/admin/orders/OrderActions.tsx`, `apps-script/src/Payments.ts`, script 0.13.0. Emailing the invoice waits for P5. Details in D-045. Follow-up (script 0.14.0): Record deposit / Mark as paid buttons and "Payment so far" on new orders (D-046) |
| P3-T07 | Featured goods and reorder: a star on each good and a Featured switch in the editor; Reorder mode with Move up / Move down for the storefront goods | `src/admin/goods/ReorderGoods.tsx`, `GoodsScreen.tsx`, `apps-script/src/Goods.ts` (`goods.reorder`, `goods.setFeatured`), script 0.15.0. No drag package (owner's choice). Details in D-048 |
| P4-T01 (part 1) | Print Center: Open Orders sheet with date presets, status and column switches, Print and Download CSV; Print this day on the Schedule | `src/admin/print/`, `src/logic/printCenter.ts`, `src/styles/print.css`, `reports.orders` in `apps-script/src/Reports.ts`, script 0.16.0. The Bake List is part 2. Details in D-049 |
| P4-T01 (part 2) | Print Center: Bake List with Split by day (then a range total), Order count, Pieces and Item notes switches, Print and Download CSV | `src/admin/print/BakeListSheet.tsx`, `bakeListCsv` in `src/logic/printCenter.ts`. Uses `goods.list`, so no script change. Details in D-050 |
| P4-T02 | Live report tabs in the Sheet: "Report: Open Orders" (one row per item) and "Report: Bake List", with From, To and include switches | `src/logic/sheetReports.ts`, `runSetup` in `apps-script/src/Setup.ts`, script 0.17.0. Details in D-051 |
| P5-T01 (part 1) | Storefront page: header, News, paused notice, Featured, Menu with category chips, About, Policies, FAQ, Contact; public `storefront.get` with a 1-minute cache | `src/storefront/Storefront.tsx`, `apps-script/src/Storefront.ts`, script 0.18.0. Details in D-052 |
| P5-T01 (part 2) | Good sheet (details, options, quantity, note, Add to request) and the request cart with a bottom bar and an estimated total | `src/storefront/RequestSheets.tsx`, `src/storefront/cart.ts`. Details in D-053 |
| P5-T01 (part 3) | Request form page (`#/request`: day, pickup or delivery, questions, contact, review) and public `order.submit` with spam limits; Ordering settings (pickup address, delivery, terms) | `src/storefront/RequestScreen.tsx`, `apps-script/src/OrderSubmit.ts`, script 0.19.0. Details in D-054 |
| P5-T01 (part 4) | Up to 3 inspiration photos on the request form (when a good allows them), saved in Drive by `order.submit`; shown on the order page, tap to zoom | `src/storefront/RequestPhotos.tsx`, `src/admin/orders/InspirationPhotos.tsx`, script 0.20.0. Details in D-056 |
| P5-T02 | Full `order.submit` rules: questions for certain goods or categories (storefront, script and order editor); every order that isn't canceled holds "total" stock, canceling gives it back. Question price add-ons skipped for now (owner's idea below in Later) | `src/logic/questions.ts`, `apps-script/src/Stock.ts`, script 0.21.0. Details in D-059 |
| P5-T03 (part 1) | Customer's private order page (`#/i/CODE`): status, items, estimate or invoice totals, Pay with Venmo, Cash App, PayPal or Zelle, "I sent payment", Cancel my order until something is paid; View your order after a request; Copy customer link and a Canceled by customer badge for the baker | `src/invoice/InvoiceScreen.tsx`, `src/logic/invoice.ts`, `apps-script/src/Invoice.ts`, script 0.22.0 (run setup for the new column). Details in D-061 |
| P5-T03 (part 2) | Payment methods screen under More: deposit (percent, flat or none), Venmo, Cash App, PayPal and Zelle, with a warning when a name can't make a pay button; Payment notes shown to customers on their order page | `src/admin/settings/PaymentMethodsScreen.tsx`, `apps-script/src/Invoice.ts`, script 0.23.0. Details in D-062 |
| P5-T03 (part 3) | Receipt print: "Print or save receipt" on the customer's order page and "Print receipt" on the baker's order screen, once any payment is recorded. Black on white, with items, totals, payments and balance | `src/components/Receipt.tsx`, `src/styles/print.css`. No script change. Details in D-063 |
| P5-T04 | Customer emails: "Send invoice" and "Record deposit"/"Mark as paid" can email the customer (a checkbox, on by default) from the baker's Gmail in the shop's accent color, with a link to their order page; "Text the link" opens Messages with the order link ready | `apps-script/src/Notify.ts`, `src/admin/orders/OrderActions.tsx`, script 0.24.1 (replace `appsscript.json`, run `authorize` to approve email). Details in D-064 |
| P6-T01 | Owner alerts: email and ntfy phone alerts for a new request, the first time a customer opens their invoice, and "I sent payment"; tapping one opens the order. Alerts screen under More with switches, ntfy setup steps and a private topic to copy, and Send a test alert. Phone alerts leave out customer names. Settles P0-S3 (ntfy; the owner's tap-through check is still due) | `apps-script/src/Alerts.ts`, `src/admin/settings/AlertsScreen.tsx`, script 0.25.1 (tap Save alerts to store the site address; optional ntfy access token). Details in D-065 |
| P6-T02 (part 1) | Weekly Sheet backup (Sunday 9 pm, keeps 4) and More > Backups with Back up now | `apps-script/src/Backups.ts`, `src/admin/settings/BackupScreen.tsx`, script 0.26.0 (paste the new `appsscript.json` and run `authorize`). Details in D-066 |
| UI-C01 | Chromagentic 1.0.0-beta.0: colors rebuilt on the engine's recommendations (lighter page, softer main text, engine shade steps, calmer tints; input borders kept at 3:1) | `vendor/chromagentic`, `src/logic/theme.ts`, regenerated default theme, script 0.26.1 (paste the new script). Details in D-067 |
| P6-T02 (part 2) | Customer reminders at 8 am: a balance reminder 2 days before the order date and a pickup or delivery reminder the day before (switches under More > Alerts, both on). Orders with no email show "Needs reminder" with Text reminder. Reminders keep the last 10 emails of the day for invoices and alerts, and the owner is told when some wait | `apps-script/src/Reminders.ts`, `src/logic/reminders.ts`, script 0.27.0 (paste, deploy, run `setup`). Details in D-068 |
| P6-T03 | Phone alerts by Telegram instead of ntfy: the owner pastes a bot token from @BotFather, taps Start in the bot, then Connect; the screen shows who it's connected to. No customer names. `setup` clears the old ntfy rows | `apps-script/src/Alerts.ts`, `src/admin/settings/AlertsScreen.tsx`, script 0.28.0 (paste, deploy, run `setup`). Details in D-069 |
| UI-L00 | UI library evaluation: Mantine against shadcn/ui. Keep Mantine and build a design layer; switch only if the UI-L01 trial fails | `docs/UI_LIBRARY_EVALUATION.md` (measurements, problem diagnosis, part-by-part comparison, restyle plan, shadcn migration guide). Details in D-070 |
| UI-L01 | Restyle: Caladea headings and Source Sans 3 body text, rust-red default accent with warm swatches, gray chrome, pill buttons, no outlines on cards or dividers; admin frame with a floating tab pill on phones and a floating page panel on wide screens; saving overlay covers the whole content area; main lists load in the background | `src/theme/` (`design.css`, `parts/`, `mantineTheme.ts`, `fonts.css`), `src/logic/theme.ts`, `src/admin/shell/`, `src/components/ContentBusy.tsx`, script 0.28.1. Details in D-071, D-072, D-073. **Owner check:** iPhone and desktop, light and dark; existing shops tap **Reset to rust red** on Appearance |
| BK-01 | Orders complete themselves: each morning, Paid and Confirmed orders whose date has passed become Complete; finished orders with money still owed show **Balance owed** | `src/logic/autoComplete.ts`, `apps-script/src/Reminders.ts` (`runAutoComplete`), Orders list and order screen, script 0.29.0 (paste and deploy). Details in D-075. **Owner check:** the morning after an order's date, it's under Complete |
| BK-04 | News banner gets optional **Show from** and **Show until** dates on Storefront content; it hides itself after the last day | `src/logic/banner.ts`, `apps-script/src/Settings.ts`, `apps-script/src/Storefront.ts`, `src/admin/settings/StorefrontContentScreen.tsx`, script 0.30.0 (paste and deploy). Details in D-077 |
| BK-05 | Clearer "when it's available" for goods: **Offer it on** Every open day, Certain days of the week or Certain dates; dates are picked by tapping the first and last day of a range | `src/admin/goods/GoodEditorScreen.tsx`, `src/admin/goods/goodForm.ts` (`addDateRange`), `src/components/dates/DateRangePicker.tsx` (loaded on its own). No script change. Details in D-078. **Owner check:** on iPhone, pick a range and remove one day |
| BK-02 | Drops: the baker sets up a drop (goods, order dates, pickup day, per-drop limits) on Settings > Drops; customers order and land on their order page to pay, with no review. It opens and closes on its own dates | `src/logic/drops.ts`, `apps-script/src/Drops.ts`, `apps-script/src/OrderSubmit.ts`, `src/admin/drops/`, `src/storefront/`, script 0.32.0 (paste, deploy, run setup). Details in D-082. **Owner check:** run a test drop on iPhone |
| BK-03 | Storefront as a gallery: every good shows **Order**, **Sold out** or **Message for availability**; customers send a short **Message to order**, saved on the Messages tab, shown on Settings > Messages and sent to the owner alert | `src/storefront/goodAction.ts`, `MessageForm.tsx`, `apps-script/src/Messages.ts`, `src/admin/messages/`, script 0.33.0 (paste, deploy, run setup). Details in D-083. **Owner check:** on iPhone, send a message from a good that's off its dates |
| BK-06 | Sold-out alerts: when a storefront request takes the last of a good (or of a day's number), the baker gets one email and phone alert; a switch on More > Alerts turns it off | `src/logic/soldOut.ts`, `apps-script/src/OrderSubmit.ts`, `apps-script/src/Alerts.ts`, `src/admin/settings/AlertsScreen.tsx`, script 0.31.0 (paste and deploy). Details in D-079. **Owner check:** sell out a test good and see the alert |
| UI-L07 | Desktop layout: storefront in full-width bands with a 72rem content column, edge-to-edge cover photo, About photo beside its text, Policies and FAQ beside Contact, wider goods grids; sheets become centered 36rem dialogs from tablet size up; inspiration photos open in a dialog on wide screens; admin forms stop at 44rem | `src/storefront/Storefront.tsx`, `src/components/StandalonePage.tsx`, `src/theme/parts/surfaces.module.css`, `src/admin/shell/AdminShell.module.css`. Details in D-076 |
| UI-L09 | One Save button pattern: every admin edit page uses `EditPage` (Save top right in a sticky header on wide screens; floating above the tab pill on phones until its place at the end of the form scrolls into view); Save greyed out until something changes; **Leave without saving?** prompt; sheet Saves pinned to the sheet's bottom edge; lint blocks other submit buttons in the admin | `src/components/EditPage.tsx`, `src/components/SheetSave.tsx`, `eslint.config.js`, Payment methods, Storefront content, Alerts, Appearance, good editor and order editor screens. No script change. Details in D-080. **Owner check:** on iPhone, scroll a long form and see Save float above the tab pill, then settle at the end (light and dark, larger text); on a computer, Save stays top right while scrolling; change something, tap another tab, and see the prompt |
| UI-L10 | Pure neutral grays for the app chrome (no warm tint); the More tab renamed **Settings**, and its screen turned into a grid of link cards (icon, title, one-line description; one to three columns by screen width) with Devices in its own card | `src/logic/theme.ts`, `src/theme/generated/`, `src/admin/settings/MoreScreen.tsx`, `DevicesSection.tsx`, `BackToMore.tsx`, `src/admin/shell/AdminShell.tsx`, docs. Script 0.32.1 (theme code only). Details in D-081. **Owner check:** paste script 0.32.1; look at the storefront and admin in light and dark and see neutral grays; open Settings on a computer (cards in a grid) and on iPhone (one column, nothing covered by the tab pill) |
| SF-01 | Storefront header and logo: the baker uploads a logo (Settings > Storefront content); the storefront has a sticky header bar with logo, name and tab-style section links (a menu button on phones); **Featured items** comes before the Menu; more space on desktop; the logo is the tab icon and iPhone Home Screen icon | `src/storefront/StoreHeader.tsx`, `NavDrawer.tsx`, `src/admin/settings/ShopLogo.tsx`, `apps-script/src/ShopPhotos.ts`, `src/components/useShopIcon.ts`, script 0.34.0 (paste, deploy). Details in D-084. **Owner check:** upload a see-through PNG logo, then add the storefront to an iPhone Home Screen |
| UI-L11 | Order detail redesign: filled status colors per stage (none use the accent), customer name as the title, one action row with ⋯ for less common steps, customer link buttons in Contact, sections grouped by space, two columns on wide screens | `src/admin/orders/OrderDetailScreen.tsx`, `OrderActions.tsx`, `OrderStatusBadge.tsx`, tests, docs. Details in D-085. **Owner check:** open an order in each status on iPhone and a computer, light and dark; Pending Deposit reads clearly; Mark as paid is under ⋯ before the deposit |
| BK-07 | Categories and tags: Settings > **Categories and tags** adds, edits, hides and orders both; the good editor's Category list has **Add new category…**, and goods get tag chips with **Add new tag…** and a **Show ingredients on the storefront** switch | `apps-script/src/SetupData.ts`, `Goods.ts`, `src/logic/schema.ts` (Tags tab, `tag_ids`, `show_ingredients`; schema 5), `src/admin/settings/CategoriesScreen.tsx`, `NameSheet.tsx`, `categoriesApi.ts`, `src/admin/goods/GoodEditorScreen.tsx`, script 0.35.0 (paste, deploy, run setup). Details in D-087. **Owner check:** on iPhone, add a category from a good's Category list and a tag from its Tags, in light and dark |
| BK-08 | Each good on its own page (`#/good/GOOD_ID`): photo, price, tags, description, when it's offered, quantity available, allergens, ingredient names (when **Show ingredients** is on), then options, quantity, note and Add; the Menu filters by category and by tags (all must match), with **Clear filters**, and keeps its filters and scroll spot when you come back | `src/storefront/GoodScreen.tsx`, `menu.ts` (`filterMenu`), `goodLabels.ts`, `GoodCard.tsx`, `Storefront.tsx`, `src/routes.tsx`, `apps-script/src/Storefront.ts` (tags and ingredient names), script 0.36.0 (paste, deploy). Details in D-089. **Owner check:** on iPhone, open a good from the menu, add it, and check you land back at the same spot; pick a category and a tag, open a good, go back and check the filters stayed; light and dark |
| BK-09 | Request bar: the floating request button is now a full-width bar (Mantine `ActionBar`) at the bottom of the menu and good pages with the item count, total, **View request**, **Submit request** and **Cancel** (asks first); a drop order gets its own row above it (**View order**, **Place order**) | `src/storefront/RequestBar.tsx`, `RequestSheets.tsx` (Cancel dialog), `Storefront.tsx`, `GoodScreen.tsx`, `Storefront.module.css`. No script change. Details in D-090. **Owner check:** on iPhone (Home Screen app too), add a good and check the bar sits above the home bar and never hides the footer; tap View request, Submit request, and Cancel (both Keep it and Yes); with a drop order and a request, check both rows; light and dark |
| DR-01 | Drop-led storefront: one drop at a time (overlapping dates refused); the drop leads the page with its own hero (name, dates, message, optional **drop photo**, **Shop the drop**); while it is open the page shows only its goods and its own **Featured items** (a **Feature it** switch per good); an upcoming drop gets a teaser; outside a drop every good offers **Message to order** (storefront Requests off by the `storefront_requests` setting) | `src/logic/drops.ts`, `apps-script/src/Drops.ts`, `Storefront.ts`, `OrderSubmit.ts`, `src/admin/drops/DropPhoto.tsx`, `src/storefront/DropHero.tsx`, `goodAction.ts`; script 0.37.0, schema 6 (paste, deploy, run setup). Details in D-088. **Owner check:** a test drop with and without a photo on iPhone, light and dark |
| SF-02 | Storefront hero image: Settings > Storefront content > **Hero image** adds, replaces or removes a wide photo across the top of the storefront; it shows by default and an open drop's hero takes its place | `src/admin/settings/ShopHero.tsx`, `settingsApi.ts`, `apps-script/src/ShopPhotos.ts` (`settings.uploadHero`, `settings.removeHero`), `src/logic/setupContracts.ts`; script 0.38.0 (paste, deploy). Details in D-091. **Owner check:** on iPhone, add a hero image and see it on the storefront in light and dark; open a test drop and see the drop's hero replace it |
| SF-03 | Shopping words on the storefront: customers see **Add to order**, **Your cart**, **View cart** and **Submit order** instead of "request"; "Request" stays the baker's status in the admin | `src/storefront/` (GoodScreen, RequestBar, RequestSheets, RequestScreen, Storefront, requestForm), `src/invoice/InvoiceScreen.tsx`, `src/logic/storefrontContracts.ts`, `apps-script/src/OrderSubmit.ts`; script 0.38.0. Details in D-092. **Owner check:** on iPhone in light and dark, add a good, tap View cart, Submit order, and read the checkout, "Order sent" and invoice pages |
| GD-01 | Remove good options: no option groups or choices in the good editor, storefront or order editor; a variant is its own good. Old orders keep their saved choice in `variant`; `options_json` stays in the Sheet unused | `src/logic/` (model, totals, availability, goodsContracts, orderContracts, storefrontContracts, schema), `src/admin/goods/goodForm.ts`, `src/admin/orders/` (orderForm, OrderEditorScreen), `src/storefront/` (GoodScreen, cart, RequestScreen, RequestSheets, requestForm, goodAction), `apps-script/src/` (Goods, Storefront, OrderSubmit, OrderEditor); script 0.39.0 (paste, deploy). Details in D-093. **Owner check:** on iPhone, open a good on the storefront and add it (no choices shown); open an old order that had a choice and see it still listed, then save it and check the choice and price stay |
| GD-02 | Good editor redesign: photo, name, description and category above hug-width tabs (beside the photo on wider screens); full-width Save pages; roomier Sale settings and Recipe cards with stronger headings; paired and three-across fields; "When it's available" as a segmented control (picker on phones); no chosen-date list (tap a day off, or Clear all dates); Save good stays on the Recipe tab, disabled while editing ingredients; small helper buttons; app-wide small outlined switch; size-follows-importance rule | `src/admin/goods/` (GoodEditorScreen, GoodSection, GoodEditor.module.css, RecipeTab, GoodPhoto), `src/components/` (EditPage.module.css, dates/DateRangePicker), `src/theme/` (mantineTheme, parts/controls.module.css), AGENTS.md, `mantine-ui` skill. Details in D-094. **Owner check:** on iPhone at 390px, light and dark: the editor layout, a switch on and off (outline visible, no dot), Replace photo and Add new tag are small but easy to tap, the "Offer it on" picker, tapping a chosen day takes it off; on a laptop, the fields sit beside the photo and tabs hug their labels |
| GD-03 | Help text under fields app-wide; good editor: Tags under Category, Allergens and Show ingredients on the Recipe tab, no Overview tab, Your notes hidden (kept in the Sheet) | `src/theme/mantineTheme.ts`, `src/admin/goods/` (GoodEditorScreen, GoodEditor.module.css, goodsViewParam). Details in D-095. **Owner check:** on iPhone and a laptop, light and dark: Sale settings fields line up in rows; help text reads under each field on other screens too (Settings, order form); Tags under Category; Allergens and the switch at the top of Recipe and saved by Save good |
| UI-H1 | One H1 per admin page (page title), section titles H2; heading sizes grow on larger phones, tablets and desktops | `src/theme/design.css`, `src/components/EditPage.tsx`, `ScreenPlaceholder.tsx`, `src/admin/shell/AdminShell.tsx`, admin screens. Details in D-096. **Owner check:** at 390 px, on a tablet and on a 1200 px+ desktop, light and dark: page titles are the largest text and step up in size; card titles stay modest; the shop name in the top bar still looks right and fits |

## Next

### T0-03 Cold-start test (owner)
- **Goal:** prove a fresh agent can work from `AGENTS.md` and the skills alone.
- **How:** start a new agent session with only the repo and the card "Add a Settings key and show it under More". Compare the result and its session report with the rules.
- **Acceptance:** the change follows the rules and the report is filled in. If not, fix `AGENTS.md` or the skills, not the code.
- **Human check needed:** yes, the owner reviews `AGENTS.md` and the skill list.
- **Depends on:** T0-01.

### P0-S1 Script round trip
- **Goal:** confirm the site can call a shop script from iPhone Safari and the installed app.
- **Spec:** 02, 06, 12. **Skills:** `apps-script-endpoint`, `ios-pwa-check`.
- **How:** deploy `dist-script/shop.gs` to a test Sheet (Execute as: Me, Access: Anyone), set it as `SHOP_URL` in `.env.local` and open `#/admin`.
- **Acceptance:** `ping` succeeds with no CORS errors in both. Result logged in `DECISIONS.md`.
- **Human check needed:** yes, on the owner's iPhone. **Depends on:** none.
- **Status (Nov 30):** `ping` works from the deployed site in Chrome on the iPhone, the installed app and the desktop browser. Still to confirm: iPhone Safari.

### P0-S2 Google sign-in
- **Goal:** pick a sign-in path that survives relaunch in the installed app.
- **Spec:** 05, 12. **Skills:** `security-review`.
- **Acceptance:** sign-in works in Safari and the installed app; the session survives relaunch; the pairing code works; `Session.getEffectiveUser().getEmail()` returns the owner inside the web app.
- **Human check needed:** yes; needs the `GOOGLE_CLIENT_ID` repository variable (see `docs/SETUP.md`). **Depends on:** P0-S1.
- **Status (Nov 30):** sign-in works on the deployed site and in the installed app (script 0.2.4), and `getEffectiveUser()` returns the owner. The owner confirmed the session survives closing and reopening the installed app. Still to confirm: a pairing code works on the iPhone.

### P0-S3 Push
- **Goal:** choose ntfy or OneSignal web push as the default alert method.
- **Acceptance:** a test alert reaches a real iPhone and taps through to a deep link. **Human check needed:** yes.

### P0-S4 Printing
- **Goal:** confirm `window.print()` and Save as PDF from the installed app, portrait and landscape, with the app in dark mode.
- **Acceptance:** a readable black-on-white printout with repeating header rows. **Human check needed:** yes.

### P0-S5 Drive assets
- **Goal:** choose a Drive image URL style and confirm uploads and Doc export.
- **Acceptance:** one URL style loads reliably in the installed app; a 1,600 px base64 JPEG uploads through `doPost`; a Doc exports to HTML. **Depends on:** P0-S1.
- **Status:** photo part done (2026-11-30): uploads work, and both link styles load in the Home Screen app, so the app keeps Style A (`drive.google.com/thumbnail`). The Doc export is built in P3-T01 part 3; the owner checks the recipe preview on the iPhone.

### P0-S6 Owner setup run-through (owner)
- **Goal:** time setup by following `docs/SETUP.md`. **Acceptance:** under 15 minutes, friction noted. **Depends on:** P0-S1.

### P0-S7 Bundle check in Apps Script
- **Goal:** confirm Zod and Chromagentic run inside Apps Script.
- **How:** paste the `build:script` output (with `buildShopTheme` added in P2) into a test project; time a cold and a cached theme build.
- **Acceptance:** `doGet` and `doPost` work; `buildShopTheme('#4F5D2F')` matches Node exactly; under 1 second cold. Otherwise use the S7 fallback in plan Section 12.
- **Depends on:** P0-S1.
- **Status:** done. Same colors as Node; first build 220 ms, from cache 45 ms; the 1 MB script pastes fine (D-026).

### P0-S8 Mantine and the storefront budget
- **Goal:** decide how the storefront and invoice pages meet their budget (D-017).
- **Today:** about 181 KB gzipped JS against 120 KB; CSS 41 KB.
- **Try in order:** `zod/mini`; move `ModalsProvider` and `DatesProvider` into admin routes; per-component Mantine CSS; then ask the owner whether to raise the budget.
- **Acceptance:** a recorded JS and CSS budget, enforced by `tools/check-budget.ts`. **Stop and ask** if 120 KB cannot be met.
- **Status:** done. The owner set 185 KB, now enforced; moving `ModalsProvider` to admin brought the storefront to 172 KB (D-027).

### P1-T07 Google sign-in, session and pairing ✅ Done
- **Goal:** the baker signs in with Google and stays signed in; a pairing code moves the session into the installed app.
- **Spec:** 05, 08, 11. **Skills:** `admin-screen`, `security-review`.
- **Acceptance:** plan Phase 1 "Done when": signs in and shows an empty Orders screen. Admin screens show only the sign-in screen until signed in; the storefront and invoice never need sign-in.
- **Note:** the shop script checks the sign-in token's `aud` against the client ID, so `npm run build:script` must read `VITE_GOOGLE_CLIENT_ID` (or the script reads a script property) and the owner re-pastes the script after setting it.
- **Depends on:** P0-S2. **Stop and ask** before changing anything in Section 5.
- **Done:** `auth.login`, `auth.pairRedeem` (public) and `auth.session`, `auth.logout`, `auth.pairCreate` (need a session) in the shop script; sign-in screen, admin gate, and Devices under More. Owner check on a real iPhone still to do (see the session report). Covers the session check part of P2-T03.

### P1-T08 Install banner ✅ Done
- **Goal:** on admin routes in Safari, a dismissible "Tap Share, then Add to Home Screen" banner, hidden when standalone and never on storefront or invoice routes.
- **Spec:** 11. **Skills:** `admin-screen`, `ios-pwa-check`.
- **Done:** `InstallBanner` in the admin frame, shown only on iPhone or iPad in Safari after sign-in; 'Got it' hides it for good on that device. Text also points to Pair a device. `ios-pwa-check` skill written. Owner check on a real iPhone still to do.

### P1-T09 Offline banner and persisted cache ✅ Done
- **Goal:** read-only offline mode from the persisted TanStack Query cache, with an offline banner.
- **Spec:** 11. **Note:** needs new packages (a TanStack persister); log them in `DECISIONS.md`.
- **Done:** `@tanstack/react-query-persist-client` with our own persister on `src/storage.ts` (D-024); saved for 7 days, cleared by a new version or sign-out; never saves the session check. `OfflineBanner` and `useOnline()` in `src/components/`; Pair a device is off while offline.

### P1-T10 Tab bar icons ✅ Done
- **Goal:** icons on the bottom tabs. Needs an icon source; pick a free icon set or inline SVGs and log it.
- **Done:** Tabler icons above each label (D-025).

### P1-AUDIT Sign-in and setup audit fixes ✅ Done
- **Goal:** fix the findings in `.impeccable/audit/2026-11-30T18-10-13Z__src-admin.md` that fit Phase 1.
- **Done:** no "Phase N" words in the app; standalone pages have an h1; plainer "This site isn't linked to your shop yet" copy; View storefront moved to the admin header; sign-out asks first; the pairing code has a Copy button and a live countdown; Orders shows a "Getting your shop ready" checklist until the shop script says setup is complete.
- **Not done, owner decision needed:** "Signed in as (email)". The shop script never sends the owner's email back (security rules), so showing it means changing that rule.

### P1-T11 Remaining skills ✅ Done
- **Goal:** write the skills not yet created: `sheet-schema-change`, `storefront-and-invoice`, `print-report`, `drive-and-docs-assets`, `security-review`, `onboarding-docs` (owner setup guide). Write each one just before the first card that needs it.
- **Done:** all six written in `.claude/skills/` and listed in `AGENTS.md`. Update each one when its first card starts if the code has moved on.

## Baker feedback (from Bakesy)

From the baker's interview (D-074). Protect `docs/BAKER_MUST_KEEP.md` in every card. Each card lists open questions; ask the owner at the start of the card.

BK-01 and BK-02 are done (see Done).

### BK-02 Drops (pre-orders)
BK-02 is done (see Done).

### BK-03 Storefront as a gallery when ordering is closed
BK-03 is done (see Done).

BK-04 is done (see Done).

### BK-05 Clearer "when it's available" for goods
BK-05 is done (see Done).

### BK-06 Sold-out alert to the baker
BK-06 is done (see Done).

### BK-07 Categories and tags
BK-07 is done (see Done).

### BK-08 Each good on its own page, and menu filters
BK-08 is done (see Done).

### BK-09 Request bar
BK-09 is done (see Done).

## Later phases (stubs)

| ID | Title | Depends on |
| --- | --- | --- |
| P5-T01 | Storefront (all Section 10.1 sections) and request form with abuse protection | P0-S8, P3-T01, P3-T06 |
| P7-T01 | Owner setup guide with screenshots, setup error messages, update checker, `CHANGELOG.md` | P2-T01 |
| P8-T01 | Extras by value (Section 12, Phase 8). "Instant-invoice goods" is replaced by Drops (BK-02, D-074) | P5-T04 |
| UI-L02 | Inputs and forms restyle: inputs, switches, segmented control, shared `Field` row (evaluation 8.4) | UI-L01 (owner keeps Mantine) |
| UI-L06 | Import only the Mantine CSS files in use instead of `styles.layer.css`; record CSS size before and after; check every screen in a browser for missing styles (D-071) | UI-L01 |
| UI-L03 | Feedback and overlays restyle: alerts, toasts, dialogs, confirm, sheets; decide swipe-to-close (evaluation 8.5) | UI-L01 |
| UI-L04 | Layout pass: `Page`, `Section`, `GroupedList` parts; remove hand-set spacing on every screen | UI-L02, UI-L03 |
| UI-L05 | Update spec 14, the `mantine-ui` skill and AGENTS.md for the design layer | UI-L04 |
| UI-L08 | Desktop follow-ups from the D-076 review: Orders list and order details side by side on wide screens; request form with the request summary beside the form on desktop; keyboard shortcut to save in the editors | UI-L07 |
| UI-S01 | Only if UI-L01 fails: switch to shadcn/ui following evaluation Section 9 (needs package and budget approval first) | UI-L01 (owner chooses shadcn) |
| Idea | Add-ons as goods of their own, chosen per good, with suggestions such as a discount for 3 or more (owner, P5-T02; replaces question price add-ons) | P5-T02 |
