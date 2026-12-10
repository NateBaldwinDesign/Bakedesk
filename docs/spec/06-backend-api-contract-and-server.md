## 6. Backend API contract and server rules

**Envelope:** the request body is JSON `{action, token?, payload}` sent as `text/plain`. The response is `{ok:true, data, version, serverTime}` or `{ok:false, error:{code, message}, version}`. Error codes: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` (stock or availability changed), `UNAVAILABLE_DATE`, `RATE_LIMITED`, `SERVER`. `GET` with `?action=ping` is allowed for health checks.

### Public actions

| Action | Input | Output |
| --- | --- | --- |
| `ping` | none | script version, shop name, whether setup is complete |
| `storefront.get` | none | public settings (including About, policies, contact and social links), the shop theme (`ShopTheme`, Section 15.4), categories, sellable Active goods in `sort` order with `featured` (image URL, options, price rules), active FAQ entries, form questions, blocked dates, and per-date remaining capacity and stock for the booking horizon |
| `order.submit` | customer, due date and time, fulfillment, address, lines (good, option choices, quantity, note), answers, notes, photos, honeypot, elapsed time | order number, total and private order token; saves Request, including drops, with immediate full-payment instructions for positive known totals and a saved payment deadline (D-184) |
| `invoice.get` | invoice token | that order's summary, the shop theme, payment instructions and receipt data; records the first view and alerts the owner once |
| `invoice.markSent` | token, method, note | acknowledges the customer's 'I sent payment' and alerts the owner |

### Admin actions (session token required)

| Group | Actions |
| --- | --- |
| Auth | `auth.session` (checks the token, returns `expiresAt`), `auth.pairCreate`, `auth.logout`. `auth.login` and `auth.pairRedeem` need no session because they create one; each checks its own proof (a Google ID token or a pairing code). |
| Orders | `orders.list` (filters: status, date range, search), `orders.get`, `orders.save` (create or edit), `orders.setStatus`, `orders.addPayment`, `orders.sendInvoice`, `orders.duplicate`, `orders.cancel` |
| Goods | `goods.list`, `goods.get`, `goods.save`, `goods.archive`, `goods.addImage`, `goods.removeImage`, `goods.reorderImages`, `goods.uploadImage` (legacy cover replacement), `goods.linkImage` (from a pasted Drive link), `goods.createRecipeDoc`, `goods.recipePreview`, `goods.saveIngredients`, `goods.reorder` (ordered good IDs; rewrites `sort`) |
| Setup data | `faq.save`, `faq.reorder`, `categories.list`, `categories.save`, `categories.reorder`, `tags.list`, `tags.save`, `tags.reorder`, `questions.save`, `adjustments.save`, `blocked.save`, `settings.get` (includes the shop theme), `settings.save` (validates `accent_color`, `tint_color` and the `exact_buttons_*` switches; when any changes, rebuilds and returns the shop theme) |
| Reports | `reports.openOrders`, `reports.bakeList`, `reports.exportCsv` |
| Inbox | `messages.list`, `messages.answer`, `messages.archive` (`messageId`, `archived`), `messages.delete` (`messageId`); `reviews.list`, `reviews.show`, `reviews.archive` (`reviewId`, `archived`), `reviews.delete` (`reviewId`). Lists include archived records for the admin. Permanent deletion requires the record to be archived; the script rechecks this inside the write lock. |
| System | `push.test`, `backup.run`, `system.checkUpdate` |

### Server rules

- **Availability.** A due date is orderable only if it is not blocked, falls inside the lead time and booking horizon, orders are not paused, and the day's non-canceled order count is below the daily cap. For each good: the date must match `available_dates` and `available_weekdays` when set; stock must cover the quantity under `stock_mode` (`total` or `per_date`). Requests reserve stock and capacity the moment they arrive; canceling releases them. Admin edits may override these checks with a warning.
- **Totals** (integer cents): line total = unit price x quantity; options do not change the price (D-202). Discounts apply to the subtotal; fees are added; tax applies to subtotal minus discounts plus fees marked taxable; round half up per line. New invoices ask for the full outstanding balance, ignoring old deposit settings. A good with `variable` or `none` price leaves the order total empty until the baker prices it; unknown or zero totals cannot be invoiced or treated as paid.
- **Payment deadlines:** recompute and validate the payment cutoff inside the submission lock, including stale carts and drops that bypass ordinary lead time. “Ordering is closed for this pickup or delivery date” is distinct from “Sold out.” Do not silently backfill legacy deadlines.
- **Theme.** `Theme.ts` calls `buildShopTheme(accent_color, tint_color, exact buttons)` from `src/logic/theme.ts`. Cache the result in `CacheService` for 6 hours under the key `theme:{accent}:{tint}:{THEME_GENERATOR_VERSION}` (with `exact-light`, `exact-dark` or `exact-lightdark` before the version when exact buttons are on); a cache miss rebuilds it. `settings.save` with a new accent or tint clears that cache and the storefront cache.
- **Caching.** Cache `storefront.get` for 5 minutes in `CacheService` and clear it on any write to settings, goods, blocked dates or orders. Admin reads load whole tabs through one helper layer (`readTable`, `appendRow`, `updateRow`, batched `setValues`); that is comfortable to roughly 5,000 rows per tab.
- **Time.** All date logic runs in the shop timezone with `Utilities.formatDate`.
- **Versioning.** The script exports `SCRIPT_VERSION`; the app holds `MIN_SCRIPT_VERSION` and shows an update prompt when the script is older.
- **Logging.** Write unexpected errors to the Log tab and return a generic message to the client.

