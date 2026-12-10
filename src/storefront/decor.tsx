import { createContext, lazy, Suspense, useContext, useEffect } from 'react';
import {
  IconBook,
  IconBuildingStore,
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
export const DECOR_ORDER = ['drop', 'featured', 'menu', 'farmstand', 'about', 'reviews', 'gallery', 'faq', 'cta'] as const;
export type DecorKey = (typeof DECOR_ORDER)[number];

export const DECOR_ICON: Record<DecorKey, Icon> = {
  drop: IconCookieMan,
  featured: IconHeart,
  menu: IconChefHat,
  farmstand: IconBuildingStore,
  about: IconBook,
  reviews: IconMessage,
  gallery: IconPhoto,
  faq: IconHelpCircle,
  cta: IconChicken,
};

export type DecorSide = 'left' | 'right';

/** Gives each shown section its side, so the icons zigzag down the page whichever sections are hidden. */
/**
 * Moves About to just before the Farmstand, so an open drop's menu isn't followed straight by the Farmstand
 * (SF-LAYOUT-01). Returns the list unchanged when either is missing.
 */
export function aboutBeforeFarmstand<T>(items: readonly T[], keyOf: (item: T) => string): T[] {
  const about = items.find((item) => keyOf(item) === 'about');
  if (about === undefined || !items.some((item) => keyOf(item) === 'farmstand')) return [...items];
  const rest = items.filter((item) => item !== about);
  rest.splice(rest.findIndex((item) => keyOf(item) === 'farmstand'), 0, about);
  return rest;
}

export function decorSides(shown: ReadonlySet<DecorKey>, aboutFirst = false): ReadonlyMap<string, DecorSide> {
  const sides = new Map<string, DecorSide>();
  const order = aboutFirst ? aboutBeforeFarmstand(DECOR_ORDER, (key) => key) : DECOR_ORDER;
  order.filter((key) => shown.has(key)).forEach((key, index) => sides.set(key, index % 2 === 0 ? 'left' : 'right'));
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

/** The hero icons drift much less, so they scroll almost as fast as the page. */
export const HERO_PARALLAX_RATE = 0.08;

/** On phones the hero icons wait until their visible bottom is 60% of the way down the screen. */
export const HERO_PHONE_START = 0.6;

/** Screens this wide or narrower count as phones, matching the 37.5em breakpoint in Storefront.module.css. */
const PHONE_MAX_WIDTH = 600;

/**
 * The scroll position where an icon starts to drift (never before the top of the page). Wide screens start as soon as
 * the section comes on screen. Phones wait until the icon's visible bottom is on screen, so the icon is seen where it
 * is drawn first instead of already sinking out of view (SF-C2-03). `startAt` moves that line up the screen: 0.6 waits
 * until the icon's bottom is 60% of the way down (the hero icons on phones).
 */
export function parallaxStart({
  sectionTop,
  visibleBottom,
  viewportHeight,
  phone,
  startAt = 1,
}: {
  sectionTop: number;
  visibleBottom: number;
  viewportHeight: number;
  phone: boolean;
  startAt?: number;
}): number {
  return Math.max(0, phone ? visibleBottom - viewportHeight * startAt : sectionTop - viewportHeight);
}

/** How far down to push an icon so it scrolls slower than its section: zero until `start`, so it starts where it is drawn. */
export function parallaxOffset({ start, scrollY, rate = PARALLAX_RATE }: { start: number; scrollY: number; rate?: number }): number {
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
      const phone = window.innerWidth <= PHONE_MAX_WIDTH;
      document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((icon) => {
        const section = icon.parentElement;
        if (!section) return;
        const box = section.getBoundingClientRect();
        const sectionTop = box.top + scrollY;
        // offsetTop ignores the drift and tilt, so this is where the icon is drawn. The section may crop it (the hero arc).
        const visibleBottom = Math.min(sectionTop + icon.offsetTop + icon.offsetHeight, sectionTop + box.height);
        const hero = icon.dataset.parallax === 'hero';
        const startAt = hero ? HERO_PHONE_START : 1;
        const start = parallaxStart({ sectionTop, visibleBottom, viewportHeight, phone, startAt });
        const rate = hero ? HERO_PARALLAX_RATE : PARALLAX_RATE;
        const offset = parallaxOffset({ start, scrollY, rate });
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
    <div className={`${classes.decor} ${classes.heroArc}`} data-arc={size} data-parallax="hero" aria-hidden>
      <Suspense fallback={null}>
        <HeroArcIcons icons={icons} />
      </Suspense>
    </div>
  );
}
