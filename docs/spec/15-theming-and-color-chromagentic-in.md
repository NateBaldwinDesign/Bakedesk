## 15. Theming and color: Chromagentic in Mantine

### 15.1 Goal

Each baker picks **one accent color**. It is saved in their Google Sheet (`accent_color`, Section 4). Chromagentic turns it into a complete, accessible color system for light and dark mode: an accent scale, accent states, matching neutrals for backgrounds, surfaces, text and borders, and error, success, warning and info colors that suit the accent and stay distinguishable for color-blind people. That system becomes the Mantine theme, so every component, the storefront, the invoice page and emails use the baker's colors. The default is rust red (`#A4462A`). The neutrals are gray with a barely visible **background tint** that the baker picks separately (`tint_color`, default warm; D-097).

### 15.2 Pipeline

```mermaid
flowchart LR
  A["accent_color in the Sheet"] --> B["Theme.ts in the shop script"]
  B --> C["buildShopTheme() in src/logic/theme.ts (Chromagentic)"]
  C --> D["ShopTheme JSON, cached 6 h"]
  D --> E["storefront.get / invoice.get / settings.get"]
  E --> F["toMantine() in src/theme/shopTheme.ts"]
  F --> G["MantineProvider: theme.colors + cssVariablesResolver"]
  G --> H["Every Mantine component and CSS Module"]
  D --> I["Notify.ts email colors"]
```

- **Install:** a Git submodule at `vendor/chromagentic`, pinned to a commit. The `chromagentic` import is an alias (in `vite.config.ts` and `tsconfig.json`) to its TypeScript source, so no build step or npm publish is needed; `npm install` checks the submodule is present, and CI checks out with `submodules: true`. To update: `git -C vendor/chromagentic fetch && git -C vendor/chromagentic checkout <tag>`, run `npm run theme:default`, then commit. Only `src/logic/theme.ts` and `tools/` import it.
- **Default theme at build time:** `npm run theme:default` runs `tools/build-default-theme.ts`, which calls `buildShopTheme('#4F5D2F')` and writes `src/theme/generated/defaultTheme.ts`. The app uses it before any shop data arrives (Connect screen, landing page, first paint) and whenever a shop has no valid accent. A test fails if the file is stale.
- **Shop theme at run time:** the shop script builds and caches it (Section 6). The browser never runs Chromagentic except on the admin Appearance screen, where a lazy-loaded chunk gives a live preview using the same `buildShopTheme`.

### 15.3 Generation rules (`src/logic/theme.ts`)

`buildShopTheme(accentHex)` is a pure function. It builds one Chromagentic settings object and calls `generateTheme`. Constants live at the top of the file with `THEME_GENERATOR_VERSION`, which is bumped on any change.

| Setting | Value | Why |
| --- | --- | --- |
| `colors.brand` | The accent | The one chosen color |
| `colors.neutral` | Three key colors in OKLCH: the hue of the baker's `tint_color` (not the accent), chroma capped at 0.012, 0.02 and 0.012, lightness 0.96, 0.55 and 0.20. `none` or a grayish tint gives pure gray (D-097). Button colors always come from the pure-gray build, so the tint never changes them. The baker may instead keep their exact accent on buttons in light or dark mode (`exact_buttons_light`, `exact_buttons_dark`, D-108). | The app chrome has a barely visible tint, so the accent stays the only strong color |
| `background` | `{ color: 'neutral' }` | Backgrounds and surfaces are tinted by the neutral |
| `roles` | `text`, `text-subtle`, `text-disabled`, `border`, `border-strong`, `accent` with states `hover` and `active`, `text-on-accent` | The roles Mantine needs (15.5) |
| `status` | `true` | Error, success, warning and info harmonized with the accent and checked for color blindness, each with `-background` and `-border` |
| `steps` | Ten named steps `0`–`9` at WCAG contrasts 1.08, 1.25, 1.6, 2.2, 3, 4.5, 6, 8, 11, 14 | Mantine needs 10 shades per color |
| `modes` | `light` with `backgroundLightness: 0.97`, `dark` with `backgroundLightness: 0.15` | A warm off-white and a soft dark; Chromagentic adds dark-mode contrast compensation automatically |
| `output` | `{ gamut: 'srgb', format: 'hex' }` | Mantine's color helpers, emails and the measured contrast all use sRGB hex. Wide-gamut (Display P3) output is a later option. |
| `formula` | `wcag2` | Matches the WCAG AA rule in Section 8 |

The function then reshapes Chromagentic's output into a `ShopTheme` (15.4), copies its warnings and notes, and sets `adjusted: true` when the generated light-mode `accent` differs noticeably from the chosen color (CIEDE2000 ΔE above 5), so the picker can explain it. An invalid input returns the default theme with `fallback: true`.

**Verified starting point:** with these settings, `#4F5D2F` produced no contrast warnings. Light mode: background `#F8F5EE`, text `#322F28` (12.3:1), accent `#4C5A2C` (6.9:1) with `#F8F5EE` text on it. Dark mode: background `#100D08`, text `#CAC5BC` (11.3:1), accent `#586639` (3.1:1) with white text on it. These numbers become the snapshot for the default theme.

### 15.4 The `ShopTheme` contract (`src/logic/contracts.ts`)

A small JSON object (a few KB), validated with Zod on both sides and sent by the shop script:

- `accent`: the normalized chosen color; `generatorVersion`; `engineVersion`; `fallback`; `adjusted`; `warnings` (plain-English strings).
- `palettes`: ten sRGB hex values each, ordered lightest to darkest (Mantine's order): `accentLight`, `accentDark`, `gray`, `dark`, `red`, `green`, `orange`, `blue`.
- `roles.light` and `roles.dark`: hex values for `background`, `raised`, `floating`, `text`, `textSubtle`, `textDisabled`, `border`, `borderStrong`, `accent`, `accentHover`, `accentActive`, `textOnAccent`, and for each of `error`, `success`, `warning`, `info`: the color, its `Background` and its `Border`.
- `primaryShade`: `{ light, dark }`, the palette index closest to each mode's `accent` role.

### 15.5 Mapping into Mantine (`src/theme/shopTheme.ts`)

`toMantine(shopTheme)` returns a theme override and a `cssVariablesResolver`. `ShopThemeProvider` merges it with `mantineTheme.ts`, passes both to `MantineProvider`, and uses the cached theme for the active shop (from `storage.ts`) until fresh data arrives, so repeat visits paint in the right colors at once.

**Palettes (`theme.colors`):**

| Mantine color | Source | Notes |
| --- | --- | --- |
| `accent` | `virtualColor({ light: 'accent-light', dark: 'accent-dark' })` | `primaryColor`. `accent-dark` is the dark-mode scale reordered lightest to darkest. |
| `gray` | Light-mode neutral steps 0–9 | Mantine's light-mode grays (borders at index 4 hit 3:1, dimmed text at index 6 hits 6:1) |
| `dark` | Dark-mode roles and surfaces, in Mantine's order: 0 `text`, 1 neutral step 8, 2 `textSubtle`, 3 `textDisabled`, 4 `border`, 5 `floating`, 6 `raised`, 7 `background`, 8 and 9 the background darkened in two small OKLCH steps | Mantine's dark mode reads these indexes directly (body is `dark.7`, inputs `dark.6`, borders `dark.4`, text `dark.0`) |
| `red`, `green`, `orange`, `blue` | Chromagentic's harmonized error, success, warning and info scales | Replace Mantine's defaults so `color="red"` stays in the shop's palette. Code uses the names `error`, `success`, `warning` and `info` through small aliases, never raw hue names. |

Mantine's other default colors (grape, violet, cyan and so on) are removed from the theme so they cannot be used by accident.

**CSS variables (`cssVariablesResolver`, `light` and `dark` sections):**

| Mantine variable | Role |
| --- | --- |
| `--mantine-color-body` | `background` |
| `--mantine-color-text` | `text` |
| `--mantine-color-dimmed` | `textSubtle` |
| `--mantine-color-placeholder` | `textSubtle` |
| `--mantine-color-default-border` | `border` |
| `--mantine-color-default` / `-default-hover` / `-default-color` | `raised` / `floating` / `text` |
| `--mantine-primary-color-filled` / `-filled-hover` | `accent` / `accentHover` |
| `--mantine-primary-color-light` / `-light-hover` / `-light-color` | accent palette tint for the mode / one step stronger / `accent` (light) or `accentHover` (dark), chosen so text on the tint passes 4.5:1 |
| `--mantine-primary-color-contrast` | `textOnAccent` |
| `--mantine-color-accent-filled`, `-filled-hover`, `-light`, `-light-hover`, `-light-color`, `-outline`, `-outline-hover`, `-text` | Same values as the primary variables, so `color="accent"` matches |
| `--mantine-color-error` | `error` |
| `--mantine-color-anchor` | `accent` (light) or `accentHover` (dark), whichever passes 4.5:1 as link text |

**BakeDesk role variables** (also written by the resolver, for CSS Modules): `--bd-color-surface-background`, `--bd-color-surface-raised`, `--bd-color-surface-floating`, `--bd-color-text`, `--bd-color-text-subtle`, `--bd-color-text-disabled`, `--bd-color-border`, `--bd-color-border-strong`, `--bd-color-accent`, `--bd-color-accent-hover`, `--bd-color-accent-active`, `--bd-color-text-on-accent`, and `--bd-color-{error|success|warning|info}` with `-background` and `-border`.

**Component wiring:**

- A `variantColorResolver` wraps Mantine's default so the `filled` variant of `accent`, `error`, `success`, `warning` and `info` uses the matching on-color as text (`textOnAccent`, or white or black, whichever passes 4.5:1 for that feedback color), instead of Mantine's fixed white.
- `Card`, `Paper` and the `AppShell` footer use `raised`; `Menu`, `Popover`, `Drawer` and `Modal` use `raised` plus a shadow; status chips use the feedback `-background` with the feedback color as text.
- The runtime `theme-color` meta tags use each mode's `background`.
- Light and dark switch only through Mantine's `data-mantine-color-scheme` attribute. Do not use Chromagentic's static CSS or its `data-theme` switch, so there is only one switch.

### 15.6 Accent picker (More, Appearance)

- A `ColorInput` (hex) with a `ColorPicker` and swatches. The swatches are seed presets defined in `src/logic/theme.ts`: the olive default first, then a few earthy options (for example terracotta, clay, sage, wheat, cocoa, plum, slate blue). Presets are inputs to the engine, not UI colors.
- Choosing a color lazy-loads the engine chunk and shows a live preview panel (a button, a link, a status chip, a card and body text, in light and dark side by side) built from `buildShopTheme`, debounced about 150 ms.
- When `adjusted` is true, show: 'We adjusted your color slightly so text and buttons stay easy to read.' Show the chosen and adjusted swatches side by side. Show any `warnings` in plain words.
- **Save** calls `settings.save({ accent_color })`. The server validates it, rebuilds the theme and returns it; the app applies it at once and caches it. **Reset to default** saves `#4F5D2F`. The value is visible and editable in the Settings tab of the Sheet.
- A separate control sets this device's scheme: Automatic, Light or Dark. It is stored on the device only, not in the Sheet.

### 15.7 Tests

- `src/logic/theme.test.ts` runs a matrix of accents: `#4F5D2F` (default), `#FFFF00`, `#F5DEB3`, `#FFFFFF`, `#000000`, `#808080`, `#FF0000`, `#0000FF`, plus `#ABC` and bad input (`olive`, empty). For each, in both modes: every palette has 10 valid hex values ordered lightest to darkest; `text` and `textSubtle` are at least 4.5:1 on `background` and `raised`; `border` and `accent` are at least 3:1 on `background`; `textOnAccent` is at least 4.5:1 on `accent`, `accentHover` and `accentActive`; each feedback color is at least 4.5:1 on `background` and on its own `-background`; Chromagentic's color-blind check passes; bad input returns the default with `fallback: true`. Measure with Chromagentic's own `contrast()`.
- A snapshot test of the default theme (the values in 15.3).
- `src/theme/shopTheme.test.ts`: the Mantine override merges with Mantine's default theme without errors; `accent` is a virtual color; every resolver section contains each variable in 15.5; no default Mantine hue (grape, violet and so on) remains.
- A component test renders a filled `Button`, a `Badge` and a `TextInput` with a non-default accent in both schemes and checks the variables are applied.
- An Apps Script test against in-memory stores: `storefront.get` includes a valid `ShopTheme`; a second call hits the cache; `settings.save` with a bad hex returns `BAD_REQUEST`; a new accent clears both caches.
- Manual iPhone checklist: default and one custom accent, in light and dark, on the admin app, storefront, invoice and one email.
