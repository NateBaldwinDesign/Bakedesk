/** Addresses and choices for one drop's page (NAV-DROPS-01). */
import type { DropsListData } from '../../logic/dropContracts';
import { dropState } from '../../logic/drops';
import { adminPaths } from '../../logic/siteLinks';

export const DROP_TABS = ['orders', 'bake', 'details'] as const;
export type DropTab = (typeof DROP_TABS)[number];

export const DROP_TAB_LABELS: Record<DropTab, string> = {
  orders: 'Orders',
  bake: 'Bake & print',
  details: 'Details',
};

type ListedDrop = DropsListData['drops'][number];

/** How many of the drop's goods have been ordered. */
export const orderedCount = (drop: Pick<ListedDrop, 'ordered'>) => Object.values(drop.ordered).reduce((sum, qty) => sum + qty, 0);

/** The tab a drop opens on: Details for an upcoming drop nobody has ordered from yet, otherwise Orders. */
export function defaultDropTab(drop: ListedDrop, today: string): DropTab {
  return dropState(drop, today) === 'upcoming' && orderedCount(drop) === 0 ? 'details' : 'orders';
}

/** The tab named in the address, or the drop's default. */
export function readDropTab(params: URLSearchParams, drop: ListedDrop, today: string): DropTab {
  const tab = params.get('tab');
  return DROP_TABS.find((known) => known === tab) ?? defaultDropTab(drop, today);
}

export const dropTabPath = (dropId: string, tab: DropTab) => `${adminPaths.drop(dropId)}&tab=${tab}`;

/** Current: open, or closed with pickup still to come (the baking days). Upcoming: not open yet. Past: picked up. */
export type DropGroup = 'current' | 'upcoming' | 'past';

export function dropGroup(drop: ListedDrop, today: string): DropGroup {
  const state = dropState(drop, today);
  if (state === 'upcoming') return 'upcoming';
  return state === 'open' || drop.pickupDate >= today ? 'current' : 'past';
}

/**
 * Where the admin opens: the open drop, else the soonest drop still to be picked up, else the Drops list. Test drops
 * are skipped.
 */
export function landingPath(data: DropsListData | undefined): string {
  if (!data) return '/admin/drops';
  const live = data.drops.filter((drop) => drop.test !== true);
  const open = live.find((drop) => dropState(drop, data.today) === 'open');
  const next = live
    .filter((drop) => drop.pickupDate >= data.today)
    .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate) || a.opensOn.localeCompare(b.opensOn))[0];
  const drop = open ?? next;
  return drop ? adminPaths.drop(drop.dropId) : '/admin/drops';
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
