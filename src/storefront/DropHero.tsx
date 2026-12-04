/**
 * An open drop leads the storefront (DR-01, K14) in the same layout as the shop's own hero (SF-R08): the drop's name
 * as the page's H1, its message, its dates as quick facts, a button down to its goods, and the drop photo (or the
 * shop's cover) beside the words. The dates come from the drop itself, so they are always right (K10).
 */
import { Button, Group, Text, Title } from '@mantine/core';
import { IconClock, IconMapPin, IconShoppingBag } from '@tabler/icons-react';
import { longDate } from '../components/dates/formatDate';
import type { HeroLogoShape, PublicDrop } from '../logic/storefrontContracts';
import { jumpTo } from './StoreHeader';
import classes from './Storefront.module.css';
import { HeroArc } from './decor';
import { shownHeroIcons, type HeroIcons } from '../logic/heroIcons';

/** One line about a drop's dates, for the upcoming drop's section. */
export function dropDates(drop: PublicDrop): string {
  return drop.state === 'open'
    ? `Order by ${longDate(drop.closesOn)} · Pickup ${longDate(drop.pickupDate)}`
    : `Orders open ${longDate(drop.opensOn)} · Pickup ${longDate(drop.pickupDate)}`;
}

/** The short line in the top strip while a drop is showing, when the baker has no News of her own. */
export function dropNews(drop: PublicDrop): string {
  return drop.state === 'open'
    ? `${drop.name} is open · Order by ${longDate(drop.closesOn)}`
    : `${drop.name} · Orders open ${longDate(drop.opensOn)}`;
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
}: {
  drop: PublicDrop;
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
  const facts = [
    { key: 'order', icon: IconClock, text: `Order by ${longDate(drop.closesOn)}` },
    { key: 'pickup', icon: IconShoppingBag, text: `Pickup ${longDate(drop.pickupDate)}` },
    ...(location ? [{ key: 'location', icon: IconMapPin, text: location }] : []),
  ];
  return (
    <section className={classes.hero} aria-labelledby="drop-hero-title">
      <div className={classes.inner}>
        <div className={classes.heroGrid} data-photo={photo ? '' : undefined}>
          <div className={classes.heroWords}>
            <HeroArc size="narrow" icons={heroIcons} />
            <Text className={`${classes.eyebrow} ${classes.eyebrowAccent}`}>Now taking orders</Text>
            <Title order={1} id="drop-hero-title" className={`${classes.display} ${classes.heroTitle}`}>
              {drop.name}
            </Title>
            {drop.message && <Text className={`${classes.lead} ${classes.heroText}`}>{drop.message}</Text>}
            <Group gap="sm" mt="xs">
              <Button size="lg" onClick={() => jumpTo(menuId)}>
                Shop the drop
              </Button>
              {aboutId && (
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
