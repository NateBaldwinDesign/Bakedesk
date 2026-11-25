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

| Placeholder | Where to get it | Needed for |
| --- | --- | --- |
| `{{GOOGLE_CLIENT_ID}}` | Google Cloud console: create a free project, then an OAuth 2.0 Web client ID with the authorized JavaScript origin `https://USERNAME.github.io`. No billing needed. | Google sign-in (Phase 1, after spike S2) |
| `{{TEMPLATE_SHEET_ID}}` | Run `npm run build:script`, create a Sheet named "BakeDesk template", paste `dist-script/shop.gs` into Extensions > Apps Script, share the Sheet as "Anyone with the link: Viewer", and copy the ID from its URL. | Onboarding (Phase 7) |

The app name comes from `displayName` in `package.json`.

## Deploy

1. 🔧 In the GitHub repository, open Settings > Pages and set Source to "GitHub Actions".
2. Push to `main`. `.github/workflows/deploy.yml` runs `npm run verify` and publishes `dist/`. Pull requests run the same checks without deploying.
