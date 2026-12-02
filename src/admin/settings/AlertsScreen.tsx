import { Alert, Anchor, Button, Group, List, Paper, Skeleton, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import { TELEGRAM_TOKEN_PATTERN, type AlertsTestData } from '../../logic/alertContracts';
import type { SettingsData } from '../../logic/contracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { siteUrl } from '../orders/ordersApi';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { connectTelegram, saveAlerts, sendTestAlert, settingsKey, useShopSettings } from './settingsApi';

const errorText = (error: unknown) => {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return 'Update your shop script to the newest version to use alerts. The setup guide shows how.';
  }
  return error instanceof ApiError ? error.message : friendlyError(error);
};

const BOT_NAME = /^[A-Za-z0-9_]{5,64}$/;

const EMAIL_RESULT: Record<AlertsTestData['email'], string> = {
  off: 'Email: off.',
  sent: 'Email: sent. Check your inbox.',
  limit: 'Email: didn’t send. Gmail’s daily email limit is reached; it resets tomorrow.',
  failed: 'Email: didn’t send. Try again in a few minutes.',
};
const PUSH_RESULT: Record<AlertsTestData['push'], string> = {
  off: 'Phone alert: off.',
  sent: 'Phone alert: sent. Check Telegram.',
  failed: 'Phone alert: didn’t send. Try again in a few minutes.',
};

/** Connecting the owner's own bot: Telegram keeps the Start message for a day, so Connect finds it (D-069). */
function TelegramConnect({ shopId, bot, chatName }: { shopId: string; bot: string; chatName: string }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const connect = useMutation({
    mutationFn: () => connectTelegram(shopId),
    onSuccess: (result) => {
      if (result.name !== null) void queryClient.invalidateQueries({ queryKey: settingsKey(shopId) });
    },
  });
  return (
    <Stack gap="sm">
      {chatName !== '' ? (
        <Text size="sm" role="status">
          Connected to {chatName} on Telegram. If that isn’t you, message your bot from your own phone and tap Connect again.
        </Text>
      ) : (
        <Text size="sm">Open your bot, tap Start, then come back here within a day and tap Connect.</Text>
      )}
      <Group>
        {BOT_NAME.test(bot) && (
          <Button component="a" variant="light" href={`https://t.me/${bot}`} target="_blank" rel="noreferrer">
            Open @{bot} in Telegram
          </Button>
        )}
        <Button variant={chatName === '' ? 'filled' : 'default'} onClick={() => connect.mutate()} loading={connect.isPending} disabled={!online || connect.isPending}>
          {chatName === '' ? 'Connect' : 'Connect again'}
        </Button>
      </Group>
      {connect.data?.name === null && (
        <Alert color={STATUS_COLOR.warning} title="Not connected yet">
          Your bot hasn’t had a message yet. Open it, tap Start, then tap Connect again.
        </Alert>
      )}
      {connect.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t connect">
          {errorText(connect.error)}
        </Alert>
      )}
    </Stack>
  );
}

function TelegramSteps({ shopId, saved, token, tokenProblem, onToken }: {
  shopId: string;
  saved: SettingsData['settings'];
  token: string;
  tokenProblem: string | null;
  onToken: (value: string) => void;
}) {
  const bot = (saved.telegram_bot ?? '').trim();
  const tokenSaved = (saved.telegram_token ?? '') !== '';
  return (
    <Paper withBorder p="md">
      <Stack gap="sm">
        <Title order={2} size="h4">
          Set up your Telegram bot
        </Title>
        {!tokenSaved && (
          <List type="ordered" spacing="xs">
            <List.Item>Install the free Telegram app and sign up.</List.Item>
            <List.Item>In Telegram, search for @BotFather, tap Start, then send /newbot and pick any name.</List.Item>
            <List.Item>BotFather replies with a token. Copy it, paste it below and tap Save alerts.</List.Item>
          </List>
        )}
        <TextInput
          label="Bot token"
          description={tokenSaved ? `Your bot @${bot} is saved. Paste a new token only to change bots.` : 'It looks like 123456789:AAH… Keep it private.'}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          maxLength={80}
          value={token}
          error={tokenProblem}
          onChange={(event) => onToken(event.currentTarget.value)}
        />
        {tokenSaved && <TelegramConnect shopId={shopId} bot={bot} chatName={(saved.telegram_chat_name ?? '').trim()} />}
        <Text size="sm" c="dimmed">
          Phone alerts never include customer names.{' '}
          <Anchor href="https://core.telegram.org/bots/faq" target="_blank" rel="noreferrer" size="sm">
            Telegram bots are free.
          </Anchor>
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
  const [pushOn, setPushOn] = useState(saved.push_provider === 'telegram');
  const [reminderBalance, setReminderBalance] = useState(saved.reminder_balance_on !== 'FALSE');
  const [reminderPickup, setReminderPickup] = useState(saved.reminder_pickup_on !== 'FALSE');
  const [soldOut, setSoldOut] = useState(saved.notify_sold_out_on !== 'FALSE');
  const [token, setToken] = useState('');
  const [tokenProblem, setTokenProblem] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (telegramToken: string | undefined) =>
      saveAlerts(shopId, {
        emailOn,
        push: pushOn ? 'telegram' : 'none',
        siteUrl: siteUrl(),
        reminderBalance,
        reminderPickup,
        soldOut,
        ...(telegramToken === undefined ? {} : { telegramToken }),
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
    if (pushOn && entered !== '' && !TELEGRAM_TOKEN_PATTERN.test(entered)) {
      setTokenProblem('That doesn’t look like a Telegram bot token. BotFather sends one like 123456789:AAH…');
      return;
    }
    setTokenProblem(null);
    // Turning phone alerts off keeps the bot, so turning them back on needs no setup.
    save.mutate(pushOn && entered !== '' ? entered : undefined);
  };
  const dirty =
    emailOn !== (saved.notify_email_on !== 'FALSE') ||
    pushOn !== (saved.push_provider === 'telegram') ||
    reminderBalance !== (saved.reminder_balance_on !== 'FALSE') ||
    reminderPickup !== (saved.reminder_pickup_on !== 'FALSE') ||
    soldOut !== (saved.notify_sold_out_on !== 'FALSE') ||
    token.trim() !== '';

  return (
    <AlertsPage
      save={{
        label: 'Save alerts',
        onSubmit: (event) => {
          event.preventDefault();
          submit();
        },
        dirty,
        saving: save.isPending,
        disabled: !online,
      }}
      feedback={
        <>
          {save.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t save your alerts">
              {errorText(save.error)}
            </Alert>
          )}
          {!online && <Text size="sm">You’re offline. Connect to the internet to save changes or send a test.</Text>}
        </>
      }
    >
      <Stack gap="lg">
        <Switch
          label="Email me"
          description="For new requests, when a customer opens their invoice, and when they say they sent payment. Emails go to the Google account that owns the shop."
          checked={emailOn}
          onChange={(event) => setEmailOn(event.currentTarget.checked)}
        />
        <Switch
          label="Phone alerts with Telegram"
          description="The same alerts on your phone's lock screen, from your own free Telegram bot."
          checked={pushOn}
          onChange={(event) => setPushOn(event.currentTarget.checked)}
        />
        {pushOn && <TelegramSteps shopId={shopId} saved={saved} token={token} tokenProblem={tokenProblem} onToken={setToken} />}
        <Switch
          label="Sold-out alerts"
          description="When a customer's order takes the last of a good, or the last of a day's limit. Sent by email and phone, whichever is on."
          checked={soldOut}
          onChange={(event) => setSoldOut(event.currentTarget.checked)}
        />

        <Stack gap="sm">
          <Title order={2} size="h4">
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

        <Stack gap="xs">
          <Title order={2} size="h4">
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
              {test.data.pushProblem && <Text size="sm">{test.data.pushProblem}</Text>}
            </Stack>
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

/** Owner alerts by email and Telegram (plan Section 10.3, P6-T01, P6-T03). */
export function AlertsScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  if (settings.data) return <AlertsForm shopId={shopId} data={settings.data} />;
  return (
    <AlertsPage>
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
    </AlertsPage>
  );
}
