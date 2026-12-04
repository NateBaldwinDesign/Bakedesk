import { describe, expect, it } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { StoreHeader } from './StoreHeader';

describe('StoreHeader', () => {
  it.each(['light', 'dark'] as const)('shows its shadow only once the page scrolls (%s)', (colorScheme) => {
    renderWithProviders(<StoreHeader name="Crumb & Co" logoUrl="" links={[]} />, { colorScheme });
    const header = screen.getByRole('banner');
    expect(header).not.toHaveAttribute('data-scrolled');
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 120, configurable: true });
      fireEvent.scroll(window);
    });
    expect(header).toHaveAttribute('data-scrolled');
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
      fireEvent.scroll(window);
    });
    expect(header).not.toHaveAttribute('data-scrolled');
  });

  it('shows the shop name beside a decorative logo, so screen readers hear the name once', () => {
    renderWithProviders(<StoreHeader name="Crumb & Co" logoUrl="https://example.com/logo.png" links={[]} />);
    expect(screen.getByText('Crumb & Co')).toBeInTheDocument();
    expect(screen.getByRole('banner').querySelector('img')).toHaveAttribute('alt', '');
  });

  it.each(['light', 'dark'] as const)('hides the shop name and names the logo after the shop instead (SF-HEADER-01, %s)', (colorScheme) => {
    renderWithProviders(<StoreHeader name="Crumb & Co" logoUrl="https://example.com/logo.png" showName={false} wide links={[]} />, { colorScheme });
    expect(screen.queryByText('Crumb & Co')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Crumb & Co' })).toHaveAttribute('title', 'Crumb & Co');
    expect(screen.getByRole('img', { name: 'Crumb & Co' })).toHaveAttribute('data-wide');
  });

  it('keeps the shop name when there is no logo to show', () => {
    renderWithProviders(<StoreHeader name="Crumb & Co" logoUrl="" showName={false} links={[]} />);
    expect(screen.getByText('Crumb & Co')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('shows the light logo only in light mode and the dark logo only in dark mode (SF-HEADER-02, %s)', (colorScheme) => {
    renderWithProviders(
      <StoreHeader name="Crumb & Co" logoUrl="https://example.com/light.png" darkLogoUrl="https://example.com/dark.png" showName={false} wide links={[]} />,
      { colorScheme },
    );
    const banner = screen.getByRole('banner');
    const light = banner.querySelector('img[src="https://example.com/light.png"]');
    const dark = banner.querySelector('img[src="https://example.com/dark.png"]');
    expect(light).toHaveClass('mantine-dark-hidden');
    expect(dark).toHaveClass('mantine-light-hidden');
    expect(light).toHaveAttribute('alt', 'Crumb & Co');
    expect(dark).toHaveAttribute('alt', 'Crumb & Co');
  });
});
