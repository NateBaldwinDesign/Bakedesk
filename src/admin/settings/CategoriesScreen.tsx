/**
 * Settings > Categories and tags (BK-07). Categories group the storefront menu; tags let customers filter it,
 * like "Gluten free". Both are turned off rather than deleted, so goods never lose them.
 */
import { useState } from 'react';
import type { QueryKey } from '@tanstack/react-query';
import { ActionIcon, Alert, Badge, Box, Button, Card, Group, Stack, Text, Title } from '@mantine/core';
import { useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp, IconPlus } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import type { CategoriesData, TagsData } from '../../logic/setupContracts';
import type { GoodsData } from '../../logic/goodsContracts';
import { goodsKey } from '../goods/goodsApi';
import { patch, useInstantSave, type CachePatch } from '../sync/useInstantSave';
import {
  categoriesKey,
  findByName,
  saveCategory,
  saveTag,
  storeCategories,
  storeTags,
  tagsKey,
  useCategories,
  useTags,
} from './categoriesApi';
import { NameSheet, type NameValues } from './NameSheet';
import { showInstantSaved, showSaved } from '../../components/savedToast';
import { BakeryLoader } from '../../components/BakeryLoader';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

interface Item {
  id: string;
  name: string;
  description: string;
  active: boolean;
}

interface ListSectionProps {
  noun: 'category' | 'tag';
  title: string;
  intro: string;
  empty: string;
  query: UseQueryResult<unknown, unknown>;
  items: Item[];
  withDescription?: boolean;
  /** Adds a new one; waits for the shop script, which gives it its ID. */
  add: (values: NameValues) => Promise<void>;
  /** Changes one already saved: shows at once and is sent in the background (D-134). */
  edit: (values: NameValues, id: string) => void;
  reorder: (ids: string[]) => void;
}

/** One list (categories or tags): rows with Edit and up/down, plus an Add button and its sheet. */
function ListSection({ noun, title, intro, empty, query, items, withDescription = false, add, edit, reorder }: ListSectionProps) {
  const online = useOnline();
  // undefined: sheet closed; null: adding a new one.
  const [editing, setEditing] = useState<Item | null | undefined>(undefined);
  const [nameTaken, setNameTaken] = useState<ApiError | null>(null);
  const adding = useMutation({
    mutationFn: add,
    onSuccess: (_data, values) => {
      showSaved(`${values.name} saved`);
      setEditing(undefined);
    },
  });
  const save = (values: NameValues) => {
    if (!editing) {
      adding.mutate(values);
      return;
    }
    // The shop script turns away a second item with the same name; say so before the sheet closes.
    if (findByName(items.filter((item) => item.id !== editing.id), values.name)) {
      setNameTaken(new ApiError('BAD_REQUEST', `There is already a ${noun} called ${values.name}.`));
      return;
    }
    edit(values, editing.id);
    showInstantSaved(`${values.name} saved`);
    setEditing(undefined);
  };
  const move = (index: number, by: -1 | 1) => {
    const ids = items.map((item) => item.id);
    const [moved] = ids.splice(index, 1);
    if (moved === undefined) return;
    ids.splice(index + by, 0, moved);
    reorder(ids);
    showInstantSaved('Order saved');
  };
  const open = (item: Item | null) => {
    adding.reset();
    setNameTaken(null);
    setEditing(item);
  };

  return (
    <Stack gap="sm" component="section" aria-label={title}>
      <Title order={2} size="h4">
        {title}
      </Title>
      <Text size="sm" c="dimmed">
        {intro}
      </Text>
      {query.isPending && (
        <BakeryLoader name={`Loading your ${title.toLowerCase()}`} />
      )}
      {query.isError && query.data === undefined && (
        <Alert color={STATUS_COLOR.error} title={`Couldn’t load your ${title.toLowerCase()}`}>
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(query.error)}</Text>
            <Button variant="light" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
      {query.data !== undefined && items.length === 0 && (
        <Text size="sm" c="dimmed">
          {empty}
        </Text>
      )}
      {items.length > 0 && (
        <Box>
          <Stack component="ul" gap="sm" p={0} m={0} style={{ listStyle: 'none' }}>
            {items.map((item, index) => (
              <Card component="li" key={item.id} withBorder padding="sm">
                <Stack gap="xs">
                  <Group justify="space-between" align="flex-start" wrap="nowrap">
                    <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
                      {item.name}
                    </Text>
                    {!item.active && (
                      <Badge color="neutral" variant="light">
                        Hidden
                      </Badge>
                    )}
                  </Group>
                  {item.description !== '' && (
                    <Text size="sm" c="dimmed" lineClamp={2} style={{ overflowWrap: 'anywhere' }}>
                      {item.description}
                    </Text>
                  )}
                  <Group justify="space-between">
                    <Button variant="light" onClick={() => open(item)} aria-label={`Edit “${item.name}”`}>
                      Edit
                    </Button>
                    <Group gap="xs">
                      <ActionIcon
                        variant="default"
                        size={44}
                        aria-label={`Move “${item.name}” up`}
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <IconArrowUp aria-hidden size={20} />
                      </ActionIcon>
                      <ActionIcon
                        variant="default"
                        size={44}
                        aria-label={`Move “${item.name}” down`}
                        disabled={index === items.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <IconArrowDown aria-hidden size={20} />
                      </ActionIcon>
                    </Group>
                  </Group>
                </Stack>
              </Card>
            ))}
          </Stack>
        </Box>
      )}
      {query.data !== undefined && (
        <Button
          variant="default"
          leftSection={<IconPlus aria-hidden size={20} />}
          onClick={() => open(null)}
          disabled={!online}
          style={{ alignSelf: 'flex-start' }}
        >
          {`Add a ${noun}`}
        </Button>
      )}
      <NameSheet
        opened={editing !== undefined}
        onClose={() => setEditing(undefined)}
        noun={noun}
        item={editing ?? null}
        withDescription={withDescription}
        saving={adding.isPending}
        error={nameTaken ?? adding.error}
        onSave={save}
      />
    </Stack>
  );
}

/** Shows a changed list at once, in the screen's list and in the good editor's picker. */
function listPatches<Data>(
  listKey: QueryKey,
  next: (old: Data) => Data,
  forGoods: (data: Data) => Partial<GoodsData>,
  shopId: string,
  current: Data | undefined,
): CachePatch[] {
  const goods: CachePatch[] = current === undefined ? [] : [patch<GoodsData>(goodsKey(shopId), (old) => ({ ...old, ...forGoods(next(current)) }))];
  return [patch<Data>(listKey, next), ...goods];
}

const reordered = <T,>(rows: T[], idOf: (row: T) => string, ids: string[]): T[] =>
  ids.flatMap((id, index) => {
    const row = rows.find((candidate) => idOf(candidate) === id);
    return row ? [{ ...row, sort: index + 1 }] : [];
  });

const goodsCategories = (data: CategoriesData) => ({ categories: data.categories.map(({ categoryId, name }) => ({ categoryId, name })) });
const goodsTags = (data: TagsData) => ({ tags: data.tags.filter((tag) => tag.active).map(({ tagId, name }) => ({ tagId, name })) });

export function CategoriesScreen() {
  const { shopId } = useAdminContext();
  const queryClient = useQueryClient();
  const saveInstantly = useInstantSave(shopId);
  const online = useOnline();
  const categories = useCategories(shopId);
  const tags = useTags(shopId);

  const categoryPatches = (next: (old: CategoriesData) => CategoriesData) =>
    listPatches(categoriesKey(shopId), next, goodsCategories, shopId, categories.data);
  const tagPatches = (next: (old: TagsData) => TagsData) => listPatches(tagsKey(shopId), next, goodsTags, shopId, tags.data);

  return (
    <Stack gap="section">
      <BackToMore />
      <ScreenPlaceholder title="Categories and tags">
        Categories group your storefront menu. Tags let customers filter it.
      </ScreenPlaceholder>
      {!online && <Text size="sm">You’re offline. Connect to the internet to add a category or tag.</Text>}
      <ListSection
        noun="category"
        title="Categories"
        intro="Like “Sourdough bread”, “Pies” or “Cookies”. Each good can be in one. The menu shows them in this order."
        empty="No categories yet. Add one, like “Sourdough bread”."
        query={categories}
        withDescription
        items={(categories.data?.categories ?? []).map((category) => ({
          id: category.categoryId,
          name: category.name,
          description: category.description,
          active: category.active,
        }))}
        add={async (values) => storeCategories(queryClient, shopId, await saveCategory(shopId, values))}
        edit={(values, categoryId) =>
          void saveInstantly({
            action: 'categories.save',
            payload: { category: { categoryId, ...values } },
            label: `Change category ${values.name}`,
            items: [`category:${categoryId}`],
            patches: categoryPatches((old) => ({
              categories: old.categories.map((category) => (category.categoryId === categoryId ? { ...category, ...values } : category)),
            })),
          })
        }
        reorder={(categoryIds) =>
          void saveInstantly({
            action: 'categories.reorder',
            payload: { categoryIds },
            label: 'Reorder categories',
            items: categoryIds.map((id) => `category:${id}`),
            patches: categoryPatches((old) => ({ categories: reordered(old.categories, (category) => category.categoryId, categoryIds) })),
          })
        }
      />
      <ListSection
        noun="tag"
        title="Tags"
        intro="Like “Gluten free” or “Non-sourdough”. A good can have several. Customers filter the menu by them."
        empty="No tags yet. Add one, like “Gluten free”."
        query={tags}
        items={(tags.data?.tags ?? []).map((tag) => ({ id: tag.tagId, name: tag.name, description: '', active: tag.active }))}
        add={async ({ name, active }) => storeTags(queryClient, shopId, await saveTag(shopId, { name, active }))}
        edit={({ name, active }, tagId) =>
          void saveInstantly({
            action: 'tags.save',
            payload: { tag: { tagId, name, active } },
            label: `Change tag ${name}`,
            items: [`tag:${tagId}`],
            patches: tagPatches((old) => ({ tags: old.tags.map((tag) => (tag.tagId === tagId ? { ...tag, name, active } : tag)) })),
          })
        }
        reorder={(tagIds) =>
          void saveInstantly({
            action: 'tags.reorder',
            payload: { tagIds },
            label: 'Reorder tags',
            items: tagIds.map((id) => `tag:${id}`),
            patches: tagPatches((old) => ({ tags: reordered(old.tags, (tag) => tag.tagId, tagIds) })),
          })
        }
      />
    </Stack>
  );
}
