/** The public storefront data (plan Section 10.1). No sign-in; the shop script caches it for a minute and clears that copy on every save. */
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError, callShop, fetchPublishedMenu } from '../api/client';
import { FIREBASE_PROJECT_ID } from '../config';
import type { DropTheme } from '../logic/contracts';
import { storefrontDataSchema, type StorefrontData } from '../logic/storefrontContracts';
import { readJson, writeJson } from '../storage';
import { saveShopTheme, useDropTheme } from '../theme/ShopThemeProvider';

export const storefrontKey = (shopId: string) => ['storefront', shopId];

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && error.code === 'BAD_REQUEST') && failures < 1;

const parseStorefront = (data: StorefrontData): StorefrontData => storefrontDataSchema.parse(data);

/** Time between checks for new storefront data while the page is open (D-114). */
export const STOREFRONT_REFRESH_MS = 30_000;

export const fetchStorefront = async (shopId: string, signal?: AbortSignal) =>
  (await callShop(shopId, 'storefront.get', { schema: storefrontDataSchema, signal })).data;

/** How long the menu saved on a customer's device is shown while the live one loads (STORE-FAST-01). */
export const STOREFRONT_COPY_MAX_AGE = 7 * 24 * 60 * 60_000;

const copyKey = (shopId: string) => `storefront-copy:${shopId}`;
const savedCopySchema = z.object({ savedAt: z.number(), data: storefrontDataSchema });

/** The menu last saved on this device. Kept across site updates; a copy in an older shape is dropped by the schema. */
export function readStorefrontCopy(shopId: string, now: number): { savedAt: number; data: StorefrontData } | null {
  const copy = readJson(copyKey(shopId), savedCopySchema);
  return copy && now - copy.savedAt <= STOREFRONT_COPY_MAX_AGE ? copy : null;
}

export function saveStorefrontCopy(shopId: string, data: StorefrontData, now: number): void {
  writeJson(copyKey(shopId), { savedAt: now, data });
}

/** The open drop's own colors, or null when no drop with its own colors is open (DR-02). */
export function openDropTheme(data: StorefrontData): DropTheme | null {
  const drop = data.drops?.[0];
  return drop?.state === 'open' && drop.theme ? { theme: drop.theme, closesOn: drop.closesOn } : null;
}

/** `projectId` is the baker's Firebase project with the published menu copy (STORE-FAST-01); null skips it. */
export function useStorefront(shopId: string, projectId: string | null = FIREBASE_PROJECT_ID) {
  const query = useQuery({
    queryKey: storefrontKey(shopId),
    queryFn: async ({ signal }) => {
      const data = await fetchStorefront(shopId, signal);
      saveStorefrontCopy(shopId, data, Date.now());
      return data;
    },
    // Show the menu saved on this device at once; the live check below replaces it in a few seconds.
    initialData: () => readStorefrontCopy(shopId, Date.now())?.data,
    initialDataUpdatedAt: () => readStorefrontCopy(shopId, Date.now())?.savedAt,
    // Always check on load and keep checking while open, so the baker's saves show up without a reload (D-114).
    staleTime: 0,
    refetchInterval: STOREFRONT_REFRESH_MS,
    retry: worthRetrying,
    // Data saved on the device skips the check above, so check it again here: an older copy may lack newer fields.
    select: parseStorefront,
  });
  // A successful live answer (initialData doesn't count), after which only live data is shown.
  const liveAnswered = query.isFetched && query.isSuccess;
  const published = useQuery({
    queryKey: ['storefront-published', shopId, projectId],
    queryFn: ({ signal }) => fetchPublishedMenu(projectId ?? '', storefrontDataSchema, { signal }),
    enabled: projectId !== null && !liveAnswered,
    staleTime: Infinity,
    retry: false,
  }).data;
  // Until the live shop answers, show whichever copy is newer: the one saved on this device or the published one.
  const showPublished =
    !liveAnswered && published != null && (query.data === undefined || published.publishedAt > query.dataUpdatedAt);
  const data = showPublished ? published.data : query.data;
  const theme = data?.theme;
  useEffect(() => {
    if (theme) saveShopTheme(shopId, theme);
  }, [shopId, theme]);
  useDropTheme(shopId, data ? openDropTheme(data) : undefined);
  return {
    ...query,
    data,
    isPending: query.isPending && !showPublished,
    // True once the live shop has answered (or failed) since this page opened, so a saved copy is no longer all we have.
    liveChecked: query.isFetched,
  };
}
