/**
 * The blog's pages below the header, built into plain HTML when the site deploys (BLOG-01, BLOG-03, D-227, D-230).
 * No JavaScript runs here, so nothing may depend on clicks or effects: links are plain links. The hero, bands, cards
 * and footer are the shop's own, so the blog looks like the same site. The header is separate (`BlogHeader`, D-228).
 */
import { Anchor, AspectRatio, Box, Group, Image, Stack, Text, Title, Typography } from '@mantine/core';
import type { ReactNode } from 'react';
import type { BlogIndex, PostSummary } from '../logic/blogContracts';
import type { StorefrontData } from '../logic/storefrontContracts';
import { PostCard, PostDate, postDay } from '../storefront/PostCard';
import { Band } from '../storefront/Band';
import { StoreHero } from '../storefront/StoreHero';
import classes from '../storefront/Storefront.module.css';
import blog from './Blog.module.css';

/** What every blog page knows about the site. */
export interface BlogSiteProps {
  data: StorefrontData;
  /** The shop's address, for the footer link (`site.config.json` `shopOrigin`). */
  shopUrl: string;
  /** The year for the footer, passed in so a page renders the same way every time. */
  year: number;
  /** True when the shop has About words, so the author page exists. */
  hasAbout: boolean;
}

export const BLOG_ABOUT_PATH = '/blog/about/';
export const categoryHref = (slug: string) => `/blog/category/${slug}/`;

/** Stands in for the post's cleaned HTML until the build puts it in (no `dangerouslySetInnerHTML`, D-230). */
export const POST_BODY_MARKER = 'BAKEDESK-POST-BODY-GOES-HERE';

function BlogFooter({ data, shopUrl, year, hasAbout }: BlogSiteProps) {
  return (
    <Band component="footer" raised>
      <Group justify="space-between" wrap="wrap" gap="sm">
        <Text size="sm" c="dimmed" className={classes.wrap}>
          © {year} {data.shop.name}
        </Text>
        <Group gap="lg">
          <Anchor href="/blog/" size="sm">
            Blog
          </Anchor>
          {hasAbout && (
            <Anchor href={BLOG_ABOUT_PATH} size="sm">
              About
            </Anchor>
          )}
          <Anchor href={shopUrl} size="sm">
            Visit the shop
          </Anchor>
        </Group>
      </Group>
    </Band>
  );
}

function BlogPage({ site, children }: { site: BlogSiteProps; children: ReactNode }) {
  return (
    <>
      <main>{children}</main>
      <BlogFooter {...site} />
    </>
  );
}

/** Links to each category that has posts; the current one is marked. */
function CategoryLinks({ categories, current }: { categories: BlogIndex['categories']; current?: string }) {
  if (categories.length === 0) return null;
  return (
    <nav aria-label="Categories" className={blog.categories}>
      <a href="/blog/" className={blog.categoryLink} aria-current={current === undefined ? 'page' : undefined}>
        All posts
      </a>
      {categories.map((category) => (
        <a
          key={category.slug}
          href={categoryHref(category.slug)}
          className={blog.categoryLink}
          aria-current={current === category.slug ? 'page' : undefined}
        >
          {category.name}
        </a>
      ))}
    </nav>
  );
}

function PostGrid({ posts }: { posts: readonly PostSummary[] }) {
  return (
    <Box className={classes.goodGrid}>
      {posts.map((post) => (
        <PostCard key={post.slug} post={post} />
      ))}
    </Box>
  );
}

/** Categories readers can open: only those with at least one post, so no page is empty. */
export const usedCategories = (index: BlogIndex) =>
  index.categories.filter((category) => index.posts.some((post) => post.categorySlug === category.slug));

export function BlogHome({ site, index }: { site: BlogSiteProps; index: BlogIndex }) {
  const { data } = site;
  return (
    <BlogPage site={site}>
      <StoreHero shop={data.shop} ordering={data.ordering} facts={false} />
      <Band separator>
        <Stack gap="lg">
          <Title order={2}>From the farm</Title>
          {index.posts.length === 0 ? (
            <Text className={classes.readable}>Stories, recipes and homesteading notes are on their way. Check back soon.</Text>
          ) : (
            <>
              <CategoryLinks categories={usedCategories(index)} />
              <PostGrid posts={index.posts} />
            </>
          )}
        </Stack>
      </Band>
    </BlogPage>
  );
}

export function BlogCategoryPage({ site, index, slug }: { site: BlogSiteProps; index: BlogIndex; slug: string }) {
  const category = index.categories.find((item) => item.slug === slug);
  const posts = index.posts.filter((post) => post.categorySlug === slug);
  return (
    <BlogPage site={site}>
      <Band>
        <Stack gap="lg">
          <Stack gap="xs" className={classes.readable}>
            <Title order={1} className={classes.wrap}>
              {category?.name ?? 'Posts'}
            </Title>
            {category?.description && <Text size="lg">{category.description}</Text>}
          </Stack>
          <CategoryLinks categories={usedCategories(index)} current={slug} />
          <PostGrid posts={posts} />
        </Stack>
      </Band>
    </BlogPage>
  );
}

export function BlogPostPage({ site, index, post }: { site: BlogSiteProps; index: BlogIndex; post: PostSummary }) {
  const category = index.categories.find((item) => item.slug === post.categorySlug);
  return (
    <BlogPage site={site}>
      <Band>
        <Stack component="article" gap="lg" className={classes.readable} mx="auto">
          <Stack gap="xs">
            {category && (
              <Anchor href={categoryHref(category.slug)} fw={600}>
                {category.name}
              </Anchor>
            )}
            <Title order={1} className={classes.wrap}>
              {post.title}
            </Title>
            <PostDate day={postDay(post)} />
          </Stack>
          {post.coverUrl && (
            <AspectRatio ratio={3 / 2}>
              <Image src={post.coverUrl} alt={post.coverAlt} radius="lg" />
            </AspectRatio>
          )}
          <Typography>
            <div className={blog.postBody} data-post-body="">
              {POST_BODY_MARKER}
            </div>
          </Typography>
          {site.hasAbout && (
            <Text>
              Written by {site.data.shop.name}. <Anchor href={BLOG_ABOUT_PATH}>About us</Anchor>
            </Text>
          )}
          <Anchor href="/blog/">More from the blog</Anchor>
        </Stack>
      </Band>
    </BlogPage>
  );
}

export function BlogAboutPage({ site }: { site: BlogSiteProps }) {
  const { shop } = site.data;
  return (
    <BlogPage site={site}>
      <Band>
        <Stack gap="lg" className={classes.readable} mx="auto">
          <Title order={1} className={classes.wrap}>
            About {shop.name}
          </Title>
          {shop.aboutImageUrl && <Image src={shop.aboutImageUrl} alt="" radius="lg" />}
          <Text size="lg" className={`${classes.prose} ${classes.wrap}`}>
            {shop.aboutText}
          </Text>
          <Group gap="lg">
            <Anchor href="/blog/">Read the blog</Anchor>
            <Anchor href={site.shopUrl}>Visit the shop</Anchor>
          </Group>
        </Stack>
      </Band>
    </BlogPage>
  );
}
