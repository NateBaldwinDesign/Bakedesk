## 14. UI layer: Mantine

Mantine is BakeDesk's only UI toolkit. It supplies components, hooks, forms, date pickers, toasts, dialogs and small stores, and it is fully themeable, so the shop theme (Section 15) restyles every component at once.

### 14.1 Packages and setup

| Package | Use for | Not for |
| --- | --- | --- |
| `@mantine/core` | Every layout and control (table in 14.3) | |
| `@mantine/hooks` | `useMediaQuery`, `useDisclosure`, `useDebouncedValue`, `useNetwork` (offline banner), `useClipboard`, `useInterval` (60-second polling), `useDocumentVisibility` (pause polling) | Server data |
| `@mantine/form` | Every form, validated with `schemaResolver(zodSchema, { sync: true })` using the same Zod schemas as the server | |
| `@mantine/dates` | `Calendar`, `DatePickerInput`, `TimeInput` for due dates, schedules and report ranges; `DatesProvider` set to the shop timezone, first day of week and locale | Date math in `src/logic` |
| `@mantine/notifications` | Success, error and undo toasts, placed bottom-center above the tab bar | Messages that need an answer |
| `@mantine/modals` | Confirm dialogs for destructive actions; opened with `modals.openConfirmModal` | Long forms (use a full screen or `Drawer`) |
| `@mantine/store` | Small app-wide state: active shop ID, offline flag, install-banner dismissal | Anything from the shop script (TanStack Query owns it) |

Pin one exact version for every `@mantine/*` package and upgrade them together. Other Mantine packages (for example `@mantine/charts` for the Phase 8 dashboard) need their own card and `DECISIONS.md` entry.

**Setup rules:**

- `postcss.config.cjs` uses `postcss-preset-mantine` and `postcss-simple-vars` with Mantine's breakpoint variables.
- Import Mantine CSS with the layered files (`@mantine/core/styles.layer.css` and the same for dates, notifications) so CSS Modules override them without `!important`. If spike S8 shows the CSS is too large, import per-component style files on each route instead.
- `App.tsx` renders exactly one `ShopThemeProvider` (which wraps `MantineProvider`, Section 15.5), then `Notifications` and `DatesProvider`. `ModalsProvider` is rendered by the admin shell, since only the admin uses confirm dialogs and customer pages shouldn't download them (D-027). No other file renders `MantineProvider`.
- The color-scheme manager in `src/theme/colorScheme.ts` stores the device's choice (`auto`, `light`, `dark`) through `storage.ts`, because rule 2 of the lint list forbids `localStorage` elsewhere. Default is `auto` (follow the iPhone setting).
- `tests/setup.ts` stubs `window.matchMedia`, `ResizeObserver` and `scrollIntoView` for jsdom. `tests/renderWithProviders.tsx` renders any component inside the real providers, with an optional `accent` and `colorScheme`, and every component test uses it.

### 14.2 Theme defaults that enforce the iPhone rules

`src/theme/mantineTheme.ts` builds the static part of the theme with `createTheme`; the shop theme adds colors on top (Section 15.5).

| Rule | Theme setting |
| --- | --- |
| Tap targets of at least 44 px | Default `size` for `Button`, `ActionIcon`, `SegmentedControl`, `Tabs`, `Chip`, `Checkbox`, `Radio`, `Switch` and inputs set so the hit area is at least 44 px; where a Mantine size is smaller, set the component's height variable in `theme.components`. A test renders each and checks the computed size. |
| Input text at least 16 px | `TextInput`, `Textarea`, `NumberInput`, `Select`, `Autocomplete`, `PasswordInput`, `DatePickerInput` and `TimeInput` default to a size whose font size is 16 px, or override `--input-fz` to `16px`. A test checks it. |
| Legible at larger text sizes | Font sizes in `rem`; `scale: 1`; no fixed heights on text containers |
| One look | Body text is the self-hosted Source Sans 3 and headings are the self-hosted Caladea, the only font downloads (D-071); buttons, chips, badges and segmented controls are pills; other radius grows with size (inputs `md` 10 px, cards `lg` 14 px, sheets `xl` 20 px); badges are soft (`light`) in sentence case; `defaultRadius: 'md'`; `cursorType: 'pointer'`; `respectReducedMotion: true`; `focusRing: 'auto'` |
| Colors | `primaryColor: 'accent'`, `autoContrast: false` (contrast comes from Chromagentic), and no color values in this file |

### 14.3 Component choices

Use the Mantine component before writing a custom one. Custom components live in `src/components/` and are built from Mantine parts.

| Pattern | Mantine component |
| --- | --- |
| App frame, bottom tab bar, headers | `AppShell` with `header` and `footer`, safe-area padding; from `sm` up, `navbar` with `NavLink` instead of the footer |
| Segments (Requests, Open, Complete, All) | `SegmentedControl` with `Badge` counts |
| Order and goods cards | `Card`, `Group`, `Stack`, `Text`, `Badge` (status chip) |
| Search | `TextInput` with a search icon and `type="search"` |
| Bottom sheets (day sheet, good sheet) | `Drawer` with `position="bottom"` |
| Overflow menu | `Menu` |
| Quantity stepper | `NumberInput` with `min`, `max`, `step` |
| Option pickers | `Radio.Group` or `Chip.Group` for single choice, `Checkbox.Group` for multiple |
| Due date and availability calendar | `Calendar` or `DatePickerInput` with `excludeDate` and `getDayProps` fed by the availability logic |
| Request form | `Stepper` |
| FAQ on the storefront | `Accordion` |
| Reorder goods and FAQ | A drag handle per row (package to be approved) plus 'Move up' and 'Move down' `ActionIcon`s |
| Photo picker and preview | `FileButton`, `Image` with a fallback, `AspectRatio` |
| Zoomable inspiration photos | `Modal` with `fullScreen` |
| Loaders | `BakeryLoader` (`src/components/`) for a whole page; `Skeleton` for a part of an open page (D-123) |
| Toasts and undo | `@mantine/notifications` |
| Confirm dialogs | `@mantine/modals` |
| Copy link, Zelle contact | `CopyButton` |
| Offline and announcement banners | `Alert` |
| Report previews | `Table` (print styles from `print.css`) |
| Accent picker | `ColorInput` with `swatches` and a `ColorPicker` inside a `Popover` (Section 15.6) |
| Tabs on a good's detail | `Tabs` |

### 14.4 Styling rules

- Prefer component props, then `theme.components` defaults, then CSS Modules. Use style props only with theme tokens (for example `p="md"`, `c="dimmed"`), never raw values.
- CSS Modules read only variables: `--mantine-*` for Mantine values and `--bd-*` for BakeDesk roles (Section 15.5). No color literals (the color-literal check enforces it).
- Use Mantine's `classNames` and `vars` to restyle a component part; never target Mantine's internal class names.
- Every icon-only control has an `aria-label`. Every input has a visible `label`.
- Status chips pair color with text, never color alone.
- The look (D-042, revised by D-071 and D-072): one bold Caladea title per screen, everything else quiet. No lines between areas: background color and soft shadows separate them, and dividers are faint. Tint instead of fill. A filled button means the screen's one main action; other actions are `light`, `default` or `subtle`. Lists of records are iOS-style grouped lists with inset dividers. Motion only answers a tap.

