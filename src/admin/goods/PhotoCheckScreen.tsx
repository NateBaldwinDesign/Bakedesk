import { APP_NAME } from '../../config';
/** Photo link test: shows each good's photo in both link styles so the baker can tell which one loads on the iPhone (spike P0-S5). */
import { useState } from 'react';
import { Alert, Badge, Button, Card, Group, Image, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { IconChevronLeft } from '@tabler/icons-react';
import { Link } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { DRIVE_FILE_ID, drivePhotoUrl, type PhotoLinkStyle } from '../../logic/drive';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { useGoods } from './goodsApi';
import { BakeryLoader } from '../../components/BakeryLoader';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const STYLE_NAMES: Record<PhotoLinkStyle, string> = { thumbnail: 'Style A', lh3: 'Style B' };
const MAX_GOODS = 3;

type LoadState = 'loading' | 'loaded' | 'failed';
const BADGE: Record<LoadState, { text: string; color: string }> = {
  loading: { text: 'Loading…', color: 'neutral' },
  loaded: { text: 'Loaded', color: STATUS_COLOR.success },
  failed: { text: 'Didn’t load', color: STATUS_COLOR.error },
};

function StyleSample({ fileId, style, name }: { fileId: string; style: PhotoLinkStyle; name: string }) {
  const [state, setState] = useState<LoadState>('loading');
  const badge = BADGE[state];
  return (
    <Stack gap={6}>
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm" fw={600}>
          {STYLE_NAMES[style]}
        </Text>
        <Badge color={badge.color} variant="light">
          {badge.text}
        </Badge>
      </Group>
      <Image
        src={drivePhotoUrl(fileId, style)}
        alt={`${name}, ${STYLE_NAMES[style]}`}
        h={140}
        fit="cover"
        radius="sm"
        onLoad={() => setState('loaded')}
        onError={() => setState('failed')}
      />
    </Stack>
  );
}

export function PhotoCheckScreen() {
  const { shopId } = useAdminContext();
  const goods = useGoods(shopId);
  const withPhotos = (goods.data?.goods ?? []).filter((good) => DRIVE_FILE_ID.test(good.imageFileId)).slice(0, MAX_GOODS);

  let body;
  if (goods.isPending) {
    body = <BakeryLoader name="Loading photos" />;
  } else if (goods.isError && !goods.data) {
    body = (
      <Alert color={STATUS_COLOR.error} title="Couldn’t load your goods">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">{errorText(goods.error)}</Text>
          <Button variant="light" onClick={() => void goods.refetch()}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  } else if (withPhotos.length === 0) {
    body = <Text>Add a photo to a good first, then come back here.</Text>;
  } else {
    body = withPhotos.map((good) => (
      <Card withBorder key={good.goodId}>
        <Stack gap="sm">
          <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
            {good.name}
          </Text>
          <SimpleGrid cols={2} spacing="sm">
            <StyleSample fileId={good.imageFileId} style="thumbnail" name={good.name} />
            <StyleSample fileId={good.imageFileId} style="lh3" name={good.name} />
          </SimpleGrid>
        </Stack>
      </Card>
    ));
  }

  return (
    <Stack gap="section">
      <Stack gap="md">
        <Button
          component={Link}
          to="/admin/goods"
          variant="subtle"
          leftSection={<IconChevronLeft aria-hidden size={20} />}
          mih={44}
          px="xs"
          style={{ alignSelf: 'flex-start' }}
        >
          Back to Goods
        </Button>
        <Title order={1}>Test photo links</Title>
        <Text size="sm">
          Open this page in the {APP_NAME} app on your Home Screen. Wait a few seconds, then tell us which style shows the photos:
          Style A, Style B, both or neither.
        </Text>
      </Stack>
      {body}
    </Stack>
  );
}
