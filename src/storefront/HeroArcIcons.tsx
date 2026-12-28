import type { Icon } from '@tabler/icons-react';
import { HERO_ICON_GLYPHS } from '../components/heroIconGlyphs';
import type { HeroIconName } from '../logic/heroIcons';

/**
 * The pictures in the hero arc. Loaded a moment after the page, because the full list of icons the baker can pick is
 * too big for the storefront's first load (bundle budget) and the arc is only decoration. The blog's pages are built
 * ahead of time, so they use it directly (BLOG-17).
 */
export default function HeroArcIcons({ icons }: { icons: readonly HeroIconName[] }) {
  return icons.map((name, index) => {
    const Glyph: Icon = HERO_ICON_GLYPHS[name];
    return <Glyph key={index} stroke={1.5} />;
  });
}
