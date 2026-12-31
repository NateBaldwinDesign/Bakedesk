/** Changing or deleting several posts at once from the Posts page (BLOG-BULK-01). */
import { useQueryClient } from '@tanstack/react-query';
import { showSaved } from '../components/savedToast';
import type { BlogBulkChange, BlogBulkData } from '../logic/blogContracts';
import { bulkUpdatePosts, deletePosts } from './blogAdminApi';
import { countPosts, withSiteUpdate } from './postForm';
import { useBlogSave } from './useBlogSave';

export type BulkPostAction = BlogBulkChange | { to: 'deleted' };

function doneText(to: BulkPostAction['to'], count: number): string {
  switch (to) {
    case 'published':
      return `${countPosts(count)} published`;
    case 'scheduled':
      return `${countPosts(count)} scheduled`;
    case 'draft':
      return `${countPosts(count)} set as ${count === 1 ? 'a draft' : 'drafts'}`;
    case 'deleted':
      return `${countPosts(count)} deleted`;
  }
}

/** For the toast when it fails after the baker moved to another screen. */
function failedText(to: BulkPostAction['to'], count: number): string {
  switch (to) {
    case 'published':
      return `Couldn’t publish ${countPosts(count)}`;
    case 'scheduled':
      return `Couldn’t schedule ${countPosts(count)}`;
    case 'draft':
      return `Couldn’t set ${countPosts(count)} as ${count === 1 ? 'a draft' : 'drafts'}`;
    case 'deleted':
      return `Couldn’t delete ${countPosts(count)}`;
  }
}

export function useBulkPosts(shopId: string, onDone: (result: BlogBulkData) => void) {
  const client = useQueryClient();
  return useBlogSave({
    shopId,
    scope: ['bulk'],
    failed: ({ postIds, action }) => failedText(action.to, postIds.length),
    mutationFn: ({ postIds, action }: { postIds: string[]; action: BulkPostAction }) =>
      action.to === 'deleted' ? deletePosts(client, shopId, postIds) : bulkUpdatePosts(client, shopId, postIds, action),
    onSuccess: (result, { action }, here) => {
      if (result.changed.length > 0) showSaved(withSiteUpdate(doneText(action.to, result.changed.length), result.siteUpdate));
      if (here) onDone(result);
    },
  });
}
