/** The Schedule's month view, blocked dates and the pause switch, through the shop script (plan Section 8). */
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { routeDataSchema } from '../../logic/routeContracts';
import { scheduleDataSchema } from '../../logic/scheduleContracts';
import { blockedDataSchema } from '../../logic/setupContracts';
import { adminCall } from '../auth/authApi';

export const scheduleKey = (shopId: string, month?: string) => (month ? ['schedule', shopId, month] : ['schedule', shopId]);

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

/** The month to open the Schedule on. */
export function thisMonthOnDevice(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** One Schedule month; shared by the Schedule and background loading (D-073). */
export const scheduleQuery = (shopId: string, month: string) =>
  queryOptions({
    queryKey: scheduleKey(shopId, month),
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'schedule.get', { schema: scheduleDataSchema, payload: { month }, signal })).data,
    retry: worthRetrying,
  });

export function useSchedule(shopId: string, month: string) {
  return useQuery({
    ...scheduleQuery(shopId, month),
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

export const routeKey = (shopId: string, date: string) => ['route', shopId, date] as const;

/** One day's delivery stops in driving order (CAL-02). Only asked for when the baker taps, to save Maps lookups. */
export function useRoute(shopId: string, date: string, enabled: boolean) {
  return useQuery({
    queryKey: routeKey(shopId, date),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'route.get', { schema: routeDataSchema, payload: { date }, signal })).data,
    retry: worthRetrying,
    enabled,
  });
}
