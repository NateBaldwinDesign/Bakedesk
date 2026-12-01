/** The public storefront data (plan Section 10.1). No sign-in; the shop script caches it for a minute. */
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, callShop } from '../api/client';
import { storefrontDataSchema } from '../logic/storefrontContracts';
import { saveShopTheme } from '../theme/ShopThemeProvider';

export const storefrontKey = (shopId: string) => ['storefront', shopId];

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && error.code === 'BAD_REQUEST') && failures < 1;

export function useStorefront(shopId: string) {
  const query = useQuery({
    queryKey: storefrontKey(shopId),
    queryFn: async ({ signal }) => (await callShop(shopId, 'storefront.get', { schema: storefrontDataSchema, signal })).data,
    retry: worthRetrying,
  });
  const theme = query.data?.theme;
  useEffect(() => {
    if (theme) saveShopTheme(shopId, theme);
  }, [shopId, theme]);
  return query;
}
