import type { ReactNode } from 'react';
import { Card, Group, SimpleGrid, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconArchive, IconBell, IconBuildingStore, IconCalendar, IconCalendarOff, IconCash, IconChevronRight, IconIdBadge2, IconMail, IconMessage, IconPalette, IconTags, IconWheat } from '@tabler/icons-react';
import { Link } from 'react-router';
import { APP_BUILD, APP_VERSION } from '../../config';
import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';
import { useAdminContext } from '../shell/AdminShell';
import { CheckForUpdates } from './CheckForUpdates';
import { DevicesSection } from './DevicesSection';
import classes from './MoreScreen.module.css';

type SettingsLink = { to: string; title: string; description: string; Icon: typeof IconMessage };

const SETTINGS_GROUPS: ReadonlyArray<{ id: string; title: string; links: readonly SettingsLink[] }> = [
  {
    id: 'messaging',
    title: 'Messaging',
    links: [
      { to: '/admin/more/alerts', title: 'Alerts', description: 'Email alerts, customer reminders', Icon: IconBell },
      { to: '/admin/more/emails', title: 'Emails', description: 'How your invoices and reminders look', Icon: IconMail },
    ],
  },
  {
    id: 'storefront',
    title: 'Storefront',
    links: [
      { to: '/admin/more/brand', title: 'Brand', description: 'Logo, shop name, our story and contact', Icon: IconIdBadge2 },
      { to: '/admin/more/storefront', title: 'Storefront content', description: 'Headline, banner, gallery, policies and questions', Icon: IconBuildingStore },
      { to: '/admin/more/categories', title: 'Categories and tags', description: 'How your menu is grouped and filtered', Icon: IconTags },
      { to: '/admin/more/ingredients', title: 'Ingredients', description: 'Rename or combine ingredient names', Icon: IconWheat },
      { to: '/admin/more/appearance', title: 'Appearance', description: 'Accent color and light or dark mode', Icon: IconPalette },
      { to: '/admin/more/payments', title: 'Payment methods', description: 'How customers pay you', Icon: IconCash },
    ],
  },
  {
    id: 'ordering',
    title: 'Ordering',
    links: [
      { to: '/admin/more/ordering', title: 'Ordering rules', description: 'Pause orders, block days', Icon: IconCalendarOff },
    ],
  },
  {
    id: 'admin',
    title: 'Admin',
    links: [
      { to: '/admin/more/calendar', title: 'Google Calendar', description: 'Pickups, deliveries and drops on your calendar', Icon: IconCalendar },
      { to: '/admin/more/backups', title: 'Backups', description: 'Weekly copies of your Sheet', Icon: IconArchive },
    ],
  },
];

function SettingsLinkCard({ to, title, description, Icon }: SettingsLink) {
  const id = `settings-${to.split('/').pop()}`;
  return (
    <Card component={Link} to={to} className={classes.link} padding="md" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}>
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
}

function SettingsGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Stack gap="sm" component="section" aria-labelledby={`settings-group-${id}`}>
      <Title order={2} size="h4" id={`settings-group-${id}`}>
        {title}
      </Title>
      {children}
    </Stack>
  );
}

/**
 * Settings home (plan Section 8, D-081, D-105): link cards grouped under Messaging, Storefront and Admin.
 * Admin also holds devices and the app version with a check for updates. One column on phones, two or three wider.
 */
export function MoreScreen() {
  const { shopId } = useAdminContext();
  return (
    <Stack gap="section">
      <ScreenPlaceholder title="Settings">Your shop, your storefront and this device.</ScreenPlaceholder>
      <Stack gap="section" component="nav" aria-label="Settings">
        {SETTINGS_GROUPS.map((group) => (
          <SettingsGroup key={group.id} id={group.id} title={group.title}>
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
              {group.links.map((link) => (
                <SettingsLinkCard key={link.to} {...link} />
              ))}
            </SimpleGrid>
            {group.id === 'admin' && (
              <>
                <Card padding="lg" className={classes.section}>
                  <DevicesSection shopId={shopId} />
                </Card>
                <Stack gap={0} align="flex-start">
                  <Text size="sm" c="dimmed">
                    App version {APP_VERSION} (build {APP_BUILD})
                  </Text>
                  <CheckForUpdates />
                </Stack>
              </>
            )}
          </SettingsGroup>
        ))}
      </Stack>
    </Stack>
  );
}
