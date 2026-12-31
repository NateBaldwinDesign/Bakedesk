import { APP_NAME } from '../../config';
import { Alert, Button, Group, Stack, Switch, Text, Title } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import type { AlertsTestData } from '../../logic/alertContracts';
import type { SettingsData } from '../../logic/contracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { siteUrl } from '../orders/ordersApi';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { sendTestAlert, settingsKey, useShopSettings } from './settingsApi';
import { showInstantSaved } from '../../components/savedToast';
import { saveQueue } from '../sync/saveQueue';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { BakeryLoader } from '../../components/BakeryLoader';

const errorText = (error: unknown) => {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return 'Update your shop script to the newest version to use alerts. The setup guide shows how.';
  }
  return error instanceof ApiError ? error.message : friendlyError(error);
};

const EMAIL_RESULT: Record<AlertsTestData['email'], string> = {
  off: 'Email: off.',
  sent: 'Email: sent. Check your inbox.',
  limit: 'Email: didn’t send. Gmail’s daily email limit is reached; it resets tomorrow.',
  failed: 'Email: didn’t send. Try again in a few minutes.',
};
function AlertsForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const saveInstantly = useInstantSave(shopId);
  const online = useOnline();
  const saved = data.settings;
  const [emailOn, setEmailOn] = useState(saved.notify_email_on !== 'FALSE');
  const [reminderBalance, setReminderBalance] = useState(saved.reminder_balance_on !== 'FALSE');
  const [reminderPickup, setReminderPickup] = useState(saved.reminder_pickup_on !== 'FALSE');
  const [soldOut, setSoldOut] = useState(saved.notify_sold_out_on !== 'FALSE');

  const save = () => {
    const url = siteUrl();
    const yesNo = (on: boolean) => (on ? 'TRUE' : 'FALSE');
    // The same Settings the shop script writes for alerts.save.
    const values = {
      notify_email_on: yesNo(emailOn),
      site_url: url,
      reminder_balance_on: yesNo(reminderBalance),
      reminder_pickup_on: yesNo(reminderPickup),
      notify_sold_out_on: yesNo(soldOut),
    };
    void saveInstantly({
      action: 'alerts.save',
      payload: { emailOn, siteUrl: url, reminderBalance, reminderPickup, soldOut },
      label: 'Save alerts',
      items: Object.keys(values).map((key) => `settings:${key}`),
      patches: [patch<SettingsData>(settingsKey(shopId), (old) => ({ ...old, settings: { ...old.settings, ...values } }))],
    });
    showInstantSaved('Alerts saved');
  };
  const test = useMutation({
    mutationFn: async () => {
      // The test uses the saved choices, so send any waiting changes first.
      await saveQueue.waitUntilSent(shopId);
      return sendTestAlert(shopId);
    },
  });
  const dirty =
    emailOn !== (saved.notify_email_on !== 'FALSE') ||
    reminderBalance !== (saved.reminder_balance_on !== 'FALSE') ||
    reminderPickup !== (saved.reminder_pickup_on !== 'FALSE') ||
    soldOut !== (saved.notify_sold_out_on !== 'FALSE');

  return (
    <AlertsPage
      save={{
        label: 'Save alerts',
        onSubmit: (event) => {
          event.preventDefault();
          save();
        },
        dirty,
        saving: false,
      }}
      feedback={!online && <Text size="sm">You’re offline. Connect to the internet to send a test alert.</Text>}
    >
      <Stack gap="section">
        <Stack gap="lg">
          <Switch
            label="Email me"
            description="For new requests, invoice views, reported payments and overdue payments that need your check. Emails go to the Google account that owns the shop."
            checked={emailOn}
            onChange={(event) => setEmailOn(event.currentTarget.checked)}
          />
          <Switch
            label="Sold-out alerts"
            description="When a customer's order takes the last of a good, or the last of a day's limit. Sent by email."
            checked={soldOut}
            onChange={(event) => setSoldOut(event.currentTarget.checked)}
          />
        </Stack>

        <Stack gap="sm">
          <Title order={2} size="h4">
            Customer reminders
          </Title>
          <Text size="sm" c="dimmed">
            {APP_NAME} emails these at 8 am. Orders with no email show “Needs reminder” so you can text the customer.
          </Text>
          <Switch
            label="Balance reminders"
            description="Once, the day before each order’s saved payment deadline, while money is still owed. If email fails, retried by the deadline."
            checked={reminderBalance}
            onChange={(event) => setReminderBalance(event.currentTarget.checked)}
          />
          <Switch
            label="Pickup and delivery reminders"
            description="The day before pickup or delivery, plus a “Pickup is ready” email on a drop’s pickup day. Only after full payment is verified."
            checked={reminderPickup}
            onChange={(event) => setReminderPickup(event.currentTarget.checked)}
          />
        </Stack>

        <Stack gap="xs">
          <Title order={2} size="h4">
            Try it
          </Title>
          <Text size="sm" c="dimmed">
            Sends one test email using your saved choices.
          </Text>
          <Group>
            <Button variant="default" onClick={() => test.mutate()} loading={test.isPending} disabled={!online || test.isPending}>
              Send a test alert
            </Button>
          </Group>
          {test.data && (
            <Text size="sm" role="status">
              {EMAIL_RESULT[test.data.email]}
            </Text>
          )}
          {test.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t send a test alert">
              {errorText(test.error)}
            </Alert>
          )}
        </Stack>
      </Stack>
    </AlertsPage>
  );
}

function AlertsPage({ save, feedback, children }: { save?: EditPageSave; feedback?: ReactNode; children: ReactNode }) {
  return (
    <EditPage back={<BackToMore />} title="Alerts" description="Hear about new requests and payments right away." save={save} feedback={feedback}>
      {children}
    </EditPage>
  );
}

/** Owner alerts by email (plan Section 10.3, P6-T01). Telegram phone alerts were removed (D-113). */
export function AlertsScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  if (settings.data) return <AlertsForm shopId={shopId} data={settings.data} />;
  return (
    <AlertsPage>
      {settings.isPending && (
        <BakeryLoader name="Loading your alert settings" />
      )}
      {settings.isError && !settings.data && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your alert settings">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(settings.error)}</Text>
            <Button variant="light" onClick={() => settings.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
    </AlertsPage>
  );
}
