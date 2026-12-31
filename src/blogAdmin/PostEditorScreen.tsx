/**
 * Write or change a blog post (BLOG-05). Laid out like WordPress: title and web address, cover, writing, then the
 * summary and category, with Save draft and Publish at the top (BLOG-07). Pages, like Our story, use the same editor
 * without a category, recipe, schedule or disclosure, and with a Show in menu switch (PAGES-01).
 */
import { lazy, Suspense, useEffect, useState, type ChangeEvent } from 'react';
import { Alert, Button, Checkbox, Group, Select, Skeleton, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useQueryClient } from '@tanstack/react-query';
import { IconAlertTriangle, IconChevronLeft, IconExternalLink, IconEye } from '@tabler/icons-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AFTER_SAVE, EditPage } from '../components/EditPage';
import { BakeryLoader } from '../components/BakeryLoader';
import { useOnline } from '../components/OfflineBanner';
import { showSaved } from '../components/savedToast';
import { useBlogSave } from './useBlogSave';
import { BLOG_LIMITS, blogSlugFrom, OUR_STORY_SLUG, type BlogListData, type PostKind, type PostRecord } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { blogErrorText, postPagePath, savePost, uploadPostPhoto, useBlog } from './blogAdminApi';
import { blogAdminPaths } from './blogAdminTabs';
import {
  firstPublishDay,
  justSaved,
  knownAuthor,
  lastAuthor,
  newPostValues,
  PAGES_UPDATE_TEXT,
  postActions,
  postDraft,
  postFormValues,
  postState,
  rememberAuthor,
  savedMessage,
  scheduledWhen,
  scheduleProblem,
  shopTimezone,
  slugDiffers,
  slugFollowsTitle,
  withSiteUpdate,
  type PostAction,
  type PostFormValues,
} from './postForm';
import { DISCLOSURE_TEXT } from '../blog/postParts';
import { DeletePost, useDeletePost } from './DeletePost';
import { PostCover } from './PostCover';
import { PostRecipeFields } from './PostRecipeFields';
import { ScheduleFields } from './ScheduleFields';

const PostBodyEditor = lazy(() => import('./PostBodyEditor'));
const PostPreview = lazy(() => import('./PostPreview'));
/** The Author picker's value for the default author, saved as a blank. */
const DEFAULT_AUTHOR = 'default';
const wrap = { overflowWrap: 'anywhere' } as const;

export function BackToPosts({ kind = 'post' }: { kind?: PostKind }) {
  return (
    <Button
      component={Link}
      to={kind === 'page' ? blogAdminPaths.pages : blogAdminPaths.posts}
      variant="subtle"
      leftSection={<IconChevronLeft aria-hidden size={20} />}
      mih={44}
      px="xs"
      style={{ alignSelf: 'flex-start' }}
    >
      {kind === 'page' ? 'Back to Pages' : 'Back to Posts'}
    </Button>
  );
}

export function PageEditorScreen() {
  return <PostEditorScreen kind="page" />;
}

export function PostEditorScreen({ kind = 'post' }: { kind?: PostKind }) {
  const { shopId } = useBlogAdminContext();
  const blog = useBlog(shopId);
  const [params] = useSearchParams();
  const postId = params.get('id') ?? undefined;
  const noun = kind === 'page' ? 'page' : 'post';
  const remove = useDeletePost(shopId, kind, postId);
  if (blog.isPending) return <BakeryLoader name={`Loading the ${noun}`} />;
  if (blog.isError && !blog.data) {
    return (
      <Stack gap="md">
        <BackToPosts kind={kind} />
        <Alert color={STATUS_COLOR.error} title={`Couldn’t load the ${noun}`}>
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{blogErrorText(blog.error)}</Text>
            <Button variant="light" onClick={() => void blog.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      </Stack>
    );
  }
  const records = kind === 'page' ? blog.data.pages : blog.data.posts;
  if (records === null) {
    return (
      <Stack gap="md">
        <BackToPosts kind={kind} />
        <Text c="dimmed">{PAGES_UPDATE_TEXT}</Text>
      </Stack>
    );
  }
  const saved = postId ? records.find((post) => post.postId === postId) : undefined;
  if (postId && !saved) {
    return (
      <Stack gap="md">
        <BackToPosts kind={kind} />
        <Text c="dimmed">{`This ${noun} isn’t here anymore.`}</Text>
      </Stack>
    );
  }
  return <PostForm key={postId ?? 'new'} shopId={shopId} data={blog.data} saved={saved} kind={kind} remove={remove} />;
}

function PostForm({
  shopId,
  data,
  saved,
  kind,
  remove,
}: {
  shopId: string;
  data: BlogListData;
  saved: PostRecord | undefined;
  kind: PostKind;
  remove: ReturnType<typeof useDeletePost>;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const [coverMissed, setCoverMissed] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const isPage = kind === 'page';
  const noun = isPage ? 'page' : 'post';
  // Our story's web address never changes, so the Read our full story button and menu always find it (PAGES-01).
  const slugLocked = saved?.slug === OUR_STORY_SLUG && isPage;
  // Scripts older than 0.121.0 don't send the shop's time zone, and can't schedule posts (BLOG-22).
  const canSchedule = data.timezone !== '' && !isPage;
  const timezone = shopTimezone(data.timezone);
  // Scripts older than 0.124.0 can't link a good's recipe (RECIPE-LINK-01).
  const canAddRecipe = data.recipeLinks && !isPage;
  // Scripts older than 0.123.0 have no ads settings, so no No ads switch (BLOG-23).
  const canStopAds = data.ads !== null;
  // Null for scripts older than 0.132.0, which have no authors (BLOG-AUTHORS-01).
  const authors = isPage ? null : data.authors;
  const form = useForm<PostFormValues>({
    initialValues: saved ? postFormValues(saved, timezone) : newPostValues(kind, lastAuthor(shopId, authors)),
    validate: { title: (title) => (title.trim() ? null : 'Add a title.') },
  });
  const was = saved ? postState(saved) : undefined;
  const published = saved?.status === 'published';
  const scheduling = canSchedule && !published && form.values.scheduled;
  const actions = postActions(was, scheduling);
  const save = useBlogSave({
    shopId,
    scope: [kind, saved?.postId ?? 'new'],
    what: (values: PostFormValues) => (values.title.trim() ? `“${values.title.trim()}”` : `the ${noun}`),
    mutationFn: (values: PostFormValues) => savePost(queryClient, shopId, postDraft(saved?.postId, values, canSchedule, canAddRecipe, canStopAds, kind, authors)),
    onSuccess: (list, values, here) => {
      const post = justSaved((isPage ? list.pages : list.posts) ?? [], saved?.postId);
      // The next new post on this device starts with this author. Fixing someone else's post doesn't change that.
      if (authors?.length && (!saved || saved.authorId !== values.authorId)) rememberAuthor(shopId, knownAuthor(authors, values.authorId));
      const now = post ? postState(post) : values.status;
      const message = savedMessage(was, now, kind);
      showSaved(withSiteUpdate(post && now === 'scheduled' ? `${message} for ${scheduledWhen(post.publishAt, timezone)}` : message, list.siteUpdate));
      // Moved on to another screen: the save still lands, but this closed form has nothing to update.
      if (!here) return;
      // A shop script older than 0.114.0 saves the post but not a cover chosen in the form.
      setCoverMissed(post !== undefined && post.coverFileId !== values.coverFileId);
      form.setInitialValues(post ? postFormValues(post, timezone) : values);
      form.reset();
      if (!saved && post) void navigate((isPage ? blogAdminPaths.page : blogAdminPaths.post)(post.postId), { replace: true, ...AFTER_SAVE });
    },
  });
  // Opened while an earlier save of this post was still going: show the saved version once it lands.
  const savedAt = saved?.updatedAt;
  useEffect(() => {
    if (!saved || form.isDirty()) return;
    form.setInitialValues(postFormValues(saved, timezone));
    form.reset();
    // Only when the shop's copy changes, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedAt]);
  const saveAs = (action: PostAction) =>
    form.onSubmit((values) => {
      const schedule = scheduling && action.status === 'draft';
      const problem = schedule ? scheduleProblem(values, timezone, new Date()) : null;
      if (problem) form.setFieldError(problem.field, problem.message);
      else save.mutate({ ...values, status: action.status, scheduled: schedule });
    });
  const changeScheduled = (event: ChangeEvent<HTMLInputElement>) => {
    const scheduled = event.currentTarget.checked;
    form.setFieldValue('scheduled', scheduled);
    if (scheduled && form.values.publishDate === '') form.setFieldValue('publishDate', firstPublishDay(new Date(), timezone));
  };
  const categories = data.categories.map((category) => ({ value: category.blogCategoryId, label: category.name }));
  const everPublished = Boolean(saved?.publishedAt);
  // The web address fills in from the title until the baker changes it by hand.
  const [slugLinked, setSlugLinked] = useState(() => !slugLocked && slugFollowsTitle(form.values, everPublished));
  const titleInput = form.getInputProps('title');
  const slugInput = form.getInputProps('slug');
  const changeTitle = (event: ChangeEvent<HTMLInputElement>) => {
    const title = event.currentTarget.value;
    form.setFieldValue('title', title);
    if (slugLinked) form.setFieldValue('slug', blogSlugFrom(title));
  };
  const changeSlug = (event: ChangeEvent<HTMLInputElement>) => {
    const slug = event.currentTarget.value;
    form.setFieldValue('slug', slug);
    setSlugLinked(slugFollowsTitle({ title: form.values.title, slug }, everPublished));
  };

  return (
    <EditPage
      back={<BackToPosts kind={kind} />}
      title={saved ? saved.title : `New ${noun}`}
      description={
        <Group gap="xs" justify="space-between" wrap="wrap">
          <Text c="dimmed" style={wrap}>
            {published
              ? 'Published. Changes show on the blog a few minutes after you update.'
              : saved && was === 'scheduled'
                ? `Scheduled for ${scheduledWhen(saved.publishAt, timezone)}. Only you can see it until then.`
                : 'A draft. Only you can see it until you publish it.'}
          </Text>
          <Group gap="xs">
            {/* PREVIEW-01: posts only, from what's typed now, saved or not. */}
            {!isPage && (
              <Button variant="light" size="compact-sm" leftSection={<IconEye aria-hidden size={16} />} onClick={() => setPreviewing(true)}>
                Preview
              </Button>
            )}
            {published && (
              <Button component="a" href={postPagePath(saved.slug)} target="_blank" rel="noopener" variant="light" size="compact-sm" rightSection={<IconExternalLink aria-hidden size={16} />}>
                {`View ${noun}`}
              </Button>
            )}
          </Group>
          {previewing && (
            <Suspense fallback={null}>
              <PostPreview shopId={shopId} values={form.values} saved={saved} list={data} timezone={timezone} onClose={() => setPreviewing(false)} />
            </Suspense>
          )}
        </Group>
      }
      save={{
        label: actions.primary.label,
        onSubmit: saveAs(actions.primary),
        dirty: form.isDirty(),
        // Scheduling again at the same time changes nothing.
        ready: !published && !(was === 'scheduled' && scheduling),
        saving: save.saving,
        disabled: !online || remove.saving,
        secondary: {
          label: actions.secondary.label,
          onClick: saveAs(actions.secondary),
          disabled: actions.secondary.status === 'draft' && saved !== undefined && !published && !form.isDirty(),
          loading: save.isPending && save.variables.status === actions.secondary.status,
        },
      }}
      feedback={
        (save.isError || coverMissed) && (
          <Alert color={STATUS_COLOR.error} title={save.isError ? `Couldn’t save the ${noun}` : 'The cover photo wasn’t saved'}>
            <Text size="sm" style={wrap}>
              {save.isError ? blogErrorText(save.error) : 'Your shop script needs an update before it can save cover photos this way. Update it, then add the photo again.'}
            </Text>
          </Alert>
        )
      }
    >
      <Stack gap="section">
        <Stack gap="lg">
          <TextInput label="Title" maxLength={BLOG_LIMITS.title} {...titleInput} onChange={changeTitle} />
          <Stack gap={6}>
            <TextInput
              label="Web address"
              description={
                slugLocked
                  ? 'Our story always lives at …/blog/our-story/, so the Read our full story button can find it.'
                  : everPublished
                    ? `The end of the ${noun}’s link, after …/blog/. Changing it stops old links working.`
                    : `The end of the ${noun}’s link, after …/blog/. Made from the title; change it if you like.`
              }
              readOnly={slugLocked}
              maxLength={BLOG_LIMITS.slug}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              {...slugInput}
              onChange={changeSlug}
            />
            {!slugLocked && slugDiffers(form.values) && (
              <Group gap={6} wrap="nowrap" c={STATUS_COLOR.warning}>
                <IconAlertTriangle size={16} aria-hidden />
                <Text size="sm" c="inherit">
                  The web address doesn’t match the title. That’s fine if you meant it.
                </Text>
              </Group>
            )}
          </Stack>
        </Stack>
        <Stack gap="lg">
          <PostCover
            shopId={shopId}
            value={{ fileId: form.values.coverFileId, url: form.values.coverUrl }}
            alt={form.values.coverAlt}
            onChange={({ fileId, url }) => form.setValues({ coverFileId: fileId, coverUrl: url })}
          />
          {form.values.coverFileId !== '' && (
            <TextInput
              label="Cover photo description"
              description="What the photo shows, for people who can’t see it, like “A lattice cherry pie on a wood table”."
              maxLength={BLOG_LIMITS.coverAlt}
              {...form.getInputProps('coverAlt')}
            />
          )}
        </Stack>
        <Suspense fallback={<Skeleton height={320} radius="md" />}>
          <PostBodyEditor
            value={form.values.body}
            onChange={(html) => form.setFieldValue('body', html)}
            uploadPhoto={async (image) => (await uploadPostPhoto(shopId, image)).url}
            error={form.errors.body as string | undefined}
          />
        </Suspense>
        {canAddRecipe && <PostRecipeFields form={form} shopId={shopId} />}
        <Stack gap="lg">
          <Textarea
            label="Summary"
            description={isPage ? 'One or two sentences for search results and shared links.' : 'One or two sentences for the blog’s list, search results and shared links.'}
            autosize
            minRows={2}
            maxLength={BLOG_LIMITS.excerpt}
            {...form.getInputProps('excerpt')}
          />
          {isPage ? (
            <Checkbox
              label="Show in menu"
              description="Adds this page to the menu on your shop and blog while it’s published."
              {...form.getInputProps('showInMenu', { type: 'checkbox' })}
            />
          ) : (
            <>
              {authors !== null && authors.length > 0 && (
                <Select
                  label="Author"
                  description="Readers see their name at the top of the post, and their photo and words under it."
                  data={[{ value: DEFAULT_AUTHOR, label: 'Default author' }, ...authors.map(({ authorId, name }) => ({ value: authorId, label: name }))]}
                  allowDeselect={false}
                  {...form.getInputProps('authorId')}
                  value={knownAuthor(authors, form.values.authorId) || DEFAULT_AUTHOR}
                  onChange={(value) => form.setFieldValue('authorId', value === null || value === DEFAULT_AUTHOR ? '' : value)}
                />
              )}
              <Select
                label="Category"
                description={categories.length ? 'Readers can see every post in a category together.' : 'Add categories, like Recipes, from the Posts page.'}
                data={categories}
                clearable
                placeholder="No category"
                {...form.getInputProps('blogCategoryId')}
                value={form.values.blogCategoryId || null}
                onChange={(value) => form.setFieldValue('blogCategoryId', value ?? '')}
              />
              <Checkbox
                label="Show the affiliate disclosure"
                description={`Tick this when the post has links that may earn a commission. Readers see: “${DISCLOSURE_TEXT}”`}
                {...form.getInputProps('disclosure', { type: 'checkbox' })}
              />
            </>
          )}
          {canStopAds && (
            <Checkbox
              label={`No ads on this ${noun}`}
              description={
                isPage
                  ? 'Keeps Google ads off this page, even when ads are on in Settings > Ads. Pages start with ads off.'
                  : 'Keeps Google ads off this post, even when ads are on in Settings > Ads.'
              }
              {...form.getInputProps('noAds', { type: 'checkbox' })}
            />
          )}
        </Stack>
        {canSchedule && !published && (
          <Stack gap="md">
            <Checkbox
              label="Publish later"
              description={
                was === 'scheduled'
                  ? 'Untick this and tap Save draft to cancel the schedule.'
                  : 'Pick a day and time, then tap Schedule. The post publishes by itself and the blog updates a few minutes later.'
              }
              checked={form.values.scheduled}
              onChange={changeScheduled}
            />
            {form.values.scheduled && (
              <ScheduleFields timezone={timezone} day={form.getInputProps('publishDate')} time={form.getInputProps('publishTime')} />
            )}
          </Stack>
        )}
        {saved && !slugLocked && <DeletePost post={saved} disabled={!online || save.saving} remove={remove} />}
      </Stack>
    </EditPage>
  );
}
