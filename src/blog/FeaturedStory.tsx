/**
 * The Featured story on the blog's front page (BLOG-27): one post shown large, photo beside the words from a tablet up
 * and stacked on a phone. It looks like a post card (BLOG-25), just bigger, and the whole card is one link.
 */
import { AspectRatio, Box, Card, Group, Image, Stack, Text, Title } from '@mantine/core';
import { IconArrowRight } from '@tabler/icons-react';
import type { PostSummary } from '../logic/blogContracts';
import { postDay, PostDate, postHref } from '../storefront/PostCard';
import classes from '../storefront/Storefront.module.css';
import blog from './Blog.module.css';

export function FeaturedPost({ post, categoryName }: { post: PostSummary; categoryName: string }) {
  const words = post.excerpt || post.summary;
  return (
    <Card component="a" href={postHref(post.slug)} padding={0} className={`${classes.postCard} ${blog.featuredCard}`}>
      {post.coverUrl && (
        <AspectRatio ratio={3 / 2} className={classes.postPhoto}>
          <Image src={post.coverUrl} alt={post.coverAlt} loading="lazy" />
        </AspectRatio>
      )}
      <Stack gap="sm" justify="center">
        <Group gap="xs" wrap="wrap">
          {categoryName && (
            <Text size="sm" fw={600} className={`${blog.postCategory} ${classes.wrap}`}>
              {categoryName}
            </Text>
          )}
          <PostDate day={postDay(post)} />
        </Group>
        <Title order={3} size="h2" className={classes.wrap}>
          {post.title}
        </Title>
        {words && (
          <Text size="lg" lineClamp={5} className={classes.wrap}>
            {words}
          </Text>
        )}
        <Box>
          {/* The whole card is the link, so this only looks like one; screen readers already hear the title. */}
          <Text component="span" fw={700} className={classes.postMore} aria-hidden>
            Read more
            <IconArrowRight size={18} stroke={2} className={classes.postMoreArrow} />
          </Text>
        </Box>
      </Stack>
    </Card>
  );
}
