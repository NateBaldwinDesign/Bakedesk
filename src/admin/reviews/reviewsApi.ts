/** Customer reviews (SF-R10), read, shown and deleted through the shop script. */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { reviewsListDataSchema } from '../../logic/reviewContracts';
import { adminCall } from '../auth/authApi';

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

/** Each replies with the whole list, best stars first. */
export const showReview = async (shopId: string, reviewId: string, shown: boolean) =>
  (await adminCall(shopId, 'reviews.show', { schema: reviewsListDataSchema, payload: { reviewId, shown } })).data;

export const deleteReview = async (shopId: string, reviewId: string) =>
  (await adminCall(shopId, 'reviews.delete', { schema: reviewsListDataSchema, payload: { reviewId } })).data;
