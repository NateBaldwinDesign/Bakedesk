/** The blog admin's first page: every post, newest change first (BLOG-05). */
import { Alert, Badge, Button, Card, Group, Stack, Text, Title } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { Link } from 'react-router';
import { BakeryLoader } from '../components/BakeryLoader';
import { shortDate } from '../components/dates/formatDate';
import type { BlogListData } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { blogAdminPaths, blogErrorText, useBlog } from './blogAdminApi';

const wrap = { overflowWrap: 'anywhere' } as const;

function PostCard({ post, category }: { post: BlogListData['posts'][number]; category: string }) {
  const published = post.status === 'published';
  return (
    <Card component={Link} to={blogAdminPaths.post(post.postId)} aria-label={post.title}>
      <Stack gap={4}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>
            {post.title}
          </Text>
          <Badge color={published ? STATUS_COLOR.success : 'neutral'} variant={published ? 'light' : 'outline'}>
            {published ? 'Published' : 'Draft'}
          </Badge>
        </Group>
        <Text size="sm" c="dimmed" style={wrap}>
          {[category, published && post.publishedAt ? `Published ${shortDate(post.publishedAt.slice(0, 10))}` : `Changed ${shortDate(post.updatedAt.slice(0, 10))}`]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Stack>
    </Card>
  );
}

export function PostsScreen() {
  const { shopId } = useBlogAdminContext();
  const blog = useBlog(shopId);
  let body;
  if (blog.isPending) {
    body = <BakeryLoader name="Loading your posts" />;
  } else if (blog.isError && !blog.data) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your posts">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{blogErrorText(blog.error)}</Text>
          <Button variant="light" onClick={() => void blog.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (blog.data.posts.length === 0) {
    body = <Text c="dimmed">No posts yet. Tap Write a post to start your first one. It stays a draft until you publish it.</Text>;
  } else {
    const names = new Map(blog.data.categories.map((category) => [category.blogCategoryId, category.name]));
    body = (
      <Stack gap="sm">
        {blog.data.posts.map((post) => (
          <PostCard key={post.postId} post={post} category={names.get(post.blogCategoryId) ?? ''} />
        ))}
      </Stack>
    );
  }
  return (
    <Stack gap="section">
      <Stack gap="md">
        <Title order={1}>Posts</Title>
        <Group gap="sm">
          <Button component={Link} to={blogAdminPaths.newPost} leftSection={<IconPlus aria-hidden size={18} />}>
            Write a post
          </Button>
          <Button component={Link} to={blogAdminPaths.categories} variant="default">
            Categories
          </Button>
        </Group>
      </Stack>
      {body}
    </Stack>
  );
}
