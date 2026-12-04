/** Settings > Reviews: every customer review, best stars first; the baker picks up to 6 for the storefront (SF-R10, D-116). */
import { Alert, Button, Card, Group, Rating, Stack, Switch, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage } from '../../components/EditPage';
import { shortDate } from '../../components/dates/formatDate';
import { showInstantSaved } from '../../components/savedToast';
import { REVIEWS_SHOWN_MAX, type Review, type ReviewsListData } from '../../logic/reviewContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { BackToMore } from '../settings/BackToMore';
import { useInstantSettings, useShopSettings } from '../settings/settingsApi';
import { useAdminContext } from '../shell/AdminShell';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { reviewsKey, useReviews } from './reviewsApi';
import { BakeryLoader } from '../../components/BakeryLoader';

const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;

function errorText(error: unknown): string {
  return error instanceof ApiError && error.code === 'NOT_FOUND'
    ? 'Update your shop script to the newest version to see reviews. The setup guide shows how.'
    : friendlyError(error);
}

interface CardProps {
  review: Review;
  full: boolean;
  onShow: (shown: boolean) => void;
  onDelete: () => void;
}

function ReviewCard({ review, full, onShow, onDelete }: CardProps) {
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
            disabled={full && !review.shown}
            onChange={(event) => onShow(event.currentTarget.checked)}
          />
          <Button variant="subtle" size="compact-sm" color={STATUS_COLOR.error} onClick={onDelete}>
            Delete
          </Button>
        </Group>
      </Stack>
    </Card>
  );
}

function ReviewsSwitch({ shopId }: { shopId: string }) {
  const settings = useShopSettings(shopId);
  const saveSettings = useInstantSettings(shopId);
  if (!settings.data) return null;
  return (
    <Switch
      label="Take reviews"
      description="Shows the Write a review button and the reviews you pick on your storefront."
      checked={settings.data.settings.reviews_on !== 'FALSE'}
      onChange={(event) => {
        const on = event.currentTarget.checked;
        void saveSettings({ reviews_on: on ? 'TRUE' : 'FALSE' }, on ? 'Turn on reviews' : 'Turn off reviews');
      }}
    />
  );
}

export function ReviewsScreen() {
  const { shopId } = useAdminContext();
  const reviews = useReviews(shopId);
  const save = useInstantSave(shopId);
  const show = (review: Review, shown: boolean) =>
    void save({
      action: 'reviews.show',
      payload: { reviewId: review.reviewId, shown },
      label: `${shown ? 'Show' : 'Hide'} review from ${review.name}`,
      items: [`reviews:${review.reviewId}`],
      patches: [
        patch<ReviewsListData>(reviewsKey(shopId), (old) => ({
          ...old,
          reviews: old.reviews.map((r) => (r.reviewId === review.reviewId ? { ...r, shown } : r)),
        })),
      ],
    });
  const remove = (review: Review) => {
    void save({
      action: 'reviews.delete',
      payload: { reviewId: review.reviewId },
      label: `Delete review from ${review.name}`,
      items: [`reviews:${review.reviewId}`],
      patches: [
        patch<ReviewsListData>(reviewsKey(shopId), (old) => ({
          ...old,
          reviews: old.reviews.filter((r) => r.reviewId !== review.reviewId),
        })),
      ],
    });
    showInstantSaved('Review deleted');
  };
  const confirmDelete = (review: Review) =>
    modals.openConfirmModal({
      title: 'Delete this review?',
      children: <Text style={wrap}>{`${review.name}’s review will be gone for good, from here and your storefront.`}</Text>,
      labels: { confirm: 'Delete review', cancel: 'Keep it' },
      confirmProps: { color: STATUS_COLOR.error },
      onConfirm: () => remove(review),
    });

  let body;
  if (reviews.isPending) {
    body = (
      <BakeryLoader name="Loading your reviews" />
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
    body = (
      <Stack gap="sm">
        <Text size="sm" role="status">
          {shownCount} of {REVIEWS_SHOWN_MAX} shown on your storefront
          {shownCount >= REVIEWS_SHOWN_MAX ? '. Hide one to show another.' : '.'}
        </Text>
        {list.map((review) => (
          <ReviewCard
            key={review.reviewId}
            review={review}
            full={shownCount >= REVIEWS_SHOWN_MAX}
            onShow={(shown) => show(review, shown)}
            onDelete={() => confirmDelete(review)}
          />
        ))}
      </Stack>
    );
  }
  return (
    <EditPage back={<BackToMore />} title="Reviews" description="What customers say about you, best stars first. Pick up to 6 to show on your storefront.">
      <Stack gap="lg">
        <ReviewsSwitch shopId={shopId} />
        {body}
      </Stack>
    </EditPage>
  );
}
