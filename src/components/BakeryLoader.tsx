import { useEffect, useState } from 'react';
import { Stack, Text } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { IconBread, IconCake, IconCarrot, IconEgg, IconWheat } from '@tabler/icons-react';
import classes from './BakeryLoader.module.css';

export const BAKERY_ICONS = [IconCarrot, IconWheat, IconEgg, IconBread, IconCake] as const;
export const BAKERY_ICON_MS = 700;

/** The admin's start-up screen when this device has nothing saved yet: ingredients turning into baked goods. */
export default function BakeryLoader() {
  const still = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => setStep((current) => (current + 1) % BAKERY_ICONS.length), BAKERY_ICON_MS);
    return () => clearInterval(timer);
  }, [still]);

  const Icon = BAKERY_ICONS[step];
  return (
    <div className={classes.screen} role="status">
      <Stack align="center" gap="md">
        <span key={step} className={classes.icon} data-step={step}>
          <Icon aria-hidden size={64} stroke={1.5} />
        </span>
        <Text fw={600}>Getting your shop ready…</Text>
      </Stack>
    </div>
  );
}
