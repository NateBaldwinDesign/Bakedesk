import { Button, Stack, Text } from '@mantine/core';
import { IconChevronRight, IconPalette } from '@tabler/icons-react';
import { Link } from 'react-router';
import { APP_VERSION } from '../../config';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { useAdminContext } from '../shell/AdminShell';
import { DevicesSection } from './DevicesSection';

/** Settings home: Appearance, devices and sign-out, and the app version (plan Section 8). */
export function MoreScreen() {
  const { shopId } = useAdminContext();
  return (
    <Stack gap="xl">
      <ScreenPlaceholder title="More">
        Coming in a later update: shop settings, and the words and photos on your storefront.
      </ScreenPlaceholder>
      <Button
        component={Link}
        to="/admin/more/appearance"
        variant="default"
        size="md"
        justify="space-between"
        fullWidth
        leftSection={<IconPalette aria-hidden size={20} />}
        rightSection={<IconChevronRight aria-hidden size={20} />}
      >
        Appearance
      </Button>
      <DevicesSection shopId={shopId} />
      <Text size="sm" c="dimmed">
        App version {APP_VERSION}
      </Text>
    </Stack>
  );
}
