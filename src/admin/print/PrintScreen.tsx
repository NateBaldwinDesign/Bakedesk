/** The Print tab: pick dates and options, preview the Open Orders sheet, then print or download it (plan Section 9). */
import { useState, type ChangeEvent } from 'react';
import { Alert, Button, Group, NativeSelect, SimpleGrid, Skeleton, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { IconDownload, IconPrinter } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { ApiError, friendlyError, ping } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { shortDate, todayDate } from '../../components/dates/formatDate';
import {
  csvText,
  DATE_PRESET_LABELS,
  DATE_PRESETS,
  openOrdersCsv,
  presetRange,
  type DatePreset,
} from '../../logic/printCenter';
import { reportsOrdersPayload } from '../../logic/reportContracts';
import { openOrdersReport, reportStatuses } from '../../logic/reports';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { OpenOrdersSheet, type SheetOptions } from './OpenOrdersSheet';
import { useReportOrders } from './printApi';
import '../../styles/print.css';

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

export function PrintScreen() {
  const { shopId } = useAdminContext();
  const online = useOnline();
  const [params] = useSearchParams();
  const linked = isDate(params.get('from')) ? { from: params.get('from') ?? '', to: params.get('to') ?? '' } : null;
  const today = todayDate();
  const [preset, setPreset] = useState<DatePreset>(linked ? 'custom' : 'today');
  const [custom, setCustom] = useState({ from: linked?.from ?? today, to: isDate(linked?.to ?? null) ? (linked?.to ?? today) : (linked?.from ?? today) });
  const [includeRequests, setIncludeRequests] = useState(false);
  const [includeComplete, setIncludeComplete] = useState(false);
  const [options, setOptions] = useState<SheetOptions>({ groupByDay: true, contact: true, balance: true, internalNotes: false });

  const range = preset === 'custom' ? custom : presetRange(preset, today);
  const checked = reportsOrdersPayload.safeParse(range);
  const rangeProblem = checked.success ? null : (checked.error.issues[0]?.message ?? 'Check the dates.');
  const orders = useReportOrders(shopId, range.from, range.to, checked.success);
  const shop = useQuery({ queryKey: ['ping', shopId], queryFn: ({ signal }) => ping(shopId, { signal }), staleTime: 5 * 60_000 });
  const shopName = shop.data?.data.shopName || 'Your shop';

  const filter = { ...range, includeRequests, includeComplete };
  const report = orders.data ? openOrdersReport(orders.data.orders, filter) : null;
  const summary = `${rangeText(range.from, range.to)} · ${reportStatuses(filter).join(', ')}`;
  const toggle = (key: keyof SheetOptions) => (event: ChangeEvent<HTMLInputElement>) =>
    setOptions({ ...options, [key]: event.currentTarget.checked });

  return (
    <Stack gap="lg">
      <Stack gap="lg" className="bd-no-print">
        <Title order={2} size="h2">
          Print
        </Title>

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

        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
          <Switch label="Include requests" checked={includeRequests} onChange={(event) => setIncludeRequests(event.currentTarget.checked)} />
          <Switch label="Include complete" checked={includeComplete} onChange={(event) => setIncludeComplete(event.currentTarget.checked)} />
          <Switch label="Group by day" checked={options.groupByDay} onChange={toggle('groupByDay')} />
          <Switch label="Phone numbers" checked={options.contact} onChange={toggle('contact')} />
          <Switch label="Balance due" checked={options.balance} onChange={toggle('balance')} />
          <Switch label="Internal notes" checked={options.internalNotes} onChange={toggle('internalNotes')} />
        </SimpleGrid>

        <Group gap="sm">
          <Button leftSection={<IconPrinter aria-hidden size={20} />} onClick={() => window.print()} disabled={!report?.orderCount}>
            Print
          </Button>
          <Button
            variant="default"
            leftSection={<IconDownload aria-hidden size={20} />}
            disabled={!report?.orderCount}
            onClick={() =>
              report && downloadCsv(`open-orders-${range.from}-to-${range.to}.csv`, csvText(openOrdersCsv(report, options)))
            }
          >
            Download CSV
          </Button>
        </Group>
        <Text size="sm" c="dimmed">
          The Bake List comes in the next update.
        </Text>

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
        {!online && !orders.data && checked.success && <Text size="sm">You’re offline. Connect to the internet to load these dates.</Text>}
      </Stack>

      {orders.isPending && checked.success && online && (
        <Stack gap="sm" aria-label="Loading your orders">
          <Skeleton height={60} />
          <Skeleton height={240} />
        </Stack>
      )}
      {report && (
        <OpenOrdersSheet report={report} options={options} shopName={shopName} summary={summary} printedAt={printedText(new Date())} />
      )}
    </Stack>
  );
}
