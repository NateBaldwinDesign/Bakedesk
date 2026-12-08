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

/** Goods, boxes and add-ons are listed apart (BOX-01, ADDON-01). */
export const GOODS_TYPES = ['goods', 'boxes', 'addons'] as const;
export type GoodsType = (typeof GOODS_TYPES)[number];
export const GOODS_TYPE_LABELS: Record<GoodsType, string> = { goods: 'Goods', boxes: 'Boxes', addons: 'Add-ons' };
const TYPE_KIND: Record<GoodsType, GoodKind> = { goods: 'good', boxes: 'box', addons: 'addon' };
export const goodsTypeKind = (type: GoodsType): GoodKind => TYPE_KIND[type];
export const kindGoodsType = (kind: GoodKind): GoodsType => GOODS_TYPES.find((type) => TYPE_KIND[type] === kind) ?? 'goods';

export const readGoodsType = (params: URLSearchParams): GoodsType =>
  GOODS_TYPES.find((type) => type !== 'goods' && type === params.get('type')) ?? 'goods';

/** The wide-screen heading, like "Hidden goods", "All boxes" or "Active add-ons". */
export const goodsTitle = (status: GoodsStatusView, type: GoodsType) =>
  type === 'goods' ? GOODS_STATUS_TITLES[status] : GOODS_STATUS_TITLES[status].replace('goods', GOODS_TYPE_LABELS[type].toLowerCase());

export function goodsViewParams(status: GoodsStatusView, type: GoodsType): URLSearchParams {
  const params = new URLSearchParams();
  if (type !== 'goods') params.set('type', type);
  if (status !== 'all') params.set('status', status.toLowerCase());
  return params;
}

export function goodsStatusPath(status: GoodsStatusView, type: GoodsType = 'goods'): string {
  const query = goodsViewParams(status, type).toString();
  return query === '' ? '/admin/goods' : `/admin/goods?${query}`;
}

/** The Recipe tab is for goods; a box has Contents instead; an add-on has only its sale settings. */
export const GOOD_TABS = ['sale', 'recipe', 'contents'] as const;
export type GoodTab = (typeof GOOD_TABS)[number];

export const GOOD_TAB_LABELS: Record<GoodTab, string> = { sale: 'Sale settings', recipe: 'Recipe', contents: 'Contents' };

export function goodTabsFor(kind: GoodKind): readonly GoodTab[] {
  switch (kind) {
    case 'box':
      return ['sale', 'contents'];
    case 'addon':
      return ['sale'];
    case 'good':
      return ['sale', 'recipe'];
  }
}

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
