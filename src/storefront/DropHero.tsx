/**
 * An open drop leads the storefront (DR-01, K14) in the same layout as the shop's own hero (SF-R08): the drop's name
 * as the page's H1, its message, its dates as quick facts, a button down to its goods, and the drop photo (or the
 * shop's cover) beside the words. The dates come from the drop itself, so they are always right (K10). An ended drop's
 * page (SITE-02) keeps the same hero: it says the drop has ended and points to the shop instead of the drop's goods.
 */
import { Badge, Button, Group, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import { IconClock, IconMapPin, IconShoppingBag, IconTruckDelivery } from '@tabler/icons-react';
import { longDate } from '../components/dates/formatDate';
import type { HeroLogoShape, PastDrop, PublicDrop } from '../logic/storefrontContracts';
import { pickupTimeText } from '../logic/pickupTimes';
import { formatCents } from '../components/formatMoney';
import { jumpTo } from './StoreHeader';
import classes from './Storefront.module.css';
import { HeroArc } from './decor';
import { shownHeroIcons, type HeroIcons } from '../logic/heroIcons';

/** The pickup day, with its time when the baker set one (DROP-PICKUP-01). */
function pickupWords(drop: PublicDrop | PastDrop): string {
  const time = pickupTimeText(drop);
  return `Pickup ${longDate(drop.pickupDate)}${time && `, ${time}`}`;
}

/** Whether the drop delivers (DELIVERY-01), or blank when it's pickup only. */
export function deliveryWords(drop: PublicDrop): string {
  if (!drop.delivery) return '';
  const { fee, full, from, until } = drop.delivery;
  if (full) return 'Delivery is full · Pickup still available';
  const time = pickupTimeText({ pickupFrom: from, pickupUntil: until });
  return ['Delivery available in certain areas', fee > 0 ? formatCents(fee) : 'Free', ...(time ? [time] : [])].join(' · ');
}

/** One line about a drop's dates, for the upcoming drop's section. */
export function dropDates(drop: PublicDrop): string {
  const pickup = pickupWords(drop);
  return drop.state === 'open'
    ? `Order by ${longDate(drop.closesOn)} · ${pickup}`
    : `Orders open ${longDate(drop.opensOn)} · ${pickup}`;
}

export function DropHero({
  drop,
  coverUrl,
  menuId,
  aboutId,
  location = '',
  shopHeroIcons,
  logoUrl = '',
  heroLogoShape = null,
  current,
}: {
  drop: PublicDrop | PastDrop;
  /** On an ended drop's page, the drop on now, if any, so the hero can link to it. */
  current?: PublicDrop;
  /** The shop's town, blank when the baker doesn't show it. */
  location?: string;
  /** The shop's cover, shown when the drop has no photo of its own. */
  coverUrl: string;
  /** Section ids the buttons jump to; `aboutId` is left out when the shop has no story. */
  menuId: string;
  aboutId?: string;
  /** The shop's own hero icons, used when the drop has none of its own. */
  shopHeroIcons?: HeroIcons | null;
  /** The shop logo and its shape, shown on the photo when the baker turned on the logo for her cover photo. */
  logoUrl?: string;
  heroLogoShape?: HeroLogoShape | null;
}) {
  const heroIcons = shownHeroIcons(drop.heroIcons, shopHeroIcons);
  const photo = drop.photoUrl || coverUrl;
  const logoShape = photo && logoUrl ? heroLogoShape : null;
  const ended = drop.state === 'closed';
  const delivery = drop.state === 'closed' ? '' : deliveryWords(drop);
  const facts = [
    ...(ended ? [] : [{ key: 'order', icon: IconClock, text: `Order by ${longDate(drop.closesOn)}` }]),
    { key: 'pickup', icon: IconShoppingBag, text: ended ? `Pickup was ${longDate(drop.pickupDate)}` : pickupWords(drop) },
    ...(delivery ? [{ key: 'delivery', icon: IconTruckDelivery, text: delivery }] : []),
    ...(location ? [{ key: 'location', icon: IconMapPin, text: location }] : []),
  ];
  return (
    <section className={classes.hero} aria-labelledby="drop-hero-title">
      <div className={classes.inner}>
        <div className={classes.heroGrid} data-photo={photo ? '' : undefined}>
          <div className={classes.heroWords}>
            <HeroArc size="narrow" icons={heroIcons} />
            <Badge size="lg" variant="light" className={classes.heroBadge}>
              {ended ? 'This drop has ended' : 'Now taking orders'}
            </Badge>
            <Title order={1} id="drop-hero-title" className={`${classes.display} ${classes.heroTitle}`}>
              {drop.name}
            </Title>
            {ended ? (
              <Text className={`${classes.lead} ${classes.heroText}`}>Thank you to everyone who ordered! Here’s what was in this drop.</Text>
            ) : (
              drop.message && <Text className={`${classes.lead} ${classes.heroText}`}>{drop.message}</Text>
            )}
            <Group gap="sm" mt="xs">
              {ended ? (
                <>
                  {current?.slug && (
                    <Button size="lg" component={Link} to={`/drops/${current.slug}`}>
                      See {current.name}
                    </Button>
                  )}
                  <Button size="lg" component={Link} to="/" variant={current?.slug ? 'outline' : 'filled'}>
                    Go to the shop
                  </Button>
                </>
              ) : (
                <Button size="lg" onClick={() => jumpTo(menuId)}>
                  Shop the drop
                </Button>
              )}
              {!ended && aboutId && (
                <Button size="lg" variant="outline" onClick={() => jumpTo(aboutId)}>
                  Our story
                </Button>
              )}
            </Group>
            <ul className={classes.facts} aria-label="Good to know">
              {facts.map(({ key, icon: Icon, text }) => (
                <li key={key} className={classes.fact}>
                  <Icon size={18} stroke={1.75} aria-hidden="true" className={classes.factIcon} />
                  {text}
                </li>
              ))}
            </ul>
          </div>
          {photo && (
            <div className={classes.heroPhoto} data-logo={logoShape ? '' : undefined}>
              <img src={photo} alt="" />
              {logoShape && (
                <div className={classes.heroLogo} data-hero-logo={logoShape}>
                  <img src={logoUrl} alt="" />
                </div>
              )}
            </div>
          )}
        </div>
        <HeroArc size="wide" icons={heroIcons} />
      </div>
    </section>
  );
}
