/** The public storefront data (plan Section 10.1). No sign-in; the shop script caches it for a minute and clears that copy on every save. */
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError, callShop, fetchPublishedMenu, serverClockOffset } from '../api/client';
import { listenToPublishedMenu, type PublishedMenu } from '../api/publishedMenuLive';
import { FIREBASE_PROJECT_ID } from '../config';
import type { DropTheme } from '../logic/contracts';
import { storefrontDataSchema, type StorefrontData } from '../logic/storefrontContracts';
import { readJson, writeJson } from '../storage';
import { saveShopTheme, useDropTheme } from '../theme/ShopThemeProvider';
import { testLinkExpired, useTestMode } from './testMode';

export const storefrontKey = (shopId: string) => ['storefront', shopId];

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && error.code === 'BAD_REQUEST') && failures < 1;

const parseStorefront = (data: StorefrontData): StorefrontData => storefrontDataSchema.parse(data);

/** Time between checks for new storefront data while the page is open (D-114). */
export const STOREFRONT_REFRESH_MS = 30_000;

/** With a published copy, the shop is still asked this often, as a safety net (FB-00b). */
export const STOREFRONT_SAFETY_MS = 5 * 60_000;

/** Time between reads of the published copy until the live listener works, then after (FB-00b). */
export const PUBLISHED_CHECK_MS = 10_000;
export const PUBLISHED_SAFETY_MS = 60_000;

/** With a test code, the shop answers with test drops open and requests on (TEST-01). */
export const fetchStorefront = async (shopId: string, signal?: AbortSignal, testCode?: string) =>
  (await callShop(shopId, 'storefront.get', { schema: storefrontDataSchema, signal, ...(testCode ? { payload: { testCode } } : {}) })).data;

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
export function openDropTheme(data: StorefrontData, dropSlug: string | null = null): DropTheme | null {
  // An ended drop's own page wears the drop's colors too (SITE-02).
  const ended = dropSlug && data.drops?.[0]?.slug !== dropSlug ? data.pastDrops?.find((past) => past.slug === dropSlug) : undefined;
  if (ended) return ended.theme ? { theme: ended.theme, closesOn: ended.closesOn } : null;
  const drop = data.drops?.[0];
  return drop?.state === 'open' && drop.theme ? { theme: drop.theme, closesOn: drop.closesOn } : null;
}

const publishedKey = (shopId: string, projectId: string | null) => ['storefront-published', shopId, projectId];

const newer = (old: PublishedMenu<StorefrontData> | undefined, menu: PublishedMenu<StorefrontData>) =>
  old && old.publishedAt >= menu.publishedAt ? old : menu;

/**
 * The published menu copy, kept current (FB-00b): a live listener brings each change in a second or two. Until the
 * listener works (or if it can't), the copy is read every 10 seconds instead; after, once a minute as a safety net.
 */
function usePublishedMenu(shopId: string, projectId: string | null): PublishedMenu<StorefrontData> | undefined {
  const queryClient = useQueryClient();
  const [listening, setListening] = useState(false);
  const published = useQuery({
    queryKey: publishedKey(shopId, projectId),
    queryFn: async ({ signal }) => {
      const menu = await fetchPublishedMenu(projectId ?? '', storefrontDataSchema, { signal });
      // Throwing keeps the copy already here.
      if (!menu) throw new Error('No published menu');
      return newer(queryClient.getQueryData(publishedKey(shopId, projectId)), menu);
    },
    enabled: projectId !== null,
    refetchInterval: listening ? PUBLISHED_SAFETY_MS : PUBLISHED_CHECK_MS,
    retry: false,
  }).data;
  useEffect(() => {
    if (projectId === null) return undefined;
    return listenToPublishedMenu(
      projectId,
      storefrontDataSchema,
      (menu) => {
        setListening(true);
        queryClient.setQueryData<PublishedMenu<StorefrontData>>(publishedKey(shopId, projectId), (old) =>
          newer(old, menu),
        );
      },
      () => setListening(false),
    );
  }, [queryClient, shopId, projectId]);
  return published;
}

/** `projectId` is the baker's Firebase project with the published menu copy (STORE-FAST-01); null skips it. */
export function useStorefront(shopId: string, publishedProjectId: string | null = FIREBASE_PROJECT_ID, dropSlug: string | null = null) {
  // In test mode, only the shop's own answer is used: the saved and published copies are the customers' menu (TEST-01).
  const testCode = useTestMode().code;
  const projectId = testCode === null ? publishedProjectId : null;
  const query = useQuery({
    queryKey: testCode === null ? storefrontKey(shopId) : [...storefrontKey(shopId), 'test', testCode],
    queryFn: async ({ signal }) => {
      if (testCode !== null) return fetchStorefront(shopId, signal, testCode);
      const data = await fetchStorefront(shopId, signal);
      saveStorefrontCopy(shopId, data, Date.now());
      return data;
    },
    // Show the menu saved on this device at once; the live check below replaces it in a few seconds.
    initialData: () => (testCode === null ? readStorefrontCopy(shopId, Date.now())?.data : undefined),
    initialDataUpdatedAt: () => (testCode === null ? readStorefrontCopy(shopId, Date.now())?.savedAt : undefined),
    // Always check on load. Without a published copy, keep checking so the baker's saves show up without a reload
    // (D-114); with one, the copy brings changes and this slow check is only a safety net (FB-00b).
    staleTime: 0,
    refetchInterval: projectId === null ? STOREFRONT_REFRESH_MS : STOREFRONT_SAFETY_MS,
    retry: worthRetrying,
    // Data saved on the device skips the check above, so check it again here: an older copy may lack newer fields.
    select: parseStorefront,
  });
  const published = usePublishedMenu(shopId, projectId);
  // Show whichever is newer: the shop's answer (or the copy saved on this device) or the published copy.
  const shownAt = query.data === undefined ? -Infinity : query.dataUpdatedAt + serverClockOffset();
  const showPublished = published != null && published.publishedAt > shownAt;
  const data = showPublished ? published.data : query.data;
  useEffect(() => {
    // Saved at its publish time, in this device's terms, so a newer published copy still wins next visit.
    if (showPublished && published) saveStorefrontCopy(shopId, published.data, published.publishedAt - serverClockOffset());
  }, [shopId, showPublished, published]);
  const turnedDown = testCode !== null && query.data !== undefined && query.data.testMode !== true;
  useEffect(() => {
    if (turnedDown) testLinkExpired();
  }, [turnedDown]);
  const theme = data?.theme;
  useEffect(() => {
    if (theme) saveShopTheme(shopId, theme);
  }, [shopId, theme]);
  useDropTheme(shopId, data ? openDropTheme(data, dropSlug) : undefined);
  return {
    ...query,
    data,
    isPending: query.isPending && !showPublished,
    // True once the live shop has answered (or failed) since this page opened, so a saved copy is no longer all we have.
    liveChecked: query.isFetched,
  };
}
