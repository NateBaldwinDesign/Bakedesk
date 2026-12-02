/** "Check for updates" under Settings: asks for a newer app version and says what it found. */
import { useState } from 'react';
import { Button, Stack, Text } from '@mantine/core';
import { checkForUpdate, type UpdateCheck } from '../../pwa/updateCheck';

const RESULT: Record<UpdateCheck, string> = {
  latest: 'You have the latest version.',
  updating: 'Found a newer version. The app will reload by itself in a moment.',
  offline: 'Couldn’t check. Connect to the internet and try again.',
  unavailable: 'Updates can only be checked in the installed app or a normal browser tab.',
};

export function CheckForUpdates() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UpdateCheck | null>(null);
  const check = async () => {
    setBusy(true);
    setResult(await checkForUpdate());
    setBusy(false);
  };
  return (
    <Stack gap={4} align="flex-start">
      <Button variant="subtle" px={0} loading={busy} onClick={() => void check()}>
        Check for updates
      </Button>
      <Text size="sm" c="dimmed" role="status">
        {result ? RESULT[result] : ''}
      </Text>
    </Stack>
  );
}
