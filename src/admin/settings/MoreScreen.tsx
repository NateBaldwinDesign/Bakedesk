import { Button, Stack, Text } from '@mantine/core';
import { Link } from 'react-router';
import { APP_VERSION } from '../../config';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';

/** Settings home. Phase 1 holds only the storefront link and the app version (plan Section 8). */
export function MoreScreen() {
  return (
    <Stack>
      <ScreenPlaceholder title="More">Shop settings, Appearance and Storefront content arrive in Phase 3.</ScreenPlaceholder>
      <Button component={Link} to="/" variant="light">
        View storefront
      </Button>
      <Text size="sm" c="dimmed">
        App version {APP_VERSION}
      </Text>
    </Stack>
  );
}
