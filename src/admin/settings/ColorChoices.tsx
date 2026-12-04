import { useMemo, useState } from 'react';
import { Alert, Button, ColorPicker, ColorSwatch, Group, SegmentedControl, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
// Imported only by lazy chunks (Appearance and the drop editor's Drop colors), so Chromagentic stays out of first loads (D-034, D-131).
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT,
  DEFAULT_TINT,
  TINT_NONE,
  TINT_PRESETS,
  buildShopTheme,
  normalizeAccent,
  normalizeTint,
  type ExactButtons,
} from '../../logic/theme';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { AppearancePreview } from './AppearancePreview';

const BUTTON_OPTIONS = [
  { value: 'adjusted', label: 'Adjusted' },
  { value: 'exact', label: 'My color' },
];

/** Adjusted or exact accent for one mode's buttons (D-108). */
function ButtonColorChoice({ mode, exact, onChange }: { mode: 'light' | 'dark'; exact: boolean; onChange: (exact: boolean) => void }) {
  const id = `buttons-${mode}-label`;
  return (
    <Stack gap={4}>
      <Text id={id} fw={500}>
        {mode === 'light' ? 'Light mode buttons' : 'Dark mode buttons'}
      </Text>
      <SegmentedControl
        aria-labelledby={id}
        data={BUTTON_OPTIONS}
        value={exact ? 'exact' : 'adjusted'}
        onChange={(value) => onChange(value === 'exact')}
        fullWidth
      />
    </Stack>
  );
}

export interface ColorChoicesProps {
  /** What the baker typed or picked, possibly not a color yet. */
  accent: string;
  tint: string;
  exact: ExactButtons;
  onAccentChange: (accent: string) => void;
  onTintChange: (tint: string) => void;
  onExactChange: (exact: ExactButtons) => void;
  /** Shown in the picker and preview while the typed color can't be read. */
  fallbackAccent?: string;
  fallbackTint?: string;
}

/** The accent, background tint and button color choices with a live preview, shared by Appearance and Drop colors. */
export function ColorChoices({
  accent,
  tint,
  exact,
  onAccentChange,
  onTintChange,
  onExactChange,
  fallbackAccent = DEFAULT_ACCENT,
  fallbackTint = DEFAULT_TINT,
}: ColorChoicesProps) {
  const [debounced] = useDebouncedValue(accent, 150);
  const [debouncedTint] = useDebouncedValue(tint, 150);
  const [tintPickerOpen, setTintPickerOpen] = useState(false);

  const chosen = normalizeAccent(accent);
  const chosenTint = normalizeTint(tint);
  const previewAccent = normalizeAccent(debounced);
  const previewTint = normalizeTint(debouncedTint) ?? fallbackTint;
  const preview = useMemo(
    () => (previewAccent ? buildShopTheme(previewAccent, previewTint, exact) : null),
    [previewAccent, previewTint, exact],
  );

  return (
    <>
      <Stack gap="lg">
        <Text fw={600} size="lg">
          Accent color
        </Text>
        <Stack gap="xs">
          <Text fw={500}>Ready-made colors</Text>
          <Group gap="sm">
            {ACCENT_PRESETS.map((preset) => (
              <UnstyledButton
                key={preset.hex}
                onClick={() => onAccentChange(preset.hex)}
                aria-label={`Use ${preset.name}`}
                aria-pressed={chosen === preset.hex}
                miw={64}
                mih={44}
              >
                <Stack gap={4} align="center">
                  <ColorSwatch color={preset.hex} size={32} withShadow={chosen === preset.hex} />
                  <Text size="xs">{preset.name}</Text>
                </Stack>
              </UnstyledButton>
            ))}
          </Group>
        </Stack>

        {/* Always shown rather than in a pop-up: easier on a phone, and it keeps the admin's first load small (D-034). */}
        <ColorPicker format="hex" value={chosen ?? fallbackAccent} onChange={onAccentChange} fullWidth aria-label="Color picker" />
        <TextInput
          label="Accent color"
          description={`Pick a color above, or type one like ${DEFAULT_ACCENT}.`}
          value={accent}
          onChange={(event) => onAccentChange(event.currentTarget.value)}
          error={chosen ? undefined : `Use a color like ${DEFAULT_ACCENT}.`}
          leftSection={chosen ? <ColorSwatch color={chosen} size={20} /> : null}
          autoComplete="off"
          spellCheck={false}
        />
      </Stack>

      <Stack gap="xs">
        <Text fw={600} size="lg">
          Background tint
        </Text>
        <Text size="sm" c="dimmed">
          A barely visible hint of color in backgrounds, cards and borders. Your buttons keep your accent color.
        </Text>
        <Group gap="sm">
          {TINT_PRESETS.map((preset) => (
            <UnstyledButton
              key={preset.hex}
              onClick={() => onTintChange(preset.hex)}
              aria-label={`Use the ${preset.name} tint`}
              aria-pressed={chosenTint === preset.hex}
              miw={64}
              mih={44}
            >
              <Stack gap={4} align="center">
                <ColorSwatch
                  color={preset.hex === TINT_NONE ? 'var(--mantine-color-body)' : preset.hex}
                  size={32}
                  withShadow={chosenTint === preset.hex || preset.hex === TINT_NONE}
                />
                <Text size="xs">{preset.name}</Text>
              </Stack>
            </UnstyledButton>
          ))}
        </Group>
        <TextInput
          label="Tint color"
          description="Or use any color. Only its hue is used, kept faint so text stays easy to read."
          value={tint === TINT_NONE ? '' : tint}
          placeholder="No tint"
          onChange={(event) => onTintChange(event.currentTarget.value.trim() === '' ? TINT_NONE : event.currentTarget.value)}
          error={chosenTint ? undefined : `Use a color like ${DEFAULT_TINT}.`}
          leftSection={chosenTint && chosenTint !== TINT_NONE ? <ColorSwatch color={chosenTint} size={20} /> : null}
          autoComplete="off"
          spellCheck={false}
        />
        <Group>
          <Button variant="subtle" size="compact-sm" onClick={() => setTintPickerOpen((open) => !open)} aria-expanded={tintPickerOpen}>
            {tintPickerOpen ? 'Hide color picker' : 'Pick any color'}
          </Button>
        </Group>
        {tintPickerOpen && (
          <ColorPicker
            format="hex"
            value={chosenTint && chosenTint !== TINT_NONE ? chosenTint : DEFAULT_TINT}
            onChange={onTintChange}
            fullWidth
            aria-label="Tint color picker"
          />
        )}
      </Stack>

      <Stack gap="sm">
        <Stack gap={4}>
          <Text fw={600} size="lg">
            Button color
          </Text>
          <Text size="sm" c="dimmed">
            To keep buttons easy to spot, we may lighten or darken your color. Choose My color to use it exactly. The text on
            buttons still switches between dark and light so it stays easy to read.
          </Text>
        </Stack>
        <ButtonColorChoice mode="light" exact={exact.light} onChange={(light) => onExactChange({ ...exact, light })} />
        <ButtonColorChoice mode="dark" exact={exact.dark} onChange={(dark) => onExactChange({ ...exact, dark })} />
      </Stack>

      <Stack gap="lg">
        {preview?.adjusted && (
          <Alert color={STATUS_COLOR.info} title="Adjusted for easy reading">
            <Stack gap="xs">
              <Text size="sm">We adjusted your color slightly so text and buttons stay easy to read.</Text>
              <Group gap="md">
                <Group gap={6}>
                  <ColorSwatch color={preview.accent} size={24} />
                  <Text size="sm">You chose</Text>
                </Group>
                <Group gap={6}>
                  <ColorSwatch color={preview.roles.light.accent} size={24} />
                  <Text size="sm">Used in light mode</Text>
                </Group>
                <Group gap={6}>
                  <ColorSwatch color={preview.roles.dark.accent} size={24} />
                  <Text size="sm">Used in dark mode</Text>
                </Group>
              </Group>
            </Stack>
          </Alert>
        )}
        {preview?.warnings.map((warning) => (
          <Alert key={warning} color={STATUS_COLOR.warning}>
            {warning}
          </Alert>
        ))}

        {preview && (
          <Stack gap="xs">
            <Text fw={500}>Preview</Text>
            <AppearancePreview theme={preview} />
          </Stack>
        )}
      </Stack>
    </>
  );
}
