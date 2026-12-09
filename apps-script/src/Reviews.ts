/**
 * Customer reviews (SF-R10, D-116). `review.submit` is public: anyone can call it, so it keeps spam limits like
 * `message.send` (honeypot, fill time, one a minute per name, a daily cap for the shop) and saves only what the
 * customer typed. Nothing reaches the storefront until the baker picks it with `reviews.show` (at most 6).
 */
import { z } from 'zod';
import {
  publicReviews,
  REVIEWS_SHOWN_MAX,
  reviewsDeletePayload,
  reviewsArchivePayload,
  reviewsListDataSchema,
  reviewsShowPayload,
  reviewSubmitPayload,
  sortReviews,
  type PublicReview,
  type Review,
  type ReviewsListData,
} from '../../src/logic/reviewContracts';
import { boolCell, intCell, textCell } from '../../src/logic/sheetCells';
import { MIN_FILL_MS } from '../../src/logic/storefrontContracts';
import { alertOwner } from './Alerts';
import { ShopError, type ShopEnv } from './Env';
import { clearStorefrontCache, readSettings } from './Settings';
import { appendRow, logLine, logSkipped, newId, parsePayload, readTable, updateRow } from './Table';

const PER_NAME_SECONDS = 60;
const PER_DAY = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

const reviewRow = z.object({
  review_id: textCell.pipe(z.string().min(1, 'is empty')),
  stars: intCell.pipe(z.number().min(1, 'is not 1 to 5').max(5, 'is not 1 to 5')),
  name: textCell,
  review: textCell,
  shown: boolCell,
  archived: boolCell,
  created_at: textCell,
});

function readReviews(env: ShopEnv, action: string): Review[] {
  const read = readTable(env, 'Reviews', reviewRow);
  logSkipped(env, action, read);
  return read.rows.map((row) => ({
    reviewId: row.review_id,
    stars: row.stars,
    name: row.name,
    review: row.review,
    shown: row.shown,
    archived: row.archived,
    createdAt: row.created_at,
  }));
}

export function submitReview(payload: unknown, env: ShopEnv): { sent: boolean } {
  const input = parsePayload(reviewSubmitPayload, payload);
  // Spam is dropped quietly, so a bot can't tell it was caught.
  if (input.website.trim() !== '' || input.elapsedMs < MIN_FILL_MS) return { sent: true };
  const settings = readSettings(env);
  if (settings.reviews_on?.trim() && boolCell.safeParse(settings.reviews_on).data === false) {
    throw new ShopError('BAD_REQUEST', 'This shop isn’t taking reviews right now.');
  }

  env.withLock(() => {
    const key = `review:n:${env.sha256Hex(input.name.toLowerCase())}`;
    if (env.cache.get(key) !== null) {
      throw new ShopError('RATE_LIMITED', 'We just got a review from you. Please wait a minute before sending another.');
    }
    const since = env.now().getTime() - DAY_MS;
    if (readReviews(env, 'review.submit').filter((row) => Date.parse(row.createdAt) >= since).length >= PER_DAY) {
      throw new ShopError('RATE_LIMITED', 'We’ve had a lot of reviews today. Please try again tomorrow.');
    }
    const now = env.now().toISOString();
    appendRow(env, 'Reviews', {
      review_id: newId(env, 'rev'),
      stars: input.stars,
      name: input.name,
      review: input.review,
      shown: false,
      archived: false,
      created_at: now,
      updated_at: now,
    });
    env.cache.put(key, '1', PER_NAME_SECONDS);
    logLine(env, 'info', 'review.submit', `New ${input.stars}-star review from ${input.name}.`);
  });
  alertOwner(env, { kind: 'review', customerName: input.name, stars: input.stars, review: input.review });
  return { sent: true };
}

/** Every review, best stars first, then newest first. */
export function listReviews(env: ShopEnv): ReviewsListData {
  return reviewsListDataSchema.parse({ reviews: sortReviews(readReviews(env, 'reviews.list')) });
}

/** The reviews the storefront shows; none until setup has added the Reviews tab. */
export const storefrontReviews = (env: ShopEnv): PublicReview[] =>
  env.tabs.headers('Reviews') === null ? [] : publicReviews(readReviews(env, 'storefront.get'));

export function showReview(payload: unknown, env: ShopEnv): ReviewsListData {
  const input = parsePayload(reviewsShowPayload, payload);
  env.withLock(() => {
    const reviews = readReviews(env, 'reviews.show');
    const review = reviews.find((row) => row.reviewId === input.reviewId);
    if (!review) throw new ShopError('NOT_FOUND', 'That review isn’t in your Sheet anymore.');
    if (input.shown && review.archived) throw new ShopError('CONFLICT', 'Restore this review before showing it on your storefront.');
    if (input.shown && !review.shown && reviews.filter((row) => row.shown && !row.archived).length >= REVIEWS_SHOWN_MAX) {
      throw new ShopError('CONFLICT', `Your storefront already shows ${REVIEWS_SHOWN_MAX} reviews. Hide one first.`);
    }
    updateRow(env, 'Reviews', 'review_id', input.reviewId, { shown: input.shown, updated_at: env.now().toISOString() });
  });
  clearStorefrontCache(env);
  return listReviews(env);
}

export function archiveReview(payload: unknown, env: ShopEnv): ReviewsListData {
  const input = parsePayload(reviewsArchivePayload, payload);
  env.withLock(() => {
    const found = updateRow(env, 'Reviews', 'review_id', input.reviewId, {
      archived: input.archived, shown: false, updated_at: env.now().toISOString(),
    });
    if (!found) throw new ShopError('NOT_FOUND', 'That review isn’t in your Sheet anymore.');
  });
  clearStorefrontCache(env);
  return listReviews(env);
}

/** Only archived reviews may be permanently deleted. */
export function deleteReview(payload: unknown, env: ShopEnv): ReviewsListData {
  const input = parsePayload(reviewsDeletePayload, payload);
  env.withLock(() => {
    const review = readReviews(env, 'reviews.delete').find((row) => row.reviewId === input.reviewId);
    if (!review) throw new ShopError('NOT_FOUND', 'That review isn’t in your Sheet anymore.');
    if (!review.archived) throw new ShopError('CONFLICT', 'Archive this review before deleting it.');
    const index = env.tabs.readRows('Reviews').findIndex((row) => (row.review_id ?? '').trim() === input.reviewId);
    if (index < 0) throw new ShopError('NOT_FOUND', 'That review isn’t in your Sheet anymore.');
    env.tabs.deleteRow('Reviews', index);
    logLine(env, 'info', 'reviews.delete', `Deleted review ${input.reviewId}.`);
  });
  clearStorefrontCache(env);
  return listReviews(env);
}
