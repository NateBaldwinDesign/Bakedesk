/**
 * Settings > Ingredients (INGREDIENTS-01): every ingredient name the recipes use, with the goods using it. Renaming one
 * changes it in every recipe; renaming it to a name already in use makes them one ingredient.
 */
import { useMemo, useState } from 'react';
import { Alert, Button, Card, Drawer, Group, Stack, Text, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { modals } from '@mantine/modals';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconSearch } from '@tabler/icons-react';
import { Link } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { BakeryLoader } from '../../components/BakeryLoader';
import { useOnline } from '../../components/OfflineBanner';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { SheetSave } from '../../components/SheetSave';
import { showSaved } from '../../components/savedToast';
import type { GoodsData } from '../../logic/goodsContracts';
import { ingredientKey, ingredientLibrary, STARTER_INGREDIENTS, type LibraryEntry } from '../../logic/ingredientNames';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { IngredientNameInput } from '../goods/IngredientNameInput';
import { renameIngredient, storeGoods, useGoods } from '../goods/goodsApi';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere' } as const;
const goodsCount = (count: number) => `${count} ${count === 1 ? 'good' : 'goods'}`;

interface Row extends LibraryEntry {
  goodNames: string[];
}

/** Each name the recipes use, A to Z, with the names of the goods using it. */
function ingredientRows(data: GoodsData): Row[] {
  const goodName = new Map(data.goods.map((good) => [good.goodId, good.name]));
  return ingredientLibrary(data.ingredients, []).map((entry) => {
    const key = ingredientKey(entry.name);
    const goodIds = new Set(data.ingredients.filter((line) => ingredientKey(line.ingredient) === key).map((line) => line.goodId));
    return { ...entry, goodNames: [...goodIds].map((goodId) => goodName.get(goodId) ?? 'A removed good') };
  });
}

function RenameForm({
  row,
  library,
  saving,
  error,
  onRename,
}: {
  row: Row;
  library: readonly LibraryEntry[];
  saving: boolean;
  error: unknown;
  onRename: (to: string) => void;
}) {
  const online = useOnline();
  const form = useForm({
    initialValues: { to: row.name },
    validate: {
      to: (value: string) => {
        if (value.trim() === '') return 'Add the new name.';
        return value.trim() === row.name ? 'Type a different name.' : null;
      },
    },
  });
  const exclude = useMemo(() => [row.name], [row.name]);
  return (
    <form onSubmit={form.onSubmit((values) => onRename(values.to.trim()))} noValidate>
      <Stack gap="md">
        <IngredientNameInput
          label="New name"
          description="Pick a name you already use to make them one ingredient."
          library={library}
          exclude={exclude}
          data-autofocus
          {...form.getInputProps('to')}
          value={form.values.to}
        />
        {error !== null && error !== undefined && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t rename the ingredient">
            <Text size="sm" style={wrap}>
              {errorText(error)}
            </Text>
          </Alert>
        )}
        {!online && <Text size="sm">You’re offline. Connect to the internet to rename an ingredient.</Text>}
        <SheetSave label="Rename ingredient" saving={saving} disabled={!online} />
      </Stack>
    </form>
  );
}

export function IngredientsScreen() {
  const { shopId } = useAdminContext();
  const queryClient = useQueryClient();
  const online = useOnline();
  const goods = useGoods(shopId);
  const [search, setSearch] = useState('');
  const [renaming, setRenaming] = useState<Row | null>(null);

  const rows = useMemo(() => (goods.data ? ingredientRows(goods.data) : []), [goods.data]);
  const library = useMemo(() => ingredientLibrary(goods.data?.ingredients ?? [], STARTER_INGREDIENTS), [goods.data]);
  const shown = rows.filter((row) => ingredientKey(row.name).includes(ingredientKey(search)));

  const rename = useMutation({
    mutationFn: ({ from, to }: { from: string; to: string }) => renameIngredient(shopId, from, to),
    onSuccess: (result, { to }) => {
      storeGoods(queryClient, shopId, result);
      showSaved(`Renamed to ${to} in ${goodsCount(result.changedGoods)}`);
      setRenaming(null);
    },
  });

  const open = (row: Row) => {
    rename.reset();
    setRenaming(row);
  };
  const confirm = (row: Row, to: string) => {
    const merges = rows.some((other) => other.name !== row.name && ingredientKey(other.name) === ingredientKey(to));
    modals.openConfirmModal({
      title: `Rename “${row.name}”?`,
      children: (
        <Stack gap="xs">
          <Text style={wrap}>{`It becomes “${to}” in ${goodsCount(row.uses)}, and their allergens are updated.`}</Text>
          {merges && <Text style={wrap}>{`“${to}” is already used, so they become one ingredient.`}</Text>}
          <Text size="sm" c="dimmed">
            Recipe Docs don’t change.
          </Text>
        </Stack>
      ),
      labels: { confirm: 'Rename', cancel: 'Go back' },
      onConfirm: () => rename.mutate({ from: row.name, to }),
    });
  };

  return (
    <Stack gap="section">
      <BackToMore />
      <ScreenPlaceholder title="Ingredients">
        Every ingredient your recipes use. Rename one to fix its spelling everywhere, or to make two names one ingredient.
      </ScreenPlaceholder>
      {goods.isPending && <BakeryLoader name="Loading your ingredients" />}
      {goods.isError && goods.data === undefined && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your ingredients">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(goods.error)}</Text>
            <Button variant="light" onClick={() => void goods.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
      {goods.data !== undefined && rows.length === 0 && (
        <Stack gap="sm" align="flex-start">
          <Text size="sm" c="dimmed">
            No ingredients yet. Add them on a good’s Recipe tab.
          </Text>
          <Button component={Link} to="/admin/goods" variant="light">
            Go to Goods
          </Button>
        </Stack>
      )}
      {rows.length > 0 && (
        <Stack gap="sm" component="section" aria-label="Ingredients in your recipes">
          <Title order={2} size="h4">
            {`${rows.length} ${rows.length === 1 ? 'ingredient' : 'ingredients'}`}
          </Title>
          {!online && <Text size="sm">You’re offline. Connect to the internet to rename an ingredient.</Text>}
          <TextInput
            label="Find an ingredient"
            leftSection={<IconSearch aria-hidden size={18} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            autoComplete="off"
          />
          {shown.length === 0 && (
            <Text size="sm" c="dimmed">
              No ingredient matches “{search.trim()}”.
            </Text>
          )}
          <Stack component="ul" gap="sm" p={0} m={0} style={{ listStyle: 'none' }}>
            {shown.map((row) => (
              <Card component="li" key={row.name} padding="sm">
                <Group justify="space-between" align="center" wrap="nowrap" gap="sm">
                  <Stack gap={2} style={{ minWidth: 0 }}>
                    <Text fw={600} style={wrap}>
                      {row.name}
                    </Text>
                    <Text size="sm" c="dimmed" lineClamp={2} style={wrap}>
                      {`Used in ${goodsCount(row.uses)}: ${row.goodNames.join(', ')}`}
                    </Text>
                  </Stack>
                  <Button variant="default" size="compact-sm" onClick={() => open(row)} disabled={!online} aria-label={`Rename “${row.name}”`}>
                    Rename
                  </Button>
                </Group>
              </Card>
            ))}
          </Stack>
        </Stack>
      )}
      <Drawer opened={renaming !== null} onClose={() => setRenaming(null)} position="bottom" title="Rename an ingredient">
        {renaming && (
          <RenameForm
            key={renaming.name}
            row={renaming}
            library={library}
            saving={rename.isPending}
            error={rename.error}
            onRename={(to) => confirm(renaming, to)}
          />
        )}
      </Drawer>
    </Stack>
  );
}
