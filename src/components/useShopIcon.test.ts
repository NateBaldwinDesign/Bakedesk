import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useShopIcon } from './useShopIcon';

const LOGO = 'https://drive.google.com/thumbnail?id=logo123&sz=w512';
const TOUCH_ICON = '/icons/apple-touch-icon-180.png';
const iconLinks = () => ({
  icon: document.head.querySelector<HTMLLinkElement>('link[rel="icon"]'),
  apple: document.head.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]'),
});

beforeEach(() => {
  const html = new DOMParser().parseFromString(readFileSync('index.html', 'utf8').replaceAll('%BASE_URL%', '/'), 'text/html');
  document.head.innerHTML = html.head.innerHTML;
});
afterEach(() => {
  document.head.innerHTML = '';
  vi.restoreAllMocks();
});

describe('useShopIcon (SF-01)', () => {
  it('uses the uploaded logo only for the tab icon, never drawing or replacing the static touch icon', () => {
    const draw = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL');
    renderHook(() => useShopIcon(LOGO));
    const { icon, apple } = iconLinks();
    expect(icon?.getAttribute('href')).toBe(LOGO);
    expect(icon?.hasAttribute('type')).toBe(false);
    expect(icon?.hasAttribute('sizes')).toBe(false);
    expect(apple?.getAttribute('href')).toBe(TOUCH_ICON);
    expect(apple?.getAttribute('type')).toBe('image/png');
    expect(apple?.getAttribute('sizes')).toBe('180x180');
    expect(draw).not.toHaveBeenCalled();
  });

  it('keeps the built-in icons when there is no logo', () => {
    renderHook(() => useShopIcon(''));
    expect(iconLinks().icon?.getAttribute('href')).toBe('/icons/favicon.png');
    expect(iconLinks().icon?.getAttribute('type')).toBe('image/png');
    expect(iconLinks().apple?.getAttribute('href')).toBe(TOUCH_ICON);
  });

  it('keeps the static touch icon through logo changes, removal and unmount', () => {
    const { rerender, unmount } = renderHook(({ url }) => useShopIcon(url), { initialProps: { url: LOGO } });
    rerender({ url: `${LOGO}&changed=1` });
    expect(iconLinks().apple?.getAttribute('href')).toBe(TOUCH_ICON);
    rerender({ url: '' });
    expect(iconLinks().icon?.getAttribute('href')).toBe('/icons/favicon.png');
    expect(iconLinks().icon?.getAttribute('type')).toBe('image/png');
    expect(iconLinks().icon?.hasAttribute('sizes')).toBe(false);
    expect(iconLinks().apple?.getAttribute('href')).toBe(TOUCH_ICON);
    unmount();
    expect(iconLinks().apple?.getAttribute('href')).toBe(TOUCH_ICON);
  });
});
