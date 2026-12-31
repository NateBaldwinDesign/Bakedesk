/**
 * What the post preview shows (PREVIEW-01, D-260): the post as readers would see it, from the editor's unsaved values,
 * built with the same steps as the blog. Nothing here is saved or published.
 */
import { dateInTimezone } from '../logic/availability';
import { blogSlugFrom, type BlogAuthorProfile, type BlogIndex, type BlogListData, type PostRecord, type PostSummary } from '../logic/blogContracts';
import { blogIndex, publicAuthor } from '../logic/blogIndex';
import { photoUrlFor } from '../logic/drive';
import { postSummary } from '../logic/postText';
import type { PostFormValues } from './postForm';

/** The blog's public list as it is now, without the post being previewed (it's added back from the editor). */
export function previewIndex(list: BlogListData, timezone: string, savedId: string | undefined): BlogIndex {
  const others = [...list.posts, ...(list.pages ?? [])].filter((post) => post.postId !== savedId);
  return blogIndex(others, list.categories, timezone, list.author, list.home, list.ads ?? undefined, list.authors ?? []);
}

/** The post's picked author, or none for the default author (BLOG-AUTHORS-01). */
export const previewAuthor = (values: Pick<PostFormValues, 'authorId'>, list: Pick<BlogListData, 'authors'>): BlogAuthorProfile | undefined =>
  list.authors?.find((author) => author.authorId === values.authorId);

/** The post as the blog would list it, from the editor's values. A post that was never published is dated `now`. */
export function previewPost(values: PostFormValues, saved: PostRecord | undefined, list: BlogListData, timezone: string, now: Date): PostSummary {
  const publishedAt = saved?.publishedAt || now.toISOString();
  const title = values.title.trim();
  return {
    slug: values.slug.trim() || blogSlugFrom(title) || 'preview',
    title: title || 'Untitled post',
    excerpt: values.excerpt.trim(),
    summary: postSummary(values.body),
    categorySlug: list.categories.find((category) => category.blogCategoryId === values.blogCategoryId)?.slug ?? '',
    coverUrl: values.coverFileId ? values.coverUrl || photoUrlFor(values.coverFileId) : '',
    coverAlt: values.coverAlt,
    disclosure: values.disclosure,
    noAds: values.noAds,
    publishedAt,
    publishedOn: dateInTimezone(new Date(publishedAt), timezone),
    updatedAt: now.toISOString(),
    authorId: previewAuthor(values, list)?.authorId ?? '',
  };
}

/** The preview's index: the blog as it is, with the previewed post and its author in it, so its category shows in the menu. */
export function withPreviewPost(index: BlogIndex, post: PostSummary, author?: BlogAuthorProfile): BlogIndex {
  const authors = author ? [...index.authors.filter((item) => item.id !== author.authorId), publicAuthor(author)] : index.authors;
  return { ...index, authors, posts: [post, ...index.posts.filter((item) => item.slug !== post.slug)] };
}
