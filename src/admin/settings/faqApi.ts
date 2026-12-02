/** The storefront's FAQ, read and saved through the shop script (plan Section 8, Storefront content). */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { faqDataSchema } from '../../logic/setupContracts';
import { adminCall } from '../auth/authApi';

export const faqKey = (shopId: string) => ['faq', shopId] as const;

export interface FaqChange {
  faqId?: string;
  question: string;
  answer: string;
  active: boolean;
}

export const saveFaq = async (shopId: string, faq: FaqChange) =>
  (await adminCall(shopId, 'faq.save', { schema: faqDataSchema, payload: { faq } })).data;

export const reorderFaq = async (shopId: string, faqIds: string[]) =>
  (await adminCall(shopId, 'faq.reorder', { schema: faqDataSchema, payload: { faqIds } })).data;

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

/** The FAQ; shared by Storefront content and background loading (D-073). */
export const faqQuery = (shopId: string) =>
  queryOptions({
    queryKey: faqKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'faq.list', { schema: faqDataSchema, signal })).data,
    retry: worthRetrying,
  });

export function useFaq(shopId: string) {
  return useQuery(faqQuery(shopId));
}
