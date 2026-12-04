import { createContext, useContext } from 'react';
import {
  IconBook,
  IconChefHat,
  IconCookieMan,
  IconHeart,
  IconHelpCircle,
  IconMessage,
  IconPhoto,
  IconWheat,
  type Icon,
} from '@tabler/icons-react';
import { HERO_ICON_GLYPHS } from '../components/heroIconGlyphs';
import { DEFAULT_HERO_ICONS, type HeroIcons } from '../logic/heroIcons';
import { IconChicken } from '../components/icons/IconChicken';
import classes from './Storefront.module.css';

/*
 * The storefront's decoration (SF-C2-01): a large faint icon for each section, taking turns left and right down the
 * page, a wheat separator at the top of each band, and three icons in an arc behind the hero. All hidden from screen
 * readers.
 */

/** The sections that get a large icon, in page order. `cta` is the special request panel. */
export const DECOR_ORDER = ['drop', 'featured', 'menu', 'about', 'reviews', 'gallery', 'faq', 'cta'] as const;
export type DecorKey = (typeof DECOR_ORDER)[number];

export const DECOR_ICON: Record<DecorKey, Icon> = {
  drop: IconCookieMan,
  featured: IconHeart,
  menu: IconChefHat,
  about: IconBook,
  reviews: IconMessage,
  gallery: IconPhoto,
  faq: IconHelpCircle,
  cta: IconChicken,
};

export type DecorSide = 'left' | 'right';

/** Gives each shown section its side, so the icons zigzag down the page whichever sections are hidden. */
export function decorSides(shown: ReadonlySet<DecorKey>): ReadonlyMap<string, DecorSide> {
  const sides = new Map<string, DecorSide>();
  DECOR_ORDER.filter((key) => shown.has(key)).forEach((key, index) => sides.set(key, index % 2 === 0 ? 'left' : 'right'));
  return sides;
}

export const DecorSides = createContext<ReadonlyMap<string, DecorSide>>(new Map());

export function isDecorKey(key: string): key is DecorKey {
  return (DECOR_ORDER as readonly string[]).includes(key);
}

/** The large faint icon for a section, or nothing when the section isn't in the zigzag (the footer's Contact). */
export function SectionIcon({ decorKey }: { decorKey: string | undefined }) {
  const side = useContext(DecorSides).get(decorKey ?? '');
  if (!decorKey || !side || !isDecorKey(decorKey)) return null;
  const Glyph = DECOR_ICON[decorKey];
  return (
    <div className={`${classes.decor} ${classes.sectionIcon}`} data-side={side} data-decor={decorKey} aria-hidden>
      <Glyph stroke={1.5} />
    </div>
  );
}

/** A fine double line with a wheat sprig in the middle. */
export function Separator() {
  return (
    <div className={classes.separator} data-separator aria-hidden>
      <IconWheat size={32} stroke={1.25} />
    </div>
  );
}

/**
 * Three icons in an arc, cropped by the bottom of the hero, left to right as the baker picked them (SF-HEROICONS-01).
 * `wide` sits beside the photo; `narrow` under the words on phones.
 */
export function HeroArc({ size, icons = DEFAULT_HERO_ICONS }: { size: 'wide' | 'narrow'; icons?: HeroIcons }) {
  return (
    <div className={`${classes.decor} ${classes.heroArc}`} data-arc={size} aria-hidden>
      {icons.map((name, index) => {
        const Glyph: Icon = HERO_ICON_GLYPHS[name];
        return <Glyph key={index} stroke={1.5} />;
      })}
    </div>
  );
}
