/** The Goods screen's data, through the shop script (plan Section 7, P3-T01). */
import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import {
  goodsBulkUpdateDataSchema,
  goodsDataSchema,
  goodsRenameIngredientDataSchema,
  goodsSaveDataSchema,
  recipeDocTextDataSchema,
  recipePreviewDataSchema,
  type GoodsBulkChangesInput,
  type GoodsSaveRecipeTextInput,
  type GoodsData,
  type GoodsSaveBoxInput,
  type GoodsSaveIngredientsInput,
  goodsRemoveImagePayload,
  goodsReorderImagesPayload,
} from '../../logic/goodsContracts';
import type { z } from 'zod';
import { adminCall } from '../auth/authApi';

export const goodsKey = (shopId: string) => ['goods', shopId];

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && error.code === 'UNAUTHORIZED') && failures < 1;

/** Every goods action replies with the whole list, so the screen updates without loading it again. */
export function storeGoods(queryClient: QueryClient, shopId: string, { goods, ingredients, boxContents, categories, tags, photoGallery }: GoodsData) {
  queryClient.setQueryData<GoodsData>(goodsKey(shopId), { goods, ingredients, boxContents, categories, tags, photoGallery });
}

/** The goods list; shared by the screens and background loading (D-073). */
export const goodsQuery = (shopId: string) =>
  queryOptions({
    queryKey: goodsKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'goods.list', { schema: goodsDataSchema, signal })).data,
    retry: worthRetrying,
  });

export function useGoods(shopId: string, enabled = true) {
  return useQuery({ ...goodsQuery(shopId), enabled });
}

export async function reorderGoods(shopId: string, goodIds: string[]) {
  return (await adminCall(shopId, 'goods.reorder', { schema: goodsDataSchema, payload: { goodIds } })).data;
}

export async function setGoodFeatured(shopId: string, goodId: string, featured: boolean) {
  return (await adminCall(shopId, 'goods.setFeatured', { schema: goodsDataSchema, payload: { goodId, featured } })).data;
}

/** Changes the same fields on many goods at once; goods that can't take a change come back in `skipped` (GOODS-BULK-01). */
export async function bulkUpdateGoods(shopId: string, goodIds: string[], changes: GoodsBulkChangesInput) {
  return (await adminCall(shopId, 'goods.bulkUpdate', { schema: goodsBulkUpdateDataSchema, payload: { goodIds, changes } })).data;
}

export async function removeGoodPhoto(shopId: string, payload: z.infer<typeof goodsRemoveImagePayload>) {
  return (await adminCall(shopId, 'goods.removeImage', { schema: goodsSaveDataSchema, payload })).data;
}

export async function reorderGoodPhotos(shopId: string, payload: z.infer<typeof goodsReorderImagesPayload>) {
  return (await adminCall(shopId, 'goods.reorderImages', { schema: goodsSaveDataSchema, payload })).data;
}

export async function saveIngredients(shopId: string, payload: GoodsSaveIngredientsInput) {
  return (await adminCall(shopId, 'goods.saveIngredients', { schema: goodsSaveDataSchema, payload })).data;
}

/** Renames an ingredient in every recipe that uses it (INGREDIENTS-01). */
export async function renameIngredient(shopId: string, from: string, to: string) {
  return (await adminCall(shopId, 'goods.renameIngredient', { schema: goodsRenameIngredientDataSchema, payload: { from, to } })).data;
}

/** Replaces what's in a box (BOX-01). */
export async function saveBox(shopId: string, payload: GoodsSaveBoxInput) {
  return (await adminCall(shopId, 'goods.saveBox', { schema: goodsSaveDataSchema, payload })).data;
}

/** Deletes an archived good or box for good; the script refuses one still in a box, a drop or an open order (GOODS-DELETE-01). */
export async function deleteGood(shopId: string, goodId: string) {
  return (await adminCall(shopId, 'goods.delete', { schema: goodsDataSchema, payload: { goodId } })).data;
}

/** Saves the good's method and notes in BakeDesk (FB-11). */
export async function saveRecipeText(shopId: string, payload: GoodsSaveRecipeTextInput) {
  return (await adminCall(shopId, 'goods.saveRecipeText', { schema: goodsSaveDataSchema, payload })).data;
}

/** The method and notes read out of the good's Google Doc, to check before saving; nothing is saved (FB-11). */
export async function readRecipeDoc(shopId: string, goodId: string) {
  return (await adminCall(shopId, 'goods.readRecipeDoc', { schema: recipeDocTextDataSchema, payload: { goodId } })).data;
}

/** Makes the good's printable Google Doc, or rewrites the one it has (FB-11). */
export async function createRecipeDoc(shopId: string, goodId: string) {
  return (await adminCall(shopId, 'goods.createRecipeDoc', { schema: goodsSaveDataSchema, payload: { goodId } })).data;
}

/** The recipe Doc as HTML; the key includes the Doc ID so a new Doc is fetched fresh. */
export function useRecipePreview(shopId: string, goodId: string, docId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['recipePreview', shopId, goodId, docId],
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'goods.recipePreview', { schema: recipePreviewDataSchema, payload: { goodId }, signal })).data.html,
    enabled,
    retry: worthRetrying,
  });
}
