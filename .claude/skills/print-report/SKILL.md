---
name: print-report
description: Use when building or changing the Print Center, the Open Orders sheet, the Bake List, receipts, print.css or CSV downloads.
---

# Print reports

Printing is a priority feature. The baker prints from an iPhone, so portrait must always work.

## Read first
`docs/spec/09-printing-and-reports.md` and `docs/spec/04-data-model.md` (status model, open orders). Also `shared-logic-tdd` for the aggregation.

## Rules
1. Filtering, sorting and totals are pure functions in `src/logic/` (written test first with the `shared-logic-tdd` skill). Components only lay out the result.
2. The preview and the printout are the same React components. The Print button calls `window.print()`.
3. Prints are black on white, whatever the theme. `src/styles/print.css` resets Mantine's color variables inside `@media print`; it is the only place outside the theme files where color literals are allowed.
4. Report titles and the shop name use the heading font (Caladea, D-071); table text uses the body font (Source Sans 3). Hide all app chrome when printing. At least 10 pt text, 1 px borders, `@page` margin 0.4 in.
5. Repeat the table header on every page (`thead` as `table-header-group`); never split a row; keep each day heading with its first row.
6. Portrait is the baseline. Landscape for Open Orders is only a hint iPhone may ignore.
7. Download CSV is built in the browser from the same data as the print. Apply the formula-injection apostrophe to CSV cells too.
8. Money in integer cents; format only at display time.

## Tests
- `tests/fixtures/seed.json` (plan 9.5) must give exactly the expected Open Orders rows and Bake List totals, including the "include Requests" case.
- Component tests for empty ranges and very long notes.

## Owner checks
Print both reports from the iPhone (AirPrint or Save as PDF) in light and dark mode; check page breaks with a long list.
