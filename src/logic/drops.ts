/** Drop rules shared by the storefront, the admin and the shop script (BK-02, D-082). */
import type { Drop, DropItem } from './dropContracts';
import type { Good } from './model';
import { pickupTimesProblem } from './pickupTimes';

export type DropState = 'upcoming' | 'open' | 'closed';

/** Open from `opensOn` through `closesOn`, in the shop's time zone; ending it closes it at once. */
export function dropState(drop: Pick<Drop, 'opensOn' | 'closesOn' | 'ended'>, today: string): DropState {
  if (drop.ended || today > drop.closesOn) return 'closed';
  return today < drop.opensOn ? 'upcoming' : 'open';
}

/** Why the drop's dates or pickup times don't work, or null. */
export function dropDatesProblem(drop: Pick<Drop, 'opensOn' | 'closesOn' | 'pickupDate' | 'pickupFrom' | 'pickupUntil'>): string | null {
  if (drop.closesOn < drop.opensOn) return 'The drop has to open before it closes.';
  if (drop.closesOn > drop.pickupDate) return 'The drop has to close by its pickup day.';
  return pickupTimesProblem(drop);
}

/**
 * The good as the drop sells it: the drop's min and max win, and it sells on the pickup day whatever its own days.
 * The drop decides what it sells (BOX-03), so a Hidden or not-for-sale good sells here too; an Archived one never does.
 */
export function dropGood<T extends Good>(good: T, item: DropItem): T {
  return {
    ...good,
    status: good.status === 'Archived' ? 'Archived' : 'Active',
    sellable: true,
    minQty: item.minQty ?? good.minQty,
    maxQty: item.maxQty ?? good.maxQty,
    availableDates: [],
    availableWeekdays: [],
  };
}

/** Goods held for an upcoming or open drop: they can be ordered only through it, not as a request. */
export function lockedGoodIds(drops: readonly Drop[], today: string): Set<string> {
  const locked = new Set<string>();
  for (const drop of drops) {
    if (drop.test === true || dropState(drop, today) === 'closed') continue;
    for (const item of drop.goods) locked.add(item.goodId);
  }
  return locked;
}

/** The upcoming or open drop that holds a good (BOX-03): it sets the good's status, sale and dates until it's over. */
export function holdingDrop<D extends Drop>(drops: readonly D[], goodId: string, today: string): D | null {
  return drops.find((drop) => drop.test !== true && dropState(drop, today) !== 'closed' && drop.goods.some((item) => item.goodId === goodId)) ?? null;
}

/** One drop at a time (DR-01): two drops overlap when either opens on or before the other's pickup day. */
export function dropsOverlap(a: Pick<Drop, 'opensOn' | 'pickupDate'>, b: Pick<Drop, 'opensOn' | 'pickupDate'>): boolean {
  return a.opensOn <= b.pickupDate && b.opensOn <= a.pickupDate;
}

export interface ShowingDrop {
  drop: Drop;
  state: 'upcoming' | 'open';
}

/** The drop the storefront is about (DR-01): an open one first, else the next to open, else none. */
export function showingDrop(drops: readonly Drop[], today: string): ShowingDrop | null {
  const bySoonest = drops.filter((drop) => drop.test !== true).sort((a, b) => a.opensOn.localeCompare(b.opensOn) || a.pickupDate.localeCompare(b.pickupDate));
  const open = bySoonest.find((drop) => dropState(drop, today) === 'open');
  if (open) return { drop: open, state: 'open' };
  const upcoming = bySoonest.find((drop) => dropState(drop, today) === 'upcoming');
  return upcoming ? { drop: upcoming, state: 'upcoming' } : null;
}

/**
 * The drop test mode shows (TEST-01): the test drop with the latest pickup that isn't ended or past. In test mode it's
 * always open, whatever its open and close dates, so the baker can try it before it starts.
 */
export function testDrop<D extends Drop>(drops: readonly D[], today: string): D | null {
  const usable = drops.filter((drop) => drop.test === true && !drop.ended && drop.pickupDate >= today);
  return usable.sort((a, b) => b.pickupDate.localeCompare(a.pickupDate))[0] ?? null;
}

const SLUG_MAX = 80;

/** Text as lowercase words joined by dashes, accents dropped, at most `max` characters: `Crème Brûlée!` → `creme-brulee`. */
export function slugWords(text: string, max: number): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

/** A drop's short name for its own page, from its name and pickup year, like `holiday-pies-2026` (SITE-02). */
export function dropSlugBase(name: string, pickupDate: string): string {
  const year = pickupDate.slice(0, 4);
  const words = slugWords(name, SLUG_MAX - 10);
  const base = words === '' ? 'drop' : words;
  return base.split('-').includes(year) ? base : `${base}-${year}`;
}

/** True for a short name a drop page address can hold: lowercase letters, numbers and dashes. */
export const isDropSlug = (text: string): boolean => text.length <= SLUG_MAX && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(text);

/**
 * Every drop with a short name: saved ones are kept so shared links never break, and drops without one (older drops)
 * get one made from their name, with `-2`, `-3` added when it's taken.
 */
export function withSlugs<D extends { name: string; pickupDate: string; slug?: string }>(drops: readonly D[]): (D & { slug: string })[] {
  const taken = new Set(drops.map((drop) => drop.slug ?? '').filter((slug) => slug !== ''));
  return drops.map((drop) => {
    if (drop.slug !== undefined && drop.slug !== '') return { ...drop, slug: drop.slug };
    const base = dropSlugBase(drop.name, drop.pickupDate);
    let slug = base;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    taken.add(slug);
    return { ...drop, slug };
  });
}
