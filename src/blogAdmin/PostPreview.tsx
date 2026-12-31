/**
 * The post preview (PREVIEW-01, D-260): the post as readers would see it, from the editor's unsaved values, full screen
 * over the editor so nothing typed is lost. It's built from the blog's own page parts and its writing is cleaned by the
 * same steps as the blog build. Only the signed-in baker sees it; nothing is saved, published or sent to Google's ads.
 */
import { useMemo, type MouseEvent } from 'react';
import DOMPurify from 'dompurify';
import { Alert, Button, Group, Modal, Skeleton, Stack, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { IconChevronLeft } from '@tabler/icons-react';
import { callShop } from '../api/client';
import { adsActive } from '../logic/blogAds';
import type { BlogListData, PostRecord } from '../logic/blogContracts';
import { storefrontDataSchema } from '../logic/storefrontContracts';
import { previewAdSpaces } from '../blog/adSlots';
import { BlogHeader } from '../blog/BlogHeader';
import { blogMenu } from '../blog/blogMenu';
import { finishPostBody, POST_PURIFY } from '../blog/postBody';
import { postHeadings } from '../blog/postParts';
import { BlogPostPage, type BlogSiteProps } from '../blog/pages';
import { SITE } from '../siteConfig';
import { storyHref } from '../siteMenu';
import { STATUS_COLOR } from '../theme/shopTheme';
import { blogErrorText, postPagePath, useRecipeGoods } from './blogAdminApi';
import type { PostFormValues } from './postForm';
import { previewAuthor, previewIndex, previewPost, withPreviewPost } from './previewParts';
import css from './PostPreview.module.css';

export interface PostPreviewProps {
  shopId: string;
  values: PostFormValues;
  saved: PostRecord | undefined;
  list: BlogListData;
  timezone: string;
  onClose: () => void;
}

/** The writing as the blog would show it, with a labelled empty box where each ad would go. */
export function previewBody(html: string, showAds: boolean): string {
  const clean = DOMPurify.sanitize(html, POST_PURIFY);
  return previewAdSpaces(finishPostBody(document.implementation.createHTMLDocument(''), clean), showAds);
}

/** Links go nowhere in the preview, so the baker never leaves the editor; a jump link scrolls within it. */
function keepLinksStill(event: MouseEvent<HTMLElement>) {
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  if (!link) return;
  event.preventDefault();
  const href = link.getAttribute('href') ?? '';
  if (href.startsWith('#')) event.currentTarget.querySelector(`[id="${CSS.escape(href.slice(1))}"]`)?.scrollIntoView({ behavior: 'smooth' });
}

export default function PostPreview({ shopId, values, saved, list, timezone, onClose }: PostPreviewProps) {
  const shop = useQuery({
    queryKey: ['previewShop', shopId],
    queryFn: async ({ signal }) =>
      (
        await callShop(shopId, 'storefront.get', {
          schema: storefrontDataSchema,
          signal,
        })
      ).data,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const recipes = useRecipeGoods(shopId);
  const body = useMemo(() => previewBody(values.body, !values.noAds), [values.body, values.noAds]);
  const recipe = values.recipeGoodId ? (recipes.data?.goods.find((good) => good.goodId === values.recipeGoodId)?.card ?? null) : null;
  const adsOff = !values.noAds && !(list.ads !== null && adsActive(list.ads));

  let page;
  if (shop.data) {
    const data = shop.data;
    const now = new Date();
    const post = previewPost(values, saved, list, timezone, now);
    const index = withPreviewPost(previewIndex(list, timezone, saved?.postId), post, previewAuthor(values, list));
    const site: BlogSiteProps = { data, shopUrl: SITE.shopOrigin, year: now.getFullYear(), hasAbout: data.shop.aboutText.trim() !== '', storyUrl: storyHref('/blog/', index.pages) };
    page = (
      <div onClickCapture={keepLinksStill}>
        <BlogHeader shop={data.shop} menu={blogMenu(index, { inCategory: post.categorySlug })} />
        <BlogPostPage
          site={site}
          index={index}
          post={post}
          url={`${window.location.origin}${postPagePath(post.slug)}`}
          headings={postHeadings(body)}
          recipe={recipe}
          // The writing, cleaned by DOMPurify and the blog's own steps above, shown only to the signed-in baker (D-260).
          body={<div className={css.writing} dangerouslySetInnerHTML={{ __html: body }} />}
        />
      </div>
    );
  } else if (shop.isError) {
    page = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load the preview" m="md">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{blogErrorText(shop.error)}</Text>
          <Button variant="light" onClick={() => void shop.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else {
    page = (
      <Stack gap="md" p="md" aria-label="Loading the preview">
        <Skeleton height={56} />
        <Skeleton height={40} width="70%" />
        <Skeleton height={240} />
        <Skeleton height={16} />
        <Skeleton height={16} width="85%" />
      </Stack>
    );
  }

  return (
    <Modal.Root opened onClose={onClose} fullScreen classNames={{ content: css.content, body: css.body }}>
      <Modal.Content>
        <Modal.Header className={css.bar}>
          <Group gap="xs" wrap="wrap" w="100%">
            <Button variant="subtle" leftSection={<IconChevronLeft aria-hidden size={20} />} mih={44} px="xs" onClick={onClose}>
              Back to editing
            </Button>
            <Stack gap={0} style={{ flex: 1, minWidth: '12rem' }}>
              <Modal.Title fw={600}>Preview</Modal.Title>
              <Text size="sm" c="dimmed">
                {`Only you can see this. Links are off${adsOff ? ', and ad spaces show where ads will go once ads are on' : ''}.`}
              </Text>
            </Stack>
          </Group>
        </Modal.Header>
        <Modal.Body>{page}</Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}
