/** The storefront Gallery (SF-R03), read and changed through the shop script. */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { galleryListDataSchema, type GalleryAddInput } from '../../logic/galleryContracts';
import { adminCall } from '../auth/authApi';

export const galleryKey = (shopId: string) => ['gallery', shopId] as const;

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

export const galleryQuery = (shopId: string) =>
  queryOptions({
    queryKey: galleryKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'gallery.list', { schema: galleryListDataSchema, signal })).data,
    retry: worthRetrying,
  });

export function useGallery(shopId: string) {
  return useQuery(galleryQuery(shopId));
}

/** Each replies with the whole gallery, in order. */
export const addGalleryPhoto = async (shopId: string, payload: GalleryAddInput) =>
  (await adminCall(shopId, 'gallery.add', { schema: galleryListDataSchema, payload })).data;

export const removeGalleryPhoto = async (shopId: string, galleryId: string) =>
  (await adminCall(shopId, 'gallery.remove', { schema: galleryListDataSchema, payload: { galleryId } })).data;

export const reorderGallery = async (shopId: string, galleryIds: string[]) =>
  (await adminCall(shopId, 'gallery.reorder', { schema: galleryListDataSchema, payload: { galleryIds } })).data;
