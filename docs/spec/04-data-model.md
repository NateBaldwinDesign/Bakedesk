## 4. Data model (Google Sheet)

**Conventions:** header row in row 1, frozen. The script finds columns by header name, never by position, ignores unknown columns, and tolerates manual edits made in Sheets (validate on read). Dates are text `YYYY-MM-DD` and times `HH:MM` in the shop's timezone (a Settings value), never JavaScript Date objects. Money is stored in dollars with two decimals but computed as integer cents. Booleans are `TRUE`/`FALSE`. JSON columns hold compact JSON. IDs are short random strings; orders also get a readable number like `2026-0042`. Every tab has `created_at` and `updated_at` unless noted. All writes run inside `LockService.getScriptLock()`.

`setup()` creates every tab with headers, default Settings, the Drive folders (Section 7) and the triggers, and is safe to run twice.

**Settings** (`key, value, public`): `business_name, tagline, hero_text, hero_show_lead_time, hero_show_handoff, hero_show_location, hero_location, hero_logo_on, hero_logo_shape (circle|rounded|square), about_text, about_image_file_id, about_link_url, policies_text, cta_on, cta_title, cta_text, cta_button, contact_email, contact_phone, social_links_json, business_details, timezone, currency, logo_file_id, cover_file_id, accent_color, tint_color, exact_buttons_light, exact_buttons_dark, background_light, background_dark, card_contrast, announcement_text, announcement_on, announcement_from, announcement_until, paused, lead_time_days, max_orders_per_day, booking_horizon_months, deposit_mode (percent|flat|none), deposit_value, terms_text, terms_required, default_pickup_address, delivery_on, venmo_handle, cashapp_cashtag, paypal_handle, zelle_contact, payment_notes, order_counter, notify_email_on, notify_sold_out_on, push_provider (none|ntfy|onesignal), ntfy_topic, drive_root_id, drive_goods_photos_id, drive_inspiration_id, drive_recipes_id, drive_receipts_id, drive_backups_id, script_version, schema_version`. Only rows with `public = TRUE` reach the storefront. `contact_email` and `contact_phone` are what the baker chooses to show customers; they are blank by default and never filled from the owner's Google account. `social_links_json` is an array of up to 8 `{label, url}` pairs; the script accepts only `https://` URLs. `business_details` is up to 500 characters of footer small print, like a cottage food license number or LLC name, with line breaks kept. `about_link_url` is an optional `https://` web address for the shop's fuller story (BLOG-26); when set, a Read our full story button shows under Our story on the storefront, landing page and blog.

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

**Posts** (BLOG-02, D-229; BLOG-22, D-249; BLOG-24, D-250; BLOG-23, D-251; RECIPE-LINK-01, D-252): `post_id, slug, title, excerpt, blog_category_id, status, body, cover_file_id, cover_alt, published_at, disclosure, publish_at, recipe_json, no_ads, recipe_good_id, created_at, updated_at`. `no_ads` is `TRUE` to keep ads off the post. `recipe_good_id` is blank, or the good whose recipe is the post's recipe card: a live link, so the shop script builds the public card from the good each time it writes the post's copy, and saving the good updates it. `recipe_json` (BLOG-24's typed card) is no longer read; old values stay in the Sheet. `disclosure` is `TRUE` to show the affiliate disclosure at the top of the post (BLOG-10). `publish_at` is blank, or the ISO time a draft publishes by itself (a scheduled post); the shop script's 10-minute timer publishes it and clears it. `status` is `draft` or `published`; `body` is HTML of at most 45,000 characters so it fits one Sheet cell. Publishing also writes the public copies `blog/current` (every published post's summary and the categories) and `blogPosts/{slug}` (one post's body), which anyone may read.

**RecipeIngredients:** `good_id, line_no, ingredient, qty, unit, note`

**FormQuestions** (order-level questions): `question_id, label, print_label, type (choice|text|longtext|number|date), options (pipe-separated, optional +amount), required, scope (all|good|category), scope_ids, sort, active`

**BlockedDates:** `date, reason`

**Drops** (pre-orders, D-082): `drop_id, name, message, pickup_date, opens_on, closes_on, goods_json, ended`. `goods_json` lists each good with optional `minQty`, `maxQty` and `qty` (how many in all). An order from a drop stores its `drop_id`. Since DR-01 (D-088) it also has `photo_file_id` (the drop photo in Storefront/Drops), each `goods_json` item has `featured`, drops may not overlap, and the storefront shows one drop: an open drop's hero, its Featured items and its goods replace the cover, Featured and Menu; an upcoming drop gets a teaser hero. Settings key `storefront_requests` (default FALSE) turns storefront Requests on; while off, goods outside a drop offer only Message to order.

**Messages** (Message to order, D-083, D-198): `message_id, good_id, good_name, name, email, phone, message, answered, archived, created_at, updated_at`. Written by the public `message.send`; the baker reads active messages in Inbox > Messages. Blank `archived` cells mean active. Archived messages keep their contents and answered state and appear only in Inbox > Archived.

**Gallery** (storefront Gallery, D-116, D-162): `gallery_id, good_id, image_file_id, sort, caption, created_at, updated_at`. `image_file_id` is blank when the photo is the good's own. Good-linked photos use the good's current name; standalone uploads leave `good_id` blank and require an uploaded photo and a caption of up to 160 characters. Standalone photos do not depend on a good's status. `setup` adds the caption column without moving or changing existing cells.

**Reviews** (Customer reviews, D-116, D-198): `review_id, stars, name, review, shown, archived, created_at, updated_at`. Written by the public `review.submit`; the baker shows up to 6 active reviews in Inbox > Reviews. Blank `archived` cells mean active. Archiving sets `shown` to FALSE; restoring leaves it FALSE. Archived reviews never reach the storefront.

**Adjustments:** `adj_id, name, kind (tax|fee|discount), mode (flat|percent), amount, taxable (fees only), coupon_code, active, auto_apply`

**Customers:** `customer_id, name, email, phone, notes_internal, first_order_date` (upserted by email or phone on each order)

**Orders:** `order_id, order_number, status, source (customer_form|manual|instant), customer_id, customer_name, customer_email, customer_phone, due_date, due_time, fulfillment (pickup|delivery|shipping), address, answers_json, customer_notes, internal_notes, photo_file_ids, subtotal, adjustments_json, total, deposit_required, amount_paid, balance_due, invoice_token, invoice_sent_at, invoice_first_viewed_at, customer_marked_paid_at, paid_at, completed_at, receipt_pdf_file_id, canceled_by_customer_at, balance_reminded_at, pickup_reminded_at, drop_id`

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

