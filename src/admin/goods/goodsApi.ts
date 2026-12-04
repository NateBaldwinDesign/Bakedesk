/** The Goods screen's data, through the shop script (plan Section 7, P3-T01). */
import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import {
  goodsBulkUpdateDataSchema,
  goodsDataSchema,
  goodsSaveDataSchema,
  recipePreviewDataSchema,
  type GoodsBulkChangesInput,
  type GoodsData,
  type GoodsSaveBoxInput,
  type GoodsSaveIngredientsInput,
  type GoodsSaveInput,
  type GoodsUploadImageInput,
} from '../../logic/goodsContracts';
import { adminCall } from '../auth/authApi';

export const goodsKey = (shopId: string) => ['goods', shopId];

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && error.code === 'UNAUTHORIZED') && failures < 1;

/** Every goods action replies with the whole list, so the screen updates without loading it again. */
export function storeGoods(queryClient: QueryClient, shopId: string, { goods, ingredients, boxContents, categories, tags }: GoodsData) {
  queryClient.setQueryData<GoodsData>(goodsKey(shopId), { goods, ingredients, boxContents, categories, tags });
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

export async function saveGood(shopId: string, good: GoodsSaveInput) {
  return (await adminCall(shopId, 'goods.save', { schema: goodsSaveDataSchema, payload: { good } })).data;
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

export async function uploadGoodPhoto(shopId: string, payload: GoodsUploadImageInput) {
  return (await adminCall(shopId, 'goods.uploadImage', { schema: goodsSaveDataSchema, payload })).data;
}

export async function saveIngredients(shopId: string, payload: GoodsSaveIngredientsInput) {
  return (await adminCall(shopId, 'goods.saveIngredients', { schema: goodsSaveDataSchema, payload })).data;
}

/** Replaces what's in a box (BOX-01). */
export async function saveBox(shopId: string, payload: GoodsSaveBoxInput) {
  return (await adminCall(shopId, 'goods.saveBox', { schema: goodsSaveDataSchema, payload })).data;
}

/** Deletes an archived good or box for good; the script refuses one still in a box, a drop or an open order (GOODS-DELETE-01). */
export async function deleteGood(shopId: string, goodId: string) {
  return (await adminCall(shopId, 'goods.delete', { schema: goodsDataSchema, payload: { goodId } })).data;
}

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
