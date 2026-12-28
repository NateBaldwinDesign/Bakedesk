/**
 * A blog post as a card: cover photo, date, title and summary, all one link to the post (BLOG-03). Used by the blog's
 * pages and by the landing page's "From the blog" section, so both look the same. With no summary from the baker it
 * shows the first lines of the post, and it ends with a "Read more" that looks like a button (BLOG-17).
 */
import { AspectRatio, Button, Card, Image, Stack, Text, Title } from '@mantine/core';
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
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_FORMAT = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });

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

export function PostCard({ post, headingOrder = 3 }: { post: PostCardPost; headingOrder?: 2 | 3 }) {
  const words = post.excerpt || post.summary || '';
  return (
    <Card component="a" href={postHref(post.slug)} withBorder radius="lg" className={`${classes.goodButton} ${classes.goodCard}`}>
      {post.coverUrl && (
        <Card.Section>
          <AspectRatio ratio={3 / 2}>
            <Image src={post.coverUrl} alt={post.coverAlt} loading="lazy" />
          </AspectRatio>
        </Card.Section>
      )}
      <Stack gap="xs" mt={post.coverUrl ? 'md' : 0} flex={1}>
        <PostDate day={postDay(post)} />
        <Title order={headingOrder} size="h3" className={classes.wrap}>
          {post.title}
        </Title>
        {words && (
          <Text lineClamp={3} className={classes.wrap}>
            {words}
          </Text>
        )}
      </Stack>
      {/* The whole card is the link, so this only looks like a button; screen readers already hear the title. */}
      <Button component="span" variant="light" size="compact-sm" mt="md" className={classes.readMore} aria-hidden>
        Read more
      </Button>
    </Card>
  );
}
