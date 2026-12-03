---
name: mantine-ui
description: Use when building or changing any UI component or screen. Covers which Mantine component to use, theme defaults, styling rules, accessibility and component tests.
---

# Mantine UI

## Steps
1. Read `docs/spec/14-ui-layer-mantine.md` (component table in 14.3, styling rules in 14.4).
2. Pick the Mantine component from the 14.3 table. Write a custom one only when nothing fits; put it in `src/components/`, built from Mantine parts.
3. Style in this order: component props → `theme.components` defaults in `src/theme/mantineTheme.ts` → CSS Modules (`NAME.module.css`).
4. Test with `renderWithProviders` from `tests/renderWithProviders.tsx`, in light and dark, and once with a non-default accent.
5. `npm run verify`.

## Do
- Use theme tokens in style props: `p="md"`, `gap="sm"`, `c="dimmed"`.
- In CSS Modules, use only variables: `--mantine-*` and `--bd-color-*` (shop roles).
- Restyle a part with `classNames` or `vars`.
- Give every icon-only control an `aria-label` and every input a visible `label`.
- Pair status color with text (a Badge that says "Paid", not just a colored dot).
- Use `STATUS_COLOR.error` and friends from `src/theme/shopTheme.ts` for feedback colors.
- Add component defaults as plain objects in `mantineTheme.ts`, not `Component.extend()`, which bloats the bundle (D-016).
- Put a component's look in its part file in `src/theme/parts/` and connect it through `classNames` (D-070). Surfaces and shadows come from `src/theme/design.css` (`--bd-chrome`, `--bd-surface`, `--bd-card`, `--bd-divider`).
- Separate areas with background color and soft shadows, not lines; leave cards without `withBorder` (D-071). Inputs keep their outline.
- While a whole page or screen loads, show `BakeryLoader` from `src/components/` (`fullScreen` on customer pages and first loads); keep `Skeleton` for a part of a page that is already showing (D-123).
- While saving or uploading, show `ContentBusy` from `src/components/` (it covers the whole content area), not `LoadingOverlay` (D-072).
- Use `Drawer position="bottom"` for sheets; the theme turns them into centered 36rem dialogs from tablet size up (D-076). Check every screen at desktop width too: grids gain columns (`cols={{ base, sm, lg }}`), forms and text keep a readable width.
- Put an admin page's Save in `EditPage` and a sheet's Save in `SheetSave` (D-080; see the `admin-screen` skill).
- Space major sections apart with the section gap: `gap="section"` on a `Stack`, `Group` or `SimpleGrid`, or `var(--mantine-spacing-section)` in CSS (D-109). It is 48 px from tablet width up and shrinks to 32 px on phones. A major section is a block with its own heading or its own job (a card, a form group, a list, the footer), in a card or not, stacked or side by side. Inside a section keep `xs` to `lg`. Keep blocks that belong together (items and their total, a title and its help text) in one inner `Stack` so the big gap falls only between sections.
- Give a new admin list a shared `queryOptions` helper in its `*Api.ts` and add it to `usePrefetchAdminData` if it's a main screen's list (D-073).

## Don't
- Write any color value: no hex, `rgb()`, named colors, or `color="red"` (lint and `check:colors` fail).
- Target Mantine's internal class names.
- Shrink tap targets below 44 px or input text below 16 px. The theme sets both; small buttons (`xs`, `compact-*`) look small but keep a 44 px tap area through an invisible hit area in `controls.module.css`.
- Move help text above a field with `inputWrapperOrder`; the theme puts it under the field so rows line up (D-095).
- Headings: each page's title is its one `Title order={1}`; section and card titles are `order={2}` (set `size="h4"` for a modest look). Never another H1 on the page. Heading sizes grow with the screen in `src/theme/design.css`; don't hard-code font sizes on titles (D-096).
- Use `size="lg"` on a Switch, or turn its thumb dot back on; the theme's small outlined switch is the standard.
- Render `MantineProvider` yourself; `ShopThemeProvider` does it.

## Size follows importance
A control's size and weight follow how much its content matters on the screen. Ask "is this the main thing the baker came here to do?" before picking a size.

| Importance | Examples | Button |
| --- | --- | --- |
| Main action | Save good, Send invoice | default size, `variant="filled"` (one per screen area) |
| Secondary | Cancel, Add ingredients, Print | default size, `variant="default"` or `light` |
| Low (helper on a field or item) | Replace photo, Test photo, Add new tag…, Clear all dates, Open in Google Docs | `size="compact-sm"` (or `xs`), `variant="subtle"` or `default`; never `filled` |

- Links out (Open in Google Docs, Open in Drive) are never the filled style.
- Switches and checkboxes use the theme default size (`sm`); don't enlarge them.
- Don't add `mih` to make a low-importance button tall again.

## Template
```tsx
import { Badge, Card, Group, Text } from '@mantine/core';

export function OrderCard({ name, status }: { name: string; status: string }) {
  return (
    <Card>
      <Group justify="space-between">
        <Text fw={600}>{name}</Text>
        <Badge>{status}</Badge>
      </Group>
    </Card>
  );
}
```
```tsx
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';

it.each(['light', 'dark'] as const)('shows the status in %s mode', (colorScheme) => {
  renderWithProviders(<OrderCard name="Ada" status="Paid" />, { colorScheme, accent: '#2255aa' });
  expect(screen.getByText('Paid')).toBeInTheDocument();
});
```

## Checklist
- [ ] Mantine component chosen from 14.3
- [ ] No color literals; theme tokens only
- [ ] Labels and `aria-label`s present
- [ ] Tested in both schemes and with a non-default accent
- [ ] `npm run verify` passes

## Worked example
`src/storefront/StorefrontScreen.tsx`: built only from Mantine parts (`Divider`, `Group` as a `footer`, `Text c="dimmed"`, `Anchor` rendered as a router `Link`), with no custom CSS and no colors. Tests in `src/App.test.tsx` find elements by role (`contentinfo`, `link`) rather than by class. (The earlier Connect screen example was removed in D-019; see that commit for a form with a loading button and confirm dialog.)
