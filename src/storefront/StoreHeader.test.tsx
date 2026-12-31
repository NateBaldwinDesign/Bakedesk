import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { NAV_TARGET, StoreHeader } from './StoreHeader';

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

  it('shows the header logo with square corners', () => {
    renderWithProviders(<StoreHeader name="Crumb & Co" logoUrl="https://example.com/logo.png" links={[]} />);
    const radius = (screen.getByRole('banner').querySelector('img') as HTMLElement).style.getPropertyValue('--image-radius');
    expect(radius).toMatch(/^0(px|rem)?$/);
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

  it.each(['light', 'dark'] as const)('fills an SVG logo’s outline with the picked color for each mode (SF-HEADER-03, %s)', (colorScheme) => {
    // A 192 × 48 PNG header, so the wide logo is drawn 4 times as wide as it is tall.
    const MASK = 'iVBORw0KGgoAAAANSUhEUgAAAMAAAAAwCAYAAAAAAAAA';
    renderWithProviders(
      <StoreHeader
        name="Crumb & Co"
        logoUrl="https://example.com/logo.png"
        darkLogoUrl="https://example.com/logo.png"
        tint={{ mask: MASK, color: '#3A2E1F' }}
        darkTint={{ mask: MASK, color: '#F4EDE4' }}
        showName={false}
        wide
        links={[]}
      />,
      { colorScheme, accent: '#2255aa' },
    );
    const [light, dark] = screen.getAllByRole('img', { name: 'Crumb & Co' });
    expect(light).toHaveAttribute('title', 'Crumb & Co');
    expect(light).toHaveClass('mantine-dark-hidden');
    expect(dark).toHaveClass('mantine-light-hidden');
    expect(light.style.getPropertyValue('--bd-logo-tint')).toBe('#3A2E1F');
    expect(dark.style.getPropertyValue('--bd-logo-tint')).toBe('#F4EDE4');
    expect(light.style.getPropertyValue('--bd-logo-mask')).toContain(`data:image/png;base64,${MASK}`);
    expect(light.style.width).toBe('192px');
    expect(screen.getByRole('banner').querySelector('img')).toBeNull();
  });

  it('keeps a colored logo silent beside the visible shop name', () => {
    renderWithProviders(
      <StoreHeader name="Crumb & Co" logoUrl="https://example.com/logo.png" tint={{ mask: 'iVBORw0KGgoAAAANSUhEUgAAAMAAAAAwCAYAAAAAAAAA', color: '#3A2E1F' }} links={[]} />,
    );
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('Crumb & Co')).toBeInTheDocument();
  });
});

describe('The section marked in the menu (NAV-04)', () => {
  afterEach(() => vi.restoreAllMocks());

  /** Farmstand starts below a 600 px hero and About 800 px further; `scrolled` moves both up. */
  function page(props: { noHero?: boolean } = {}, options: Parameters<typeof renderWithProviders>[1] = {}) {
    const tops: Record<string, number> = { farmstand: 600, about: 1400 };
    let scrolled = 0;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return new DOMRect(0, (tops[this.id] ?? 0) - scrolled, 0, 0);
    });
    const links = [{ id: 'farmstand', label: 'Farmstand' }, { id: 'about', label: 'About' }];
    renderWithProviders(
      <>
        <StoreHeader name="Crumb & Co" logoUrl="" links={links} {...props} />
        {links.map(({ id }) => (
          <section key={id} id={id} style={{ scrollMarginTop: '147px' }} {...{ [NAV_TARGET]: '' }} />
        ))}
      </>,
      options,
    );
    const marked = () => screen.getAllByRole('button').filter((button) => button.hasAttribute('aria-current')).map((button) => button.textContent);
    const scrollTo = (y: number) => {
      scrolled = y;
      fireEvent.scroll(window);
    };
    return { marked, scrollTo };
  }

  it.each(['light', 'dark'] as const)('marks nothing in the hero, then each section as it arrives (%s)', (colorScheme) => {
    const { marked, scrollTo } = page({}, { colorScheme, accent: '#2255aa' });
    expect(marked()).toEqual([]);
    scrollTo(400);
    expect(marked()).toEqual([]);
    // Where a jump to Farmstand stops on a phone with a notch.
    scrollTo(600 - 147);
    expect(marked()).toEqual(['Farmstand']);
    scrollTo(1300);
    expect(marked()).toEqual(['About']);
    scrollTo(0);
    expect(marked()).toEqual([]);
  });

  it('marks the first section from the top on a page with no hero', () => {
    expect(page({ noHero: true }).marked()).toEqual(['Farmstand']);
  });
});
