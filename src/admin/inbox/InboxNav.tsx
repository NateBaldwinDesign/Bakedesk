import { SegmentedControl } from '@mantine/core';
import { useNavigate } from 'react-router';

const INBOX_PAGES = [
  { value: '/admin/inbox', label: 'Messages' },
  { value: '/admin/inbox/reviews', label: 'Reviews' },
  { value: '/admin/inbox/archived', label: 'Archived' },
] as const;

/** Inbox is a main tab, so its page switch replaces a back control. */
export function InboxNav({ current }: { current: (typeof INBOX_PAGES)[number]['label'] }) {
  const navigate = useNavigate();
  const value = INBOX_PAGES.find((page) => page.label === current)?.value;
  return (
    <SegmentedControl
      fullWidth
      aria-label="Inbox pages"
      value={value}
      onChange={(to) => void navigate(to, { replace: true })}
      data={[...INBOX_PAGES]}
    />
  );
}
