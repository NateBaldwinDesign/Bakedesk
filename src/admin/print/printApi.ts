/** The orders behind the Print Center's reports, through the shop script (plan Section 9). */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { reportsOrdersDataSchema } from '../../logic/reportContracts';
import { adminCall } from '../auth/authApi';

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'BAD_REQUEST' || error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

/** The orders for one date range; shared by the Print Center and background loading (D-073). */
export const reportOrdersQuery = (shopId: string, from: string, to: string) =>
  queryOptions({
    queryKey: ['reports', shopId, from, to],
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'reports.orders', { schema: reportsOrdersDataSchema, payload: { from, to }, signal })).data,
    retry: worthRetrying,
  });

export function useReportOrders(shopId: string, from: string, to: string, enabled: boolean) {
  return useQuery({ ...reportOrdersQuery(shopId, from, to), enabled });
}

/** One drop's orders, whatever their dates (NAV-DROPS-01). */
export const dropReportOrdersQuery = (shopId: string, dropId: string) =>
  queryOptions({
    queryKey: ['reports', shopId, 'drop', dropId],
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'reports.orders', { schema: reportsOrdersDataSchema, payload: { dropId }, signal })).data,
    retry: worthRetrying,
  });

export function useDropReportOrders(shopId: string, dropId: string, enabled: boolean) {
  return useQuery({ ...dropReportOrdersQuery(shopId, dropId), enabled });
}
