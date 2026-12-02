/**
 * Settings > Categories and tags (BK-07). Categories group the storefront menu; tags let customers filter it,
 * like "Gluten free". Both are turned off rather than deleted, so goods never lose them.
 */
import { useState } from 'react';
import { ActionIcon, Alert, Badge, Box, Button, Card, Group, Skeleton, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp, IconPlus } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { ContentBusy } from '../../components/ContentBusy';
import { useOnline } from '../../components/OfflineBanner';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import {
  reorderCategories,
  reorderTags,
  saveCategory,
  saveTag,
  storeCategories,
  storeTags,
  useCategories,
  useTags,
} from './categoriesApi';
import { NameSheet, type NameValues } from './NameSheet';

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
  save: (values: NameValues, id: string | undefined) => Promise<void>;
  reorder: (ids: string[]) => Promise<void>;
}

/** One list (categories or tags): rows with Edit and up/down, plus an Add button and its sheet. */
function ListSection({ noun, title, intro, empty, query, items, withDescription = false, save, reorder }: ListSectionProps) {
  const online = useOnline();
  // undefined: sheet closed; null: adding a new one.
  const [editing, setEditing] = useState<Item | null | undefined>(undefined);
  const saving = useMutation({
    mutationFn: (values: NameValues) => save(values, editing?.id),
    onSuccess: (_data, values) => {
      notifications.show({ color: STATUS_COLOR.success, message: `${values.name} saved` });
      setEditing(undefined);
    },
  });
  const moving = useMutation({
    mutationFn: reorder,
    onSuccess: () => notifications.show({ color: STATUS_COLOR.success, message: 'Order saved' }),
  });
  const move = (index: number, by: -1 | 1) => {
    const ids = items.map((item) => item.id);
    const [moved] = ids.splice(index, 1);
    if (moved === undefined) return;
    ids.splice(index + by, 0, moved);
    moving.mutate(ids);
  };
  const open = (item: Item | null) => {
    saving.reset();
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
        <Stack gap="sm" aria-label={`Loading your ${title.toLowerCase()}`}>
          <Skeleton height={60} />
          <Skeleton height={60} />
        </Stack>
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
        <Box pos="relative">
          <ContentBusy visible={moving.isPending} label="Saving the new order" />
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
                        disabled={!online || index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <IconArrowUp aria-hidden size={20} />
                      </ActionIcon>
                      <ActionIcon
                        variant="default"
                        size={44}
                        aria-label={`Move “${item.name}” down`}
                        disabled={!online || index === items.length - 1}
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
      {moving.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t save the new order">
          {errorText(moving.error)}
        </Alert>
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
        saving={saving.isPending}
        error={saving.error}
        onSave={(values) => saving.mutate(values)}
      />
    </Stack>
  );
}

export function CategoriesScreen() {
  const { shopId } = useAdminContext();
  const queryClient = useQueryClient();
  const online = useOnline();
  const categories = useCategories(shopId);
  const tags = useTags(shopId);

  return (
    <Stack gap="xl">
      <BackToMore />
      <ScreenPlaceholder title="Categories and tags">
        Categories group your storefront menu. Tags let customers filter it.
      </ScreenPlaceholder>
      {!online && <Text size="sm">You’re offline. Connect to the internet to make changes.</Text>}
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
        save={async (values, categoryId) =>
          storeCategories(queryClient, shopId, await saveCategory(shopId, { ...(categoryId ? { categoryId } : {}), ...values }))
        }
        reorder={async (ids) => storeCategories(queryClient, shopId, await reorderCategories(shopId, ids))}
      />
      <ListSection
        noun="tag"
        title="Tags"
        intro="Like “Gluten free” or “Non-sourdough”. A good can have several. Customers filter the menu by them."
        empty="No tags yet. Add one, like “Gluten free”."
        query={tags}
        items={(tags.data?.tags ?? []).map((tag) => ({ id: tag.tagId, name: tag.name, description: '', active: tag.active }))}
        save={async ({ name, active }, tagId) =>
          storeTags(queryClient, shopId, await saveTag(shopId, { ...(tagId ? { tagId } : {}), name, active }))
        }
        reorder={async (ids) => storeTags(queryClient, shopId, await reorderTags(shopId, ids))}
      />
    </Stack>
  );
}
