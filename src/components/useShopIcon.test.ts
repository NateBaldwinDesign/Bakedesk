import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useShopIcon } from './useShopIcon';

const LOGO = 'https://drive.google.com/thumbnail?id=logo123&sz=w512';

const iconLinks = () => ({
  icon: document.head.querySelector<HTMLLinkElement>('link[rel="icon"]'),
  apple: document.head.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]'),
});

beforeEach(() => {
  const html = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
  document.head.innerHTML = html.head.innerHTML;
});
afterEach(() => {
  document.head.innerHTML = '';
});

describe('useShopIcon (SF-01)', () => {
  it('uses the shop logo for the tab icon and the Home Screen icon', () => {
    renderHook(() => useShopIcon(LOGO));
    const { icon, apple } = iconLinks();
    expect(icon?.getAttribute('href')).toBe(LOGO);
    expect(icon?.hasAttribute('type')).toBe(false);
    expect(icon?.hasAttribute('sizes')).toBe(false);
    expect(apple?.getAttribute('href')).toBe(LOGO);
  });

  it('keeps the BakeDesk icons when there is no logo', () => {
    renderHook(() => useShopIcon(''));
    expect(iconLinks().icon?.getAttribute('href')).toBe('icons/favicon.svg');
    expect(iconLinks().icon?.getAttribute('type')).toBe('image/svg+xml');
    expect(iconLinks().apple?.getAttribute('href')).toBe('icons/apple-touch-icon-180.png');
  });

  it('puts the BakeDesk icons back when the logo is removed', () => {
    const { rerender } = renderHook(({ url }) => useShopIcon(url), { initialProps: { url: LOGO } });
    rerender({ url: '' });
    const { icon, apple } = iconLinks();
    expect(icon?.getAttribute('href')).toBe('icons/favicon.svg');
    expect(icon?.getAttribute('type')).toBe('image/svg+xml');
    expect(icon?.hasAttribute('sizes')).toBe(false);
    expect(apple?.getAttribute('href')).toBe('icons/apple-touch-icon-180.png');
  });
});
