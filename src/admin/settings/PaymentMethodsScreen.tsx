import { Alert, Button, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage } from '../../components/EditPage';
import type { SettingsData } from '../../logic/contracts';
import { bareHandle } from '../../logic/invoice';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { useInstantSettings, useShopSettings } from './settingsApi';
import { showInstantSaved } from '../../components/savedToast';
import { BakeryLoader } from '../../components/BakeryLoader';
import { paymentPolicyDays, MAX_PAYMENT_DAYS } from '../../logic/paymentDeadline';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

const LINK_FIELDS = [
  { field: 'venmo', method: 'venmo', label: 'Venmo username', name: 'Venmo', placeholder: '@yourname' },
  { field: 'cashapp', method: 'cashapp', label: 'Cash App $cashtag', name: 'Cash App', placeholder: '$yourname' },
  { field: 'paypal', method: 'paypal', label: 'PayPal.me name', name: 'PayPal', placeholder: 'paypal.me/yourname' },
] as const;

function PaymentForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const saveSettings = useInstantSettings(shopId);
  const values = data.settings;
  const form = useForm({
    initialValues: {
      paymentDays: String(paymentPolicyDays(values.payment_policy_days)),
      venmo: values.venmo_handle ?? '',
      cashapp: values.cashapp_cashtag ?? '',
      paypal: values.paypal_handle ?? '',
      zelle: values.zelle_contact ?? '',
      notes: values.payment_notes ?? '',
      cash: values.cash_note ?? '',
    },
    validate: {
      paymentDays: (value) => value.trim() !== '' && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= MAX_PAYMENT_DAYS ? null : 'Use a whole number from 0 to 365.',
    },
  });

  const save = (entered: typeof form.values) => {
    form.resetDirty(entered);
    void saveSettings(
      {
        payment_policy_days: entered.paymentDays.trim(),
        venmo_handle: entered.venmo.trim(),
        cashapp_cashtag: entered.cashapp.trim(),
        paypal_handle: entered.paypal.trim(),
        zelle_contact: entered.zelle.trim(),
        payment_notes: entered.notes.trim(),
        cash_note: entered.cash.trim(),
      },
      'Save payment settings',
    );
    showInstantSaved('Payment settings saved');
  };

  return (
    <PaymentPage
      save={{
        label: 'Save payment settings',
        onSubmit: form.onSubmit(save),
        dirty: form.isDirty(),
        saving: false,
      }}
    >
      <Stack gap="section">
        <Stack gap="sm">
          <Title order={2} size="h4">
            Full payment before fulfillment
          </Title>
          <Text size="sm">Customers pay the full amount. Check your payment account, then record what arrived. Only fully paid orders appear in Open.</Text>
          <TextInput
            label="Payment due (days before pickup or delivery)"
            description="New orders only; existing deadlines stay the same. A reminder goes the day before payment is due. Overdue orders need your check and cancellation."
            inputMode="numeric"
            maxLength={3}
            {...form.getInputProps('paymentDays')}
          />
        </Stack>

        <Stack gap="sm">
          <Title order={2} size="h4">
            Payment methods
          </Title>
          <Text size="sm" c="dimmed">
            Customers see these immediately on a priced order. Leave a box blank to hide that method. Existing provider fees may still apply.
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
          <TextInput
            label="Cash"
            description="Explain how to pay before the payment deadline. Cash at pickup does not meet advance payment. Leave blank if you don’t take cash."
            maxLength={200}
            {...form.getInputProps('cash')}
          />
          <Textarea
            label="Payment notes"
            description="Shown to customers with the payment methods, for example your payment reference or refund policy."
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
      description="When full payment is due, and how customers can pay you."
      {...props}
    />
  );
}

/** Full-payment policy and payment methods (plan Section 8). */
export function PaymentMethodsScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  if (settings.data) return <PaymentForm shopId={shopId} data={settings.data} />;
  return (
    <PaymentPage>
      {settings.isPending && (
        <BakeryLoader name="Loading your payment settings" />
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
