import { useEffect, useState } from 'react';
import { useReducedMotion } from '@mantine/hooks';
import { IconBread, IconCake, IconCarrot, IconEgg, IconWheat } from '@tabler/icons-react';

/** Ingredients turning into baked goods, shared by the page loader and the small loader (D-117, D-123). */
export const BAKERY_ICONS = [IconCarrot, IconWheat, IconEgg, IconBread, IconCake] as const;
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
