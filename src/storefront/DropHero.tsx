/**
 * The drop hero at the top of the storefront (DR-01). An open drop gets its name, dates, message and a button down to
 * its goods; an upcoming drop gets a teaser. The dates line is built from the drop itself, so it is always right (K10).
 */
import { Button, Stack, Text, Title } from '@mantine/core';
import { longDate } from '../components/dates/formatDate';
import type { PublicDrop } from '../logic/storefrontContracts';
import { jumpTo } from './StoreHeader';
import heroClasses from './DropHero.module.css';
import classes from './Storefront.module.css';

export function dropDates(drop: PublicDrop): string {
  return drop.state === 'open'
    ? `Order by ${longDate(drop.closesOn)} · Pickup ${longDate(drop.pickupDate)}`
    : `Orders open ${longDate(drop.opensOn)} · Pickup ${longDate(drop.pickupDate)}`;
}

/** `target` is the id of the section the button scrolls to: the drop's goods. */
export function DropHero({ drop, target }: { drop: PublicDrop; target: string }) {
  const open = drop.state === 'open';
  return (
    <section className={heroClasses.hero} data-photo={drop.photoUrl ? '' : undefined} aria-label={drop.name}>
      {drop.photoUrl && <img src={drop.photoUrl} alt="" className={heroClasses.photo} />}
      <div className={heroClasses.content}>
        <div className={classes.inner}>
          <Stack gap="sm" className={heroClasses.words}>
            <Text fw={600} tt="uppercase" size="sm">
              {open ? 'Now taking orders' : 'Coming soon'}
            </Text>
            <Title order={2} fz={{ base: 'h1', sm: '2.75rem' }}>
              {drop.name}
            </Title>
            <Text fw={600}>{dropDates(drop)}</Text>
            {drop.message && <Text>{drop.message}</Text>}
            <Button size="lg" className={heroClasses.button} onClick={() => jumpTo(target)} w="fit-content" mt="xs">
              {open ? 'Shop the drop' : 'See what’s coming'}
            </Button>
          </Stack>
        </div>
      </div>
    </section>
  );
}
