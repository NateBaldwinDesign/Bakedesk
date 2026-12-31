/** The Posts page's bulk actions: the Actions menu, and what it couldn't change (BLOG-BULK-01). */
import { useEffect, useRef } from 'react';
import { Alert, Button, List, Menu, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { IconCalendarTime, IconChevronUp, IconPencil, IconTrash, IconWorldUpload } from '@tabler/icons-react';
import type { BlogBulkData, PostRecord } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { confirmDeletePosts } from './confirmDeletePosts';
import { countPosts } from './postForm';
import type { BulkPostAction } from './useBulkPosts';

/** What to do with the selected posts. Each one asks first. */
export function BulkActions({
  posts,
  canSchedule,
  loading,
  disabled,
  onSchedule,
  onRun,
}: {
  posts: readonly PostRecord[];
  canSchedule: boolean;
  loading: boolean;
  disabled: boolean;
  onSchedule: () => void;
  onRun: (action: BulkPostAction) => void;
}) {
  const one = posts.length === 1;
  const many = countPosts(posts.length);
  const ask = (title: string, words: string, confirm: string, action: BulkPostAction) =>
    modals.openConfirmModal({
      title,
      children: <Text size="sm">{words}</Text>,
      labels: { confirm, cancel: 'Cancel' },
      onConfirm: () => onRun(action),
    });
  const publish = () =>
    ask(`Publish ${many}?`, `Readers can see ${one ? 'it' : 'them'} on your blog in a few minutes.`, `Publish ${many}`, { to: 'published' });
  const setAsDraft = () =>
    ask(
      `Set ${many} as ${one ? 'a draft' : 'drafts'}?`,
      'Published posts come off your blog, and scheduled posts won’t publish by themselves. Only you can see drafts.',
      one ? 'Set as draft' : 'Set as drafts',
      { to: 'draft' },
    );
  // The bar is pinned in view, so the menu never needs hiding because its button scrolled away.
  return (
    <Menu position="top-end" hideDetached={false}>
      <Menu.Target>
        <Button loading={loading} disabled={disabled || posts.length === 0} rightSection={<IconChevronUp aria-hidden size={18} />}>
          Actions
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item mih={44} leftSection={<IconWorldUpload aria-hidden size={18} />} onClick={publish}>
          Publish
        </Menu.Item>
        {canSchedule && (
          <Menu.Item mih={44} leftSection={<IconCalendarTime aria-hidden size={18} />} onClick={onSchedule}>
            Schedule
          </Menu.Item>
        )}
        <Menu.Item mih={44} leftSection={<IconPencil aria-hidden size={18} />} onClick={setAsDraft}>
          Set as draft
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item
          mih={44}
          color={STATUS_COLOR.error}
          leftSection={<IconTrash aria-hidden size={18} />}
          onClick={() => confirmDeletePosts({ posts, onDelete: () => onRun({ to: 'deleted' }) })}
        >
          Delete
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

/** The posts a bulk action left as they were, and why. It scrolls into view, since the action was at the bottom. */
export function LeftOut({ result, onClose }: { result: BlogBulkData; onClose: () => void }) {
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => alert.current?.scrollIntoView({ block: 'center' }), []);
  return (
    <Alert
      ref={alert}
      color={STATUS_COLOR.warning}
      title={`Changed ${result.changed.length}. ${result.skipped.length} couldn’t be changed`}
      withCloseButton
      closeButtonLabel="Close"
      onClose={onClose}
    >
      <List size="sm" spacing={4}>
        {result.skipped.map((skip) => (
          <List.Item key={skip.postId} style={{ overflowWrap: 'anywhere' }}>
            <Text span fw={600} size="sm">
              {skip.title || 'A post'}:
            </Text>{' '}
            {skip.reason}
          </List.Item>
        ))}
      </List>
    </Alert>
  );
}
