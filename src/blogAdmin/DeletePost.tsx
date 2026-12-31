/** Deleting the open post or page, from the bottom of its editor (BLOG-BULK-01). */
import { Alert, Button, Stack, Text, Title } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { IconTrash } from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { AFTER_SAVE } from '../components/EditPage';
import { showSaved } from '../components/savedToast';
import type { PostKind, PostRecord } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { blogErrorText, deletePosts } from './blogAdminApi';
import { blogAdminPaths } from './blogAdminTabs';
import { confirmDeletePosts } from './confirmDeletePosts';
import { withSiteUpdate } from './postForm';
import { useBlogSave } from './useBlogSave';

/** Used by the screen, not its form, because the form closes as soon as the post is gone. */
export function useDeletePost(shopId: string, kind: PostKind, postId: string | undefined) {
  const navigate = useNavigate();
  const client = useQueryClient();
  return useBlogSave({
    shopId,
    scope: ['delete', postId ?? 'new'],
    failed: (post) => `Couldn’t delete “${post.title}”`,
    mutationFn: async (post: PostRecord) => {
      const result = await deletePosts(client, shopId, [post.postId]);
      const records = kind === 'page' ? result.pages : result.posts;
      // One already deleted on another device is gone either way. One still there was kept, for the reason given.
      if (records?.some((record) => record.postId === post.postId)) {
        throw new ApiError('CONFLICT', result.skipped[0]?.reason ?? `The ${kind} is still there. Try again.`);
      }
      return result;
    },
    onSuccess: (result, _post, here) => {
      showSaved(withSiteUpdate(kind === 'page' ? 'Page deleted' : 'Post deleted', result.siteUpdate));
      if (here) void navigate(kind === 'page' ? blogAdminPaths.pages : blogAdminPaths.posts, { replace: true, ...AFTER_SAVE });
    },
  });
}

/** Always asks first. */
export function DeletePost({ post, disabled, remove }: { post: PostRecord; disabled: boolean; remove: ReturnType<typeof useDeletePost> }) {
  const label = post.kind === 'page' ? 'Delete page' : 'Delete post';
  return (
    <Stack gap="sm" align="flex-start">
      <Title order={2} size="h3">
        {label}
      </Title>
      <Text size="sm" c="dimmed">{`Takes this ${post.kind} off your blog and removes it for good.`}</Text>
      {remove.isError && (
        <Alert color={STATUS_COLOR.error} title={`Couldn’t delete the ${post.kind}`} w="100%">
          <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
            {blogErrorText(remove.error)}
          </Text>
        </Alert>
      )}
      <Button
        variant="light"
        color={STATUS_COLOR.error}
        leftSection={<IconTrash aria-hidden size={18} />}
        loading={remove.saving}
        disabled={disabled}
        onClick={() => confirmDeletePosts({ posts: [post], kind: post.kind, onDelete: () => remove.mutate(post) })}
      >
        {label}
      </Button>
    </Stack>
  );
}
