/**
 * Write or change a blog post (BLOG-05). Laid out like WordPress: title and web address, cover, writing, then the
 * summary and category, with Save draft and Publish at the top (BLOG-07).
 */
import { lazy, Suspense, useState, type ChangeEvent } from 'react';
import { Alert, Button, Checkbox, Group, Select, Skeleton, Stack, Text, TextInput, Textarea } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconAlertTriangle, IconChevronLeft, IconExternalLink } from '@tabler/icons-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AFTER_SAVE, EditPage } from '../components/EditPage';
import { BakeryLoader } from '../components/BakeryLoader';
import { useOnline } from '../components/OfflineBanner';
import { showSaved } from '../components/savedToast';
import { BLOG_LIMITS, blogSlugFrom, type BlogListData, type PostRecord } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { blogErrorText, postPagePath, savePost, uploadPostPhoto, useBlog } from './blogAdminApi';
import { blogAdminPaths } from './blogAdminTabs';
import {
  firstPublishDay,
  justSaved,
  newPostValues,
  postActions,
  postDraft,
  postFormValues,
  postState,
  recipeValidation,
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
import { dateIn } from '../logic/farmstand';
import { DISCLOSURE_TEXT } from '../blog/postParts';
import { PostCover } from './PostCover';
import { PostRecipeFields } from './PostRecipeFields';

const PostBodyEditor = lazy(() => import('./PostBodyEditor'));
const wrap = { overflowWrap: 'anywhere' } as const;

export function BackToPosts() {
  return (
    <Button component={Link} to={blogAdminPaths.posts} variant="subtle" leftSection={<IconChevronLeft aria-hidden size={20} />} mih={44} px="xs" style={{ alignSelf: 'flex-start' }}>
      Back to Posts
    </Button>
  );
}

export function PostEditorScreen() {
  const { shopId } = useBlogAdminContext();
  const blog = useBlog(shopId);
  const [params] = useSearchParams();
  const postId = params.get('id') ?? undefined;
  if (blog.isPending) return <BakeryLoader name="Loading the post" />;
  if (blog.isError && !blog.data) {
    return (
      <Stack gap="md">
        <BackToPosts />
        <Alert color={STATUS_COLOR.error} title="Couldn’t load the post">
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
  const saved = postId ? blog.data.posts.find((post) => post.postId === postId) : undefined;
  if (postId && !saved) {
    return (
      <Stack gap="md">
        <BackToPosts />
        <Text c="dimmed">This post isn’t here anymore.</Text>
      </Stack>
    );
  }
  return <PostForm key={postId ?? 'new'} shopId={shopId} data={blog.data} saved={saved} />;
}

function PostForm({ shopId, data, saved }: { shopId: string; data: BlogListData; saved: PostRecord | undefined }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const [coverMissed, setCoverMissed] = useState(false);
  // Scripts older than 0.121.0 don't send the shop's time zone, and can't schedule posts (BLOG-22).
  const canSchedule = data.timezone !== '';
  const timezone = shopTimezone(data.timezone);
  // Scripts older than 0.122.0 can't keep a recipe card (BLOG-24).
  const canAddRecipe = data.recipeCards;
  // Scripts older than 0.123.0 have no ads settings, so no No ads switch (BLOG-23).
  const canStopAds = data.ads !== null;
  const form = useForm<PostFormValues>({
    initialValues: saved ? postFormValues(saved, timezone) : newPostValues(),
    validate: { title: (title) => (title.trim() ? null : 'Add a title.'), ...recipeValidation },
  });
  const was = saved ? postState(saved) : undefined;
  const published = saved?.status === 'published';
  const scheduling = canSchedule && !published && form.values.scheduled;
  const actions = postActions(was, scheduling);
  const save = useMutation({
    mutationFn: (values: PostFormValues) => savePost(queryClient, shopId, postDraft(saved?.postId, values, canSchedule, canAddRecipe, canStopAds)),
    onSuccess: (list, values) => {
      const post = justSaved(list.posts, saved?.postId);
      // A shop script older than 0.114.0 saves the post but not a cover chosen in the form.
      setCoverMissed(post !== undefined && post.coverFileId !== values.coverFileId);
      const now = post ? postState(post) : values.status;
      const message = savedMessage(was, now);
      showSaved(withSiteUpdate(post && now === 'scheduled' ? `${message} for ${scheduledWhen(post.publishAt, timezone)}` : message, list.siteUpdate));
      form.setInitialValues(post ? postFormValues(post, timezone) : values);
      form.reset();
      if (!saved && post) void navigate(blogAdminPaths.post(post.postId), { replace: true, ...AFTER_SAVE });
    },
  });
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
  const [slugLinked, setSlugLinked] = useState(() => slugFollowsTitle(form.values, everPublished));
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
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <EditPage
      back={<BackToPosts />}
      title={saved ? saved.title : 'New post'}
      description={
        <Group gap="xs" justify="space-between" wrap="wrap">
          <Text c="dimmed" style={wrap}>
            {published
              ? 'Published. Changes show on the blog a few minutes after you update.'
              : saved && was === 'scheduled'
                ? `Scheduled for ${scheduledWhen(saved.publishAt, timezone)}. Only you can see it until then.`
                : 'A draft. Only you can see it until you publish it.'}
          </Text>
          {published && (
            <Button component="a" href={postPagePath(saved.slug)} target="_blank" rel="noopener" variant="light" size="compact-sm" rightSection={<IconExternalLink aria-hidden size={16} />}>
              View post
            </Button>
          )}
        </Group>
      }
      save={{
        label: actions.primary.label,
        onSubmit: saveAs(actions.primary),
        dirty: form.isDirty(),
        // Scheduling again at the same time changes nothing.
        ready: !published && !(was === 'scheduled' && scheduling),
        saving: save.isPending,
        disabled: !online,
        secondary: {
          label: actions.secondary.label,
          onClick: saveAs(actions.secondary),
          disabled: actions.secondary.status === 'draft' && saved !== undefined && !published && !form.isDirty(),
          loading: save.isPending && save.variables.status === actions.secondary.status,
        },
      }}
      feedback={
        (save.isError || coverMissed) && (
          <Alert color={STATUS_COLOR.error} title={save.isError ? 'Couldn’t save the post' : 'The cover photo wasn’t saved'}>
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
                everPublished
                  ? 'The end of the post’s link, after …/blog/. Changing it stops old links working.'
                  : 'The end of the post’s link, after …/blog/. Made from the title; change it if you like.'
              }
              maxLength={BLOG_LIMITS.slug}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              {...slugInput}
              onChange={changeSlug}
            />
            {slugDiffers(form.values) && (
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
        {canAddRecipe && <PostRecipeFields form={form} shopId={shopId} online={online} />}
        <Stack gap="lg">
          <Textarea
            label="Summary"
            description="One or two sentences for the blog’s list, search results and shared links."
            autosize
            minRows={2}
            maxLength={BLOG_LIMITS.excerpt}
            {...form.getInputProps('excerpt')}
          />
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
          {canStopAds && (
            <Checkbox
              label="No ads on this post"
              description="Keeps Google ads off this post, even when ads are on in Settings > Ads."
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
              <Stack gap="xs">
                <Group grow align="flex-start" wrap="wrap">
                  <TextInput label="Day" type="date" min={dateIn(new Date(), timezone)} miw={150} {...form.getInputProps('publishDate')} />
                  <TextInput label="Time" type="time" miw={120} {...form.getInputProps('publishTime')} />
                </Group>
                {timezone !== deviceZone && (
                  <Text size="sm" c="dimmed" style={wrap}>
                    Times are in your shop’s time zone ({timezone.replace(/_/g, ' ')}).
                  </Text>
                )}
              </Stack>
            )}
          </Stack>
        )}
      </Stack>
    </EditPage>
  );
}
