/** Categories and tags, read and saved through the shop script (BK-07). Goods are sorted into categories and marked with tags. */
import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { categoriesDataSchema, tagsDataSchema, type CategoriesData, type TagsData } from '../../logic/setupContracts';
import { adminCall } from '../auth/authApi';
import { goodsKey } from '../goods/goodsApi';
import type { GoodsData } from '../../logic/goodsContracts';

export const categoriesKey = (shopId: string) => ['categories', shopId] as const;
export const tagsKey = (shopId: string) => ['tags', shopId] as const;

export interface CategoryChange {
  categoryId?: string;
  name: string;
  description: string;
  active: boolean;
}

export interface TagChange {
  tagId?: string;
  name: string;
  active: boolean;
}

export const saveCategory = async (shopId: string, category: CategoryChange) =>
  (await adminCall(shopId, 'categories.save', { schema: categoriesDataSchema, payload: { category } })).data;

export const reorderCategories = async (shopId: string, categoryIds: string[]) =>
  (await adminCall(shopId, 'categories.reorder', { schema: categoriesDataSchema, payload: { categoryIds } })).data;

export const saveTag = async (shopId: string, tag: TagChange) =>
  (await adminCall(shopId, 'tags.save', { schema: tagsDataSchema, payload: { tag } })).data;

export const reorderTags = async (shopId: string, tagIds: string[]) =>
  (await adminCall(shopId, 'tags.reorder', { schema: tagsDataSchema, payload: { tagIds } })).data;

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

export const categoriesQuery = (shopId: string) =>
  queryOptions({
    queryKey: categoriesKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'categories.list', { schema: categoriesDataSchema, signal })).data,
    retry: worthRetrying,
  });

export const tagsQuery = (shopId: string) =>
  queryOptions({
    queryKey: tagsKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'tags.list', { schema: tagsDataSchema, signal })).data,
    retry: worthRetrying,
  });

export const useCategories = (shopId: string) => useQuery(categoriesQuery(shopId));
export const useTags = (shopId: string) => useQuery(tagsQuery(shopId));

/** Keeps the goods list's copy of the categories in step, so the good editor's picker shows the change straight away. */
export function storeCategories(queryClient: QueryClient, shopId: string, data: CategoriesData) {
  queryClient.setQueryData(categoriesKey(shopId), data);
  queryClient.setQueryData<GoodsData>(goodsKey(shopId), (goods) =>
    goods && { ...goods, categories: data.categories.map(({ categoryId, name }) => ({ categoryId, name })) },
  );
}

/** The same for tags: the good editor lists only tags that are turned on. */
export function storeTags(queryClient: QueryClient, shopId: string, data: TagsData) {
  queryClient.setQueryData(tagsKey(shopId), data);
  queryClient.setQueryData<GoodsData>(goodsKey(shopId), (goods) =>
    goods && { ...goods, tags: data.tags.filter((tag) => tag.active).map(({ tagId, name }) => ({ tagId, name })) },
  );
}

/** The item called `name` in a saved list (names are unique, ignoring case). */
export const findByName = <T extends { name: string }>(items: T[], name: string): T | undefined =>
  items.find((item) => item.name.trim().toLowerCase() === name.trim().toLowerCase());
