## 10. Storefront, invoices, payments, notifications and reminders

### 10.1 Customer storefront (`#/`, the home page)

- Loads `storefront.get` (cached) behind the full-screen bakery loader (D-123), and applies the shop theme it returns (Section 15.5). A sticky header bar shows the shop logo (if any), the shop name and the section links (SF-01); the hero image (`cover_file_id`, SF-02) sits above it and the tagline just below; an open drop's hero replaces it. The page also shows the announcement banner when on (text lined up with the page column; customers can close it with the button at its right, and it slides shut and stays closed for that text in the tab, SF-07), and a notice when orders are paused (menu stays visible, the request button is disabled).
- **Page order:** header, announcement, Featured items, the menu by category, About, Reviews (the baker's picks and a **Write a review** button, D-116), Gallery (3 to 6 photos, D-116), Policies and FAQ (FAQ as an `Accordion`), Contact and social links, then a footer with the shop name and a small 'Baker sign-in' link to `#/admin`. Sections with no content are hidden. The header's tab-style links jump to Featured items, Menu, About, FAQ and Contact (buttons that scroll; hash links would fight the router) and underline the section in view. On phones they sit behind a menu button that opens a side drawer. Featured goods also stay in the Menu.
- **Gallery presentation** (SF-GALLERY-03, D-163): eyebrow **Life at Annathan Farms**, heading **Gallery**. Captions use the smaller sans-serif body typeface and sit over the bottom of the photo. Text is white at 80% opacity; a black fade reaches 65% opacity before the text starts and stays that dark behind the text. The fade covers only the caption container, not the whole image. Fixed neutral photo colors come from the generated default theme's high-contrast text colors, independent of the shop accent or mode. Long captions wrap and can grow the photo rather than being clipped.
- The shop logo is also the browser tab icon and the iPhone Home Screen icon (SF-01). The installed-app icon on Android and desktop stays the BakeDesk icon, because the web app manifest is fixed when the site is built.
- Goods grid in the baker's `sort` order, one part per category, with filter chips: one category (or All) and any number of tags, where a good must have every picked tag, plus **Clear filters** and a message when nothing matches. The filters live in the page address so they survive a visit to a good (BK-08). Images load lazily from each good's `image_url` at a fixed aspect ratio with alt text. Price display: fixed price as the price, variable as 'starting at', none as 'ask the baker'.
- Good page (`#/good/GOOD_ID`, or `?drop=DROP_ID` for a drop's good; BK-08): photo, price and stock badge, tags, description, when it's offered, quantity available, allergens ("None" when the baker left them empty), an **Ingredients** disclosure, closed at first, with ingredient names only (only when the good's **Show ingredients** is on; SF-05), then option pickers, a quantity stepper honoring minimum, maximum and step, an item note, and 'Add to order'. Adding goes back to the menu at the same spot.
- The cart lives in memory and `sessionStorage` and shows an estimated total labeled as an estimate the baker confirms. Customers see "cart" and "order", never "request" (D-092). While it has items, a full-width **request bar** (Mantine `ActionBar`) sits at the bottom of the menu and good pages with the number of items, the total, **View cart**, **Submit order** and **Cancel** (asks first, then empties the cart); a drop order gets its own row above it with **View order** and **Place order** (BK-09).
- **Request form steps** (a Mantine `Stepper`): (1) due date and time, with a calendar that shows only orderable dates (blocks, lead time, daily cap, per-good rules and stock) and time slots through a question; (2) pickup (showing the default pickup address) or delivery with an address; (3) the order-level questions, notes, and up to 3 inspiration photos when any chosen good allows them; (4) name, email and/or phone (at least one), the terms checkbox when required, and the privacy note; (5) review and submit.
- On success, show the order number, what happens next ('the baker will review and send an invoice') and an optional 'Add to calendar' file. On a `CONFLICT` error, refresh availability and keep everything the customer typed.

### 10.2 Invoice page (`#/i/TOKEN`)

- Calls `invoice.get`, applies the shop theme, and shows shop branding, order number, status chip, due date and fulfillment, itemized lines, adjustments, total, deposit due, amount paid and balance.
- **Payment instructions** for each enabled method, with the amount defaulting to the deposit while unpaid and the balance after. Venmo, Cash App and PayPal show deep links that carry the amount and order number (patterns: `https://venmo.com/USERNAME?txn=pay&amount=AMOUNT&note=NOTE`, `https://cash.app/$CASHTAG/AMOUNT`, `https://paypal.me/HANDLE/AMOUNT`; verify each on a real iPhone in Phase 5 because these formats can change). Zelle shows the baker's email or phone with a copy button (Mantine `CopyButton`), since Zelle has no link.
- **'I sent payment'** button (method plus optional note) calls `invoice.markSent`, alerts the baker and shows 'waiting for the baker to confirm'.
- **Receipt:** once any payment exists, a 'Print or save receipt' button uses `print.css` to show a receipt with the payments list. A PDF copy saved to `Receipts` in Drive when an order becomes Paid is a Phase 8 option.
- An unknown token shows a friendly not-found message in the default theme.

### 10.3 Owner notifications

**Events:** new request; invoice first viewed; customer tapped 'I sent payment'; optional morning digest of today's and tomorrow's orders.

| Channel | How it works |
| --- | --- |
| Email | `MailApp` to the owner with a subject like 'New order request 2026-0042 for Sat Dec 19', a short summary and a deep link to `#/admin/orders/ID`. Counts against the 100-recipient daily quota. |
| Push, ntfy | The script posts to `https://ntfy.sh/TOPIC` with title, priority and a click link. `setup()` generates a random topic of at least 16 characters; the app shows a subscribe QR code and steps (install the free ntfy app, subscribe). Push arrives in the ntfy app, not inside the BakeDesk web app. |
| Push, OneSignal | Web push inside the installed web app, using the baker's own free OneSignal app (App ID and REST key stored in that shop's Script Properties). It needs iOS 16.4 or later, a Home Screen install, a permission prompt triggered by a tap, and a visible notification for every push (Safari does not allow silent push). Follow OneSignal's current docs, including a custom service-worker path and scope for a GitHub project-page URL. |
| In app | Badge count and 60-second polling while the app is open. |

Spike S3 tests both push options on a real iPhone. The one that delivers reliably becomes the default; record the result in `docs/DECISIONS.md`.

### 10.4 Customer emails and reminders

- Emails send from the baker's Gmail with reply-to set to the baker: invoice, payment received (with receipt link) and reminders. Use plain HTML templates in `Notify.ts` that carry the shop name and the shop theme's light-mode `accent` and `text-on-accent` hex values for the header band and buttons (email clients need sRGB hex; Section 15.4 provides it). Body text stays dark on white for every email client.
- When a customer has no email, 'Send by text' opens the iPhone share sheet (or an `sms:` link) with a prefilled message and the invoice link.
- A daily time-driven trigger at 08:00 shop time sends **balance reminders** for orders with a balance and a due date within N days (default 3, at most one per 48 hours per order) and **pickup reminders** the day before. Skip Canceled and Complete orders, log each send, and let the baker turn each type off. Orders without an email show a 'Needs reminder' chip with a 'Text reminder' button.

