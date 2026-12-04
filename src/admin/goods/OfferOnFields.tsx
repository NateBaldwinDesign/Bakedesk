/** "Offer it on" pieces shared by the good editor and bulk edit (BK-05, GOODS-BULK-01). */
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Box, Button, Chip, Group, Input, NativeSelect, SegmentedControl, Skeleton, Stack, Text, useMatches } from '@mantine/core';
import { addDateRange } from './goodForm';

const DateRangePicker = lazy(async () => ({ default: (await import('../../components/dates/DateRangePicker')).DateRangePicker }));
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const AVAILABLE_WHEN = [
  { value: 'any', label: 'Every open day' },
  { value: 'weekdays', label: 'Certain days of the week' },
  { value: 'dates', label: 'Specific dates' },
];

interface ChoiceProps {
  data: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}

/** A segmented control on larger screens; a picker on phones, where long labels don't fit in a row. */
export function OfferOnPicker({ data, value, onChange }: ChoiceProps) {
  const wide = useMatches({ base: false, sm: true });
  if (!wide) return <NativeSelect label="Offer it on" data={data} value={value} onChange={(event) => onChange(event.currentTarget.value)} />;
  return (
    <Input.Wrapper label="Offer it on" labelElement="div">
      <Box mt={4}>
        <SegmentedControl aria-label="Offer it on" data={data} value={value} onChange={onChange} />
      </Box>
    </Input.Wrapper>
  );
}

export function WeekdayChips({ value, onChange, error }: { value: string[]; onChange: (days: string[]) => void; error?: ReactNode }) {
  return (
    <>
      <Chip.Group multiple value={value} onChange={onChange}>
        <Group gap="xs" role="group" aria-label="Only on these days of the week">
          {WEEKDAYS.map((day, index) => (
            <Chip key={day} value={String(index)}>
              {day}
            </Chip>
          ))}
        </Group>
      </Chip.Group>
      {error && <Input.Error>{error}</Input.Error>}
    </>
  );
}

export function DatesEditor({ dates, onChange, error }: { dates: string[]; onChange: (dates: string[]) => void; error?: ReactNode }) {
  const [tooMany, setTooMany] = useState(false);
  const addRange = (start: string, end: string) => {
    const result = addDateRange(dates, start, end);
    setTooMany(result.tooMany);
    if (!result.tooMany) onChange(result.dates);
  };
  const remove = (day: string) => {
    setTooMany(false);
    onChange(dates.filter((other) => other !== day));
  };
  return (
    <Stack gap="xs">
      <Text size="sm">Tap the first day, then the last, to add every day between. Tap a chosen day to take it off.</Text>
      <Suspense fallback={<Skeleton h={320} aria-label="Loading the calendar" />}>
        <DateRangePicker chosen={dates} onRange={addRange} onRemove={remove} />
      </Suspense>
      {tooMany && <Input.Error>That would be more than 60 dates. Pick a shorter range.</Input.Error>}
      {error && <Input.Error>{error}</Input.Error>}
      <Group gap="xs">
        <Text size="sm" fw={600}>
          {dates.length === 0 ? 'No dates yet' : `${dates.length} ${dates.length === 1 ? 'date' : 'dates'} chosen`}
        </Text>
        {dates.length > 0 && (
          <Button variant="subtle" size="compact-sm" onClick={() => onChange([])}>
            Clear all dates
          </Button>
        )}
      </Group>
    </Stack>
  );
}
