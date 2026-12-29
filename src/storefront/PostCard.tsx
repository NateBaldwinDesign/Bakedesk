/**
 * A blog post as a card: cover photo, date, title and summary, all one link to the post (BLOG-03). Used by the blog's
 * pages and by the landing page's "From the blog" section, so both look the same. With no summary from the baker it
 * shows the first lines of the post, and it ends with a "Read more" (BLOG-17). The card is quiet (no fill, border or
 * shadow) and "Read more" is an accent link with an arrow, so a post never looks like a good to order (BLOG-25). Where
 * posts from different categories sit together, the card names its category beside the date in quiet words (BLOG-29).
 */
import { AspectRatio, Card, Group, Image, Stack, Text, Title, VisuallyHidden } from '@mantine/core';
import { IconArrowRight } from '@tabler/icons-react';
import { NEW_TAB } from '../components/NewTabMark';
import classes from './Storefront.module.css';

export interface PostCardPost {
  slug: string;
  title: string;
  excerpt: string;
  /** The first lines of the post, when the blog's copy has them (BLOG-17). */
  summary?: string;
  coverUrl: string;
  coverAlt: string;
  publishedOn: string;
  publishedAt?: string;
  /** The post's category name, shown beside the date; left out where every card shares one category (BLOG-29). */
  categoryName?: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'long',
  timeZone: 'UTC',
});

/** The post's day, YYYY-MM-DD: the shop-time day, else the day in its saved time; blank when neither is usable. */
export function postDay(post: Pick<PostCardPost, 'publishedOn' | 'publishedAt'>): string {
  const day = post.publishedOn || (post.publishedAt ?? '').slice(0, 10);
  return DAY.test(day) ? day : '';
}

/** "December 28, 2026" for a YYYY-MM-DD day. */
export const dayLabel = (day: string) => DAY_FORMAT.format(new Date(`${day}T00:00:00Z`));

/** The post's address on the site. */
export const postHref = (slug: string) => `/blog/${slug}/`;

export function PostDate({ day }: { day: string }) {
  return day ? (
    <Text size="sm" c="dimmed" component="time" dateTime={day}>
      {dayLabel(day)}
    </Text>
  ) : null;
}

/** The category in quiet words, then the date. Plain text, not a link or pill: the whole card is already one link. */
export function PostMeta({ post }: { post: Pick<PostCardPost, 'publishedOn' | 'publishedAt' | 'categoryName'> }) {
  const day = postDay(post);
  if (!post.categoryName) return <PostDate day={day} />;
  return (
    <Group gap="xs" wrap="wrap">
      <Text size="sm" fw={600} className={`${classes.postCategory} ${classes.wrap}`}>
        {post.categoryName}
      </Text>
      <PostDate day={day} />
    </Group>
  );
}

export function PostCard({ post, headingOrder = 3, newTab = false }: { post: PostCardPost; headingOrder?: 2 | 3; newTab?: boolean }) {
  const words = post.excerpt || post.summary || '';
  return (
    <Card component="a" href={postHref(post.slug)} padding={0} className={classes.postCard} {...(newTab ? NEW_TAB : {})}>
      {post.coverUrl && (
        <AspectRatio ratio={3 / 2} className={classes.postPhoto}>
          <Image src={post.coverUrl} alt={post.coverAlt} loading="lazy" />
        </AspectRatio>
      )}
      <Stack gap="xs" mt={post.coverUrl ? 'md' : 0} flex={1}>
        <PostMeta post={post} />
        <Title order={headingOrder} size="h3" className={classes.wrap}>
          {post.title}
        </Title>
        {words && (
          <Text lineClamp={3} className={classes.wrap}>
            {words}
          </Text>
        )}
      </Stack>
      {/* The whole card is the link, so this only looks like one; screen readers already hear the title. */}
      <Text component="span" fw={700} mt="md" className={classes.postMore} aria-hidden>
        Read more
        <IconArrowRight size={18} stroke={2} className={classes.postMoreArrow} />
      </Text>
      {newTab && <VisuallyHidden>(opens in a new tab)</VisuallyHidden>}
    </Card>
  );
}
