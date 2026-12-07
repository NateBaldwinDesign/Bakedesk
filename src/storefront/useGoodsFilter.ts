import { useSearchParams } from 'react-router';
import type { MenuFilter } from './menu';

export function useGoodsFilter(section: 'menu' | 'farmstand'): [MenuFilter, (filter: MenuFilter) => void] {
  const [params, setParams] = useSearchParams();
  const keys = section === 'menu'
    ? { category: 'category', tag: 'tag', query: 'q' }
    : { category: 'standCategory', tag: 'standTag', query: 'standQ' };
  const filter = {
    categoryIds: params.getAll(keys.category),
    tagIds: params.getAll(keys.tag),
    query: params.get(keys.query) ?? '',
  };
  const setFilter = (next: MenuFilter) => setParams((current) => {
    const updated = new URLSearchParams(current);
    updated.delete(keys.category);
    updated.delete(keys.tag);
    updated.delete(keys.query);
    next.categoryIds.forEach((id) => updated.append(keys.category, id));
    next.tagIds.forEach((id) => updated.append(keys.tag, id));
    if (next.query) updated.set(keys.query, next.query);
    return updated;
  }, { replace: true, preventScrollReset: true });
  return [filter, setFilter];
}
