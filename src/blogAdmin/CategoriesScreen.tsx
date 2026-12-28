/** The blog's categories, like Recipes and Homesteading (BLOG-05). Each has its own page on the blog. */
import { useState } from 'react';
import { Alert, Button, Card, Drawer, Group, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPlus } from '@tabler/icons-react';
import { BakeryLoader } from '../components/BakeryLoader';
import { useOnline } from '../components/OfflineBanner';
import { SheetSave } from '../components/SheetSave';
import { showSaved } from '../components/savedToast';
import { BLOG_LIMITS, type BlogCategoryRecord } from '../logic/blogContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { blogErrorText, saveCategory, useBlog } from './blogAdminApi';
import { withSiteUpdate } from './postForm';
import { BackToPosts } from './PostEditorScreen';

const wrap = { overflowWrap: 'anywhere' } as const;

export function CategoriesScreen() {
  const { shopId } = useBlogAdminContext();
  const blog = useBlog(shopId);
  // undefined: the sheet is closed; null: adding a new category.
  const [editing, setEditing] = useState<BlogCategoryRecord | null | undefined>(undefined);
  let body;
  if (blog.isPending) {
    body = <BakeryLoader name="Loading your categories" />;
  } else if (blog.isError && !blog.data) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your categories">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{blogErrorText(blog.error)}</Text>
          <Button variant="light" onClick={() => void blog.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (blog.data.categories.length === 0) {
    body = <Text c="dimmed">No categories yet. Add one, like Recipes or Homesteading, to group your posts.</Text>;
  } else {
    body = (
      <Stack gap="sm">
        {blog.data.categories.map((category) => (
          <Card key={category.blogCategoryId} component="button" type="button" onClick={() => setEditing(category)} aria-label={`Change ${category.name}`} ta="start">
            <Text fw={600} style={wrap}>
              {category.name}
            </Text>
            {category.description && (
              <Text size="sm" c="dimmed" style={wrap}>
                {category.description}
              </Text>
            )}
          </Card>
        ))}
      </Stack>
    );
  }
  return (
    <Stack gap="section">
      <Stack gap="md">
        <BackToPosts />
        <Title order={1}>Categories</Title>
        <Text c="dimmed">Each category gets its own page on the blog, listing its posts.</Text>
        <Group>
          <Button onClick={() => setEditing(null)} leftSection={<IconPlus aria-hidden size={18} />}>
            Add category
          </Button>
        </Group>
      </Stack>
      {body}
      <Drawer opened={editing !== undefined} onClose={() => setEditing(undefined)} position="bottom" title={editing ? 'Change category' : 'New category'}>
        {editing !== undefined && <CategoryForm shopId={shopId} category={editing} onDone={() => setEditing(undefined)} />}
      </Drawer>
    </Stack>
  );
}

function CategoryForm({ shopId, category, onDone }: { shopId: string; category: BlogCategoryRecord | null; onDone: () => void }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const form = useForm({
    initialValues: { name: category?.name ?? '', description: category?.description ?? '' },
    validate: { name: (name) => (name.trim() ? null : 'Add a name.') },
  });
  const save = useMutation({
    mutationFn: (values: { name: string; description: string }) =>
      saveCategory(queryClient, shopId, { ...(category ? { blogCategoryId: category.blogCategoryId } : {}), name: values.name.trim(), description: values.description.trim() }),
    onSuccess: (list) => {
      showSaved(withSiteUpdate(category ? 'Category saved' : 'Category added', list.siteUpdate));
      onDone();
    },
  });
  return (
    <form onSubmit={form.onSubmit((values) => save.mutate(values))}>
      <Stack gap="lg">
        <TextInput label="Name" description="Like Recipes or Homesteading." maxLength={BLOG_LIMITS.categoryName} data-autofocus {...form.getInputProps('name')} />
        <Textarea
          label="Description"
          description="A sentence or two shown at the top of the category’s page and in search results."
          autosize
          minRows={2}
          maxLength={BLOG_LIMITS.description}
          {...form.getInputProps('description')}
        />
        {save.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t save the category">
            <Text size="sm" style={wrap}>
              {blogErrorText(save.error)}
            </Text>
          </Alert>
        )}
        <SheetSave label={category ? 'Save category' : 'Add category'} saving={save.isPending} disabled={!online} />
      </Stack>
    </form>
  );
}
