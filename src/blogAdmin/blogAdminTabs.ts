import { IconCategory, IconNotes, IconSettings } from '@tabler/icons-react';

/** The blog admin's addresses. */
export const blogAdminPaths = {
  posts: '/admin',
  newPost: '/admin/post',
  post: (postId: string) => `/admin/post?id=${encodeURIComponent(postId)}`,
  categories: '/admin/categories',
  settings: '/admin/settings',
  author: '/admin/settings/author',
  home: '/admin/settings/home',
  ads: '/admin/settings/ads',
  brand: '/admin/settings/brand',
  appearance: '/admin/settings/appearance',
} as const;

/** The blog admin's main pages, like the shop admin's (BLOG-16). */
export const BLOG_ADMIN_TABS = [
  { to: '/admin', label: 'Posts', Icon: IconNotes },
  { to: '/admin/categories', label: 'Categories', Icon: IconCategory },
  { to: '/admin/settings', label: 'Settings', Icon: IconSettings },
] as const;

/** Posts also covers writing a post; the other tabs cover the pages under them. */
export function isBlogTabActive(to: string, pathname: string): boolean {
  if (to === '/admin') return pathname === '/admin' || pathname === '/admin/' || pathname.startsWith('/admin/post');
  return pathname === to || pathname.startsWith(`${to}/`);
}
