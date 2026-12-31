/** The Day and Time a post publishes by itself, in the shop's time zone (BLOG-22). */
import { Group, Stack, Text, TextInput, type TextInputProps } from '@mantine/core';
import { dateIn } from '../logic/farmstand';

export function ScheduleFields({ timezone, day, time }: { timezone: string; day: TextInputProps; time: TextInputProps }) {
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <Stack gap="xs">
      <Group grow align="flex-start" wrap="wrap">
        <TextInput label="Day" type="date" min={dateIn(new Date(), timezone)} miw={150} {...day} />
        <TextInput label="Time" type="time" miw={120} {...time} />
      </Group>
      {timezone !== deviceZone && (
        <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
          Times are in your shop’s time zone ({timezone.replace(/_/g, ' ')}).
        </Text>
      )}
    </Stack>
  );
}
