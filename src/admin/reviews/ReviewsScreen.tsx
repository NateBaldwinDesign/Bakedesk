/** Inbox > Reviews: active reviews, best stars first; pick up to 6 for the storefront. */
import { Alert, Button, Group, Stack, Switch, Text } from '@mantine/core';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import { REVIEWS_SHOWN_MAX, type Review, type ReviewsListData } from '../../logic/reviewContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { InboxNav } from '../inbox/InboxNav';
import { SectionSwitch } from '../settings/SectionSwitch';
import { useAdminContext } from '../shell/AdminShell';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { reviewsKey, useReviewArchive, useReviews } from './reviewsApi';
import { BakeryLoader } from '../../components/BakeryLoader';
import { ReviewCard } from './ReviewCard';

function errorText(error: unknown): string {
  return error instanceof ApiError && error.code === 'NOT_FOUND'
    ? 'Update your shop script to the newest version to see reviews. The setup guide shows how.'
    : friendlyError(error);
}

function ReviewsSwitch({ shopId }: { shopId: string }) {
  return (
    <SectionSwitch shopId={shopId} settingKey="reviews_on" description="Off hides the Reviews section and stops new reviews." />
  );
}

export function ReviewsScreen() {
  const { shopId } = useAdminContext();
  const reviews = useReviews(shopId);
  const save = useInstantSave(shopId);
  const archive = useReviewArchive(shopId);
  const online = useOnline();
  const list = reviews.data?.reviews.filter((review) => !review.archived) ?? [];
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
  } else if (list.length === 0) {
    body = <Text c="dimmed">{reviews.data?.reviews.some((review) => review.archived)
      ? 'No active reviews. Find older reviews in Archived.'
      : 'No reviews yet. Customers can write one from the Reviews section of your storefront.'}</Text>;
  } else {
    const shownCount = list.filter((review) => review.shown).length;
    body = (
      <Stack gap="sm">
        <Text size="sm" role="status">
          {shownCount} of {REVIEWS_SHOWN_MAX} shown on your storefront
          {shownCount >= REVIEWS_SHOWN_MAX ? '. Hide one to show another.' : '.'}
        </Text>
        {list.map((review) => (
          <ReviewCard key={review.reviewId} review={review}>
            <Group justify="space-between" gap="sm">
              <Switch
                label="Show on storefront"
                checked={review.shown}
                disabled={shownCount >= REVIEWS_SHOWN_MAX && !review.shown}
                onChange={(event) => show(review, event.currentTarget.checked)}
              />
              <Button variant="subtle" size="compact-sm" disabled={!online} onClick={() => void archive(review, true)}>
                Archive
              </Button>
            </Group>
          </ReviewCard>
        ))}
      </Stack>
    );
  }
  return (
    <EditPage back={<InboxNav current="Reviews" />} title="Reviews" description="What customers say about you, best stars first. Pick up to 6 to show on your storefront.">
      <Stack gap="lg">
        <ReviewsSwitch shopId={shopId} />
        {body}
      </Stack>
    </EditPage>
  );
}
