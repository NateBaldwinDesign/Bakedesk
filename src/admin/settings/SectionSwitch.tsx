import { Stack, Switch, Text, Title } from '@mantine/core';
import { useInstantSettings, useShopSettings } from './settingsApi';

/**
 * The storefront sections the baker can show or hide (VIS-01, D-158), in storefront order. Each Settings key is the
 * same one the section's own page edits, so both places always agree. Hero and footer always show.
 */
export const SECTION_SWITCHES = [
  { key: 'section_upcoming_drop_on', name: 'Coming soon drop', help: 'An upcoming drop, before it opens. An open drop always shows.' },
  { key: 'section_featured_on', name: 'Featured items', help: '' },
  { key: 'section_menu_on', name: 'Menu', help: 'Your everyday menu. An open drop’s goods always show.' },
  { key: 'section_farmstand_on', name: 'Farmstand', help: 'The Farmstand section and the farmstand banner.' },
  { key: 'section_about_on', name: 'About', help: '' },
  { key: 'reviews_on', name: 'Reviews', help: 'Off also stops new reviews.' },
  { key: 'section_gallery_on', name: 'Gallery', help: '' },
  { key: 'section_policies_on', name: 'Policies', help: '' },
  { key: 'section_faq_on', name: 'FAQ', help: '' },
  { key: 'cta_on', name: 'Special request panel', help: '' },
] as const;

/** Storefront switches that aren't sections: the name is what the saved message calls it. */
const OTHER_SWITCHES = [{ key: 'ended_drop_pages_on', name: 'ended drop pages' }] as const;

export type SectionKey = (typeof SECTION_SWITCHES)[number]['key'] | (typeof OTHER_SWITCHES)[number]['key'];

/** Blank or missing counts as on, so existing shops look the same. */
export const sectionShown = (settings: Record<string, string>, key: SectionKey): boolean =>
  (settings[key] ?? '').trim().toUpperCase() !== 'FALSE';

const nameOf = (key: SectionKey): string => [...SECTION_SWITCHES, ...OTHER_SWITCHES].find((section) => section.key === key)?.name ?? key;

/** One section's Show on storefront switch. It saves at once, like the other instant switches (D-158). */
export function SectionSwitch({
  shopId,
  settingKey,
  label = 'Show on storefront',
  description,
}: {
  shopId: string;
  settingKey: SectionKey;
  label?: string;
  description?: string;
}) {
  const settings = useShopSettings(shopId);
  const saveSettings = useInstantSettings(shopId);
  if (!settings.data) return null;
  return (
    <Switch
      label={label}
      description={description || undefined}
      checked={sectionShown(settings.data.settings, settingKey)}
      onChange={(event) => {
        const on = event.currentTarget.checked;
        void saveSettings({ [settingKey]: on ? 'TRUE' : 'FALSE' }, `${on ? 'Show' : 'Hide'} ${nameOf(settingKey)} on storefront`);
      }}
    />
  );
}

/** Storefront content → Visible sections: every section's switch in one list. */
export function VisibleSections({ shopId }: { shopId: string }) {
  return (
    <Stack gap="sm" component="section" aria-label="Visible sections">
      <Title order={2} size="h4">
        Visible sections
      </Title>
      <Text size="sm" c="dimmed">
        Turn a section off to hide it on your storefront. Each section’s own page has the same switch. Your hero and
        footer always show.
      </Text>
      {SECTION_SWITCHES.map((section) => (
        <SectionSwitch key={section.key} shopId={shopId} settingKey={section.key} label={section.name} description={section.help} />
      ))}
    </Stack>
  );
}
