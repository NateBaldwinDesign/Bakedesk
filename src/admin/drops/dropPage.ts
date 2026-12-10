/** Drop groups, the open drop and the Orders drop filter (NAV-DROPS-01, ADMIN-ORDERS-02). */
import type { DropsListData } from '../../logic/dropContracts';
import { dropState } from '../../logic/drops';

type ListedDrop = DropsListData['drops'][number];

/** How many of the drop's goods have been ordered. */
export const orderedCount = (drop: Pick<ListedDrop, 'ordered'>) => Object.values(drop.ordered).reduce((sum, qty) => sum + qty, 0);

/** Current: open, or closed with pickup still to come (the baking days). Upcoming: not open yet. Past: picked up. */
export type DropGroup = 'current' | 'upcoming' | 'past';

export function dropGroup(drop: ListedDrop, today: string): DropGroup {
  const state = dropState(drop, today);
  if (state === 'upcoming') return 'upcoming';
  return state === 'open' || drop.pickupDate >= today ? 'current' : 'past';
}

/** The drop open for orders right now, skipping test drops; the soonest pickup if more than one is open. */
export function openDropId(data: DropsListData | undefined): string | undefined {
  if (!data) return undefined;
  return data.drops
    .filter((drop) => drop.test !== true && dropState(drop, data.today) === 'open')
    .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate))[0]?.dropId;
}

/** The Orders drop filter: every order, orders without a drop, or one drop's ID (ADMIN-ORDERS-02). */
export type DropChoice = 'all' | 'none' | (string & {});

/**
 * The drop filter in the Orders address (`?drop=`). With none, Orders starts on the drop that's open right now, else
 * every order. Picking All orders writes `drop=all`, so it stays cleared until the baker leaves Orders.
 */
export function readDropChoice(params: URLSearchParams, data: DropsListData | undefined): DropChoice {
  return params.get('drop') || openDropId(data) || 'all';
}

/** The `orders.list` drop filter for a choice: undefined for every order, null for orders without a drop. */
export function dropFilterOf(choice: DropChoice): string | null | undefined {
  if (choice === 'all') return undefined;
  return choice === 'none' ? null : choice;
}

/**
 * The drops a new order can belong to: current and upcoming ones, soonest pickup first, plus `keep` (the drop the
 * baker came from) even if it is past.
 */
export function dropChoices(data: DropsListData, keep = ''): ListedDrop[] {
  return data.drops
    .filter((drop) => drop.dropId === keep || dropGroup(drop, data.today) !== 'past')
    .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate) || a.name.localeCompare(b.name));
}
