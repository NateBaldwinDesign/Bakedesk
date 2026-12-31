/** Emailing a drop's customers through the shop script (DROP-PICKUP-01). */
import { useQuery } from '@tanstack/react-query';
import { dropsEmailCustomersDataSchema, dropsRecipientsDataSchema, type DropsEmailCustomersInput } from '../../logic/dropEmailContracts';
import { adminCall } from '../auth/authApi';

/** The drop's paid orders. Read fresh each time the sheet opens, because who has paid can change at any time. */
export function useDropRecipients(shopId: string, dropId: string) {
  return useQuery({
    queryKey: ['drop-recipients', shopId, dropId],
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'drops.recipients', { schema: dropsRecipientsDataSchema, payload: { dropId }, signal })).data,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

export const emailDropCustomers = async (shopId: string, payload: DropsEmailCustomersInput) =>
  (await adminCall(shopId, 'drops.emailCustomers', { schema: dropsEmailCustomersDataSchema, payload })).data;
