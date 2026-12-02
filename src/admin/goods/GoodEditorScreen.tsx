/** Add or edit a good: Overview (with the photo), Sale settings and Recipe (plan Section 7, P3-T01). */
import { lazy, Suspense, useState, type ReactNode } from 'react';
import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  Group,
  Input,
  NativeSelect,
  NumberInput,
  Radio,
  SegmentedControl,
  Skeleton,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconChevronLeft, IconPlus, IconTrash } from '@tabler/icons-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { longDate } from '../../components/dates/formatDate';
import { GOOD_STATUSES, type GoodRecord, type GoodsData } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { ordersKey } from '../orders/ordersApi';
import { useAdminContext } from '../shell/AdminShell';
import { addDateRange, blankGood, goodRules, goodValues, matchCategory, newChoice, newOption, toGoodPayload, type GoodFormValues } from './goodForm';
import { GoodPhoto } from './GoodPhoto';
import { RecipeTab } from './RecipeTab';
import { saveGood, storeGoods, useGoods } from './goodsApi';
import { GOOD_TAB_LABELS, GOOD_TABS, goodTabPath, readGoodTab, type GoodTab } from './goodsViewParam';
import { ContentBusy } from '../../components/ContentBusy';
import { EditPage } from '../../components/EditPage';
import { findByName, saveCategory, saveTag, storeCategories, storeTags } from '../settings/categoriesApi';
import { NameSheet, type NameValues } from '../settings/NameSheet';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DateRangePicker = lazy(async () => ({ default: (await import('../../components/dates/DateRangePicker')).DateRangePicker }));
const OVERVIEW_FIELDS = ['name', 'description', 'categoryId', 'allergens', 'internalNotes'];

type Form = UseFormReturnType<GoodFormValues>;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card withBorder component="section" aria-label={title}>
      <Stack gap="sm">
        <Title order={3} size="h4">
          {title}
        </Title>
        {children}
      </Stack>
    </Card>
  );
}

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

function OverviewTab({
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
  const addTag = useAddNew(shopId, 'tag', (id) => form.setFieldValue('tagIds', [...form.getValues().tagIds, id]));
  const categoryHelp =
    categories.length === 0
      ? 'No categories yet. Choose “Add new category…” to make one.'
      : lostCategory
        ? 'The category in your Sheet wasn’t found, so this good has none. Choose one, or save to keep none.'
        : undefined;
  const categoryInput = form.getInputProps('categoryId');
  // Tags that are turned off stay on the good, out of sight, so saving never drops them.
  const shownTagIds = new Set(tags.map((tag) => tag.tagId));
  const hiddenTagIds = form.values.tagIds.filter((tagId) => !shownTagIds.has(tagId));
  return (
    <Stack gap="md">
      {photo}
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
      <Input.Wrapper label="Tags" description="Customers can filter your menu by these, like “Gluten free”.">
        <Group gap="xs" mt={4}>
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
          <Button variant="subtle" size="compact-md" mih={44} leftSection={<IconPlus aria-hidden size={18} />} onClick={addTag.open} disabled={!online}>
            Add new tag…
          </Button>
        </Group>
      </Input.Wrapper>
      <TextInput label="Allergens" placeholder="Wheat, eggs, milk" maxLength={300} {...form.getInputProps('allergens')} />
      <Switch
        size="lg"
        label="Show ingredients on the storefront"
        description="Lists the ingredient names from this good’s recipe on its storefront page. Amounts stay private."
        {...form.getInputProps('showIngredients', { type: 'checkbox' })}
      />
      <Textarea
        label="Your notes"
        description="Only you see these."
        autosize
        minRows={2}
        maxLength={2000}
        {...form.getInputProps('internalNotes')}
      />
      {addCategory.sheet}
      {addTag.sheet}
    </Stack>
  );
}

function OptionsEditor({ form }: { form: Form }) {
  return (
    <Section title="Options">
      <Text size="sm" c="dimmed">
        Choices the customer makes, like Flavor or Size. A price change adds to (or takes off) the price.
      </Text>
      {form.values.options.map((group, groupIndex) => (
        <Card key={group.key} withBorder p="sm" component="fieldset" aria-label={group.name || `Option ${groupIndex + 1}`}>
          <Stack gap="sm">
            <TextInput label="Option name" placeholder="Flavor" maxLength={40} {...form.getInputProps(`options.${groupIndex}.name`)} />
            <Checkbox
              label="The customer must choose one"
              {...form.getInputProps(`options.${groupIndex}.required`, { type: 'checkbox' })}
            />
            {group.choices.map((choice, choiceIndex) => (
              <Group key={choice.key} align="flex-end" wrap="nowrap" gap="xs">
                <TextInput
                  label="Choice"
                  style={{ flex: 1, minWidth: 0 }}
                  maxLength={60}
                  {...form.getInputProps(`options.${groupIndex}.choices.${choiceIndex}.label`)}
                />
                <NumberInput
                  label="Price change"
                  w={120}
                  prefix="$"
                  decimalScale={2}
                  {...form.getInputProps(`options.${groupIndex}.choices.${choiceIndex}.priceChange`)}
                />
                <ActionIcon
                  variant="subtle"
                  size={44}
                  aria-label={`Remove choice ${choice.label || choiceIndex + 1}`}
                  disabled={group.choices.length === 1}
                  onClick={() => form.removeListItem(`options.${groupIndex}.choices`, choiceIndex)}
                >
                  <IconTrash aria-hidden size={20} />
                </ActionIcon>
              </Group>
            ))}
            <Group gap="xs">
              <Button
                variant="light"
                leftSection={<IconPlus aria-hidden size={18} />}
                disabled={group.choices.length >= 20}
                onClick={() => form.insertListItem(`options.${groupIndex}.choices`, newChoice())}
              >
                Add a choice
              </Button>
              <Button variant="subtle" color={STATUS_COLOR.error} onClick={() => form.removeListItem('options', groupIndex)}>
                Remove {group.name || 'this option'}
              </Button>
            </Group>
          </Stack>
        </Card>
      ))}
      <Button
        variant="light"
        leftSection={<IconPlus aria-hidden size={18} />}
        disabled={form.values.options.length >= 10}
        onClick={() => form.insertListItem('options', newOption())}
        style={{ alignSelf: 'flex-start' }}
      >
        Add an option
      </Button>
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
  return (
    <Stack gap="xs">
      <Text size="sm">Tap the first day, then the last, to add every day between. Tap a day twice to add just that day.</Text>
      <Suspense fallback={<Skeleton h={320} aria-label="Loading the calendar" />}>
        <DateRangePicker chosen={dates} onRange={addRange} />
      </Suspense>
      {tooMany && <Input.Error>That would be more than 60 dates. Pick a shorter range.</Input.Error>}
      {form.errors.availableDates && <Input.Error>{form.errors.availableDates}</Input.Error>}
      <Text size="sm" fw={600}>
        {dates.length === 0 ? 'No dates yet' : `${dates.length} ${dates.length === 1 ? 'date' : 'dates'}`}
      </Text>
      {dates.map((day) => (
        <Group key={day} justify="space-between" wrap="nowrap">
          <Text size="sm">
            {longDate(day)}, {day.slice(0, 4)}
          </Text>
          <ActionIcon
            variant="subtle"
            size={44}
            aria-label={`Remove ${longDate(day)}`}
            onClick={() => form.setFieldValue('availableDates', dates.filter((other) => other !== day))}
          >
            <IconTrash aria-hidden size={20} />
          </ActionIcon>
        </Group>
      ))}
    </Stack>
  );
}

function SaleTab({ form }: { form: Form }) {
  const { values } = form;
  return (
    <Stack gap="md">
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
          fullWidth
          aria-label="How it’s priced"
          data={[
            { value: 'fixed', label: 'Fixed price' },
            { value: 'variable', label: 'Set per order' },
            { value: 'none', label: 'No price' },
          ]}
          {...form.getInputProps('priceType')}
        />
        {values.priceType === 'fixed' && (
          <NumberInput label="Price" prefix="$" decimalScale={2} min={0} allowNegative={false} required {...form.getInputProps('price')} />
        )}
        <TextInput label="Sold by the" placeholder="dozen" maxLength={30} {...form.getInputProps('unitLabel')} />
        <NumberInput
          label="Pieces in each"
          description="For the Bake List, like 12 cookies in a dozen."
          min={0}
          allowDecimal={false}
          allowNegative={false}
          {...form.getInputProps('piecesPerUnit')}
        />
      </Section>

      <Section title="Quantity">
        <Group grow align="flex-start">
          <NumberInput label="Smallest order" min={0} allowDecimal={false} allowNegative={false} {...form.getInputProps('minQty')} />
          <NumberInput label="Largest order" min={0} allowDecimal={false} allowNegative={false} {...form.getInputProps('maxQty')} />
        </Group>
        <NumberInput
          label="Order in steps of"
          description="For example 2 to sell only pairs."
          min={1}
          allowDecimal={false}
          allowNegative={false}
          {...form.getInputProps('qtyStep')}
        />
      </Section>

      <OptionsEditor form={form} />

      <Section title="When it’s available">
        <Radio.Group label="Offer it on" {...form.getInputProps('availableWhen')}>
          <Stack gap="sm" mt="xs">
            <Radio value="any" label="Every open day" description="Any day your shop is open." />
            <Radio value="weekdays" label="Certain days of the week" description="Like every Friday and Saturday." />
            <Radio value="dates" label="Certain dates" description="Like the week before a holiday." />
          </Stack>
        </Radio.Group>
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
      </Section>
    </Stack>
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
  const form = useForm<GoodFormValues>({
    initialValues: good ? { ...goodValues(good), categoryId: matchCategory(good.categoryId, data.categories) } : blankGood(),
    validate: goodRules,
  });

  // A category missing from the Sheet is cleared on open, which counts as a change to save.
  const lostCategory = good !== undefined && good.categoryId.trim() !== '' && matchCategory(good.categoryId, data.categories) === '';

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
      const onOverview = Object.keys(errors).some((field) => OVERVIEW_FIELDS.includes(field));
      setTab(onOverview ? 'overview' : 'sale');
    },
  );
  return (
    <Box pos="relative">
      <ContentBusy visible={save.isPending} label="Saving the good" />
      <Tabs value={tab} onChange={(value) => setTab(GOOD_TABS.find((option) => option === value) ?? 'overview')}>
        <EditPage
          back={<Back />}
          title={good ? `Edit ${good.name}` : 'New good'}
          // The recipe tab saves on its own, so the good's Save is hidden there.
          save={
            tab === 'recipe'
              ? undefined
              : { label: 'Save good', onSubmit: submit, dirty: form.isDirty() || lostCategory, saving: save.isPending, disabled: !online }
          }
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
            </>
          }
          // The recipe saves on its own, so it sits outside the good's form (forms can't nest).
          after={
            tab === 'recipe' && (
              <Tabs.Panel value="recipe">
                <RecipeTab shopId={shopId} good={good} ingredients={data.ingredients} />
              </Tabs.Panel>
            )
          }
        >
          <Tabs.List grow>
            {GOOD_TABS.map((option) => (
              <Tabs.Tab key={option} value={option}>
                {GOOD_TAB_LABELS[option]}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {tab !== 'recipe' && (
            <>
              <Tabs.Panel value="overview" pt="md">
                <OverviewTab
                  shopId={shopId}
                  form={form}
                  categories={data.categories}
                  tags={data.tags}
                  lostCategory={lostCategory}
                  photo={<GoodPhoto shopId={shopId} good={good} />} />
              </Tabs.Panel>
              <Tabs.Panel value="sale" pt="md">
                <SaleTab form={form} />
              </Tabs.Panel>
            </>
          )}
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
