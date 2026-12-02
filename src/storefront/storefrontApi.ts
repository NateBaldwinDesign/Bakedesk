/** The public storefront data (plan Section 10.1). No sign-in; the shop script caches it for a minute and clears that copy on every save. */
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, callShop } from '../api/client';
import { storefrontDataSchema, type StorefrontData } from '../logic/storefrontContracts';
import { saveShopTheme } from '../theme/ShopThemeProvider';

export const storefrontKey = (shopId: string) => ['storefront', shopId];

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && error.code === 'BAD_REQUEST') && failures < 1;

const parseStorefront = (data: StorefrontData): StorefrontData => storefrontDataSchema.parse(data);

/** Time between checks for new storefront data while the page is open (D-114). */
export const STOREFRONT_REFRESH_MS = 30_000;

export const fetchStorefront = async (shopId: string, signal?: AbortSignal) =>
  (await callShop(shopId, 'storefront.get', { schema: storefrontDataSchema, signal })).data;

export function useStorefront(shopId: string) {
  const query = useQuery({
    queryKey: storefrontKey(shopId),
    queryFn: ({ signal }) => fetchStorefront(shopId, signal),
    // Always check on load and keep checking while open, so the baker's saves show up without a reload (D-114).
    staleTime: 0,
    refetchInterval: STOREFRONT_REFRESH_MS,
    retry: worthRetrying,
    // Data saved on the device skips the check above, so check it again here: an older copy may lack newer fields.
    select: parseStorefront,
  });
  const theme = query.data?.theme;
  useEffect(() => {
    if (theme) saveShopTheme(shopId, theme);
  }, [shopId, theme]);
  return query;
}
