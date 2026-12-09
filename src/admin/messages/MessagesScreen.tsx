/** Inbox > Messages: active customer messages, newest first. */
import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import type { MessagesListData, ShopMessage } from '../../logic/messageContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { InboxNav } from '../inbox/InboxNav';
import { useAdminContext } from '../shell/AdminShell';
import { messagesKey, useMessageArchive, useMessages } from './messagesApi';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { BakeryLoader } from '../../components/BakeryLoader';
import { MessageCard } from './MessageCard';

function errorText(error: unknown): string {
  return error instanceof ApiError && error.code === 'NOT_FOUND'
    ? 'Update your shop script to the newest version to see messages. The setup guide shows how.'
    : friendlyError(error);
}

export function MessagesScreen() {
  const { shopId } = useAdminContext();
  const messages = useMessages(shopId);
  const save = useInstantSave(shopId);
  const archive = useMessageArchive(shopId);
  const online = useOnline();
  const list = messages.data?.messages.filter((message) => !message.archived) ?? [];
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
  } else if (list.length === 0) {
    body = <Text c="dimmed">{messages.data?.messages.some((message) => message.archived)
      ? 'No active messages. Find older messages in Archived.'
      : 'No messages yet. Customers can send a special request or message you about a good that isn’t open for ordering.'}</Text>;
  } else {
    body = (
      <Stack gap="sm">
        {list.map((message) => (
          <MessageCard key={message.messageId} message={message}>
            <Group gap="sm">
              <Button variant="light" onClick={() => answer(message, !message.answered)}>
                {message.answered ? 'Mark as new' : 'Mark answered'}
              </Button>
              <Button variant="subtle" size="compact-sm" disabled={!online} onClick={() => void archive(message, true)}>
                Archive
              </Button>
            </Group>
          </MessageCard>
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
