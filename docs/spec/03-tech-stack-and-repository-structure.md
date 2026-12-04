## 3. Tech stack and repository structure

One TypeScript codebase produces two outputs: the React site (deployed to GitHub Pages) and a single JavaScript file for the shop's Apps Script.

| Concern | Choice | Notes |
| --- | --- | --- |
| Build and UI | Vite, React 19, TypeScript (strict) | Lazy-load admin, storefront and invoice routes as separate chunks. Mantine 9 requires React 19.2 or later. |
| UI components | Mantine 9 (`@mantine/core`, `@mantine/hooks`) | Section 14; pin one exact version for every `@mantine/*` package |
| Routing | React Router with clean addresses (D-136) | Routes `/` (storefront), `/admin/...`, `/request`; a page about one record takes its ID after `?` (`/admin/order?id=ID`). The build writes a copy of the app page at each address, since GitHub Pages has no server rewrites. Customer order links stay `/#/i/CODE` so the code never reaches the web host. Old `#/` links still work. |
| Data and cache | TanStack Query with its cache persisted to IndexedDB | Lets the admin app show last-synced data offline |
| Small app-wide state | `@mantine/store` | Offline flag, install-banner dismissal; never server data (that is TanStack Query's job) |
| Forms and validation | `@mantine/form` with its built-in `schemaResolver` and Zod | Zod schemas live in `src/logic` and are bundled into the script too, so client and server validate identically. No extra resolver package is needed. |
| Dates in the UI | `@mantine/dates` (requires `dayjs`) | Mantine 9 date pickers use `YYYY-MM-DD` strings, matching the Sheet. `dayjs` is allowed only inside date-picker adapters; `src/logic` stays date-library-free. |
| Toasts and dialogs | `@mantine/notifications`, `@mantine/modals` | Undo toasts, error toasts, confirm dialogs for destructive actions |
| Color | Chromagentic, installed from GitHub and pinned to a commit | The only source of colors (Section 15). Depends on `colorjs.io` (MIT). |
| PWA | `vite-plugin-pwa` (Workbox), update mode 'prompt' | Section 11 lists the iPhone requirements |
| Styling | Mantine theme and style props, plus CSS Modules that read `--mantine-*` and `--bd-*` variables | PostCSS with `postcss-preset-mantine` and `postcss-simple-vars`; Mantine styles imported as `@mantine/*/styles.layer.css` so CSS Modules win without `!important`. Separate `print.css` for the print views. |
| Sanitizing | DOMPurify | Only for Google Doc recipe previews |
| Dates and money in logic | ISO date strings and integer cents, helpers in `src/logic` | No date library in logic; avoids timezone drift |
| QR codes | One small free QR library, chosen in Phase 3 and logged in `DECISIONS.md` | Needed for the storefront link and the ntfy subscribe code; Mantine has no QR component |
| Tests | Vitest and React Testing Library | Logic has the highest coverage; fixture in Section 9. A Vitest setup file adds the `matchMedia` and `ResizeObserver` stubs Mantine needs in jsdom. |
| Deploy | GitHub Actions: install, test, build, upload Pages artifact, deploy | Set `VITE_BASE` to the repository name so assets resolve under a project path; pass the repository variables `SHOP_URL` and `GOOGLE_CLIENT_ID` to the build as `VITE_SHOP_URL` and `VITE_GOOGLE_CLIENT_ID` |
| Script bundle | esbuild, run by `npm run build:script` | Emits `dist-script/shop.gs` (including Chromagentic) and copies it to `public/script/` so the site serves the latest script for the owner to copy when updating |

Apps Script needs `doGet`, `doPost`, `setup` and trigger handlers as top-level function declarations, so `tools/build-script.ts` must append thin wrappers that call into the bundled code.

```
/
  index.html  vite.config.ts  postcss.config.cjs  tsconfig.json  package.json
  public/   icons/ (180, 192, 512, maskable)   script/ (generated)
  src/
    main.tsx  App.tsx  routes.tsx  config.ts  storage.ts
    api/      client.ts (envelope, errors)  shop.ts (shop link checks)  queries.ts
    auth/     google.ts  session.ts  pairing.ts
    logic/    availability.ts  totals.ts  aggregate.ts  theme.ts
              schema.ts  contracts.ts  index.ts
    theme/    mantineTheme.ts (createTheme, component defaults)
              shopTheme.ts (ShopTheme -> Mantine colors and CSS variables)
              ShopThemeProvider.tsx  colorScheme.ts  generated/defaultTheme.ts
    admin/    shell/ orders/ schedule/ goods/ print/ settings/ (incl. appearance/, storefront content)
    storefront/   invoice/   components/ (incl. dates/)   styles/ (print.css)
  apps-script/
    src/      Main.ts Auth.ts Sheets.ts Goods.ts Drive.ts Orders.ts
              Reports.ts Notify.ts Setup.ts Theme.ts Triggers.ts
    appsscript.json
  tools/      build-script.ts  build-default-theme.ts  check-*.ts (run with tsx)  mock-shop-server/
  tests/      fixtures/ (seed.json, expected-open-orders.json, expected-bake-list.json)
              setup.ts  renderWithProviders.tsx
  docs/       SETUP.md  DATA_MODEL.md  DECISIONS.md
  .github/workflows/deploy.yml
```

**Testable seams and root files:** Apps Script code talks to Google only through small interfaces (`SheetStore`, `DriveStore`, `Mailer`, `Clock`) that have in-memory implementations for Node tests, and a `tools/mock-shop-server` serves the real API envelope from them so the React app and Playwright end-to-end tests run with no Google account. Task zero (Section 0A) also adds `AGENTS.md`, `CLAUDE.md`, `.claude/skills/` and `docs/spec/` at the repository root.

