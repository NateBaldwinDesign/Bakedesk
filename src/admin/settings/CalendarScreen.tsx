import { Alert, Button, Group, Radio, Skeleton, Stack, Switch, Text, Title } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import { showSaved } from '../../components/savedToast';
import { CALENDAR_TARGETS, type CalendarData, type CalendarSyncData, type CalendarTarget } from '../../logic/calendarContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { siteUrl } from '../orders/ordersApi';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { calendarKey, saveCalendar, syncCalendar, useCalendar } from './calendarApi';

const errorText = (error: unknown) => {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return 'Update your shop script to the newest version to use Google Calendar. The setup guide shows how.';
  }
  return error instanceof ApiError ? error.message : friendlyError(error);
};

const isTarget = (value: string): value is CalendarTarget => (CALENDAR_TARGETS as readonly string[]).includes(value);

const syncedText = (syncedAt: string) => {
  const when = new Date(syncedAt);
  if (!syncedAt || Number.isNaN(when.getTime())) return 'Not synced yet.';
  return `Last synced ${when.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`;
};

/** "Added 3 events, removed 1." Plain words for what one sync did. */
export function syncResultText({ added, removed, more }: Pick<CalendarSyncData, 'added' | 'removed' | 'more'>): string {
  const events = (count: number) => `${count} event${count === 1 ? '' : 's'}`;
  const parts = [added > 0 && `added ${events(added)}`, removed > 0 && `removed ${events(removed)}`].filter(Boolean);
  const done = parts.length > 0 ? `Calendar updated: ${parts.join(', ')}.` : 'Your calendar is already up to date.';
  return more ? `${done} There’s more to do; BakeDesk finishes it with your next change or sync.` : done;
}

function CalendarForm({ shopId, data }: { shopId: string; data: CalendarData }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const [on, setOn] = useState(data.on);
  const [target, setTarget] = useState<CalendarTarget>(data.target);
  const [result, setResult] = useState<CalendarSyncData | null>(null);

  const keep = (synced: CalendarSyncData) => {
    queryClient.setQueryData(calendarKey(shopId), { on: synced.on, target: synced.target, syncedAt: synced.syncedAt });
    setResult(synced);
  };
  const save = useMutation({
    mutationFn: () => saveCalendar(shopId, { on, target, siteUrl: siteUrl() }),
    onSuccess: (synced) => {
      keep(synced);
      showSaved('Calendar settings saved');
    },
  });
  const sync = useMutation({ mutationFn: () => syncCalendar(shopId), onSuccess: keep });
  const dirty = on !== data.on || target !== data.target;

  return (
    <CalendarPage
      save={{
        label: 'Save calendar',
        onSubmit: (event) => {
          event.preventDefault();
          save.mutate();
        },
        dirty,
        saving: save.isPending,
        disabled: !online,
      }}
      feedback={
        <>
          {save.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t save your calendar settings">
              {errorText(save.error)}
            </Alert>
          )}
          {!online && <Text size="sm">You’re offline. Connect to the internet to save changes or sync.</Text>}
        </>
      }
    >
      <Stack gap="section">
        <Stack gap="lg">
          <Switch
            label="Add orders and drops to Google Calendar"
            description="Pickups and deliveries with a time show as busy. Drop windows and orders with no time show as free, all-day reminders. Only confirmed, paid and complete orders appear."
            checked={on}
            onChange={(event) => setOn(event.currentTarget.checked)}
          />
          {!on && data.on && (
            <Text size="sm" role="status">
              Saving with this off removes BakeDesk’s events from your calendar.
            </Text>
          )}
          <Radio.Group
            label="Which calendar"
            value={target}
            onChange={(value) => {
              if (isTarget(value)) setTarget(value);
            }}
          >
            <Stack gap="sm" mt="xs">
              <Radio value="bakedesk" label="A separate BakeDesk calendar" description="Easy to show, hide or share on its own. Recommended." />
              <Radio value="main" label="My main calendar" description="Events sit alongside everything else you have planned." />
            </Stack>
          </Radio.Group>
        </Stack>

        <Stack gap="xs">
          <Title order={2} size="h4">
            Sync
          </Title>
          <Text size="sm" c="dimmed">
            BakeDesk updates your calendar each time you change an order or a drop, and again every morning. Events use your calendar’s
            usual alerts.
          </Text>
          <Text size="sm">{syncedText(data.syncedAt)}</Text>
          {data.on && (
            <Group>
              <Button variant="default" size="compact-sm" onClick={() => sync.mutate()} loading={sync.isPending} disabled={!online || sync.isPending || dirty}>
                Sync now
              </Button>
            </Group>
          )}
          {result && (
            <Text size="sm" role="status">
              {syncResultText(result)}
            </Text>
          )}
          {sync.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t sync your calendar">
              {errorText(sync.error)}
            </Alert>
          )}
        </Stack>
      </Stack>
    </CalendarPage>
  );
}

function CalendarPage({ save, feedback, children }: { save?: EditPageSave; feedback?: ReactNode; children: ReactNode }) {
  return (
    <EditPage
      back={<BackToMore />}
      title="Google Calendar"
      description="See pickups, deliveries and drops on your calendar."
      save={save}
      feedback={feedback}
    >
      {children}
    </EditPage>
  );
}

/** Google Calendar sync settings (CAL-01). */
export function CalendarScreen() {
  const { shopId } = useAdminContext();
  const calendar = useCalendar(shopId);

  if (calendar.data) return <CalendarForm shopId={shopId} data={calendar.data} />;
  return (
    <CalendarPage>
      {calendar.isPending && (
        <Stack gap="sm" aria-label="Loading your calendar settings">
          <Skeleton height={60} />
          <Skeleton height={88} />
        </Stack>
      )}
      {calendar.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your calendar settings">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(calendar.error)}</Text>
            <Button variant="light" onClick={() => calendar.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
    </CalendarPage>
  );
}
