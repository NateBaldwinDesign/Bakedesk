/** Customer reviews (SF-R10), read through the shop script. Showing and deleting go on the save list (D-134). */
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
