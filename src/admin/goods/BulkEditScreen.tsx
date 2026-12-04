/** Change the same fields on many goods at once (GOODS-BULK-01). Every field starts as "Leave as is". */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, Group, Input, List, NativeSelect, NumberInput, SegmentedControl, Stack, Text, TextInput } from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { modals } from '@mantine/modals';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconChevronLeft } from '@tabler/icons-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { ApiError, friendlyError } from '../../api/client';
import { BakeryLoader } from '../../components/BakeryLoader';
import { ContentBusy } from '../../components/ContentBusy';
import { EditPage } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import { showSaved } from '../../components/savedToast';
import { GOOD_STATUSES, type GoodsBulkUpdateData, type GoodsData } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { needsScriptUpdate } from '../drops/dropsApi';
import { useAdminContext } from '../shell/AdminShell';
import { blankBulk, bulkProblem, hasBulkChanges, KEEP, toBulkChanges, type BulkFormValues, type OnOff } from './bulkForm';
import { GoodSection as Section } from './GoodSection';
import { bulkUpdateGoods, storeGoods, useGoods } from './goodsApi';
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

function Skipped({ result }: { result: GoodsBulkUpdateData }) {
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
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const [result, setResult] = useState<GoodsBulkUpdateData | null>(null);
  // Set after a save with nothing skipped; the page then goes back once Save is no longer waiting.
  const [done, setDone] = useState(false);
  const form = useForm<BulkFormValues>({ initialValues: blankBulk() });

  const asked = routeState.safeParse(location.state);
  const selected = goods.data && asked.success ? goods.data.goods.filter((good) => asked.data.goodIds.includes(good.goodId)) : [];

  const save = useMutation({
    mutationFn: () => bulkUpdateGoods(shopId, selected.map((good) => good.goodId), toBulkChanges(form.values)),
    onSuccess: (reply) => {
      storeGoods(queryClient, shopId, reply);
      form.resetDirty();
      const count = `${reply.changed.length} ${reply.changed.length === 1 ? 'good' : 'goods'}`;
      if (reply.skipped.length === 0) {
        showSaved(`${count} changed`);
        setDone(true);
      } else {
        setResult(reply);
      }
    },
  });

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
    const problem = bulkProblem(values);
    if (problem) {
      form.setFieldError(problem.field, problem.message);
      return;
    }
    const count = `${selected.length} ${selected.length === 1 ? 'good' : 'goods'}`;
    modals.openConfirmModal({
      title: `Change ${count}?`,
      children: <Text size="sm">Fields you left as is stay the same on each good.</Text>,
      labels: { confirm: `Change ${count}`, cancel: 'Keep editing' },
      onConfirm: () => save.mutate(),
    });
  });

  return (
    <Box pos="relative">
      <ContentBusy visible={save.isPending} label="Changing the goods" />
      <EditPage
        back={<Back />}
        title={`Editing ${selected.length} ${selected.length === 1 ? 'good' : 'goods'}`}
        description={
          <Text c="dimmed" style={wrap}>
            {selected.map((good) => good.name).join(', ')}
          </Text>
        }
        save={{ label: 'Save changes', onSubmit: submit, dirty: !done && hasBulkChanges(form.values), saving: save.isPending, disabled: !online }}
        feedback={
          <>
            {save.isError && (
              <Alert color={STATUS_COLOR.error} title="Couldn’t change the goods">
                <Text size="sm" style={wrap}>
                  {errorText(save.error)}
                </Text>
              </Alert>
            )}
            {result && <Skipped result={result} />}
            {!online && (
              <Text size="sm" c="dimmed">
                You’re offline. Saving works again when you’re back online.
              </Text>
            )}
          </>
        }
      >
        <BulkFields form={form} data={goods.data} />
      </EditPage>
    </Box>
  );
}
