/** Add or edit a good: photo, name, category and tags up top, then Sale settings and Recipe tabs (plan Section 7, P3-T01). */
import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  Badge,
  Box,
  Button,
  Chip,
  Group,
  Input,
  NativeSelect,
  NumberInput,
  SegmentedControl,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  TextInput,
  useMatches,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconChevronLeft, IconPlus } from '@tabler/icons-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { GOOD_STATUSES, type GoodKind, type GoodRecord, type GoodsData } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { ordersKey } from '../orders/ordersApi';
import { useAdminContext } from '../shell/AdminShell';
import { blankGood, goodRules, goodValues, matchCategory, toGoodPayload, withSavedGood, type GoodFormValues } from './goodForm';
import { GoodPhoto } from './GoodPhoto';
import { GoodSection as Section } from './GoodSection';
import { AVAILABLE_WHEN, DatesEditor, OfferOnPicker, WeekdayChips } from './OfferOnFields';
import { RecipeTab } from './RecipeTab';
import { deleteGood, goodsKey, saveGood, storeGoods, useGoods } from './goodsApi';
import { patch, useInstantSave } from '../sync/useInstantSave';
import {
  GOOD_TAB_LABELS,
  goodsStatusPath,
  goodTabPath,
  goodTabsFor,
  kindGoodsType,
  readGoodTab,
  type GoodTab,
} from './goodsViewParam';
import { BoxContentsTab } from './BoxContentsTab';
import { AddOnOptionsSection, AddOnSaleTab } from './AddOnFields';
import { ContentBusy } from '../../components/ContentBusy';
import { AFTER_SAVE, EditPage } from '../../components/EditPage';
import { findByName, saveCategory, saveTag, storeCategories, storeTags } from '../settings/categoriesApi';
import { NameSheet, type NameValues } from '../settings/NameSheet';
import classes from './GoodEditor.module.css';
import { showInstantSaved, showSaved } from '../../components/savedToast';
import { BakeryLoader } from '../../components/BakeryLoader';
import { shortDate } from '../../components/dates/formatDate';
import { adminPaths } from '../../logic/siteLinks';
import { useHoldingDrop, type HeldBy } from '../drops/dropsApi';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;
/** Fields above the tabs, always in view. */
const HEADER_FIELDS = ['name', 'description', 'categoryId', 'tagIds'];
const RECIPE_FIELDS = ['allergens', 'showIngredients'];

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
      showSaved(`${name} added`);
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
  // An add-on isn't on the Menu, so it has no category (ADDON-01).
  const addOn = form.values.kind === 'addon';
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
        {!addOn && (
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
        )}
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
    <Input.Wrapper
      label="Tags"
      labelElement="div"
      description={
        form.values.kind === 'addon'
          ? 'Shown as small labels next to the add-on, like “Gluten free”.'
          : 'Customers can filter your menu by these, like “Gluten free”.'
      }
    >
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
  const box = form.values.kind === 'box';
  return (
    <Section title="On the storefront">
      <TextInput
        label={box ? 'Other allergens' : 'Allergens'}
        description={
          box
            ? 'The allergens of the goods in this box are added on their own. Add anything else here, like a topping.'
            : 'Filled in from the recipe when you save its ingredients. Add anything else here.'
        }
        maxLength={300}
        {...form.getInputProps('allergens')}
      />
      <Switch
        label="Show ingredients on the storefront"
        description={
          box
            ? 'Lists the ingredient names from the goods in this box on its storefront page. Amounts stay private.'
            : 'Lists the ingredient names from this good’s recipe on its storefront page. Amounts stay private.'
        }
        {...form.getInputProps('showIngredients', { type: 'checkbox' })}
      />
    </Section>
  );
}

const dropDatesText = (drop: HeldBy['drop']) =>
  `Orders ${shortDate(drop.opensOn)} to ${shortDate(drop.closesOn)} · Pickup ${shortDate(drop.pickupDate)}`;

/** The drop this good is in (BOX-03, D-142): it shows and sells the good, whatever its own settings, until it's over. */
function DropHoldSection({ held }: { held: HeldBy }) {
  return (
    <Section title="In a drop">
      <Stack gap={4}>
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>
            {held.drop.name}
          </Text>
          <Badge variant="light" color={held.state === 'open' ? STATUS_COLOR.success : undefined}>
            {held.state === 'open' ? 'Open' : 'Upcoming'}
          </Badge>
        </Group>
        <Text size="sm">{dropDatesText(held.drop)}</Text>
      </Stack>
      <Text size="sm" c="dimmed">
        The drop shows this good on your storefront and takes its orders, even when it’s Hidden or not for sale. Its status, For sale and
        Offer it on are set by the drop until the drop is over.
      </Text>
      <Button component={Link} to={adminPaths.drop(held.drop.dropId)} size="compact-sm" variant="default" style={{ alignSelf: 'flex-start' }}>
        Open the drop
      </Button>
    </Section>
  );
}

function SaleTab({ form, held, goods }: { form: Form; held: HeldBy | null; goods: readonly GoodRecord[] }) {
  const { values } = form;
  const wide = useMatches({ base: false, sm: true });
  const setByDrop = held ? `Set by the drop “${held.drop.name}” until it’s over.` : undefined;
  return (
    <div className={classes.sections}>
      {held && <DropHoldSection held={held} />}
      <Section title="Selling">
        <Switch
          label="For sale"
          description={setByDrop ?? 'Turn off for things you only bake for yourself.'}
          disabled={held !== null}
          {...form.getInputProps('sellable', { type: 'checkbox' })}
        />
        <NativeSelect
          label="Status"
          description={setByDrop ?? 'Hidden goods stay off the storefront. Archived goods are put away, and old orders keep them.'}
          data={[...GOOD_STATUSES]}
          disabled={held !== null}
          {...form.getInputProps('status')}
        />
        <Switch
          label="Featured"
          description="Featured goods show in their own section at the top of your storefront."
          {...form.getInputProps('featured', { type: 'checkbox' })}
        />
        <Switch
          label="Allow customer notes"
          description="Let customers leave a note for this good before adding it to their order. Off by default."
          {...form.getInputProps('allowCustomerNotes', { type: 'checkbox' })}
        />
        <Switch
          label="Allow customization requests"
          description="At checkout, customers can answer your order questions, add notes and share inspiration photos. Off by default."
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

      <AddOnOptionsSection form={form} goods={goods} />

      {values.kind === 'good' && (
        <Section title="Options">
          <Textarea
            label="Options"
            description="One option per line, such as Round or Square. Customers must choose one. All options share this good’s price, recipe, stock and quantity limits. Leave empty for no options."
            autosize
            minRows={3}
            value={(values.options ?? []).join('\n')}
            onChange={(event) => form.setFieldValue('options', event.currentTarget.value.split('\n'))}
            error={form.errors.options}
          />
        </Section>
      )}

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
        {held ? (
          <Stack gap={4}>
            <Text size="sm" style={wrap}>
              {setByDrop}
            </Text>
            <Text size="sm" c="dimmed">
              {dropDatesText(held.drop)}
            </Text>
          </Stack>
        ) : (
          <>
            <OfferOnPicker
              data={AVAILABLE_WHEN}
              value={values.availableWhen}
              onChange={(when) => form.setFieldValue('availableWhen', when as typeof values.availableWhen)}
            />
            {values.availableWhen === 'weekdays' && (
              <WeekdayChips
                value={values.availableWeekdays}
                onChange={(days) => form.setFieldValue('availableWeekdays', days)}
                error={form.errors.availableWeekdays}
              />
            )}
            {values.availableWhen === 'dates' && (
              <DatesEditor
                dates={values.availableDates}
                onChange={(dates) => form.setFieldValue('availableDates', dates)}
                error={form.errors.availableDates}
              />
            )}
          </>
        )}
      </Section>

      <StockSection form={form} />
    </div>
  );
}

function StockSection({ form }: { form: Form }) {
  const { values } = form;
  return (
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
  );
}

/** Deleting for good, offered only once the saved good is archived (GOODS-DELETE-01, D-141). */
function DeleteSection({
  good,
  noun,
  online,
  deleting,
  onDelete,
}: {
  good: GoodRecord;
  noun: string;
  online: boolean;
  deleting: boolean;
  onDelete: () => void;
}) {
  const confirm = () =>
    modals.openConfirmModal({
      title: `Delete ${good.name}?`,
      children: (
        <Text size="sm" style={wrap}>
          {`It’s removed from your Sheet for good. Its photo and recipe Doc go to your Drive trash, where you can restore them for 30 days. Past orders keep its name.`}
        </Text>
      ),
      labels: { confirm: `Delete ${noun}`, cancel: 'Keep it' },
      confirmProps: { color: STATUS_COLOR.error },
      onConfirm: onDelete,
    });
  if (good.status !== 'Archived') {
    return (
      <Section title={`Delete ${noun}`}>
        <Text size="sm" c="dimmed">
          {`To delete this ${noun}, set its Status to Archived and save first.`}
        </Text>
      </Section>
    );
  }
  return (
    <Section title={`Delete ${noun}`}>
      <Text size="sm">
        {noun === 'add-on'
          ? 'Removes this add-on for good. It can’t be in any good’s Add-on options, or an order that isn’t finished.'
          : `Removes this ${noun} for good. It can’t be in a box, a drop that isn’t over, or an order that isn’t finished.`}
      </Text>
      <Button variant="light" color={STATUS_COLOR.error} onClick={confirm} loading={deleting} disabled={!online} style={{ alignSelf: 'flex-start' }}>
        {`Delete ${noun}`}
      </Button>
    </Section>
  );
}

function GoodForm({ shopId, data, good }: { shopId: string; data: GoodsData; good: GoodRecord | undefined }) {
  const online = useOnline();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The tab lives in the address, so it survives a reload. Editing one good keeps its tabs on every screen size (D-043).
  const location = useLocation();
  const [searchParams] = useSearchParams();
  // A good can't become a box later, so a new box is chosen from the Boxes tab (BOX-01).
  const newKind = searchParams.get('kind');
  const kind: GoodKind = good?.kind ?? (newKind === 'box' || newKind === 'addon' ? newKind : 'good');
  const isBox = kind === 'box';
  const isAddOn = kind === 'addon';
  const noun = isBox ? 'box' : isAddOn ? 'add-on' : 'good';
  const tab = readGoodTab(searchParams, kind);
  const tabs = goodTabsFor(kind);
  const listPath = goodsStatusPath('all', kindGoodsType(kind));
  const setTab = (next: GoodTab) => void navigate(goodTabPath(location, next), { replace: true });
  const [editingIngredients, setEditingIngredients] = useState(false);
  const held = useHoldingDrop(shopId, good?.goodId);
  const form = useForm<GoodFormValues>({
    initialValues: good ? { ...goodValues(good), categoryId: matchCategory(good.categoryId, data.categories) } : blankGood(kind),
    validate: goodRules,
  });

  // Saving the ingredients updates the allergens in the Sheet (ALLERGEN-01); show them here unless the baker is typing.
  const savedAllergens = good?.allergens;
  useEffect(() => {
    if (savedAllergens === undefined || form.isDirty('allergens')) return;
    form.setInitialValues({ ...form.getInitialValues(), allergens: savedAllergens });
    form.setFieldValue('allergens', savedAllergens);
    // Only a new value from the Sheet should run this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedAllergens]);

  // A category missing from the Sheet is cleared on open, which counts as a change to save.
  const lostCategory = good !== undefined && good.categoryId.trim() !== '' && matchCategory(good.categoryId, data.categories) === '';
  const recipeBusy = (tab === 'recipe' || tab === 'contents') && editingIngredients;

  // A new good waits for the Sheet to give it an ID; changes to a saved good show at once (D-134).
  const create = useMutation({
    mutationFn: (values: GoodFormValues) => saveGood(shopId, toGoodPayload(values, undefined)),
    onSuccess: (result, values) => {
      form.resetDirty(values);
      storeGoods(queryClient, shopId, result);
      // The order form lists goods too.
      void queryClient.invalidateQueries({ queryKey: ordersKey(shopId) });
      showSaved(`${values.name.trim()} saved`);
      // Stay on the new good as its edit page, so the photo can be added and later saves change this good.
      const savedPath = adminPaths.good(result.goodId);
      void navigate(tab === 'sale' ? savedPath : `${savedPath}&tab=${tab}`, { replace: true, ...AFTER_SAVE });
    },
  });
  const remove = useMutation({
    mutationFn: (goodId: string) => deleteGood(shopId, goodId),
    onSuccess: (result) => {
      storeGoods(queryClient, shopId, result);
      void queryClient.invalidateQueries({ queryKey: ordersKey(shopId) });
      showSaved(`${good?.name ?? `The ${noun}`} deleted`);
      void navigate(listPath, AFTER_SAVE);
    },
  });
  const saveChange = useInstantSave(shopId);
  const save = (values: GoodFormValues) => {
    if (!good) {
      create.mutate(values);
      return;
    }
    const payload = toGoodPayload(values, good.goodId);
    form.resetDirty(values);
    void saveChange({
      action: 'goods.save',
      payload: { good: payload },
      label: `Save ${payload.name}`,
      items: [`goods:${good.goodId}`],
      patches: [
        patch<GoodsData>(goodsKey(shopId), (old) => ({
          ...old,
          goods: old.goods.map((g) => (g.goodId === good.goodId ? withSavedGood(g, payload) : g)),
        })),
      ],
    });
    showInstantSaved(`${payload.name} saved`);
    void navigate(listPath, AFTER_SAVE);
  };

  const submit = form.onSubmit(
    save,
    (errors) => {
      const fields = Object.keys(errors);
      if (fields.some((field) => RECIPE_FIELDS.includes(field))) setTab(isBox ? 'contents' : 'recipe');
      else if (fields.some((field) => !HEADER_FIELDS.includes(field))) setTab('sale');
    },
  );
  return (
    <Box pos="relative">
      <ContentBusy visible={create.isPending || remove.isPending} label={remove.isPending ? `Deleting the ${noun}` : `Saving the ${noun}`} />
      <Tabs value={tab} onChange={(value) => setTab(tabs.find((option) => option === value) ?? 'sale')}>
        <EditPage
          back={<Back kind={kind} />}
          title={good ? `Edit ${good.name}` : `New ${noun}`}
          // While ingredients are open for editing they save on their own, so Save good waits.
          save={{
            label: `Save ${noun}`,
            onSubmit: submit,
            dirty: form.isDirty() || lostCategory,
            saving: create.isPending,
            disabled: (!good && !online) || recipeBusy,
          }}
          feedback={
            <>
              {remove.isError && (
                <Alert color={STATUS_COLOR.error} title={`Couldn’t delete the ${noun}`}>
                  <Text size="sm" style={wrap}>
                    {errorText(remove.error)}
                  </Text>
                </Alert>
              )}
              {create.isError && (
                <Alert color={STATUS_COLOR.error} title={`Couldn’t save the ${noun}`}>
                  <Text size="sm" style={wrap}>
                    {errorText(create.error)}
                  </Text>
                </Alert>
              )}
              {!online && !good && (
                <Text size="sm" c="dimmed">
                  You’re offline. Saving works again when you’re back online.
                </Text>
              )}
              {recipeBusy && (
                <Text size="sm" c="dimmed">
                  {isBox
                    ? 'Save or cancel the box contents first, then you can save the box.'
                    : 'Save or cancel your ingredients first, then you can save the good.'}
                </Text>
              )}
            </>
          }
          // The recipe saves on its own, so it sits outside the good's form (forms can't nest).
          after={
            (tab === 'recipe' && (
              <Tabs.Panel value="recipe" className={classes.recipeAfter}>
                <RecipeTab shopId={shopId} good={good} ingredients={data.ingredients} onEditingChange={setEditingIngredients} />
              </Tabs.Panel>
            )) ||
            (tab === 'contents' && (
              <Tabs.Panel value="contents" className={classes.recipeAfter}>
                <BoxContentsTab shopId={shopId} box={good} data={data} onEditingChange={setEditingIngredients} />
              </Tabs.Panel>
            ))
          }
        >
          <Stack gap="section">
            <GoodHeader
              shopId={shopId}
              form={form}
              categories={data.categories}
              tags={data.tags}
              lostCategory={lostCategory}
              photo={<GoodPhoto shopId={shopId} good={good} galleryEnabled={data.photoGallery === true} />}
            />
            <div>
              <Tabs.List hidden={tabs.length === 1}>
                {tabs.map((option) => (
                  <Tabs.Tab key={option} value={option}>
                    {GOOD_TAB_LABELS[option]}
                  </Tabs.Tab>
                ))}
              </Tabs.List>
              <Tabs.Panel value="sale" pt="lg">
                <Stack gap="section">
                  {isAddOn ? (
                    <AddOnSaleTab form={form} goods={data.goods} addOnId={good?.goodId} stock={<StockSection form={form} />} />
                  ) : (
                    <SaleTab form={form} held={held} goods={data.goods} />
                  )}
                  {good && (
                    <DeleteSection good={good} noun={noun} online={online} deleting={remove.isPending} onDelete={() => remove.mutate(good.goodId)} />
                  )}
                </Stack>
              </Tabs.Panel>
              {(tab === 'recipe' || tab === 'contents') && (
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

const BACK_LABEL: Record<GoodKind, string> = { good: 'Back to Goods', box: 'Back to Boxes', addon: 'Back to Add-ons' };

function Back({ kind = 'good' }: { kind?: GoodKind }) {
  return (
    <Button
      component={Link}
      to={goodsStatusPath('all', kindGoodsType(kind))}
      variant="subtle"
      leftSection={<IconChevronLeft aria-hidden size={20} />}
      mih={44}
      px="xs"
      style={{ alignSelf: 'flex-start' }}
    >
      {BACK_LABEL[kind]}
    </Button>
  );
}

/** Adds a new good, or edits one when the route has a good ID. */
export function GoodEditorScreen() {
  const { shopId } = useAdminContext();
  const goodId = useSearchParams()[0].get('id') ?? '';
  const goods = useGoods(shopId);
  const good = goods.data?.goods.find((candidate) => candidate.goodId === goodId);

  let body: ReactNode;
  if (goods.isPending) {
    body = (
      <BakeryLoader name="Loading the good" />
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
