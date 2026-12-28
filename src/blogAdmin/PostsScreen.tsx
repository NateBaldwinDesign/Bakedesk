/** The blog admin's first page: every post, newest change first (BLOG-05). */
import { Alert, Badge, Button, Card, Group, Stack, Text, Title } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { IconPlus, IconRefresh } from '@tabler/icons-react';
import { Link } from 'react-router';
import { BakeryLoader } from '../components/BakeryLoader';
import { useOnline } from '../components/OfflineBanner';
import { showSaved } from '../components/savedToast';
import { shortDate } from '../components/dates/formatDate';
import type { BlogListData } from '../logic/blogContracts';
import { siteUpdateText } from '../logic/siteDeploy';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { blogAdminPaths, blogErrorText, updateBlogSite, useBlog } from './blogAdminApi';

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

/**
 * Publishing rebuilds the blog on its own; this starts it by hand, for when that didn't start or after a change made
 * straight in the Sheet (BLOG-06).
 */
function UpdateBlog({ shopId }: { shopId: string }) {
  const online = useOnline();
  const update = useMutation({
    mutationFn: () => updateBlogSite(shopId),
    onSuccess: (result) => {
      if (result === 'started') showSaved(siteUpdateText('started'));
    },
  });
  const problem =
    update.data === 'off'
      ? 'Add your GitHub key to the shop script to update the blog from here. The setup guide shows how.'
      : update.data === 'failed'
        ? 'GitHub didn’t start the update. Your GitHub key may have expired. The setup guide shows how to make a new one.'
        : update.isError
          ? blogErrorText(update.error)
          : '';
  return (
    <Stack gap="xs" align="flex-start">
      <Button
        variant="default"
        size="compact-sm"
        leftSection={<IconRefresh aria-hidden size={16} />}
        loading={update.isPending}
        disabled={!online}
        onClick={() => update.mutate()}
      >
        Update the blog
      </Button>
      {problem && (
        <Text size="sm" c={STATUS_COLOR.error} role="alert" style={wrap}>
          {problem}
        </Text>
      )}
    </Stack>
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
        {blog.data.posts.some((post) => post.status === 'published') && <UpdateBlog shopId={shopId} />}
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
          <Button component={Link} to={blogAdminPaths.author} variant="default">
            About the author
          </Button>
        </Group>
      </Stack>
      {body}
    </Stack>
  );
}
