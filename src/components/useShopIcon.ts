import { useEffect } from 'react';

const ICON_SELECTOR = 'link[rel="icon"]';

/** Uploaded logos replace only the tab icon; the static opaque Home Screen PNG stays on every page. */
export function useShopIcon(logoUrl: string) {
  useEffect(() => {
    if (!logoUrl) return undefined;
    const tabIcons = Array.from(document.head.querySelectorAll<HTMLLinkElement>(ICON_SELECTOR));
    const saved = tabIcons.map((link) => ({
      link,
      href: link.getAttribute('href'),
      type: link.getAttribute('type'),
      sizes: link.getAttribute('sizes'),
    }));
    for (const link of tabIcons) {
      link.href = logoUrl;
      // Uploaded logos may be JPEGs of any size, unlike the built-in PNG.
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
