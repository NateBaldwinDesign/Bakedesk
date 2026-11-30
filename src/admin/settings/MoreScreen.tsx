import { Stack, Text } from '@mantine/core';
import { APP_VERSION } from '../../config';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { useAdminContext } from '../shell/AdminShell';
import { DevicesSection } from './DevicesSection';

/** Settings home: devices and sign-out, and the app version (plan Section 8). */
export function MoreScreen() {
  const { shopId } = useAdminContext();
  return (
    <Stack gap="xl">
      <ScreenPlaceholder title="More">
        Coming in a later update: shop settings, your colors, and the words and photos on your storefront.
      </ScreenPlaceholder>
      <DevicesSection shopId={shopId} />
      <Text size="sm" c="dimmed">
        App version {APP_VERSION}
      </Text>
    </Stack>
  );
}
