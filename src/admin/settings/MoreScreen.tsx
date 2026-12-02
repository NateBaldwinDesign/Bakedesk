import { Button, Stack, Text } from '@mantine/core';
import { IconArchive, IconBell, IconBuildingStore, IconCash, IconChevronRight, IconPalette } from '@tabler/icons-react';
import { Link } from 'react-router';
import { APP_BUILD, APP_VERSION } from '../../config';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { useAdminContext } from '../shell/AdminShell';
import { CheckForUpdates } from './CheckForUpdates';
import { DevicesSection } from './DevicesSection';

/** Settings home: Storefront content, Payment methods, Alerts, Backups, Appearance, devices and sign-out, and the app version with a check for updates (plan Section 8). */
export function MoreScreen() {
  const { shopId } = useAdminContext();
  return (
    <Stack gap="xl">
      <ScreenPlaceholder title="More">
        Coming in a later update: shop settings.
      </ScreenPlaceholder>
      <Button
        component={Link}
        to="/admin/more/storefront"
        variant="default"
        size="md"
        justify="space-between"
        fullWidth
        leftSection={<IconBuildingStore aria-hidden size={20} />}
        rightSection={<IconChevronRight aria-hidden size={20} />}
      >
        Storefront content
      </Button>
      <Button
        component={Link}
        to="/admin/more/payments"
        variant="default"
        size="md"
        justify="space-between"
        fullWidth
        leftSection={<IconCash aria-hidden size={20} />}
        rightSection={<IconChevronRight aria-hidden size={20} />}
      >
        Payment methods
      </Button>
      <Button
        component={Link}
        to="/admin/more/alerts"
        variant="default"
        size="md"
        justify="space-between"
        fullWidth
        leftSection={<IconBell aria-hidden size={20} />}
        rightSection={<IconChevronRight aria-hidden size={20} />}
      >
        Alerts
      </Button>
      <Button
        component={Link}
        to="/admin/more/backups"
        variant="default"
        size="md"
        justify="space-between"
        fullWidth
        leftSection={<IconArchive aria-hidden size={20} />}
        rightSection={<IconChevronRight aria-hidden size={20} />}
      >
        Backups
      </Button>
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
      <Stack gap={0}>
        <Text size="sm" c="dimmed">
          App version {APP_VERSION} (build {APP_BUILD})
        </Text>
        <CheckForUpdates />
      </Stack>
    </Stack>
  );
}
