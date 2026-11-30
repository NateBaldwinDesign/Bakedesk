/** The Schedule's month view, blocked dates and the pause switch, through the shop script (plan Section 8). */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { scheduleDataSchema } from '../../logic/scheduleContracts';
import { blockedDataSchema } from '../../logic/setupContracts';
import { adminCall } from '../auth/authApi';

export const scheduleKey = (shopId: string, month?: string) => (month ? ['schedule', shopId, month] : ['schedule', shopId]);

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

export function useSchedule(shopId: string, month: string) {
  return useQuery({
    queryKey: scheduleKey(shopId, month),
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'schedule.get', { schema: scheduleDataSchema, payload: { month }, signal })).data,
    retry: worthRetrying,
    // Keeps the last month on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export interface BlockChange {
  date: string;
  reason: string;
  remove: boolean;
}

export const saveBlockedDate = async (shopId: string, change: BlockChange) =>
  (await adminCall(shopId, 'blocked.save', { schema: blockedDataSchema, payload: change })).data;
