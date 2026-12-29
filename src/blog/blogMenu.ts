/** The blog's menu (NAV-03), shared by the blog build and the blog admin's preview (PREVIEW-01). */
import type { BlogIndex } from '../logic/blogContracts';
import type { MenuLink } from '../siteMenu';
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
 * The blog's menu goes page to page, for readers anywhere (NAV-03, D-259): Home, each category with posts, then the
 * blog's Pages that show in the menu, such as Our story (PAGES-01). The page you're on is marked, and a post marks its
 * category. No shop links: the farmstand and drops are only in the footer.
 */
export function blogMenu(index: BlogIndex, place: BlogPlace): BlogMenu {
  const mark = (link: MenuLink, here: boolean, inside = false): MenuLink =>
    here ? { ...link, current: 'page' } : inside ? { ...link, current: 'true' } : link;
  const home = mark({ label: 'Home', href: '/blog/' }, place.front === true);
  const categories = usedCategories(index).map((category) =>
    mark({ label: category.name, href: categoryHref(category.slug) }, category.slug === place.category, category.slug === place.inCategory),
  );
  const pages = index.pages.filter((page) => page.showInMenu).map((page) => mark({ label: page.title, href: `/blog/${page.slug}/` }, page.slug === place.page));
  return { pages: [home, ...categories, ...pages] };
}
