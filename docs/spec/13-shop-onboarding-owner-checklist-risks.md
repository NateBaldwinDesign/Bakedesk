## 13. Shop onboarding, owner checklist, risks and open questions

### 13.1 Shop onboarding wizard (`#/admin/setup`)

The wizard shows a progress bar, saves progress, and gives each step a 'Having trouble?' help text.

1. **Sign in with Google.** Identity only.
2. **Copy the template.** A button opens `https://docs.google.com/spreadsheets/d/{{TEMPLATE_SHEET_ID}}/copy`. Fallback: create a blank Sheet, open Extensions then Apps Script, and paste the code from a 'Copy script' button (the site serves it at `/script/shop.gs`).
3. **Authorize the script.** In the copy: Extensions, Apps Script, choose `setup`, Run, and approve permissions. Show screenshots and explain the 'Google has not verified this app' screen (Advanced, then continue to the project) and why it is safe: it is the baker's own copy.
4. **Deploy it.** Deploy, New deployment, type Web app, Execute as: Me, Who has access: Anyone, then copy the Web app URL.
5. **Connect.** Paste the URL. The app validates its pattern, calls `ping`, runs `auth.login` to confirm the signed-in email owns the shop, and asks for the business name.
6. **Install and alerts.** Show the Add to Home Screen steps and let the baker pick email and a push method.
7. **Pick your color (optional).** The accent picker from Section 15.6, starting on the olive default; skipping keeps the default.
8. **Share the shop.** Show the storefront link, a QR code and copy buttons.

Common errors to detect and explain: a `/dev` URL instead of `/exec`; access not set to Anyone; `setup` not yet run; signing in with a different Google account than the one that owns the script.

**Updating a shop:** when `ping` reports a version below `MIN_SCRIPT_VERSION`, show 'Your shop script is out of date' with steps: copy the new script, paste it over the old code, then Deploy, Manage deployments, Edit, New version (the URL stays the same). Keep a `CHANGELOG.md`.

### 13.2 Owner checklist (steps only a human can do)

1. 🔧 Create a public GitHub repository and set Pages to deploy from GitHub Actions.
2. 🔧 Create a free Google Cloud project and an OAuth Web client ID with the site origin (`https://natebaldw.in`, plus `http://localhost` and `http://localhost:5173` for local testing; step-by-step in `docs/SETUP.md`); no billing is needed. Put the client ID in `src/config.ts`.
3. ✅ Chromagentic is a Git submodule at `vendor/chromagentic` (pinned to v0.3.0). No change to the Chromagentic repository is needed. Clone BakeDesk with `git clone --recurse-submodules`, or run `git submodule update --init` after cloning.
4. 🔧 Run `npm run build:script`, create a Sheet named 'BakeDesk template', paste the script in, share it as 'Anyone with the link: Viewer', and record its ID in `src/config.ts`.
5. 🔧 Create your own shop by walking through the wizard (this is the first real test).
6. 🔧 On the iPhone: install the web app, sign in, and enable alerts.
7. 🔧 Only if web push is chosen: create a free OneSignal account and app for your shop.

### 13.3 Risks and fallbacks

| Risk | Impact | Fallback |
| --- | --- | --- |
| Google sign-in is unreliable in the installed iPhone app | Cannot log in | Pairing code from Safari; 30-day session |
| Apps Script cold starts | Slow screens | Skeletons, caching, optimistic updates, small payloads |
| Apps Script email quota (about 100 recipients a day) | Alerts stop | Quota counter in Settings, morning digest, ntfy push |
| Drive thumbnail URLs change or throttle | Photos break | Alternate URL style (spike S5); small inline thumbnails inside `storefront.get` |
| iOS web push is inconsistent | Missed alerts | ntfy as the default; email always on |
| Google changes script consent or verification rules | Onboarding friction | Keep scopes minimal; update the wizard text |
| Shops fall behind on script versions | Bugs, missing features | Version check, update flow, changelog |
| Public form spam | Junk requests, quota use | Honeypot, rate limits, daily cap, manual date blocks |
| Manual edits in the Sheet break data | Errors | Header-name lookup, validation on read, Log tab, weekly backup |
| Print layout differs on iPhone | Unreadable printouts | Portrait-first design, spike S4, CSV and live Sheet reports as alternatives |
| Food-business rules vary by state (labeling, sales caps, allergens) | Compliance exposure for bakers | The app gives no legal advice; provide an allergens field, a terms field and order history export |
| Chromagentic is pre-1.0 and installed from GitHub; its colors can change between versions | Shop colors shift after an upgrade, or the install breaks | Pin a commit; the default-theme stale test and the contrast matrix catch changes; upgrade only on a task card with owner review |
| Chromagentic is too big or slow inside Apps Script | No shop theme from the server | Spike S7 fallback: build in the admin browser and store the JSON |
| Mantine plus React exceeds the storefront budget | Slow first load for customers | Per-component CSS, route splitting, spike S8; stop and ask if still over |
| A baker picks a color that can't meet contrast (for example a pale yellow) | Unreadable buttons or links | The engine moves the accent until it passes and the picker says so (Section 15.6); the exact color is never used for text or controls |

### 13.4 Open questions for the owner (defaults in brackets)

1. Do your goods have flavors or sizes that need separate lines on the Bake List? \[yes, as optional options\]
2. Should the Open Orders print include unapproved Requests? \[no, behind a toggle\]
3. What contact details must customers give? \[name plus email or phone\]
4. Is a Google Doc for the method and Sheet rows for ingredient quantities the right recipe split? \[yes\]
5. Is a one-time setup of about 10 minutes per baker acceptable, or should v1 stay owner-only for now? \[acceptable; same code either way\]
6. What are the final app name and repository name? \[BakeDesk placeholder\]
7. Should PayPal be offered as a fourth payment method? \[yes, optional, off unless a handle is set\]

**Answered in v3:** UI layer (Mantine 9, all of its packages that fit the plan); color engine (Chromagentic, installed from GitHub); accent saved in the Sheet; default deep olive `#4F5D2F` with earthy neutrals; neutrals tinted by the accent; light and dark only; colors built in the shop script.

### 13.5 Sources behind the stack decisions

These came from search results (summaries, not full pages), so re-check the current details before relying on them: Google's Apps Script quotas page (developers.google.com/apps-script/guides/services/quotas); Apple's 'Sending web push notifications in web apps and browsers' (developer.apple.com); WebKit's 'Web Push for Web Apps on iOS and iPadOS' (webkit.org/blog/13878); OneSignal's iOS web push guide and billing FAQ (documentation.onesignal.com), which state that web push stays free while the new 1,000-user cap applies to mobile push only; Progressier's note on Google sign-in in iOS web apps, set against older Apple Developer Forum reports of breakage. For v3, read directly: Mantine's docs on colors, CSS variables, the theme object, color schemes and form schema validation (mantine.dev, version 9.8); and Chromagentic's `README.md` and `skills/chromagentic/references/engine.md` (github.com/NateBaldwinDesign/Chromagentic).

