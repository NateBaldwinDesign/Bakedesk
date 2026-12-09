/** Settings > Messages: customers' messages to order, newest first (BK-03, D-083). */
import { Alert, Anchor, Badge, Button, Card, Group, Stack, Text } from '@mantine/core';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage } from '../../components/EditPage';
import { shortDate } from '../../components/dates/formatDate';
import type { MessagesListData, ShopMessage } from '../../logic/messageContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { InboxNav } from '../inbox/InboxNav';
import { useAdminContext } from '../shell/AdminShell';
import { messagesKey, useMessages } from './messagesApi';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { BakeryLoader } from '../../components/BakeryLoader';

const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;

function errorText(error: unknown): string {
  return error instanceof ApiError && error.code === 'NOT_FOUND'
    ? 'Update your shop script to the newest version to see messages. The setup guide shows how.'
    : friendlyError(error);
}

function MessageCard({ message, onAnswer }: { message: ShopMessage; onAnswer: (answered: boolean) => void }) {
  return (
    <Card aria-label={`Message from ${message.name}`}>
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>
            {message.name}
          </Text>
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
          {message.email && (
            <Anchor href={`mailto:${message.email}`} style={wrap}>
              {message.email}
            </Anchor>
          )}
          {message.phone && <Anchor href={`tel:${message.phone.replace(/[^\d+]/g, '')}`}>{message.phone}</Anchor>}
        </Group>
        <Button variant="light" onClick={() => onAnswer(!message.answered)} style={{ alignSelf: 'flex-start' }}>
          {message.answered ? 'Mark as new' : 'Mark answered'}
        </Button>
      </Stack>
    </Card>
  );
}

export function MessagesScreen() {
  const { shopId } = useAdminContext();
  const messages = useMessages(shopId);
  const save = useInstantSave(shopId);
  const answer = (message: ShopMessage, answered: boolean) =>
    void save({
      action: 'messages.answer',
      payload: { messageId: message.messageId, answered },
      label: `${answered ? 'Mark answered' : 'Mark as new'}: message from ${message.name}`,
      items: [`messages:${message.messageId}`],
      patches: [
        patch<MessagesListData>(messagesKey(shopId), (old) => ({
          ...old,
          messages: old.messages.map((m) => (m.messageId === message.messageId ? { ...m, answered } : m)),
        })),
      ],
    });

  let body;
  if (messages.isPending) {
    body = (
      <BakeryLoader name="Loading your messages" />
    );
  } else if (messages.isError && !messages.data) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your messages">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{errorText(messages.error)}</Text>
          <Button variant="light" onClick={() => void messages.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (messages.data.messages.length === 0) {
    body = <Text c="dimmed">No messages yet. Customers can send a special request or message you about a good that isn’t open for ordering.</Text>;
  } else {
    body = (
      <Stack gap="sm">
        {messages.data.messages.map((message) => (
          <MessageCard
            key={message.messageId}
            message={message}
            onAnswer={(answered) => answer(message, answered)}
          />
        ))}
      </Stack>
    );
  }
  return (
    <EditPage back={<InboxNav current="Messages" />} title="Messages" description="Special requests and questions about goods. Reply by email or text.">
      {body}
    </EditPage>
  );
}
