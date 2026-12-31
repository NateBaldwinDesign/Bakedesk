import type { TabName } from '../../src/logic/schema';
import { ShopError, type ShopEnv } from './Main';

interface ConflictGuard {
  tab: TabName;
  idColumn: string;
  id: (payload: Record<string, unknown>) => unknown;
}

const top = (tab: TabName, idColumn: string, field: string): ConflictGuard => ({ tab, idColumn, id: (p) => p[field] });
const inside = (tab: TabName, idColumn: string, outer: string, field: string): ConflictGuard => ({
  tab,
  idColumn,
  id: (p) => {
    const item = p[outer];
    return item && typeof item === 'object' ? (item as Record<string, unknown>)[field] : undefined;
  },
});

/**
 * Changes that refuse to overwrite an item that changed after the app read it (D-134).
 * Settings, reordering and blocked dates have no per-item stamp, so the last save wins there.
 */
export const CONFLICT_GUARDS: Readonly<Record<string, ConflictGuard>> = {
  'goods.save': inside('Goods', 'good_id', 'good', 'goodId'),
  'goods.setFeatured': top('Goods', 'good_id', 'goodId'),
  'orders.save': top('Orders', 'order_id', 'orderId'),
  'orders.setStatus': top('Orders', 'order_id', 'orderId'),
  'orders.addPayment': top('Orders', 'order_id', 'orderId'),
  'orders.deletePayment': top('Orders', 'order_id', 'orderId'),
  // These email the customer, so a retry after a lost answer mustn't send the email twice (D-188).
  'orders.sendInvoice': top('Orders', 'order_id', 'orderId'),
  'orders.paymentNotReceived': top('Orders', 'order_id', 'orderId'),
  'orders.markReminded': top('Orders', 'order_id', 'orderId'),
  'drops.save': top('Drops', 'drop_id', 'dropId'),
  'drops.delete': top('Drops', 'drop_id', 'dropId'),
  'messages.answer': top('Messages', 'message_id', 'messageId'),
  'messages.archive': top('Messages', 'message_id', 'messageId'),
  'messages.delete': top('Messages', 'message_id', 'messageId'),
  'reviews.show': top('Reviews', 'review_id', 'reviewId'),
  'reviews.archive': top('Reviews', 'review_id', 'reviewId'),
  'reviews.delete': top('Reviews', 'review_id', 'reviewId'),
  'categories.save': inside('Categories', 'category_id', 'category', 'categoryId'),
  'tags.save': inside('Tags', 'tag_id', 'tag', 'tagId'),
  'faq.save': inside('Faq', 'faq_id', 'faq', 'faqId'),
  'blog.savePost': inside('Posts', 'post_id', 'post', 'postId'),
  'blog.saveCategory': inside('BlogCategories', 'blog_category_id', 'category', 'blogCategoryId'),
  'blog.saveAuthorProfile': inside('BlogAuthors', 'author_id', 'author', 'authorId'),
  'blog.deleteAuthor': top('BlogAuthors', 'author_id', 'authorId'),
  'adjustments.save': inside('Adjustments', 'adj_id', 'adjustment', 'adjId'),
};

/** Throws CONFLICT when the item's updated_at is later than when the app read it. Skips anything it can't judge. */
export function checkConflict(action: string, payload: unknown, seenAt: string | undefined, env: ShopEnv): void {
  if (!seenAt || !payload || typeof payload !== 'object') return;
  const guard = Object.prototype.hasOwnProperty.call(CONFLICT_GUARDS, action) ? CONFLICT_GUARDS[action] : undefined;
  if (!guard) return;
  const id = guard.id(payload as Record<string, unknown>);
  const seen = Date.parse(seenAt);
  if (typeof id !== 'string' || !id.trim() || Number.isNaN(seen)) return;
  const row = env.tabs.readRows(guard.tab).find((r) => (r[guard.idColumn] ?? '').trim() === id.trim());
  const changed = Date.parse(row?.updated_at ?? '');
  if (Number.isNaN(changed) || changed <= seen) return;
  throw new ShopError(
    'CONFLICT',
    'This was changed somewhere else after you opened it. Look at the newer version, then make your change again.',
  );
}
