import { Badge, Box, Group, Text } from '@mantine/core';
import { IconBuildingStore, IconMapPin } from '@tabler/icons-react';
import { clockLabel, farmstandItemNote, type FarmstandNote } from '../logic/farmstand';
import type { PublicFarmstand, StorefrontData } from '../logic/storefrontContracts';
import { GoodCard, useGoodLink } from './GoodCard';
import { iconKindOf } from './goodLabels';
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
  categories,
}: {
  farmstand: PublicFarmstand;
  open: boolean;
  categories: StorefrontData['categories'];
}) {
  const goodLink = useGoodLink();
  return (
    <>
      <Group gap="xs" wrap="nowrap" align="flex-start">
        <IconBuildingStore size={22} aria-hidden="true" className={classes.farmstandIcon} />
        <Text fw={600} className={classes.wrap}>
          {farmstandStatusText(open, farmstand.openUntil)}
        </Text>
      </Group>
      {farmstand.location && (
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <IconMapPin size={22} aria-hidden="true" className={classes.farmstandIcon} />
          <Text className={classes.wrap}>{farmstand.location}</Text>
        </Group>
      )}
      <Box className={classes.goodGrid} mt="xs">
        {farmstand.items.map((item) => {
          const note = farmstandItemNote(item);
          return (
            <GoodCard
              key={item.good.goodId}
              good={item.good}
              iconKind={iconKindOf(item.good, categories)}
              to={goodLink(item.good.goodId, undefined, true)}
              note={note && { label: note.label, tone: NOTE_TONE[note.kind] }}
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
