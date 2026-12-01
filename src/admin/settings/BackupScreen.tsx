import { Alert, Anchor, Button, Group, Skeleton, Stack, Text, Title } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { longDate } from '../../components/dates/formatDate';
import { useOnline } from '../../components/OfflineBanner';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { runBackup, settingsKey, useShopSettings } from './settingsApi';

const errorText = (error: unknown) => {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return 'Update your shop script to the newest version to use backups. The setup guide shows how.';
  }
  return error instanceof ApiError ? error.message : friendlyError(error);
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function BackupNow({ shopId, lastBackup }: { shopId: string; lastBackup: string }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const backup = useMutation({
    mutationFn: () => runBackup(shopId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settingsKey(shopId) }),
  });

  return (
    <Stack gap="md">
      {DATE_PATTERN.test(lastBackup) ? (
        <Text>Last backup: {longDate(lastBackup)}.</Text>
      ) : (
        <Stack gap={4}>
          <Text>No backups yet.</Text>
          <Text size="sm" c="dimmed">
            Weekly backups start once you open your shop script and run authorize. The setup guide shows how.
          </Text>
        </Stack>
      )}
      {!online && <Text size="sm">You’re offline. Connect to the internet to back up.</Text>}
      <Group>
        <Button onClick={() => backup.mutate()} loading={backup.isPending} disabled={!online || backup.isPending}>
          Back up now
        </Button>
      </Group>
      {backup.data && (
        <Stack gap={4} role="status">
          <Text size="sm">Saved “{backup.data.name}” in the Backups folder of your Drive.</Text>
          <Anchor href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(backup.data.fileId)}`} target="_blank" rel="noopener noreferrer" size="sm">
            Open the backup
          </Anchor>
        </Stack>
      )}
      {backup.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t back up">
          {errorText(backup.error)}
        </Alert>
      )}
    </Stack>
  );
}

/** Copies of the shop's Sheet in Drive: weekly, plus Back up now (P6-T02, plan Section 7). */
export function BackupScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  return (
    <Stack gap="lg">
      <BackToMore />
      <Title order={2} size="h2">
        Backups
      </Title>
      <Text c="dimmed">
        Every Sunday night, BakeDesk saves a copy of your Sheet in the Backups folder of your Drive and keeps the latest 4. Older copies go to
        the Drive trash.
      </Text>
      {settings.isPending && (
        <Stack gap="sm" aria-label="Loading your backups">
          <Skeleton height={24} />
          <Skeleton height={44} />
        </Stack>
      )}
      {settings.isError && !settings.data && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your backups">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(settings.error)}</Text>
            <Button variant="light" onClick={() => settings.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
      {settings.data && <BackupNow shopId={shopId} lastBackup={(settings.data.settings.backup_last_at ?? '').trim()} />}
    </Stack>
  );
}
