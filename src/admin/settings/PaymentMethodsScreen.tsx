import { Alert, Button, Radio, Skeleton, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import type { SettingsData } from '../../logic/contracts';
import { bareHandle } from '../../logic/invoice';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { saveSettings, settingsKey, useShopSettings } from './settingsApi';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

type DepositMode = 'percent' | 'flat' | 'none';
const asMode = (value: string | undefined): DepositMode => (value === 'flat' || value === 'none' ? value : 'percent');

/** Plain-English check of the deposit; the shop script checks it again on save. */
export function depositProblem(mode: DepositMode, value: string): string | null {
  if (mode === 'none') return null;
  const text = value.trim().replace(/^\$/, '');
  const number = Number(text);
  if (text === '' || !Number.isFinite(number) || number < 0) {
    return mode === 'percent' ? 'Use a percent from 0 to 100.' : 'Use a dollar amount like 25 or 25.50.';
  }
  if (mode === 'percent') return number <= 100 ? null : 'Use a percent from 0 to 100.';
  return /^\d+(\.\d{1,2})?$/.test(text) ? null : 'Use a dollar amount like 25 or 25.50.';
}

const LINK_FIELDS = [
  { field: 'venmo', method: 'venmo', label: 'Venmo username', name: 'Venmo', placeholder: '@yourname' },
  { field: 'cashapp', method: 'cashapp', label: 'Cash App $cashtag', name: 'Cash App', placeholder: '$yourname' },
  { field: 'paypal', method: 'paypal', label: 'PayPal.me name', name: 'PayPal', placeholder: 'paypal.me/yourname' },
] as const;

function PaymentForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const values = data.settings;
  const form = useForm({
    initialValues: {
      depositMode: asMode(values.deposit_mode),
      depositValue: values.deposit_value ?? '',
      venmo: values.venmo_handle ?? '',
      cashapp: values.cashapp_cashtag ?? '',
      paypal: values.paypal_handle ?? '',
      zelle: values.zelle_contact ?? '',
      notes: values.payment_notes ?? '',
    },
    validate: {
      depositValue: (value, all) => depositProblem(all.depositMode, value),
    },
  });

  const save = useMutation({
    mutationFn: (entered: typeof form.values) =>
      saveSettings(shopId, {
        deposit_mode: entered.depositMode,
        deposit_value: entered.depositValue.trim().replace(/^\$/, ''),
        venmo_handle: entered.venmo.trim(),
        cashapp_cashtag: entered.cashapp.trim(),
        paypal_handle: entered.paypal.trim(),
        zelle_contact: entered.zelle.trim(),
        payment_notes: entered.notes.trim(),
      }),
    onSuccess: (saved, entered) => {
      form.resetDirty(entered);
      queryClient.setQueryData(settingsKey(shopId), saved);
      notifications.show({ color: STATUS_COLOR.success, message: 'Payment settings saved' });
    },
  });
  const mode = form.values.depositMode;

  return (
    <PaymentPage
      save={{
        label: 'Save payment settings',
        onSubmit: form.onSubmit((submitted) => save.mutate(submitted)),
        dirty: form.isDirty(),
        saving: save.isPending,
        disabled: !online,
      }}
      feedback={
        <>
          {save.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t save your payment settings">
              {errorText(save.error)}
            </Alert>
          )}
          {!online && <Text size="sm">You’re offline. Connect to the internet to save changes.</Text>}
        </>
      }
    >
      <Stack gap="lg">
        <Stack gap="sm">
          <Title order={2} size="h4">
            Deposit
          </Title>
          <Radio.Group
            label="How much to ask for up front"
            description="Used for new invoices. Orders you’ve already priced keep their deposit."
            {...form.getInputProps('depositMode')}
          >
            <Stack gap="xs" mt="xs">
              <Radio value="percent" label="Percent of the total" />
              <Radio value="flat" label="Flat amount" />
              <Radio value="none" label="No deposit" />
            </Stack>
          </Radio.Group>
          {mode !== 'none' && (
            <TextInput
              key={mode}
              label={mode === 'percent' ? 'Deposit percent' : 'Deposit amount'}
              inputMode="decimal"
              leftSection={mode === 'flat' ? '$' : undefined}
              rightSection={mode === 'percent' ? '%' : undefined}
              maxLength={10}
              {...form.getInputProps('depositValue')}
            />
          )}
        </Stack>

        <Stack gap="sm">
          <Title order={2} size="h4">
            Payment methods
          </Title>
          <Text size="sm" c="dimmed">
            Customers see these on their order page once you send the invoice. Leave a box blank to hide that method.
          </Text>
          {LINK_FIELDS.map(({ field, method, label, name, placeholder }) => {
            const entered = form.values[field].trim();
            const noButton = entered !== '' && bareHandle(method, entered) === '';
            return (
              <Stack key={field} gap={4}>
                <TextInput label={label} placeholder={placeholder} autoCapitalize="none" autoCorrect="off" maxLength={80} {...form.getInputProps(field)} />
                {noButton && (
                  <Text size="sm">
                    Heads up: this doesn’t look like a {name} name, so customers won’t get a {name} button. They’ll see it to copy instead.
                  </Text>
                )}
              </Stack>
            );
          })}
          <TextInput
            label="Zelle email or phone"
            description="Zelle has no payment link, so customers get a Copy button."
            autoCapitalize="none"
            autoCorrect="off"
            maxLength={80}
            {...form.getInputProps('zelle')}
          />
          <Textarea
            label="Payment notes"
            description="Shown to customers with the payment methods, for example when deposits are refundable."
            autosize
            minRows={3}
            maxLength={1000}
            {...form.getInputProps('notes')}
          />
        </Stack>
      </Stack>
    </PaymentPage>
  );
}

function PaymentPage(props: Pick<Parameters<typeof EditPage>[0], 'save' | 'feedback' | 'children'>) {
  return (
    <EditPage
      back={<BackToMore />}
      title="Payment methods"
      description="The deposit you ask for, and how customers can pay you."
      {...props}
    />
  );
}

/** Deposit and payment methods (plan Section 8, P5-T03 part 2). */
export function PaymentMethodsScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  if (settings.data) return <PaymentForm shopId={shopId} data={settings.data} />;
  return (
    <PaymentPage>
      {settings.isPending && (
        <Stack gap="sm" aria-label="Loading your payment settings">
          <Skeleton height={120} />
          <Skeleton height={120} />
          <Skeleton height={44} />
        </Stack>
      )}
      {settings.isError && !settings.data && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your payment settings">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(settings.error)}</Text>
            <Button variant="light" onClick={() => settings.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
    </PaymentPage>
  );
}
