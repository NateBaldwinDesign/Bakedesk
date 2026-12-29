/**
 * The blog's categories, like Recipes and Homesteading (BLOG-05). Each has its own page on the blog, with a cover
 * photo for its card on the blog's front page, optional icons and a choice of heading background (BLOG-17).
 */
import { useState } from 'react';
import { Alert, Button, Card, Drawer, Group, Radio, Stack, Switch, Text, TextInput, Textarea, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useQueryClient } from '@tanstack/react-query';
import { IconPlus } from '@tabler/icons-react';
import { BakeryLoader } from '../components/BakeryLoader';
import { useOnline } from '../components/OfflineBanner';
import { SheetSave } from '../components/SheetSave';
import { showSaved } from '../components/savedToast';
import { HeroIconsPicker } from '../components/HeroIconsPicker';
import { BLOG_LIMITS, type BlogCategoryRecord, type BlogHeadingStyle } from '../logic/blogContracts';
import { DEFAULT_HERO_ICONS, type HeroIcons } from '../logic/heroIcons';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { useBlogSave } from './useBlogSave';
import { blogErrorText, saveCategory, useBlog, type CategoryDraft } from './blogAdminApi';
import { PostCover, type CoverValue } from './PostCover';
import { withSiteUpdate } from './postForm';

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
        <Group justify="space-between" wrap="nowrap">
          <Title order={1}>Categories</Title>
          <Button onClick={() => setEditing(null)} leftSection={<IconPlus aria-hidden size={18} />}>
            Add category
          </Button>
        </Group>
        <Text c="dimmed">Each category gets its own page on the blog, listing its posts.</Text>
      </Stack>
      {body}
      <Drawer opened={editing !== undefined} onClose={() => setEditing(undefined)} position="bottom" title={editing ? 'Change category' : 'New category'}>
        {editing !== undefined && <CategoryForm shopId={shopId} category={editing} onDone={() => setEditing(undefined)} />}
      </Drawer>
    </Stack>
  );
}

interface CategoryValues {
  name: string;
  invitation: string;
  description: string;
  cover: CoverValue;
  iconsOn: boolean;
  icons: HeroIcons;
  headingStyle: BlogHeadingStyle;
}

/** The saved icons as the picker's three; a category saved with fewer (by hand in the Sheet) fills in the defaults. */
const pickerIcons = (icons: readonly HeroIcons[number][]): HeroIcons => [
  icons[0] ?? DEFAULT_HERO_ICONS[0],
  icons[1] ?? DEFAULT_HERO_ICONS[1],
  icons[2] ?? DEFAULT_HERO_ICONS[2],
];

function categoryDraft(category: BlogCategoryRecord | null, values: CategoryValues): CategoryDraft {
  return {
    ...(category ? { blogCategoryId: category.blogCategoryId } : {}),
    name: values.name.trim(),
    invitation: values.invitation.trim(),
    description: values.description.trim(),
    coverFileId: values.cover.fileId,
    icons: values.iconsOn ? [...values.icons] : [],
    headingStyle: values.headingStyle,
  };
}

function CategoryForm({ shopId, category, onDone }: { shopId: string; category: BlogCategoryRecord | null; onDone: () => void }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const form = useForm<CategoryValues>({
    initialValues: {
      name: category?.name ?? '',
      invitation: category?.invitation ?? '',
      description: category?.description ?? '',
      cover: { fileId: category?.coverFileId ?? '', url: category?.coverUrl ?? '' },
      iconsOn: (category?.icons.length ?? 0) > 0,
      icons: pickerIcons(category?.icons ?? []),
      headingStyle: category?.headingStyle ?? 'page',
    },
    validate: { name: (name) => (name.trim() ? null : 'Add a name.') },
  });
  const save = useBlogSave({
    shopId,
    scope: ['category', category?.blogCategoryId ?? 'new'],
    what: (values: CategoryValues) => (values.name.trim() ? `the category “${values.name.trim()}”` : 'the category'),
    mutationFn: (values: CategoryValues) => saveCategory(queryClient, shopId, categoryDraft(category, values)),
    onSuccess: (list, _values, here) => {
      showSaved(withSiteUpdate(category ? 'Category saved' : 'Category added', list.siteUpdate));
      if (here) onDone();
    },
  });
  return (
    <form onSubmit={form.onSubmit((values) => save.mutate(values))}>
      <Stack gap="lg">
        <TextInput label="Name" description="Like Recipes or Homesteading." maxLength={BLOG_LIMITS.categoryName} data-autofocus {...form.getInputProps('name')} />
        <Textarea
          label="Invitation"
          description={
            <>
              A short line inviting readers in, under the name on its card and page. Optional.{' '}
              <span aria-live="polite">
                {form.values.invitation.length} of {BLOG_LIMITS.invitation} characters
              </span>
            </>
          }
          autosize
          minRows={1}
          maxLength={BLOG_LIMITS.invitation}
          {...form.getInputProps('invitation')}
        />
        <Textarea
          label="Description"
          description="A sentence or two shown at the top of the category’s page and in search results."
          autosize
          minRows={2}
          maxLength={BLOG_LIMITS.description}
          {...form.getInputProps('description')}
        />
        <PostCover
          shopId={shopId}
          value={form.values.cover}
          alt={form.values.name}
          onChange={(cover) => form.setFieldValue('cover', cover)}
          description="Shown on the category’s card on the blog’s front page."
        />
        <Stack gap="lg">
          <Switch
            label="Show icons"
            description="Three faint icons in the category page’s heading, like the arc behind your shop’s top. Also shown on its card when there’s no cover photo."
            {...form.getInputProps('iconsOn', { type: 'checkbox' })}
          />
          {form.values.iconsOn && (
            <HeroIconsPicker label="Category icons" value={form.values.icons} onChange={(icons) => form.setFieldValue('icons', icons)} />
          )}
        </Stack>
        <Radio.Group
          label="Heading background"
          description="Behind the category’s name at the top of its page."
          value={form.values.headingStyle}
          onChange={(value) => form.setFieldValue('headingStyle', value === 'darkAccent' ? 'darkAccent' : 'page')}
        >
          <Stack gap="sm" mt="xs">
            <Radio value="page" label="Page background" description="The same as the rest of the page." />
            <Radio value="darkAccent" label="Dark accent" description="A deep shade of your accent color with light words, in light and dark mode." />
          </Stack>
        </Radio.Group>
        {save.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t save the category">
            <Text size="sm" style={wrap}>
              {blogErrorText(save.error)}
            </Text>
          </Alert>
        )}
        <SheetSave label={category ? 'Save category' : 'Add category'} saving={save.saving} disabled={!online} />
      </Stack>
    </form>
  );
}
