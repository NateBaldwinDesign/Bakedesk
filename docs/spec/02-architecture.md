## 2. Architecture

One static React site serves the shop; the baker's data and private API live in the baker's own Google account. The site never stores data.

&#91;embedded content: architecture · one shared site, one private backend per baker\]

Browsers load the code from GitHub Pages, then call the baker's own script, which alone touches the Sheet, Drive and email. The dashed arrows show code delivery; the solid arrows carry data.

| Piece | Technology | Purpose |
| --- | --- | --- |
| Shared web app | Vite + React + Mantine build served by GitHub Pages | Admin app, customer storefront and invoice page in one site, split into lazy-loaded chunks so customers download only the storefront |
| Admin app | Route `#/admin`, installable on iPhone | Orders, schedule, goods, printing, settings |
| Storefront | Route `#/` (the home page) | Public menu, About, Policies and FAQ, contact, availability and order request form; footer link 'Baker sign-in' |
| Invoice page | Route `#/i/TOKEN` | Customer sees balance, payment links, printable receipt |
| Shop backend | One Google Apps Script web app bound to the baker's Sheet (Execute as: Me, Access: Anyone) | The shop's private API: reads, writes, business rules, theme generation, email, push, Drive and Docs work |
| Database | The baker's Google Sheet | Source of truth, editable by hand, including the shop's accent color |
| Files | Folders in the baker's Drive; recipes as Google Docs | Goods photos, inspiration photos, recipes, PDF receipts, backups |
| Identity | Google Identity Services with one shared OAuth client ID (scopes: openid and email only) | Proves who is signing in; the shop script accepts only the shop owner's email and any in `admin_emails` (D-124) |
| Email | Apps Script `MailApp` from the baker's Gmail | Owner alerts, customer invoices and reminders |
| Push | ntfy.sh topic or OneSignal free web push | New-order alerts on the iPhone (Phase 0 picks the default) |
| Scheduled jobs | Apps Script time-driven triggers | Reminders and weekly Sheet backups |

**Request pattern:** the browser sends `fetch` POST requests to the shop's Apps Script `/exec` URL with `Content-Type: text/plain;charset=utf-8` and a JSON body. This avoids a CORS preflight, which Apps Script cannot answer. Send no custom headers. Apps Script cannot set HTTP status codes, so every response is HTTP 200 with a JSON envelope (Section 6). The shop's web app URL comes from the `SHOP_URL` build setting.

**Limits to design around** (Google's published consumer-account quotas, which apply per baker, so they never pool across shops): about 100 email recipients a day, 20,000 URL fetch calls a day, 90 minutes of trigger runtime a day, 6 minutes per execution, 30 simultaneous executions. One baker stays far below these. Cold starts add roughly 1 to 3 seconds, so show skeleton loaders and cache read-only data.

**Why the admin app talks to the shop script, not to Google's APIs directly:** a browser-only OAuth token lasts about an hour and re-authorizing needs a popup, which is unreliable inside an installed iPhone web app. Routing admin calls through the shop script gives one auth model (a long-lived session), keeps every Google permission inside the baker's own script, and lets the script do multi-step Drive, Docs and Sheet work in one call.

**Why the shop script builds the colors:** customers should not download a color engine (about 35 KB compressed) to see a menu. The script already runs the shared logic library, so it builds the shop theme from the accent color once, caches it, and sends a small finished `ShopTheme` (Section 15.4) with `storefront.get` and `invoice.get`. Only the admin Appearance screen loads the engine in the browser, for a live preview.

