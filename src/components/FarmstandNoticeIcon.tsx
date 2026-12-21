/** The icon for a farmstand closed notice (FS-NOTICE-01), used by the admin and the storefront. */
import {
  IconAlertTriangle,
  IconCalendarEvent,
  IconCloud,
  IconCloudRain,
  IconCloudStorm,
  IconHeart,
  IconHome,
  IconLuggage,
  IconMoodSick,
  IconSnowflake,
  IconTemperatureSun,
  IconTool,
  IconWind,
  type Icon,
} from '@tabler/icons-react';
import type { NoticeIcon } from '../logic/farmstandStatus';

const ICONS: Record<NoticeIcon, Icon> = {
  wind: IconWind,
  rain: IconCloudRain,
  storm: IconCloudStorm,
  snow: IconSnowflake,
  weather: IconCloud,
  event: IconCalendarEvent,
  away: IconLuggage,
  heat: IconTemperatureSun,
  sick: IconMoodSick,
  home: IconHome,
  tools: IconTool,
  heart: IconHeart,
  alert: IconAlertTriangle,
};

/** The names of the icons the baker can pick for an Other notice. */
export const OTHER_ICON_LABEL: Partial<Record<NoticeIcon, string>> = {
  alert: 'Warning',
  heat: 'Heat',
  sick: 'Sick',
  home: 'Home',
  tools: 'Repairs',
  heart: 'Heart',
  event: 'Event',
  away: 'Away',
  weather: 'Weather',
};

export function FarmstandNoticeIcon({ icon, size = 22, className }: { icon: NoticeIcon; size?: number; className?: string }) {
  const Glyph = ICONS[icon];
  return <Glyph size={size} stroke={1.75} aria-hidden="true" className={className} />;
}
