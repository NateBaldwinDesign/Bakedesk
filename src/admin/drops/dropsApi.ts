/** Drops, read and saved through the shop script (BK-02). */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { dropsListDataSchema, type DropsSaveInput } from '../../logic/dropContracts';
import { adminCall } from '../auth/authApi';

export const dropsKey = (shopId: string) => ['drops', shopId] as const;

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

export const dropsQuery = (shopId: string) =>
  queryOptions({
    queryKey: dropsKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'drops.list', { schema: dropsListDataSchema, signal })).data,
    retry: worthRetrying,
  });

export function useDrops(shopId: string) {
  return useQuery(dropsQuery(shopId));
}

/** Replies with the whole list, so the screens update without loading it again. */
export const saveDrop = async (shopId: string, drop: DropsSaveInput) =>
  (await adminCall(shopId, 'drops.save', { schema: dropsListDataSchema, payload: drop })).data;

/** An older shop script doesn't know drops yet. */
export const needsScriptUpdate = (error: unknown) => error instanceof ApiError && error.code === 'NOT_FOUND';
