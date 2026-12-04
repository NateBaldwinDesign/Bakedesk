import { createContext, lazy, Suspense, useContext, useEffect } from 'react';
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
import { DEFAULT_HERO_ICONS, type HeroIcons } from '../logic/heroIcons';
import { IconChicken } from '../components/icons/IconChicken';
import classes from './Storefront.module.css';

const HeroArcIcons = lazy(() => import('./HeroArcIcons'));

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
    <div className={`${classes.decor} ${classes.sectionIcon}`} data-side={side} data-decor={decorKey} data-parallax aria-hidden>
      <Glyph stroke={1.5} />
    </div>
  );
}

/** How much slower the icons scroll than the page: 0.25 means they move at three quarters of its speed. */
export const PARALLAX_RATE = 0.25;

/**
 * On phones the icons wait until their section's top is 40% of the way down the screen. Otherwise they have already
 * drifted below their spot by the time they come into view.
 */
export const PHONE_PARALLAX_START = 0.4;

/** Screens this wide or narrower count as phones, matching the 37.5em breakpoint in Storefront.module.css. */
const PHONE_MAX_WIDTH = 600;

/**
 * How far down to push an icon so it scrolls slower than its section. Zero until the section's top reaches `startAt`
 * of the way down the screen (1 means the bottom edge; at the top of the page, for sections already showing), so each
 * icon starts where it is drawn.
 */
export function parallaxOffset({
  sectionTop,
  scrollY,
  viewportHeight,
  rate = PARALLAX_RATE,
  startAt = 1,
}: {
  sectionTop: number;
  scrollY: number;
  viewportHeight: number;
  rate?: number;
  startAt?: number;
}): number {
  const start = Math.max(0, sectionTop - viewportHeight * startAt);
  return Math.max(0, scrollY - start) * rate;
}

/** Moves every `[data-parallax]` icon as the page scrolls. Does nothing when the visitor asks for reduced motion. */
export function useDecorParallax() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const scrollY = window.scrollY;
      const viewportHeight = window.innerHeight;
      const startAt = window.innerWidth <= PHONE_MAX_WIDTH ? PHONE_PARALLAX_START : 1;
      document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((icon) => {
        const section = icon.parentElement;
        if (!section) return;
        const sectionTop = section.getBoundingClientRect().top + scrollY;
        const offset = parallaxOffset({ sectionTop, scrollY, viewportHeight, startAt });
        icon.style.setProperty('--bd-parallax', `${offset.toFixed(1)}px`);
      });
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);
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
    <div className={`${classes.decor} ${classes.heroArc}`} data-arc={size} data-parallax aria-hidden>
      <Suspense fallback={null}>
        <HeroArcIcons icons={icons} />
      </Suspense>
    </div>
  );
}
