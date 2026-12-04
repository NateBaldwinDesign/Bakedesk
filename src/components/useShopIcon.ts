import { useEffect } from 'react';

const ICON_SELECTORS = ['link[rel="icon"]', 'link[rel="apple-touch-icon"]'];

/**
 * Shows the shop's logo as the browser tab icon and the iPhone Home Screen icon (SF-01).
 * With no logo, the built-in icons from index.html (made from brand/icon-source.png) stay. The installed-app icon on Android and
 * desktop comes from the web app manifest, which is fixed when the site is built, so it can't follow the logo.
 */
export function useShopIcon(logoUrl: string) {
  useEffect(() => {
    if (!logoUrl) return undefined;
    const links = ICON_SELECTORS.flatMap((selector) => Array.from(document.head.querySelectorAll<HTMLLinkElement>(selector)));
    const saved = links.map((link) => ({ link, href: link.getAttribute('href'), type: link.getAttribute('type'), sizes: link.getAttribute('sizes') }));
    for (const link of links) {
      link.href = logoUrl;
      // The logo may be a JPEG of any size, so drop the hints that describe the default PNG icon.
      link.removeAttribute('type');
      link.removeAttribute('sizes');
    }
    return () => {
      for (const { link, href, type, sizes } of saved) {
        if (href !== null) link.setAttribute('href', href);
        if (type !== null) link.setAttribute('type', type);
        if (sizes !== null) link.setAttribute('sizes', sizes);
      }
    };
  }, [logoUrl]);
}
