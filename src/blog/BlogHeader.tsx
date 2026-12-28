import { Anchor } from '@mantine/core';
import { brandOf } from '../components/ShopBrand';
import type { StorefrontData } from '../logic/storefrontContracts';
import { StoreHeader } from '../storefront/StoreHeader';

/** What the blog header needs; it is also written into the page so the browser can bring the header to life. */
export interface BlogHeaderProps {
  shop: StorefrontData['shop'];
  shopUrl: string;
}

export const BLOG_HEADER_ID = 'blog-header';
export const BLOG_HEADER_DATA_ID = 'blog-header-data';

/** The shop's own header, with its Dark mode and High contrast switches, plus a link back to the shop. */
export function BlogHeader({ shop, shopUrl }: BlogHeaderProps) {
  return (
    <StoreHeader
      name={shop.name}
      links={[]}
      homeHref="/blog/"
      actions={
        <Anchor href={shopUrl} fw={600}>
          Shop
        </Anchor>
      }
      {...brandOf(shop)}
    />
  );
}
