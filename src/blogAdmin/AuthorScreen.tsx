/**
 * About the author (BLOG-14): the words and photo in the section under every post. Left blank, posts use the shop's
 * Our story words and photo instead. It's the default author for posts without one from the Authors list (BLOG-AUTHORS-01).
 */
import { Alert, Button, Stack, Text, Textarea, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useQueryClient } from '@tanstack/react-query';
import { EditPage } from '../components/EditPage';
import { BakeryLoader } from '../components/BakeryLoader';
import { useOnline } from '../components/OfflineBanner';
import { showSaved } from '../components/savedToast';
import { BLOG_LIMITS, type BlogAuthor, type BlogListData } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { AuthorsList } from './AuthorsList';
import { useBlogAdminContext } from './BlogAdminShell';
import { useBlogSave } from './useBlogSave';
import { blogErrorText, saveAuthor, useBlog } from './blogAdminApi';
import { withSiteUpdate } from './postForm';
import { BackToMore } from '../admin/settings/BackToMore';
import { PostCover } from './PostCover';

const BLANK_HELP = 'Leave it blank to use your shop’s Our story words and photo.';

interface AuthorValues {
  text: string;
  imageFileId: string;
  imageUrl: string;
}

export function AuthorScreen() {
  const { shopId } = useBlogAdminContext();
  const blog = useBlog(shopId);
  if (blog.isPending) return <BakeryLoader name="Loading About the author" />;
  if (blog.isError && !blog.data) {
    return (
      <Stack gap="md">
        <BackToMore />
        <Alert color={STATUS_COLOR.error} title="Couldn’t load About the author">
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
  return <AuthorForm shopId={shopId} author={blog.data.author} authors={blog.data.authors} posts={blog.data.posts} />;
}

interface AuthorFormProps {
  shopId: string;
  author: BlogAuthor;
  /** Null for a shop script older than 0.132.0, which has only the default author (BLOG-AUTHORS-01). */
  authors: BlogListData['authors'];
  posts: BlogListData['posts'];
}

function AuthorForm({ shopId, author, authors, posts }: AuthorFormProps) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const form = useForm<AuthorValues>({ initialValues: author });
  const save = useBlogSave({
    shopId,
    scope: ['author'],
    what: () => 'About the author',
    mutationFn: ({ text, imageFileId }: AuthorValues) => saveAuthor(queryClient, shopId, { text, imageFileId }),
    onSuccess: (list, _values, here) => {
      showSaved(withSiteUpdate('About the author saved', list.siteUpdate));
      if (!here) return;
      form.setInitialValues(list.author);
      form.reset();
    },
  });
  return (
    <EditPage
      back={<BackToMore />}
      title="About the author"
      description={<Text c="dimmed">{authors ? 'Shown under your posts.' : `Shown under every post. ${BLANK_HELP}`}</Text>}
      save={{ label: 'Save', onSubmit: form.onSubmit((values) => save.mutate(values)), dirty: form.isDirty(), saving: save.saving, disabled: !online }}
      feedback={
        save.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t save About the author">
            <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
              {blogErrorText(save.error)}
            </Text>
          </Alert>
        )
      }
    >
      <Stack gap="section">
        {authors && <AuthorsList shopId={shopId} authors={authors} posts={posts} />}
        <Stack gap="lg" component="section" aria-labelledby={authors ? 'default-author' : undefined}>
          {authors && (
            <Stack gap="xs">
              <Title order={2} id="default-author">
                Default author
              </Title>
              <Text c="dimmed">{`Shown under posts with no author picked, with your shop’s name. ${BLANK_HELP}`}</Text>
            </Stack>
          )}
          <PostCover
            shopId={shopId}
            label="Author photo"
            description="Shown beside the words, and small next to your name at the top of each post."
            alt="Author photo"
            value={{ fileId: form.values.imageFileId, url: form.values.imageUrl }}
            onChange={({ fileId, url }) => form.setValues({ imageFileId: fileId, imageUrl: url })}
          />
          <Textarea
            label="About the author"
            description="A few sentences about who writes here."
            autosize
            minRows={5}
            maxLength={BLOG_LIMITS.authorText}
            {...form.getInputProps('text')}
          />
        </Stack>
      </Stack>
    </EditPage>
  );
}
