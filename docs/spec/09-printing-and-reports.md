## 9. Printing and reports (priority feature)

**Bake & print** (from Orders) opens the **Print Center** for one drop's orders, starting on the drop that's open, or for dates (D-190, D-201), with two reports: the **Open Orders sheet** (who ordered what, with details) and the **Bake List** (total quantity of each item regardless of order). Each shows an on-screen preview, then prints.

### 9.1 Shared print rules

- The preview uses the same React components as the printout, styled by `print.css`. The Print button calls `window.print()`, which opens the iPhone print sheet (AirPrint, or Save as PDF from the share control).
- `@media print` hides all app chrome. Set `@page` margins to 0.4 in and request landscape for the Open Orders sheet. iPhone WebKit may ignore the orientation hint, so design both reports to read well in portrait; treat portrait as the guaranteed baseline and verify in spike S4.
- Report titles and the shop name in Caladea (the heading font), table text in Source Sans 3 (the body font) (D-071).
- Black on white, at least 10 pt, 1 px table borders, whatever the shop's accent color or the device's color scheme. `print.css` resets Mantine's color variables to black and white inside `@media print`; this is the one place color literals are allowed.
- The header row repeats on every page (`thead` as `table-header-group`), rows never split across pages, and day headings stay with their first row.
- Header: shop name, report title, filter summary and printed timestamp. Footer: totals.
- Every report offers **Download CSV** (built in the browser from the same data) next to Print.

### 9.2 Open Orders sheet

**Filters:** date range with presets (Today, Tomorrow, This week, Next 7 days, Next 30 days, Custom); verified Paid orders, optionally paid Complete orders; group by due date (on by default); toggles for contact info (on), balance due (on) and internal notes (off). No Include Requests option; even an old client requesting it cannot add unpaid work.

**Columns:** Done checkbox | Due (date and time) | Customer and phone | Items (one line each: quantity x name, variant, item note in italics; an add-on sits indented just under its good as `+ 3 × Gift box`) | Details (order-form answers using each question's `print_label`, customer notes, internal notes if on, and the pickup or delivery address) | Fulfillment | Balance due.

**Order:** due date, then due time, then customer name. Day heading rows read like 'Sat Dec 19 · 2 orders'. The footer shows total orders and total balance due.

### 9.3 Bake List (production summary)

**Filters:** the same date presets and statuses; 'Split by day' (on by default when the range spans more than one day; when on, each day is listed with no range total, and when off, only the range total shows, D-212); toggles to show order count per item and item notes.

**Aggregation:** group lines by good plus normalized variant (trimmed, collapsed spaces, case-insensitive); custom one-off lines group by lowercase name. Add-ons get their own rows like goods. Sum quantities and show just the number ordered (no unit or pieces column, D-207). A box is packed, not baked: it never gets a bake row; each good inside it adds `boxes x qty in each box` to that good's Qty, with a note like 'Includes 6 for boxes'. A separate **Boxes to pack** table at the bottom lists each box, how many to fill and what goes in one box (split by day like the bake rows). Sort by category order, then name, then variant. Omit anything with a zero total.

**Columns:** Done checkbox | Item (name and variant) | Total quantity | Orders (count, optional) | Notes (distinct item notes, joined).

### 9.4 Live reports inside Google Sheets (nice to have, Phase 4)

`setup()` adds 'Report: Open Orders' and 'Report: Bake List' only when missing. New formulas join OrderItems to Orders and aggregate actual Payments, require a positive covered total, and exclude canceled and test orders. B3/B4 set the dates; B6 optionally includes fully paid Complete orders. Old/customized tabs are not overwritten and may retain unsafe unpaid-order rules: use the app's Print Center until the owner explicitly preserves and refreshes those report tabs (see SETUP). No source data is deleted.

### 9.5 Test fixture (commit as `tests/fixtures/seed.json`)

Goods: Chocolate Chip Cookies ($18 per dozen, 12 pieces per dozen), Snickerdoodle Cookies ($18 per dozen, 12 pieces per dozen), Sourdough Loaf ($9 each, saved Flavor: Plain +$0, Rosemary +$1). Historical deposit mode: 50 percent, ignored by the payment-first workflow. No tax or fees. The fixture retains its original accent independently of the current default.

| Order | Customer | Due | Status | Lines | Paid |
| --- | --- | --- | --- | --- | --- |
| A | Maya Lopez | Sat 2026-12-19 10:00, pickup | Paid | 2 dz Chocolate Chip; 1 Sourdough (Plain); note: no nuts | $45.00 |
| B | Jon Reyes | Sat 2026-12-19 11:30, pickup | Paid | 1 dz Chocolate Chip; 1 dz Snickerdoodle; note: gift box | $36.00 |
| C | Priya Shah | Sun 2026-12-20 09:00, delivery to 12 Oak St | Paid | 6 Sourdough (Rosemary) | $60.00 |
| D | Sam Webb | Sun 2026-12-20 14:00, pickup | Request | 2 dz Snickerdoodle | $0.00 |
| E | Lena Ortiz | Sat 2026-12-19 | Canceled | 3 dz Chocolate Chip | $0.00 |
| F | Omar Diaz | Fri 2026-12-18 | Complete | 1 Sourdough (Plain) | $9.00 |

**Expected, range 2026-12-19 to 2026-12-20, default statuses:**

- **Open Orders sheet:** three rows in this order: A, B, C. All balances $0.00. Footer: 3 orders, $0.00 balance due.
- **Bake List, split by day:** Sat Dec 19: Chocolate Chip Cookies 3 (2 orders); Snickerdoodle Cookies 1 (1 order); Sourdough Loaf, Plain, 1 (1 order). Sun Dec 20: Sourdough Loaf, Rosemary, 6 (1 order). No range total after the days.
- **Bake List, not split:** Chocolate Chip 3; Snickerdoodle 1; Sourdough Plain 1; Sourdough Rosemary 6.
- **Old 'include Requests' input:** ignored; D never appears in production and Snickerdoodle remains 1.
- **Never included by default:** E (canceled) and F (outside the range and Complete).

