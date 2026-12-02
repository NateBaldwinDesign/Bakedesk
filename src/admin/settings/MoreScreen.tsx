import { Card, Group, SimpleGrid, Stack, Text, ThemeIcon } from '@mantine/core';
import { IconArchive, IconBell, IconBuildingStore, IconCalendarEvent, IconCash, IconChevronRight, IconMessage, IconPalette, IconTags } from '@tabler/icons-react';
import { Link } from 'react-router';
import { APP_BUILD, APP_VERSION } from '../../config';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { useAdminContext } from '../shell/AdminShell';
import { CheckForUpdates } from './CheckForUpdates';
import { DevicesSection } from './DevicesSection';
import classes from './MoreScreen.module.css';

const SETTINGS_LINKS = [
  { to: '/admin/more/messages', title: 'Messages', description: 'Customers asking about goods', Icon: IconMessage },
  { to: '/admin/more/drops', title: 'Drops', description: 'Limited bakes customers order ahead', Icon: IconCalendarEvent },
  { to: '/admin/more/storefront', title: 'Storefront content', description: 'Banner, about, policies and questions', Icon: IconBuildingStore },
  { to: '/admin/more/categories', title: 'Categories and tags', description: 'How your menu is grouped and filtered', Icon: IconTags },
  { to: '/admin/more/payments', title: 'Payment methods', description: 'How customers pay you', Icon: IconCash },
  { to: '/admin/more/alerts', title: 'Alerts', description: 'Email and phone alerts, customer reminders', Icon: IconBell },
  { to: '/admin/more/backups', title: 'Backups', description: 'Weekly copies of your Sheet', Icon: IconArchive },
  { to: '/admin/more/appearance', title: 'Appearance', description: 'Accent color and light or dark mode', Icon: IconPalette },
] as const;

/**
 * Settings home (plan Section 8, D-081): a grid of link cards to each settings area, then devices and sign-out,
 * then the app version with a check for updates. One column on phones, two or three on wider screens.
 */
export function MoreScreen() {
  const { shopId } = useAdminContext();
  return (
    <Stack gap="xl">
      <ScreenPlaceholder title="Settings">Your shop, your storefront and this device.</ScreenPlaceholder>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md" component="nav" aria-label="Settings">
        {SETTINGS_LINKS.map(({ to, title, description, Icon }) => {
          const id = `settings-${to.split('/').pop()}`;
          return (
          <Card
            key={to}
            component={Link}
            to={to}
            className={classes.link}
            padding="md"
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-description`}
          >
            <Group gap="md" wrap="nowrap" align="center">
              <ThemeIcon variant="light" size={44} radius="xl" aria-hidden>
                <Icon size={22} />
              </ThemeIcon>
              <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                <Text fw={600} id={`${id}-title`}>
                  {title}
                </Text>
                <Text size="sm" c="dimmed" id={`${id}-description`}>
                  {description}
                </Text>
              </Stack>
              <IconChevronRight aria-hidden size={20} className={classes.chevron} />
            </Group>
          </Card>
          );
        })}
      </SimpleGrid>
      <Card padding="lg" className={classes.section}>
        <DevicesSection shopId={shopId} />
      </Card>
      <Stack gap={0} align="flex-start">
        <Text size="sm" c="dimmed">
          App version {APP_VERSION} (build {APP_BUILD})
        </Text>
        <CheckForUpdates />
      </Stack>
    </Stack>
  );
}
