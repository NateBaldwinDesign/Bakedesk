import { Alert, Button, Code, CopyButton, Group, List, Paper, Skeleton, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import type { AlertsTestData } from '../../logic/alertContracts';
import type { SettingsData } from '../../logic/contracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { siteUrl } from '../orders/ordersApi';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { saveAlerts, sendTestAlert, settingsKey, useShopSettings } from './settingsApi';

const errorText = (error: unknown) => {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return 'Update your shop script to the newest version to use alerts. The setup guide shows how.';
  }
  return error instanceof ApiError ? error.message : friendlyError(error);
};

const TOKEN_PATTERN = /^tk_[A-Za-z0-9]{20,60}$/;

const EMAIL_RESULT: Record<AlertsTestData['email'], string> = {
  off: 'Email: off.',
  sent: 'Email: sent. Check your inbox.',
  limit: 'Email: didn’t send. Gmail’s daily email limit is reached; it resets tomorrow.',
  failed: 'Email: didn’t send. Try again in a few minutes.',
};
const PUSH_RESULT: Record<AlertsTestData['push'], string> = {
  off: 'Phone alert: off.',
  sent: 'Phone alert: sent. Check the ntfy app.',
  failed: 'Phone alert: didn’t send. Try again in a few minutes.',
};

function NtfySteps({ topic }: { topic: string }) {
  return (
    <Paper withBorder p="md">
      <Stack gap="sm">
        <Title order={3} size="h4">
          Set up the ntfy app
        </Title>
        <List type="ordered" spacing="xs">
          <List.Item>Install the free ntfy app from the App Store.</List.Item>
          <List.Item>Open it and tap +.</List.Item>
          <List.Item>Paste your topic below. Leave “Use another server” off.</List.Item>
          <List.Item>Tap Subscribe, then allow notifications.</List.Item>
        </List>
        <Text size="sm">Your private topic:</Text>
        <Code block style={{ wordBreak: 'break-all' }}>
          {topic}
        </Code>
        <Group>
          <CopyButton value={topic}>
            {({ copied, copy }) => (
              <Button variant="light" onClick={copy}>
                {copied ? 'Copied' : 'Copy topic'}
              </Button>
            )}
          </CopyButton>
        </Group>
        <Text size="sm" c="dimmed">
          Keep the topic private: anyone who has it can read your alerts. Phone alerts never include customer names.
        </Text>
      </Stack>
    </Paper>
  );
}

function AlertsForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const saved = data.settings;
  const [emailOn, setEmailOn] = useState(saved.notify_email_on !== 'FALSE');
  const [pushOn, setPushOn] = useState(saved.push_provider === 'ntfy');
  const [reminderBalance, setReminderBalance] = useState(saved.reminder_balance_on !== 'FALSE');
  const [reminderPickup, setReminderPickup] = useState(saved.reminder_pickup_on !== 'FALSE');
  const [token, setToken] = useState('');
  const [tokenProblem, setTokenProblem] = useState<string | null>(null);
  const topic = saved.push_provider === 'ntfy' ? (saved.ntfy_topic ?? '').trim() : '';
  const tokenSaved = (saved.ntfy_token ?? '') !== '';

  const save = useMutation({
    mutationFn: (ntfyToken: string | undefined) =>
      saveAlerts(shopId, {
        emailOn,
        push: pushOn ? 'ntfy' : 'none',
        siteUrl: siteUrl(),
        reminderBalance,
        reminderPickup,
        ...(ntfyToken === undefined ? {} : { ntfyToken }),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(settingsKey(shopId), result);
      setToken('');
      notifications.show({ color: STATUS_COLOR.success, message: 'Alerts saved' });
    },
  });
  const test = useMutation({ mutationFn: () => sendTestAlert(shopId) });
  const submit = () => {
    const entered = token.trim();
    if (pushOn && entered !== '' && !TOKEN_PATTERN.test(entered)) {
      setTokenProblem('That doesn’t look like an ntfy access token. It starts with tk_.');
      return;
    }
    setTokenProblem(null);
    save.mutate(!pushOn ? '' : entered === '' ? undefined : entered);
  };

  return (
    <Stack gap="lg">
      <Switch
        label="Email me"
        description="For new requests, when a customer opens their invoice, and when they say they sent payment. Emails go to the Google account that owns the shop."
        checked={emailOn}
        onChange={(event) => setEmailOn(event.currentTarget.checked)}
      />
      <Switch
        label="Phone alerts with the ntfy app"
        description="The same alerts on your phone's lock screen, through the free ntfy app."
        checked={pushOn}
        onChange={(event) => setPushOn(event.currentTarget.checked)}
      />
      {pushOn && (
        <TextInput
          label="ntfy access token"
          description={
            tokenSaved
              ? 'A token is saved. Paste a new one only to replace it.'
              : 'Recommended. Sign up for a free account at ntfy.sh, open Account, then Access tokens, and create one. Without it, ntfy often refuses alerts from Google’s shared servers.'
          }
          placeholder="tk_…"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          maxLength={80}
          value={token}
          error={tokenProblem}
          onChange={(event) => setToken(event.currentTarget.value)}
        />
      )}
      {pushOn && topic === '' && <Text size="sm">Save to get your private topic and the setup steps.</Text>}
      {pushOn && topic !== '' && <NtfySteps topic={topic} />}

      <Stack gap="sm">
        <Title order={3} size="h4">
          Customer reminders
        </Title>
        <Text size="sm" c="dimmed">
          BakeDesk emails these at 8 am. Orders with no email show “Needs reminder” so you can text the customer.
        </Text>
        <Switch
          label="Balance reminders"
          description="Two days before the order date, when the invoice is sent and a balance is still owed."
          checked={reminderBalance}
          onChange={(event) => setReminderBalance(event.currentTarget.checked)}
        />
        <Switch
          label="Pickup and delivery reminders"
          description="The day before the order date."
          checked={reminderPickup}
          onChange={(event) => setReminderPickup(event.currentTarget.checked)}
        />
      </Stack>

      {save.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t save your alerts">
          {errorText(save.error)}
        </Alert>
      )}
      {!online && <Text size="sm">You’re offline. Connect to the internet to save changes or send a test.</Text>}
      <Group>
        <Button onClick={submit} loading={save.isPending} disabled={!online || save.isPending}>
          Save alerts
        </Button>
      </Group>

      <Stack gap="xs">
        <Title order={3} size="h4">
          Try it
        </Title>
        <Text size="sm" c="dimmed">
          Sends one alert using your saved choices.
        </Text>
        <Group>
          <Button variant="default" onClick={() => test.mutate()} loading={test.isPending} disabled={!online || test.isPending}>
            Send a test alert
          </Button>
        </Group>
        {test.data && (
          <Stack gap={4} role="status">
            <Text size="sm">{EMAIL_RESULT[test.data.email]}</Text>
            <Text size="sm">{PUSH_RESULT[test.data.push]}</Text>
            {test.data.pushProblem && <Text size="sm">ntfy said: {test.data.pushProblem}</Text>}
          </Stack>
        )}
        {test.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t send a test alert">
            {errorText(test.error)}
          </Alert>
        )}
      </Stack>
    </Stack>
  );
}

/** Owner alerts by email and ntfy (plan Section 10.3, P6-T01). */
export function AlertsScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  return (
    <Stack gap="lg">
      <BackToMore />
      <Title order={2} size="h2">
        Alerts
      </Title>
      <Text c="dimmed">Hear about new requests and payments right away.</Text>
      {settings.isPending && (
        <Stack gap="sm" aria-label="Loading your alert settings">
          <Skeleton height={60} />
          <Skeleton height={60} />
          <Skeleton height={44} />
        </Stack>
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
      {settings.data && <AlertsForm shopId={shopId} data={settings.data} />}
    </Stack>
  );
}
