/** The Goods views kept in the address, so the phone tabs and the wide-screen side navigation agree (D-043). */
import { GOOD_STATUSES, type GoodKind } from '../../logic/goodsContracts';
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

/** Goods and boxes are listed apart (BOX-01). */
export const GOODS_TYPES = ['goods', 'boxes'] as const;
export type GoodsType = (typeof GOODS_TYPES)[number];
export const GOODS_TYPE_LABELS: Record<GoodsType, string> = { goods: 'Goods', boxes: 'Boxes' };
export const goodsTypeKind = (type: GoodsType): GoodKind => (type === 'boxes' ? 'box' : 'good');

export const readGoodsType = (params: URLSearchParams): GoodsType => (params.get('type') === 'boxes' ? 'boxes' : 'goods');

/** The wide-screen heading, like "Hidden goods" or "All boxes". */
export const goodsTitle = (status: GoodsStatusView, type: GoodsType) =>
  type === 'boxes' ? GOODS_STATUS_TITLES[status].replace('goods', 'boxes') : GOODS_STATUS_TITLES[status];

export function goodsViewParams(status: GoodsStatusView, type: GoodsType): URLSearchParams {
  const params = new URLSearchParams();
  if (type === 'boxes') params.set('type', 'boxes');
  if (status !== 'all') params.set('status', status.toLowerCase());
  return params;
}

export function goodsStatusPath(status: GoodsStatusView, type: GoodsType = 'goods'): string {
  const query = goodsViewParams(status, type).toString();
  return query === '' ? '/admin/goods' : `/admin/goods?${query}`;
}

/** The Recipe tab is for goods; a box has Contents instead. */
export const GOOD_TABS = ['sale', 'recipe', 'contents'] as const;
export type GoodTab = (typeof GOOD_TABS)[number];

export const GOOD_TAB_LABELS: Record<GoodTab, string> = { sale: 'Sale settings', recipe: 'Recipe', contents: 'Contents' };

export const goodTabsFor = (kind: GoodKind): readonly GoodTab[] => (kind === 'box' ? ['sale', 'contents'] : ['sale', 'recipe']);

export function readGoodTab(params: URLSearchParams, kind: GoodKind = 'good'): GoodTab {
  return goodTabsFor(kind).find((tab) => tab === params.get('tab')) ?? 'sale';
}

/** The same address with the tab set, keeping the good's `?id=` (D-136). */
export function goodTabPath({ pathname, search }: { pathname: string; search: string }, tab: GoodTab): string {
  const params = new URLSearchParams(search);
  if (tab === 'sale') params.delete('tab');
  else params.set('tab', tab);
  const query = params.toString();
  return query === '' ? pathname : `${pathname}?${query}`;
}
