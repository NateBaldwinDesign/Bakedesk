import { ActionIcon, Group, useComputedColorScheme, useMantineColorScheme } from '@mantine/core';
import { IconContrast, IconMoon } from '@tabler/icons-react';
import { useHighContrast } from '../theme/contrast';

/** On/off buttons are tinted while on; `aria-pressed` tells screen readers the same. */
const toggleVariant = (on: boolean) => (on ? 'light' : 'subtle');

/** The header's Dark mode and High contrast switches. Each choice is saved on this device only. */
export function DisplayToggles() {
  const { setColorScheme } = useMantineColorScheme();
  const dark = useComputedColorScheme('light') === 'dark';
  const [highContrast, setHighContrast] = useHighContrast();

  return (
    <Group gap={4} wrap="nowrap" flex="none">
      <ActionIcon
        variant={toggleVariant(dark)}
        aria-label="Dark mode"
        aria-pressed={dark}
        onClick={() => setColorScheme(dark ? 'light' : 'dark')}
      >
        <IconMoon size={20} />
      </ActionIcon>
      <ActionIcon
        variant={toggleVariant(highContrast)}
        aria-label="High contrast"
        aria-pressed={highContrast}
        onClick={() => setHighContrast(!highContrast)}
      >
        <IconContrast size={20} />
      </ActionIcon>
    </Group>
  );
}
