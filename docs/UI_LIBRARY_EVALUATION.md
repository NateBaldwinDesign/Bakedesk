# UI library evaluation: restyle Mantine or move to shadcn/ui

Card UI-L00. Decision D-070. Written 2026-12-01.

## 1. Short answer

**Keep Mantine for now and build a real BakeDesk design layer on top of it. Do not switch to shadcn/ui yet.**
Confirm this with one small restyle trial (card UI-L01) that the owner judges on an iPhone. If the
restyled trial still looks cheap, switch to shadcn/ui using the migration guide in Section 9, which
is ready to use.

Why, in three points:

1. **Most of what looks cheap comes from settings we never changed, not from limits in Mantine.**
   We set colors, radius and headings, but never set spacing, shadows, font sizes, line heights,
   or how inputs, alerts, toasts and sheets look. Those parts still use Mantine's default look,
   which people recognize from thousands of other sites. shadcn/ui would also look like "a shadcn
   site" unless we design those same things.
2. **shadcn/ui doesn't fit our size limits.** Measured below: a storefront built with shadcn
   components loads about 19 KB *more* JavaScript than the Mantine parts it would replace. Admin
   is already 2.4 KB under its limit. While both libraries are in use during a gradual switch,
   every page would be about 50 KB over its limit. You asked to keep today's limits, so a
   gradual switch is not possible and a full switch needs extra trimming.
3. **A switch is large.** 59 files import Mantine. Our rules (AGENTS.md, spec Section 14,
   the `mantine-ui` skill), the lint rules, the theme bridge and the test helper are all built
   around it. The same effort spent on design gets visible results sooner.

shadcn/ui does have real strengths: you own each component's code, so changing it is easy; its
bottom sheet supports swipe-to-close like iOS; and its CSS is much smaller (16 KB against 41 KB).
Section 5 covers this, and the plan below keeps those benefits where possible.

## 2. What you asked for

| Question | Your answer |
| --- | --- |
| What bothers you | Generic default-library look, spacing and density, buttons and inputs, cards and surfaces, navigation and app frame, dialogs, drawers and toasts |
| Visual direction | Clean, minimal, modern, with a subtle brand twist |
| Tailwind CSS | Only if clearly worth it |
| Primitives | Recommend one |
| Size limit | Stay within today's limits (storefront 225 KB, admin 210 KB, invoice 210 KB of JavaScript, gzipped; D-052, D-047, D-061) |
| Gradual switch | Allowed |
| Prototype first | Yes |

## 3. Measurements

All numbers are gzipped, from `npm run build`, `npm run check:budget` and a source-map breakdown,
measured on 2026-12-01.

### 3.1 Today

| First load | JavaScript | Limit | Room left | CSS |
| --- | --- | --- | --- | --- |
| Admin | 207.6 KB | 210 KB | **2.4 KB** | 42.1 KB |
| Storefront | 202.4 KB | 225 KB | 22.6 KB | 41.8 KB |
| Invoice | 202.1 KB | 210 KB | 7.9 KB | 42.1 KB |

How the JavaScript splits (approximate):

| Package | Admin | Storefront | Invoice |
| --- | --- | --- | --- |
| react-dom + react | 67 KB | 68 KB | 68 KB |
| **Mantine visual parts** (core, notifications, modals, and their helpers react-transition-group and react-remove-scroll) | **45 KB** | **35 KB** | **36 KB** |
| react-router | 30 KB | 31 KB | 30 KB |
| zod | 28 KB | 29 KB | 29 KB |
| Our code | 14 KB | 17 KB | 18 KB |
| TanStack Query | 11 KB | 11 KB | 11 KB |
| Mantine hooks (kept in any case) | 4 KB | 3 KB | 3 KB |

Nearly all the CSS (41.4 KB) is Mantine's full stylesheet, which includes every component, not
only the ones we use.

### 3.2 shadcn/ui trial build

A separate throwaway project (outside the repo, nothing added to BakeDesk) made with
`shadcn@4.23.1 init --template vite --base base` (Base UI 1.9, Tailwind 4.3). It rendered the
storefront's set of parts (Button, Card, Badge, Alert, Skeleton, Spinner, Separator, Aspect Ratio,
Field, Input, Textarea, Native Select, Drawer, Toast), then the admin's extra parts (Dialog, Alert
Dialog, Switch, Radio Group, Checkbox, Toggle Group, Tabs, Table, Accordion, Progress).

| Set | JavaScript added on top of React | CSS |
| --- | --- | --- |
| Storefront set | about 54 KB | 15.6 KB |
| Storefront + admin set | about 71 KB | 15.9 KB |

Where the storefront set's 54 KB goes: Base UI about 30 KB (most of it the swipeable Drawer and
the Toast), Tailwind class names inside the components about 9 KB, the `cn` class-merging helper
8 KB, icons and small helpers the rest.

**Comparison for the storefront:** Mantine parts 35 KB against shadcn about 54 KB, so **about
19 KB more JavaScript** and **about 26 KB less CSS**. Our budgets count JavaScript only. With
careful trimming (plain `clsx` instead of `cn`, plain HTML for simple parts like Card and Badge),
shadcn could probably come down to about Mantine's size, but not clearly below it.

**During a gradual switch** both libraries load on every page: about +50 KB, which puts all three
pages over their limits.

### 3.3 What Mantine can still give back

- Mantine ships one CSS file per component. Importing only the ~40 components we use, instead of
  the full stylesheet, should cut CSS well below 41 KB. To be measured in UI-L01.
- Mantine 9 has a `headless` mode and an `unstyled` prop that remove Mantine's styles from a part
  entirely while keeping its behavior and accessibility. That gives shadcn-style "we own every
  line of CSS" control, one component at a time, at no JavaScript cost.

## 4. How we use Mantine today

59 files import Mantine. Count of non-test files per import:

| Group | Parts (files) |
| --- | --- |
| Layout | Stack (30), Group (25), Box (7), SimpleGrid (6), Center (2), Container (1), AspectRatio (3), Divider (5) |
| Text | Text (35), Title (25), Anchor (7), List (1), Typography (1), Code (1) |
| Actions | Button (32), ActionIcon (9), UnstyledButton (3), CopyButton (3), FileButton (2), CloseButton (1) |
| Inputs | TextInput (14), Textarea (8), NativeSelect (7), Switch (7), NumberInput (5), Checkbox (3), Radio (3), Chip (2), SegmentedControl (8), ColorPicker (1), ColorSwatch (1) |
| Surfaces | Card (10), Paper (3), Badge (9), ThemeIcon (1), Image (9) |
| Feedback | Alert (26), Skeleton (16), LoadingOverlay (6), Loader (2), Progress (1), notifications (11) |
| Overlays | Drawer (4), Modal (2), modals.openConfirmModal (2) |
| Navigation and frame | AppShell (1), NavLink (1), Tabs (1), Accordion (1), Table (3) |
| Dates | Calendar (1), DatesProvider (1) |
| Forms and state, no visuals | useForm (6), useNetwork (5), useDebouncedValue (2), useMediaQuery, useInterval, useCallbackRef, `@mantine/store` |
| Theme plumbing | MantineProvider, createTheme, mergeThemeOverrides, colorsTuple, virtualColor, variantColorResolver, cssVariablesResolver, color-scheme manager (5 files in `src/theme/`) |

Current custom styling: `src/theme/mantineTheme.ts` (105 lines: tap sizes, input font size, radius,
headings, badge, raised surfaces), `src/theme/components.module.css` (layout-only helpers), and 8
screen CSS Modules. The theme sets **no** spacing scale, font sizes, line heights or shadows, and
gives no styling to Alert, Notification, Drawer content, inputs, labels or SegmentedControl beyond
tap sizes.

## 5. Why it looks cheap: problem by problem

| Problem | Real cause | Can Mantine fix it? | Would shadcn fix it on its own? |
| --- | --- | --- | --- |
| Generic look | Default spacing, font sizes, line heights, shadows, input frames, alert and toast styles are Mantine's. | Yes: a full set of design settings plus per-part CSS (Section 8). | No. A default shadcn site is just as recognizable. It needs the same design work. |
| Spacing and density | Theme never sets a spacing scale; screens use default `gap` values; no shared page or section layout. | Yes: our own spacing scale and a few layout parts (page, section, grouped list). | No. It's layout work either way. |
| Buttons and inputs | Default Mantine input frame, label (14 px, weight 500), error text, button padding and weight. | Yes: `classNames` for each inner part (root, label, input, section, error) in one CSS file per component. | Easier to change (edit the source file), same result. |
| Cards and surfaces | Our D-042 choice: thin lines, no shadows, flat raised surface. Flat, bordered boxes read as plain. | Yes: depth levels (soft shadow plus hairline), padding, pressed state. | No. shadcn cards are also flat, bordered boxes by default. |
| Navigation and frame | Already our own CSS (frosted bars, tab bar). AppShell only positions things. | Yes. It's our design. | No. shadcn has a desktop Sidebar but no phone tab bar. We'd still build it. |
| Dialogs, drawers, toasts | Mantine's bottom Drawer is a sliding panel, not an iOS sheet: no grabber, no swipe to close, no snap heights. Toasts keep Mantine's left color bar look. | Look: yes. **Swipe to close: no**, not without writing our own gesture code. | **Yes, this is shadcn's one clear advantage:** Base UI's Drawer has swipe to close and snap points; its Toast is modern. |
| Hard to change in code | Mantine styling is indirect: props, then `theme.components`, then CSS Modules with Mantine's part names. Hard to know where a look comes from. | Partly: put every component's look in one file each (`src/theme/parts/Button.module.css`, and so on), so changing a button means editing one file. | Yes: each component is a file in our repo. This is shadcn's main appeal. |

**Summary:** five of the seven problems are design work we haven't done yet, and would also need doing
with shadcn. One (swipe-to-close sheets) is a real Mantine gap. One (where to edit a look) is a
real difference that we can mostly close with how we organize files.

## 6. Mantine and shadcn/ui, part by part

shadcn/ui today (v4.23, Base UI by default since July 2026; Radix and React Aria also supported)
copies component code into the repo, styled with Tailwind CSS classes and themed with CSS
variables. It has no layout parts and no form library.

| Mantine part | shadcn/ui match | How the code changes | Gaps and risks |
| --- | --- | --- | --- |
| `MantineProvider`, theme, color resolvers | `index.css` with Tailwind `@theme` mapping shadcn's color names to our `--bd-color-*` variables; `.dark` class on `<html>` | `ShopThemeProvider` sets CSS variables and the `dark` class instead of rendering a provider. `toMantine` becomes a small `toCssVariables`. | Chromagentic output carries over directly (both use CSS variables). `STATUS_COLOR`, which uses Mantine color names, is replaced by `variant` names. |
| Stack, Group, SimpleGrid, Center, Box, Container | None. Tailwind classes (`flex flex-col gap-4`, `grid grid-cols-2`) or our own small `Stack`/`Row` parts | `<Stack gap="sm">` becomes `<div className="flex flex-col gap-3">` | 75+ files of mechanical edits. |
| Text, Title, Anchor, List, Code | Typography styles on plain elements | `<Text size="sm" c="dimmed">` becomes `<p className="text-sm text-muted-foreground">` | Mechanical. |
| Button | Button (`variant`: default, secondary, outline, ghost, destructive, link; `size`) | `variant="light"` becomes `secondary`; `variant="subtle"` becomes `ghost`; `loading` prop doesn't exist (add Spinner); `component={Link}` becomes `render={<Link />}` | Default height is 32 px (largest size 36 px); must set 44 px in the size settings. |
| ActionIcon, CloseButton | Button `size="icon"` | Keep `aria-label` | Same 44 px work. |
| UnstyledButton | Plain `<button>` | | |
| CopyButton | None. Button + `useClipboard` (keep `@mantine/hooks`) | Render-prop becomes a hook | |
| FileButton | None. Button + hidden `<input type="file">` | | |
| TextInput, Textarea, NumberInput | Field + Label + Input / Textarea; NumberInput has no match | `label`, `description`, `error` props become `FieldLabel`, `FieldDescription`, `FieldError` children | Number stepper must be built. Input text must be set to 16 px (shadcn uses 14 px on wide screens, which makes iOS zoom in). |
| NativeSelect | Native Select | Options become children | |
| Switch, Checkbox, Radio | Switch, Checkbox, Radio Group | Label becomes a separate `Label`/`Field` | Base UI parts render custom elements; `@mantine/form` `getInputProps` returns `onChange(event)`, Base UI uses `onCheckedChange(value)`; small adapter needed. |
| SegmentedControl, Chip | Toggle Group, or Tabs | `data`/`value`/`onChange` become `ToggleGroupItem` children and `value`/`onValueChange` | No sliding highlight unless built. |
| Card, Paper | Card (`CardHeader`, `CardTitle`, `CardContent`, `CardFooter`) or Item | `Card.Section` becomes plain content with no padding | |
| Badge, ThemeIcon | Badge; styled `span` | `color` becomes `variant` | No success, warning or info variants; add them. |
| Alert | Alert (`AlertTitle`, `AlertDescription`) | `title`/`icon` props become children | |
| Skeleton, Loader, LoadingOverlay, Progress | Skeleton, Spinner, Progress; overlay is ours | | |
| Image, AspectRatio | `img`, Aspect Ratio | Image `fallbackSrc` must be built | |
| Table | Table | Same structure | Print styles unchanged. |
| Accordion, Tabs | Accordion, Tabs | `Tabs.Tab` becomes `TabsTrigger` | |
| Modal | Dialog | `opened`/`onClose` become `open`/`onOpenChange` | |
| `modals.openConfirmModal` | Alert Dialog plus our own `confirm()` helper | Function call becomes a component or a promise helper | Must build the helper. |
| Drawer (bottom) | Drawer (swipe to close, snap points, grabber) | `opened`/`onClose` become `open`/`onOpenChange` | **Better than Mantine.** Check iOS safe area and keyboard. |
| `notifications.show` | Toast (`toast.add`) | `notifications.show({ title, message, color })` becomes `toast.add({ title, description, type })` | Must keep toasts above the tab bar. |
| AppShell, NavLink | None for phones; Sidebar for wide screens | Our own frame with CSS grid and safe areas | We already style most of it ourselves. |
| Calendar, DatesProvider | Calendar (react-day-picker 10 + date-fns) | `getDayProps`/`excludeDate` become `modifiers`/`disabled` | Adds two packages and conflicts with "dayjs only in `src/components/dates/`". Alternative: keep Mantine's Calendar, restyled. |
| ColorPicker, ColorSwatch (Appearance) | None | Keep Mantine on this one lazy screen, or build | |
| `useForm`, hooks, `@mantine/store` | None (shadcn suggests react-hook-form) | **Keep.** No visual cost. | |

**Primitive choice (if we ever switch): Base UI.** It is shadcn's default for new projects since
July 2026, it is the base for the new Toast and the swipeable Drawer, and Radix is now the older
path. React Aria is fully supported but larger.

## 7. Cost and risk

| | Restyle Mantine | Switch to shadcn/ui |
| --- | --- | --- |
| New packages | None | tailwindcss, @tailwindcss/vite, @base-ui/react, class-variance-authority, clsx or cn, tw-animate-css; for the Calendar react-day-picker and date-fns. All free and open source (MIT). |
| JavaScript size | No change | About +19 KB on the storefront; about +50 KB on every page during a gradual switch. **Breaks the admin and invoice limits.** |
| CSS size | Should drop (per-component CSS) | Drops to about 16 KB |
| Files touched | Theme files plus a pass over screens for spacing | All 59 Mantine files, both test helpers, most tests |
| Rules to rewrite | Small additions to spec 14 and the `mantine-ui` skill | AGENTS.md, spec 14 and 15, `mantine-ui` skill, ESLint import rules, color check (Tailwind color classes), `postcss` setup |
| Upkeep | Mantine upgrades are one version bump; our CSS uses Mantine's part names, which can change between major versions | We own every component file; upstream fixes are copied by hand (`shadcn diff`) |
| iPhone behavior | Already tested | Retest everything: 44 px targets, 16 px inputs, safe areas, keyboard with sheets |
| Swipe-to-close sheets | Not available | Available |

## 8. The plan: a BakeDesk design layer on Mantine

### 8.1 How it's organized
- One CSS Module per component in `src/theme/parts/` (for example `Button.module.css`,
  `Input.module.css`, `Alert.module.css`, `Drawer.module.css`, `Notification.module.css`),
  each listing every inner part it styles. `mantineTheme.ts` connects them through
  `theme.components.X.classNames` as plain objects (D-016). Changing how a button looks means
  editing one file, as with shadcn.
- Where Mantine's own CSS gets in the way, set `unstyled` for that component in the theme and
  write the whole look in its part file. Behavior and accessibility stay Mantine's.
- Import only the Mantine component CSS files we use, instead of `styles.layer.css`.
- Screens stop setting spacing by hand: use a few layout parts in `src/components/`
  (`Page`, `Section`, `GroupedList`, `Field` rows) that hold the spacing rules.
- Colors still come only from `--bd-color-*`. Shadows use
  `color-mix(in srgb, var(--bd-color-text) N%, transparent)`, so no color values are written.

### 8.2 Direction: clean, minimal, modern, with a subtle brand twist
- **Twist:** the Bitter slab headings, the olive accent and Chromagentic's warm neutrals. Use
  them sparingly: one Bitter title per screen, accent only on the main action and the current tab.
- **Revises D-042's "thin lines, no shadows":** keep hairlines, add one soft depth level for
  cards and sheets so surfaces separate without heavy borders.

### 8.3 Design settings (in `mantineTheme.ts`)

| Setting | Today | Proposed |
| --- | --- | --- |
| Spacing | Mantine default (10, 12, 16, 20, 32 px) | 4-px grid: xs 4, sm 8, md 12, lg 16, xl 24 px; page side padding 20 px on phones; space between sections 32 px |
| Font sizes | Default | xs 12, sm 14, md 16, lg 17, xl 20 px; body 16 px with line height 1.5 |
| Shadows | Not used | xs: hairline plus 1 px soft; sm: cards; md: sheets, menus, toasts (two soft layers each, from the text color) |
| Radius | 4, 8, 10, 14, 20 px | Keep; add a fully round radius for badges and toasts |
| Weights | Headings 650 | Headings 650 (Bitter); labels and buttons 600; body 400 |
| Motion | Default | 150 ms ease-out for taps; sheets 300 ms; respects reduced motion |

### 8.4 Component specs

| Component | Spec |
| --- | --- |
| Button | 44 px tall, 16 px text, weight 600, side padding 18 px, radius 10 px. Filled = the screen's main action. Secondary = accent tint. Outline = hairline. Ghost = no frame. Pressed: slightly darker plus 98% scale. Visible 2 px focus ring. |
| ActionIcon | 44 px square; ghost by default; round. |
| Inputs (TextInput, Textarea, NativeSelect, NumberInput) | 48 px tall, 16 px text, raised surface, 1 px border (3:1 contrast kept), radius 10 px. Focus: accent border plus 3 px accent-tint ring. Label above, 14 px weight 600; help text 14 px subtle; error text in the error color with an icon. |
| Switch, Checkbox, Radio | iOS-sized switch (51×31 px); whole row tappable (already done); label 16 px. |
| SegmentedControl | iOS style: tinted track, raised "pill" for the current option with a soft shadow. |
| Card | Padding 16 px, radius 14 px, hairline plus shadow sm. Tappable cards darken slightly when pressed. Goods cards: photo edge to edge, name in weight 600, price subtle. |
| Grouped list | Already in OrdersList; turn it into the shared `GroupedList` part. |
| Badge | 24 px tall, fully round, 13 px weight 600, tinted background, sentence case. |
| Alert | Raised surface, hairline, 12 px radius, icon in the role color on the left, title weight 600. No full-color fill. |
| Toasts | Floating pill or rounded box, shadow md, icon in the role color, no left color bar, above the tab bar. |
| Bottom Drawer (sheets) | Grabber bar at top, top corners 20 px, max height 90% of the screen, header stays visible while scrolling, safe-area padding at the bottom. Swipe to close: see 8.5. |
| Modal / confirm | Radius 20 px, blurred dim background, buttons stacked full-width on phones (main action first). |
| Skeleton | Soft neutral tint, gentle pulse, off with reduced motion. |
| App frame | Keep frosted header and tab bar. Header title grows into a large Bitter title at the top of list screens (iOS large title). Side navigation rows 44 px with tinted current row. |

### 8.5 Swipe-to-close sheets
Options, decided in UI-L03:
1. Keep Mantine's Drawer without swipe (close button and tapping the dim area still work).
2. Add a small swipe-down gesture of our own to the sheet header (no new package).
3. Use Base UI's Drawer for sheets only. Adds `@base-ui/react` (about 10–15 KB; would need the
   owner's approval and a budget check).

### 8.6 Cards (the order of work)

| Card | What | Owner check |
| --- | --- | --- |
| **UI-L01** Restyle trial (decision gate) | Design settings (8.3), part files for Button, Card, Badge, Drawer, plus the app frame. Per-component CSS imports. Measure CSS and JS. | **Yes.** Compare before and after on an iPhone, light and dark. If it still looks cheap, go to Section 9. |
| UI-L02 Inputs and forms | Input, Textarea, NativeSelect, NumberInput, Switch, Checkbox, Radio, SegmentedControl; `Field` row part | iPhone forms, keyboard |
| UI-L03 Feedback and overlays | Alert, toasts, Modal, confirm dialogs, Drawer details and the swipe decision | Sheets on iPhone |
| UI-L04 Layout pass | `Page`, `Section`, `GroupedList`; remove hand-set spacing across screens | Every screen, light and dark |
| UI-L05 Rules | Update spec 14.2–14.4, the `mantine-ui` skill and AGENTS.md UI standards for the part files | No |

## 9. If we switch: shadcn/ui migration guide

Use this only if UI-L01 fails. Before starting, the owner must approve the new packages and a
budget plan, because the JavaScript limits will be exceeded during the switch (Section 3.2).

### 9.1 Before you start
1. Ask the owner to approve: Tailwind 4, `@tailwindcss/vite`, `@base-ui/react`,
   `class-variance-authority`, `clsx` (smaller than `cn`; skip `tailwind-merge`),
   `tw-animate-css`. Add each to the DECISIONS package table.
2. Agree a temporary budget for the switch period (about +50 KB) and a final target.
3. Decide the Calendar: keep Mantine's (restyled) or adopt react-day-picker plus date-fns (and
   change the "dayjs only" rule).
4. Keep `@mantine/form`, `@mantine/hooks`, `@mantine/store` and `@mantine/dates` (if the Calendar stays).

### 9.2 Setup
1. `npx shadcn@latest init --base base` in the repo; set `components.json` paths to
   `src/components/ui` and `src/lib/utils.ts`; no example components.
2. In `src/index.css`, map shadcn's names to our roles in `@theme inline`, for example
   `--color-background: var(--bd-color-surface-background)`, `--color-foreground: var(--bd-color-text)`,
   `--color-primary: var(--bd-color-accent)`, `--color-primary-foreground: var(--bd-color-text-on-accent)`,
   `--color-muted-foreground: var(--bd-color-text-subtle)`, `--color-border: var(--bd-color-border)`,
   `--color-card: var(--bd-color-surface-raised)`, `--color-popover: var(--bd-color-surface-floating)`,
   `--color-destructive: var(--bd-color-error)`, and success, warning and info the same way.
   Remove the default palette (`--color-*: initial`) so `bg-red-500` and the like don't exist.
3. `ShopThemeProvider`: keep generating the roles; write them as CSS variables on `<html>`
   and toggle the `dark` class from `colorScheme.ts`. Keep `MantineProvider` underneath until the end.
4. Set the iPhone rules in the component files: every `size` at least `h-11` (44 px); inputs
   `text-base` (16 px) at every width.
5. Lint and checks: allow `src/components/ui/` in the architecture rules; extend `check:colors`
   to reject Tailwind palette classes (`text-red-500`) and arbitrary colors (`bg-[#...]`).
6. `renderWithProviders`: render the new provider and the toast provider.

### 9.3 Order of work
1. Setup (9.2) and the parts with no Mantine dependants: Button, Badge, Card, Alert, Skeleton,
   Spinner, Separator.
2. Inputs with a `@mantine/form` adapter (9.4, Inputs).
3. Overlays: Drawer, Dialog, Alert Dialog plus `confirm()`, Toast.
4. App frame and side navigation.
5. Screens, one route at a time: storefront, invoice, then admin by tab.
6. Remove `@mantine/core`, `@mantine/notifications`, `@mantine/modals` CSS and providers;
   `postcss-preset-mantine`; Mantine color plumbing in `shopTheme.ts`.
7. Rewrite rules: AGENTS.md, spec 14 (and 15.5), the `mantine-ui` skill (rename `ui-components`), DECISIONS.

Each step ends with `npm run verify` green and both color schemes tested.

### 9.4 Component by component

**Layout (Stack, Group, SimpleGrid, Center, Box, Container).** Add tiny `Stack` and `Row` parts in
`src/components/layout/` to keep edits mechanical:
```tsx
// before
<Stack gap="sm"><Group justify="space-between">…</Group></Stack>
// after
<Stack gap={2}><Row justify="between">…</Row></Stack>   // Stack = flex flex-col gap-*
```
`SimpleGrid cols={{ base: 2, sm: 3 }}` becomes `grid grid-cols-2 sm:grid-cols-3 gap-4`.

**Text and Title.** `<Text size="sm" c="dimmed">` becomes `<p className="text-sm text-muted-foreground">`.
`<Title order={2}>` becomes `<h2 className="font-heading text-2xl">` (Bitter in `--font-heading`).

**Button and ActionIcon.**
```tsx
// before
<Button variant="light" loading={saving} leftSection={<IconCheck />} component={Link} to="/x">Save</Button>
// after
<Button variant="secondary" disabled={saving} render={<Link to="/x" />}>
  {saving ? <Spinner /> : <IconCheck />} Save
</Button>
```
Variant names: filled becomes default, light becomes secondary, default becomes outline, subtle
becomes ghost; `color={STATUS_COLOR.error}` becomes `variant="destructive"`.
`ActionIcon` becomes `<Button size="icon" variant="ghost" aria-label="…">`.

**Inputs with `@mantine/form`.** Add a small `fieldProps(form, 'name')` helper that turns
`getInputProps` into `{ value, onChange, 'aria-invalid', id }` plus the error text:
```tsx
<Field data-invalid={!!err}>
  <FieldLabel htmlFor="name">Name</FieldLabel>
  <Input id="name" {...fieldProps(form, 'name')} />
  {err && <FieldError>{err}</FieldError>}
</Field>
```
Switch and Checkbox use `checked` and `onCheckedChange`; Radio Group uses `value` and `onValueChange`.
NumberInput: build `QuantityInput` (Input `inputMode="numeric"` with minus and plus Buttons).

**SegmentedControl and Chip.** `ToggleGroup` with a single value; keep the counts as Badges inside items.

**Card, Paper.** `Card` with `CardHeader`/`CardContent`; `Card.Section` becomes a child with no padding.
`Card component="button"` becomes a `<button>` with card classes (Base UI `render` prop).

**Badge.** `<Badge color={STATUS_COLOR.warning}>` becomes `<Badge variant="warning">` (add the
status variants to `badge.tsx`). `OrderStatusBadge` keeps its text.

**Alert.** `<Alert title="Offline" icon={<Icon/>} color=…>text</Alert>` becomes
`<Alert variant=…><Icon/><AlertTitle>Offline</AlertTitle><AlertDescription>text</AlertDescription></Alert>`.

**Skeleton, Loader, LoadingOverlay, Progress.** Skeleton and Progress are direct matches; Loader
becomes Spinner; build `LoadingOverlay` (absolute, dimmed, with Spinner).

**Image and AspectRatio.** `AspectRatio` direct; `Image` becomes `img` with an `onError` fallback.

**CopyButton, FileButton.** Hook plus Button; hidden file input plus Button.

**Modal.** `<Modal opened onClose title>` becomes
`<Dialog open onOpenChange><DialogContent><DialogTitle/>…</DialogContent></Dialog>`. Full-screen
photos: `DialogContent` with full-size classes.

**Confirm dialogs.** Build `confirm({ title, body, confirmLabel, destructive }): Promise<boolean>`
on Alert Dialog, mounted once in the admin frame, so `modals.openConfirmModal` call sites change little.

**Drawer.** `<Drawer position="bottom" opened onClose title>` becomes
`<Drawer open onOpenChange><DrawerContent><DrawerHeader><DrawerTitle/></DrawerHeader>…</DrawerContent></Drawer>`.
Add bottom safe-area padding; test with the keyboard open on iPhone.

**Notifications.** Wrap in `notify({ title, message, tone })` so the 11 call sites change once;
place the toast viewport above the tab bar using the frame's footer height.

**AppShell and NavLink.** Build `AdminFrame` with CSS grid: header, main, and either the tab bar
(phones) or Sidebar (wide). Keep the existing frosted-bar CSS and safe areas.

**Tabs, Accordion, Table.** Direct matches.

**Calendar.** Per 9.1 step 3. If kept, Mantine's Calendar stays inside `MonthCalendar`, restyled.

**ColorPicker and ColorSwatch.** Appearance only, already lazy; keep Mantine there or build a simple
swatch grid plus `<input type="color">`.

### 9.5 Tests
- jsdom needs `PointerEvent` and `ResizeObserver` stubs for Base UI (add to `tests/setup.ts`).
- Queries by role and label keep working; tests that check Mantine classes or `data-variant` need updating.
- Keep the tap-size and 16 px input tests, pointed at the new components.

## 10. Sources
- shadcn/ui changelog, "Base UI is the default" (2026-07-02) and release notes through November 2026.
- shadcn/ui component list, ui.shadcn.com/docs/components (Base UI versions).
- Package versions checked 2026-12-01: shadcn 4.23.1, @base-ui/react 1.9.0, tailwindcss 4.3.5,
  react-day-picker 10.0.2, Mantine 9.8.2 (installed).
- Mantine 9 `headless` provider option and per-component CSS files, from the installed
  `@mantine/core` package.
- Sizes: BakeDesk `npm run build` and `npm run check:budget`, a source-map breakdown, and the throwaway
  shadcn build described in Section 3.2.
