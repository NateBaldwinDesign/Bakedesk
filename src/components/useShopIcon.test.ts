import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { waitFor } from '@testing-library/react';
import { drawHomeScreenIcon, iconPlacement, useShopIcon } from './useShopIcon';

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
  it('uses the shop logo for the tab icon, and a square drawn from it for the Home Screen icon (BRAND-02)', async () => {
    const draw = vi.fn().mockResolvedValue('data:image/png;base64,iVBORdrawn');
    renderHook(() => useShopIcon(LOGO, draw));
    const { icon, apple } = iconLinks();
    expect(icon?.getAttribute('href')).toBe(LOGO);
    expect(icon?.hasAttribute('type')).toBe(false);
    expect(icon?.hasAttribute('sizes')).toBe(false);
    expect(draw).toHaveBeenCalledWith(LOGO);
    await waitFor(() => expect(apple?.getAttribute('href')).toBe('data:image/png;base64,iVBORdrawn'));
  });

  it('keeps the built-in Home Screen icon when the logo can’t be drawn, never the Drive link iPhone can’t save', async () => {
    const draw = vi.fn().mockRejectedValue(new Error('blocked'));
    renderHook(() => useShopIcon(LOGO, draw));
    await waitFor(() => expect(draw).toHaveBeenCalled());
    await Promise.resolve();
    expect(iconLinks().apple?.getAttribute('href')).toBe('icons/apple-touch-icon-180.png');
  });

  it('keeps the built-in icons when there is no logo', () => {
    renderHook(() => useShopIcon(''));
    expect(iconLinks().icon?.getAttribute('href')).toBe('icons/favicon.png');
    expect(iconLinks().icon?.getAttribute('type')).toBe('image/png');
    expect(iconLinks().apple?.getAttribute('href')).toBe('icons/apple-touch-icon-180.png');
  });

  it('puts the built-in icons back when the logo is removed', async () => {
    const draw = vi.fn().mockResolvedValue('data:image/png;base64,iVBORdrawn');
    const { rerender } = renderHook(({ url }) => useShopIcon(url, draw), { initialProps: { url: LOGO } });
    await waitFor(() => expect(iconLinks().apple?.getAttribute('href')).toBe('data:image/png;base64,iVBORdrawn'));
    rerender({ url: '' });
    const { icon, apple } = iconLinks();
    expect(icon?.getAttribute('href')).toBe('icons/favicon.png');
    expect(icon?.getAttribute('type')).toBe('image/png');
    expect(icon?.hasAttribute('sizes')).toBe(false);
    expect(apple?.getAttribute('href')).toBe('icons/apple-touch-icon-180.png');
  });
});

describe('iconPlacement', () => {
  it('centers the logo with its longer side 88% of the icon, like the built-in Home Screen icon', () => {
    expect(iconPlacement(511, 512, 180)).toEqual({ x: 11, y: 11, width: 158, height: 158 });
    expect(iconPlacement(1000, 500, 180)).toEqual({ x: 11, y: 50, width: 158, height: 79 });
  });
});

describe('drawHomeScreenIcon', () => {
  afterEach(() => vi.restoreAllMocks());

  it('paints a solid background under a see-through logo and saves it as a JPEG, which has no transparency', async () => {
    const calls: string[] = [];
    const context = {
      fillStyle: '',
      imageSmoothingQuality: 'low',
      fillRect: vi.fn(() => calls.push('fill')),
      drawImage: vi.fn(() => calls.push('draw')),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,drawn');
    vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement) {
      queueMicrotask(() => this.onload?.(new Event('load')));
    });

    await expect(drawHomeScreenIcon(LOGO)).resolves.toBe('data:image/jpeg;base64,drawn');
    expect(calls).toEqual(['fill', 'draw']);
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 180, 180);
    expect(context.fillStyle).not.toBe('');
    expect(toDataURL).toHaveBeenCalledWith('image/jpeg', expect.any(Number));
  });
});
