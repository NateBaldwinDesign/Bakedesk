import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { Button } from '@mantine/core';
import BakeryLoader, { BAKERY_ICON_MS, BAKERY_ICONS, StorefrontLoader } from './BakeryLoader';
import { renderWithProviders } from '../../tests/renderWithProviders';

const step = () => screen.getByRole('status').querySelector('[data-step]')?.getAttribute('data-step');
const shownIcon = () => screen.getByRole('status').querySelector('[data-step] svg')?.getAttribute('class');

const preferReducedMotion = (reduce: boolean) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: reduce && query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        onchange: null,
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('BakeryLoader', () => {
  it.each(['light', 'dark'] as const)('cycles from chicken to cake and back, with a readable label (%s)', (colorScheme) => {
    vi.useFakeTimers();
    preferReducedMotion(false);
    renderWithProviders(<BakeryLoader fullScreen label="Getting your shop ready…" />, { colorScheme, accent: '#2255aa' });
    expect(screen.getByRole('status')).toHaveTextContent('Getting your shop ready…');
    expect(step()).toBe('0');
    expect(shownIcon()).toContain('tabler-icon-chicken');
    act(() => vi.advanceTimersByTime(BAKERY_ICON_MS));
    expect(shownIcon()).toContain('tabler-icon-carrot');
    act(() => vi.advanceTimersByTime(BAKERY_ICON_MS * (BAKERY_ICONS.length - 2)));
    expect(shownIcon()).toContain('tabler-icon-cake');
    expect(step()).toBe(String(BAKERY_ICONS.length - 1));
    act(() => vi.advanceTimersByTime(BAKERY_ICON_MS));
    expect(step()).toBe('0');
  });

  it('holds still when the phone asks for less motion', () => {
    vi.useFakeTimers();
    preferReducedMotion(true);
    renderWithProviders(<BakeryLoader />);
    act(() => vi.advanceTimersByTime(BAKERY_ICON_MS * 3));
    expect(step()).toBe('0');
  });

  it('fills the page area by default, with a plain label and a fuller name for screen readers', () => {
    renderWithProviders(<BakeryLoader name="Loading orders" />);
    const loader = screen.getByRole('status', { name: 'Loading orders' });
    expect(loader).toHaveTextContent('Just a moment…');
    expect(loader).not.toHaveAttribute('data-full');
  });

  it('covers the whole screen when asked', () => {
    renderWithProviders(<BakeryLoader fullScreen label="Getting the menu ready…" />);
    expect(screen.getByRole('status')).toHaveAttribute('data-full');
  });
});

describe('StorefrontLoader', () => {
  it.each(['light', 'dark'] as const)('rotates farm and baking messages every three seconds, then repeats (%s)', (colorScheme) => {
    vi.useFakeTimers();
    preferReducedMotion(false);
    const { unmount } = renderWithProviders(<StorefrontLoader />, { colorScheme, accent: '#2255aa' });
    const loader = screen.getByRole('status', { name: 'Loading the shop' });
    expect(loader).toHaveAttribute('data-full');
    expect(loader).toHaveTextContent('Feeding the chickens…');
    act(() => vi.advanceTimersByTime(2999));
    expect(loader).toHaveTextContent('Feeding the chickens…');
    for (const [delay, message] of [
      [1, 'Gathering herbs…'],
      [3000, 'Mixing the batter…'],
      [3000, 'Warming up the oven…'],
      [3000, 'Feeding the chickens…'],
    ] as const) {
      act(() => vi.advanceTimersByTime(delay));
      expect(loader).toHaveTextContent(message);
      expect(loader).toHaveAccessibleName('Loading the shop');
    }
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the message and icon still with reduced motion', () => {
    vi.useFakeTimers();
    preferReducedMotion(true);
    renderWithProviders(<StorefrontLoader />);
    act(() => vi.advanceTimersByTime(12_000));
    expect(screen.getByRole('status')).toHaveTextContent('Feeding the chickens…');
    expect(step()).toBe('0');
  });
});

describe('the small loader in buttons', () => {
  const buttonStep = () => screen.getByRole('button').querySelector('[data-step]')?.getAttribute('data-step');

  it.each(['light', 'dark'] as const)('replaces the spinner in a busy button and swaps icons (%s)', (colorScheme) => {
    vi.useFakeTimers();
    preferReducedMotion(false);
    renderWithProviders(<Button loading>Save</Button>, { colorScheme, accent: '#2255aa' });
    expect(buttonStep()).toBe('0');
    act(() => vi.advanceTimersByTime(BAKERY_ICON_MS));
    expect(buttonStep()).toBe('1');
  });

  it('holds still when the phone asks for less motion', () => {
    vi.useFakeTimers();
    preferReducedMotion(true);
    renderWithProviders(<Button loading>Save</Button>);
    act(() => vi.advanceTimersByTime(BAKERY_ICON_MS * 3));
    expect(buttonStep()).toBe('0');
  });
});
