## 8. Admin app screens and behaviors

A bottom tab bar holds five tabs: **Orders**, **Schedule**, **Goods**, **Print** and **More** (settings). Every screen is designed for one thumb on a 390 px iPhone. From tablet width (768 px) up, the same five appear in a side navigation, with each list page's view tabs as links nested under its section (Orders lists, Goods lists; focused flows like the good editor keep their own tabs), and content is capped at 960 px (D-038, D-043). Section 14.3 names the Mantine component for each pattern below.

| Screen | What it does |
| --- | --- |
| **Orders list** | Segments: Requests (with a count badge), Open, Complete, All. Search by name, phone or order number. Sorted by due date. Each card shows customer, due date and time, an item summary (for example '2 dz Chocolate Chip +1'), a status chip and balance due. Pull to refresh; poll every 60 seconds while open and update the app badge where supported. |
| **Order detail** | One sticky primary action that follows the status: Request gives 'Review and send invoice'; Pending Deposit gives 'Record deposit'; Confirmed gives 'Record payment'; Paid gives 'Mark complete'. Sections: customer (tap to call, text or email), due date and fulfillment, items with quantities, variants and notes, order-form answers, inspiration photos (tap to zoom), customer and internal notes, payments (amount paid, balance, history, and a flag when the customer tapped 'I sent payment'), and invoice (copy link, share by text with a prefilled message, email, receipt PDF). The overflow menu offers edit, duplicate, print this order and cancel. |
| **Order editor** | Find or create the customer; pick due date and time with availability hints (admin can override with a warning); add goods from photo tiles with quantity steppers honoring minimum, maximum and step, option pickers, and custom one-off lines; answer order-level questions; toggle adjustments; set or override the deposit; add notes. A toggle marks an order as 'already agreed' so no email or invoice is sent. |
| **Request review** | The editor opened on a customer request, where the baker prices any variable-price goods and taps 'Send invoice'. The invoice is emailed when an email exists; otherwise the share sheet opens with the invoice link and a prefilled message. |
| **Schedule** | Two pages, **Calendar** and **Drops** (D-107). Calendar: a month with order counts per day, full and blocked days, and a dot on drop pickup days, or a **List view** of unfinished orders by due date (overdue first). Tapping a day opens a sheet with that day's orders and drop, capacity used, a block or unblock control with a reason, and a 'Print this day' shortcut. A 'Pause orders' switch sits at the top. Drops: the drop list and editor. |
| **Goods** | The catalog grid and good editor from Section 7. |
| **Print** | The Print Center from Section 9. |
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

