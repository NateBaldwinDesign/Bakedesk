/** Drops, read and saved through the shop script (BK-02). */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { dropsListDataSchema, type DropsListData, type DropsSaveInput, type DropsUploadPhotoInput } from '../../logic/dropContracts';
import { dropState, holdingDrop, type DropState } from '../../logic/drops';
import { settingsDataSchema } from '../../logic/contracts';
import { adminCall } from '../auth/authApi';

export const dropsKey = (shopId: string) => ['drops', shopId] as const;

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

export const dropsQuery = (shopId: string) =>
  queryOptions({
    queryKey: dropsKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'drops.list', { schema: dropsListDataSchema, signal })).data,
    retry: worthRetrying,
  });

export function useDrops(shopId: string) {
  return useQuery(dropsQuery(shopId));
}

export interface HeldBy {
  drop: DropsListData['drops'][number];
  state: Exclude<DropState, 'closed'>;
}

/** The drop that sets this good's status, For sale and Offer it on until it's over, or null (BOX-03, D-142). */
export function useHoldingDrop(shopId: string, goodId: string | undefined): HeldBy | null {
  const drops = useDrops(shopId);
  if (!goodId || !drops.data) return null;
  const { today } = drops.data;
  const drop = holdingDrop(drops.data.drops, goodId, today);
  if (!drop) return null;
  const state = dropState(drop, today);
  return state === 'closed' ? null : { drop, state };
}

/** Replies with the whole list, so the screens update without loading it again. */
export const saveDrop = async (shopId: string, drop: DropsSaveInput) =>
  (await adminCall(shopId, 'drops.save', { schema: dropsListDataSchema, payload: drop })).data;

/** Saves the drop's photo in the baker's Drive and replies with the whole list (DR-01). */
export const uploadDropPhoto = async (shopId: string, payload: DropsUploadPhotoInput) =>
  (await adminCall(shopId, 'drops.uploadPhoto', { schema: dropsListDataSchema, payload })).data;

export const removeDropPhoto = async (shopId: string, dropId: string) =>
  (await adminCall(shopId, 'drops.removePhoto', { schema: dropsListDataSchema, payload: { dropId } })).data;

/** Removes the drop for good (DROP-DELETE-01) and replies with the whole list. */
export const deleteDrop = async (shopId: string, dropId: string) =>
  (await adminCall(shopId, 'drops.delete', { schema: dropsListDataSchema, payload: { dropId } })).data;

/** An older shop script doesn't know drops yet. */
export const needsScriptUpdate = (error: unknown) => error instanceof ApiError && error.code === 'NOT_FOUND';

/** Makes a new test link code, so older test links stop working (TEST-01). Replies with all settings. */
export const newTestLink = async (shopId: string) => (await adminCall(shopId, 'settings.newTestLink', { schema: settingsDataSchema })).data;
