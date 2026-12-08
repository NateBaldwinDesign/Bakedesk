import { SegmentedControl } from '@mantine/core';
import { useNavigate } from 'react-router';

const INBOX_PAGES = [
  { value: '/admin/inbox', label: 'Messages' },
  { value: '/admin/inbox/reviews', label: 'Reviews' },
] as const;

/** Switches between the two Inbox pages (NAV-DROPS-01); Inbox is a main tab, so it needs no back control. */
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
