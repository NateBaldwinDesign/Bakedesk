import { z } from 'zod';
import { brandOf } from '../components/ShopBrand';
import type { StorefrontData } from '../logic/storefrontContracts';
import { StoreHeader } from '../storefront/StoreHeader';

const menuLinkSchema = z.object({
  label: z.string(),
  href: z.string(),
  current: z.enum(['page', 'true']).optional(),
});

/** The blog's site menu (NAV-01), worked out when the blog is built: its categories, then the site's Pages. */
export const blogMenuSchema = z.object({
  pages: z.array(menuLinkSchema),
  categories: z.array(menuLinkSchema),
});

export type BlogMenu = z.infer<typeof blogMenuSchema>;

/** What the blog header needs; it is also written into the page so the browser can bring the header to life. */
export interface BlogHeaderProps {
  shop: StorefrontData['shop'];
  menu: BlogMenu;
}

export const BLOG_HEADER_ID = 'blog-header';
export const BLOG_HEADER_DATA_ID = 'blog-header-data';

/** The shop's own header, with its Dark mode and High contrast switches and the site menu: categories, then Shop. */
export function BlogHeader({ shop, menu }: BlogHeaderProps) {
  return (
    <StoreHeader
      name={shop.name}
      links={[]}
      pages={menu.pages}
      groups={[{ title: 'Categories', links: menu.categories }]}
      pagesFirst={false}
      homeHref="/blog/"
      {...brandOf(shop)}
    />
  );
}
