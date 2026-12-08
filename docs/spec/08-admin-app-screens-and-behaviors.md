## 8. Admin app screens and behaviors

A bottom tab bar holds five tabs: **Drops**, **Farmstand**, **Goods**, **Inbox** and **Settings** (NAV-DROPS-01, D-190). `#/admin` opens the current drop (open now, or closed with pickup still to come), else the next drop, else the Drops list. Every screen is designed for one thumb on a 390 px iPhone. From tablet width (768 px) up, the same five appear in a side navigation, with each list page's view tabs as links nested under its section (Goods lists, Inbox pages; focused flows like the good editor keep their own tabs), and content is capped at 960 px (D-038, D-043). Section 14.3 names the Mantine component for each pattern below.

| Screen | What it does |
| --- | --- |
| **Drops** | The Drops list: **Find an order** (name, phone or order number, across every drop, naming each order's drop), drops grouped Current, Upcoming and Past, and a link to **Orders without a drop** (older orders). |
| **Drop page** | One drop (`#/admin/drop?id=`), with tabs **Orders**, **Bake & print** and **Details**. Bake & print shows the Print Center (Section 9) for that drop's orders only, with no dates to pick, and the delivery route for its pickup day. Details is the drop editor. |
| **Orders list** | The drop page's Orders tab, and the Orders without a drop page. Segments: Requests (with a count badge), Open, Complete, All. Search by name, phone or order number. Sorted by due date. Each card shows customer, due date and time, an item summary (for example '2 dz Chocolate Chip +1'), a status chip and balance due. Pull to refresh; poll every 60 seconds while open and update the app badge where supported. |
| **Order detail** | Payable Requests give **Confirm payment received**, with an editable actual amount/method; unpriced/legacy unsent orders retain pricing and invoice actions. Paid gives **Mark complete**. Show saved deadline or **Payment deadline not set**, partial payment, unverified claim, and a prominent overdue warning with actual balance and check-then-cancel instructions. Retain customer, fulfillment, items, answers, photos, notes, payment history, private link, text/email/receipt and overflow actions. |
| **Order editor** | A new order picks its drop (current or upcoming; the pickup day fills an empty due date). Find or create the customer; pick fulfillment date/time with availability warnings; add goods/custom lines, questions, adjustments and notes. New manual orders choose Nothing yet or Paid in full; the latter records an actual payment. Partial payments are recorded from the order detail. No deposit controls. Existing orders have a separate explicit payment-deadline field; changing pickup or policy alone preserves it. |
| **Request review** | The editor opened on a customer request, where the baker prices any variable-price goods and taps 'Send invoice'. The invoice is emailed when an email exists; otherwise the share sheet opens with the invoice link and a prefilled message. |
| **Ordering rules** (under Settings) | The **Pause orders** switch and blocked days with a reason. Replaces the old Schedule tab, whose month calendar was removed (D-190). |
| **Inbox** | **Messages** and **Reviews**, switched at the top. The tab counts unanswered messages. |
| **Goods** | The catalog grid and good editor from Section 7. |
| **Brand** (under Settings > Storefront, D-110) | Who the shop is: the logo (SF-01), shop name, **Our story** (text and one photo), contact email and phone to show, and social links (label and `https://` URL). |
| **Storefront content** (under More) | Edit what customers see besides goods and brand: the top of the storefront and the **hero image** (SF-02), news banner, Policies (long text), ordering, the special request panel, the **Gallery** (3 to 6 good photos or standalone uploads with their own captions, D-116, D-162) and FAQ (add, edit, hide, reorder questions). **Reviews** has its own Settings page: every review best stars first, Show on storefront (up to 6), Delete and a Take reviews switch. A 'View storefront' button opens `#/` in the browser. |
| **More** | Shop profile; **Appearance** (logo, cover, accent color with live preview and reset to default, and this device's light, dark or automatic choice; Section 15.6); **Storefront content** (above); storefront link, copy button and a QR code to save; availability rules; deposit and payment methods with an invoice preview; order-form questions; adjustments and coupon codes; notifications (email toggle, push provider, test button); devices (pairing code, active sessions, sign out); data (open the Sheet, open the Drive folder, run a backup, export CSV); about (versions and update check). |

**Cross-cutting behavior:**

- While a whole screen loads (the 1 to 3 second script cold start), show `BakeryLoader` in the page area; use Mantine `Skeleton` only for a part of a screen that is already open (D-123).
- Status changes update the screen immediately and roll back with an error toast if the server rejects them; offer an undo toast for status changes (`@mantine/notifications`).
- Confirm every destructive action (cancel, archive, delete) with a `@mantine/modals` confirm dialog whose confirm button uses the error color.
- Show an offline banner and disable writes when offline; reads come from the persisted cache.
- Label every form field, keep focus order logical, and meet WCAG AA contrast in both color schemes with any accent color (Section 15.7 tests this).
- Respect the iPhone's Reduce Motion setting (Mantine `respectReducedMotion: true`).

