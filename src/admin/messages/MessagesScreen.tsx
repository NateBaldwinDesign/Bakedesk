/** Settings > Messages: customers' messages to order, newest first (BK-03, D-083). */
import { Alert, Anchor, Badge, Button, Card, Group, Skeleton, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import { shortDate } from '../../components/dates/formatDate';
import type { ShopMessage } from '../../logic/messageContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { BackToMore } from '../settings/BackToMore';
import { useAdminContext } from '../shell/AdminShell';
import { answerMessage, messagesKey, useMessages } from './messagesApi';

const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;

function errorText(error: unknown): string {
  return error instanceof ApiError && error.code === 'NOT_FOUND'
    ? 'Update your shop script to the newest version to see messages. The setup guide shows how.'
    : friendlyError(error);
}

function MessageCard({ message, onAnswer, busy, online }: { message: ShopMessage; onAnswer: (answered: boolean) => void; busy: boolean; online: boolean }) {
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
        <Button variant="light" onClick={() => onAnswer(!message.answered)} loading={busy} disabled={!online} style={{ alignSelf: 'flex-start' }}>
          {message.answered ? 'Mark as new' : 'Mark answered'}
        </Button>
      </Stack>
    </Card>
  );
}

export function MessagesScreen() {
  const { shopId } = useAdminContext();
  const messages = useMessages(shopId);
  const online = useOnline();
  const queryClient = useQueryClient();
  const answer = useMutation({
    mutationFn: ({ messageId, answered }: { messageId: string; answered: boolean }) => answerMessage(shopId, messageId, answered),
    onSuccess: (data) => queryClient.setQueryData(messagesKey(shopId), data),
    onError: (error) => notifications.show({ color: STATUS_COLOR.error, message: friendlyError(error) }),
  });

  let body;
  if (messages.isPending) {
    body = (
      <Stack gap="sm" aria-label="Loading your messages">
        <Skeleton height={120} />
        <Skeleton height={120} />
      </Stack>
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
    body = <Text c="dimmed">No messages yet. Customers can message you from any good that isn’t open for ordering.</Text>;
  } else {
    body = (
      <Stack gap="sm">
        {!online && (
          <Alert color={STATUS_COLOR.warning} role="status">
            You’re offline. Marking messages works again when you’re back online.
          </Alert>
        )}
        {messages.data.messages.map((message) => (
          <MessageCard
            key={message.messageId}
            message={message}
            online={online}
            busy={answer.isPending && answer.variables.messageId === message.messageId}
            onAnswer={(answered) => answer.mutate({ messageId: message.messageId, answered })}
          />
        ))}
      </Stack>
    );
  }
  return (
    <EditPage back={<BackToMore />} title="Messages" description="Customers asking about goods that aren’t open for ordering. Reply by email or text.">
      {body}
    </EditPage>
  );
}
