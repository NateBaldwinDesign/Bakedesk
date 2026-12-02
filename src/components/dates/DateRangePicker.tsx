import { useState } from 'react';
import { DatePicker } from '@mantine/dates';
import { longDate, monthTitle, todayDate } from './formatDate';

type Range = [string | null, string | null];

interface DateRangePickerProps {
  /** Days already chosen; they show as selected. */
  chosen: readonly string[];
  /** Called with the first and last day tapped. Tapping one day twice gives a one-day range. */
  onRange: (start: string, end: string) => void;
  /** Called when a day that's already chosen is tapped, to take it off. */
  onRemove?: (date: string) => void;
}

/**
 * Tap the first day, then the last, to add every day between (BK-05). No dragging, so it works the same on iPhone.
 * Loaded on its own so the date picker stays out of the first page load.
 */
export function DateRangePicker({ chosen, onRange, onRemove }: DateRangePickerProps) {
  const [range, setRange] = useState<Range>([null, null]);
  const [month, setMonth] = useState(() => (chosen[0] ?? todayDate()).slice(0, 7));
  return (
    <DatePicker
      type="range"
      allowSingleDateInRange
      value={range}
      onChange={([start, end]) => {
        if (onRemove && start && !end && range[0] === null && chosen.includes(start)) {
          onRemove(start);
          setRange([null, null]);
        } else if (start && end) {
          onRange(start, end);
          setRange([null, null]);
        } else setRange([start, end]);
      }}
      date={`${month}-01`}
      onDateChange={(date) => setMonth(date.slice(0, 7))}
      size="md"
      ariaLabels={{ previousMonth: 'Previous month', nextMonth: 'Next month', monthLevelControl: monthTitle(month) }}
      getDayAriaLabel={(date) => `${longDate(date)}, ${date.slice(0, 4)}`}
      getDayProps={(date) => (chosen.includes(date) ? { selected: true } : {})}
    />
  );
}
