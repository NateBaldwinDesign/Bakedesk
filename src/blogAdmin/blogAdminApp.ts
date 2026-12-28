/**
 * The blog admin is its own Home Screen app on annathanfarms.com/admin (BLOG-05, D-232): it points the page at its
 * own manifest and Home Screen name, so adding it to the Home Screen opens the blog admin, not the shop admin.
 */
export const BLOG_ADMIN_MANIFEST = 'blog-admin.webmanifest';
export const blogAdminName = (appName: string) => `${appName} Blog`;

export function pointAtBlogAdminManifest(doc: Document = document, base = import.meta.env.BASE_URL) {
  const manifest = doc.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (manifest) manifest.href = `${base}${BLOG_ADMIN_MANIFEST}`;
  const title = doc.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
  if (title) title.content = blogAdminName(__APP_NAME__);
}
