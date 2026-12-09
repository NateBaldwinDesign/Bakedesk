import { Alert, Button, Group, Stack, Text, Title } from '@mantine/core';
import { modals } from '@mantine/modals';
import { friendlyError } from '../../api/client';
import { BakeryLoader } from '../../components/BakeryLoader';
import { EditPage } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { MessageCard } from '../messages/MessageCard';
import { useMessageArchive, useMessages } from '../messages/messagesApi';
import { ReviewCard } from '../reviews/ReviewCard';
import { useReviewArchive, useReviews } from '../reviews/reviewsApi';
import { useAdminContext } from '../shell/AdminShell';
import { InboxNav } from './InboxNav';

function ArchiveActions({ name, kind, onRestore, onDelete }: {
  name: string;
  kind: 'message' | 'review';
  onRestore: () => void;
  onDelete: () => void;
}) {
  const online = useOnline();
  const confirmDelete = () => modals.openConfirmModal({
    title: 'You want to delete this?',
    children: <Text style={{ overflowWrap: 'anywhere' }}>The {kind} from {name} will be permanently deleted. This cannot be undone.</Text>,
    labels: { confirm: 'Delete', cancel: 'Cancel' },
    confirmProps: { color: STATUS_COLOR.error },
    onConfirm: onDelete,
  });
  return (
    <Group gap="sm">
      <Button variant="light" disabled={!online} onClick={onRestore}>Restore</Button>
      <Button variant="subtle" size="compact-sm" color={STATUS_COLOR.error} disabled={!online} onClick={confirmDelete}>Delete</Button>
    </Group>
  );
}

export function ArchivedScreen() {
  const { shopId } = useAdminContext();
  const messages = useMessages(shopId);
  const reviews = useReviews(shopId);
  const changeMessage = useMessageArchive(shopId);
  const changeReview = useReviewArchive(shopId);
  const archivedMessages = messages.data?.messages.filter((message) => message.archived) ?? [];
  const archivedReviews = reviews.data?.reviews.filter((review) => review.archived) ?? [];
  const error = messages.isError ? messages.error : reviews.isError ? reviews.error : undefined;
  let body;
  if (error) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your archive">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{friendlyError(error)}</Text>
          <Button variant="light" onClick={() => void Promise.all([messages.refetch(), reviews.refetch()])}>Try again</Button>
        </Stack>
      </Alert>
    );
  } else if (messages.isPending || reviews.isPending) {
    body = <BakeryLoader name="Loading your archive" />;
  } else if (archivedMessages.length === 0 && archivedReviews.length === 0) {
    body = <Text c="dimmed">No archived messages or reviews. Use Archive on a message or review to move it here.</Text>;
  } else {
    body = (
      <Stack gap="section">
        {archivedMessages.length > 0 && (
          <Stack gap="sm">
            <Title order={2} size="h4">Messages</Title>
            {archivedMessages.map((message) => (
              <MessageCard key={message.messageId} message={message}>
                <ArchiveActions name={message.name} kind="message" onRestore={() => void changeMessage(message, false)} onDelete={() => void changeMessage(message, 'delete')} />
              </MessageCard>
            ))}
          </Stack>
        )}
        {archivedReviews.length > 0 && (
          <Stack gap="sm">
            <Title order={2} size="h4">Reviews</Title>
            {archivedReviews.map((review) => (
              <ReviewCard key={review.reviewId} review={review}>
                <ArchiveActions name={review.name} kind="review" onRestore={() => void changeReview(review, false)} onDelete={() => void changeReview(review, 'delete')} />
              </ReviewCard>
            ))}
          </Stack>
        )}
      </Stack>
    );
  }
  return (
    <EditPage back={<InboxNav current="Archived" />} title="Archived" description="Restore a message or review, or delete it permanently. Restored reviews stay hidden until you show them on the storefront again.">
      {body}
    </EditPage>
  );
}
