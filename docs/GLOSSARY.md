# Glossary

Use these exact terms in code, UI copy and docs. If a new idea needs a name, add it here first.

| Term | Meaning | In code |
| --- | --- | --- |
| **Shop** | The baker's business: one Google Sheet, one Drive folder tree and one Apps Script web app, all in the baker's Google account. v1 serves one shop, set by the `SHOP_URL` repository variable. | `SHOP_ID` in `src/config.ts` |
| **Shop ID** | The deployment ID from the shop's web app URL `https://script.google.com/macros/s/ID/exec`. Checked against a strict pattern before any call. | `shopId` |
| **Business details** | Small print the baker adds under **Settings > Brand**, like a cottage food license number, LLC name or a notice their state requires. Shown line by line in the storefront footer (BRAND-DETAILS-01, D-170). | `business_details`, `businessDetails` |
| **Storefront** | The customer-facing home page (`#/`): menu, About, Policies and FAQ, contact, and the order form. Its footer has the 'Baker sign-in' link. | `src/storefront/` |
| **Admin** | The baker's private app at `#/admin`, locked behind Google sign-in. | `src/admin/` |
| **Session** | One signed-in device. The device keeps a random session token; the shop keeps only its hash in the Sessions tab. Lasts 30 days from last use; at most 3. | `src/admin/auth/session.ts`, `apps-script/src/Auth.ts` |
| **Save list** | Changes made in the admin that are on screen but not yet in the Sheet. The device sends them in the background, keeps them while offline and after the app closes, and shows them in the header as **Saving…**, **N unsent** or **N didn't save** (D-134). Use "unsent changes" in UI copy. | `saveQueue`, `useInstantSave`, `UnsentChanges` |
| **Instant save** | A change that shows on screen at once and goes on the save list, rather than waiting for the Sheet. New items, emails, invoices and photos are not instant saves (D-134). | `useInstantSave`, `useInstantSettings` |
| **Pairing code** | An 8-character, one-time code (5 minutes) made under Settings on a signed-in device, used to sign in another device such as the Home Screen app. | `auth.pairCreate`, `auth.pairRedeem` |
| **Site settings** | Values the site is built with, stored as GitHub repository variables (`SHOP_URL`, `GOOGLE_CLIENT_ID`), never in code. | `readSiteConfig` |
| **Shop script** | The Apps Script code running in a shop's Google account. It alone reads and writes the Sheet, Drive and email. | `apps-script/` |
| **Good** | Something the shop sells, such as "Chocolate Chip Cookies". One row in the Goods tab, with an optional Drive photo and recipe Doc. | `Good`, `goodId` |
| **Box** | A good made of other goods at set numbers, like a cookie box with 4 of each kind (also called a flight or sampler). Listed on the Goods screen's **Boxes** tab. Its ingredients and allergens come from the goods in it (BOX-01, D-137). | `kind: 'box'`, `goods.saveBox` |
| **Add-on** | An extra a customer can add to a good or box, like a Gift box, with its own price. It is a Goods row the baker makes on the Goods screen's **Add-ons** tab, but it is never sold on its own: no Menu, Featured, drop, Farmstand or box listing. Charged for every one of the good ordered, and listed just under its good with a **+** (ADDON-01, D-192). | `kind: 'addon'`, `addOnFor`, `addon_for` |
| **Always included (free gift)** | An add-on setting: customers get it free with every one of the good they order and can't take it off, like a free ornament with a box. Shown as **Free gift** (ADDON-02, D-193). | `alwaysIncluded`, `addon_included`, `included` |
| **Add-on options** | The add-ons a good or box offers, picked in its editor, in the baker's order (at most 10). | `addOnIds`, `addon_ids` |
| **Box preview** | Tapping a good in a box's **In this box** list opens a look at that good (photo, description, tags, allergens, ingredients) with no price or Add to order, and **Back to box** returns to the box (BOX-03, D-142). | `BoxItemPreview`, `BoxItem` |
| **Photo stand-in** | The icon shown where a good has no photo: a gift box for a box, otherwise picked from its category or name, like a cookie or a loaf (PHOTO-ICON-01, D-143). | `GoodPhotoStandIn`, `goodIconKind` |
| **Coming soon** | Set automatically, not picked: a good or box whose dates all start later, every good in an upcoming drop, (D-139). | `comingSoon` |
| **Box contents** | Which goods go in a box and how many single pieces of each. One row per good on the BoxContents tab. | `BoxLine`, `boxContents` |
| **Auto allergens** | Allergens the shop finds in a good's ingredient names and adds to its Allergens field when the ingredients are saved, without repeats (ALLERGEN-01, D-138). | `detectAllergens`, `mergeAllergens` |
| **Category** | A group of goods on the storefront menu, such as "Sourdough bread" or "Pies". Each good is in at most one. Managed under Settings > Categories and tags. | `categoryId`, Categories tab |
| **Good panel** | The side panel that slides in when a customer taps a good: photo, details, allergens, ingredients and Add to order (BK-08, SF-R09). The cart opens in the same kind of panel. Old `#/good/GOOD_ID` links open it. | `#/?good=GOOD_ID`, `GoodSheet.tsx`, `SidePanel.tsx` |
| **Tag** | A feature customers can filter the menu by, such as "Gluten free" or "Non-sourdough". A good can have several. Not the same as the status labels on goods. | `tagIds`, Tags tab |
| **Options** | One list of types of the same good, such as Round and Square focaccia. Customers must choose one. All share the good's price, ingredients, recipe, stock and quantity limits (D-202). Separate recipes remain separate goods. | `options`, `option`, `options_json` |
| **Variant** | The saved choice on an order line, such as `Option: Round`, or a historical choice such as `Flavor: Chocolate Chip`. It stays unchanged when the catalog changes. Orders, invoices and production reports show it; the Bake List totals each choice separately. | `variant` |
| **Request bar** | The full-width bar at the bottom of the storefront while the cart or a drop order has items: count, total, View cart or View order, Submit order or Place order, and Cancel (BK-09). | `RequestBar.tsx` |
| **Cart** | What customers call goods they are about to order ("Your cart", "View cart", "Submit order"). Customers see "cart" and "order"; the baker sees unpaid work as a **Request** (D-184). | `useCart`, `RequestSheets.tsx` |
| **Customization request** | A good's **Allow customization requests** setting. When a good in the cart has it on, checkout adds the details step: order questions, notes and inspiration photos. Otherwise that step is skipped and the shop script drops any notes, answers or photos (SF-CHECKOUT-01). | `allow_inspiration_photos`, `allowInspirationPhotos`, `customizationAllowed` |
| **Request** | An order not yet verified fully paid, including partial, unpriced and zero-dollar work. A payment claim or invoice does not change it. | `'Request'` |
| **Open order** | Unfinished work with recorded Payments covering its known positive total. No unpaid Requests in production reports. | `isOpenOrder()`, `fullyPaid()` |
| **Payment deadline** | The saved last day for payment, inclusive in the shop timezone. Default: 3 calendar days before pickup/delivery. Policy and pickup edits do not move existing deadlines. | `payment_due_date`, `paymentDueDate` |
| **Payment overdue** | Unresolved work past its saved payment deadline. Keep the warning until resolved; the baker checks payment and cancels manually. No automatic stock release. | `paymentOverdue`, `overdueCount` |
| **Payment reported** | The customer says they sent money; awaiting the baker's verification. Never proof of payment. | `customer_marked_paid_at` |
| **Invoice token** | A random string of 24 or more characters that lets one customer see one order's invoice. Never derived from the order number. | `invoiceToken` |
| **Open Orders sheet** | The print report of who ordered what, with details, for a date range. | `OpenOrdersReport` |
| **Bake List** | The print report of the total quantity of each item to bake, across all orders, for a date range. | `BakeList` |
| **Accent color** | The one color a baker picks for their shop. Saved as `accent_color` in the Settings tab. Default `#A4462A` (rust red). | `accentColor` |
| **Section gap** | The space between major sections of a screen: 48 px, or 32 px on phones, about 3 times the default spacing (D-109). | `gap="section"`, `--mantine-spacing-section` |
| **Shop theme** | Every color the app uses for one shop, generated by Chromagentic from the accent color, for light and dark mode. | `ShopTheme` |
| **Background tint** | A barely visible hint of color in backgrounds, cards and borders, picked separately from the accent. Saved as `tint_color` (`none` for pure gray). Default warm `#A37640`. | `tint_color` |
| **Role** | A named color with a job, such as `background`, `text`, `accent` or `textOnAccent`. UI code uses roles, never raw colors. | `roles.light.accent` |
| **Palette** | A ten-shade scale (index 0 lightest to 9 darkest) that Mantine needs for each color name, such as `accent` or `gray`. | `palettes.accent` |
| **Brand** | The Settings page for who the shop is: logo, shop name, **Our story** and its photo, contact details and social links (D-110). | `src/admin/settings/BrandScreen.tsx` |
| **Eyebrow** | The small label above a heading, in script on the storefront (D-150). On the storefront hero it is the baker's own words, or the shop name when left blank (D-145). Other section eyebrows are fixed words. | `hero_eyebrow` |
| **Hero icons** | The three faint icons in an arc behind the top of the storefront, left to right. The baker picks them for the shop, and a drop can have its own (D-151). | `heroIcons`, `hero_icons`, `HeroArc` |
| **Section icon** | The large faint icon cropped by the page edge beside each storefront section, taking turns left and right (D-150). | `SectionIcon`, `decorSides` |
| **Separator** | The wheat between two short lines at the top of each storefront band (D-150). | `Separator` |
| **Card contrast** | How much cards and pop-ups stand out from the page background, set on Appearance next to the light and dark mode background lightness. 0 is flat; standard is 5 (D-147). | `card_contrast`, `background_light`, `background_dark` |
| **Secondary color** | An optional second shop color for the small section labels on the storefront and their icons, picked on Appearance. Adjusted if needed so it stays easy to read. With none, the labels are gray (D-144). | `secondary_color`, `--bd-color-secondary-text` |
| **Button color** | Whether buttons use the accent as adjusted for easy spotting (**Adjusted**) or the baker's exact color (**My color**), chosen separately for light and dark mode. | `exact_buttons_light`, `exact_buttons_dark` |
| **Color scheme** | Light or dark. Follows the phone's setting unless the person picks one on that device. | `ColorSchemeName` |
| **Drop** | A planned bake: chosen goods, pickup date and order window. Orders offer Pay now immediately, remain Requests until fully paid, and close checkout after their payment deadline (D-184). | `Drop`, `dropId` |
| **In a drop** | A good in a drop that is upcoming or open. The drop shows and sells it, even if it is Hidden or not for sale, and sets its Status, For sale and Offer it on until the drop is over (BOX-03, D-142). | `holdingDrop`, `useHoldingDrop`, `dropHoldReason` |
| **Drop colors** | A drop's own accent, background tint and button colors, chosen in the drop editor. While the drop is open every customer page uses them; before it opens and after it closes the shop's own colors show. The admin and emails keep the shop's colors. | `DropColors`, `colors`, `dropTheme`, `useDropTheme` |
| **Drop photo** | The optional picture behind a drop's name at the top of the storefront while the drop is showing. Saved in Drive under Storefront/Drops. | `photoUrl`, `photo_file_id` |
| **Hero logo** | The shop logo shown on the bottom edge of the storefront cover photo, when the baker turns it on. Its shape is Circle, Rounded square or Square (D-146). | `heroLogoShape`, `hero_logo_on`, `hero_logo_shape` |
| **Hero image** | The optional wide photo across the top of the storefront. It shows whenever no drop is open; an open drop's **Drop hero** takes its place. Set on Settings > Storefront content and saved in the shop's Drive folder (SF-02). | `heroUrl`, `coverUrl`, `cover_file_id` |
| **Drop hero** | The top of the storefront while a drop is open or coming up: the drop's name, dates, message and photo, with **Shop the drop**. | `DropHero` |
| **Drop page** | One drop's page in the admin (`#/admin/drop?id=`): its details (the drop editor) and a **See orders** link to Orders filtered to that drop (ADMIN-ORDERS-02, D-201). | `DropScreen` |
| **Filter by drop** | The Orders page picker: All orders, one drop, or No drop. Starts on the drop that's open (ADMIN-ORDERS-02). | `?drop=`, `readDropChoice` |
| **Bake & print** | The Print Center page (`#/admin/print`), opened from Orders, for one drop or for dates. Starts on the drop that's open (ADMIN-ORDERS-02). | `PrintPage` |
| **Past drops** | Drops whose pickup day has gone by. They're on the Drops list's **Past** tab; **Current & upcoming** shows first (DROP-DELETE-01). | `dropGroup`, `?show=past` |
| **Delete drop** | Removes a drop for good, from its Details tab. Not allowed while it has real orders that aren't canceled. Its test orders go with it; canceled orders lose their drop (No drop on Orders, D-195). | `drops.delete`, `DeleteDrop.ts` |
| **Orders without a drop** | Orders from before drops, or not tied to one: **No drop** in Orders' Filter by drop. | `?drop=none`, `dropId: null` |
| **Inbox** | The admin tab holding **Messages** and **Reviews**. Its badge counts unanswered messages. | `src/admin/inbox/` |
| **Ordering rules** | Settings group for pausing orders and blocking days (moved from the old Schedule tab). | `OrderingRulesScreen`, `/admin/more/ordering` |
| **Calendar sync** | Copying verified fully paid orders and drops onto the baker's Google Calendar (CAL-01, D-184). Pickups and deliveries with a time are Busy; drop windows and orders with no time are Free all-day reminders. Off by default; set under Settings > Google Calendar. | `src/logic/calendar.ts`, `apps-script/src/Calendar.ts`, `calendar.*` |
| **BakeDesk calendar** | The separate Google calendar called "BakeDesk" that calendar sync uses by default, instead of the baker's main calendar. | `calendar_target`, `calendar_id` |
| **Delivery route** | A day's agreed deliveries in the shortest driving order from the pickup address and back, with Google Maps directions (CAL-02). Shown in the day's Deliveries calendar event and on the Schedule. | `src/logic/route.ts`, `apps-script/src/Route.ts`, `route.get` |
| **Order window** | When a drop takes orders: from its open day to its close day. | `opensOn`, `closesOn` |
| **List view** | The Schedule's list of unfinished orders by the day they're due, overdue first, with drop pickups under their day (SC-01). The other view is the calendar. | `ScheduleList`, `?view=list` |
| **Message to order** | A short storefront form a customer sends to ask the baker about a good that isn't open for ordering. Saved on the Messages tab and listed on Settings > Messages (BK-03). | — |
| **Gallery** | The storefront section of 3 to 6 photos the baker picks under Storefront content, each named after one of her goods (its own photo or one uploaded for the gallery). Shown just before the FAQ; hidden while fewer than 3 photos are of goods on the menu. Saved on the Gallery tab (SF-R03). | `GallerySection`, `gallery.*` |
| **Review** | A customer's 1 to 5 stars, name and a few words, sent from the storefront's **Write a review** button. Saved on the Reviews tab; the baker sees them on Settings > Reviews, best stars first (SF-R10). | `review.submit`, `reviews.*` |
| **Show on storefront** (review) | The switch on a review that puts it in the storefront's Reviews section. At most 6 at once. | `reviews.show` |
| **Farmstand** | The baker's roadside stand. Customers come in person, pay there and buy first come, first served; there's no pickup or delivery. In the admin it's its own tab; on the storefront it's the **Farmstand** section (eyebrow "First come, first served"), after the Menu. Nothing can be ordered online from it (D-155). | `src/admin/farmstand/`, `src/storefront/Farmstand.tsx`, `farmstand` |
| **Farmstand item** | A good the baker puts at the farmstand, with a status (**Available**, **Sold out** or **Coming soon**) and an optional count left. Its photo, name and price come from Goods. Saved as a list in the `farmstand_goods_json` setting. | `FarmstandItem`, `farmstandItemSchema` |
| **Buy in person only** | The badge on every farmstand item on the storefront, in place of an **Add to order** button. | `Farmstand.tsx` |
| **Open until** | The time the farmstand closes itself. Opening sets it from the usual closing time; closing clears it. The storefront treats the farmstand as closed once that time has passed, even if nobody tapped Close. No one gets reminders (D-155). | `farmstand_open_until`, `openUntil`, `isFarmstandOpen` |
| **Usual closing time** | The time of day, picked on the Farmstand tab, that sets **Open until** each time the baker opens the farmstand. | `farmstand_close_time` |
| **Farmstand switch** | The one-tap Open/Close control in the admin top bar (a switch on wide screens, a small pill on phones) and on the Farmstand tab (D-156). | `FarmstandSwitch` |
| **Farmstand banner** | The thin strip at the top of the storefront that says "Farmstand is currently open!" or "Farmstand is closed, come back soon!" and jumps to the Farmstand section when tapped. It replaced the News banner; the baker can't write her own banner (D-157). | `FarmstandBanner`, `farmstandBannerText` |
| **Now taking orders** | The badge in the drop hero while a drop is open (D-157). | `DropHero` |
| **Visible sections** | The switches under **Settings > Storefront content** that show or hide each storefront section: Coming soon drop, Featured items, Menu, Farmstand, About, Reviews, Gallery, Policies, FAQ and Special request panel. Each section's own page has the same **Show on storefront** switch. The hero and footer always show (D-158). | `VisibleSections`, `SectionSwitch`, `section_*_on` |
| **Test link** | The secret storefront address on the Drops screen that turns on test mode. Making a new one stops the old one (TEST-01, D-174). | `TestLinkCard` |
| **Test mode** | The storefront as seen through the test link: test drops are open and requests always work. A notice says so, with Leave test mode. | `TestModeNotice` |
| **Test drop** | A drop with its Test switch on. Only test mode shows it. Turn the switch off to go live. | `drop.test` |
| **Test order** | An order placed in test mode. It sends real emails marked Test order but stays out of stock, reports and prints. Delete test orders removes them. | `order.isTest` |

