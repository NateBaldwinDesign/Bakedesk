/**
 * Settings > Pickup and delivery (DELIVERY-01): where customers collect orders, and where, for how much and how often
 * the shop delivers. The address, instructions and map stay private; only paid pickup customers see the first two.
 */
import type { ReactNode } from 'react';
import { Alert, Button, Group, NumberInput, Stack, Switch, Text, TextInput, Textarea, Title } from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { ApiError, friendlyError } from '../../api/client';
import { BakeryLoader } from '../../components/BakeryLoader';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { showInstantSaved } from '../../components/savedToast';
import type { SettingsData } from '../../logic/contracts';
import { DEFAULT_DELIVERY_NOTES, DELIVERY_LIMITS, readDeliveryNotes, type DeliveryNote } from '../../logic/delivery';
import { deliveryAreaSchema, readDeliveryArea, type DeliveryArea } from '../../logic/deliveryArea';
import { PICKUP_INSTRUCTIONS_MAX } from '../../logic/pickupPlace';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { DeliveryAreaEditor } from './DeliveryAreaEditor';
import { useInstantSettings, useShopSettings } from './settingsApi';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const DRAW_FIRST = 'Draw your delivery area before turning on delivery.';

interface Values {
  address: string;
  instructions: string;
  deliveryOn: boolean;
  fee: number | string;
  limit: number | string;
  area: DeliveryArea;
  notes: DeliveryNote[];
}

const numberOr = (text: string | undefined): number | string => {
  const value = Number.parseFloat((text ?? '').replace(/[$,]/g, ''));
  return Number.isFinite(value) ? value : '';
};

const valuesOf = ({ settings }: SettingsData): Values => ({
  address: settings.default_pickup_address ?? '',
  instructions: settings.pickup_instructions ?? '',
  deliveryOn: (settings.delivery_on ?? '').trim().toUpperCase() === 'TRUE',
  fee: numberOr(settings.delivery_fee),
  limit: numberOr(settings.delivery_limit),
  area: readDeliveryArea(settings.delivery_area_json),
  notes: readDeliveryNotes(settings.delivery_notes_json),
});

/** What each value looks like in the Sheet. */
const cellsOf = (values: Values): Record<string, string> => ({
  default_pickup_address: values.address.trim(),
  pickup_instructions: values.instructions.trim(),
  delivery_on: values.deliveryOn ? 'TRUE' : 'FALSE',
  delivery_fee: values.fee === '' ? '' : String(values.fee),
  delivery_limit: values.limit === '' ? '' : String(values.limit),
  delivery_area_json: JSON.stringify(deliveryAreaSchema.parse(values.area)),
  delivery_notes_json: JSON.stringify(values.notes.map((note) => ({ ...note, text: note.text.trim() }))),
});

function NotesFields({ form }: { form: UseFormReturnType<Values> }) {
  const { notes } = form.values;
  const original = JSON.stringify(notes) === JSON.stringify(DEFAULT_DELIVERY_NOTES);
  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Title order={2} size="h4">
          Delivery notes
        </Title>
        <Text size="sm" c="dimmed">
          Customers read these and tick “Sounds good!” before they send a delivery order.
        </Text>
      </Stack>
      {notes.map((note, index) => (
        <Stack key={index} gap={4} align="flex-start">
          <Textarea
            w="100%"
            label={`Note ${index + 1}`}
            description={note.notHome ? 'Swapped for a “please be home” note when an order has goods you hand to customers in person.' : undefined}
            autosize
            minRows={2}
            maxLength={DELIVERY_LIMITS.note}
            {...form.getInputProps(`notes.${index}.text`)}
          />
          <Button variant="subtle" size="compact-sm" color={STATUS_COLOR.error} onClick={() => form.removeListItem('notes', index)}>
            {`Remove note ${index + 1}`}
          </Button>
        </Stack>
      ))}
      <Group gap="xs">
        <Button variant="default" size="compact-sm" disabled={notes.length >= DELIVERY_LIMITS.notes} onClick={() => form.insertListItem('notes', { text: '' })}>
          Add a note
        </Button>
        <Button variant="subtle" size="compact-sm" disabled={original} onClick={() => form.setFieldValue('notes', DEFAULT_DELIVERY_NOTES.map((note) => ({ ...note })))}>
          Use the original notes
        </Button>
      </Group>
    </Stack>
  );
}

function Page({ save, feedback, children }: { save?: EditPageSave; feedback?: ReactNode; children: ReactNode }) {
  return (
    <EditPage
      back={<BackToMore />}
      title="Pickup and delivery"
      description="Where customers collect orders, and whether you deliver."
      save={save}
      feedback={feedback}
    >
      {children}
    </EditPage>
  );
}

function PickupDeliveryForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const saveSettings = useInstantSettings(shopId);
  const form = useForm<Values>({
    initialValues: valuesOf(data),
    validate: {
      deliveryOn: (on, values) => (on && values.area.areas.length === 0 ? DRAW_FIRST : null),
      fee: (fee) => (fee === '' || (typeof fee === 'number' && fee >= 0 && fee * 100 <= DELIVERY_LIMITS.fee) ? null : `Use $0 to $${DELIVERY_LIMITS.fee / 100}, or leave it blank.`),
      limit: (limit) =>
        limit === '' || (typeof limit === 'number' && Number.isInteger(limit) && limit >= 1 && limit <= DELIVERY_LIMITS.perDay)
          ? null
          : `Use a whole number from 1 to ${DELIVERY_LIMITS.perDay}, or leave it blank for no limit.`,
      area: (area) => {
        const checked = deliveryAreaSchema.safeParse(area);
        return checked.success ? null : (checked.error.issues[0]?.message ?? 'Check your delivery area.');
      },
      notes: { text: (text) => (text.trim() === '' ? 'Write the note, or remove it.' : null) },
    },
  });

  const save = (values: Values) => {
    // Only what changed, so a page left open never puts back an older value.
    const before = cellsOf(form.getInitialValues());
    const changed = Object.fromEntries(Object.entries(cellsOf(values)).filter(([key, cell]) => cell !== before[key]));
    form.setInitialValues(values);
    form.resetDirty(values);
    if (Object.keys(changed).length > 0) void saveSettings(changed, 'Save pickup and delivery');
    showInstantSaved('Pickup and delivery saved');
  };
  const noArea = form.values.area.areas.length === 0;

  return (
    <Page save={{ label: 'Save pickup and delivery', onSubmit: form.onSubmit(save), dirty: form.isDirty(), saving: false }}>
      <Stack gap="section">
        <Stack gap="md">
          <Stack gap={4}>
            <Title order={2} size="h4">
              Pickup
            </Title>
            <Text size="sm" c="dimmed">
              Private. Only customers who have paid in full for pickup see these, in their emails and on their order page. They’re never on your website.
            </Text>
          </Stack>
          <TextInput label="Pickup address" description="Street, city, state and ZIP." autoComplete="street-address" maxLength={300} {...form.getInputProps('address')} />
          <Textarea
            label="Pickup instructions (optional)"
            description="For example, “Orders are in the pre-order cabinet outside” or “Please knock when you arrive.” A drop can have its own."
            autosize
            minRows={2}
            maxLength={PICKUP_INSTRUCTIONS_MAX}
            {...form.getInputProps('instructions')}
          />
        </Stack>

        <Stack gap="md">
          <Title order={2} size="h4">
            Delivery
          </Title>
          <Switch
            label="Offer delivery"
            description={
              noArea
                ? 'Draw your delivery area below first.'
                : 'For drops and regular requests. Each drop can change this.'
            }
            {...form.getInputProps('deliveryOn', { type: 'checkbox' })}
          />
          {form.values.deliveryOn && noArea && !form.errors.deliveryOn && (
            <Alert color={STATUS_COLOR.warning}>Customers aren’t offered delivery until you draw your delivery area and save it.</Alert>
          )}
          <NumberInput label="Delivery fee" description="Leave it blank for free delivery." prefix="$" min={0} max={DELIVERY_LIMITS.fee / 100} decimalScale={2} maw={280} {...form.getInputProps('fee')} />
          <NumberInput
            label="Delivery limit"
            description="The most deliveries for each drop, or each day for regular requests. Leave it blank for no limit."
            min={1}
            max={DELIVERY_LIMITS.perDay}
            allowDecimal={false}
            maw={280}
            {...form.getInputProps('limit')}
          />
        </Stack>

        <Stack gap="xs">
          <DeliveryAreaEditor shopId={shopId} area={form.values.area} onChange={(area) => form.setFieldValue('area', area)} pickupAddress={form.values.address} />
          {form.errors.area && (
            <Text size="sm" c={STATUS_COLOR.error} role="alert">
              {form.errors.area}
            </Text>
          )}
        </Stack>

        <NotesFields form={form} />
      </Stack>
    </Page>
  );
}

export function PickupDeliveryScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);
  if (settings.data) return <PickupDeliveryForm shopId={shopId} data={settings.data} />;
  return (
    <Page>
      {settings.isPending ? (
        <BakeryLoader name="Loading your pickup and delivery settings" />
      ) : (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your pickup and delivery settings">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(settings.error)}</Text>
            <Button variant="light" onClick={() => settings.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
    </Page>
  );
}
