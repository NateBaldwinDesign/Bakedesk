## 9. Printing and reports (priority feature)

The Print tab opens a **Print Center** with two reports: the **Open Orders sheet** (who ordered what, with details) and the **Bake List** (total quantity of each item regardless of order). Each shows an on-screen preview, then prints.

### 9.1 Shared print rules

- The preview uses the same React components as the printout, styled by `print.css`. The Print button calls `window.print()`, which opens the iPhone print sheet (AirPrint, or Save as PDF from the share control).
- `@media print` hides all app chrome. Set `@page` margins to 0.4 in and request landscape for the Open Orders sheet. iPhone WebKit may ignore the orientation hint, so design both reports to read well in portrait; treat portrait as the guaranteed baseline and verify in spike S4.
- Report titles and the shop name in Caladea (the heading font), table text in Source Sans 3 (the body font) (D-071).
- Black on white, at least 10 pt, 1 px table borders, whatever the shop's accent color or the device's color scheme. `print.css` resets Mantine's color variables to black and white inside `@media print`; this is the one place color literals are allowed.
- The header row repeats on every page (`thead` as `table-header-group`), rows never split across pages, and day headings stay with their first row.
- Header: shop name, report title, filter summary and printed timestamp. Footer: totals.
- Every report offers **Download CSV** (built in the browser from the same data) next to Print.

### 9.2 Open Orders sheet

**Filters:** date range with presets (Today, Tomorrow, This week, Next 7 days, Next 30 days, Custom); statuses (default Pending Deposit, Confirmed and Paid, with toggles to include Requests or Complete); group by due date (on by default); toggles for contact info (on), balance due (on) and internal notes (off).

**Columns:** Done checkbox | Due (date and time) | Customer and phone | Items (one line each: quantity x name, variant, item note in italics) | Details (order-form answers using each question's `print_label`, customer notes, internal notes if on, and the pickup or delivery address) | Fulfillment | Balance due.

**Order:** due date, then due time, then customer name. Day heading rows read like 'Sat Dec 19 · 2 orders'. The footer shows total orders and total balance due.

### 9.3 Bake List (production summary)

**Filters:** the same date presets and statuses; 'Split by day' (on by default when the range spans more than one day, always followed by a range total); toggles to show order count per item, pieces, and item notes.

**Aggregation:** group lines by good plus normalized variant (trimmed, collapsed spaces, case-insensitive); custom one-off lines group by lowercase name. Sum quantities. Show each total with its unit ('3 dozen') and, when enabled, pieces (`qty x pieces_per_unit`). Sort by category order, then name, then variant. Omit anything with a zero total.

**Columns:** Done checkbox | Item (name and variant) | Total quantity | Orders (count, optional) | Notes (distinct item notes, joined).

### 9.4 Live reports inside Google Sheets (nice to have, Phase 4)

`setup()` also adds 'Report: Open Orders' and 'Report: Bake List' tabs with date-range input cells and `QUERY` formulas over `OrderItems` (possible because it carries copies of due date and order status). The baker can print the same summaries straight from Google Sheets without opening the app.

### 9.5 Test fixture (commit as `tests/fixtures/seed.json`)

Goods: Chocolate Chip Cookies ($18 per dozen, 12 pieces per dozen), Snickerdoodle Cookies ($18 per dozen, 12 pieces per dozen), Sourdough Loaf ($9 each, Flavor option: Plain +$0, Rosemary +$1). Deposit mode: 50 percent. No tax or fees. Accent color: default (`#4F5D2F`).

| Order | Customer | Due | Status | Lines | Paid |
| --- | --- | --- | --- | --- | --- |
| A | Maya Lopez | Sat 2026-12-19 10:00, pickup | Confirmed | 2 dz Chocolate Chip; 1 Sourdough (Plain); note: no nuts | $22.50 |
| B | Jon Reyes | Sat 2026-12-19 11:30, pickup | Pending Deposit | 1 dz Chocolate Chip; 1 dz Snickerdoodle; note: gift box | $0.00 |
| C | Priya Shah | Sun 2026-12-20 09:00, delivery to 12 Oak St | Paid | 6 Sourdough (Rosemary) | $60.00 |
| D | Sam Webb | Sun 2026-12-20 14:00, pickup | Request | 2 dz Snickerdoodle | $0.00 |
| E | Lena Ortiz | Sat 2026-12-19 | Canceled | 3 dz Chocolate Chip | $0.00 |
| F | Omar Diaz | Fri 2026-12-18 | Complete | 1 Sourdough (Plain) | $9.00 |

**Expected, range 2026-12-19 to 2026-12-20, default statuses:**

- **Open Orders sheet:** three rows in this order: A, B, C. Balances due $22.50, $36.00 and $0.00. Footer: 3 orders, $58.50 balance due.
- **Bake List, split by day:** Sat Dec 19: Chocolate Chip Cookies 3 dozen (36 pieces, 2 orders); Snickerdoodle Cookies 1 dozen (12 pieces, 1 order); Sourdough Loaf, Plain, 1 loaf (1 order). Sun Dec 20: Sourdough Loaf, Rosemary, 6 loaves (1 order). Range total: Chocolate Chip 3 dozen; Snickerdoodle 1 dozen; Sourdough Plain 1; Sourdough Rosemary 6.
- **With 'include Requests' on:** the Open Orders sheet adds D (4 orders, $94.50 balance due) and the Snickerdoodle range total becomes 3 dozen (36 pieces).
- **Never included by default:** E (canceled) and F (outside the range and Complete).

