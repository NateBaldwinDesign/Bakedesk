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
  /** How the note looks: a count pill, a warning pill for a full day, or a 'Blocked' label. Plain text when left out. */
  tone?: 'count' | 'full' | 'blocked';
  /** A small dot under the day, explained in words nearby and in `description` (for example a drop's pickup day). */
  marker?: boolean;
}

interface MonthCalendarProps {
  /** The month shown, like 2026-12. */
  month: string;
  onMonthChange: (month: string) => void;
  selected: string | null;
  onSelect: (date: string) => void;
  describeDay: (date: string) => CalendarDay;
  /** Underlines today's number. */
  today?: string;
}

/** One month of tappable days, each with a short note under its number (plan Section 14: Calendar). */
export function MonthCalendar({ month, onMonthChange, selected, onSelect, describeDay, today }: MonthCalendarProps) {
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
          <Stack gap={2} align="center">
            <span className={date === today ? classes.today : undefined}>{Number(date.slice(8))}</span>
            <Text
              component="span"
              className={day.tone && day.note ? `${classes.note} ${classes[day.tone]}` : classes.note}
              c={day.dimmed && !day.tone ? 'dimmed' : undefined}
            >
              {day.note ?? '\u00a0'}
            </Text>
            {day.marker && <span className={classes.marker} aria-hidden />}
          </Stack>
        );
      }}
    />
  );
}
