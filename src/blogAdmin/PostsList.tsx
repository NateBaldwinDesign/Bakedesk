/** The Posts page's list: every post, newest change first (BLOG-05). It loads just after the page (BLOG-21). */
import { useState } from 'react';
import { Alert, Badge, Box, Button, Card, Center, Checkbox, Group, NativeSelect, Stack, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { IconArticle, IconChecks, IconRefresh } from '@tabler/icons-react';
import { Link } from 'react-router';
import { BakeryLoader } from '../components/BakeryLoader';
import { DrivePhoto } from '../components/DrivePhoto';
import standIn from '../components/GoodPhotoStandIn.module.css';
import { useOnline } from '../components/OfflineBanner';
import { SelectionBar } from '../components/SelectionBar';
import { showSaved } from '../components/savedToast';
import { shortDate } from '../components/dates/formatDate';
import type { BlogBulkData, PostRecord } from '../logic/blogContracts';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';
import { siteUpdateText } from '../logic/siteDeploy';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { blogErrorText, updateBlogSite, useBlog } from './blogAdminApi';
import { blogAdminPaths } from './blogAdminTabs';
import { BulkActions, LeftOut } from './BulkActions';
import { PostsHeader } from './PostsScreen';
import { postState, scheduledWhen, shopTimezone } from './postForm';
import { SchedulePosts } from './SchedulePosts';
import { useBulkPosts, type BulkPostAction } from './useBulkPosts';
import classes from '../components/PhotoCard.module.css';

const wrap = { overflowWrap: 'anywhere' } as const;

/** The category filter's value for posts without a category (real IDs are never this). */
const NO_CATEGORY = '-none-';

/** The badge and the words beside the category: when it was published, when it will be (BLOG-22), or last changed. */
function postStatusText(post: PostRecord, timezone: string): { badge: string; when: string } {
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

interface PostCardProps {
  post: PostRecord;
  category: string;
  timezone: string;
}

function PostCard(props: PostCardProps) {
  return (
    <Card component={Link} to={blogAdminPaths.post(props.post.postId)} aria-label={props.post.title} p={0} className={classes.card}>
      <PostSummary {...props} />
    </Card>
  );
}

/** A post while selecting: the whole card ticks its checkbox, like a good (GOODS-BULK-01). */
function SelectableCard({ checked, disabled, onToggle, ...props }: PostCardProps & { checked: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <Card component="label" p={0} pos="relative" className={classes.card} style={{ cursor: 'pointer' }}>
      <PostSummary {...props} selecting />
      <Checkbox
        size="md"
        aria-label={`Select ${props.post.title}`}
        checked={checked}
        disabled={disabled}
        onChange={onToggle}
        pos="absolute"
        bottom={16}
        right={16}
      />
    </Card>
  );
}

/** `selecting` leaves room for the checkbox under the words. */
function PostSummary({ post, category, timezone, selecting = false }: PostCardProps & { selecting?: boolean }) {
  const published = post.status === 'published';
  const status = postStatusText(post, timezone);
  return (
    <>
      <Box className={classes.photo}>
        {post.coverUrl ? (
          <DrivePhoto src={photoAtWidth(post.coverUrl, PHOTO_WIDTH.thumb)} alt={post.coverAlt} loading="lazy" className={classes.photoFill} fit="cover" />
        ) : (
          <Center data-stand-in="post" className={`${standIn.standIn} ${classes.photoFill}`}>
            <IconArticle size={32} stroke={1.5} aria-hidden />
          </Center>
        )}
      </Box>
      <Stack gap={4} p="md" pb={selecting ? 52 : undefined} className={classes.content}>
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
    </>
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
  const online = useOnline();
  const [categoryId, setCategoryId] = useState('');
  const names = new Map((blog.data?.categories ?? []).map((category) => [category.blogCategoryId, category.name]));
  const posts = blog.data?.posts ?? [];
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [scheduling, setScheduling] = useState(false);
  const [leftOut, setLeftOut] = useState<BlogBulkData | null>(null);
  const bulk = useBulkPosts(shopId, (result) => {
    setSelecting(false);
    setSelected([]);
    setLeftOut(result.skipped.length > 0 ? result : null);
  });
  // Only posts still in the list count, in case one was deleted on another device.
  const chosen = posts.filter((post) => selected.includes(post.postId));
  const run = (action: BulkPostAction) => bulk.mutate({ postIds: chosen.map((post) => post.postId), action });
  const toggle = (postId: string) =>
    setSelected((current) => (current.includes(postId) ? current.filter((id) => id !== postId) : [...current, postId]));
  const startSelecting = () => {
    bulk.reset();
    setLeftOut(null);
    setSelecting(true);
  };
  const stopSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };
  let shownIds: string[] = [];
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
    shownIds = shown.map((post) => post.postId);
    const timezone = shopTimezone(blog.data.timezone);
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
          shown.map((post) => {
            const card = { post, category: names.get(post.blogCategoryId) ?? '', timezone };
            return selecting ? (
              <SelectableCard key={post.postId} {...card} checked={selected.includes(post.postId)} disabled={bulk.saving} onToggle={() => toggle(post.postId)} />
            ) : (
              <PostCard key={post.postId} {...card} />
            );
          })
        )}
        {!selecting && posts.some((post) => post.status === 'published') && <UpdateBlog shopId={shopId} />}
      </Stack>
    );
  }
  return (
    <Stack gap="section">
      <Stack gap="md">
        <PostsHeader>
          {posts.length > 0 && !selecting && (
            <Button variant="light" leftSection={<IconChecks aria-hidden size={18} />} disabled={bulk.saving} onClick={startSelecting}>
              Select
            </Button>
          )}
        </PostsHeader>
        {leftOut && <LeftOut result={leftOut} onClose={() => setLeftOut(null)} />}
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
      {selecting && (
        <SelectionBar
          label="Selected posts"
          count={chosen.length}
          busy={bulk.saving}
          notice={
            bulk.isError ? (
              <Text size="sm" c={STATUS_COLOR.error} role="alert" style={wrap}>
                {blogErrorText(bulk.error)}
              </Text>
            ) : (
              !online && (
                <Text size="sm" c="dimmed">
                  You’re offline. Connect to change these posts.
                </Text>
              )
            )
          }
          onSelectAll={() => setSelected((current) => [...new Set([...current, ...shownIds])])}
          onClear={() => setSelected([])}
          onCancel={stopSelecting}
        >
          <BulkActions
            posts={chosen}
            // Scripts older than 0.121.0 don't send the shop's time zone, and can't schedule posts (BLOG-22).
            canSchedule={Boolean(blog.data?.timezone)}
            loading={bulk.saving}
            disabled={!online}
            onSchedule={() => setScheduling(true)}
            onRun={run}
          />
        </SelectionBar>
      )}
      {scheduling && (
        <SchedulePosts
          count={chosen.length}
          timezone={shopTimezone(blog.data?.timezone ?? '')}
          onClose={() => setScheduling(false)}
          onSchedule={(publishAt) => {
            setScheduling(false);
            run({ to: 'scheduled', publishAt });
          }}
        />
      )}
    </Stack>
  );
}
