import { Calendar } from '@mantine/dates';
import { Stack, Text } from '@mantine/core';
import { longDate, monthTitle } from './formatDate';
import classes from './MonthCalendar.module.css';

export interface CalendarDay {
  /** A word or number under the day, such as "2" orders or "Closed". */
  note: string | null;
  /** Read aloud by screen readers after the date. */
  description: string;
  dimmed: boolean;
}

interface MonthCalendarProps {
  /** The month shown, like 2026-12. */
  month: string;
  onMonthChange: (month: string) => void;
  selected: string | null;
  onSelect: (date: string) => void;
  describeDay: (date: string) => CalendarDay;
}

/** One month of tappable days, each with a short note under its number (plan Section 14: Calendar). */
export function MonthCalendar({ month, onMonthChange, selected, onSelect, describeDay }: MonthCalendarProps) {
  return (
    <Calendar
      date={`${month}-01`}
      onDateChange={(date) => onMonthChange(date.slice(0, 7))}
      maxLevel="month"
      hideOutsideDates
      fullWidth
      size="lg"
      classNames={{ day: classes.day }}
      ariaLabels={{ previousMonth: 'Previous month', nextMonth: 'Next month', monthLevelControl: monthTitle(month) }}
      getDayProps={(date) => {
        const day = describeDay(date);
        return {
          selected: date === selected,
          onClick: () => onSelect(date),
          'aria-label': `${longDate(date)}, ${day.description}`,
        };
      }}
      renderDay={(date) => {
        const day = describeDay(date);
        return (
          <Stack gap={0} align="center">
            <span>{Number(date.slice(8))}</span>
            <Text component="span" className={classes.note} c={day.dimmed ? 'dimmed' : undefined}>
              {day.note ?? '\u00a0'}
            </Text>
          </Stack>
        );
      }}
    />
  );
}
