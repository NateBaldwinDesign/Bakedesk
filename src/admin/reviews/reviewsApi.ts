/** Customer reviews (SF-R10), read through the shop script. Showing and deleting go on the save list (D-134). */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { reviewsListDataSchema, type Review, type ReviewsListData } from '../../logic/reviewContracts';
import { adminCall } from '../auth/authApi';
import { patch, useInstantSave } from '../sync/useInstantSave';

export const reviewsKey = (shopId: string) => ['reviews', shopId] as const;

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

export const reviewsQuery = (shopId: string) =>
  queryOptions({
    queryKey: reviewsKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'reviews.list', { schema: reviewsListDataSchema, signal })).data,
    retry: worthRetrying,
  });

export function useReviews(shopId: string) {
  return useQuery(reviewsQuery(shopId));
}

export function useReviewArchive(shopId: string) {
  const save = useInstantSave(shopId);
  return (review: Review, archived: boolean | 'delete') => save({
    action: archived === 'delete' ? 'reviews.delete' : 'reviews.archive',
    payload: { reviewId: review.reviewId, ...(archived === 'delete' ? {} : { archived }) },
    label: `${archived === 'delete' ? 'Delete' : archived ? 'Archive' : 'Restore'} review from ${review.name}`,
    items: [`reviews:${review.reviewId}`],
    patches: [
      patch<ReviewsListData>(reviewsKey(shopId), (old) => ({
        ...old,
        reviews: archived === 'delete'
          ? old.reviews.filter((r) => r.reviewId !== review.reviewId)
          : old.reviews.map((r) => r.reviewId === review.reviewId ? { ...r, archived, shown: false } : r),
      })),
    ],
  });
}
