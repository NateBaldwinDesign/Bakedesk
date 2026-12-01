import { useState } from 'react';
import { IconPrinter } from '@tabler/icons-react';
import { Link } from 'react-router';
import { Alert, Box, Button, Drawer, LoadingOverlay, Skeleton, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { longDate } from '../../components/dates/formatDate';
import { MonthCalendar, type CalendarDay } from '../../components/dates/MonthCalendar';
import { addDays, addMonths } from '../../logic/availability';
import type { ScheduleData } from '../../logic/scheduleContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { saveSettings, settingsKey } from '../settings/settingsApi';
import { useAdminContext } from '../shell/AdminShell';
import { saveBlockedDate, scheduleKey, useSchedule, type BlockChange } from './scheduleApi';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const ordersText = (count: number) => (count === 1 ? '1 order' : `${count} orders`);

type DayState = 'past' | 'blocked' | 'full' | 'too_soon' | 'too_far' | 'open';

interface DayInfo {
  state: DayState;
  orders: number;
  reason: string | null;
}

function dayInfo(date: string, data: ScheduleData): DayInfo {
  const orders = data.orderCounts[date] ?? 0;
  const blocked = data.blockedDates.find((entry) => entry.date === date);
  const reason = blocked ? blocked.reason : null;
  const state: DayState =
    date < data.today
      ? 'past'
      : blocked
        ? 'blocked'
        : data.maxOrdersPerDay !== null && orders >= data.maxOrdersPerDay
          ? 'full'
          : date < addDays(data.today, data.leadTimeDays)
            ? 'too_soon'
            : date > addMonths(data.today, data.bookingHorizonMonths)
              ? 'too_far'
              : 'open';
  return { state, orders, reason };
}

function stateText(info: DayInfo, data: ScheduleData): string {
  switch (info.state) {
    case 'past':
      return 'This day has passed.';
    case 'blocked':
      return info.reason ? `Blocked: ${info.reason}` : 'Blocked. Customers can’t request this day.';
    case 'full':
      return 'Full. Customers can’t request this day.';
    case 'too_soon':
      return `Too soon for new requests. You need ${data.leadTimeDays} days’ notice.`;
    case 'too_far':
      return `Too far ahead. Customers can book up to ${data.bookingHorizonMonths} months out.`;
    case 'open':
      return 'Open. Customers can request this day.';
  }
}

function calendarDay(info: DayInfo): CalendarDay {
  const words = [ordersText(info.orders)];
  if (info.state === 'blocked') words.push('blocked');
  if (info.state === 'full') words.push('full');
  return {
    note: info.orders > 0 ? String(info.orders) : info.state === 'blocked' ? 'Blocked' : null,
    description: words.join(', '),
    dimmed: info.orders === 0,
  };
}

function PauseSwitch({ shopId, paused }: { shopId: string; paused: boolean }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const save = useMutation({
    mutationFn: (next: boolean) => saveSettings(shopId, { paused: next ? 'TRUE' : 'FALSE' }),
    onSuccess: async (data, next) => {
      queryClient.setQueryData(settingsKey(shopId), data);
      await queryClient.invalidateQueries({ queryKey: scheduleKey(shopId) });
      notifications.show({ color: STATUS_COLOR.success, message: next ? 'Orders paused' : 'Orders turned back on' });
    },
  });
  const shown = save.isPending ? (save.variables ?? paused) : paused;
  return (
    <Stack gap="xs">
      <Box pos="relative">
        <LoadingOverlay
          visible={save.isPending}
          overlayProps={{ blur: 1 }}
          loaderProps={{ size: 'sm', role: 'status', 'aria-label': 'Saving the pause switch' }}
        />
        <Switch
          size="lg"
          label="Pause orders"
          description={shown ? 'Customers can’t send new requests until you turn this off.' : 'Turn on to stop new requests for a while.'}
          checked={shown}
          disabled={!online}
          onChange={(event) => save.mutate(event.currentTarget.checked)}
        />
      </Box>
      {save.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t change the pause switch">
          {errorText(save.error)}
        </Alert>
      )}
    </Stack>
  );
}

function DayDetails({ shopId, date, data }: { shopId: string; date: string; data: ScheduleData }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const info = dayInfo(date, data);
  const [reason, setReason] = useState('');
  const save = useMutation({
    mutationFn: (change: BlockChange) => saveBlockedDate(shopId, change),
    onSuccess: async (_data, change) => {
      await queryClient.invalidateQueries({ queryKey: scheduleKey(shopId) });
      notifications.show({ color: STATUS_COLOR.success, message: change.remove ? 'Day unblocked' : 'Day blocked' });
    },
  });
  const blocked = info.state === 'blocked';
  const writeBlocked = !online || save.isPending;

  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Text fw={600}>{ordersText(info.orders)}</Text>
        <Text size="sm">
          {data.maxOrdersPerDay === null
            ? 'No daily limit is set.'
            : `${Math.min(info.orders, data.maxOrdersPerDay)} of ${data.maxOrdersPerDay} spots used.`}
        </Text>
        <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
          {stateText(info, data)}
        </Text>
      </Stack>

      {blocked ? (
        <Button variant="default" onClick={() => save.mutate({ date, reason: '', remove: true })} disabled={writeBlocked} loading={save.isPending}>
          Unblock this day
        </Button>
      ) : (
        info.state !== 'past' && (
          <Stack gap="xs">
            <TextInput
              label="Reason (optional)"
              description="Only you see this."
              value={reason}
              onChange={(event) => setReason(event.currentTarget.value)}
              maxLength={200}
            />
            <Button onClick={() => save.mutate({ date, reason, remove: false })} disabled={writeBlocked} loading={save.isPending}>
              Block this day
            </Button>
          </Stack>
        )
      )}
      {save.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t save this day">
          {errorText(save.error)}
        </Alert>
      )}
      {!online && <Text size="sm">You’re offline. Connect to the internet to block or unblock days.</Text>}
      <Button component={Link} to={`/admin/print?from=${date}&to=${date}`} variant="default" leftSection={<IconPrinter aria-hidden size={20} />}>
        Print this day
      </Button>
      <Text size="sm" c="dimmed">
        The day’s order list and stock left will show here in a later update.
      </Text>
    </Stack>
  );
}

/** Schedule: the pause switch, a month of order counts, and a sheet for each day (plan Section 8). */
export function ScheduleScreen() {
  const { shopId } = useAdminContext();
  const [month, setMonth] = useState(thisMonthOnDevice);
  const [selected, setSelected] = useState<string | null>(null);
  const schedule = useSchedule(shopId, month);
  const data = schedule.data;

  return (
    <Stack gap="lg">
      <Title order={2} size="h2">
        Schedule
      </Title>

      {schedule.isPending && (
        <Stack gap="sm" aria-label="Loading your schedule">
          <Skeleton height={44} />
          <Skeleton height={320} />
        </Stack>
      )}
      {schedule.isError && !data && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your schedule">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(schedule.error)}</Text>
            <Button variant="light" onClick={() => schedule.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
      {data && (
        <>
          <PauseSwitch shopId={shopId} paused={data.paused} />
          {data.paused && (
            <Alert color={STATUS_COLOR.warning} title="Orders are paused">
              Your storefront isn’t taking new requests.
            </Alert>
          )}
          <MonthCalendar
            month={month}
            onMonthChange={setMonth}
            selected={selected}
            onSelect={setSelected}
            describeDay={(date) => calendarDay(dayInfo(date, data))}
          />
          <Text size="sm" c="dimmed">
            Numbers show how many orders are due that day. Tap a day to block it or see more.
          </Text>
        </>
      )}

      <Drawer
        opened={selected !== null && data !== undefined}
        onClose={() => setSelected(null)}
        position="bottom"
        title={selected ? longDate(selected) : ''}
        size="auto"
      >
        {/* A fresh form for each day. */}
        {selected && data && <DayDetails key={selected} shopId={shopId} date={selected} data={data} />}
      </Drawer>
    </Stack>
  );
}

/** The month to open on. */
function thisMonthOnDevice(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
