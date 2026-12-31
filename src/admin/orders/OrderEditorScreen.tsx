import { useState, type ReactNode } from 'react';
import { adminPaths } from '../../logic/siteLinks';
import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Divider,
  Group,
  NativeSelect,
  NumberInput,
  Radio,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { modals } from '@mantine/modals';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconChevronLeft, IconPlus, IconTrash } from '@tabler/icons-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { formatCents } from '../../components/formatMoney';
import { shortDate } from '../../components/dates/formatDate';
import type { DropsListData } from '../../logic/dropContracts';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type EditorData, type OrderDetail } from '../../logic/orderContracts';
import { DELIVERY_LIMITS } from '../../logic/delivery';
import { questionsFor } from '../../logic/questions';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { dropChoices } from '../drops/dropPage';
import { useDrops } from '../drops/dropsApi';
import { useGoods } from '../goods/goodsApi';
import { AddGoodsPicker } from '../goods/GoodsPicker';
import type { GoodRecord } from '../../logic/goodsContracts';
import type { PickerGood } from '../goods/pickerFilter';
import { priceText } from '../goods/goodForm';
import {
  blankOrder,
  customerSeesChanges,
  dateHint,
  addOnChoices,
  editedOrder,
  editWarnings,
  findGood,
  goodChoiceLabel,
  linePrice,
  liveTotals,
  needsScriptCheck,
  newCustomLine,
  newGoodLine,
  newOrderDetail,
  NO_DROP,
  orderValues,
  pricedByHand,
  stockGoods,
  toPayload,
  usualDeliveryFee,
  type OrderFormValues,
} from './orderForm';
import { emailNote, ordersKey, saveOrder, siteUrl, useEditorData, useOrder } from './ordersApi';
import { ContentBusy } from '../../components/ContentBusy';
import { AFTER_SAVE, EditPage } from '../../components/EditPage';
import { showInstantSaved, showSaved } from '../../components/savedToast';
import { orderDetailKey, useSaveOrder } from './OrderActions';
import { makeId } from '../../logic/newIds';
import { useInstantSave } from '../sync/useInstantSave';
import { BakeryLoader } from '../../components/BakeryLoader';
import { DrivePhoto } from '../../components/DrivePhoto';
import { GoodPhotoStandIn } from '../../components/GoodPhotoStandIn';
import { PHOTO_WIDTH, photoAtWidth } from '../../logic/drive';
import { goodIconKind } from '../../logic/goodIcon';
import classes from './OrderEditorScreen.module.css';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const CUSTOMER_LIST_ID = 'bd-customer-names';
const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;
const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const isWholeQty = (qty: number | string) => typeof qty === 'number' && Number.isInteger(qty) && qty > 0;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card withBorder component="section" aria-label={title}>
      <Stack gap="sm">
        <Title order={2} size="h4">
          {title}
        </Title>
        {children}
      </Stack>
    </Card>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <Group justify="space-between" wrap="nowrap" gap="sm">
      <Text size="sm" fw={strong ? 600 : undefined}>
        {label}
      </Text>
      <Text size="sm" fw={strong ? 600 : undefined} style={{ flexShrink: 0 }}>
        {value}
      </Text>
    </Group>
  );
}

type Form = UseFormReturnType<OrderFormValues>;

/** The add-ons the baker can tick on a good's line (ADDON-01). Each is charged at the line's quantity. */
function LineAddOns({ form, editor, index }: { form: Form; editor: EditorData; index: number }) {
  const line = form.values.lines[index];
  const choices = line ? addOnChoices(line, editor) : [];
  if (!line || choices.length === 0) return null;
  const offered = new Set(line.goodId === null ? [] : (editor.addOnOptions[line.goodId] ?? []));
  const active = new Set(editor.addOns.filter((addOn) => addOn.status === 'Active').map((addOn) => addOn.addOnId));
  return (
    <Checkbox.Group
      label="Add-ons"
      description="Each one is charged for every one ordered."
      value={line.addOnIds}
      onChange={(ids) => form.setFieldValue(`lines.${index}.addOnIds`, choices.map((addOn) => addOn.addOnId).filter((id) => ids.includes(id)))}
    >
      <Stack gap="xs" mt="xs">
        {choices.map((addOn) => (
          <Checkbox
            key={addOn.addOnId}
            value={addOn.addOnId}
            label={`+ ${addOn.name}`}
            description={[
              addOn.price === null ? 'Not priced' : addOn.price === 0 ? 'Free' : `${formatCents(addOn.price)} each`,
              offered.has(addOn.addOnId) && active.has(addOn.addOnId) ? '' : 'No longer offered',
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        ))}
      </Stack>
    </Checkbox.Group>
  );
}

function ItemLines({ form, editor }: { form: Form; editor: EditorData }) {
  return (
    <>
      {form.values.lines.map((line, index) => {
        const good = findGood(editor, line.goodId);
        const price = linePrice(line, editor);
        const label = good ? good.name : 'Custom item';
        return (
          <Stack key={line.key} gap="xs">
            {index > 0 && <Divider />}
            <Box className={good ? classes.goodLine : undefined}>
              {good && (
                <Box className={classes.photo}>
                  {good.imageUrl ? (
                    <DrivePhoto
                      src={photoAtWidth(good.imageUrl, PHOTO_WIDTH.thumb)}
                      alt={good.name}
                      loading="lazy"
                      className={classes.photoFill}
                      fit="cover"
                    />
                  ) : (
                    <GoodPhotoStandIn kind={goodIconKind('', good.name, good.kind === 'box')} className={classes.photoFill} />
                  )}
                </Box>
              )}
              <Stack gap="xs" p={good ? 'md' : 0} className={classes.goodSettings}>
                <Group justify="space-between" wrap="nowrap" align="flex-start">
                  <Stack gap={0} style={{ minWidth: 0 }}>
                    <Text fw={600} style={wrap}>
                      {label}
                    </Text>
                    {line.variant !== '' && (
                      <Text size="sm" c="dimmed" style={wrap}>
                        {line.option ? `Option: ${line.option}` : line.variant}
                      </Text>
                    )}
                  </Stack>
                  <ActionIcon
                    variant="subtle"
                    color={STATUS_COLOR.error}
                    size={44}
                    aria-label={`Remove ${good ? good.name : line.name || 'custom item'}`}
                    onClick={() => form.removeListItem('lines', index)}
                  >
                    <IconTrash aria-hidden size={20} />
                  </ActionIcon>
                </Group>
                {!good && <TextInput label="Item name" maxLength={120} {...form.getInputProps(`lines.${index}.name`)} />}
                {!!good?.options?.length && (
                  <NativeSelect
                    label={`Option for ${good.name}`}
                    required={!line.variant}
                    value={line.option ?? ''}
                    data={[
                      { value: '', label: line.variant ? `Keep saved: ${line.variant}` : 'Choose an option' },
                      ...good.options.map((option) => ({ value: option, label: option })),
                    ]}
                    onChange={(event) => {
                      form.setFieldValue(`lines.${index}.option`, event.currentTarget.value || undefined);
                    }}
                    error={form.errors[`lines.${index}.option`]}
                  />
                )}
                <NumberInput
                  label="Quantity"
                  description={good?.unitLabel ? `Per ${good.unitLabel}` : undefined}
                  min={good?.minQty ?? 1}
                  max={good?.maxQty ?? 10_000}
                  step={good?.qtyStep ?? 1}
                  allowDecimal={false}
                  allowNegative={false}
                  {...form.getInputProps(`lines.${index}.qty`)}
                />
                {pricedByHand(good) ? (
                  <NumberInput
                    label="Price each"
                    description="Leave blank if you haven’t priced it yet."
                    prefix="$"
                    decimalScale={2}
                    min={0}
                    allowNegative={false}
                    {...form.getInputProps(`lines.${index}.price`)}
                  />
                ) : (
                  <Text size="sm" c="dimmed">
                    {price === null ? 'Not priced yet' : `${formatCents(price)} each`}
                  </Text>
                )}
                {good && <LineAddOns form={form} editor={editor} index={index} />}
                <TextInput label="Note for this item" maxLength={500} {...form.getInputProps(`lines.${index}.itemNote`)} />
              </Stack>
            </Box>
          </Stack>
        );
      })}
    </>
  );
}

function Questions({ form, editor }: { form: Form; editor: EditorData }) {
  const inOrder = form.values.lines.flatMap((line) => findGood(editor, line.goodId) ?? []);
  const fits = new Set(questionsFor(editor.questions, inOrder));
  // A question for other goods still shows once it has an answer, so the answer isn't hidden.
  const questions = editor.questions.filter((question) => fits.has(question) || (form.values.answers[question.label] ?? '') !== '');
  const asked = new Set(editor.questions.map((question) => question.label));
  // Answers to questions that have since been removed still show, so saving doesn't lose them.
  const extra = Object.keys(form.values.answers).filter((label) => !asked.has(label));
  const answer = (label: string) => ({
    value: form.values.answers[label] ?? '',
    onChange: (value: string) => form.setFieldValue('answers', { ...form.values.answers, [label]: value }),
  });
  if (questions.length === 0 && extra.length === 0) return null;
  return (
    <Section title="Order form answers">
      {questions.map((question) => {
        const { value, onChange } = answer(question.label);
        switch (question.type) {
          case 'choice':
            return (
              <NativeSelect
                key={question.questionId}
                label={question.label}
                data={[{ value: '', label: 'No answer' }, ...question.options]}
                value={value}
                onChange={(event) => onChange(event.currentTarget.value)}
              />
            );
          case 'longtext':
            return (
              <Textarea
                key={question.questionId}
                label={question.label}
                autosize
                minRows={2}
                maxLength={1000}
                value={value}
                onChange={(event) => onChange(event.currentTarget.value)}
              />
            );
          case 'number':
          case 'date':
          case 'text':
            return (
              <TextInput
                key={question.questionId}
                label={question.label}
                type={question.type === 'date' ? 'date' : 'text'}
                inputMode={question.type === 'number' ? 'decimal' : undefined}
                maxLength={1000}
                value={value}
                onChange={(event) => onChange(event.currentTarget.value)}
              />
            );
        }
      })}
      {extra.map((label) => {
        const { value, onChange } = answer(label);
        return (
          <TextInput key={label} label={label} maxLength={1000} value={value} onChange={(event) => onChange(event.currentTarget.value)} />
        );
      })}
    </Section>
  );
}

/** Why an offline save has to wait, and what the baker can do about it. */
function offlineNote(emailing: boolean, editing: boolean): string {
  if (emailing) return 'You’re offline. Turn off the updated invoice email to save now, or save when you’re back online.';
  if (editing) return 'You’re offline. Your Sheet checks the daily stock of these goods, so saving waits until you’re back online.';
  return 'You’re offline. Saving works again when you’re back online.';
}

interface OrderFormProps {
  shopId: string;
  editor: EditorData;
  order?: OrderDetail;
  /** The drops to choose from, and the drop the baker came from (new orders). */
  drops?: DropsListData;
  fromDrop?: string;
}

/**
 * Asks before a customer email goes out (ORDER-EMAIL-01): send it and save, save without it, or go back to the order.
 */
function confirmEmail(name: string, address: string, what: string, save: (email: boolean) => void) {
  const id = modals.open({
    title: 'Send the customer an email?',
    children: (
      <Stack gap="lg">
        <Text size="sm" style={wrap}>
          Saving will email {what} to {name || 'the customer'} at {address}. Are you sure you want to send it?
        </Text>
        <Stack gap="xs">
          <Button
            onClick={() => {
              modals.close(id);
              save(true);
            }}
          >
            Send email and save
          </Button>
          <Button
            variant="default"
            onClick={() => {
              modals.close(id);
              save(false);
            }}
          >
            Save without email
          </Button>
          <Button variant="subtle" onClick={() => modals.close(id)}>
            Cancel
          </Button>
        </Stack>
      </Stack>
    ),
  });
}

/** The order's goods as picker rows; the Goods tab list adds tags and search words when it's loaded. A good can be added again for another option. */
function orderPickerGoods(editor: EditorData, catalog: readonly GoodRecord[]): PickerGood[] {
  const byId = new Map(catalog.map((good) => [good.goodId, good]));
  return editor.goods.map((good) => {
    const full = byId.get(good.goodId);
    return {
      goodId: good.goodId,
      name: goodChoiceLabel(good),
      detail: priceText(good, formatCents),
      categoryId: good.categoryId,
      tagIds: full?.tagIds ?? [],
      searchText: full ? `${full.description} ${full.allergens}` : '',
      imageUrl: good.imageUrl ?? '',
      isBox: good.kind === 'box',
      added: false,
    };
  });
}

function OrderForm({ shopId, editor, order, drops, fromDrop = '' }: OrderFormProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const online = useOnline();
  const [warnings, setWarnings] = useState<string[]>([]);
  const catalog = useGoods(shopId);
  // New orders get the Order received email; edits get the updated invoice (OR-04, ORDER-EMAIL-01). On by default.
  const canEmail = order?.status !== 'Canceled';
  const [emailOn, setEmailOn] = useState(true);
  const saveEdit = useSaveOrder(shopId);
  const saveNow = useInstantSave(shopId);
  const savedDrop = order?.dropId ?? '';
  const choices = drops ? dropChoices(drops, order ? savedDrop : fromDrop) : [];
  const form = useForm<OrderFormValues>({
    initialValues: order ? orderValues(order, editor) : blankOrder(editor, choices.find((drop) => drop.dropId === fromDrop)),
    validate: {
      dropId: (value) => (value !== '' ? null : 'Choose a drop, or No drop'),
      name: (value) => (value.trim() === '' ? 'Add the customer’s name' : null),
      email: (value) => (value.trim() === '' || looksLikeEmail(value.trim()) ? null : 'Use an email address like you@example.com'),
      dueDate: (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? null : 'Choose the due date'),
      lines: {
        name: (value, values, path) => {
          const index = Number(path.split('.')[1]);
          return values.lines[index]?.goodId === null && value.trim() === '' ? 'Name this item' : null;
        },
        qty: (value) => (isWholeQty(value) ? null : 'Use a whole number of 1 or more'),
        option: (value, values, path) => {
          const line = values.lines[Number(path.split('.')[1])];
          if (!line) return null;
          const good = findGood(editor, line.goodId);
          return good?.options?.length && !line.variant && !value ? 'Choose an option.' : null;
        },
      },
    },
  });

  const emailAsked = (values: OrderFormValues) => canEmail && emailOn && values.email.trim() !== '';
  // An edit emails only when something the customer sees changed; the shop script checks again.
  const emails = (values: OrderFormValues) => emailAsked(values) && (!order || customerSeesChanges(order, values, editor));
  const emailWhat = order ? 'the updated invoice' : 'their order details';
  // Options, add-ons, per-date stock and moving drops wait for the Sheet, and so do edits that email; the rest
  // save at once (D-134). A new order's email goes out in the background, and only a problem pops up (D-215).
  const waitsForSheet = (values: OrderFormValues, email = emails(values)) =>
    order ? email || needsScriptCheck(values, editor, order) : needsScriptCheck(values, editor);
  const payloadFor = (values: OrderFormValues, override: boolean, email: boolean) => ({
    ...toPayload(values, editor, order?.orderId, override),
    email,
    siteUrl: siteUrl(),
  });
  // Why an asked-for edit email didn't go out, when the shop script just says 'off'.
  const skippedNote = (values: OrderFormValues, email: boolean) =>
    order && emailAsked(values) && !email && !emails(values)
      ? liveTotals(values, editor) === null
        ? ' No email sent: the order has no price yet.'
        : ' No email sent: nothing the customer sees changed.'
      : '';

  const save = useMutation({
    mutationFn: ({ values, override, email }: { values: OrderFormValues; override: boolean; email: boolean }) =>
      saveOrder(shopId, payloadFor(values, override, email)),
    onSuccess: (result, { values, email }) => {
      if (!result.saved) {
        setWarnings(result.warnings);
        return;
      }
      form.resetDirty();
      void queryClient.invalidateQueries({ queryKey: ordersKey(shopId) });
      const note = emailNote(result.email, emailWhat) || skippedNote(values, email);
      showSaved(note ? `Order ${result.orderNumber} saved.${note}` : `Order ${result.orderNumber} saved`);
      void navigate(adminPaths.order(result.orderId), AFTER_SAVE);
    },
  });

  const addNow = (values: OrderFormValues, override: boolean, email: boolean) => {
    const found = override ? [] : editWarnings(values, editor);
    if (found.length > 0) {
      setWarnings(found);
      return;
    }
    const orderId = makeId('ord', [...crypto.getRandomValues(new Uint8Array(10))]);
    const name = values.name.trim();
    queryClient.setQueryData(orderDetailKey(shopId, orderId), newOrderDetail(orderId, values, editor));
    void saveNow({
      action: 'orders.save',
      payload: { ...payloadFor(values, override, email), orderId, isNew: true },
      label: `Add an order for ${name}`,
      items: [`orders:${orderId}`, ...stockGoods(values, editor).map((goodId) => `goods:${goodId}`)],
      patches: [],
      ...(email ? { emailed: `the order details for ${name}’s new order` } : {}),
    });
    form.resetDirty(values);
    showInstantSaved(`Order for ${name} saved.${email ? ' The email to the customer is on its way.' : ''}`);
    void navigate(adminPaths.order(orderId), AFTER_SAVE);
  };

  const saveWith = (values: OrderFormValues, override: boolean, email: boolean) => {
    if (waitsForSheet(values, email)) {
      save.mutate({ values, override, email });
      return;
    }
    if (!order) {
      addNow(values, override, email);
      return;
    }
    const found = override ? [] : editWarnings(values, editor, order);
    if (found.length > 0) {
      setWarnings(found);
      return;
    }
    void saveEdit({
      action: 'orders.save',
      payload: payloadFor(values, override, false),
      label: `Edit order ${order.orderNumber}`,
      order,
      next: editedOrder(order, values, editor),
      alsoChanges: stockGoods(values, editor, order),
    });
    form.resetDirty(values);
    const note = skippedNote(values, false);
    showInstantSaved(note ? `Order ${order.orderNumber} saved.${note}` : `Order ${order.orderNumber} saved`);
    void navigate(adminPaths.order(order.orderId), AFTER_SAVE);
  };

  const submit = (override: boolean) =>
    form.onSubmit((values) => {
      setWarnings([]);
      if (values.lines.length === 0) {
        form.setFieldError('lines', 'Add at least one item');
        return;
      }
      if (emails(values)) {
        confirmEmail(values.name.trim(), values.email.trim(), emailWhat, (email) => saveWith(values, override, email));
        return;
      }
      saveWith(values, override, false);
    });

  const totals = liveTotals(form.values, editor);
  const hint = form.values.dueDate !== order?.dueDate ? dateHint(form.values.dueDate, editor) : null;
  const customerNames = [...new Set(editor.customers.map((customer) => customer.name).filter(Boolean))];
  const waits = waitsForSheet(form.values);
  const writeBlocked = (waits && !online) || save.isPending;

  // Picking a saved customer's name from the suggestions fills in their email and phone.
  const changeName = (name: string) => {
    const customer = editor.customers.find((candidate) => candidate.name === name);
    form.setValues(customer ? { name, email: customer.email, phone: customer.phone } : { name });
  };

  // Picking a drop starts the due date on its pickup day, unless one is already set.
  const changeDrop = (dropId: string) => {
    const drop = choices.find((choice) => choice.dropId === dropId);
    form.setValues((values) => ({ dropId, dueDate: values.dueDate || (drop?.pickupDate ?? '') }));
  };

  const addGood = (goodId: string) => {
    const good = findGood(editor, goodId);
    if (good) form.insertListItem('lines', newGoodLine(good));
  };

  return (
    <Box pos="relative">
      <ContentBusy visible={save.isPending} label="Saving the order" />
      <EditPage
        back={<Back orderId={order?.orderId ?? ''}/>}
        title={order ? `Edit order ${order.orderNumber}` : 'New order'}
        save={{ label: 'Save order', onSubmit: submit(false), dirty: form.isDirty(), saving: save.isPending, disabled: waits && !online }}
        feedback={
          <>
            {warnings.length > 0 && (
              <Alert color={STATUS_COLOR.warning} title="This order breaks your shop’s rules">
                <Stack gap="sm" align="flex-start">
                  {warnings.map((warning) => (
                    <Text key={warning} size="sm" style={wrap}>
                      {warning}
                    </Text>
                  ))}
                  <Button type="button" variant="light" disabled={writeBlocked} onClick={() => submit(true)()}>
                    Save anyway
                  </Button>
                </Stack>
              </Alert>
            )}
            {save.isError && (
              <Alert color={STATUS_COLOR.error} title="Couldn’t save the order">
                {errorText(save.error)}
              </Alert>
            )}
            {waits && !online && (
              <Text size="sm" c="dimmed">
                {offlineNote(order !== undefined && emails(form.values), order !== undefined)}
              </Text>
            )}
          </>
        }
      >
        <Stack gap="section">
          {editor.problems.length > 0 && (
            <Alert color={STATUS_COLOR.warning} title="Some rows in your Sheet couldn’t be read">
              <Stack gap={4}>
                {editor.problems.map((problem) => (
                  <Text key={problem} size="sm" style={wrap}>
                    {problem}
                  </Text>
                ))}
              </Stack>
            </Alert>
          )}

          <Section title="Customer">
            <TextInput
              label="Name"
              required
              list={CUSTOMER_LIST_ID}
              autoComplete="off"
              maxLength={120}
              {...form.getInputProps('name')}
              onChange={(event) => changeName(event.currentTarget.value)}
            />
            <datalist id={CUSTOMER_LIST_ID}>
              {customerNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            <TextInput label="Email" type="email" inputMode="email" autoComplete="off" maxLength={254} {...form.getInputProps('email')} />
            <TextInput label="Phone" type="tel" inputMode="tel" autoComplete="off" maxLength={40} {...form.getInputProps('phone')} />
          </Section>

          <Section title="Due">
            <NativeSelect
              label="Drop"
              required
              description="Choose No drop for a one-off order outside your drops."
              data={[
                ...(order ? [] : [{ value: '', label: 'Choose a drop', disabled: true }]),
                { value: NO_DROP, label: 'No drop (one-off order)' },
                ...(savedDrop !== '' && !choices.some((drop) => drop.dropId === savedDrop) ? [{ value: savedDrop, label: 'This order’s drop' }] : []),
                ...choices.map((drop) => ({ value: drop.dropId, label: `${drop.name} (pickup ${shortDate(drop.pickupDate)})` })),
              ]}
              {...form.getInputProps('dropId')}
              onChange={(event) => changeDrop(event.currentTarget.value)}
            />
            <TextInput label="Due date" type="date" required {...form.getInputProps('dueDate')} />
            <TextInput
              label="Payment deadline"
              type="date"
              description="Changing this explicitly changes this order’s payment reminder. Changing the shop policy or pickup date does not move an agreed deadline. Leave blank on a new order to use the shop policy."
              {...form.getInputProps('paymentDueDate')}
            />
            {hint && (
              <Alert color={STATUS_COLOR.warning} p="xs">
                <Text size="sm">{hint} You can still save it.</Text>
              </Alert>
            )}
            <TextInput label="Time (optional)" type="time" {...form.getInputProps('dueTime')} />
            <SegmentedControl
              fullWidth
              aria-label="Pickup or delivery"
              data={[
                { value: 'pickup', label: 'Pickup' },
                { value: 'delivery', label: 'Delivery' },
              ]}
              {...form.getInputProps('fulfillment')}
              onChange={(value) =>
                form.setValues(
                  value === 'delivery'
                    ? { fulfillment: 'delivery', deliveryFee: form.values.deliveryFee === '' ? usualDeliveryFee(editor, form.values.dropId) : form.values.deliveryFee }
                    : { fulfillment: 'pickup' },
                )
              }
            />
            {form.values.fulfillment === 'delivery' && (
              <>
                <Textarea
                  label="Delivery address"
                  description="This isn’t checked against your delivery area or daily limit."
                  autosize
                  minRows={2}
                  maxLength={300}
                  {...form.getInputProps('address')}
                />
                {editor.deliveryFees && (
                  <NumberInput
                    label="Delivery fee"
                    description="Leave blank for no fee."
                    prefix="$"
                    decimalScale={2}
                    min={0}
                    max={DELIVERY_LIMITS.fee / 100}
                    allowNegative={false}
                    inputMode="decimal"
                    {...form.getInputProps('deliveryFee')}
                  />
                )}
              </>
            )}
          </Section>

          <Section title="Items">
            {form.values.lines.length === 0 && (
              <Text size="sm" c={form.errors.lines ? STATUS_COLOR.error : 'dimmed'}>
                {form.errors.lines ? String(form.errors.lines) : 'No items yet. Add a good or a custom item.'}
              </Text>
            )}
            <ItemLines form={form} editor={editor} />
            <Divider />
            <AddGoodsPicker
              label="Add goods"
              title="Add goods to the order"
              emptyText="No goods in your Goods tab yet"
              goods={orderPickerGoods(editor, catalog.data?.goods ?? [])}
              categories={catalog.data?.categories}
              tags={catalog.data?.tags}
              onAdd={(goodIds) => goodIds.forEach(addGood)}
            />
            <Button
              variant="light"
              leftSection={<IconPlus aria-hidden size={18} />}
              onClick={() => form.insertListItem('lines', newCustomLine())}
            >
              Add a custom item
            </Button>
          </Section>

          <Questions form={form} editor={editor} />

          <Section title="Totals">
            {editor.adjustments.map((adjustment) => (
              <Switch
                key={adjustment.adjId}
                label={adjustment.name}
                checked={form.values.adjustmentIds.includes(adjustment.adjId)}
                onChange={(event) =>
                  form.setFieldValue(
                    'adjustmentIds',
                    event.currentTarget.checked
                      ? [...form.values.adjustmentIds, adjustment.adjId]
                      : form.values.adjustmentIds.filter((id) => id !== adjustment.adjId),
                  )
                }
              />
            ))}
            {totals === null ? (
              <Text size="sm" c="dimmed">
                Totals show once every item has a price.
              </Text>
            ) : (
              <Stack gap={4}>
                <Row label="Subtotal" value={formatCents(totals.subtotal)} />
                {totals.applied.map((applied) => (
                  <Row
                    key={applied.name}
                    label={applied.name}
                    value={applied.kind === 'discount' ? `−${formatCents(Math.abs(applied.amount))}` : formatCents(applied.amount)}
                  />
                ))}
                <Row label="Total" value={formatCents(totals.total)} strong />
              </Stack>
            )}
            <Text size="sm">The full balance must be verified before fulfillment.</Text>
          </Section>

          <Section title="Notes">
            <Textarea label="Notes from the customer" autosize minRows={2} maxLength={5000} {...form.getInputProps('customerNotes')} />
            <Textarea
              label="Your notes"
              description="Only you see these."
              autosize
              minRows={2}
              maxLength={5000}
              {...form.getInputProps('internalNotes')}
            />
          </Section>

          {canEmail && (
            <Section title="Tell the customer">
              <Switch
                label={order ? 'Email the customer the updated invoice' : 'Email the customer their order'}
                description={
                  form.values.email.trim() === ''
                    ? 'Add the customer’s email to send it.'
                    : order
                      ? 'Lists what changed. Sent only if something they see changed, like the date, items or total.'
                      : 'The same Order received email customers get when they order from your shop, with a link to their order.'
                }
                checked={emailOn && form.values.email.trim() !== ''}
                disabled={form.values.email.trim() === ''}
                onChange={(event) => setEmailOn(event.currentTarget.checked)}
              />
            </Section>
          )}

          {!order && (
            <Section title="Payment">
              <Radio.Group label="Payment so far" {...form.getInputProps('paidSoFar')}>
                <Stack gap="sm" mt="xs">
                  <Radio value="none" label="Nothing yet" description="It stays in Requests until you verify full payment." />
                  <Radio
                    value="full"
                    label="Paid in full"
                    disabled={!totals || totals.total <= 0}
                    description={totals ? `Records ${formatCents(totals.total)}.` : 'Price every item first.'}
                  />
                </Stack>
              </Radio.Group>
              {form.values.paidSoFar !== 'none' && (
                <NativeSelect
                  label="Paid by"
                  data={PAYMENT_METHODS.map((method) => ({ value: method, label: PAYMENT_METHOD_LABELS[method] }))}
                  {...form.getInputProps('paidMethod')}
                />
              )}
            </Section>
          )}

        </Stack>
      </EditPage>
    </Box>
  );
}

function Back({ orderId }: { orderId: string }) {
  const [to, label] = orderId ? [adminPaths.order(orderId), 'Back to the order'] : ['/admin/orders', 'Back to Orders'];
  return (
    <Button
      component={Link}
      to={to}
      variant="subtle"
      leftSection={<IconChevronLeft aria-hidden size={20} />}
      mih={44}
      px="xs"
      style={{ alignSelf: 'flex-start' }}
    >
      {label}
    </Button>
  );
}

/** Adds a new order, or edits one when the route has an order ID (plan Section 8). */
export function OrderEditorScreen() {
  const { shopId } = useAdminContext();
  const [params] = useSearchParams();
  const orderId = params.get('id') ?? '';
  const fromDrop = params.get('drop') ?? '';
  const needsOrder = orderId !== '';
  const editor = useEditorData(shopId, orderId);
  const order = useOrder(shopId, orderId, needsOrder);
  // A new order picks its drop, so the drops load first. An edit opens without them and offers its own drop.
  const drops = useDrops(shopId);
  const failed = editor.error ?? (needsOrder ? order.error : drops.error);
  const notFound = failed instanceof ApiError && failed.code === 'NOT_FOUND';

  let body: ReactNode;
  if (notFound) {
    body = (
      <Alert color={STATUS_COLOR.warning} title="Order not found">
        This order may have been removed from your Sheet.
      </Alert>
    );
  } else if (failed) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t open the order form">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{errorText(failed)}</Text>
          <Button
            variant="light"
            onClick={() => {
              void editor.refetch();
              if (needsOrder) void order.refetch();
              else void drops.refetch();
            }}
          >
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (!editor.data || (needsOrder ? !order.data : !drops.data)) {
    body = (
      <BakeryLoader name="Loading the order form" />
    );
  } else {
    return needsOrder ? (
      <OrderForm shopId={shopId} editor={editor.data} order={order.data} drops={drops.data} />
    ) : (
      <OrderForm shopId={shopId} editor={editor.data} drops={drops.data} fromDrop={fromDrop} />
    );
  }

  return (
    <Stack gap="md">
      <Back orderId={orderId}/>
      {body}
    </Stack>
  );
}
