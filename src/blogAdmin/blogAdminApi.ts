/** The blog admin's reads and saves, through the shop script (BLOG-05). */
import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../api/client';
import { blogListDataSchema, blogPhotoDataSchema, blogUpdateSiteDataSchema, type BlogHeadingStyle, type BlogHomeDraft, type BlogListData } from '../logic/blogContracts';
import type { HeroIconName } from '../logic/heroIcons';
import { adminCall } from '../admin/auth/authApi';

export const blogKey = (shopId: string) => ['blog', shopId] as const;

export const blogQuery = (shopId: string) =>
  queryOptions({
    queryKey: blogKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'blog.list', { schema: blogListDataSchema, signal })).data,
    retry: (failures, error) => !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1,
  });

export const useBlog = (shopId: string) => useQuery(blogQuery(shopId));

/** Every save replies with the whole list, which replaces the saved copy. */
async function change(client: QueryClient, shopId: string, action: string, payload: unknown): Promise<BlogListData> {
  const data = (await adminCall(shopId, action, { schema: blogListDataSchema, payload })).data;
  client.setQueryData(blogKey(shopId), data);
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
}

export const savePost = (client: QueryClient, shopId: string, post: PostDraft) => change(client, shopId, 'blog.savePost', { post });

/** What the admin sends to save a category; scripts older than 0.118.0 ignore the cover, icons and heading (BLOG-17). */
export interface CategoryDraft {
  blogCategoryId?: string;
  name: string;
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
export const saveHome = (client: QueryClient, shopId: string, home: BlogHomeDraft) => change(client, shopId, 'blog.saveHome', home);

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
export const blogAdminPaths = {
  posts: '/admin',
  newPost: '/admin/post',
  post: (postId: string) => `/admin/post?id=${encodeURIComponent(postId)}`,
  categories: '/admin/categories',
  settings: '/admin/settings',
  author: '/admin/settings/author',
  home: '/admin/settings/home',
  brand: '/admin/settings/brand',
  appearance: '/admin/settings/appearance',
} as const;
