/** The people who write the blog, each with their own photo and About the author words (BLOG-AUTHORS-01, D-271). */
import { useState } from 'react';
import { Alert, Button, Card, Drawer, Group, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { modals } from '@mantine/modals';
import { useQueryClient } from '@tanstack/react-query';
import { IconPlus } from '@tabler/icons-react';
import { useOnline } from '../components/OfflineBanner';
import { SheetSave } from '../components/SheetSave';
import { showSaved } from '../components/savedToast';
import { BLOG_LIMITS, type BlogAuthorProfile, type PostRecord } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { blogErrorText, deleteAuthor, saveAuthorProfile } from './blogAdminApi';
import { PostCover, type CoverValue } from './PostCover';
import { withSiteUpdate } from './postForm';
import { useBlogSave } from './useBlogSave';

const wrap = { overflowWrap: 'anywhere' } as const;

const postCount = (count: number) => (count === 1 ? '1 post' : `${count} posts`);

interface AuthorsListProps {
  shopId: string;
  authors: readonly BlogAuthorProfile[];
  posts: readonly Pick<PostRecord, 'authorId'>[];
}

export function AuthorsList({ shopId, authors, posts }: AuthorsListProps) {
  // undefined: the sheet is closed; null: adding a new author.
  const [editing, setEditing] = useState<BlogAuthorProfile | null | undefined>(undefined);
  const postsBy = (authorId: string) => posts.filter((post) => post.authorId === authorId).length;
  return (
    <Stack gap="md" component="section" aria-labelledby="blog-authors">
      <Group justify="space-between">
        <Title order={2} id="blog-authors">
          Authors
        </Title>
        <Button variant="light" onClick={() => setEditing(null)} leftSection={<IconPlus aria-hidden size={18} />}>
          Add author
        </Button>
      </Group>
      <Text c="dimmed">Add each person who writes, then pick who wrote a post when you edit it. Their name, photo and words show on their posts.</Text>
      {authors.length === 0 ? (
        <Text c="dimmed">No authors yet. Every post uses the default author below.</Text>
      ) : (
        <Stack gap="sm">
          {authors.map((author) => (
            <Card key={author.authorId} component="button" type="button" onClick={() => setEditing(author)} aria-label={`Change ${author.name}`} ta="start">
              <Text fw={600} style={wrap}>
                {author.name}
              </Text>
              <Text size="sm" c="dimmed">
                {postCount(postsBy(author.authorId))}
              </Text>
            </Card>
          ))}
        </Stack>
      )}
      <Drawer opened={editing !== undefined} onClose={() => setEditing(undefined)} position="bottom" title={editing ? 'Change author' : 'New author'}>
        {editing !== undefined && (
          <AuthorProfileForm shopId={shopId} author={editing} posts={editing ? postsBy(editing.authorId) : 0} onDone={() => setEditing(undefined)} />
        )}
      </Drawer>
    </Stack>
  );
}

interface ProfileValues {
  name: string;
  about: string;
  photo: CoverValue;
}

function AuthorProfileForm({ shopId, author, posts, onDone }: { shopId: string; author: BlogAuthorProfile | null; posts: number; onDone: () => void }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const form = useForm<ProfileValues>({
    initialValues: { name: author?.name ?? '', about: author?.about ?? '', photo: { fileId: author?.imageFileId ?? '', url: author?.imageUrl ?? '' } },
    validate: {
      name: (name) => (name.trim() ? null : 'Add a name.'),
      about: (about) => (about.trim() ? null : 'Add a few words about this author.'),
    },
  });
  const save = useBlogSave({
    shopId,
    scope: ['author-profile', author?.authorId ?? 'new'],
    what: (values: ProfileValues) => (values.name.trim() ? `the author “${values.name.trim()}”` : 'the author'),
    mutationFn: ({ name, about, photo }: ProfileValues) =>
      saveAuthorProfile(queryClient, shopId, { ...(author ? { authorId: author.authorId } : {}), name: name.trim(), about: about.trim(), imageFileId: photo.fileId }),
    onSuccess: (list, _values, here) => {
      showSaved(withSiteUpdate(author ? 'Author saved' : 'Author added', list.siteUpdate));
      if (here) onDone();
    },
  });
  const remove = useBlogSave({
    shopId,
    scope: ['author-delete', author?.authorId ?? 'new'],
    what: ({ name }: BlogAuthorProfile) => `deleting the author “${name}”`,
    mutationFn: ({ authorId }: BlogAuthorProfile) => deleteAuthor(queryClient, shopId, authorId),
    onSuccess: (list, _author, here) => {
      showSaved(withSiteUpdate('Author deleted', list.siteUpdate));
      if (here) onDone();
    },
  });
  const failed = save.isError ? save.error : remove.isError ? remove.error : null;
  return (
    <form onSubmit={form.onSubmit((values) => save.mutate(values))}>
      <Stack gap="lg">
        <TextInput label="Name" description="Shown at the top of their posts." maxLength={BLOG_LIMITS.authorName} data-autofocus {...form.getInputProps('name')} />
        <PostCover
          shopId={shopId}
          label="Author photo"
          description="Shown beside their words, and small next to their name. Without one, no photo shows."
          alt={form.values.name}
          value={form.values.photo}
          onChange={(photo) => form.setFieldValue('photo', photo)}
        />
        <Textarea
          label="About the author"
          description="A few sentences about them, shown under their posts."
          autosize
          minRows={4}
          maxLength={BLOG_LIMITS.authorText}
          {...form.getInputProps('about')}
        />
        {failed !== null && (
          <Alert color={STATUS_COLOR.error} title={save.isError ? 'Couldn’t save the author' : 'Couldn’t delete the author'}>
            <Text size="sm" style={wrap}>
              {blogErrorText(failed)}
            </Text>
          </Alert>
        )}
        {author && (
          <Group>
            <Button
              variant="subtle"
              color={STATUS_COLOR.error}
              mih={44}
              loading={remove.saving}
              disabled={!online || save.saving}
              onClick={() => confirmDeleteAuthor(author, posts, () => remove.mutate(author))}
            >
              Delete author
            </Button>
          </Group>
        )}
        <SheetSave label={author ? 'Save author' : 'Add author'} saving={save.saving} disabled={!online || remove.saving} />
      </Stack>
    </form>
  );
}

function confirmDeleteAuthor(author: BlogAuthorProfile, posts: number, onDelete: () => void) {
  const change = posts === 0 ? 'None of your posts use this author.' : `${postCount(posts)} will show the default author instead. Your writing stays as it is.`;
  modals.openConfirmModal({
    title: 'Delete this author?',
    children: (
      <Text size="sm" style={wrap}>
        {`${author.name} and their words will be deleted. ${change}`}
      </Text>
    ),
    labels: { confirm: 'Delete author', cancel: 'Cancel' },
    confirmProps: { color: STATUS_COLOR.error },
    onConfirm: onDelete,
  });
}
