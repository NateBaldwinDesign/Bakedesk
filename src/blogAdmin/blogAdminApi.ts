/** The blog admin's reads and saves, through the shop script (BLOG-05). */
import { queryOptions, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../api/client';
import {
  blogBulkDataSchema,
  blogListDataSchema,
  blogPhotoDataSchema,
  blogRecipeGoodsDataSchema,
  blogUpdateSiteDataSchema,
  type BlogAuthorProfileDraft,
  type BlogBulkChange,
  type BlogBulkData,
  type BlogHeadingStyle,
  type BlogHomeDraft,
  type BlogListData,
  type PostKind,
  type PostSchedule,
} from '../logic/blogContracts';
import type { BlogAds } from '../logic/blogAds';
import type { HeroIconName } from '../logic/heroIcons';
import { adminCall } from '../admin/auth/authApi';

export const blogKey = (shopId: string) => ['blog', shopId] as const;

/** The first part of every blog admin save's key, so the header can tell when any save is still going (SAVE-APP-01). */
export const blogSaveKey = (shopId: string) => ['blogSave', shopId] as const;

/** How many saves have finished per shop, so a list that started loading before one finished can't undo it (SAVE-APP-01). */
const savesFinished = new Map<string, number>();
const finishedCount = (shopId: string) => savesFinished.get(shopId) ?? 0;

export const blogQuery = (shopId: string, client?: QueryClient) =>
  queryOptions({
    queryKey: blogKey(shopId),
    queryFn: async ({ signal }) => {
      const before = finishedCount(shopId);
      const data = (await adminCall(shopId, 'blog.list', { schema: blogListDataSchema, signal })).data;
      // A save finished while this list was loading: the shop may have read the list before the save, so keep the save's newer copy.
      const kept = finishedCount(shopId) !== before ? client?.getQueryData<BlogListData>(blogKey(shopId)) : undefined;
      return kept ?? data;
    },
    retry: (failures, error) => !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1,
  });

export function useBlog(shopId: string) {
  const client = useQueryClient();
  return useQuery(blogQuery(shopId, client));
}

/** Every save replies with the whole list, which replaces the saved copy. */
async function change(client: QueryClient, shopId: string, action: string, payload: unknown): Promise<BlogListData> {
  const data = (await adminCall(shopId, action, { schema: blogListDataSchema, payload })).data;
  keepList(client, shopId, data);
  return data;
}

function keepList(client: QueryClient, shopId: string, list: BlogListData): void {
  savesFinished.set(shopId, finishedCount(shopId) + 1);
  client.setQueryData(blogKey(shopId), list);
}

/** Changes several posts at once, and says which changed and which were left out (BLOG-BULK-01). */
async function bulkChange(client: QueryClient, shopId: string, action: string, payload: unknown): Promise<BlogBulkData> {
  const data = (await adminCall(shopId, action, { schema: blogBulkDataSchema, payload })).data;
  keepList(client, shopId, blogListDataSchema.parse(data));
  return data;
}

export interface PostDraft {
  postId?: string;
  title: string;
  slug: string;
  excerpt: string;
  blogCategoryId: string;
  status: 'draft' | 'published';
  body: string;
  coverAlt: string;
  disclosure: boolean;
  coverFileId: string;
  /** A draft's day and time to publish by itself, or null to cancel; scripts older than 0.121.0 ignore it (BLOG-22). */
  publishAt?: PostSchedule | null;
  /** The good whose recipe is the post's card, or blank for none; only sent to scripts from 0.124.0 (RECIPE-LINK-01). */
  recipeGoodId?: string;
  /** Who wrote it, or blank for the default author; only sent to scripts from 0.132.0 (BLOG-AUTHORS-01). */
  authorId?: string;
  /** True keeps ads off this post; only sent to scripts from 0.123.0 (BLOG-23). */
  noAds?: boolean;
  /** Only for a Page, which needs a script from 0.126.0 (PAGES-01). */
  kind?: PostKind;
  showInMenu?: boolean;
}

/** The shop's goods that have a recipe, each with the card it would show, for the post editor's Recipe picker (RECIPE-LINK-01). */
export const useRecipeGoods = (shopId: string) =>
  useQuery({
    queryKey: ['blogRecipeGoods', shopId] as const,
    queryFn: async ({ signal }) => (await adminCall(shopId, 'blog.recipeGoods', { schema: blogRecipeGoodsDataSchema, signal })).data,
    retry: 1,
  });

export const savePost = (client: QueryClient, shopId: string, post: PostDraft) => change(client, shopId, 'blog.savePost', { post });

/** Publishes, schedules or unpublishes several posts; needs a script from 0.129.0 (BLOG-BULK-01). */
export const bulkUpdatePosts = (client: QueryClient, shopId: string, postIds: string[], to: BlogBulkChange) =>
  bulkChange(client, shopId, 'blog.bulkUpdatePosts', { postIds, change: to });

/** Deletes posts or pages for good; needs a script from 0.129.0 (BLOG-BULK-01). */
export const deletePosts = (client: QueryClient, shopId: string, postIds: string[]) => bulkChange(client, shopId, 'blog.deletePosts', { postIds });

/**
 * What the admin sends to save a category; scripts older than 0.118.0 ignore the cover, icons and heading (BLOG-17),
 * and older than 0.120.0 the invitation (BLOG-28).
 */
export interface CategoryDraft {
  blogCategoryId?: string;
  name: string;
  invitation: string;
  description: string;
  coverFileId: string;
  icons: HeroIconName[];
  headingStyle: BlogHeadingStyle;
}

export const saveCategory = (client: QueryClient, shopId: string, category: CategoryDraft) =>
  change(client, shopId, 'blog.saveCategory', { category });

/** The About the author words and photo under every post (BLOG-14). */
export const saveAuthor = (client: QueryClient, shopId: string, author: { text: string; imageFileId: string }) =>
  change(client, shopId, 'blog.saveAuthor', author);
/** Adds or changes one of the blog's authors; needs a script from 0.132.0 (BLOG-AUTHORS-01). */
export const saveAuthorProfile = (client: QueryClient, shopId: string, author: BlogAuthorProfileDraft) =>
  change(client, shopId, 'blog.saveAuthorProfile', { author });
/** Deletes an author; their posts go back to the default author. */
export const deleteAuthor = (client: QueryClient, shopId: string, authorId: string) => change(client, shopId, 'blog.deleteAuthor', { authorId });
export const saveHome = (client: QueryClient, shopId: string, home: BlogHomeDraft) => change(client, shopId, 'blog.saveHome', home);
/** Settings > Ads: the AdSense IDs and the Ads switch (BLOG-23). */
export const saveAds = (client: QueryClient, shopId: string, ads: BlogAds) => change(client, shopId, 'blog.saveAds', ads);

/** Saves a photo for inside a post and gives back its web address. */
export const uploadPostPhoto = async (shopId: string, image: string) =>
  (await adminCall(shopId, 'blog.uploadPhoto', { schema: blogPhotoDataSchema, payload: { image } })).data;

/** Asks the shop script to rebuild the public blog now (BLOG-06). */
export const updateBlogSite = async (shopId: string) =>
  (await adminCall(shopId, 'blog.updateSite', { schema: blogUpdateSiteDataSchema, payload: {} })).data.siteUpdate;

/** Plain words for a failed read or save. An older shop script doesn't know the blog photo actions yet. */
export function blogErrorText(error: unknown): string {
  if (error instanceof ApiError && error.code === 'NOT_FOUND' && /action/i.test(error.message)) {
    return 'Update your shop script to the newest version to use this. The setup guide shows how.';
  }
  // The script names what is wrong, like a web address another post already uses.
  if (error instanceof ApiError && (error.code === 'CONFLICT' || error.code === 'BAD_REQUEST' || error.code === 'NOT_FOUND')) return error.message;
  return friendlyError(error);
}

export const postPagePath = (slug: string) => `/blog/${slug}/`;
