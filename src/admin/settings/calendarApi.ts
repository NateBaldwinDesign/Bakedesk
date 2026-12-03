/** Google Calendar sync (CAL-01), read and saved through the shop script. */
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { calendarDataSchema, calendarSyncDataSchema, type CalendarSaveInput } from '../../logic/calendarContracts';
import { adminCall } from '../auth/authApi';

export const calendarKey = (shopId: string) => ['calendar', shopId] as const;

export const getCalendar = async (shopId: string, signal?: AbortSignal) =>
  (await adminCall(shopId, 'calendar.get', { schema: calendarDataSchema, signal })).data;

export const saveCalendar = async (shopId: string, payload: CalendarSaveInput) =>
  (await adminCall(shopId, 'calendar.save', { schema: calendarSyncDataSchema, payload })).data;

export const syncCalendar = async (shopId: string) =>
  (await adminCall(shopId, 'calendar.sync', { schema: calendarSyncDataSchema, payload: {} })).data;

export function useCalendar(shopId: string) {
  return useQuery({
    queryKey: calendarKey(shopId),
    queryFn: ({ signal }) => getCalendar(shopId, signal),
    retry: (failures, error) => !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1,
  });
}
