import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  Chip,
  NumberInput,
  Radio,
  SegmentedControl,
  Select,
  Stack,
  Stepper,
  Switch,
  Tabs,
  TextInput,
  Textarea,
} from '@mantine/core';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { AppProviders } from '../AppProviders';
import { buildShopTheme } from '../logic/theme';
import { DEFAULT_SHOP_THEME } from './generated/defaultTheme';
import type { DropTheme } from '../logic/contracts';
import { resolveShopTheme, saveShopTheme, useDropTheme } from './ShopThemeProvider';
import { STATUS_COLOR } from './shopTheme';

const ACCENT = '#B5552F';
const shop = buildShopTheme(ACCENT);
const styleOf = (element: Element) => (element as HTMLElement).style;
const injectedCss = () => [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n');

describe.each(['light', 'dark'] as const)('the shop theme in %s mode', (scheme) => {
  it('applies the Chromagentic colors to buttons, badges and inputs', () => {
    renderWithProviders(
      <>
        <Button>Save</Button>
        <Badge variant="filled" color={STATUS_COLOR.success}>Paid</Badge>
        <TextInput label="Name" />
      </>,
      { accent: ACCENT, colorScheme: scheme },
    );
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', scheme);

    const roles = shop.roles[scheme];
    const css = injectedCss();
    expect(css).toContain(`--mantine-color-body: ${roles.background}`);
    expect(css).toContain(`--bd-color-accent: ${roles.accent}`);
    expect(css).toContain(`--bd-color-text-on-success: ${roles.textOnSuccess}`);

    const button = screen.getByRole('button', { name: 'Save' });
    expect(styleOf(button).getPropertyValue('--button-bg')).toBe('var(--mantine-color-accent-filled)');
    expect(styleOf(button).getPropertyValue('--button-color')).toBe('var(--bd-color-text-on-accent)');

    const badge = screen.getByText('Paid').closest('.mantine-Badge-root') as HTMLElement;
    expect(styleOf(badge).getPropertyValue('--badge-color')).toBe('var(--bd-color-text-on-success)');

    expect(screen.getByLabelText('Name')).toBeInTheDocument();
  });

  it('uses on-accent text for selected options and finished steps', () => {
    renderWithProviders(
      <>
        <Select label="Pickup" data={['Friday']} defaultValue="Friday" defaultDropdownOpened />
        <Stepper active={1}>
          <Stepper.Step label="Order" />
          <Stepper.Step label="Bake" />
        </Stepper>
      </>,
      { accent: ACCENT, colorScheme: scheme },
    );
    expect(screen.getByRole('option', { name: 'Friday' }).className).toMatch(/_option_/);
    const stepper = document.querySelector('.mantine-Stepper-root') as HTMLElement;
    expect(styleOf(stepper).getPropertyValue('--stepper-icon-color')).toBe('var(--bd-color-text-on-accent)');
  });

  it('sets the browser toolbar color to the background', () => {
    renderWithProviders(<div />, { accent: ACCENT, colorScheme: scheme });
    const metas = document.head.querySelectorAll('meta[name="theme-color"]');
    expect(metas).toHaveLength(1);
    expect(metas[0]).toHaveAttribute('content', shop.roles[scheme].background);
  });
});

describe('iPhone size rules', () => {
  it('keeps tap targets at least 44 px and input text at least 16 px', () => {
    renderWithProviders(
      <>
        <Button>Save</Button>
        <Button size="xs">Small</Button>
        <Button size="compact-sm">Replace photo</Button>
        <ActionIcon aria-label="More">+</ActionIcon>
        <Chip>Vegan</Chip>
        <TextInput label="Name" />
        <NumberInput label="Quantity" size="sm" />
        <Textarea label="Notes" />
      </>,
    );
    const save = screen.getByRole('button', { name: 'Save' });
    expect(styleOf(save).getPropertyValue('--button-height')).toBe('max(2.75rem, var(--button-height-md))');
    // Low-importance buttons draw small; an invisible hit area in controls.module.css keeps 44 px to tap.
    expect(styleOf(screen.getByRole('button', { name: 'Small' })).getPropertyValue('--button-height')).toBe(
      'var(--button-height-xs)',
    );
    expect(styleOf(screen.getByRole('button', { name: 'Replace photo' })).getPropertyValue('--button-height')).toBe(
      'var(--button-height-compact-sm)',
    );
    const icon = screen.getByRole('button', { name: 'More' });
    expect(styleOf(icon).getPropertyValue('--ai-size')).toBe('max(2.75rem, var(--ai-size-md))');
    const chip = screen.getByText('Vegan').closest('.mantine-Chip-root') as HTMLElement;
    expect(styleOf(chip).getPropertyValue('--chip-size')).toBe('max(2.75rem, var(--chip-size-md))');

    for (const label of ['Name', 'Quantity', 'Notes']) {
      const wrapper = screen.getByLabelText(label).closest('.mantine-Input-wrapper') as HTMLElement;
      expect(styleOf(wrapper).getPropertyValue('--input-height'), label).toMatch(/^max\(2\.75rem, /);
      expect(styleOf(wrapper).getPropertyValue('--input-fz'), label).toMatch(/^max\(1rem, /);
    }
  });

  it('gives segments, tabs and check rows the touch layout classes', () => {
    renderWithProviders(
      <>
        <SegmentedControl data={['Requests', 'Open']} />
        <Tabs defaultValue="photos">
          <Tabs.List>
            <Tabs.Tab value="photos">Photos</Tabs.Tab>
          </Tabs.List>
        </Tabs>
        <Checkbox label="Gluten free" />
        <Radio label="Pickup" />
        <Switch label="Open for orders" />
      </>,
    );
    expect(screen.getByText('Requests').closest('label')?.className).toMatch(/_touchControl_.*_segmentLabel_/);
    expect(screen.getByText('Requests').closest('.mantine-SegmentedControl-root')?.className).toMatch(/_segmentRoot_/);
    expect(screen.getByRole('tab', { name: 'Photos' }).className).toMatch(/_touchControl_/);
    for (const label of ['Gluten free', 'Pickup', 'Open for orders']) {
      expect(screen.getByText(label).className, label).toMatch(/_touchLabel_/);
    }
  });

  it('puts help text under the field, so fields in a row line up', () => {
    renderWithProviders(<NumberInput label="Pieces in each" description="Like 12 cookies in a dozen." />);
    const field = screen.getByRole('textbox', { name: 'Pieces in each' });
    const help = screen.getByText('Like 12 cookies in a dozen.');
    expect(field.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)('draws a small, outlined switch without a thumb dot (%s)', (scheme) => {
    const { container } = renderWithProviders(<Switch label="Open for orders" />, { colorScheme: scheme });
    const root = container.querySelector('.mantine-Switch-root') as HTMLElement;
    expect(root.getAttribute('data-size') ?? root.querySelector('[data-size]')?.getAttribute('data-size')).toBe('sm');
    expect(container.querySelector('[data-with-thumb-indicator]')).toBeNull();
    expect((container.querySelector('.mantine-Switch-track') as HTMLElement).className).toMatch(/_switchTrack_/);
  });
});

describe('section gap', () => {
  it('spaces major sections 32 px apart on phones and 48 px from tablet width up', () => {
    const { container } = renderWithProviders(<Stack gap="section" />);
    const stack = container.querySelector('.mantine-Stack-root') as HTMLElement;
    expect(styleOf(stack).getPropertyValue('--stack-gap')).toBe('var(--mantine-spacing-section)');
    expect(injectedCss()).toContain('--mantine-spacing-section: clamp(2rem, 1rem + 4vw, 3rem)');
  });
});

describe('resolveShopTheme', () => {
  it('uses the default theme when nothing is cached', () => {
    expect(resolveShopTheme(undefined, 'shop-1')).toEqual(DEFAULT_SHOP_THEME);
  });

  it('caches a fresh theme per shop and paints from the cache on the next visit', () => {
    const { unmount } = render(
      <AppProviders shopTheme={shop} shopId="shop-1" forceColorScheme="light">
        <div />
      </AppProviders>,
    );
    unmount();
    expect(resolveShopTheme(undefined, 'shop-1')).toEqual(shop);
    expect(resolveShopTheme(undefined, 'shop-2')).toEqual(DEFAULT_SHOP_THEME);
  });

  it('ignores a cached theme that no longer matches the contract', () => {
    window.localStorage.setItem('bakedesk:shop-theme:shop-1', JSON.stringify({ accent: 'nope' }));
    expect(resolveShopTheme(undefined, 'shop-1')).toEqual(DEFAULT_SHOP_THEME);
  });
});

describe('saveShopTheme', () => {
  it('repaints the app at once and remembers the theme for the next visit', () => {
    render(
      <AppProviders shopId="shop-3" forceColorScheme="dark">
        <div />
      </AppProviders>,
    );
    expect(injectedCss()).toContain(`--bd-color-accent: ${DEFAULT_SHOP_THEME.roles.dark.accent}`);
    act(() => saveShopTheme('shop-3', shop));
    expect(injectedCss()).toContain(`--bd-color-accent: ${shop.roles.dark.accent}`);
    expect(resolveShopTheme(undefined, 'shop-3')).toEqual(shop);
  });
});

describe('useDropTheme (DR-02)', () => {
  const dropColors = buildShopTheme('#2F5D8A', '#2F8A5D');
  function DropPage({ value }: { value: DropTheme | null | undefined }) {
    useDropTheme('shop-4', value);
    return null;
  }
  const page = (value: DropTheme | null | undefined, scheme: 'light' | 'dark' = 'light') => (
    <AppProviders shopTheme={shop} shopId="shop-4" forceColorScheme={scheme}>
      <DropPage value={value} />
    </AppProviders>
  );
  const shows = (theme: typeof shop, scheme: 'light' | 'dark' = 'light') => {
    const other = theme === shop ? dropColors : shop;
    expect(injectedCss()).toContain(`--bd-color-accent: ${theme.roles[scheme].accent}`);
    expect(injectedCss()).not.toContain(`--bd-color-accent: ${other.roles[scheme].accent}`);
    expect(injectedCss()).toContain(`--mantine-color-body: ${theme.roles[scheme].background}`);
    expect(injectedCss()).not.toContain(`--mantine-color-body: ${other.roles[scheme].background}`);
    expect(document.head.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', theme.roles[scheme].background);
  };

  it.each(['light', 'dark'] as const)('paints the page in the open drop’s colors in %s mode, and the shop’s again when it ends', (scheme) => {
    const { rerender } = render(page({ theme: dropColors, closesOn: '2999-01-01' }, scheme));
    shows(dropColors, scheme);
    rerender(page(null, scheme));
    shows(shop, scheme);
    expect(window.localStorage.getItem('bakedesk:drop-theme:shop-4')).toBeNull();
  });

  it('keeps the drop’s colors out of the shop’s saved theme, and lets go when the page closes', () => {
    const { unmount } = render(page({ theme: dropColors, closesOn: '2999-01-01' }));
    unmount();
    expect(resolveShopTheme(undefined, 'shop-4')).toEqual(shop);
    render(
      <AppProviders shopTheme={shop} shopId="shop-4" forceColorScheme="light">
        <div />
      </AppProviders>,
    );
    shows(shop);
  });

  it('paints from the copy on this device while loading, unless the drop’s last day has passed', () => {
    window.localStorage.setItem('bakedesk:drop-theme:shop-4', JSON.stringify({ theme: dropColors, closesOn: '2999-01-01' }));
    const { unmount } = render(page(undefined));
    shows(dropColors);
    unmount();
    window.localStorage.setItem('bakedesk:drop-theme:shop-4', JSON.stringify({ theme: dropColors, closesOn: '2000-01-01' }));
    render(page(undefined));
    shows(shop);
    expect(window.localStorage.getItem('bakedesk:drop-theme:shop-4')).toBeNull();
  });
});
