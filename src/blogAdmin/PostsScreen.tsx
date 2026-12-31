/** The blog admin's first page: every post, newest change first (BLOG-05). */
import { lazy, Suspense, type ReactNode } from 'react';
import { Button, Group, Stack, Title } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { Link } from 'react-router';
import { BakeryLoader } from '../components/BakeryLoader';
import { blogAdminPaths } from './blogAdminTabs';

// Loads just after the blog admin shell, like the shop admin's Orders list (D-037), so its first load stays small (BLOG-21).
const PostsList = lazy(async () => ({ default: (await import('./PostsList')).PostsList }));

/** The page title and New post, shown while the list loads too. `children` go before New post, like Select. */
export function PostsHeader({ children }: { children?: ReactNode }) {
  return (
    <Group justify="space-between">
      <Title order={1}>Posts</Title>
      <Group gap="xs">
        {children}
        <Button component={Link} to={blogAdminPaths.newPost} leftSection={<IconPlus aria-hidden size={18} />}>
          New post
        </Button>
      </Group>
    </Group>
  );
}

export function PostsScreen() {
  return (
    <Suspense
      fallback={
        <Stack gap="section">
          <PostsHeader />
          <BakeryLoader name="Loading your posts" />
        </Stack>
      }
    >
      <PostsList />
    </Suspense>
  );
}
