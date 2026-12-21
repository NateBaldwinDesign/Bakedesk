/** The sheet for closing the farmstand for weather or an event, or changing a closed notice (FS-NOTICE-01). */
import { Chip, Drawer, Group, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { FarmstandNoticeIcon, OTHER_ICON_LABEL } from '../../components/FarmstandNoticeIcon';
import { SheetSave } from '../../components/SheetSave';
import {
  addDays,
  NOTICE_DAYS_MAX,
  NOTICE_MESSAGE_MAX,
  NOTICE_REASON_LABEL,
  NOTICE_REASONS,
  noticeIconFor,
  noticeProblem,
  type FarmstandNotice,
  type NoticeIcon,
  type NoticeReason,
} from '../../logic/farmstand';
import type { NoticeInput } from './farmstandApi';

interface NoticeSheetProps {
  opened: boolean;
  /** The running notice to change, or null to start one. */
  notice: FarmstandNotice | null;
  today: string;
  through: string;
  onSave: (input: NoticeInput) => void;
  onClose: () => void;
}

const OTHER_ICONS = Object.keys(OTHER_ICON_LABEL) as NoticeIcon[];

function NoticeForm({ notice, today, through, onSave }: Omit<NoticeSheetProps, 'opened' | 'onClose'>) {
  const form = useForm<NoticeInput>({
    initialValues: {
      reason: notice?.reason ?? 'wind',
      icon: notice?.icon ?? 'alert',
      message: notice?.message ?? '',
      through,
    },
    validate: (values) => {
      const problem = noticeProblem(values, today);
      if (!problem) return {};
      return problem.includes('day') ? { through: problem } : { message: problem };
    },
  });
  return (
    <form onSubmit={form.onSubmit(onSave)} noValidate>
      <Stack gap="lg">
        <Stack gap="xs">
          <Text size="sm" fw={500} id="notice-reason">
            Reason
          </Text>
          <Chip.Group value={form.values.reason} onChange={(value) => form.setFieldValue('reason', value as NoticeReason)}>
            <Group gap="xs" role="radiogroup" aria-labelledby="notice-reason">
              {NOTICE_REASONS.map((reason) => (
                <Chip key={reason} value={reason} size="md">
                  <Group gap={6} wrap="nowrap" component="span">
                    <FarmstandNoticeIcon icon={noticeIconFor(reason, form.values.icon)} size={18} />
                    {NOTICE_REASON_LABEL[reason]}
                  </Group>
                </Chip>
              ))}
            </Group>
          </Chip.Group>
        </Stack>
        {form.values.reason === 'other' && (
          <Stack gap="xs">
            <Text size="sm" fw={500} id="notice-icon">
              Icon
            </Text>
            <Chip.Group value={form.values.icon} onChange={(value) => form.setFieldValue('icon', value as NoticeIcon)}>
              <Group gap="xs" role="radiogroup" aria-labelledby="notice-icon">
                {OTHER_ICONS.map((icon) => (
                  <Chip key={icon} value={icon} size="md">
                    <Group gap={6} wrap="nowrap" component="span">
                      <FarmstandNoticeIcon icon={icon} size={18} />
                      {OTHER_ICON_LABEL[icon]}
                    </Group>
                  </Chip>
                ))}
              </Group>
            </Chip.Group>
          </Stack>
        )}
        <Textarea
          label="Message"
          description={
            form.values.reason === 'other'
              ? 'Tell customers why it’s closed. They see it with the farmstand.'
              : 'Optional. Customers see it with the farmstand, like “Gusts up to 40 mph, stay safe!”'
          }
          autosize
          minRows={2}
          maxLength={NOTICE_MESSAGE_MAX}
          {...form.getInputProps('message')}
        />
        <TextInput
          label="Closed through"
          description="It opens again by itself after this day. Opening the farmstand ends it sooner."
          type="date"
          min={today}
          max={addDays(today, NOTICE_DAYS_MAX)}
          maw={240}
          {...form.getInputProps('through')}
        />
        <SheetSave label={notice ? 'Save notice' : 'Close the farmstand'} saving={false} />
      </Stack>
    </form>
  );
}

export function NoticeSheet({ opened, onClose, ...props }: NoticeSheetProps) {
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="bottom"
      title={props.notice ? 'Change the closed notice' : 'Close for weather or an event'}
    >
      {opened && <NoticeForm {...props} />}
    </Drawer>
  );
}
