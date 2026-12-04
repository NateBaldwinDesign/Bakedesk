/** Change the same fields on many goods at once (GOODS-BULK-01). Every field starts as "Leave as is". */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, Group, Input, List, NativeSelect, NumberInput, SegmentedControl, Stack, Text, TextInput } from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { modals } from '@mantine/modals';
import { IconChevronLeft } from '@tabler/icons-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { ApiError, friendlyError } from '../../api/client';
import { BakeryLoader } from '../../components/BakeryLoader';
import { EditPage } from '../../components/EditPage';
import { showInstantSaved } from '../../components/savedToast';
import { applyBulkChanges } from '../../logic/goodsBulk';
import { holdingDrop } from '../../logic/drops';
import { useDrops } from '../drops/dropsApi';
import {
  GOOD_STATUSES,
  goodsBulkChangesSchema,
  type GoodRecord,
  type GoodsBulkChanges,
  type GoodsBulkUpdateData,
  type GoodsData,
} from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { needsScriptUpdate } from '../drops/dropsApi';
import { useAdminContext } from '../shell/AdminShell';
import { blankBulk, bulkProblem, hasBulkChanges, KEEP, toBulkChanges, type BulkFormValues, type OnOff } from './bulkForm';
import { GoodSection as Section } from './GoodSection';
import { goodsKey, useGoods } from './goodsApi';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { AVAILABLE_WHEN, DatesEditor, OfferOnPicker, WeekdayChips } from './OfferOnFields';
import classes from './GoodEditor.module.css';

type Form = UseFormReturnType<BulkFormValues>;

const wrap = { overflowWrap: 'anywhere' } as const;
const LEAVE = { value: KEEP, label: 'Leave as is' };
const KEEP_OWN = 'Leave blank to keep each good’s own.';
const routeState = z.object({ goodIds: z.array(z.string()) });

const errorText = (error: unknown) => {
  if (needsScriptUpdate(error)) return 'Update your shop script to the newest version to change many goods at once. See the setup guide.';
  return error instanceof ApiError ? error.message : friendlyError(error);
};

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

function OnOffField({ form, field, label, description }: { form: Form; field: keyof BulkFormValues; label: string; description?: string }) {
  return (
    <Input.Wrapper label={label} description={description} labelElement="div">
      <Box mt={4}>
        <SegmentedControl
          aria-label={label}
          data={[LEAVE, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]}
          value={form.values[field] as OnOff}
          onChange={(value) => form.setFieldValue(field, value as never)}
        />
      </Box>
    </Input.Wrapper>
  );
}

function TagChips({ label, description, tags, value, onChange }: {
  label: string;
  description?: string;
  tags: GoodsData['tags'];
  value: string[];
  onChange: (tagIds: string[]) => void;
}) {
  return (
    <Input.Wrapper label={label} description={description} labelElement="div">
      <Chip.Group multiple value={value} onChange={onChange}>
        <Group gap="xs" mt={4} role="group" aria-label={label}>
          {tags.map((tag) => (
            <Chip key={tag.tagId} value={tag.tagId} size="md">
              {tag.name}
            </Chip>
          ))}
        </Group>
      </Chip.Group>
    </Input.Wrapper>
  );
}

function TagsSection({ form, tags }: { form: Form; tags: GoodsData['tags'] }) {
  const { values } = form;
  // A tag can't be both added and taken off, so picking it on one side clears it from the other.
  const pick = (side: 'addTagIds' | 'removeTagIds', other: 'addTagIds' | 'removeTagIds') => (tagIds: string[]) => {
    form.setFieldValue(side, tagIds);
    form.setFieldValue(other, values[other].filter((id) => !tagIds.includes(id)));
  };
  return (
    <Section title="Tags">
      {tags.length === 0 ? (
        <Text size="sm" c="dimmed">
          No tags yet. Add tags in More, then Categories and tags.
        </Text>
      ) : (
        <>
          <SegmentedControl
            aria-label="Tags"
            data={[LEAVE, { value: 'addRemove', label: 'Add or take off' }, { value: 'replace', label: 'Replace all' }]}
            style={{ alignSelf: 'flex-start' }}
            {...form.getInputProps('tagMode')}
          />
          {values.tagMode === 'addRemove' && (
            <>
              <TagChips label="Add these tags" tags={tags} value={values.addTagIds} onChange={pick('addTagIds', 'removeTagIds')} />
              <TagChips label="Take off these tags" tags={tags} value={values.removeTagIds} onChange={pick('removeTagIds', 'addTagIds')} />
            </>
          )}
          {values.tagMode === 'replace' && (
            <TagChips
              label="New tags"
              description="Every selected good gets exactly these tags. Choose none to take all tags off."
              tags={tags}
              value={values.replaceTagIds}
              onChange={(tagIds) => form.setFieldValue('replaceTagIds', tagIds)}
            />
          )}
        </>
      )}
    </Section>
  );
}

function BulkFields({ form, data }: { form: Form; data: GoodsData }) {
  const { values } = form;
  return (
    <div className={classes.sections}>
      <TagsSection form={form} tags={data.tags} />

      <Section title="Selling">
        <NativeSelect
          label="Category"
          data={[LEAVE, { value: '', label: 'No category' }, ...data.categories.map((category) => ({ value: category.categoryId, label: category.name }))]}
          {...form.getInputProps('categoryId')}
        />
        <OnOffField form={form} field="sellable" label="For sale" />
        <NativeSelect label="Status" data={[LEAVE, ...GOOD_STATUSES]} {...form.getInputProps('status')} />
        <OnOffField form={form} field="featured" label="Featured" />
        <OnOffField form={form} field="allowInspirationPhotos" label="Customers can add inspiration photos" />
      </Section>

      <Section title="Price">
        <NativeSelect
          label="How it’s priced"
          data={[
            LEAVE,
            { value: 'fixed', label: 'Fixed price' },
            { value: 'variable', label: 'Set per order' },
            { value: 'none', label: 'No price' },
          ]}
          {...form.getInputProps('priceType')}
        />
        {values.priceType !== KEEP && (
          <div className={classes.pair}>
            {values.priceType === 'fixed' && (
              <NumberInput label="Price" prefix="$" decimalScale={2} min={0} allowNegative={false} required {...form.getInputProps('price')} />
            )}
            <TextInput label="Sold by the" placeholder="dozen" description={KEEP_OWN} maxLength={30} {...form.getInputProps('unitLabel')} />
          </div>
        )}
      </Section>

      <Section title="Quantity">
        <Text size="sm" c="dimmed">
          {KEEP_OWN}
        </Text>
        <div className={classes.trio}>
          <NumberInput label="Smallest order" min={0} allowDecimal={false} allowNegative={false} {...form.getInputProps('minQty')} />
          <NumberInput label="Largest order" min={0} allowDecimal={false} allowNegative={false} {...form.getInputProps('maxQty')} />
          <NumberInput label="Order in steps of" min={1} allowDecimal={false} allowNegative={false} {...form.getInputProps('qtyStep')} />
        </div>
      </Section>

      <Section title="When it’s available">
        <OfferOnPicker
          data={[LEAVE, ...AVAILABLE_WHEN]}
          value={values.availableWhen}
          onChange={(when) => form.setFieldValue('availableWhen', when as BulkFormValues['availableWhen'])}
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
      </Section>

      <Section title="How many you can make">
        <div className={classes.pair}>
          <NativeSelect
            label="Limit"
            data={[
              LEAVE,
              { value: 'none', label: 'No limit' },
              { value: 'total', label: 'A total number' },
              { value: 'per_date', label: 'A number per day' },
            ]}
            {...form.getInputProps('stockMode')}
          />
          {values.stockMode !== KEEP && values.stockMode !== 'none' && (
            <NumberInput label="How many" min={0} allowDecimal={false} allowNegative={false} required {...form.getInputProps('stock')} />
          )}
        </div>
      </Section>

      <Section title="On the storefront">
        <Checkbox label="Change allergens" {...form.getInputProps('changeAllergens', { type: 'checkbox' })} />
        {values.changeAllergens && (
          <TextInput
            label="Allergens"
            description="Leave blank to take allergens off."
            placeholder="Wheat, eggs, milk"
            maxLength={300}
            {...form.getInputProps('allergens')}
          />
        )}
        <OnOffField form={form} field="showIngredients" label="Show ingredients on the storefront" />
      </Section>
    </div>
  );
}

type BulkResult = Pick<GoodsBulkUpdateData, 'changed' | 'skipped'>;

/** What `goods.bulkUpdate` will change and skip, worked out the same way the script does. */
function previewBulk(
  goods: readonly GoodRecord[],
  changes: GoodsBulkChanges,
  heldBy: (goodId: string) => string | null,
): BulkResult & { goods: GoodRecord[] } {
  const result: BulkResult & { goods: GoodRecord[] } = { changed: [], skipped: [], goods: [] };
  for (const good of goods) {
    const merged = applyBulkChanges(good, changes, heldBy(good.goodId));
    if (merged.ok) {
      result.changed.push(good.goodId);
      result.goods.push(merged.good);
    } else {
      result.skipped.push({ goodId: good.goodId, name: good.name, reason: merged.reason });
    }
  }
  return result;
}

/** Tags taken out of the Sheet are dropped rather than added, like the script does. */
function knownTagsOnly(changes: GoodsBulkChanges, tags: GoodsData['tags']): GoodsBulkChanges {
  const known = new Set(tags.map((tag) => tag.tagId));
  const keep = (ids: string[]) => ids.filter((id) => known.has(id));
  if (changes.tags?.mode === 'replace') return { ...changes, tags: { mode: 'replace', tagIds: keep(changes.tags.tagIds) } };
  if (changes.tags?.mode === 'addRemove') return { ...changes, tags: { ...changes.tags, add: keep(changes.tags.add) } };
  return changes;
}

function Skipped({ result }: { result: BulkResult }) {
  return (
    <Alert color={STATUS_COLOR.warning} title={`Changed ${result.changed.length}. ${result.skipped.length} couldn’t be changed`}>
      <List size="sm" spacing={4}>
        {result.skipped.map((skip) => (
          <List.Item key={skip.goodId} style={wrap}>
            <Text span fw={600} size="sm">
              {skip.name}:
            </Text>{' '}
            {skip.reason}
          </List.Item>
        ))}
      </List>
    </Alert>
  );
}

export function BulkEditScreen() {
  const { shopId } = useAdminContext();
  const goods = useGoods(shopId);
  const drops = useDrops(shopId);
  const location = useLocation();
  const navigate = useNavigate();
  const saveChange = useInstantSave(shopId);
  const [result, setResult] = useState<BulkResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Set after a save with nothing skipped; the page then goes back.
  const [done, setDone] = useState(false);
  const form = useForm<BulkFormValues>({ initialValues: blankBulk() });

  const asked = routeState.safeParse(location.state);
  const selected = goods.data && asked.success ? goods.data.goods.filter((good) => asked.data.goodIds.includes(good.goodId)) : [];

  const save = () => {
    const sent = toBulkChanges(form.values);
    const parsed = goodsBulkChangesSchema.safeParse(sent);
    if (!parsed.success || !goods.data) {
      setProblem(parsed.error?.issues[0]?.message ?? 'Choose something to change.');
      return;
    }
    const changes = knownTagsOnly(parsed.data, goods.data.tags);
    // Goods in a drop that isn't over keep the drop's status, For sale and Offer it on (BOX-03, D-142).
    const heldBy = (goodId: string) => (drops.data ? (holdingDrop(drops.data.drops, goodId, drops.data.today)?.name ?? null) : null);
    const preview = previewBulk(selected, changes, heldBy);
    form.resetDirty();
    if (preview.changed.length > 0) {
      const changedGoods = new Map(preview.goods.map((good) => [good.goodId, good]));
      void saveChange({
        action: 'goods.bulkUpdate',
        payload: { goodIds: selected.map((good) => good.goodId), changes: sent },
        label: `Change ${preview.changed.length} ${preview.changed.length === 1 ? 'good' : 'goods'}`,
        items: preview.changed.map((goodId) => `goods:${goodId}`),
        patches: [
          patch<GoodsData>(goodsKey(shopId), (old) => ({
            ...old,
            goods: old.goods.map((good) => {
              const merged = changedGoods.has(good.goodId) ? applyBulkChanges(good, changes) : null;
              return merged?.ok ? merged.good : good;
            }),
          })),
        ],
      });
    }
    const count = `${preview.changed.length} ${preview.changed.length === 1 ? 'good' : 'goods'}`;
    if (preview.skipped.length === 0) {
      showInstantSaved(`${count} changed`);
      setDone(true);
    } else {
      setResult(preview);
    }
  };

  useEffect(() => {
    if (done) void navigate('/admin/goods');
  }, [done, navigate]);

  if (goods.isPending) return <BakeryLoader name="Loading goods" />;
  if (goods.isError && !goods.data) {
    return (
      <Stack gap="md">
        <Back />
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your goods">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(goods.error)}</Text>
            <Button variant="light" onClick={() => void goods.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      </Stack>
    );
  }
  if (selected.length === 0) {
    return (
      <Stack gap="md" align="flex-start">
        <Back />
        <Text c="dimmed">No goods selected. On Goods, tap Select, then pick the goods to change.</Text>
      </Stack>
    );
  }

  const submit = form.onSubmit((values) => {
    setResult(null);
    setProblem(null);
    const fieldProblem = bulkProblem(values);
    if (fieldProblem) {
      form.setFieldError(fieldProblem.field, fieldProblem.message);
      return;
    }
    const count = `${selected.length} ${selected.length === 1 ? 'good' : 'goods'}`;
    modals.openConfirmModal({
      title: `Change ${count}?`,
      children: <Text size="sm">Fields you left as is stay the same on each good.</Text>,
      labels: { confirm: `Change ${count}`, cancel: 'Keep editing' },
      onConfirm: save,
    });
  });

  return (
    <Box pos="relative">
      <EditPage
        back={<Back />}
        title={`Editing ${selected.length} ${selected.length === 1 ? 'good' : 'goods'}`}
        description={
          <Text c="dimmed" style={wrap}>
            {selected.map((good) => good.name).join(', ')}
          </Text>
        }
        save={{ label: 'Save changes', onSubmit: submit, dirty: !done && hasBulkChanges(form.values), saving: false }}
        feedback={
          <>
            {problem && (
              <Alert color={STATUS_COLOR.error} title="Couldn’t change the goods">
                <Text size="sm" style={wrap}>
                  {problem}
                </Text>
              </Alert>
            )}
            {result && <Skipped result={result} />}
          </>
        }
      >
        <BulkFields form={form} data={goods.data} />
      </EditPage>
    </Box>
  );
}
