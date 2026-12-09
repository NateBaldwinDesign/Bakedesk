import type { ReactNode } from 'react';
import { Anchor, Badge, Card, Group, Stack, Text } from '@mantine/core';
import { shortDate } from '../../components/dates/formatDate';
import type { ShopMessage } from '../../logic/messageContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';

const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;

export function MessageCard({ message, children }: { message: ShopMessage; children: ReactNode }) {
  return (
    <Card aria-label={`Message from ${message.name}`}>
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>{message.name}</Text>
          <Badge variant={message.answered ? 'outline' : 'light'} color={message.answered ? 'neutral' : STATUS_COLOR.info}>
            {message.answered ? 'Answered' : 'New'}
          </Badge>
        </Group>
        <Text size="sm" c="dimmed">
          {shortDate(message.createdAt.slice(0, 10))}
          {message.goodName ? ` · About ${message.goodName}` : ''}
        </Text>
        <Text style={wrap}>{message.message}</Text>
        <Group gap="md">
          {message.email && <Anchor href={`mailto:${message.email}`} style={wrap}>{message.email}</Anchor>}
          {message.phone && <Anchor href={`tel:${message.phone.replace(/[^\d+]/g, '')}`}>{message.phone}</Anchor>}
        </Group>
        {children}
      </Stack>
    </Card>
  );
}
