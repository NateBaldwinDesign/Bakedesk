/**
 * A good's recipe: the ingredient list (scaled by batch), the method and notes, and a printable Google Doc made only when
 * the baker asks, with an in-app preview (P3-T01 part 3, FB-11).
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Card,
  Group,
  NumberInput,
  SegmentedControl,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconExternalLink, IconPlus, IconPrinter, IconTrash } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import type { GoodRecord, Ingredient } from '../../logic/goodsContracts';
import { MAX_INGREDIENTS } from '../../logic/goodsContracts';
import { formatQty, recipePrintUrl, scaleQty } from '../../logic/recipe';
import { readableMinutes, RECIPE_LIMITS } from '../../logic/postRecipe';
import { ingredientLibrary, STARTER_INGREDIENTS, type LibraryEntry } from '../../logic/ingredientNames';
import { IngredientNameInput } from './IngredientNameInput';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { createRecipeDoc, saveIngredients, storeGoods, useRecipePreview } from './goodsApi';
import { RecipeText, stepsOnlyInDoc } from './RecipeText';
import { newIngredient, recipeRules, recipeValues, toIngredientsPayload, type RecipeFormValues } from './recipeForm';
import { ContentBusy } from '../../components/ContentBusy';
import { GoodSection as Section } from './GoodSection';
import classes from './GoodEditor.module.css';
import { showSaved } from '../../components/savedToast';

const RecipePreview = lazy(() => import('./RecipePreview'));

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;
const BATCHES = [
  { value: '0.5', label: '×½' },
  { value: '1', label: '×1' },
  { value: '2', label: '×2' },
  { value: 'custom', label: 'Custom' },
];

function yieldText(good: GoodRecord, multiplier: number) {
  if (good.yieldQty === null) return null;
  return `Makes ${formatQty(scaleQty(good.yieldQty, multiplier))} ${good.yieldUnit}`.trim();
}

const MINUTES = { min: 0, max: RECIPE_LIMITS.minutes, allowDecimal: false, allowNegative: false } as const;

/** "Prep 30 min · Bake 1 hr", or null when neither time is set (RECIPE-LINK-01). */
function recipeTimes(good: GoodRecord) {
  const times = [
    good.prepMinutes ? `Prep ${readableMinutes(good.prepMinutes)}` : '',
    good.bakeMinutes ? `Bake ${readableMinutes(good.bakeMinutes)}` : '',
  ].filter(Boolean);
  return times.length > 0 ? times.join(' · ') : null;
}

function IngredientList({ good, lines, onEdit, writeBlocked }: { good: GoodRecord; lines: Ingredient[]; onEdit: () => void; writeBlocked: boolean }) {
  const [batch, setBatch] = useState('1');
  const [custom, setCustom] = useState<number | string>(3);
  const multiplier = batch === 'custom' ? (typeof custom === 'number' && custom > 0 ? custom : 1) : Number(batch);
  const makes = yieldText(good, multiplier);
  const times = recipeTimes(good);

  if (lines.length === 0) {
    return (
      <Stack gap="sm" align="flex-start">
        <Text size="sm" c="dimmed">
          No ingredients yet. Add them to scale the recipe for bigger or smaller batches.
        </Text>
        <Button variant="light" leftSection={<IconPlus aria-hidden size={18} />} onClick={onEdit} disabled={writeBlocked}>
          Add ingredients
        </Button>
      </Stack>
    );
  }

  return (
    <Stack gap="sm">
      <SegmentedControl aria-label="Batch size" data={BATCHES} value={batch} onChange={setBatch} fullWidth />
      {batch === 'custom' && (
        <NumberInput label="Times the recipe" min={0.1} max={100} decimalScale={2} allowNegative={false} value={custom} onChange={setCustom} />
      )}
      {makes && <Text fw={500}>{makes}</Text>}
      {times && <Text size="sm" c="dimmed">{times}</Text>}
      <Table.ScrollContainer minWidth={0}>
        <Table verticalSpacing="xs" aria-label="Ingredients">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Amount</Table.Th>
              <Table.Th>Ingredient</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {lines.map((line) => (
              <Table.Tr key={line.lineNo}>
                <Table.Td style={{ whiteSpace: 'nowrap' }}>{`${formatQty(scaleQty(line.qty, multiplier))} ${line.unit}`.trim()}</Table.Td>
                <Table.Td style={wrap}>
                  {line.ingredient}
                  {line.note && (
                    <Text size="sm" c="dimmed" style={wrap}>
                      {line.note}
                    </Text>
                  )}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Button variant="light" onClick={onEdit} disabled={writeBlocked} style={{ alignSelf: 'flex-start' }}>
        Edit ingredients
      </Button>
    </Stack>
  );
}

function IngredientEditor({
  shopId,
  good,
  lines,
  library,
  onDone,
}: {
  shopId: string;
  good: GoodRecord;
  lines: Ingredient[];
  library: readonly LibraryEntry[];
  onDone: () => void;
}) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const form = useForm<RecipeFormValues>({ initialValues: recipeValues(good, lines), validate: recipeRules });
  const save = useMutation({
    mutationFn: (values: RecipeFormValues) => saveIngredients(shopId, toIngredientsPayload(values, good.goodId)),
    onSuccess: (result) => {
      storeGoods(queryClient, shopId, result);
      showSaved('Ingredients saved');
      onDone();
    },
  });
  const count = form.values.ingredients.length;

  return (
    <Box pos="relative">
      <ContentBusy visible={save.isPending} label="Saving the recipe" />
      <form onSubmit={form.onSubmit((values) => save.mutate(values))} noValidate>
        <Stack gap="lg">
          <Group grow align="flex-start" gap="xs">
            <NumberInput label="One batch makes" min={0} decimalScale={2} allowNegative={false} {...form.getInputProps('yieldQty')} />
            <TextInput label="Yield unit" placeholder="loaves" maxLength={30} {...form.getInputProps('yieldUnit')} />
          </Group>
          <Group grow align="flex-start" gap="xs">
            <NumberInput label="Prep time" description="Optional. Shows on blog recipe cards." suffix=" min" {...MINUTES} {...form.getInputProps('prepMinutes')} />
            <NumberInput label="Bake time" description="Optional. Shows on blog recipe cards." suffix=" min" {...MINUTES} {...form.getInputProps('bakeMinutes')} />
          </Group>
          {form.values.ingredients.map((line, index) => (
            <Card key={line.key} withBorder p={{ base: 'md', sm: 'lg' }} component="fieldset" aria-label={line.ingredient || `Ingredient ${index + 1}`}>
              <Stack gap="sm">
                <Group align="flex-end" wrap="nowrap" gap="xs">
                  <IngredientNameInput
                    label="Ingredient"
                    style={{ flex: 1, minWidth: 0 }}
                    library={library}
                    {...form.getInputProps(`ingredients.${index}.ingredient`)}
                    value={line.ingredient}
                  />
                  <ActionIcon
                    variant="subtle"
                    color={STATUS_COLOR.error}
                    size={44}
                    aria-label={`Remove ${line.ingredient || `ingredient ${index + 1}`}`}
                    onClick={() => form.removeListItem('ingredients', index)}
                  >
                    <IconTrash aria-hidden size={20} />
                  </ActionIcon>
                </Group>
                <Group grow gap="xs" align="flex-start">
                  <NumberInput label="Amount" min={0} decimalScale={2} allowNegative={false} thousandSeparator="," {...form.getInputProps(`ingredients.${index}.qty`)} />
                  <TextInput label="Unit" placeholder="g" maxLength={20} {...form.getInputProps(`ingredients.${index}.unit`)} />
                </Group>
                <TextInput label="Note" placeholder="Optional" maxLength={200} {...form.getInputProps(`ingredients.${index}.note`)} />
              </Stack>
            </Card>
          ))}
          <Button
            variant="light"
            leftSection={<IconPlus aria-hidden size={18} />}
            onClick={() => form.insertListItem('ingredients', newIngredient())}
            disabled={count >= MAX_INGREDIENTS}
            style={{ alignSelf: 'flex-start' }}
          >
            Add ingredient
          </Button>
          {save.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t save the ingredients">
              <Text size="sm" style={wrap}>
                {errorText(save.error)}
              </Text>
            </Alert>
          )}
          <Group gap="xs">
            {/* eslint-disable-next-line no-restricted-syntax -- a second save on the good's page, kept next to its fields (D-080) */}
            <Button type="submit" disabled={!online || save.isPending}>
              Save ingredients
            </Button>
            <Button variant="subtle" onClick={onDone} disabled={save.isPending}>
              Cancel
            </Button>
          </Group>
        </Stack>
      </form>
    </Box>
  );
}

function RecipeDoc({ shopId, good, writeBlocked }: { shopId: string; good: GoodRecord; writeBlocked: boolean }) {
  const queryClient = useQueryClient();
  const [showPreview, setShowPreview] = useState(false);
  const [printDocId, setPrintDocId] = useState('');
  const preview = useRecipePreview(shopId, good.goodId, good.recipeDocId, showPreview && good.recipeDocId !== '');
  const make = useMutation<Awaited<ReturnType<typeof createRecipeDoc>>, Error, 'print' | 'save'>({
    mutationFn: () => createRecipeDoc(shopId, good.goodId),
    onSuccess: (result, purpose) => {
      storeGoods(queryClient, shopId, result);
      void queryClient.invalidateQueries({ queryKey: ['recipePreview', shopId, good.goodId] });
      const docId = result.goods.find((item) => item.goodId === good.goodId)?.recipeDocId ?? '';
      if (purpose === 'print') setPrintDocId(docId);
      else showSaved(good.recipeDocId ? 'Google Doc updated' : 'Google Doc made in your Drive');
    },
  });
  const blocked = stepsOnlyInDoc(good);
  const busy = make.isPending;

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        {good.recipeDocId
          ? 'The Google Doc is a printable copy of this recipe. Make changes here in BakeDesk; printing or updating rewrites the Doc.'
          : 'Print makes a private Google Doc from the yield, ingredients, method and notes, saved in this good’s folder in your Drive (BakeDesk, then Goods).'}
      </Text>
      {blocked && (
        <Text size="sm" c="dimmed">
          Printing waits until the steps from the old Google Doc are in Method and notes, so they aren’t replaced.
        </Text>
      )}
      <Group gap="xs">
        <Button
          variant="default"
          leftSection={<IconPrinter aria-hidden size={18} />}
          onClick={() => make.mutate('print')}
          loading={busy && make.variables === 'print'}
          disabled={writeBlocked || blocked || busy}
        >
          Print recipe
        </Button>
        <Button variant="default" size="compact-sm" onClick={() => make.mutate('save')} loading={busy && make.variables === 'save'} disabled={writeBlocked || blocked || busy}>
          {good.recipeDocId ? 'Update Google Doc' : 'Make Google Doc'}
        </Button>
        {good.recipeUrl && (
          <Button
            component="a"
            href={good.recipeUrl}
            target="_blank"
            rel="noopener noreferrer"
            variant="subtle"
            size="compact-sm"
            rightSection={<IconExternalLink aria-hidden size={16} />}
          >
            Open in Google Docs
          </Button>
        )}
        {good.recipeDocId !== '' && (
          <Button variant="subtle" size="compact-sm" onClick={() => setShowPreview((shown) => !shown)}>
            {showPreview ? 'Hide preview' : 'Show preview'}
          </Button>
        )}
      </Group>
      {printDocId && (
        <Alert title="Ready to print">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">Open the PDF, then use Share, then Print (or your browser’s Print).</Text>
            <Button component="a" href={recipePrintUrl(printDocId)} target="_blank" rel="noopener noreferrer" rightSection={<IconExternalLink aria-hidden size={18} />}>
              Open the PDF
            </Button>
          </Stack>
        </Alert>
      )}
      {make.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t make the Google Doc">
          <Text size="sm" style={wrap}>
            {errorText(make.error)}
          </Text>
        </Alert>
      )}
      {showPreview && preview.isPending && (
        <Stack gap="xs" aria-label="Loading the preview">
          <Skeleton height={20} width="60%" />
          <Skeleton height={80} />
        </Stack>
      )}
      {showPreview && preview.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load the preview">
          <Stack gap="sm" align="flex-start">
            <Text size="sm" style={wrap}>
              {errorText(preview.error)}
            </Text>
            <Button variant="light" onClick={() => void preview.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
      {showPreview && preview.data !== undefined && (
        <Card withBorder component="article" aria-label="Recipe preview">
          <Suspense fallback={<Skeleton height={80} />}>
            <RecipePreview html={preview.data} />
          </Suspense>
        </Card>
      )}
    </Stack>
  );
}

export function RecipeTab({
  shopId,
  good,
  ingredients,
  onEditingChange,
}: {
  shopId: string;
  good: GoodRecord | undefined;
  ingredients: Ingredient[];
  /** Tells the page when the ingredients or the method and notes are open for editing, so it can hold back Save good. */
  onEditingChange?: (editing: boolean) => void;
}) {
  const online = useOnline();
  const [editing, setEditing] = useState(false);
  const [editingText, setEditingText] = useState(false);
  // Every name the shop's recipes use, plus common baking ingredients, for the Ingredient field's suggestions.
  const library = useMemo(() => ingredientLibrary(ingredients, STARTER_INGREDIENTS), [ingredients]);
  useEffect(() => {
    onEditingChange?.(editing || editingText);
    return () => onEditingChange?.(false);
  }, [editing, editingText, onEditingChange]);

  if (!good) {
    return (
      <Text size="sm" c="dimmed">
        Save the good first, then you can add a recipe.
      </Text>
    );
  }
  const lines = ingredients.filter((line) => line.goodId === good.goodId);
  const writeBlocked = !online;

  return (
    <div className={classes.sections}>
      <Section title="Ingredients">
        {editing ? (
          <IngredientEditor shopId={shopId} good={good} lines={lines} library={library} onDone={() => setEditing(false)} />
        ) : (
          <IngredientList good={good} lines={lines} onEdit={() => setEditing(true)} writeBlocked={writeBlocked} />
        )}
      </Section>
      <Section title="Method and notes">
        <RecipeText shopId={shopId} good={good} editing={editingText} onEditingChange={setEditingText} writeBlocked={writeBlocked} />
      </Section>
      <Section title="Google Doc">
        <RecipeDoc shopId={shopId} good={good} writeBlocked={writeBlocked} />
      </Section>
      {!online && (
        <Text size="sm" c="dimmed">
          You’re offline. Saving works again when you’re back online.
        </Text>
      )}
    </div>
  );
}
