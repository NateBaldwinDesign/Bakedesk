import { useEffect, useState } from 'react';
import { Stack, Text } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { BAKERY_ICONS, useBakeryStep } from './bakeryIcons';
import classes from './BakeryLoader.module.css';

export { BAKERY_ICON_MS, BAKERY_ICONS } from './bakeryIcons';

/**
 * The loader for a whole page or screen: ingredients turning into baked goods (D-117, D-123).
 * `fullScreen` covers everything (first loads, customer pages); otherwise it fills the page area under the admin's tabs.
 * Parts of an already open page keep using `Skeleton`.
 */
export default function BakeryLoader({
  label = 'Just a moment…',
  name,
  fullScreen = false,
  compact = false,
}: {
  label?: string;
  /** What screen readers hear, when it should say more than the label (for example "Loading orders"). */
  name?: string;
  fullScreen?: boolean;
  /** Fits inside a dialog instead of filling the page. */
  compact?: boolean;
}) {
  const step = useBakeryStep();
  const Icon = BAKERY_ICONS[step];
  return (
    <div className={classes.screen} data-full={fullScreen ? '' : undefined} data-compact={compact ? '' : undefined} role="status" aria-busy="true" aria-label={name}>
      <Stack align="center" gap="md" className={classes.content}>
        <span key={step} className={classes.icon} data-step={step}>
          <Icon aria-hidden size={64} stroke={1.5} />
        </span>
        <Text fw={600} ta="center">
          {label}
        </Text>
      </Stack>
    </div>
  );
}

export { BakeryLoader };

const STOREFRONT_MESSAGES = ['Feeding the chickens…', 'Gathering herbs…', 'Mixing the batter…', 'Warming up the oven…'] as const;

export function StorefrontLoader() {
  const still = useReducedMotion();
  const [message, setMessage] = useState(0);

  useEffect(() => {
    if (still) return;
    const timer = window.setInterval(() => setMessage((current) => (current + 1) % STOREFRONT_MESSAGES.length), 3000);
    return () => window.clearInterval(timer);
  }, [still]);

  return <BakeryLoader fullScreen label={STOREFRONT_MESSAGES[message]} name="Loading the shop" />;
}
