/** The question before deleting blog posts or a page for good, naming each one (BLOG-BULK-01). */
import { Box, List, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import type { PostKind, PostRecord } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';

export function confirmDeletePosts({
  posts,
  kind = 'post',
  onDelete,
}: {
  posts: readonly Pick<PostRecord, 'postId' | 'title'>[];
  kind?: PostKind;
  onDelete: () => void;
}) {
  const one = posts.length === 1;
  const noun = one ? kind : `${kind}s`;
  modals.openConfirmModal({
    title: `Delete ${posts.length} ${noun}?`,
    children: (
      <Stack gap="sm">
        <Text size="sm" fw={600}>
          {one ? `This ${noun} will be deleted:` : `These ${noun} will be deleted:`}
        </Text>
        {/* Focusable, so a long list scrolls from the keyboard too. */}
        <Box mah={240} style={{ overflowY: 'auto' }} tabIndex={0} role="group" aria-label={`The ${noun} to delete`}>
          <List size="sm" spacing={4}>
            {posts.map((post) => (
              <List.Item key={post.postId} style={{ overflowWrap: 'anywhere' }}>
                {post.title}
              </List.Item>
            ))}
          </List>
        </Box>
        <Text size="sm">
          {`${one ? 'It comes' : 'They come'} off your blog for good, and you can’t get ${one ? 'it' : 'them'} back here. Photos that nothing else on the blog uses go to your Drive trash, where you can restore them for 30 days.`}
        </Text>
      </Stack>
    ),
    labels: { confirm: `Delete ${noun}`, cancel: 'Cancel' },
    confirmProps: { color: STATUS_COLOR.error },
    onConfirm: onDelete,
  });
}
