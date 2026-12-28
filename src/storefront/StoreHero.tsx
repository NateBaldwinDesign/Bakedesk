/**
 * The storefront's opening (SF-R01, D-098): the shop name as a small label over the tagline as the page's big H1,
 * the baker's short description, buttons to the menu and the shop's story, a few quick facts (each can be turned off,
 * SF-R06), and the cover photo beside the words. The baker can put the shop logo on the photo's bottom edge (HERO-LOGO-01).
 * An open drop shows its own hero instead (DR-01).
 */
import { Button, Group, Text, Title } from '@mantine/core';
import { IconClock, IconMapPin, IconShoppingBag, IconTruckDelivery } from '@tabler/icons-react';
import type { StorefrontData } from '../logic/storefrontContracts';
import { jumpTo } from './StoreHeader';
import classes from './Storefront.module.css';
import { HeroArc } from './decor';
import { shownHeroIcons } from '../logic/heroIcons';

interface Fact {
  key: string;
  icon: typeof IconClock;
  text: string;
}

/** What a customer most wants to know before scrolling. The pickup address stays off the hero: it is often the baker's home; the baker may add just her town. */
export function heroFacts(shop: StorefrontData['shop'], ordering: StorefrontData['ordering']): Fact[] {
  const days = ordering.rules.leadTimeDays;
  const facts: Fact[] = [];
  if (shop.showLeadTime && days > 0) facts.push({ key: 'lead', icon: IconClock, text: `Order ${days} ${days === 1 ? 'day' : 'days'} ahead` });
  if (shop.showHandoff) {
    facts.push(
      ordering.deliveryOn
        ? { key: 'handoff', icon: IconTruckDelivery, text: 'Pickup or delivery' }
        : { key: 'handoff', icon: IconShoppingBag, text: 'Pickup only' },
    );
  }
  if (shop.location) facts.push({ key: 'location', icon: IconMapPin, text: shop.location });
  return facts;
}

export function StoreHero({
  shop,
  ordering,
  menuId,
  aboutId,
  facts: factsOn = true,
}: {
  shop: StorefrontData['shop'];
  ordering: StorefrontData['ordering'];
  /** Section ids the buttons jump to; left out when that section is hidden. */
  menuId?: string;
  aboutId?: string;
  /** Off on the farmstand page, where the ordering facts don't apply (SITE-01). */
  facts?: boolean;
}) {
  const tagline = shop.tagline.trim();
  const heroText = shop.heroText.trim();
  const eyebrow = shop.heroEyebrow.trim() || (tagline ? shop.name : '');
  const facts = factsOn ? heroFacts(shop, ordering) : [];
  const heroIcons = shownHeroIcons(null, shop.heroIcons);
  const logoShape = shop.coverUrl && shop.logoUrl ? shop.heroLogoShape : null;
  return (
    <section className={classes.hero} aria-labelledby="store-hero-title">
      <div className={classes.inner}>
        <div className={classes.heroGrid} data-photo={shop.coverUrl ? '' : undefined}>
          <div className={classes.heroWords}>
            <HeroArc size="narrow" icons={heroIcons} />
            {eyebrow && <Text className={`${classes.eyebrow} ${classes.eyebrowAccent}`}>{eyebrow}</Text>}
            <Title order={1} id="store-hero-title" className={`${classes.display} ${classes.heroTitle}`}>
              {tagline || shop.name}
            </Title>
            {heroText && (
              <Text className={`${classes.lead} ${classes.heroText}`}>{heroText}</Text>
            )}
            {(menuId || aboutId) && (
              <Group gap="sm" mt="xs">
                {menuId && (
                  <Button size="lg" onClick={() => jumpTo(menuId)}>
                    See the menu
                  </Button>
                )}
                {aboutId && (
                  <Button size="lg" variant="outline" onClick={() => jumpTo(aboutId)}>
                    Our story
                  </Button>
                )}
              </Group>
            )}
            {facts.length > 0 && (
              <ul className={classes.facts} aria-label="Good to know">
                {facts.map(({ key, icon: Icon, text }) => (
                  <li key={key} className={classes.fact}>
                    <Icon size={18} stroke={1.75} aria-hidden="true" className={classes.factIcon} />
                    {text}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {shop.coverUrl && (
            <div className={classes.heroPhoto} data-logo={logoShape ? '' : undefined}>
              <img src={shop.coverUrl} alt="" />
              {logoShape && (
                <div className={classes.heroLogo} data-hero-logo={logoShape}>
                  <img src={shop.logoUrl} alt="" />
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
