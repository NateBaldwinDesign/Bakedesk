/** The orders behind the Print Center's reports, through the shop script (plan Section 9). */
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { reportsOrdersDataSchema } from '../../logic/reportContracts';
import { adminCall } from '../auth/authApi';

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'BAD_REQUEST' || error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

export function useReportOrders(shopId: string, from: string, to: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: ['reports', shopId, from, to],
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'reports.orders', { schema: reportsOrdersDataSchema, payload: { from, to }, signal })).data,
    retry: worthRetrying,
  });
}
