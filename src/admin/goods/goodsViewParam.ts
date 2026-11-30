/** The Goods views kept in the address, so the phone tabs and the wide-screen side navigation agree (D-043). */
import { GOOD_STATUSES } from '../../logic/goodsContracts';
import type { GoodsFilter } from './goodForm';

export type GoodsStatusView = GoodsFilter['status'];
export const GOODS_STATUS_VIEWS: readonly GoodsStatusView[] = ['all', ...GOOD_STATUSES];

export const GOODS_STATUS_LABELS: Record<GoodsStatusView, string> = {
  all: 'All',
  Active: 'Active',
  Hidden: 'Hidden',
  Archived: 'Archived',
};

/** The Goods heading on wide screens, where the side navigation replaces the segment tabs. */
export const GOODS_STATUS_TITLES: Record<GoodsStatusView, string> = {
  all: 'All goods',
  Active: 'Active goods',
  Hidden: 'Hidden goods',
  Archived: 'Archived goods',
};

export function readGoodsStatus(params: URLSearchParams): GoodsStatusView {
  const status = params.get('status')?.toLowerCase();
  return GOOD_STATUSES.find((known) => known.toLowerCase() === status) ?? 'all';
}

export const goodsStatusPath = (status: GoodsStatusView) =>
  status === 'all' ? '/admin/goods' : `/admin/goods?status=${status.toLowerCase()}`;

export const GOOD_TABS = ['overview', 'sale', 'recipe'] as const;
export type GoodTab = (typeof GOOD_TABS)[number];

export const GOOD_TAB_LABELS: Record<GoodTab, string> = { overview: 'Overview', sale: 'Sale settings', recipe: 'Recipe' };

export function readGoodTab(params: URLSearchParams): GoodTab {
  return GOOD_TABS.find((tab) => tab === params.get('tab')) ?? 'overview';
}

export const goodTabPath = (pathname: string, tab: GoodTab) => (tab === 'overview' ? pathname : `${pathname}?tab=${tab}`);
