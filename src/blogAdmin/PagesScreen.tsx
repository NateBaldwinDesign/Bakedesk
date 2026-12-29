/** The blog admin's Pages: Our story and any other page, like a WordPress site's pages (PAGES-01). */
import { Alert, Badge, Box, Button, Card, Center, Group, Stack, Text, Title } from '@mantine/core';
import { IconFileText, IconPlus } from '@tabler/icons-react';
import { Link } from 'react-router';
import { BakeryLoader } from '../components/BakeryLoader';
import { DrivePhoto } from '../components/DrivePhoto';
import standIn from '../components/GoodPhotoStandIn.module.css';
import { shortDate } from '../components/dates/formatDate';
import type { PostRecord } from '../logic/blogContracts';
import { PHOTO_WIDTH, photoAtWidth } from '../logic/drive';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { blogErrorText, useBlog } from './blogAdminApi';
import { blogAdminPaths } from './blogAdminTabs';
import { PAGES_UPDATE_TEXT } from './postForm';
import classes from '../components/PhotoCard.module.css';

const wrap = { overflowWrap: 'anywhere' } as const;

/** The page title and New page, laid out like the Posts page's header. */
function PagesHeader({ canAdd }: { canAdd: boolean }) {
  return (
    <Group justify="space-between" wrap="nowrap">
      <Title order={1}>Pages</Title>
      {canAdd && (
        <Button component={Link} to={blogAdminPaths.newPage} leftSection={<IconPlus aria-hidden size={18} />}>
          New page
        </Button>
      )}
    </Group>
  );
}

function PageCard({ page }: { page: PostRecord }) {
  const published = page.status === 'published';
  return (
    <Card component={Link} to={blogAdminPaths.page(page.postId)} aria-label={page.title} p={0} className={classes.card}>
      <Box className={classes.photo}>
        {page.coverUrl ? (
          <DrivePhoto src={photoAtWidth(page.coverUrl, PHOTO_WIDTH.thumb)} alt={page.coverAlt} loading="lazy" className={classes.photoFill} fit="cover" />
        ) : (
          <Center data-stand-in="page" className={`${standIn.standIn} ${classes.photoFill}`}>
            <IconFileText size={32} stroke={1.5} aria-hidden />
          </Center>
        )}
      </Box>
      <Stack gap={4} p="md" className={classes.content}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>
            {page.title}
          </Text>
          <Badge color={published ? STATUS_COLOR.success : 'neutral'} variant={published ? 'light' : 'outline'}>
            {published ? 'Published' : 'Draft'}
          </Badge>
        </Group>
        <Text size="sm" c="dimmed" style={wrap}>
          {[page.showInMenu ? 'In the menu' : '', `Changed ${shortDate(page.updatedAt.slice(0, 10))}`].filter(Boolean).join(' · ')}
        </Text>
      </Stack>
    </Card>
  );
}

export function PagesScreen() {
  const { shopId } = useBlogAdminContext();
  const blog = useBlog(shopId);
  const pages = blog.data?.pages;
  let body;
  if (blog.isPending) {
    body = <BakeryLoader name="Loading your pages" />;
  } else if (blog.isError && !blog.data) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your pages">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{blogErrorText(blog.error)}</Text>
          <Button variant="light" onClick={() => void blog.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (pages === null || pages === undefined) {
    body = <Text c="dimmed">{PAGES_UPDATE_TEXT}</Text>;
  } else if (pages.length === 0) {
    body = <Text c="dimmed">No pages yet. Tap New page to start one. It stays a draft until you publish it.</Text>;
  } else {
    body = (
      <Stack gap="sm">
        {pages.map((page) => (
          <PageCard key={page.postId} page={page} />
        ))}
      </Stack>
    );
  }
  return (
    <Stack gap="section">
      <Stack gap="xs">
        <PagesHeader canAdd={Array.isArray(pages)} />
        <Text c="dimmed">Pages that stay put, like Our story. They don’t show in Latest posts or the blog’s feed.</Text>
      </Stack>
      {body}
    </Stack>
  );
}
