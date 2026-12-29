/** The blog's site menu (NAV-01), shared by the blog build and the blog admin's preview (PREVIEW-01). */
import type { BlogIndex } from '../logic/blogContracts';
import type { StorefrontData } from '../logic/storefrontContracts';
import { farmstandHasPage, sitePages, type MenuLink } from '../siteMenu';
import type { BlogMenu } from './BlogHeader';
import { categoryHref, usedCategories } from './pages';

/** Where a blog page is, for its menu: the front page, a category's page, a post in a category, or a Page. */
export interface BlogPlace {
  front?: boolean;
  category?: string;
  inCategory?: string;
  page?: string;
}

/**
 * The blog's site menu (NAV-01): its categories with posts, then the site's Pages, ending with the blog's Pages that
 * show in the menu (PAGES-01); a Page you're reading is marked instead of Blog. Farmstand shows only when a drop was open
 * as the blog was built; the blog isn't rebuilt when a drop opens or ends, so a stale link at worst lands on the shop.
 */
export function blogMenu(data: StorefrontData, index: BlogIndex, shopUrl: string, place: BlogPlace): BlogMenu {
  const pages = sitePages({
    shopOrigin: shopUrl.replace(/\/$/, ''),
    blog: '/blog/',
    farmstand: farmstandHasPage(data),
    menuPages: index.pages.filter((page) => page.showInMenu),
    ...(place.page === undefined ? { current: { key: 'blog' as const, exact: place.front === true } } : { currentPage: place.page }),
  });
  const categories = usedCategories(index).map((category): MenuLink => {
    const link = { label: category.name, href: categoryHref(category.slug) };
    if (category.slug === place.category) return { ...link, current: 'page' };
    return category.slug === place.inCategory ? { ...link, current: 'true' } : link;
  });
  return { pages, categories };
}
