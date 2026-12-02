/**
 * "Write a review" (SF-R10, D-116): stars, a name and a few words. Loaded only when the customer opens it, so it
 * costs the storefront's first load nothing. The review shows on the page only after the baker picks it.
 */
import { useState } from 'react';
import { Alert, Button, Group, Input, Modal, Rating, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { useMutation } from '@tanstack/react-query';
import { ApiError, callShop } from '../api/client';
import { DEFAULT_STARS, REVIEW_MAX, REVIEW_NAME_MAX, reviewSubmitDataSchema, reviewSubmitPayload } from '../logic/reviewContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import classes from './Storefront.module.css';

function customerMessage(failure: unknown): string {
  if (!(failure instanceof ApiError)) return 'Something went wrong. Please try again.';
  return ['NETWORK', 'SERVER', 'BAD_RESPONSE'].includes(failure.code) ? failure.friendly : failure.message;
}

function ReviewFields({ shopId, onClose }: { shopId: string; onClose: () => void }) {
  const { online } = useNetwork();
  const [startedAt] = useState(() => Date.now());
  const [stars, setStars] = useState(DEFAULT_STARS);
  const [values, setValues] = useState({ name: '', review: '', website: '' });
  const [problem, setProblem] = useState<string | null>(null);
  const set = (changes: Partial<typeof values>) => setValues((current) => ({ ...current, ...changes }));

  const send = useMutation({
    mutationFn: async (payload: unknown) => (await callShop(shopId, 'review.submit', { schema: reviewSubmitDataSchema, payload })).data,
    onError: (failure) => setProblem(customerMessage(failure)),
  });

  if (send.isSuccess) {
    return (
      <Stack gap="lg">
        <Alert color={STATUS_COLOR.success} title="Thank you!" role="status">
          Your review is on its way to the baker.
        </Alert>
        <Button onClick={onClose}>Done</Button>
      </Stack>
    );
  }

  const submit = () => {
    setProblem(null);
    const parsed = reviewSubmitPayload.safeParse({ stars, ...values, elapsedMs: Date.now() - startedAt });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? 'Please check the form.');
      return;
    }
    send.mutate(parsed.data);
  };

  return (
    <Stack gap="md">
      <Text>Tell others about your bake. Reviews show here after the baker picks them.</Text>
      <Input.Wrapper label="Your stars" id="review-stars">
        <Rating
          id="review-stars"
          value={stars}
          onChange={setStars}
          size="xl"
          className={classes.ratingInput}
          getSymbolLabel={(value) => `${value} of 5 stars`}
        />
      </Input.Wrapper>
      <TextInput label="Your name" required autoComplete="name" maxLength={REVIEW_NAME_MAX} value={values.name} onChange={(event) => set({ name: event.currentTarget.value })} />
      <Textarea
        label="Your review"
        required
        autosize
        minRows={3}
        maxLength={REVIEW_MAX}
        value={values.review}
        onChange={(event) => set({ review: event.currentTarget.value })}
      />
      <div className={classes.honeypot} aria-hidden="true">
        <TextInput label="Website" tabIndex={-1} autoComplete="off" value={values.website} onChange={(event) => set({ website: event.currentTarget.value })} />
      </div>
      {problem && (
        <Alert color={STATUS_COLOR.error} title="Please check this" role="alert">
          {problem}
        </Alert>
      )}
      {!online && (
        <Alert color={STATUS_COLOR.warning} title="You’re offline" role="status">
          Connect to the internet to send your review. Everything you typed is kept.
        </Alert>
      )}
      <Group justify="flex-end">
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={submit} loading={send.isPending} disabled={!online}>
          Send review
        </Button>
      </Group>
      <Text size="xs" c="dimmed">
        Your name and review are kept in the baker’s own Google account and may show on this page.
      </Text>
    </Stack>
  );
}

export function ReviewForm({ shopId, opened, onClose }: { shopId: string; opened: boolean; onClose: () => void }) {
  return (
    <Modal opened={opened} onClose={onClose} title="Write a review" centered>
      <ReviewFields shopId={shopId} onClose={onClose} />
    </Modal>
  );
}
