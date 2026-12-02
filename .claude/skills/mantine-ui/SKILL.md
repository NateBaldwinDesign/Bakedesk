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
- While saving or uploading, show `ContentBusy` from `src/components/` (it covers the whole content area), not `LoadingOverlay` (D-072).
- Use `Drawer position="bottom"` for sheets; the theme turns them into centered 36rem dialogs from tablet size up (D-076). Check every screen at desktop width too: grids gain columns (`cols={{ base, sm, lg }}`), forms and text keep a readable width.
- Put an admin page's Save in `EditPage` and a sheet's Save in `SheetSave` (D-080; see the `admin-screen` skill).
- Give a new admin list a shared `queryOptions` helper in its `*Api.ts` and add it to `usePrefetchAdminData` if it's a main screen's list (D-073).

## Don't
- Write any color value: no hex, `rgb()`, named colors, or `color="red"` (lint and `check:colors` fail).
- Target Mantine's internal class names.
- Shrink tap targets below 44 px or input text below 16 px (the theme sets both).
- Render `MantineProvider` yourself; `ShopThemeProvider` does it.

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
