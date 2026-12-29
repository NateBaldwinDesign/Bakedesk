import { SimpleGrid, Stack } from '@mantine/core';
import { IconAd2, IconHome, IconIdBadge2, IconPalette, IconUserCircle } from '@tabler/icons-react';
import { ScreenPlaceholder } from '../components/ScreenPlaceholder';
import { SettingsLinkCard, type SettingsLink } from '../components/SettingsLinkCard';
import { blogAdminPaths } from './blogAdminTabs';

const SETTINGS_LINKS: readonly SettingsLink[] = [
  { to: blogAdminPaths.home, title: 'Home page', description: 'The top of your blog’s front page and its buttons', Icon: IconHome },
  { to: blogAdminPaths.author, title: 'About the author', description: 'Your photo and the words under each post', Icon: IconUserCircle },
  { to: blogAdminPaths.brand, title: 'Brand', description: 'Logo, shop name, our story and contact', Icon: IconIdBadge2 },
  { to: blogAdminPaths.appearance, title: 'Appearance', description: 'Accent color and light or dark mode', Icon: IconPalette },
  { to: blogAdminPaths.ads, title: 'Ads', description: 'Google ads on blog posts, off until Google approves', Icon: IconAd2 },
];

/**
 * The blog admin's Settings (BLOG-16): link cards like the shop admin's Settings. Brand and Appearance are the shop's
 * own screens, so a change there shows on the storefront and the blog.
 */
export function SettingsScreen() {
  return (
    <Stack gap="section">
      <ScreenPlaceholder title="Settings">Your blog and your shop’s look. Brand and Appearance are shared with your shop.</ScreenPlaceholder>
      <SimpleGrid component="nav" aria-label="Settings" cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {SETTINGS_LINKS.map((link) => (
          <SettingsLinkCard key={link.to} {...link} />
        ))}
      </SimpleGrid>
    </Stack>
  );
}
