import { useSearchParams } from 'react-router';
import type { MenuFilter } from './menu';

/** Keeps each section's category and search in the address, so links and Back keep them. */
export function useGoodsFilter(section: 'menu' | 'farmstand'): [MenuFilter, (filter: MenuFilter) => void] {
  const [params, setParams] = useSearchParams();
  const keys = section === 'menu' ? { category: 'category', query: 'q' } : { category: 'standCategory', query: 'standQ' };
  const category = params.get(keys.category);
  const filter: MenuFilter = { ...(category === null ? {} : { categoryId: category }), query: params.get(keys.query) ?? '' };
  const setFilter = (next: MenuFilter) => setParams((current) => {
    const updated = new URLSearchParams(current);
    updated.delete(keys.category);
    updated.delete(keys.query);
    // Older links may still carry tag choices; tags are now part of search.
    updated.delete(section === 'menu' ? 'tag' : 'standTag');
    if (next.categoryId !== undefined) updated.set(keys.category, next.categoryId);
    if (next.query) updated.set(keys.query, next.query);
    return updated;
  }, { replace: true, preventScrollReset: true });
  return [filter, setFilter];
}
