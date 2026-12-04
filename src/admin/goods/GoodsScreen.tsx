/** The Goods tab: everything the shop sells, with search and filters (plan Section 7, P3-T01). */
import { useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Group,
  Paper,
  NativeSelect,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Tooltip,
  TextInput,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconArrowsSort, IconChecks, IconPlus, IconRefresh, IconSearch, IconStar, IconStarFilled } from '@tabler/icons-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { DrivePhoto } from '../../components/DrivePhoto';
import { useOnline } from '../../components/OfflineBanner';
import { formatCents } from '../../components/formatMoney';
import type { GoodRecord, GoodStatus } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { useIsWideScreen } from '../shell/useIsWideScreen';
import { filterGoods, priceText, type GoodsFilter } from './goodForm';
import { setGoodFeatured, storeGoods, useGoods } from './goodsApi';
import { ReorderGoods } from './ReorderGoods';
import { GOODS_STATUS_LABELS, GOODS_STATUS_TITLES, GOODS_STATUS_VIEWS, readGoodsStatus, type GoodsStatusView } from './goodsViewParam';
import { PHOTO_WIDTH, photoAtWidth } from '../../logic/drive';
import { BakeryLoader } from '../../components/BakeryLoader';
import classes from './GoodsScreen.module.css';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere' } as const;

const STATUS_BADGE: Record<GoodStatus, { color?: string; variant: 'light' | 'outline' }> = {
  Active: { variant: 'light' },
  Hidden: { color: STATUS_COLOR.warning, variant: 'outline' },
  Archived: { color: 'neutral', variant: 'outline' },
};

function FeatureStar({ shopId, good }: { shopId: string; good: GoodRecord }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const feature = useMutation({
    mutationFn: () => setGoodFeatured(shopId, good.goodId, !good.featured),
    onSuccess: (result) => storeGoods(queryClient, shopId, result),
    onError: (error) =>
      notifications.show({ color: STATUS_COLOR.error, message: error instanceof ApiError ? error.message : friendlyError(error) }),
  });
  const hint = good.featured ? 'In Featured items on your storefront. Tap to take it out.' : 'Add to Featured items on your storefront';
  return (
    <Tooltip label={hint} position="left" multiline w={220}>
      <ActionIcon
        variant="default"
        size={44}
        aria-label={`Feature ${good.name}`}
        aria-pressed={good.featured}
        loading={feature.isPending}
        disabled={!online}
        onClick={() => feature.mutate()}
        pos="absolute"
        bottom={8}
        right={8}
      >
        {good.featured ? <IconStarFilled aria-hidden size={20} /> : <IconStar aria-hidden size={20} />}
      </ActionIcon>
    </Tooltip>
  );
}

function GoodCard({ shopId, good, category }: { shopId: string; good: GoodRecord; category: string }) {
  return (
    <Box pos="relative">
      <Card withBorder h="100%" pb={60} component={Link} to={`/admin/goods/${encodeURIComponent(good.goodId)}`} aria-label={good.name}>
        <GoodSummary good={good} category={category} />
      </Card>
      <FeatureStar shopId={shopId} good={good} />
    </Box>
  );
}

/** While selecting, the whole card is the checkbox's label, so a tap anywhere picks it (GOODS-BULK-01). */
function SelectableCard({ good, category, checked, onToggle }: { good: GoodRecord; category: string; checked: boolean; onToggle: () => void }) {
  return (
    <Card withBorder h="100%" pb={60} component="label" pos="relative" style={{ cursor: 'pointer' }}>
      <GoodSummary good={good} category={category} />
      <Checkbox
        size="md"
        aria-label={`Select ${good.name}`}
        checked={checked}
        onChange={onToggle}
        pos="absolute"
        bottom={18}
        right={18}
      />
    </Card>
  );
}

function GoodSummary({ good, category }: { good: GoodRecord; category: string }) {
  const badge = STATUS_BADGE[good.status];
  return (
    <>
      {good.imageUrl && (
        <Card.Section>
          <DrivePhoto src={photoAtWidth(good.imageUrl, PHOTO_WIDTH.card)} alt="" h={140} fit="cover" loading="lazy" />
        </Card.Section>
      )}
      <Stack gap={4} mt={good.imageUrl ? 'sm' : 0}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Text fw={600} style={wrap}>
            {good.name}
          </Text>
          <Badge color={badge.color} variant={badge.variant} style={{ flexShrink: 0 }}>
            {good.status}
          </Badge>
        </Group>
        <Text size="sm">{priceText(good, formatCents)}</Text>
        {good.featured && (
          <Text size="sm" fw={600}>
            Featured
          </Text>
        )}
        {category && (
          <Text size="sm" c="dimmed" style={wrap}>
            {category}
          </Text>
        )}
        {!good.sellable && (
          <Text size="sm" c="dimmed">
            Not for sale
          </Text>
        )}
      </Stack>
    </>
  );
}

export function GoodsScreen() {
  const { shopId } = useAdminContext();
  const goods = useGoods(shopId);
  const isWide = useIsWideScreen();
  // The status list lives in the address, so the side navigation on wide screens can pick it too (D-043).
  const [searchParams, setSearchParams] = useSearchParams();
  const status = readGoodsStatus(searchParams);
  const setStatus = (next: GoodsStatusView) => setSearchParams(next === 'all' ? {} : { status: next.toLowerCase() }, { replace: true });
  const [rest, setRest] = useState<Omit<GoodsFilter, 'status'>>({ search: '', categoryId: '', sellableOnly: false });
  const filter: GoodsFilter = { ...rest, status };
  const change = (changes: Partial<Omit<GoodsFilter, 'status'>>) => setRest((current) => ({ ...current, ...changes }));
  const [reordering, setReordering] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const navigate = useNavigate();
  const toggle = (goodId: string) =>
    setSelected((current) => (current.includes(goodId) ? current.filter((id) => id !== goodId) : [...current, goodId]));
  const stopSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };
  let shownIds: string[] = [];

  let body;
  if (goods.isPending) {
    body = (
      <BakeryLoader name="Loading goods" />
    );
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
  } else if (goods.data.goods.length === 0) {
    body = (
      <Stack gap="sm" align="flex-start">
        <Text c="dimmed">No goods yet. Add the first thing you bake and sell.</Text>
        <Button component={Link} to="/admin/goods/new" variant="light">
          Add a good
        </Button>
      </Stack>
    );
  } else {
    const categoryName = new Map(goods.data.categories.map((category) => [category.categoryId, category.name]));
    const shown = filterGoods(goods.data.goods, filter);
    shownIds = shown.map((good) => good.goodId);
    body = shown.length === 0 ? (
      <Text c="dimmed">No goods match these filters.</Text>
    ) : (
      <SimpleGrid cols={{ base: 1, xs: 2, lg: 3 }} spacing="sm">
        {shown.map((good) =>
          selecting ? (
            <SelectableCard
              key={good.goodId}
              good={good}
              category={categoryName.get(good.categoryId) ?? ''}
              checked={selected.includes(good.goodId)}
              onToggle={() => toggle(good.goodId)}
            />
          ) : (
            <GoodCard key={good.goodId} shopId={shopId} good={good} category={categoryName.get(good.categoryId) ?? ''} />
          ),
        )}
      </SimpleGrid>
    );
  }

  if (reordering && goods.data) {
    return (
      <Stack gap="md">
        <Title order={1}>Storefront order</Title>
        <ReorderGoods shopId={shopId} goods={goods.data.goods} onDone={() => setReordering(false)} />
      </Stack>
    );
  }

  const categories = goods.data?.categories ?? [];
  return (
    <Stack gap="section">
      <Stack gap="md">
        <Group justify="space-between">
          <Title order={1}>{isWide ? GOODS_STATUS_TITLES[status] : 'Goods'}</Title>
          <Group gap="xs">
            {goods.data && goods.data.goods.length > 0 && !selecting && (
              <Button variant="light" leftSection={<IconChecks aria-hidden size={18} />} onClick={() => setSelecting(true)}>
                Select
              </Button>
            )}
            {goods.data && goods.data.goods.length > 1 && (
              <Button variant="light" leftSection={<IconArrowsSort aria-hidden size={18} />} onClick={() => setReordering(true)}>
                Reorder
              </Button>
            )}
            <Button component={Link} to="/admin/goods/new" leftSection={<IconPlus aria-hidden size={18} />}>
              Add a good
            </Button>
            <ActionIcon variant="subtle" size={44} aria-label="Refresh goods" loading={goods.isFetching} onClick={() => void goods.refetch()}>
              <IconRefresh aria-hidden size={22} />
            </ActionIcon>
          </Group>
        </Group>
        <TextInput
          type="search"
          label="Search goods"
          placeholder="Name, description or allergen"
          leftSection={<IconSearch aria-hidden size={18} />}
          value={filter.search}
          maxLength={100}
          onChange={(event) => change({ search: event.currentTarget.value })}
        />
        {!isWide && (
          <SegmentedControl
            fullWidth
            aria-label="Status"
            data={GOODS_STATUS_VIEWS.map((view) => ({ value: view, label: GOODS_STATUS_LABELS[view] }))}
            value={status}
            onChange={(value) => setStatus(value as GoodsStatusView)}
          />
        )}
        {categories.length > 0 && (
          <NativeSelect
            label="Category"
            data={[{ value: '', label: 'All categories' }, ...categories.map((category) => ({ value: category.categoryId, label: category.name }))]}
            value={filter.categoryId}
            onChange={(event) => change({ categoryId: event.currentTarget.value })}
          />
        )}
        <Switch
          label="Only goods for sale"
          checked={filter.sellableOnly}
          onChange={(event) => change({ sellableOnly: event.currentTarget.checked })}
        />
      </Stack>
      {body}
      {selecting && (
        <Paper withBorder p="sm" className={classes.selectBar} role="region" aria-label="Selected goods">
          <Group justify="space-between" gap="xs">
            <Text fw={600} aria-live="polite">
              {selected.length} selected
            </Text>
            <Group gap="xs">
              <Button
                variant="subtle"
                size="compact-sm"
                onClick={() => setSelected((current) => [...new Set([...current, ...shownIds])])}
              >
                Select all shown
              </Button>
              <Button variant="subtle" size="compact-sm" disabled={selected.length === 0} onClick={() => setSelected([])}>
                Clear
              </Button>
              <Button variant="default" size="compact-sm" onClick={stopSelecting}>
                Cancel
              </Button>
              <Button disabled={selected.length === 0} onClick={() => void navigate('/admin/goods/bulk', { state: { goodIds: selected } })}>
                Edit selected
              </Button>
            </Group>
          </Group>
        </Paper>
      )}
    </Stack>
  );
}
