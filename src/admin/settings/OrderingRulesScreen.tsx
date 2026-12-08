/**
 * Settings > Ordering rules: pause new requests, and block days customers can't ask for. Moved from the Schedule
 * (NAV-DROPS-01); both apply to requests outside a drop. Changes save at once (D-134).
 */
import { useState } from 'react';
import { Alert, Button, Card, Group, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage } from '../../components/EditPage';
import { longDate } from '../../components/dates/formatDate';
import { BakeryLoader } from '../../components/BakeryLoader';
import { showInstantSaved } from '../../components/savedToast';
import type { SettingsData } from '../../logic/contracts';
import type { ScheduleData } from '../../logic/scheduleContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { scheduleKey, thisMonthOnDevice, useSchedule, type BlockChange } from '../schedule/scheduleApi';
import { useAdminContext } from '../shell/AdminShell';
import { patch, useInstantSave, type CachePatch } from '../sync/useInstantSave';
import { BackToMore } from './BackToMore';
import { settingsKey } from './settingsApi';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

/** The same change to every Schedule month already loaded, so each shows it at once. */
function useScheduleMonths(shopId: string) {
  const queryClient = useQueryClient();
  return (update: (old: ScheduleData) => ScheduleData): CachePatch[] =>
    queryClient.getQueriesData<ScheduleData>({ queryKey: scheduleKey(shopId) }).map(([queryKey]) => patch<ScheduleData>(queryKey, update));
}

function PauseSwitch({ shopId, paused }: { shopId: string; paused: boolean }) {
  const saveInstantly = useInstantSave(shopId);
  const scheduleMonths = useScheduleMonths(shopId);
  const save = (next: boolean) => {
    const values = { paused: next ? 'TRUE' : 'FALSE' };
    void saveInstantly({
      action: 'settings.save',
      payload: { values },
      label: next ? 'Pause orders' : 'Turn orders back on',
      items: ['settings:paused'],
      patches: [
        patch<SettingsData>(settingsKey(shopId), (old) => ({ ...old, settings: { ...old.settings, ...values } })),
        ...scheduleMonths((old) => ({ ...old, paused: next })),
      ],
    });
    showInstantSaved(next ? 'Orders paused' : 'Orders turned back on');
  };
  return (
    <Switch
      label="Pause orders"
      description={paused ? 'Customers can’t send new requests until you turn this off.' : 'Turn on to stop new requests for a while.'}
      checked={paused}
      onChange={(event) => save(event.currentTarget.checked)}
    />
  );
}

function BlockedDays({ shopId, data }: { shopId: string; data: ScheduleData }) {
  const saveInstantly = useInstantSave(shopId);
  const scheduleMonths = useScheduleMonths(shopId);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  // Blocked dates are kept by date, so blocking needs no new ID from the shop script and shows at once (D-134).
  const save = (change: BlockChange) => {
    const others = (old: ScheduleData) => old.blockedDates.filter((entry) => entry.date !== change.date);
    void saveInstantly({
      action: 'blocked.save',
      payload: change,
      label: `${change.remove ? 'Unblock' : 'Block'} ${longDate(change.date)}`,
      items: [`blocked:${change.date}`],
      patches: scheduleMonths((old) => ({
        ...old,
        blockedDates: change.remove ? others(old) : [...others(old), { date: change.date, reason: change.reason.trim() }],
      })),
    });
    showInstantSaved(change.remove ? 'Day unblocked' : 'Day blocked');
  };
  const upcoming = data.blockedDates.filter((entry) => entry.date >= data.today).sort((a, b) => a.date.localeCompare(b.date));
  const canBlock = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= data.today && !upcoming.some((entry) => entry.date === date);
  const block = () => {
    save({ date, reason, remove: false });
    setDate('');
    setReason('');
  };

  return (
    <Stack gap="md" component="section" aria-labelledby="blocked-days-title">
      <Stack gap={4}>
        <Title order={2} size="h4" id="blocked-days-title">
          Blocked days
        </Title>
        <Text size="sm" c="dimmed">
          Customers can’t ask for these days.
        </Text>
      </Stack>
      {upcoming.length === 0 ? (
        <Text size="sm">No days blocked.</Text>
      ) : (
        <Stack gap="xs" component="ul" aria-label="Blocked days" m={0} p={0} style={{ listStyle: 'none' }}>
          {upcoming.map((entry) => (
            <Card key={entry.date} component="li" padding="sm">
              <Group justify="space-between" wrap="nowrap" align="center">
                <Stack gap={2} style={{ minWidth: 0 }}>
                  <Text fw={600}>{longDate(entry.date)}</Text>
                  {entry.reason && (
                    <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                      {entry.reason}
                    </Text>
                  )}
                </Stack>
                <Button
                  variant="default"
                  size="compact-sm"
                  aria-label={`Unblock ${longDate(entry.date)}`}
                  onClick={() => save({ date: entry.date, reason: '', remove: true })}
                >
                  Unblock
                </Button>
              </Group>
            </Card>
          ))}
        </Stack>
      )}
      <Stack gap="xs">
        <TextInput label="Day to block" type="date" min={data.today} value={date} onChange={(event) => setDate(event.currentTarget.value)} />
        <TextInput
          label="Reason (optional)"
          description="Only you see this."
          value={reason}
          onChange={(event) => setReason(event.currentTarget.value)}
          maxLength={200}
        />
        <Button variant="default" onClick={block} disabled={!canBlock} style={{ alignSelf: 'flex-start' }}>
          Block this day
        </Button>
      </Stack>
    </Stack>
  );
}

export function OrderingRulesScreen() {
  const { shopId } = useAdminContext();
  const schedule = useSchedule(shopId, thisMonthOnDevice());
  const data = schedule.data;
  return (
    <EditPage back={<BackToMore />} title="Ordering rules" description="These apply to requests outside a drop.">
      {schedule.isPending ? (
        <BakeryLoader name="Loading your ordering rules" />
      ) : !data ? (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your ordering rules">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(schedule.error)}</Text>
            <Button variant="light" onClick={() => void schedule.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      ) : (
        <Stack gap="section">
          <Stack gap="md">
            <PauseSwitch shopId={shopId} paused={data.paused} />
            {data.paused && (
              <Alert color={STATUS_COLOR.warning} title="Orders are paused">
                Your storefront isn’t taking new requests.
              </Alert>
            )}
          </Stack>
          <BlockedDays shopId={shopId} data={data} />
        </Stack>
      )}
    </EditPage>
  );
}
