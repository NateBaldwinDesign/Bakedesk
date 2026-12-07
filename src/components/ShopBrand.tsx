import type { CSSProperties } from 'react';
import { Box, Group, Image, Text } from '@mantine/core';
import { pngSize, type ShopHeader } from '../logic/headerLogo';
import classes from './ShopBrand.module.css';

/** An SVG logo shown in one color: its saved outline filled with the baker's color (SF-HEADER-03). */
export interface LogoTint {
  mask: string;
  color: string;
}

/** What a header shows: the logo for each mode and whether the shop name sits beside it. */
export interface BrandLook {
  logoUrl: string;
  /** A separate header logo, which may be wider than it is tall. */
  wide?: boolean;
  /** A different logo for dark mode (SF-HEADER-02). */
  darkLogoUrl?: string;
  darkWide?: boolean;
  tint?: LogoTint;
  darkTint?: LogoTint;
  showName?: boolean;
}

/** The storefront's header look from the shop's reply; older shop scripts send only logoUrl. */
export function brandOf(shop: { logoUrl: string } & Partial<ShopHeader>): BrandLook {
  return {
    logoUrl: shop.headerLogoUrl ?? shop.logoUrl,
    wide: !!shop.headerLogoUrl && shop.headerLogoUrl !== shop.logoUrl,
    darkLogoUrl: shop.headerLogoDarkUrl,
    darkWide: !!shop.headerLogoDarkUrl && shop.headerLogoDarkUrl !== shop.logoUrl,
    tint: shop.headerLogoMask && shop.headerLogoColor ? { mask: shop.headerLogoMask, color: shop.headerLogoColor } : undefined,
    darkTint: shop.headerLogoDarkMask && shop.headerLogoDarkColor ? { mask: shop.headerLogoDarkMask, color: shop.headerLogoDarkColor } : undefined,
    showName: shop.headerNameOn ?? true,
  };
}

const LOGO_HEIGHT = 48;

/** One header logo. `name` is its alt text and title, blank when the shop name shows beside it. */
function HeaderLogoImage({
  src,
  name,
  wide,
  tint,
  darkHidden,
  lightHidden,
}: {
  src: string;
  name: string;
  wide: boolean;
  tint?: LogoTint;
  darkHidden?: boolean;
  lightHidden?: boolean;
}) {
  const size = tint && pngSize(tint.mask);
  if (tint && size) {
    const width = wide ? Math.round((LOGO_HEIGHT * size.width) / size.height) : LOGO_HEIGHT;
    // The color is the baker's own choice, passed in as a CSS variable; the outline is a PNG from the Sheet, not markup.
    const style = { '--bd-logo-tint': tint.color, '--bd-logo-mask': `url("data:image/png;base64,${tint.mask}")`, width, height: LOGO_HEIGHT } as CSSProperties;
    return (
      <Box
        component="span"
        role={name ? 'img' : undefined}
        aria-label={name || undefined}
        aria-hidden={name ? undefined : true}
        title={name || undefined}
        className={classes.logoTinted}
        style={style}
        darkHidden={darkHidden}
        lightHidden={lightHidden}
      />
    );
  }
  return (
    <Image
      src={src}
      alt={name}
      title={name || undefined}
      w={wide ? 'auto' : LOGO_HEIGHT}
      h={LOGO_HEIGHT}
      fit="contain"
      radius={0}
      className={wide ? classes.logoWide : classes.logo}
      data-wide={wide || undefined}
      darkHidden={darkHidden}
      lightHidden={lightHidden}
    />
  );
}

/**
 * The shop's logo and name as the storefront header shows them (SF-HEADER-01 to 03), shared with the order page
 * (INV-HEADER-01). When the baker hides the name, the logo carries it for screen readers.
 */
export function ShopBrand({ name, look }: { name: string; look: BrandLook }) {
  const { logoUrl, darkLogoUrl } = look;
  const nameShown = (look.showName ?? true) || !logoUrl;
  const alt = nameShown ? '' : name;
  return (
    <Group gap="sm" wrap="nowrap" miw={0}>
      {/* The logo is silent beside the visible name, so screen readers hear the name once. */}
      {logoUrl && <HeaderLogoImage src={logoUrl} name={alt} wide={!!look.wide} tint={look.tint} darkHidden={!!darkLogoUrl} />}
      {logoUrl && darkLogoUrl && <HeaderLogoImage src={darkLogoUrl} name={alt} wide={!!look.darkWide} tint={look.darkTint} lightHidden />}
      {nameShown && <Text className={classes.name}>{name}</Text>}
    </Group>
  );
}
