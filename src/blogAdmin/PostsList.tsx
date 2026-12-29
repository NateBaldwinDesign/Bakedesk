/** The Posts page's list: every post, newest change first (BLOG-05). It loads just after the page (BLOG-21). */
import { useState } from 'react';
import { Alert, Badge, Box, Button, Card, Center, Group, NativeSelect, Stack, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { IconArticle, IconRefresh } from '@tabler/icons-react';
import { Link } from 'react-router';
import { BakeryLoader } from '../components/BakeryLoader';
import { DrivePhoto } from '../components/DrivePhoto';
import standIn from '../components/GoodPhotoStandIn.module.css';
import { useOnline } from '../components/OfflineBanner';
import { showSaved } from '../components/savedToast';
import { shortDate } from '../components/dates/formatDate';
import type { BlogListData } from '../logic/blogContracts';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';
import { siteUpdateText } from '../logic/siteDeploy';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { blogErrorText, updateBlogSite, useBlog } from './blogAdminApi';
import { blogAdminPaths } from './blogAdminTabs';
import { PostsHeader } from './PostsScreen';
import { postState, scheduledWhen, shopTimezone } from './postForm';
import classes from '../components/PhotoCard.module.css';

const wrap = { overflowWrap: 'anywhere' } as const;

/** The category filter's value for posts without a category (real IDs are never this). */
const NO_CATEGORY = '-none-';

/** The badge and the words beside the category: when it was published, when it will be (BLOG-22), or last changed. */
function postStatusText(post: BlogListData['posts'][number], timezone: string): { badge: string; when: string } {
  const state = postState(post);
  switch (state) {
    case 'published':
      return { badge: 'Published', when: post.publishedAt ? `Published ${shortDate(post.publishedAt.slice(0, 10))}` : `Changed ${shortDate(post.updatedAt.slice(0, 10))}` };
    case 'scheduled':
      return { badge: 'Scheduled', when: `Scheduled for ${scheduledWhen(post.publishAt, timezone)}` };
    case 'draft':
      return { badge: 'Draft', when: `Changed ${shortDate(post.updatedAt.slice(0, 10))}` };
  }
}

function PostCard({ post, category, timezone }: { post: BlogListData['posts'][number]; category: string; timezone: string }) {
  const published = post.status === 'published';
  const status = postStatusText(post, timezone);
  return (
    <Card component={Link} to={blogAdminPaths.post(post.postId)} aria-label={post.title} p={0} className={classes.card}>
      <Box className={classes.photo}>
        {post.coverUrl ? (
          <DrivePhoto src={photoAtWidth(post.coverUrl, PHOTO_WIDTH.thumb)} alt={post.coverAlt} loading="lazy" className={classes.photoFill} fit="cover" />
        ) : (
          <Center data-stand-in="post" className={`${standIn.standIn} ${classes.photoFill}`}>
            <IconArticle size={32} stroke={1.5} aria-hidden />
          </Center>
        )}
      </Box>
      <Stack gap={4} p="md" className={classes.content}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>
            {post.title}
          </Text>
          <Badge color={published ? STATUS_COLOR.success : status.badge === 'Scheduled' ? STATUS_COLOR.info : 'neutral'} variant={published ? 'light' : 'outline'}>
            {status.badge}
          </Badge>
        </Group>
        <Text size="sm" c="dimmed" style={wrap}>
          {[category, status.when].filter(Boolean).join(' · ')}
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

export function PostsList() {
  const { shopId } = useBlogAdminContext();
  const blog = useBlog(shopId);
  const [categoryId, setCategoryId] = useState('');
  const names = new Map((blog.data?.categories ?? []).map((category) => [category.blogCategoryId, category.name]));
  const posts = blog.data?.posts ?? [];
  const hasUncategorized = posts.some((post) => !names.has(post.blogCategoryId));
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
  } else if (posts.length === 0) {
    body = <Text c="dimmed">No posts yet. Tap New post to start your first one. It stays a draft until you publish it.</Text>;
  } else {
    const shown = posts.filter((post) =>
      categoryId === '' ? true : categoryId === NO_CATEGORY ? !names.has(post.blogCategoryId) : post.blogCategoryId === categoryId,
    );
    body = (
      <Stack gap="sm">
        {shown.length === 0 ? (
          <Stack gap="xs" align="flex-start">
            <Text c="dimmed">No posts in this category yet.</Text>
            <Button variant="default" size="compact-sm" onClick={() => setCategoryId('')}>
              Show all posts
            </Button>
          </Stack>
        ) : (
          shown.map((post) => <PostCard key={post.postId} post={post} category={names.get(post.blogCategoryId) ?? ''} timezone={shopTimezone(blog.data.timezone)} />)
        )}
        {posts.some((post) => post.status === 'published') && <UpdateBlog shopId={shopId} />}
      </Stack>
    );
  }
  return (
    <Stack gap="section">
      <Stack gap="md">
        <PostsHeader />
        {posts.length > 0 && names.size > 0 && (
          <NativeSelect
            label="Category"
            data={[
              { value: '', label: 'All categories' },
              ...(blog.data?.categories ?? []).map((category) => ({ value: category.blogCategoryId, label: category.name })),
              ...(hasUncategorized ? [{ value: NO_CATEGORY, label: 'No category' }] : []),
            ]}
            value={categoryId}
            onChange={(event) => setCategoryId(event.currentTarget.value)}
          />
        )}
      </Stack>
      {body}
    </Stack>
  );
}
