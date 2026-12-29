/**
 * A blog category's heading and its card on the blog's front page (BLOG-17). Built into plain HTML like the rest of the
 * blog, so the icons are drawn here directly rather than loaded later as on the storefront.
 */
import { Anchor, AspectRatio, Box, Breadcrumbs, Card, Image, Stack, Text, Title } from '@mantine/core';
import type { PublicBlogCategory } from '../logic/blogContracts';
import type { ShopTheme } from '../logic/contracts';
import { Band } from '../storefront/Band';
import HeroArcIcons from '../storefront/HeroArcIcons';
import classes from '../storefront/Storefront.module.css';
import { schemeVariables } from '../theme/shopTheme';
import blog from './Blog.module.css';

export const categoryHref = (slug: string) => `/blog/category/${slug}/`;

/** "1 post", "4 posts". */
export const postCountLabel = (count: number) => `${count} ${count === 1 ? 'post' : 'posts'}`;

/** The category's icons in an arc: on the right on wide screens, faint behind the words on phones. Decoration only. */
function CategoryArc({ icons }: { icons: PublicBlogCategory['icons'] }) {
  if (icons.length === 0) return null;
  return (
    <div className={`${classes.decor} ${classes.heroArc} ${blog.categoryArc}`} data-count={icons.length} aria-hidden>
      <HeroArcIcons icons={icons} />
    </div>
  );
}

/**
 * The category page's heading: a way back to the blog, the name larger than a post's title, its invitation (BLOG-28),
 * its description and how many posts it has. On the dark accent it uses the shop's dark-mode colors whatever mode the reader picked.
 */
export function CategoryHeading({ category, count, theme }: { category: PublicBlogCategory; count: number; theme: ShopTheme }) {
  const darkAccent = category.headingStyle === 'darkAccent';
  return (
    <Band component="header" categoryHeading darkAccent={darkAccent} style={darkAccent ? schemeVariables(theme, 'dark') : undefined}>
      <div className={blog.categoryHead}>
        <CategoryArc icons={category.icons} />
        <Stack gap="md" className={blog.categoryWords}>
          <nav aria-label="Breadcrumb">
            <Breadcrumbs separator="›" separatorMargin={6}>
              <Anchor href="/blog/" size="sm">
                Blog
              </Anchor>
              <Text size="sm" component="span" aria-current="page" className={classes.wrap}>
                {category.name}
              </Text>
            </Breadcrumbs>
          </nav>
          <Title order={1} className={`${classes.display} ${classes.heroTitle} ${classes.wrap}`}>
            {category.name}
          </Title>
          {category.invitation && (
            <Text size="lg" fw={500} className={`${blog.invitation} ${classes.wrap}`}>
              {category.invitation}
            </Text>
          )}
          {category.description && (
            <Text size="lg" className={`${classes.lead} ${classes.wrap}`}>
              {category.description}
            </Text>
          )}
          <Text size="sm" c="dimmed">
            {postCountLabel(count)}
          </Text>
        </Stack>
      </div>
    </Band>
  );
}

/** The picture at the top of a category card: its cover photo, else its icons on a soft accent tint, else nothing. */
function CategoryPicture({ category }: { category: PublicBlogCategory }) {
  if (category.coverUrl) {
    return (
      <Card.Section>
        <AspectRatio ratio={3 / 2}>
          <Image src={category.coverUrl} alt="" loading="lazy" />
        </AspectRatio>
      </Card.Section>
    );
  }
  if (category.icons.length === 0) return null;
  return (
    <Card.Section>
      <AspectRatio ratio={3 / 2}>
        <Box className={blog.categoryIcons} aria-hidden>
          <HeroArcIcons icons={category.icons} />
        </Box>
      </AspectRatio>
    </Card.Section>
  );
}

/** One category on the blog's front page, all one link to its page. */
export function CategoryCard({ category, count }: { category: PublicBlogCategory; count: number }) {
  const picture = category.coverUrl !== '' || category.icons.length > 0;
  return (
    <Card component="a" href={categoryHref(category.slug)} withBorder radius="lg" className={`${classes.goodButton} ${classes.goodCard}`}>
      <CategoryPicture category={category} />
      <Stack gap="xs" mt={picture ? 'md' : 0}>
        <Title order={3} className={classes.wrap}>
          {category.name}
        </Title>
        {category.invitation && (
          <Text size="sm" lineClamp={2} className={`${blog.invitation} ${classes.wrap}`}>
            {category.invitation}
          </Text>
        )}
        {category.description && (
          <Text lineClamp={2} className={classes.wrap}>
            {category.description}
          </Text>
        )}
        <Text size="sm" c="dimmed">
          {postCountLabel(count)}
        </Text>
      </Stack>
    </Card>
  );
}
