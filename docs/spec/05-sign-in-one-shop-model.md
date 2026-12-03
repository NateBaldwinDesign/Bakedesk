## 5. Sign-in, one-shop model and security

### 5.1 What a shop is

A **shop** = one Google Sheet + one Drive folder tree + one Apps Script web app deployment, all owned by one baker. The **shop ID** is the deployment ID taken from the web app URL `https://script.google.com/macros/s/ID/exec`. The app validates the ID against a strict pattern and only ever calls URLs of exactly that form, so a crafted link cannot point the app at an arbitrary server. v1 has one shop: its web app URL is the `SHOP_URL` repository variable, read at build time, and an empty or invalid value shows 'This shop isn't set up yet' instead of calling anything. Customers reach the shop at the site's home page. Every API call still takes the shop ID as a parameter, and session tokens are stored by shop ID, so more shops can be added later. v1 supports consumer Google accounts; Workspace domains that block public web apps are unsupported.

**Endpoint classes:** *public* (no auth): `ping`, `storefront.get`, `order.submit`, `message.send` (D-083), `invoice.get`, `invoice.markSent`. *Admin* (session token required): everything else.

### 5.2 Google sign-in with a long-lived session

1. 🔧 The app owner creates one free Google Cloud project and one OAuth 2.0 Web client ID, with the site origin as an authorized JavaScript origin and only the `openid` and `email` scopes. It is public by design and lives in the `GOOGLE_CLIENT_ID` repository variable; the site build reads it, and `npm run build:script` bakes it into the script bundle as a constant. (Confirm Google's current consent-screen and verification rules for these basic scopes before launch.)
2. The admin login screen loads Google Identity Services and shows the sign-in button. On success the browser holds an ID token (JWT).
3. The browser calls the shop's `auth.login` with the token. The script verifies it with Google's token-info endpoint and checks that `aud` equals the client ID, the token is unexpired, `email_verified` is true, and `email` equals `Session.getEffectiveUser().getEmail()`, which is the shop owner, or is listed in the private `admin_emails` Settings row (D-124: the owner and the baker both sign in to one shop).
4. The script creates a random 256-bit session token, stores only its SHA-256 hash in the Sessions tab with a 30-day sliding expiry (at most 3 active sessions), and returns the raw token once.
5. The browser keeps the token in `localStorage`, keyed by shop ID, and sends it in every admin request body. ID tokens last about an hour, which is why a server session is used.
6. Sign out deletes the session row and the local token.

### 5.3 iPhone fallback: device pairing

A Home Screen web app keeps its storage separate from Safari, and Google sign-in inside installed web apps has had inconsistent reports. Build pairing regardless: while signed in, Settings creates an 8-character code valid for 5 minutes (stored in `CacheService`); the login screen accepts it through `auth.pairRedeem` and receives a session token. The owner can sign in once in Safari and pair the installed app. Phase 0 decides which path is primary.

### 5.4 Abuse protection for the public form

- Hidden honeypot field plus a minimum fill time of 3 seconds; reject silently on failure.
- Server-side rate limits with `CacheService`: at most 1 submission per 60 seconds per email or phone, and 60 per day per shop; return a friendly message when exceeded.
- Validate and trim all fields; cap lengths (name 80, notes 1,000, address 200); allow at most 3 photos of 800 KB each after the browser resizes them to 1,280 px JPEG.
- Recompute prices, availability and stock on the server; reject on mismatch.
- Never return the owner's email, session data, or any customer other than the one tied to a valid invoice token.

### 5.5 Secrets, permissions and privacy

- **Script Properties** hold optional secrets only: `ONESIGNAL_APP_ID` and `ONESIGNAL_API_KEY` for a baker who chooses OneSignal with their own free app. Never share one key across shops and never commit any secret.
- **Script permissions** are declared in `appsscript.json`: spreadsheets, drive, documents, send mail, external requests, triggers and user email. The consent screen will say Google has not verified the app, because it is the baker's own unpublished script. The wizard must explain why this is safe (it is their copy, with readable code) and show how to continue.
- **Drive sharing:** goods photos and the logo are link-view and unlisted so the storefront can show them; inspiration photos are link-view with unguessable IDs; recipes, receipts and backups stay private.
- Invoice tokens are 24 or more random characters, never derived from the order number.
- The site's operator cannot see any shop's data; say so on the landing page. Add a short privacy note to the order form describing what is collected and why.

