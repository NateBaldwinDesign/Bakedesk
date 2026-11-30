import { Alert, Button, Paper, Stack, Text, Title } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { createPairCode, signOut } from '../auth/authApi';
import { clearSessionToken } from '../auth/session';

/** Shows "ABCDEFGH" as "ABCD-EFGH" so it is easier to read out and type. */
const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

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
      clearSessionToken(shopId);
    },
  });

  return (
    <Stack gap="sm" component="section" aria-labelledby="devices-title">
      <Title order={2} size="h4" id="devices-title">
        Devices
      </Title>
      <Text size="sm" c="dimmed">
        To sign in on another device, such as the Home Screen app on your iPhone, make a pairing code here and type it
        on that device.
      </Text>

      {pair.data && (
        <Paper withBorder p="md" role="status">
          <Text size="sm">Pairing code</Text>
          <Text ff="monospace" fz="1.75rem" fw={700} lts="0.1em">
            {formatCode(pair.data.data.code)}
          </Text>
          <Text size="sm" c="dimmed">
            Works once, for 5 minutes.
          </Text>
        </Paper>
      )}
      {pair.error && (
        <Alert color={STATUS_COLOR.error} title="Couldn't make a code" role="alert">
          {friendlyError(pair.error)}
        </Alert>
      )}

      <Button variant="light" loading={pair.isPending} disabled={!online} onClick={() => pair.mutate()}>
        {pair.data ? 'Make a new code' : 'Pair a device'}
      </Button>
      <Button variant="default" loading={leave.isPending} onClick={() => leave.mutate()}>
        Sign out of this device
      </Button>
    </Stack>
  );
}
