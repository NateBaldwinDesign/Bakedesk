/** Add or edit a good: photo, name, category and tags up top, then Sale settings and Recipe tabs (plan Section 7, P3-T01). */
import { lazy, Suspense, useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Group,
  Input,
  NativeSelect,
  NumberInput,
  SegmentedControl,
  Skeleton,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  TextInput,
  useMatches,
} from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconChevronLeft, IconPlus } from '@tabler/icons-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { GOOD_STATUSES, type GoodRecord, type GoodsData } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { ordersKey } from '../orders/ordersApi';
import { useAdminContext } from '../shell/AdminShell';
import { addDateRange, blankGood, goodRules, goodValues, matchCategory, toGoodPayload, type GoodFormValues } from './goodForm';
import { GoodPhoto } from './GoodPhoto';
import { GoodSection as Section } from './GoodSection';
import { RecipeTab } from './RecipeTab';
import { saveGood, storeGoods, useGoods } from './goodsApi';
import { GOOD_TAB_LABELS, GOOD_TABS, goodTabPath, readGoodTab, type GoodTab } from './goodsViewParam';
import { ContentBusy } from '../../components/ContentBusy';
import { EditPage } from '../../components/EditPage';
import { findByName, saveCategory, saveTag, storeCategories, storeTags } from '../settings/categoriesApi';
import { NameSheet, type NameValues } from '../settings/NameSheet';
import classes from './GoodEditor.module.css';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DateRangePicker = lazy(async () => ({ default: (await import('../../components/dates/DateRangePicker')).DateRangePicker }));
/** Fields above the tabs, always in view. */
const HEADER_FIELDS = ['name', 'description', 'categoryId', 'tagIds'];
const RECIPE_FIELDS = ['allergens', 'showIngredients'];
const AVAILABLE_WHEN = [
  { value: 'any', label: 'Every open day' },
  { value: 'weekdays', label: 'Certain days of the week' },
  { value: 'dates', label: 'Specific dates' },
];

type Form = UseFormReturnType<GoodFormValues>;

const ADD_NEW = '__add_new__';

/** The good editor's "Add new…" sheet: saves a category or tag, then hands back its new ID. */
function useAddNew(shopId: string, noun: 'category' | 'tag', onAdded: (id: string) => void) {
  const queryClient = useQueryClient();
  const [opened, setOpened] = useState(false);
  const add = useMutation({
    mutationFn: async ({ name, description }: NameValues) => {
      if (noun === 'category') {
        const data = await saveCategory(shopId, { name, description, active: true });
        storeCategories(queryClient, shopId, data);
        return findByName(data.categories, name)?.categoryId;
      }
      const data = await saveTag(shopId, { name, active: true });
      storeTags(queryClient, shopId, data);
      return findByName(data.tags, name)?.tagId;
    },
    onSuccess: (id, { name }) => {
      if (id) onAdded(id);
      notifications.show({ color: STATUS_COLOR.success, message: `${name} added` });
      setOpened(false);
    },
  });
  const open = () => {
    add.reset();
    setOpened(true);
  };
  const sheet = (
    <NameSheet
      opened={opened}
      onClose={() => setOpened(false)}
      noun={noun}
      item={null}
      withDescription={noun === 'category'}
      saving={add.isPending}
      error={add.error}
      onSave={(values) => add.mutate(values)}
    />
  );
  return { open, sheet };
}

/** Above the tabs: the photo, with Name, Description, Category and Tags beside it on larger screens. */
function GoodHeader({
  shopId,
  form,
  categories,
  tags,
  lostCategory,
  photo,
}: {
  shopId: string;
  form: Form;
  categories: GoodsData['categories'];
  tags: GoodsData['tags'];
  lostCategory: boolean;
  photo: ReactNode;
}) {
  const online = useOnline();
  const addCategory = useAddNew(shopId, 'category', (id) => form.setFieldValue('categoryId', id));
  const categoryHelp =
    categories.length === 0
      ? 'No categories yet. Choose “Add new category…” to make one.'
      : lostCategory
        ? 'The category in your Sheet wasn’t found, so this good has none. Choose one, or save to keep none.'
        : undefined;
  const categoryInput = form.getInputProps('categoryId');
  return (
    <div className={classes.header}>
      {photo}
      <Stack gap="md">
        <TextInput label="Name" required maxLength={80} {...form.getInputProps('name')} />
        <Textarea
          label="Description"
          description="Customers see this on your storefront."
          autosize
          minRows={3}
          maxLength={2000}
          {...form.getInputProps('description')}
        />
        <NativeSelect
          label="Category"
          description={categoryHelp}
          data={[
            { value: '', label: 'No category' },
            ...categories.map((category) => ({ value: category.categoryId, label: category.name })),
            { value: ADD_NEW, label: 'Add new category…', disabled: !online },
          ]}
          {...categoryInput}
          onChange={(event) => (event.currentTarget.value === ADD_NEW ? addCategory.open() : categoryInput.onChange(event))}
        />
        <TagsField shopId={shopId} form={form} tags={tags} />
      </Stack>
      {addCategory.sheet}
    </div>
  );
}

function TagsField({ shopId, form, tags }: { shopId: string; form: Form; tags: GoodsData['tags'] }) {
  const online = useOnline();
  const addTag = useAddNew(shopId, 'tag', (id) => form.setFieldValue('tagIds', [...form.getValues().tagIds, id]));
  // Tags that are turned off stay on the good, out of sight, so saving never drops them.
  const shownTagIds = new Set(tags.map((tag) => tag.tagId));
  const hiddenTagIds = form.values.tagIds.filter((tagId) => !shownTagIds.has(tagId));
  return (
    <Input.Wrapper label="Tags" labelElement="div" description="Customers can filter your menu by these, like “Gluten free”.">
      <Group gap="xs">
        <Chip.Group
          multiple
          value={form.values.tagIds.filter((tagId) => shownTagIds.has(tagId))}
          onChange={(picked) => form.setFieldValue('tagIds', [...hiddenTagIds, ...picked])}
        >
          {tags.map((tag) => (
            <Chip key={tag.tagId} value={tag.tagId} size="md">
              {tag.name}
            </Chip>
          ))}
        </Chip.Group>
        <Button variant="subtle" size="compact-sm" leftSection={<IconPlus aria-hidden size={16} />} onClick={addTag.open} disabled={!online}>
          Add new tag…
        </Button>
      </Group>
      {addTag.sheet}
    </Input.Wrapper>
  );
}

/** Part of the good's own form, shown at the top of the Recipe tab. */
function StorefrontRecipeFields({ form }: { form: Form }) {
  return (
    <Section title="On the storefront">
      <TextInput label="Allergens" placeholder="Wheat, eggs, milk" maxLength={300} {...form.getInputProps('allergens')} />
      <Switch
        label="Show ingredients on the storefront"
        description="Lists the ingredient names from this good’s recipe on its storefront page. Amounts stay private."
        {...form.getInputProps('showIngredients', { type: 'checkbox' })}
      />
    </Section>
  );
}

function DatesEditor({ form }: { form: Form }) {
  const [tooMany, setTooMany] = useState(false);
  const dates = form.values.availableDates;
  const addRange = (start: string, end: string) => {
    const result = addDateRange(dates, start, end);
    setTooMany(result.tooMany);
    if (!result.tooMany) form.setFieldValue('availableDates', result.dates);
  };
  const remove = (day: string) => {
    setTooMany(false);
    form.setFieldValue('availableDates', dates.filter((other) => other !== day));
  };
  return (
    <Stack gap="xs">
      <Text size="sm">Tap the first day, then the last, to add every day between. Tap a chosen day to take it off.</Text>
      <Suspense fallback={<Skeleton h={320} aria-label="Loading the calendar" />}>
        <DateRangePicker chosen={dates} onRange={addRange} onRemove={remove} />
      </Suspense>
      {tooMany && <Input.Error>That would be more than 60 dates. Pick a shorter range.</Input.Error>}
      {form.errors.availableDates && <Input.Error>{form.errors.availableDates}</Input.Error>}
      <Group gap="xs">
        <Text size="sm" fw={600}>
          {dates.length === 0 ? 'No dates yet' : `${dates.length} ${dates.length === 1 ? 'date' : 'dates'} chosen`}
        </Text>
        {dates.length > 0 && (
          <Button variant="subtle" size="compact-sm" onClick={() => form.setFieldValue('availableDates', [])}>
            Clear all dates
          </Button>
        )}
      </Group>
    </Stack>
  );
}

/** A segmented control on larger screens; a picker on phones, where three long labels don't fit in a row. */
function AvailableWhen({ form }: { form: Form }) {
  const wide = useMatches({ base: false, sm: true });
  const input = form.getInputProps('availableWhen');
  if (!wide) return <NativeSelect label="Offer it on" data={AVAILABLE_WHEN} {...input} />;
  return (
    <Input.Wrapper label="Offer it on" labelElement="div">
      <Box mt={4}>
        <SegmentedControl aria-label="Offer it on" data={AVAILABLE_WHEN} {...input} />
      </Box>
    </Input.Wrapper>
  );
}

function SaleTab({ form }: { form: Form }) {
  const { values } = form;
  const wide = useMatches({ base: false, sm: true });
  return (
    <div className={classes.sections}>
      <Section title="Selling">
        <Switch label="For sale" description="Turn off for things you only bake for yourself." {...form.getInputProps('sellable', { type: 'checkbox' })} />
        <NativeSelect
          label="Status"
          description="Hidden goods stay off the storefront. Archived goods are put away, and old orders keep them."
          data={[...GOOD_STATUSES]}
          {...form.getInputProps('status')}
        />
        <Switch
          label="Featured"
          description="Featured goods show in their own section at the top of your storefront."
          {...form.getInputProps('featured', { type: 'checkbox' })}
        />
        <Switch
          label="Customers can add inspiration photos"
          {...form.getInputProps('allowInspirationPhotos', { type: 'checkbox' })}
        />
      </Section>

      <Section title="Price">
        <SegmentedControl
          fullWidth={!wide}
          aria-label="How it’s priced"
          data={[
            { value: 'fixed', label: 'Fixed price' },
            { value: 'variable', label: 'Set per order' },
            { value: 'none', label: 'No price' },
          ]}
          style={{ alignSelf: wide ? 'flex-start' : undefined }}
          {...form.getInputProps('priceType')}
        />
        {values.priceType === 'fixed' && (
          <div className={classes.pair}>
            <NumberInput label="Price" prefix="$" decimalScale={2} min={0} allowNegative={false} required {...form.getInputProps('price')} />
          </div>
        )}
        <div className={classes.pair}>
          <TextInput label="Sold by the" placeholder="dozen" maxLength={30} {...form.getInputProps('unitLabel')} />
          <NumberInput
            label="Pieces in each"
            description="For the Bake List, like 12 cookies in a dozen."
            min={0}
            allowDecimal={false}
            allowNegative={false}
            {...form.getInputProps('piecesPerUnit')}
          />
        </div>
      </Section>

      <Section title="Quantity">
        <div className={classes.trio}>
          <NumberInput label="Smallest order" min={0} allowDecimal={false} allowNegative={false} {...form.getInputProps('minQty')} />
          <NumberInput label="Largest order" min={0} allowDecimal={false} allowNegative={false} {...form.getInputProps('maxQty')} />
          <NumberInput
            label="Order in steps of"
            description="For example 2 to sell only pairs."
            min={1}
            allowDecimal={false}
            allowNegative={false}
            {...form.getInputProps('qtyStep')}
          />
        </div>
      </Section>

      <Section title="When it’s available">
        <AvailableWhen form={form} />
        {values.availableWhen === 'weekdays' && (
          <>
            <Chip.Group multiple {...form.getInputProps('availableWeekdays')}>
              <Group gap="xs" role="group" aria-label="Only on these days of the week">
                {WEEKDAYS.map((day, index) => (
                  <Chip key={day} value={String(index)}>
                    {day}
                  </Chip>
                ))}
              </Group>
            </Chip.Group>
            {form.errors.availableWeekdays && <Input.Error>{form.errors.availableWeekdays}</Input.Error>}
          </>
        )}
        {values.availableWhen === 'dates' && <DatesEditor form={form} />}
      </Section>

      <Section title="How many you can make">
        <div className={classes.pair}>
          <NativeSelect
            label="Limit"
            data={[
              { value: 'none', label: 'No limit' },
              { value: 'total', label: 'A total number' },
              { value: 'per_date', label: 'A number per day' },
            ]}
            {...form.getInputProps('stockMode')}
          />
          {values.stockMode !== 'none' && (
            <NumberInput label="How many" min={0} allowDecimal={false} allowNegative={false} required {...form.getInputProps('stock')} />
          )}
        </div>
      </Section>
    </div>
  );
}

function GoodForm({ shopId, data, good }: { shopId: string; data: GoodsData; good: GoodRecord | undefined }) {
  const online = useOnline();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The tab lives in the address, so it survives a reload. Editing one good keeps its tabs on every screen size (D-043).
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const tab = readGoodTab(searchParams);
  const setTab = (next: GoodTab) => void navigate(goodTabPath(location.pathname, next), { replace: true });
  const [editingIngredients, setEditingIngredients] = useState(false);
  const form = useForm<GoodFormValues>({
    initialValues: good ? { ...goodValues(good), categoryId: matchCategory(good.categoryId, data.categories) } : blankGood(),
    validate: goodRules,
  });

  // A category missing from the Sheet is cleared on open, which counts as a change to save.
  const lostCategory = good !== undefined && good.categoryId.trim() !== '' && matchCategory(good.categoryId, data.categories) === '';
  const recipeBusy = tab === 'recipe' && editingIngredients;

  const save = useMutation({
    mutationFn: (values: GoodFormValues) => saveGood(shopId, toGoodPayload(values, good?.goodId)),
    onSuccess: (result, values) => {
      form.resetDirty(values);
      storeGoods(queryClient, shopId, result);
      // The order form lists goods too.
      void queryClient.invalidateQueries({ queryKey: ordersKey(shopId) });
      notifications.show({ color: STATUS_COLOR.success, message: `${values.name.trim()} saved` });
      void navigate('/admin/goods');
    },
  });

  const submit = form.onSubmit(
    (values) => save.mutate(values),
    (errors) => {
      const fields = Object.keys(errors);
      if (fields.some((field) => RECIPE_FIELDS.includes(field))) setTab('recipe');
      else if (fields.some((field) => !HEADER_FIELDS.includes(field))) setTab('sale');
    },
  );
  return (
    <Box pos="relative">
      <ContentBusy visible={save.isPending} label="Saving the good" />
      <Tabs value={tab} onChange={(value) => setTab(GOOD_TABS.find((option) => option === value) ?? 'sale')}>
        <EditPage
          back={<Back />}
          title={good ? `Edit ${good.name}` : 'New good'}
          // While ingredients are open for editing they save on their own, so Save good waits.
          save={{
            label: 'Save good',
            onSubmit: submit,
            dirty: form.isDirty() || lostCategory,
            saving: save.isPending,
            disabled: !online || recipeBusy,
          }}
          feedback={
            <>
              {save.isError && (
                <Alert color={STATUS_COLOR.error} title="Couldn’t save the good">
                  <Text size="sm" style={wrap}>
                    {errorText(save.error)}
                  </Text>
                </Alert>
              )}
              {!online && (
                <Text size="sm" c="dimmed">
                  You’re offline. Saving works again when you’re back online.
                </Text>
              )}
              {recipeBusy && (
                <Text size="sm" c="dimmed">
                  Save or cancel your ingredients first, then you can save the good.
                </Text>
              )}
            </>
          }
          // The recipe saves on its own, so it sits outside the good's form (forms can't nest).
          after={
            tab === 'recipe' && (
              <Tabs.Panel value="recipe" className={classes.recipeAfter}>
                <RecipeTab shopId={shopId} good={good} ingredients={data.ingredients} onEditingChange={setEditingIngredients} />
              </Tabs.Panel>
            )
          }
        >
          <Stack gap="xl">
            <GoodHeader
              shopId={shopId}
              form={form}
              categories={data.categories}
              tags={data.tags}
              lostCategory={lostCategory}
              photo={<GoodPhoto shopId={shopId} good={good} />}
            />
            <div>
              <Tabs.List>
                {GOOD_TABS.map((option) => (
                  <Tabs.Tab key={option} value={option}>
                    {GOOD_TAB_LABELS[option]}
                  </Tabs.Tab>
                ))}
              </Tabs.List>
              <Tabs.Panel value="sale" pt="lg">
                <SaleTab form={form} />
              </Tabs.Panel>
              {tab === 'recipe' && (
                <div className={classes.recipeFields}>
                  <StorefrontRecipeFields form={form} />
                </div>
              )}
            </div>
          </Stack>
        </EditPage>
      </Tabs>
    </Box>
  );
}

function Back() {
  return (
    <Button
      component={Link}
      to="/admin/goods"
      variant="subtle"
      leftSection={<IconChevronLeft aria-hidden size={20} />}
      mih={44}
      px="xs"
      style={{ alignSelf: 'flex-start' }}
    >
      Back to Goods
    </Button>
  );
}

/** Adds a new good, or edits one when the route has a good ID. */
export function GoodEditorScreen() {
  const { shopId } = useAdminContext();
  const { goodId = '' } = useParams();
  const goods = useGoods(shopId);
  const good = goods.data?.goods.find((candidate) => candidate.goodId === goodId);

  let body: ReactNode;
  if (goods.isPending) {
    body = (
      <Stack gap="sm" aria-label="Loading the good">
        <Skeleton height={36} width="50%" />
        <Skeleton height={44} />
        <Skeleton height={240} />
      </Stack>
    );
  } else if (goods.isError && !goods.data) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t open the good">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{errorText(goods.error)}</Text>
          <Button variant="light" onClick={() => void goods.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (goodId !== '' && !good) {
    body = (
      <Alert color={STATUS_COLOR.warning} title="Good not found">
        This good may have been removed from your Sheet.
      </Alert>
    );
  } else {
    return <GoodForm key={goodId} shopId={shopId} data={goods.data} good={good} />;
  }

  return (
    <Stack gap="md">
      <Back />
      {body}
    </Stack>
  );
}
