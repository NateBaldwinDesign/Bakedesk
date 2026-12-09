import { Badge, useComputedColorScheme } from '@mantine/core';
import { NAVIGATION_BADGE_COLORS } from '../theme/generated/defaultTheme';

interface NavigationBadgeProps {
  count: number;
  label: string;
  size: 'xs' | 'sm';
  className?: string;
}

export function NavigationBadge({ count, label, size, className }: NavigationBadgeProps) {
  const scheme = useComputedColorScheme('light');
  return (
    <Badge
      size={size}
      circle
      variant="filled"
      className={className}
      aria-label={label}
      styles={{ root: NAVIGATION_BADGE_COLORS[scheme] }}
    >
      {count}
    </Badge>
  );
}
