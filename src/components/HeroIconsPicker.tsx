import { NativeSelect, SimpleGrid, Stack, Text } from '@mantine/core';
import { HERO_ICON_NAMES, heroIconNameSchema, type HeroIcons } from '../logic/heroIcons';
import { HERO_ICON_GLYPHS, HERO_ICON_LABELS } from './heroIconGlyphs';

const SPOTS = ['Left', 'Middle', 'Right'] as const;
const OPTIONS = HERO_ICON_NAMES.map((name) => ({ value: name, label: HERO_ICON_LABELS[name] }));

/** Three choices for the faint icons in the arc behind the storefront hero, left to right (SF-HEROICONS-01). */
export function HeroIconsPicker({
  value,
  onChange,
  label = 'Hero icons',
  description,
}: {
  value: HeroIcons;
  onChange: (icons: HeroIcons) => void;
  label?: string;
  description?: string;
}) {
  return (
    <Stack gap="xs" role="group" aria-label={label}>
      <div>
        <Text size="sm" fw={500}>
          {label}
        </Text>
        {description && (
          <Text size="xs" c="dimmed">
            {description}
          </Text>
        )}
      </div>
      <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="sm">
        {SPOTS.map((spot, index) => {
          const Glyph = HERO_ICON_GLYPHS[value[index] ?? 'apple'];
          return (
            <NativeSelect
              key={spot}
              label={`${spot} icon`}
              data={OPTIONS}
              value={value[index]}
              leftSection={<Glyph size={20} stroke={1.5} aria-hidden />}
              onChange={(event) => {
                const picked = heroIconNameSchema.safeParse(event.currentTarget.value);
                if (!picked.success) return;
                const next: HeroIcons = [...value];
                next[index] = picked.data;
                onChange(next);
              }}
            />
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}
