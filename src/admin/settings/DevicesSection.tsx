import { useEffect, useState } from 'react';
import { Alert, Button, CopyButton, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { useInterval } from '@mantine/hooks';
import { modals } from '@mantine/modals';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { saveQueue } from '../sync/saveQueue';
import { useUnsentChanges } from '../sync/useInstantSave';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { createPairCode, signOut } from '../auth/authApi';
import { clearSessionToken } from '../auth/session';

/** Shows "ABCDEFGH" as "ABCD-EFGH" so it is easier to read out and type. */
const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** "4:05" from 245 seconds. */
export const formatCountdown = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Seconds a code has left, from the shop's own clock so a wrong device clock doesn't matter. */
export const codeLifetimeSeconds = (expiresAt: string, serverTime: string) =>
  Math.max(0, Math.round((Date.parse(expiresAt) - Date.parse(serverTime)) / 1000));

function PairCodeCard({ code, lifetime }: { code: string; lifetime: number }) {
  const [left, setLeft] = useState(lifetime);
  const ticker = useInterval(() => setLeft((value) => Math.max(0, value - 1)), 1000, { autoInvoke: true });
  useEffect(() => {
    if (left === 0) ticker.stop();
  }, [left, ticker]);

  if (left === 0) {
    return (
      <Paper withBorder p="md" role="status">
        <Text>This code has run out. Make a new code.</Text>
      </Paper>
    );
  }
  return (
    <Paper withBorder p="md" role="status">
      <Text size="sm">Pairing code</Text>
      <Text ff="monospace" fz="1.75rem" fw={700} lts="0.1em">
        {formatCode(code)}
      </Text>
      <Text size="sm" c="dimmed">
        Works once. Runs out in {formatCountdown(left)}.
      </Text>
      <Group mt="sm">
        <CopyButton value={code}>
          {({ copied, copy }) => (
            <Button variant="light" onClick={copy}>
              {copied ? 'Copied' : 'Copy code'}
            </Button>
          )}
        </CopyButton>
      </Group>
    </Paper>
  );
}

/** Pair another device with a one-time code, or sign this device out (plan Section 5.3). */
export function DevicesSection({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const pair = useMutation({ mutationFn: () => createPairCode(shopId) });
  const leave = useMutation({
    mutationFn: () => signOut(shopId),
    // Sign this device out even if the shop can't be reached; the old session then runs out on its own.
    onSettled: () => {
      queryClient.clear();
      saveQueue.clear(shopId);
      clearSessionToken(shopId);
    },
  });
  const unsent = useUnsentChanges(shopId).pending.length;

  const confirmSignOut = () =>
    modals.openConfirmModal({
      title: 'Sign out of this device?',
      children: (
        <Stack gap="sm">
          {unsent > 0 && (
            <Alert color={STATUS_COLOR.warning} title={`${unsent} ${unsent === 1 ? 'change hasn’t' : 'changes haven’t'} reached your Sheet yet`}>
              Signing out now throws {unsent === 1 ? 'it' : 'them'} away. Stay signed in until the header stops saying Saving.
            </Alert>
          )}
          <Text>You'll need to sign in with Google again, or use a pairing code, to manage your shop here.</Text>
        </Stack>
      ),
      labels: { confirm: unsent > 0 ? 'Sign out and lose changes' : 'Sign out', cancel: 'Stay signed in' },
      onConfirm: () => leave.mutate(),
    });

  return (
    <Stack gap="sm" component="section" aria-labelledby="devices-title">
      <Title order={3} size="h4" id="devices-title">
        Devices
      </Title>
      <Text size="sm" c="dimmed">
        To sign in on another device, such as the Home Screen app on your iPhone, make a pairing code here and type it
        on that device.
      </Text>

      {pair.data && (
        <PairCodeCard
          key={pair.data.data.code}
          code={pair.data.data.code}
          lifetime={codeLifetimeSeconds(pair.data.data.expiresAt, pair.data.serverTime)}
        />
      )}
      {pair.error && (
        <Alert color={STATUS_COLOR.error} title="Couldn't make a code" role="alert">
          {friendlyError(pair.error)}
        </Alert>
      )}

      <Group gap="sm">
        <Button variant="light" loading={pair.isPending} disabled={!online} onClick={() => pair.mutate()}>
          {pair.data ? 'Make a new code' : 'Pair a device'}
        </Button>
        <Button variant="default" loading={leave.isPending} onClick={confirmSignOut}>
          Sign out of this device
        </Button>
      </Group>
    </Stack>
  );
}
