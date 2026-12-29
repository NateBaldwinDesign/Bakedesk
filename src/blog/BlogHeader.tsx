import { z } from 'zod';
import { brandOf } from '../components/ShopBrand';
import type { StorefrontData } from '../logic/storefrontContracts';
import { StoreHeader } from '../storefront/StoreHeader';

const menuLinkSchema = z.object({
  label: z.string(),
  href: z.string(),
  current: z.enum(['page', 'true']).optional(),
});

/** The blog's menu (NAV-03), worked out when the blog is built: Home, its categories, then its menu Pages. */
export const blogMenuSchema = z.object({
  pages: z.array(menuLinkSchema),
});

export type BlogMenu = z.infer<typeof blogMenuSchema>;

/** What the blog header needs; it is also written into the page so the browser can bring the header to life. */
export interface BlogHeaderProps {
  shop: StorefrontData['shop'];
  menu: BlogMenu;
}

export const BLOG_HEADER_ID = 'blog-header';
export const BLOG_HEADER_DATA_ID = 'blog-header-data';

/** The shop's own header, with its Dark mode and High contrast switches and the blog's page-to-page menu (NAV-03). */
export function BlogHeader({ shop, menu }: BlogHeaderProps) {
  return <StoreHeader name={shop.name} links={[]} pages={menu.pages} homeHref="/blog/" {...brandOf(shop)} />;
}
