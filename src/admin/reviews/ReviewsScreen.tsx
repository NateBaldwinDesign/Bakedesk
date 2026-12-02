/** Settings > Reviews: every customer review, best stars first; the baker picks up to 6 for the storefront (SF-R10, D-116). */
import { Alert, Button, Card, Group, Rating, Skeleton, Stack, Switch, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import { shortDate } from '../../components/dates/formatDate';
import { REVIEWS_SHOWN_MAX, type Review } from '../../logic/reviewContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { BackToMore } from '../settings/BackToMore';
import { saveSettings, settingsKey, useShopSettings } from '../settings/settingsApi';
import { useAdminContext } from '../shell/AdminShell';
import { deleteReview, reviewsKey, showReview, useReviews } from './reviewsApi';

const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;

function errorText(error: unknown): string {
  return error instanceof ApiError && error.code === 'NOT_FOUND'
    ? 'Update your shop script to the newest version to see reviews. The setup guide shows how.'
    : friendlyError(error);
}

interface CardProps {
  review: Review;
  online: boolean;
  full: boolean;
  busy: boolean;
  onShow: (shown: boolean) => void;
  onDelete: () => void;
}

function ReviewCard({ review, online, full, busy, onShow, onDelete }: CardProps) {
  return (
    <Card aria-label={`Review from ${review.name}`}>
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>
            {review.name}
          </Text>
          <Rating value={review.stars} readOnly role="img" aria-label={`${review.stars} of 5 stars`} />
        </Group>
        <Text size="sm" c="dimmed">
          {shortDate(review.createdAt.slice(0, 10))}
        </Text>
        <Text style={wrap}>{review.review}</Text>
        <Group justify="space-between" gap="sm">
          <Switch
            label="Show on storefront"
            checked={review.shown}
            disabled={!online || busy || (full && !review.shown)}
            onChange={(event) => onShow(event.currentTarget.checked)}
          />
          <Button variant="subtle" size="compact-sm" color={STATUS_COLOR.error} disabled={!online || busy} onClick={onDelete}>
            Delete
          </Button>
        </Group>
      </Stack>
    </Card>
  );
}

function ReviewsSwitch({ shopId, online }: { shopId: string; online: boolean }) {
  const settings = useShopSettings(shopId);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (on: boolean) => saveSettings(shopId, { reviews_on: on ? 'TRUE' : 'FALSE' }),
    onSuccess: (data) => queryClient.setQueryData(settingsKey(shopId), data),
    onError: (error) => notifications.show({ color: STATUS_COLOR.error, message: friendlyError(error) }),
  });
  if (!settings.data) return null;
  const on = (save.isPending ? save.variables : settings.data.settings.reviews_on !== 'FALSE') ?? true;
  return (
    <Switch
      label="Take reviews"
      description="Shows the Write a review button and the reviews you pick on your storefront."
      checked={on}
      disabled={!online || save.isPending}
      onChange={(event) => save.mutate(event.currentTarget.checked)}
    />
  );
}

export function ReviewsScreen() {
  const { shopId } = useAdminContext();
  const reviews = useReviews(shopId);
  const online = useOnline();
  const queryClient = useQueryClient();
  const onError = (error: unknown) => notifications.show({ color: STATUS_COLOR.error, message: friendlyError(error) });
  const show = useMutation({
    mutationFn: ({ reviewId, shown }: { reviewId: string; shown: boolean }) => showReview(shopId, reviewId, shown),
    onSuccess: (data) => queryClient.setQueryData(reviewsKey(shopId), data),
    onError,
  });
  const remove = useMutation({
    mutationFn: (reviewId: string) => deleteReview(shopId, reviewId),
    onSuccess: (data) => {
      queryClient.setQueryData(reviewsKey(shopId), data);
      notifications.show({ color: STATUS_COLOR.success, message: 'Review deleted.' });
    },
    onError,
  });
  const confirmDelete = (review: Review) =>
    modals.openConfirmModal({
      title: 'Delete this review?',
      children: <Text style={wrap}>{`${review.name}’s review will be gone for good, from here and your storefront.`}</Text>,
      labels: { confirm: 'Delete review', cancel: 'Keep it' },
      confirmProps: { color: STATUS_COLOR.error },
      onConfirm: () => remove.mutate(review.reviewId),
    });

  let body;
  if (reviews.isPending) {
    body = (
      <Stack gap="sm" aria-label="Loading your reviews">
        <Skeleton height={120} />
        <Skeleton height={120} />
      </Stack>
    );
  } else if (reviews.isError && !reviews.data) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your reviews">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{errorText(reviews.error)}</Text>
          <Button variant="light" onClick={() => void reviews.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (reviews.data.reviews.length === 0) {
    body = <Text c="dimmed">No reviews yet. Customers can write one from the Reviews section of your storefront.</Text>;
  } else {
    const list = reviews.data.reviews;
    const shownCount = list.filter((review) => review.shown).length;
    const busyId = show.isPending ? show.variables.reviewId : remove.isPending ? remove.variables : undefined;
    body = (
      <Stack gap="sm">
        {!online && (
          <Alert color={STATUS_COLOR.warning} role="status">
            You’re offline. Changing reviews works again when you’re back online.
          </Alert>
        )}
        <Text size="sm" role="status">
          {shownCount} of {REVIEWS_SHOWN_MAX} shown on your storefront
          {shownCount >= REVIEWS_SHOWN_MAX ? '. Hide one to show another.' : '.'}
        </Text>
        {list.map((review) => (
          <ReviewCard
            key={review.reviewId}
            review={review}
            online={online}
            full={shownCount >= REVIEWS_SHOWN_MAX}
            busy={busyId === review.reviewId}
            onShow={(shown) => show.mutate({ reviewId: review.reviewId, shown })}
            onDelete={() => confirmDelete(review)}
          />
        ))}
      </Stack>
    );
  }
  return (
    <EditPage back={<BackToMore />} title="Reviews" description="What customers say about you, best stars first. Pick up to 6 to show on your storefront.">
      <Stack gap="lg">
        <ReviewsSwitch shopId={shopId} online={online} />
        {body}
      </Stack>
    </EditPage>
  );
}
