import { APP_NAME } from '../../config';
/** The header button and its list of changes; loaded only when there's something to show (D-134). */
import { Alert, Button, Group, Loader, Popover, Stack, Text } from '@mantine/core';
import { IconAlertTriangle, IconCloudOff } from '@tabler/icons-react';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { saveQueue, type QueueStatus } from './saveQueue';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function explain({ phase, pending }: QueueStatus): string {
  if (pending.length === 0) return '';
  const changes = plural(pending.length, 'change is', 'changes are');
  switch (phase) {
    case 'offline':
      return `You’re offline. ${changes} saved on this device and will be sent to your Sheet when you’re back online.`;
    case 'paused':
      return `Sign in again and ${plural(pending.length, 'change', 'changes')} will be sent to your Sheet.`;
    case 'retrying':
      return `Your shop didn’t answer, so the app is trying again. ${changes} waiting.`;
    case 'elsewhere':
      return `Another open ${APP_NAME} tab is sending ${plural(pending.length, 'change', 'changes')} to your Sheet.`;
    case 'idle':
    case 'sending':
      return `Sending ${plural(pending.length, 'change', 'changes')} to your Sheet. You can keep working.`;
  }
}

export function UnsentChangesPopover({ shopId, status, summary }: { shopId: string; status: QueueStatus; summary: string }) {
  const { pending, failed, phase } = status;
  const waiting = pending.length > 0;
  const hasFailed = failed.length > 0;
  const quiet = phase === 'offline' || phase === 'paused';
  let icon = <Loader size={16} />;
  if (hasFailed) icon = <IconAlertTriangle aria-hidden size={18} />;
  else if (quiet) icon = <IconCloudOff aria-hidden size={18} />;

  return (
    <Popover position="bottom-end" width={320} shadow="md" withArrow>
      <Popover.Target>
        <Button
          variant={hasFailed ? 'light' : 'subtle'}
          color={hasFailed ? STATUS_COLOR.error : 'neutral'}
          size="compact-md"
          mih={44}
          leftSection={icon}
          aria-label={`${summary}. Show changes`}
        >
          {summary}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="sm">
          {failed.map((change) => (
            <Alert key={change.id} color={STATUS_COLOR.error} title={`Didn’t save: ${change.label}`} p="sm">
              <Stack gap="xs">
                <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
                  {change.message}
                </Text>
                <Text size="sm">The screen shows what your Sheet has now.</Text>
                <Group gap="xs">
                  {change.canRetry && (
                    <Button size="compact-sm" variant="light" onClick={() => saveQueue.retry(shopId, change.id)}>
                      Try again
                    </Button>
                  )}
                  <Button size="compact-sm" variant="subtle" color="neutral" onClick={() => saveQueue.discard(shopId, change.id)}>
                    {change.canRetry ? 'Discard' : 'OK'}
                  </Button>
                </Group>
              </Stack>
            </Alert>
          ))}
          {waiting && (
            <Stack gap={4}>
              <Text size="sm">{explain(status)}</Text>
              <Stack component="ul" gap={2} m={0} pl="md">
                {pending.map((change) => (
                  <Text component="li" key={change.id} size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                    {change.label}
                  </Text>
                ))}
              </Stack>
            </Stack>
          )}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
