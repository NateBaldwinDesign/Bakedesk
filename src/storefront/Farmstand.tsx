import { Badge, Box, Group, Stack, Text } from '@mantine/core';
import { IconBuildingStore, IconMapPin } from '@tabler/icons-react';
import {
  clockLabel,
  farmstandItemNote,
  NOTICE_REASON_LABEL,
  noticeClosedText,
  type FarmstandNote,
  type FarmstandNotice,
} from '../logic/farmstand';
import { FarmstandNoticeIcon } from '../components/FarmstandNoticeIcon';
import type { PublicFarmstand, StorefrontData } from '../logic/storefrontContracts';
import { GoodCard, useGoodLink } from './GoodCard';
import { iconKindOf } from './goodLabels';
import { filterMenu, goodsFilterOptions, menuSections, validGoodsFilter } from './menu';
import { useGoodsFilter } from './useGoodsFilter';
import { GoodsSearchFilters } from '../components/GoodsSearchFilters';
import classes from './Storefront.module.css';

const NOTE_TONE: Record<FarmstandNote['kind'], 'error' | 'warning' | 'info'> = {
  soldOut: 'error',
  comingSoon: 'info',
  count: 'warning',
};

/** Whether it is open, and until when by this device's clock. */
export function farmstandStatusText(open: boolean, openUntil: string): string {
  if (!open) return 'Closed right now. Come back soon!';
  const until = clockLabel(openUntil);
  return until ? `Open now until ${until}` : 'Open now';
}

/**
 * What's on the farmstand (FS-03, D-155): whether it's open, where to find it and its goods. Everything is bought in
 * person, first come, first served, so the cards open view-only details. Loaded after the page shows (it sits below the
 * menu), to keep the storefront's first load small.
 */
export default function FarmstandBody({
  farmstand,
  open,
  notice = null,
  categories,
  tags,
}: {
  farmstand: PublicFarmstand;
  open: boolean;
  /** A closed notice still running by this device's clock (FS-NOTICE-01). */
  notice?: FarmstandNotice | null;
  categories: StorefrontData['categories'];
  tags: StorefrontData['tags'];
}) {
  const goodLink = useGoodLink();
  const sections = menuSections(categories, farmstand.items.map((item) => item.good));
  const options = goodsFilterOptions(sections);
  const [filter, setFilter] = useGoodsFilter('farmstand');
  const active = validGoodsFilter(filter, options);
  const matchingIds = new Set(filterMenu(sections, active, tags).flatMap((section) => section.goods.map((good) => good.goodId)));
  const shown = farmstand.items.filter((item) => matchingIds.has(item.good.goodId));
  return (
    <>
      {notice ? (
        <Group gap="xs" wrap="nowrap" align="flex-start" className={classes.farmstandNotice} data-notice>
          <FarmstandNoticeIcon icon={notice.icon} className={classes.farmstandIcon} />
          <Stack gap={2} style={{ minWidth: 0 }}>
            <Text fw={600} className={classes.wrap}>
              {noticeClosedText(notice.until, new Date())}
              {notice.reason === 'other' ? '' : `: ${NOTICE_REASON_LABEL[notice.reason]}`}
            </Text>
            {notice.message && <Text className={classes.wrap}>{notice.message}</Text>}
          </Stack>
        </Group>
      ) : (
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <IconBuildingStore size={22} aria-hidden="true" className={classes.farmstandIcon} />
          <Text fw={600} className={classes.wrap}>
            {farmstandStatusText(open, farmstand.openUntil)}
          </Text>
        </Group>
      )}
      {farmstand.location && (
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <IconMapPin size={22} aria-hidden="true" className={classes.farmstandIcon} />
          <Text className={classes.wrap}>{farmstand.location}</Text>
        </Group>
      )}
      <GoodsSearchFilters section="Farmstand" value={active} onChange={setFilter} options={options} count={shown.length} />
      <Box className={classes.goodGrid} mt="xs">
        {shown.map((item) => {
          const note = farmstandItemNote(item);
          return (
            <GoodCard
              key={item.good.goodId}
              good={item.good}
              iconKind={iconKindOf(item.good, categories)}
              to={goodLink(item.good.goodId, undefined, true)}
              note={note && { label: note.label, tone: NOTE_TONE[note.kind] }}
              soldOut={note?.kind === 'soldOut'}
            >
              <Badge variant="light" className={classes.inPersonBadge}>
                Buy in person only
              </Badge>
            </GoodCard>
          );
        })}
      </Box>
    </>
  );
}
