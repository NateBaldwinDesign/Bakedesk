import { Card, Group, Stack, Text, ThemeIcon } from '@mantine/core';
import { IconChevronRight, type Icon as TablerIcon } from '@tabler/icons-react';
import { Link } from 'react-router';
import classes from './SettingsLinkCard.module.css';

export type SettingsLink = { to: string; title: string; description: string; Icon: TablerIcon };

/** A card on a Settings page that opens one settings screen (D-081). Shared by the shop and blog admins (BLOG-16). */
export function SettingsLinkCard({ to, title, description, Icon }: SettingsLink) {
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
