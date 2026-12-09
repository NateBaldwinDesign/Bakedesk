import type { ReactNode } from 'react';
import { Card, Group, Rating, Stack, Text } from '@mantine/core';
import { shortDate } from '../../components/dates/formatDate';
import type { Review } from '../../logic/reviewContracts';

const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;

export function ReviewCard({ review, children }: { review: Review; children: ReactNode }) {
  return (
    <Card aria-label={`Review from ${review.name}`}>
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>{review.name}</Text>
          <Rating value={review.stars} readOnly role="img" aria-label={`${review.stars} of 5 stars`} />
        </Group>
        <Text size="sm" c="dimmed">{shortDate(review.createdAt.slice(0, 10))}</Text>
        <Text style={wrap}>{review.review}</Text>
        {children}
      </Stack>
    </Card>
  );
}
