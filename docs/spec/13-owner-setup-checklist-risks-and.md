## 13. Owner setup, checklist, risks and open questions

### 13.1 Owner setup (`docs/SETUP.md`)

The owner sets up the shop once by following `docs/SETUP.md`. Each step has a 'Having trouble?' note.

1. **Create the Sheet.** A blank Google Sheet named after the shop.
2. **Add the script.** Extensions, Apps Script, then paste the code the site serves at `/script/shop.gs`.
3. **Authorize the script.** Choose `setup`, Run, and approve permissions. Explain the 'Google has not verified this app' screen (Advanced, then continue to the project) and why it is safe: it is the owner's own script.
4. **Deploy it.** Deploy, New deployment, type Web app, Execute as: Me, Who has access: Anyone, then copy the Web app URL.
5. **Save it in GitHub.** Repository Settings, Secrets and variables, Actions, Variables: set `SHOP_URL` to that URL (and `GOOGLE_CLIENT_ID`), then re-run the deploy workflow.
6. **Install and sign in.** Open `#/admin` on the iPhone, sign in with Google, add it to the Home Screen and pick alerts.
7. **Pick your color (optional).** More, then Appearance.

Common errors the admin detects and explains: a `/dev` URL instead of `/exec`; access not set to Anyone; `setup` not yet run; signing in with a different Google account than the one that owns the script; `SHOP_URL` not set.

**Updating the shop:** when `ping` reports a version below `MIN_SCRIPT_VERSION`, show 'Your shop script is out of date' with steps: copy the new script from `/script/shop.gs`, paste it over the old code, then Deploy, Manage deployments, Edit, New version (the URL stays the same). Keep a `CHANGELOG.md`.

**Later: more shops.** Supporting other bakers would add back a setup wizard, a template Sheet to copy, and a way to choose a shop. The shop ID is already a parameter of every call, so this is additive.

### 13.2 Owner checklist (steps only a human can do)

1. 🔧 Create a public GitHub repository and set Pages to deploy from GitHub Actions.
2. 🔧 Create a free Google Cloud project and an OAuth Web client ID with the site origin (`https://natebaldw.in`, plus `http://localhost` and `http://localhost:5173` for local testing; step-by-step in `docs/SETUP.md`); no billing is needed. Save it as the `GOOGLE_CLIENT_ID` repository variable.
3. ✅ Chromagentic is a Git submodule at `vendor/chromagentic` (pinned to v1.0.0-beta.0, D-067). No change to the Chromagentic repository is needed. Clone BakeDesk with `git clone --recurse-submodules`, or run `git submodule update --init` after cloning.
4. 🔧 Set up your shop with Section 13.1 and save its URL as the `SHOP_URL` repository variable.
5. 🔧 On the iPhone: install the web app, sign in, and enable alerts.
6. 🔧 Only if web push is chosen: create a free OneSignal account and app for your shop.

### 13.3 Risks and fallbacks

| Risk | Impact | Fallback |
| --- | --- | --- |
| Google sign-in is unreliable in the installed iPhone app | Cannot log in | Pairing code from Safari; 30-day session |
| Apps Script cold starts | Slow screens | Skeletons, caching, optimistic updates, small payloads |
| Apps Script email quota (about 100 recipients a day) | Alerts stop | Quota counter in Settings, morning digest, ntfy push |
| Drive thumbnail URLs change or throttle | Photos break | Alternate URL style (spike S5); small inline thumbnails inside `storefront.get` |
| iOS web push is inconsistent | Missed alerts | ntfy as the default; email always on |
| Google changes script consent or verification rules | Setup friction | Keep scopes minimal; update `docs/SETUP.md` |
| The shop script falls behind the site | Bugs, missing features | Version check, update flow, changelog |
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
2. Should the Open Orders print include unpaid Requests? \[no, never; confirmed in D-184\]
3. What contact details must customers give? \[name plus email or phone\]
4. Is a Google Doc for the method and Sheet rows for ingredient quantities the right recipe split? \[yes\]
5. Is a one-time setup of about 10 minutes per baker acceptable, or should v1 stay owner-only for now? \[acceptable; same code either way\]
6. What are the final app name and repository name? \[BakeDesk placeholder\]
7. Should PayPal be offered as a fourth payment method? \[yes, optional, off unless a handle is set\]

**Answered in v3:** UI layer (Mantine 9, all of its packages that fit the plan); color engine (Chromagentic, installed from GitHub); accent saved in the Sheet; default deep olive `#4F5D2F` with earthy neutrals; neutrals tinted by the accent; light and dark only; colors built in the shop script.

### 13.5 Sources behind the stack decisions

These came from search results (summaries, not full pages), so re-check the current details before relying on them: Google's Apps Script quotas page (developers.google.com/apps-script/guides/services/quotas); Apple's 'Sending web push notifications in web apps and browsers' (developer.apple.com); WebKit's 'Web Push for Web Apps on iOS and iPadOS' (webkit.org/blog/13878); OneSignal's iOS web push guide and billing FAQ (documentation.onesignal.com), which state that web push stays free while the new 1,000-user cap applies to mobile push only; Progressier's note on Google sign-in in iOS web apps, set against older Apple Developer Forum reports of breakage. For v3, read directly: Mantine's docs on colors, CSS variables, the theme object, color schemes and form schema validation (mantine.dev, version 9.8); and Chromagentic's `README.md` and `skills/chromagentic/references/engine.md` (github.com/NateBaldwinDesign/Chromagentic).

