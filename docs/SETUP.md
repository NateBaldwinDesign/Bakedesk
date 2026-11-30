# Setup

How to run BakeDesk locally and the values only the owner can fill in.

## Run it

```sh
git clone --recurse-submodules https://github.com/NateBaldwinDesign/Bakedesk.git
cd Bakedesk
npm install          # also checks that vendor/chromagentic is present
npm run dev          # local site at http://localhost:5173
npm run verify       # everything CI runs
```

Already cloned without the submodule? Run `git submodule update --init`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server |
| `npm run verify` | Typecheck, lint, color check, package check, tests, script bundle, site build, bundle budget |
| `npm run build:script` | Bundles the shop script to `dist-script/shop.gs` (and `public/script/shop.gs`, which the site serves for you to copy) |
| `npm run theme:default` | Regenerates `src/theme/generated/defaultTheme.ts` from Chromagentic. Run after changing the theme generator or the submodule |
| `npm run icons` | Redraws the placeholder app icons from the default theme |
| `npm run spec:split` | Copies `docs/BUILD_PLAN.md` into `docs/spec/`. Run after editing the plan |

## Site settings (GitHub repository variables)

The site reads two public values when it builds. They are not secrets, and they never go in the code.

| Variable | What it is | Example shape |
| --- | --- | --- |
| `SHOP_URL` | Your shop script's web app link (Section "Set up your shop" below) | `https://script.google.com/macros/s/AKfyc.../exec` |
| `GOOGLE_CLIENT_ID` | Lets you sign in to admin with Google (next section) | `1234567890-abc123.apps.googleusercontent.com` |

**To set them:** on GitHub open the repository, then **Settings > Secrets and variables > Actions**, choose the **Variables** tab (not Secrets), and click **New repository variable** for each. Then open **Actions > Verify and deploy > Run workflow** so the site rebuilds with them.

Until `SHOP_URL` is set, the storefront says "This shop isn't set up yet" and admin explains what to do. Nothing breaks.

**On your computer:** create a file named `.env.local` in the project folder (git ignores it) with:

```sh
VITE_SHOP_URL=https://script.google.com/macros/s/AKfyc.../exec
VITE_GOOGLE_CLIENT_ID=1234567890-abc123.apps.googleusercontent.com
```

The site lives at `https://natebaldw.in/Bakedesk/` (your custom domain), so Google needs the origin `https://natebaldw.in`, not a `github.io` address.

### 🔧 Get the Google client ID (free, no billing)

Menu names may shift slightly; the Google guide is "Get started with the Google Auth Platform".

1. Open [console.cloud.google.com](https://console.cloud.google.com), sign in, and create a new project named `BakeDesk`. Skip any billing prompt; none is needed.
2. Open **Google Auth Platform** (search "Google Auth Platform" in the top bar) and click **Get started**.
   - App name: `BakeDesk`. Support email: yours.
   - Audience: **External**. Do not pick "Personal": only you could sign in.
   - Contact email: yours. Agree and **Create**.
3. **Branding:** do not upload a logo. A logo makes Google require a review; without one, no review is needed for the basic sign-in this app uses (only `openid` and `email`).
4. **Data Access:** add the scopes `openid` and `.../auth/userinfo.email`. Add nothing else.
5. **Clients > Create client:**
   - Application type: **Web application**. Name: `BakeDesk site`.
   - Authorized JavaScript origins, add all four: `https://natebaldw.in`, `http://localhost`, `http://localhost:5173`, `http://localhost:5174`. Google sign-in only works from these exact addresses. If `npm run dev` prints another port (5173 was busy), add that one too, or close the other dev server.
   - Leave "Authorized redirect URIs" empty. Click **Create**.
6. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`). Google also shows a client secret: BakeDesk does not use it, so do not share or save it anywhere in the project.
7. **Audience > Test users > Add users:** add the Google account that owns your shop. Leave the app in **Testing**; do not publish. With one shop, only you sign in, and publishing would require a homepage and privacy policy page. (Testing mode's 7-day limit applies to long-term access tokens, which BakeDesk does not use.)
8. Save the client ID as the `GOOGLE_CLIENT_ID` repository variable (see above).

### 🔧 Set up your shop

The shop script grows over the coming phases; today it answers `ping` and handles baker sign-in.

**Before you copy the script,** make sure `VITE_GOOGLE_CLIENT_ID` is in your `.env.local`. `npm run build:script` writes that client ID into the script, so the shop can check that each Google sign-in was made for this site. It prints a warning if the ID is missing. (The copy the deployed site serves at `script/shop.gs` already has the ID from the `GOOGLE_CLIENT_ID` variable.)

1. Create a blank Google Sheet named after your shop.
2. In the Sheet, open **Extensions > Apps Script**. Delete the sample code and paste the contents of `dist-script/shop.gs` (run `npm run build:script` first), then save.
3. **Skip this step for now.** The `setup` function arrives in Phase 2; until then the script has only `doGet` and `doPost`. Once it exists: choose the function `setup` and click **Run**. Approve the permissions.
4. Click **Deploy > New deployment**, pick type **Web app**, set **Execute as: Me** and **Who has access: Anyone**, and click **Deploy**. If Google asks you to authorize and shows "Google hasn't verified this app", click the small **Advanced** link at the bottom left, then **Go to (project name) (unsafe)**. This is safe: it is your own script in your own account.
   The script asks for three permissions: to see and edit this one Sheet (orders and sign-in sessions), to connect to an external service (it asks Google to confirm each sign-in), and to see your email address (only the shop owner's account may sign in).
5. Copy the **Web app URL** (it ends in `/exec`, not `/dev`) and save it as the `SHOP_URL` repository variable.

**Updating the script later:** run `npm run build:script`, paste the new code over the old, then **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**. The URL stays the same, so `SHOP_URL` does not change. If an update adds permissions, Google asks you to approve them during the deploy, as in step 4. Also replace `appsscript.json`: in the Apps Script editor open **Project Settings**, tick **Show "appsscript.json" manifest file in editor**, then paste `dist-script/appsscript.json` over that file before you deploy.

### 🔧 Sign in and pair your iPhone

1. Open the site, tap **Baker sign-in** at the bottom of the storefront, and use **Sign in with Google** with the shop owner's account. Any other account is refused.
2. The Home Screen app on an iPhone keeps its own storage, separate from Safari. To sign it in, open admin on a signed-in device, go to **More > Pair a device**, and type the 8-character code in the app's sign-in screen within 5 minutes. Each code works once.
3. Sign-in lasts 30 days from the last time you use it. Up to 3 devices stay signed in; signing in on a fourth signs out the one used least recently. **More > Sign out of this device** ends it right away. Sessions are listed (as hashes, never the real key) in the **Sessions** tab of your Sheet; deleting a row there signs that device out.

The app name comes from `displayName` in `package.json`.

## Deploy

1. 🔧 In the GitHub repository, open Settings > Pages and set Source to "GitHub Actions". (Done.)
2. Merge to `main`. `.github/workflows/deploy.yml` runs `npm run verify` and publishes `dist/` to `https://natebaldw.in/Bakedesk/`. Pull requests run the same checks without deploying.
