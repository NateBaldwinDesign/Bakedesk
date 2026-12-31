/** One day and time for every selected post to publish by itself (BLOG-BULK-01). */
import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { useForm } from '@mantine/form';
import type { PostSchedule } from '../logic/blogContracts';
import { countPosts, DEFAULT_PUBLISH_TIME, firstPublishDay, scheduleProblem } from './postForm';
import { ScheduleFields } from './ScheduleFields';

export function SchedulePosts({
  count,
  timezone,
  onClose,
  onSchedule,
}: {
  count: number;
  timezone: string;
  onClose: () => void;
  onSchedule: (publishAt: PostSchedule) => void;
}) {
  const form = useForm({ initialValues: { publishDate: firstPublishDay(new Date(), timezone), publishTime: DEFAULT_PUBLISH_TIME } });
  const submit = form.onSubmit((values) => {
    const problem = scheduleProblem(values, timezone, new Date());
    if (problem) form.setFieldError(problem.field, problem.message);
    else onSchedule({ date: values.publishDate, time: values.publishTime });
  });
  return (
    <Modal opened onClose={onClose} title={`Schedule ${countPosts(count)}?`}>
      <form onSubmit={submit} noValidate>
        <Stack gap="md">
          <Text size="sm">
            {count === 1
              ? 'It publishes by itself at this day and time. Only you can see it until then.'
              : 'They all publish by themselves at this day and time. Only you can see them until then.'}
          </Text>
          <ScheduleFields timezone={timezone} day={form.getInputProps('publishDate')} time={form.getInputProps('publishTime')} />
          <Group justify="flex-end" gap="sm">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            {/* eslint-disable-next-line no-restricted-syntax -- answers this question, like a confirm dialog; it isn't a page or sheet that saves (D-080) */}
            <Button type="submit">{`Schedule ${countPosts(count)}`}</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
