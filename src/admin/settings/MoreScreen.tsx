import { Button, Stack, Text } from '@mantine/core';
import { Link } from 'react-router';
import { APP_VERSION } from '../../config';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { useAdminContext } from '../shell/AdminShell';
import { DevicesSection } from './DevicesSection';

/** Settings home: the storefront link, devices and sign-out, and the app version (plan Section 8). */
export function MoreScreen() {
  const { shopId } = useAdminContext();
  return (
    <Stack gap="xl">
      <ScreenPlaceholder title="More">Shop settings, Appearance and Storefront content arrive in Phase 3.</ScreenPlaceholder>
      <Button component={Link} to="/" variant="light">
        View storefront
      </Button>
      <DevicesSection shopId={shopId} />
      <Text size="sm" c="dimmed">
        App version {APP_VERSION}
      </Text>
    </Stack>
  );
}
