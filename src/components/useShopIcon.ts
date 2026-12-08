import { useEffect } from 'react';
import { directPhotoUrl } from '../logic/drive';
import { DEFAULT_SHOP_THEME } from '../theme/generated/defaultTheme';

const ICON_SELECTOR = 'link[rel="icon"]';
const HOME_SCREEN_SELECTOR = 'link[rel="apple-touch-icon"]';

/** The iPhone Home Screen icon's size, and how much of it the logo fills: the same as the built-in one (tools/build-icons.ts). */
const HOME_SCREEN_SIZE = 180;
const HOME_SCREEN_FILL = 0.88;

/** Where to draw a logo on a square icon: centered, its longer side `fill` of the icon's width. */
export function iconPlacement(width: number, height: number, size: number, fill = HOME_SCREEN_FILL) {
  const scale = (size * fill) / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  return { x: Math.floor((size - w) / 2), y: Math.floor((size - h) / 2), width: w, height: h };
}

/**
 * Draws the logo on a solid square in the site's light background, as a PNG `data:` link. iPhone won't follow the
 * Drive link's redirect when it saves a Home Screen icon, and shows a see-through logo badly (BRAND-02).
 */
export function drawHomeScreenIcon(logoUrl: string): Promise<string> {
  const source = directPhotoUrl(logoUrl, HOME_SCREEN_SIZE * 2);
  if (!source) return Promise.reject(new Error('The logo is not a Drive photo.'));
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = HOME_SCREEN_SIZE;
        canvas.height = HOME_SCREEN_SIZE;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('No canvas.');
        context.fillStyle = DEFAULT_SHOP_THEME.roles.light.background;
        context.fillRect(0, 0, HOME_SCREEN_SIZE, HOME_SCREEN_SIZE);
        const at = iconPlacement(image.naturalWidth, image.naturalHeight, HOME_SCREEN_SIZE);
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, at.x, at.y, at.width, at.height);
        // A JPEG has no see-through pixels, so a transparent logo can never show black corners on iPhone.
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      } catch (error) {
        reject(error instanceof Error ? error : new Error('The logo could not be drawn.'));
      }
    };
    image.onerror = () => reject(new Error('The logo could not be loaded.'));
    image.src = source;
  });
}

/**
 * Shows the shop's logo as the browser tab icon and the iPhone Home Screen icon (SF-01, BRAND-02).
 * With no logo, or if the Home Screen square can't be drawn, the built-in icons from index.html (made from
 * brand/icon-source.png) stay. The installed-app icon on Android and desktop comes from the web app manifest, which is
 * fixed when the site is built, so it can't follow the logo.
 */
export function useShopIcon(logoUrl: string, drawIcon: (logoUrl: string) => Promise<string> = drawHomeScreenIcon) {
  useEffect(() => {
    if (!logoUrl) return undefined;
    const tabIcons = Array.from(document.head.querySelectorAll<HTMLLinkElement>(ICON_SELECTOR));
    const homeScreenIcons = Array.from(document.head.querySelectorAll<HTMLLinkElement>(HOME_SCREEN_SELECTOR));
    const saved = [...tabIcons, ...homeScreenIcons].map((link) => ({
      link,
      href: link.getAttribute('href'),
      type: link.getAttribute('type'),
      sizes: link.getAttribute('sizes'),
    }));
    for (const link of tabIcons) {
      link.href = logoUrl;
      // The logo may be a JPEG of any size, so drop the hints that describe the default PNG icon.
      link.removeAttribute('type');
      link.removeAttribute('sizes');
    }
    let active = true;
    drawIcon(logoUrl).then(
      (icon) => {
        if (!active) return;
        for (const link of homeScreenIcons) link.href = icon;
      },
      () => undefined,
    );
    return () => {
      active = false;
      for (const { link, href, type, sizes } of saved) {
        if (href !== null) link.setAttribute('href', href);
        if (type !== null) link.setAttribute('type', type);
        if (sizes !== null) link.setAttribute('sizes', sizes);
      }
    };
  }, [logoUrl, drawIcon]);
}
