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
    <Card withBorder>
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
`src/admin/connect/ConnectScreen.tsx`: a `TextInput` with a visible label and help text, a full-width submit `Button` with a loading state, a remove `Button` using `STATUS_COLOR.error`, an `aria-label` on each shop's Open button, and a confirm dialog from `@mantine/modals`. Tests are in `src/App.test.tsx`.
