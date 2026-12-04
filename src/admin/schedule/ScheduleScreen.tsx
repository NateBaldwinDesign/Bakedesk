import { useState, type ReactNode } from 'react';
import { IconCalendar, IconList, IconPrinter } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { Alert, Button, Center, Drawer, SegmentedControl, Skeleton, Stack, Switch, Text, TextInput, VisuallyHidden } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { longDate } from '../../components/dates/formatDate';
import { MonthCalendar, type CalendarDay } from '../../components/dates/MonthCalendar';
import { addDays, addMonths } from '../../logic/availability';
import type { ScheduleData } from '../../logic/scheduleContracts';
import type { SettingsData } from '../../logic/contracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { settingsKey } from '../settings/settingsApi';
import { patch, useInstantSave, type CachePatch } from '../sync/useInstantSave';
import { useAdminContext } from '../shell/AdminShell';
import { scheduleKey, thisMonthOnDevice, useSchedule, type BlockChange } from './scheduleApi';
import { useDrops } from '../drops/dropsApi';
import { OrderRows } from '../orders/OrderRow';
import { useOrders } from '../orders/ordersApi';
import { ScheduleHeader } from './ScheduleHeader';
import { DeliveryRoute } from './DeliveryRoute';
import { DropPickupRow, ordersText, ScheduleList, type Upcoming } from './ScheduleList';
import { ordersDueOn, type ScheduleDrop } from './scheduleGroups';
import { showInstantSaved } from '../../components/savedToast';
import { BakeryLoader } from '../../components/BakeryLoader';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

type ScheduleView = 'calendar' | 'list';
const readView = (params: URLSearchParams): ScheduleView => (params.get('view') === 'list' ? 'list' : 'calendar');

/** Requests and open orders (shared with the Orders tab) plus drops that haven't ended. */
function useUpcoming(shopId: string): Upcoming {
  const requests = useOrders(shopId, 'requests', '');
  const open = useOrders(shopId, 'open', '');
  const drops = useDrops(shopId);
  const failed = requests.error ?? open.error;
  const liveDrops: ScheduleDrop[] = (drops.data?.drops ?? []).filter((drop) => !drop.ended);
  return {
    orders: [...(requests.data?.orders ?? []), ...(open.data?.orders ?? [])],
    drops: liveDrops,
    truncated: Boolean(requests.data?.truncated || open.data?.truncated),
    pending: requests.isPending || open.isPending,
    error: failed && !(requests.data && open.data) ? errorText(failed) : null,
    retry: () => {
      void requests.refetch();
      void open.refetch();
    },
  };
}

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

function calendarDay(info: DayInfo, drops: ScheduleDrop[]): CalendarDay {
  const words = [ordersText(info.orders)];
  if (info.state === 'blocked') words.push('blocked');
  if (info.state === 'full') words.push('full');
  for (const drop of drops) words.push(`drop pickup: ${drop.name}`);
  return {
    note: info.orders > 0 ? String(info.orders) : info.state === 'blocked' ? 'Blocked' : null,
    tone: info.state === 'blocked' ? 'blocked' : info.state === 'full' ? 'full' : info.orders > 0 ? 'count' : undefined,
    marker: drops.length > 0,
    description: words.join(', '),
    dimmed: info.orders === 0 && drops.length === 0,
  };
}

const dropsOn = (drops: ScheduleDrop[], date: string) => drops.filter((drop) => drop.pickupDate === date);

/** The same change to every month of the Schedule already loaded, so each shows it at once. */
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

function DayDetails({ shopId, date, data, upcoming }: { shopId: string; date: string; data: ScheduleData; upcoming: Upcoming }) {
  const saveInstantly = useInstantSave(shopId);
  const scheduleMonths = useScheduleMonths(shopId);
  const info = dayInfo(date, data);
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
  const blocked = info.state === 'blocked';
  const dayOrders = ordersDueOn(upcoming.orders, date);
  const dayDrops = dropsOn(upcoming.drops, date);

  return (
    <Stack gap="section">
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

      <Stack gap="md">
        {dayDrops.map((drop) => (
          <DropPickupRow key={drop.dropId} drop={drop} />
        ))}
        {upcoming.error !== null ? (
          <Text size="sm">Couldn’t load this day’s orders. {upcoming.error}</Text>
        ) : upcoming.pending ? (
          <Skeleton height={72} aria-label="Loading this day’s orders" />
        ) : (
          dayOrders.length > 0 && <OrderRows orders={dayOrders} label="Orders due this day" />
        )}
        {dayOrders.some((order) => order.delivery && order.status !== 'Request' && order.status !== 'Canceled') && (
          <DeliveryRoute shopId={shopId} date={date} />
        )}
        {!upcoming.pending && upcoming.error === null && info.orders > dayOrders.length && (
          <Text size="sm" c="dimmed">
            Finished orders aren’t listed here.
          </Text>
        )}
      </Stack>
      <Stack gap="md">
        {blocked ? (
          <Button variant="default" onClick={() => save({ date, reason: '', remove: true })}>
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
              <Button onClick={() => save({ date, reason, remove: false })}>
                Block this day
              </Button>
            </Stack>
          )
        )}
        <Button component={Link} to={`/admin/print?from=${date}&to=${date}`} variant="default" leftSection={<IconPrinter aria-hidden size={20} />}>
          Print this day
        </Button>
      </Stack>
    </Stack>
  );
}

function ViewSwitch({ view, onChange }: { view: ScheduleView; onChange: (view: ScheduleView) => void }) {
  const option = (value: ScheduleView, label: string, icon: ReactNode) => ({
    value,
    label: (
      <Center>
        {icon}
        <VisuallyHidden>{label}</VisuallyHidden>
      </Center>
    ),
  });
  return (
    <SegmentedControl
      aria-label="Show schedule as"
      value={view}
      onChange={(value) => onChange(value === 'list' ? 'list' : 'calendar')}
      data={[
        option('calendar', 'Calendar view', <IconCalendar aria-hidden size={20} />),
        option('list', 'List view', <IconList aria-hidden size={20} />),
      ]}
    />
  );
}

/**
 * Schedule's Calendar page (SC-01): the pause switch, then either a month of order counts and drop pickups with a
 * sheet for each day, or a list of unfinished orders by the day they're due (plan Section 8).
 */
export function ScheduleScreen() {
  const { shopId } = useAdminContext();
  const [params, setParams] = useSearchParams();
  const view = readView(params);
  const [month, setMonth] = useState(thisMonthOnDevice);
  const [selected, setSelected] = useState<string | null>(null);
  const schedule = useSchedule(shopId, month);
  const upcoming = useUpcoming(shopId);
  const data = schedule.data;

  const changeView = (next: ScheduleView) =>
    setParams(
      (current) => {
        const copy = new URLSearchParams(current);
        if (next === 'list') copy.set('view', 'list');
        else copy.delete('view');
        return copy;
      },
      { replace: true },
    );

  return (
    <Stack gap="section">
      <ScheduleHeader page="calendar" actions={<ViewSwitch view={view} onChange={changeView} />} />

      {schedule.isPending && (
        <BakeryLoader name="Loading your schedule" />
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
          {view === 'list' ? (
            <ScheduleList upcoming={upcoming} today={data.today} />
          ) : (
            <>
              <MonthCalendar
                month={month}
                onMonthChange={setMonth}
                selected={selected}
                onSelect={setSelected}
                today={data.today}
                describeDay={(date) => calendarDay(dayInfo(date, data), dropsOn(upcoming.drops, date))}
              />
              <Text size="sm" c="dimmed">
                Numbers show how many orders are due that day; a dot marks a drop’s pickup day. Tap a day to see its
                orders or block it.
              </Text>
            </>
          )}
        </>
      )}

      <Drawer
        opened={view === 'calendar' && selected !== null && data !== undefined}
        onClose={() => setSelected(null)}
        position="bottom"
        title={selected ? longDate(selected) : ''}
        size="auto"
      >
        {/* A fresh form for each day. */}
        {selected && data && <DayDetails key={selected} shopId={shopId} date={selected} data={data} upcoming={upcoming} />}
      </Drawer>
    </Stack>
  );
}
