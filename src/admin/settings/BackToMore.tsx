import { Button } from '@mantine/core';
import { IconChevronLeft } from '@tabler/icons-react';
import { Link } from 'react-router';

/** The in-app back control for screens under Settings (the installed app has no browser back button). */
export function BackToMore() {
  return (
    <Button
      component={Link}
      to="/admin/more"
      variant="subtle"
      leftSection={<IconChevronLeft aria-hidden size={20} />}
      mih={44}
      px="xs"
      style={{ alignSelf: 'flex-start' }}
    >
      Back to Settings
    </Button>
  );
}
