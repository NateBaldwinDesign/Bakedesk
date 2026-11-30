import { Anchor, Divider, Group, Text } from '@mantine/core';
import { Link } from 'react-router';
import { APP_NAME, SHOP_ID } from '../config';
import { NotSetUp } from '../components/NotSetUp';
import { ScreenPlaceholder } from '../components/ScreenPlaceholder';
import { StandalonePage } from '../components/StandalonePage';

/** The customer storefront, the site's home page (plan Section 10.1); the menu and order form arrive in Phase 5. */
export function StorefrontScreen() {
  return (
    <StandalonePage>
      {SHOP_ID ? (
        <ScreenPlaceholder title="Storefront" order={1}>Online ordering is coming soon.</ScreenPlaceholder>
      ) : (
        <NotSetUp audience="customer" />
      )}
      <Divider my="xl" />
      <Group component="footer" justify="space-between">
        <Text size="sm" c="dimmed">
          {APP_NAME}
        </Text>
        <Anchor component={Link} to="/admin" size="sm">
          Baker sign-in
        </Anchor>
      </Group>
    </StandalonePage>
  );
}
