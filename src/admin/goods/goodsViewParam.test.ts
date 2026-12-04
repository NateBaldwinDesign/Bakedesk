import { describe, expect, it } from 'vitest';
import { goodTabPath, goodsStatusPath, readGoodTab, readGoodsStatus } from './goodsViewParam';

describe('the Goods views in the address', () => {
  it('reads the status list, case-insensitively, and falls back to All', () => {
    expect(readGoodsStatus(new URLSearchParams('status=hidden'))).toBe('Hidden');
    expect(readGoodsStatus(new URLSearchParams('status=Archived'))).toBe('Archived');
    expect(readGoodsStatus(new URLSearchParams('status=nope'))).toBe('all');
    expect(readGoodsStatus(new URLSearchParams(''))).toBe('all');
    expect(goodsStatusPath('Active')).toBe('/admin/goods?status=active');
    expect(goodsStatusPath('all')).toBe('/admin/goods');
  });

  it('reads the editor tab and falls back to Sale settings (Overview is gone)', () => {
    expect(readGoodTab(new URLSearchParams('tab=sale'))).toBe('sale');
    expect(readGoodTab(new URLSearchParams('tab=recipe'))).toBe('recipe');
    expect(readGoodTab(new URLSearchParams('tab=other'))).toBe('sale');
    expect(readGoodTab(new URLSearchParams('tab=overview'))).toBe('sale');
    expect(goodTabPath({ pathname: '/admin/good', search: '?id=g1' }, 'recipe')).toBe('/admin/good?id=g1&tab=recipe');
    expect(goodTabPath({ pathname: '/admin/good', search: '?id=g1&tab=recipe' }, 'sale')).toBe('/admin/good?id=g1');
    expect(goodTabPath({ pathname: '/admin/goods/new', search: '' }, 'sale')).toBe('/admin/goods/new');
  });
});
