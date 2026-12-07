## 4. Data model (Google Sheet)

**Conventions:** header row in row 1, frozen. The script finds columns by header name, never by position, ignores unknown columns, and tolerates manual edits made in Sheets (validate on read). Dates are text `YYYY-MM-DD` and times `HH:MM` in the shop's timezone (a Settings value), never JavaScript Date objects. Money is stored in dollars with two decimals but computed as integer cents. Booleans are `TRUE`/`FALSE`. JSON columns hold compact JSON. IDs are short random strings; orders also get a readable number like `2026-0042`. Every tab has `created_at` and `updated_at` unless noted. All writes run inside `LockService.getScriptLock()`.

`setup()` creates every tab with headers, default Settings, the Drive folders (Section 7) and the triggers, and is safe to run twice.

**Settings** (`key, value, public`): `business_name, tagline, hero_text, hero_show_lead_time, hero_show_handoff, hero_show_location, hero_location, hero_logo_on, hero_logo_shape (circle|rounded|square), about_text, about_image_file_id, policies_text, cta_on, cta_title, cta_text, cta_button, contact_email, contact_phone, social_links_json, business_details, timezone, currency, logo_file_id, cover_file_id, accent_color, tint_color, exact_buttons_light, exact_buttons_dark, background_light, background_dark, card_contrast, announcement_text, announcement_on, announcement_from, announcement_until, paused, lead_time_days, max_orders_per_day, booking_horizon_months, deposit_mode (percent|flat|none), deposit_value, terms_text, terms_required, default_pickup_address, delivery_on, venmo_handle, cashapp_cashtag, paypal_handle, zelle_contact, payment_notes, order_counter, notify_email_on, notify_sold_out_on, push_provider (none|ntfy|onesignal), ntfy_topic, drive_root_id, drive_goods_photos_id, drive_inspiration_id, drive_recipes_id, drive_receipts_id, drive_backups_id, script_version, schema_version`. Only rows with `public = TRUE` reach the storefront. `contact_email` and `contact_phone` are what the baker chooses to show customers; they are blank by default and never filled from the owner's Google account. `social_links_json` is an array of up to 8 `{label, url}` pairs; the script accepts only `https://` URLs. `business_details` is up to 500 characters of footer small print, like a cottage food license number or LLC name, with line breaks kept.

**`accent_color`** (public): the shop's one chosen color as `#RRGGBB`, default `#A4462A` (rust red, D-071). It is the only color stored anywhere; every other color is generated from it (Section 15). On read, the script accepts `#RGB` or `#RRGGBB` (any case) and normalizes to uppercase `#RRGGBB`; anything else falls back to the default, writes a Log row, and shows the baker a 'Your accent color in the Sheet isn't valid' notice under More. The v2 keys `brand_primary` and `brand_background` are removed; if a v2 sheet has `brand_primary`, the migration copies it into `accent_color`.

**`tint_color`** (public): the background tint, chosen apart from the accent (D-097). `#RRGGBB` or the word `none`; blank means the default warm tint `#A37640`. Only its hue is used, kept barely visible, for backgrounds, surfaces, text and borders. An unreadable value falls back to warm and shows a notice on the Appearance screen; `settings.save` refuses it.

**`background_light`, `background_dark`, `card_contrast`** (public): how light the page is in light mode (whole number 90 to 100) and dark mode (10 to 25), and how far cards and pop-ups step from it (0 to 15, read as 1.00 to 1.15). Blank means standard: 99, 15 and 5 (D-147). `settings.save` refuses other values.

**`exact_buttons_light`, `exact_buttons_dark`** (public, default `FALSE`): `TRUE` keeps the baker's exact accent on buttons in that mode instead of the one adjusted for contrast against the page (D-108). Button text still reads at 4.5:1. High-contrast modes always use the adjusted color.

**Categories:** `category_id, name, description, sort, active`

**Tags** (BK-07; storefront filters such as Gluten free): `tag_id, name, sort, active`

**Goods** (the catalog; one row per good): `good_id, name, description, category_id, image_file_id, image_url, recipe_doc_id, recipe_url, yield_qty, yield_unit, allergens, internal_notes, sellable, status (Active|Hidden|Archived), price_type (fixed|variable|none), price, unit_label, pieces_per_unit, min_qty, max_qty, qty_step, options_json, allow_inspiration_photos, featured, available_dates, available_weekdays, stock_mode (none|total|per_date), stock, instant_invoice, sort, tag_ids (tag IDs separated by `|`), show_ingredients`. Goods with `sellable = FALSE` (for example a frosting) appear only in the catalog and recipes. Archived goods stay so old orders keep their history.

`options_json` is no longer used (D-093): goods have no options, and a different flavor or size is its own good. The column stays so old data is untouched. Older order lines keep their saved choice as `variant`, for example `Flavor: Chocolate Chip`; new lines leave it empty.

**Faq** (Policies and FAQ section): `faq_id, question, answer, sort, active`

**RecipeIngredients:** `good_id, line_no, ingredient, qty, unit, note`

**FormQuestions** (order-level questions): `question_id, label, print_label, type (choice|text|longtext|number|date), options (pipe-separated, optional +amount), required, scope (all|good|category), scope_ids, sort, active`

**BlockedDates:** `date, reason`

**Drops** (pre-orders, D-082): `drop_id, name, message, pickup_date, opens_on, closes_on, goods_json, ended`. `goods_json` lists each good with optional `minQty`, `maxQty` and `qty` (how many in all). An order from a drop stores its `drop_id`. Since DR-01 (D-088) it also has `photo_file_id` (the drop photo in Storefront/Drops), each `goods_json` item has `featured`, drops may not overlap, and the storefront shows one drop: an open drop's hero, its Featured items and its goods replace the cover, Featured and Menu; an upcoming drop gets a teaser hero. Settings key `storefront_requests` (default FALSE) turns storefront Requests on; while off, goods outside a drop offer only Message to order.

**Messages** (Message to order, D-083): `message_id, good_id, good_name, name, email, phone, message, answered, created_at, updated_at`. Written by the public `message.send`; the baker reads them on Settings > Messages.

**Gallery** (storefront Gallery, D-116, D-162): `gallery_id, good_id, image_file_id, sort, caption, created_at, updated_at`. `image_file_id` is blank when the photo is the good's own. Good-linked photos use the good's current name; standalone uploads leave `good_id` blank and require an uploaded photo and a caption of up to 160 characters. Standalone photos do not depend on a good's status. `setup` adds the caption column without moving or changing existing cells.

**Reviews** (Customer reviews, D-116): `review_id, stars, name, review, shown, created_at, updated_at`. Written by the public `review.submit`; the baker shows up to 6 on Settings > Reviews.

**Adjustments:** `adj_id, name, kind (tax|fee|discount), mode (flat|percent), amount, taxable (fees only), coupon_code, active, auto_apply`

**Customers:** `customer_id, name, email, phone, notes_internal, first_order_date` (upserted by email or phone on each order)

**Orders:** `order_id, order_number, status, source (customer_form|manual|instant), customer_id, customer_name, customer_email, customer_phone, due_date, due_time, fulfillment (pickup|delivery|shipping), address, answers_json, customer_notes, internal_notes, photo_file_ids, subtotal, adjustments_json, total, deposit_required, amount_paid, balance_due, invoice_token, invoice_sent_at, invoice_first_viewed_at, customer_marked_paid_at, paid_at, completed_at, receipt_pdf_file_id, canceled_by_customer_at, balance_reminded_at, pickup_reminded_at, drop_id`

**OrderItems:** `order_id, line_no, good_id, good_name (snapshot), variant, qty, unit_price, line_total, item_note, due_date, order_status`. The last two columns are copies the script refreshes on every order change, so the baker can build their own pivot tables and reports directly in Sheets. Custom one-off lines (no good) are allowed on manual orders.

**Payments:** `payment_id, order_id, date, amount, method (venmo|zelle|cashapp|paypal|cash|other), note`

**Sessions:** `token_hash, device_label, created_at, last_used_at, expires_at`

**Log:** `ts, level, action, message` (trim to 2,000 rows)

### Status model

`Request` (customer submitted, not approved) → `Pending Deposit` (invoice sent, deposit not received) → `Confirmed` (deposit received) → `Paid` (balance cleared) → `Complete` (handed off). `Canceled` can be set from any status and releases reserved stock and capacity.

Every new storefront order, including drops and test orders, starts as `Request` with no invoice sent. The baker reviews it and taps **Send invoice** to move it to Open and make payment available. Drops still use their own pickup day and require the full amount after approval; they never skip review (D-175). Existing orders are not reset.

**Automatic transitions:** payments reaching `deposit_required` move `Pending Deposit` to `Confirmed`; payments reaching `total` move the order to `Paid`. If `deposit_mode` is `none`, sending an invoice goes straight to `Confirmed`. The baker can always override a status. `balance_due = total - amount_paid`, recomputed by the server on every change.

**Open orders** (used by printing and the default Orders list) = `Pending Deposit`, `Confirmed` and `Paid`. `Request` is included only when the baker turns that toggle on.

