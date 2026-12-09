/**
 * Customer reviews (SF-R10, D-116): a customer leaves 1 to 5 stars, a name and a few words from the storefront.
 * Saved on the Reviews tab; the baker picks up to 6 to show on the storefront.
 */
import { z } from 'zod';

export const REVIEW_MAX = 1000;
export const REVIEW_NAME_MAX = 60;
export const REVIEWS_SHOWN_MAX = 6;
export const DEFAULT_STARS = 5;

export const reviewSubmitPayload = z.object({
  stars: z.number().int('Please pick 1 to 5 stars.').min(1, 'Please pick 1 to 5 stars.').max(5, 'Please pick 1 to 5 stars.'),
  name: z.string().trim().min(1, 'Please add your name.').max(REVIEW_NAME_MAX),
  review: z.string().trim().min(1, 'Please write your review.').max(REVIEW_MAX),
  /** The hidden honeypot field; people never see it, so it stays blank. */
  website: z.string().max(500),
  /** How long the form was open, in milliseconds. */
  elapsedMs: z.number().nonnegative(),
});
export type ReviewSubmitInput = z.infer<typeof reviewSubmitPayload>;

export const reviewSubmitDataSchema = z.object({ sent: z.boolean() });

export const reviewSchema = z.object({
  reviewId: z.string(),
  stars: z.number().int().min(1).max(5),
  name: z.string(),
  review: z.string(),
  shown: z.boolean(),
  /** Older scripts omit this field; those reviews are active. */
  archived: z.boolean().optional(),
  createdAt: z.string(),
});
export type Review = z.infer<typeof reviewSchema>;

export const reviewsListDataSchema = z.object({ reviews: z.array(reviewSchema) });
export type ReviewsListData = z.infer<typeof reviewsListDataSchema>;

export const reviewsShowPayload = z.object({ reviewId: z.string().trim().min(1).max(64), shown: z.boolean() });
export const reviewsDeletePayload = z.object({ reviewId: z.string().trim().min(1).max(64) });
export const reviewsArchivePayload = reviewsDeletePayload.extend({ archived: z.boolean() });

/** What the storefront shows of a review: never its date, id or anything else. */
export const publicReviewSchema = z.object({ name: z.string(), stars: z.number().int().min(1).max(5), review: z.string() });
export type PublicReview = z.infer<typeof publicReviewSchema>;

/** Best stars first, then newest first. */
export function sortReviews<T extends Pick<Review, 'stars' | 'createdAt'>>(reviews: readonly T[]): T[] {
  return [...reviews].sort((a, b) => b.stars - a.stars || b.createdAt.localeCompare(a.createdAt));
}

/** The reviews the baker picked, best first, at most 6. */
export function publicReviews(reviews: readonly Review[]): PublicReview[] {
  return sortReviews(reviews.filter((review) => review.shown && !review.archived))
    .slice(0, REVIEWS_SHOWN_MAX)
    .map(({ name, stars, review }) => ({ name, stars, review }));
}
