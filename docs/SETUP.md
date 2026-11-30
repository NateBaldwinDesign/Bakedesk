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
| `npm run build:script` | Bundles the shop script to `dist-script/shop.gs` (and `public/script/shop.gs` for the onboarding page) |
| `npm run theme:default` | Regenerates `src/theme/generated/defaultTheme.ts` from Chromagentic. Run after changing the theme generator or the submodule |
| `npm run icons` | Redraws the placeholder app icons from the default theme |
| `npm run spec:split` | Copies `docs/BUILD_PLAN.md` into `docs/spec/`. Run after editing the plan |

## Placeholders the owner fills in

These live in `src/config.ts`. They are public values, not secrets; never put a secret in that file.

| Placeholder | Needed for | When |
| --- | --- | --- |
| `{{GOOGLE_CLIENT_ID}}` | Google sign-in for bakers | Now (card P1-T07) |
| `{{TEMPLATE_SHEET_ID}}` | Copying a ready-made shop for new bakers | Wait until Phase 7. The shop script is still a stub, so a template made now would go out of date. |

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
   - Authorized JavaScript origins, add all three: `https://natebaldw.in`, `http://localhost`, `http://localhost:5173`.
   - Leave "Authorized redirect URIs" empty. Click **Create**.
6. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`). Google also shows a client secret: BakeDesk does not use it, so do not share or save it anywhere in the project.
7. **Audience > Publish app**, so any baker's Google account can sign in (testing mode allows only listed test users).
8. Give the client ID to the agent, or paste it into `src/config.ts` in place of `{{GOOGLE_CLIENT_ID}}`.

### 🔧 Get the template Sheet ID (Phase 7)

Run `npm run build:script`, create a Sheet named "BakeDesk template", paste `dist-script/shop.gs` into Extensions > Apps Script, share the Sheet as "Anyone with the link: Viewer", and copy the ID from its URL (the long part between `/d/` and `/edit`).

The app name comes from `displayName` in `package.json`.

## Deploy

1. 🔧 In the GitHub repository, open Settings > Pages and set Source to "GitHub Actions". (Done.)
2. Merge to `main`. `.github/workflows/deploy.yml` runs `npm run verify` and publishes `dist/` to `https://natebaldw.in/Bakedesk/`. Pull requests run the same checks without deploying.
