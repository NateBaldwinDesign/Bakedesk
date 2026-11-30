import { Button, Stack, Text } from '@mantine/core';
import { Link } from 'react-router';
import { APP_VERSION } from '../../config';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';

/** Settings home. Phase 1 holds only shop switching and the app version (plan Section 11). */
export function MoreScreen() {
  return (
    <Stack>
      <ScreenPlaceholder title="More">Shop settings and Appearance arrive in Phase 3.</ScreenPlaceholder>
      <Button component={Link} to="/admin/connect" variant="light">
        Switch or add a shop
      </Button>
      <Text size="sm" c="dimmed">
        App version {APP_VERSION}
      </Text>
    </Stack>
  );
}
