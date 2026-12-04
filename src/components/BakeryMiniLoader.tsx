import type { HTMLAttributes, Ref } from 'react';
import { BAKERY_ICONS, useBakeryStep } from './bakeryIcons';
import classes from './BakeryMiniLoader.module.css';

/**
 * The bakery loader at button size. The theme makes it Mantine's default `Loader`, so buttons, icon buttons and
 * overlays show it instead of a spinner. Mantine sets its size and color through `--loader-size` and `--loader-color`.
 */
export function BakeryMiniLoader({ className, ref, ...others }: HTMLAttributes<HTMLSpanElement> & { ref?: Ref<HTMLSpanElement> }) {
  const step = useBakeryStep();
  const Icon = BAKERY_ICONS[step];
  return (
    <span ref={ref} className={className ? `${classes.root} ${className}` : classes.root} {...others}>
      <span key={step} className={classes.icon} data-step={step}>
        <Icon aria-hidden size="100%" stroke={1.75} />
      </span>
    </span>
  );
}
