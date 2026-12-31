import { Card, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { IconAd2, IconHome, IconIdBadge2, IconPalette, IconUserCircle } from '@tabler/icons-react';
import { APP_BUILD, APP_VERSION } from '../config';
import { CheckForUpdates } from '../admin/settings/CheckForUpdates';
import { DevicesSection } from '../admin/settings/DevicesSection';
import settingsClasses from '../admin/settings/MoreScreen.module.css';
import { ScreenPlaceholder } from '../components/ScreenPlaceholder';
import { useBlogAdminContext } from './BlogAdminShell';
import { SettingsLinkCard, type SettingsLink } from '../components/SettingsLinkCard';
import { blogAdminPaths } from './blogAdminTabs';

const SETTINGS_LINKS: readonly SettingsLink[] = [
  { to: blogAdminPaths.home, title: 'Home page', description: 'The top of your blog’s front page and its buttons', Icon: IconHome },
  { to: blogAdminPaths.author, title: 'About the author', description: 'Who writes your posts, and the photo and words under each post', Icon: IconUserCircle },
  { to: blogAdminPaths.brand, title: 'Brand', description: 'Logo, shop name, our story and contact', Icon: IconIdBadge2 },
  { to: blogAdminPaths.appearance, title: 'Appearance', description: 'Accent color and light or dark mode', Icon: IconPalette },
  { to: blogAdminPaths.ads, title: 'Ads', description: 'Google ads on blog posts, off until Google approves', Icon: IconAd2 },
];

/**
 * The blog admin's Settings (BLOG-16): link cards like the shop admin's Settings. Brand and Appearance are the shop's
 * own screens, so a change there shows on the storefront and the blog. "This device" has the shop admin's pairing code,
 * sign out, app version and Check for updates (BLOG-ADMIN-DEVICE-01).
 */
export function SettingsScreen() {
  const { shopId } = useBlogAdminContext();
  return (
    <Stack gap="section">
      <ScreenPlaceholder title="Settings">Your blog and your shop’s look. Brand and Appearance are shared with your shop.</ScreenPlaceholder>
      <SimpleGrid component="nav" aria-label="Settings" cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {SETTINGS_LINKS.map((link) => (
          <SettingsLinkCard key={link.to} {...link} />
        ))}
      </SimpleGrid>
      <Stack gap="sm" component="section" aria-labelledby="settings-group-device">
        <Title order={2} size="h4" id="settings-group-device">
          This device
        </Title>
        <Card padding="lg" className={settingsClasses.section}>
          <DevicesSection shopId={shopId} />
        </Card>
        <Stack gap={0} align="flex-start">
          <Text size="sm" c="dimmed">
            App version {APP_VERSION} (build {APP_BUILD})
          </Text>
          <CheckForUpdates />
        </Stack>
      </Stack>
    </Stack>
  );
}
