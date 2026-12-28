/**
 * The blog's front page, built into plain HTML when the site deploys (BLOG-01, D-227). Readers get no JavaScript,
 * so nothing here may depend on clicks or effects: links are plain links. The header, hero and footer are the
 * shop's own, so the blog looks like the same site.
 */
import { Anchor, Group, Stack, Text, Title } from '@mantine/core';
import { ShopBrand, brandOf } from '../components/ShopBrand';
import type { StorefrontData } from '../logic/storefrontContracts';
import { StoreHero } from '../storefront/StoreHero';
import classes from '../storefront/Storefront.module.css';

export interface BlogHomeProps {
  data: StorefrontData;
  /** The shop's address, for the header and footer links (`site.config.json` `shopOrigin`). */
  shopUrl: string;
  /** The year for the footer, passed in so the page renders the same way every time. */
  year: number;
}

export function BlogHome({ data, shopUrl, year }: BlogHomeProps) {
  const { shop } = data;
  return (
    <>
      <header className={classes.header}>
        <Group className={classes.headerInner} gap="md" wrap="nowrap" justify="space-between">
          <Anchor href="/blog/" underline="never" c="inherit" miw={0}>
            <ShopBrand name={shop.name} look={brandOf(shop)} />
          </Anchor>
          <Anchor href={shopUrl} fw={600}>
            Shop
          </Anchor>
        </Group>
      </header>
      <main>
        <StoreHero shop={shop} ordering={data.ordering} facts={false} />
        <div className={classes.band}>
          <div className={classes.inner}>
            <Stack gap="md" className={classes.readable}>
              <Title order={2}>From the farm</Title>
              <Text>Stories, recipes and homesteading notes are on their way. Check back soon.</Text>
            </Stack>
          </div>
        </div>
      </main>
      <footer className={classes.band} data-raised="">
        <div className={classes.inner}>
          <Group justify="space-between" wrap="nowrap">
            <Text size="sm" c="dimmed" className={classes.wrap}>
              © {year} {shop.name}
            </Text>
            <Anchor href={shopUrl} size="sm">
              Visit the shop
            </Anchor>
          </Group>
        </div>
      </footer>
    </>
  );
}
