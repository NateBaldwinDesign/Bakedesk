/**
 * The Print Center: pick a report, dates and options, preview it, then print or download it (plan Section 9).
 * Inside a drop it prints only that drop's orders and has no dates to pick (NAV-DROPS-01).
 */
import { useMemo, useState, type ChangeEvent } from 'react';
import { Alert, Button, Group, NativeSelect, SegmentedControl, SimpleGrid, Skeleton, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { IconDownload, IconPrinter } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { ApiError, friendlyError, ping } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { shortDate, todayDate } from '../../components/dates/formatDate';
import {
  bakeListCsv,
  csvText,
  DATE_PRESET_LABELS,
  DATE_PRESETS,
  openOrdersCsv,
  presetRange,
  type BakeListOptions,
  type DatePreset,
} from '../../logic/printCenter';
import { reportsOrdersPayload } from '../../logic/reportContracts';
import { bakeList, openOrdersReport, reportStatuses } from '../../logic/reports';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useGoods } from '../goods/goodsApi';
import { useAdminContext } from '../shell/AdminShell';
import { BakeListSheet } from './BakeListSheet';
import { OpenOrdersSheet, type SheetOptions } from './OpenOrdersSheet';
import { useDropReportOrders, useReportOrders } from './printApi';
import '../../styles/print.css';

type Report = 'orders' | 'bake';
type BakeSwitches = Omit<BakeListOptions, 'splitByDay'>;

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const isDate = (text: string | null): text is string => text !== null && /^\d{4}-\d{2}-\d{2}$/.test(text);

const rangeText = (from: string, to: string) => (from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`);

const printedText = (now: Date) =>
  now.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

function downloadCsv(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** The drop a Bake & print tab is for. */
export interface PrintDrop {
  dropId: string;
  name: string;
  pickupDate: string;
}

/** The days a drop's orders are due, so the reports cover every one of them; the pickup day when it has none. */
function dropRange(drop: PrintDrop, orders: readonly { dueDate: string }[] | undefined): { from: string; to: string } {
  const dates = (orders ?? []).map((order) => order.dueDate).sort();
  return { from: dates[0] ?? drop.pickupDate, to: dates.at(-1) ?? drop.pickupDate };
}

export function PrintScreen({ drop }: { drop?: PrintDrop } = {}) {
  const { shopId } = useAdminContext();
  const online = useOnline();
  const [params] = useSearchParams();
  const linked = isDate(params.get('from')) ? { from: params.get('from') ?? '', to: params.get('to') ?? '' } : null;
  const today = todayDate();
  const [preset, setPreset] = useState<DatePreset>(linked ? 'custom' : 'today');
  const [custom, setCustom] = useState({ from: linked?.from ?? today, to: isDate(linked?.to ?? null) ? (linked?.to ?? today) : (linked?.from ?? today) });
  const [includeComplete, setIncludeComplete] = useState(false);
  const [options, setOptions] = useState<SheetOptions>({ groupByDay: true, contact: true, balance: true, internalNotes: false });
  const [reportKind, setReportKind] = useState<Report>('orders');
  const [bakeSwitches, setBakeSwitches] = useState<BakeSwitches>({ orderCount: true, pieces: true, notes: false });
  const [splitChoice, setSplitChoice] = useState<boolean | null>(null);

  const chosen = preset === 'custom' ? custom : presetRange(preset, today);
  const checked = reportsOrdersPayload.safeParse(chosen);
  const rangeProblem = drop || checked.success ? null : (checked.error.issues[0]?.message ?? 'Check the dates.');
  const ready = drop !== undefined || checked.success;
  const rangeOrders = useReportOrders(shopId, chosen.from, chosen.to, drop === undefined && checked.success);
  const dropOrders = useDropReportOrders(shopId, drop?.dropId ?? '', drop !== undefined);
  const orders = drop ? dropOrders : rangeOrders;
  const range = drop ? dropRange(drop, dropOrders.data?.orders) : chosen;
  const shop = useQuery({ queryKey: ['ping', shopId], queryFn: ({ signal }) => ping(shopId, { signal }), staleTime: 5 * 60_000 });
  const shopName = shop.data?.data.shopName || 'Your shop';

  const bake = reportKind === 'bake';
  const goods = useGoods(shopId, bake);
  const multiDay = range.from !== range.to;
  const bakeOptions: BakeListOptions = { ...bakeSwitches, splitByDay: multiDay && (splitChoice ?? true) };

  const filter = { ...range, includeComplete };
  const report = orders.data ? openOrdersReport(orders.data.orders, filter) : null;
  const categories = useMemo(
    () => (goods.data?.categories ?? []).map((category, index) => ({ ...category, sort: index })),
    [goods.data],
  );
  const list = orders.data && goods.data ? bakeList(orders.data.orders, goods.data.goods, categories, filter, goods.data.boxContents) : null;
  const hasRows = bake ? Boolean(list?.total.length) : Boolean(report?.orderCount);
  const dates = rangeText(range.from, range.to);
  const summary = `${drop ? `${drop.name || 'Drop'} · ` : ''}${dates} · ${reportStatuses(filter).join(', ')}`;
  const toggle = (key: keyof SheetOptions) => (event: ChangeEvent<HTMLInputElement>) =>
    setOptions({ ...options, [key]: event.currentTarget.checked });
  const toggleBake = (key: keyof BakeSwitches) => (event: ChangeEvent<HTMLInputElement>) =>
    setBakeSwitches({ ...bakeSwitches, [key]: event.currentTarget.checked });
  const download = () => {
    const name = `${range.from}-to-${range.to}.csv`;
    if (bake && list) downloadCsv(`bake-list-${name}`, csvText(bakeListCsv(list, bakeOptions)));
    if (!bake && report) downloadCsv(`open-orders-${name}`, csvText(openOrdersCsv(report, options)));
  };

  return (
    <Stack gap="section">
      <Stack gap="lg" className="bd-no-print">
        {!drop && (
          <Title order={1}>
            Print
          </Title>
        )}

        <SegmentedControl
          fullWidth
          aria-label="Report"
          value={reportKind}
          onChange={(value) => setReportKind(value as Report)}
          data={[
            { value: 'orders', label: 'Open Orders' },
            { value: 'bake', label: 'Bake List' },
          ]}
        />

        {!drop && (
          <Stack gap="sm">
            <NativeSelect
              label="Dates"
              value={preset}
              onChange={(event) => setPreset(event.currentTarget.value as DatePreset)}
              data={DATE_PRESETS.map((value) => ({ value, label: DATE_PRESET_LABELS[value] }))}
            />
            {preset === 'custom' && (
              <SimpleGrid cols={2}>
                <TextInput label="From" type="date" value={custom.from} onChange={(event) => setCustom({ ...custom, from: event.currentTarget.value })} />
                <TextInput label="To" type="date" value={custom.to} onChange={(event) => setCustom({ ...custom, to: event.currentTarget.value })} />
              </SimpleGrid>
            )}
            {rangeProblem && (
              <Text size="sm" c={STATUS_COLOR.error}>
                {rangeProblem}
              </Text>
            )}
          </Stack>
        )}

        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
          <Switch label="Include complete" checked={includeComplete} onChange={(event) => setIncludeComplete(event.currentTarget.checked)} />
          {bake ? (
            <>
              {multiDay && (
                <Switch label="Split by day" checked={bakeOptions.splitByDay} onChange={(event) => setSplitChoice(event.currentTarget.checked)} />
              )}
              <Switch label="Order count" checked={bakeSwitches.orderCount} onChange={toggleBake('orderCount')} />
              <Switch label="Pieces" checked={bakeSwitches.pieces} onChange={toggleBake('pieces')} />
              <Switch label="Item notes" checked={bakeSwitches.notes} onChange={toggleBake('notes')} />
            </>
          ) : (
            <>
              <Switch label="Group by day" checked={options.groupByDay} onChange={toggle('groupByDay')} />
              <Switch label="Phone numbers" checked={options.contact} onChange={toggle('contact')} />
              <Switch label="Balance due" checked={options.balance} onChange={toggle('balance')} />
              <Switch label="Internal notes" checked={options.internalNotes} onChange={toggle('internalNotes')} />
            </>
          )}
        </SimpleGrid>

        <Group gap="sm">
          <Button leftSection={<IconPrinter aria-hidden size={20} />} onClick={() => window.print()} disabled={!hasRows}>
            Print
          </Button>
          <Button
            variant="default"
            leftSection={<IconDownload aria-hidden size={20} />}
            disabled={!hasRows}
            onClick={download}
          >
            Download CSV
          </Button>
        </Group>

        {orders.isError && !orders.data && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t load your orders">
            <Stack gap="sm" align="flex-start">
              <Text size="sm">{errorText(orders.error)}</Text>
              <Button variant="light" onClick={() => orders.refetch()} disabled={!online}>
                Try again
              </Button>
            </Stack>
          </Alert>
        )}
        {bake && goods.isError && !goods.data && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t load your goods">
            <Stack gap="sm" align="flex-start">
              <Text size="sm">{errorText(goods.error)}</Text>
              <Button variant="light" onClick={() => goods.refetch()} disabled={!online}>
                Try again
              </Button>
            </Stack>
          </Alert>
        )}
        {orders.data && orders.data.problems.length > 0 && (
          <Alert color={STATUS_COLOR.warning} title="Some orders couldn’t be read">
            <Stack gap={4}>
              <Text size="sm">They’re left out of this report. Fix these cells in your Sheet:</Text>
              {orders.data.problems.map((problem) => (
                <Text key={problem} size="sm" style={{ overflowWrap: 'anywhere' }}>
                  {problem}
                </Text>
              ))}
            </Stack>
          </Alert>
        )}
        {!online && !orders.data && ready && (
          <Text size="sm">You’re offline. Connect to the internet to load {drop ? 'this drop’s orders' : 'these dates'}.</Text>
        )}
      </Stack>

      {(orders.isPending || (bake && goods.isPending)) && ready && online && (
        <Stack gap="sm" aria-label="Loading your orders">
          <Skeleton height={60} />
          <Skeleton height={240} />
        </Stack>
      )}
      {bake && list && (
        <BakeListSheet
          list={list}
          options={bakeOptions}
          shopName={shopName}
          summary={summary}
          rangeText={dates}
          printedAt={printedText(new Date())}
          dayText={shortDate}
        />
      )}
      {!bake && report && (
        <OpenOrdersSheet report={report} options={options} shopName={shopName} summary={summary} printedAt={printedText(new Date())} />
      )}
    </Stack>
  );
}
