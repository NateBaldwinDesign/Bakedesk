/** Drop rules shared by the storefront, the admin and the shop script (BK-02, D-082). */
import type { Drop, DropItem } from './dropContracts';
import type { Good } from './model';

export type DropState = 'upcoming' | 'open' | 'closed';

/** Open from `opensOn` through `closesOn`, in the shop's time zone; ending it closes it at once. */
export function dropState(drop: Pick<Drop, 'opensOn' | 'closesOn' | 'ended'>, today: string): DropState {
  if (drop.ended || today > drop.closesOn) return 'closed';
  return today < drop.opensOn ? 'upcoming' : 'open';
}

/** Why the drop's dates don't work, or null. */
export function dropDatesProblem(drop: Pick<Drop, 'opensOn' | 'closesOn' | 'pickupDate'>): string | null {
  if (drop.closesOn < drop.opensOn) return 'The drop has to open before it closes.';
  if (drop.closesOn > drop.pickupDate) return 'The drop has to close by its pickup day.';
  return null;
}

/** The good as the drop sells it: the drop's min and max win, and it sells on the pickup day whatever its own days. */
export function dropGood(good: Good, item: DropItem): Good {
  return {
    ...good,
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
    if (dropState(drop, today) === 'closed') continue;
    for (const item of drop.goods) locked.add(item.goodId);
  }
  return locked;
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
  const bySoonest = [...drops].sort((a, b) => a.opensOn.localeCompare(b.opensOn) || a.pickupDate.localeCompare(b.pickupDate));
  const open = bySoonest.find((drop) => dropState(drop, today) === 'open');
  if (open) return { drop: open, state: 'open' };
  const upcoming = bySoonest.find((drop) => dropState(drop, today) === 'upcoming');
  return upcoming ? { drop: upcoming, state: 'upcoming' } : null;
}
