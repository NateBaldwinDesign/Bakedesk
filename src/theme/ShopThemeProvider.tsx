import { useEffect, useMemo, type ReactNode } from 'react';
import { MantineProvider, mergeThemeOverrides, useComputedColorScheme, type MantineColorScheme } from '@mantine/core';
import { shopThemeSchema, type ShopTheme } from '../logic/contracts';
import { readJson, writeJson } from '../storage';
import { createColorSchemeManager } from './colorScheme';
import { DEFAULT_SHOP_THEME } from './generated/defaultTheme';
import { mantineTheme } from './mantineTheme';
import { themeColor, toMantine } from './shopTheme';

const cacheKey = (shopId: string) => `shop-theme:${shopId}`;
const colorSchemeManager = createColorSchemeManager();

/**
 * The theme to paint now: fresh data when it has arrived, otherwise the active shop's
 * cached theme (so repeat visits paint in the right colors at once), otherwise the default.
 */
export function resolveShopTheme(shopTheme: ShopTheme | undefined, shopId: string | undefined): ShopTheme {
  if (shopTheme) return shopTheme;
  return (shopId && readJson(cacheKey(shopId), shopThemeSchema)) || DEFAULT_SHOP_THEME;
}

/** Keeps the browser toolbar color in step with the color scheme actually shown. */
function ThemeColorMeta({ shopTheme }: { shopTheme: ShopTheme }) {
  const scheme = useComputedColorScheme('light');
  useEffect(() => {
    const metas = document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
    const meta = metas[0] ?? document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'theme-color' }));
    metas.forEach((extra, index) => index > 0 && extra.remove());
    meta.removeAttribute('media');
    meta.content = themeColor(shopTheme, scheme);
  }, [shopTheme, scheme]);
  return null;
}

interface ShopThemeProviderProps {
  children: ReactNode;
  /** Fresh theme from the shop script, when it has arrived. */
  shopTheme?: ShopTheme;
  /** Active shop, used to read and write the cached theme. */
  shopId?: string;
  /** For tests and previews only; normally the device's own choice is used. */
  forceColorScheme?: Exclude<MantineColorScheme, 'auto'>;
}

/** The app's only MantineProvider (plan Section 14.1). */
export function ShopThemeProvider({ children, shopTheme, shopId, forceColorScheme }: ShopThemeProviderProps) {
  const active = resolveShopTheme(shopTheme, shopId);

  useEffect(() => {
    if (shopTheme && shopId) writeJson(cacheKey(shopId), shopTheme);
  }, [shopTheme, shopId]);

  const { theme, cssVariablesResolver } = useMemo(() => {
    const mapped = toMantine(active);
    return { theme: mergeThemeOverrides(mantineTheme, mapped.theme), cssVariablesResolver: mapped.cssVariablesResolver };
  }, [active]);

  return (
    <MantineProvider
      theme={theme}
      cssVariablesResolver={cssVariablesResolver}
      colorSchemeManager={colorSchemeManager}
      defaultColorScheme="auto"
      forceColorScheme={forceColorScheme}
    >
      <ThemeColorMeta shopTheme={active} />
      {children}
    </MantineProvider>
  );
}
