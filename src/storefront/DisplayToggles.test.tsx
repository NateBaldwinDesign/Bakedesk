import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders, createQueryClient } from '../AppProviders';
import { buildShopTheme } from '../logic/theme';
import { DisplayToggles } from './DisplayToggles';

const shop = buildShopTheme('#3F6E8C');

/** Real providers without a forced color scheme, so the Dark mode switch can change it. */
const renderToggles = (shopTheme = shop) =>
  render(
    <AppProviders shopTheme={shopTheme} queryClient={createQueryClient()}>
      <DisplayToggles />
    </AppProviders>,
  );

describe('the header display switches', () => {
  it('switches between light and dark mode', async () => {
    renderToggles();
    const button = screen.getByRole('button', { name: 'Dark mode' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(button);
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'dark');
    expect(button).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(button);
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'light');
  });

  it('turns high contrast on and off and remembers it', async () => {
    const { unmount } = renderToggles();
    const button = screen.getByRole('button', { name: 'High contrast' });
    expect(document.documentElement).toHaveAttribute('data-contrast', 'normal');

    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveAttribute('data-contrast', 'more');
    expect(document.querySelector('style[data-bd-high-contrast]')?.textContent).toContain(shop.highContrast?.light.text);

    unmount();
    renderToggles();
    expect(screen.getByRole('button', { name: 'High contrast' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'High contrast' }));
    expect(document.documentElement).toHaveAttribute('data-contrast', 'normal');
  });

  it("follows the device's Increase Contrast setting until the switch is used", () => {
    const matchMedia = vi.mocked(window.matchMedia);
    const original = matchMedia.getMockImplementation();
    matchMedia.mockImplementation((query: string) => ({ ...original?.(query), matches: query === '(prefers-contrast: more)' }) as MediaQueryList);
    try {
      renderToggles();
      expect(screen.getByRole('button', { name: 'High contrast' })).toHaveAttribute('aria-pressed', 'true');
    } finally {
      if (original) matchMedia.mockImplementation(original);
    }
  });

  it('still offers high contrast for themes saved before the script made those colors', async () => {
    renderToggles({ ...shop, highContrast: undefined });
    await userEvent.click(screen.getByRole('button', { name: 'High contrast' }));
    expect(document.documentElement).toHaveAttribute('data-contrast', 'more');
    expect(document.querySelector('style[data-bd-high-contrast]')?.textContent).toContain('--mantine-color-text');
  });
});
