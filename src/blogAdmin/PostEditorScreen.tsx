/** Write or change a blog post (BLOG-05). Published posts appear on the blog after the next site update. */
import { lazy, Suspense } from 'react';
import { Alert, Button, SegmentedControl, Select, Skeleton, Stack, Text, TextInput, Textarea, Input } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconChevronLeft, IconExternalLink } from '@tabler/icons-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AFTER_SAVE, EditPage } from '../components/EditPage';
import { BakeryLoader } from '../components/BakeryLoader';
import { useOnline } from '../components/OfflineBanner';
import { showSaved } from '../components/savedToast';
import { BLOG_LIMITS, blogSlugFrom, type BlogListData, type PostRecord } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { blogAdminPaths, blogErrorText, postPagePath, savePost, uploadPostPhoto, useBlog } from './blogAdminApi';
import { justSaved, newPostValues, postDraft, postFormValues, saveLabel, savedMessage, withSiteUpdate, type PostFormValues, type PostStatus } from './postForm';
import { PostCover } from './PostCover';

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
  const form = useForm<PostFormValues>({
    initialValues: saved ? postFormValues(saved) : newPostValues(),
    validate: { title: (title) => (title.trim() ? null : 'Add a title.') },
  });
  const save = useMutation({
    mutationFn: (values: PostFormValues) => savePost(queryClient, shopId, postDraft(saved?.postId, values)),
    onSuccess: (list, values) => {
      const post = justSaved(list.posts, saved?.postId);
      showSaved(withSiteUpdate(savedMessage(saved?.status, values.status), list.siteUpdate));
      form.setInitialValues(post ? postFormValues(post) : values);
      form.reset();
      if (!saved && post) void navigate(blogAdminPaths.post(post.postId), { replace: true, ...AFTER_SAVE });
    },
  });
  const categories = data.categories.map((category) => ({ value: category.blogCategoryId, label: category.name }));
  const slugPreview = form.values.slug.trim() || blogSlugFrom(form.values.title) || 'pie-crust-tips';

  return (
    <EditPage
      back={<BackToPosts />}
      title={saved ? saved.title : 'New post'}
      description={saved?.status === 'published' ? 'Published. Changes show on the blog after the next site update, in a few minutes.' : 'A draft. Only you can see it until you publish it.'}
      save={{
        label: saveLabel(saved?.status, form.values.status),
        onSubmit: form.onSubmit((values) => save.mutate(values)),
        dirty: form.isDirty(),
        saving: save.isPending,
        disabled: !online,
      }}
      feedback={
        save.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t save the post">
            <Text size="sm" style={wrap}>
              {blogErrorText(save.error)}
            </Text>
          </Alert>
        )
      }
      after={
        saved?.status === 'published' && (
          <Button component="a" href={postPagePath(saved.slug)} target="_blank" rel="noopener" variant="subtle" size="compact-sm" rightSection={<IconExternalLink aria-hidden size={16} />}>
            View on the blog
          </Button>
        )
      }
    >
      <Stack gap="section">
        <Stack gap="lg">
          <Input.Wrapper label="Show on the blog" description="Drafts stay private. Published posts are on the blog after the next site update.">
            <SegmentedControl
              fullWidth
              mt={4}
              value={form.values.status}
              onChange={(value) => form.setFieldValue('status', value as PostStatus)}
              data={[
                { value: 'draft', label: 'Draft' },
                { value: 'published', label: 'Published' },
              ]}
            />
          </Input.Wrapper>
          <TextInput label="Title" maxLength={BLOG_LIMITS.title} {...form.getInputProps('title')} />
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
          <Textarea
            label="Summary"
            description="One or two sentences for the blog’s list, search results and shared links."
            autosize
            minRows={2}
            maxLength={BLOG_LIMITS.excerpt}
            {...form.getInputProps('excerpt')}
          />
        </Stack>
        <Suspense fallback={<Skeleton height={320} radius="md" />}>
          <PostBodyEditor
            value={form.values.body}
            onChange={(html) => form.setFieldValue('body', html)}
            uploadPhoto={async (image) => (await uploadPostPhoto(shopId, image)).url}
            error={form.errors.body as string | undefined}
          />
        </Suspense>
        <Stack gap="lg">
          <PostCover shopId={shopId} postId={saved?.postId ?? ''} coverUrl={saved?.coverUrl ?? ''} alt={form.values.coverAlt} />
          <TextInput
            label="Cover photo description"
            description="What the photo shows, for people who can’t see it, like “A lattice cherry pie on a wood table”."
            maxLength={BLOG_LIMITS.coverAlt}
            {...form.getInputProps('coverAlt')}
          />
          <TextInput
            label="Web address"
            description={`The end of the post’s link: …/blog/${slugPreview}/. Leave it blank to make one from the title. Changing it stops old links working.`}
            maxLength={BLOG_LIMITS.slug}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            {...form.getInputProps('slug')}
          />
        </Stack>
      </Stack>
    </EditPage>
  );
}
