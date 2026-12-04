import { useEffect, useState } from 'react';
import { useReducedMotion } from '@mantine/hooks';
import { IconBread, IconCake, IconCarrot, IconEgg, IconWheat } from '@tabler/icons-react';
import { IconChicken } from './icons/IconChicken';

/** Ingredients turning into baked goods, starting with the hen, shared by the page loader and the small loader (D-117, D-123, D-148). */
export const BAKERY_ICONS = [IconChicken, IconCarrot, IconWheat, IconEgg, IconBread, IconCake] as const;
export const BAKERY_ICON_MS = 700;

/** Which icon to show now. Stays on the first one when the phone asks for reduced motion. */
export function useBakeryStep(): number {
  const still = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => setStep((current) => (current + 1) % BAKERY_ICONS.length), BAKERY_ICON_MS);
    return () => clearInterval(timer);
  }, [still]);

  return step;
}
