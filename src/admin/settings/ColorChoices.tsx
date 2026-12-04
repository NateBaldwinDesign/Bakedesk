import { useMemo, useState } from 'react';
import { Alert, Button, ColorPicker, ColorSwatch, Group, SegmentedControl, Slider, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
// Imported only by lazy chunks (Appearance and the drop editor's Drop colors), so Chromagentic stays out of first loads (D-034, D-131).
import {
  ACCENT_PRESETS,
  BACKGROUND_LIMITS,
  DEFAULT_ACCENT,
  DEFAULT_BACKGROUND,
  DEFAULT_TINT,
  SECONDARY_NONE,
  TINT_NONE,
  TINT_PRESETS,
  buildShopTheme,
  normalizeAccent,
  isStandardBackground,
  normalizeTint,
  type BackgroundLevels,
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

/** The secondary color for storefront section labels and their icons; None keeps them the subtle text color. */
function SecondaryChoice({ secondary, onChange }: { secondary: string; onChange: (secondary: string) => void }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const chosen = normalizeTint(secondary);
  const choices = [{ name: 'None', hex: SECONDARY_NONE }, ...ACCENT_PRESETS];
  return (
    <Stack gap="xs">
      <Text fw={600} size="lg">
        Secondary color
      </Text>
      <Text size="sm" c="dimmed">
        Used for the small labels and icons above each section of your storefront. With None they stay gray.
      </Text>
      <Group gap="sm">
        {choices.map((preset) => (
          <UnstyledButton
            key={preset.hex}
            onClick={() => onChange(preset.hex)}
            aria-label={preset.hex === SECONDARY_NONE ? 'Use no secondary color' : `Use ${preset.name} as the secondary color`}
            aria-pressed={chosen === preset.hex}
            miw={64}
            mih={44}
          >
            <Stack gap={4} align="center">
              <ColorSwatch
                color={preset.hex === SECONDARY_NONE ? 'var(--mantine-color-body)' : preset.hex}
                size={32}
                withShadow={chosen === preset.hex || preset.hex === SECONDARY_NONE}
              />
              <Text size="xs">{preset.name}</Text>
            </Stack>
          </UnstyledButton>
        ))}
      </Group>
      <TextInput
        label="Secondary color"
        description="Or type any color. We may darken or lighten it a little so it stays easy to read."
        value={secondary === SECONDARY_NONE ? '' : secondary}
        placeholder="None"
        onChange={(event) => onChange(event.currentTarget.value.trim() === '' ? SECONDARY_NONE : event.currentTarget.value)}
        error={chosen ? undefined : `Use a color like ${DEFAULT_ACCENT}, or leave it blank for none.`}
        leftSection={chosen && chosen !== SECONDARY_NONE ? <ColorSwatch color={chosen} size={20} /> : null}
        autoComplete="off"
        spellCheck={false}
      />
      <Group>
        <Button variant="subtle" size="compact-sm" onClick={() => setPickerOpen((open) => !open)} aria-expanded={pickerOpen}>
          {pickerOpen ? 'Hide secondary color picker' : 'Pick any secondary color'}
        </Button>
      </Group>
      {pickerOpen && (
        <ColorPicker
          format="hex"
          value={chosen && chosen !== SECONDARY_NONE ? chosen : DEFAULT_ACCENT}
          onChange={onChange}
          fullWidth
          aria-label="Secondary color picker"
        />
      )}
    </Stack>
  );
}

const BACKGROUND_SLIDERS = [
  { level: 'light', label: 'Light mode background', hint: 'Lower is a little grayer. 100 is pure white.' },
  { level: 'dark', label: 'Dark mode background', hint: 'Lower is closer to black. Higher is a softer charcoal.' },
  { level: 'contrast', label: 'Card contrast', hint: 'How much cards and pop-ups stand out from the page. 0 is flat.' },
] as const;

/** Page lightness for each mode and how far cards step from the page (D-147). */
function BackgroundChoice({ background, onChange }: { background: BackgroundLevels; onChange: (background: BackgroundLevels) => void }) {
  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Text fw={600} size="lg">
          Background
        </Text>
        <Text size="sm" c="dimmed">
          How light your pages are, and how much cards stand out. Text colors adjust so they stay easy to read.
        </Text>
      </Stack>
      {BACKGROUND_SLIDERS.map(({ level, label, hint }) => {
        const id = `background-${level}-label`;
        const limits = BACKGROUND_LIMITS[level];
        return (
          <Stack key={level} gap={4} mb="md">
            <Text id={id} fw={500}>
              {label}
            </Text>
            <Text size="sm" c="dimmed">
              {hint}
            </Text>
            <Slider
              aria-labelledby={id}
              thumbLabel={label}
              min={limits.min}
              max={limits.max}
              step={1}
              value={background[level]}
              onChange={(value) => onChange({ ...background, [level]: value })}
              marks={[{ value: DEFAULT_BACKGROUND[level], label: 'Standard' }]}
            />
          </Stack>
        );
      })}
      <Group>
        <Button
          variant="subtle"
          size="compact-sm"
          onClick={() => onChange(DEFAULT_BACKGROUND)}
          disabled={isStandardBackground(background)}
        >
          Use the standard background
        </Button>
      </Group>
    </Stack>
  );
}

export interface ColorChoicesProps {
  /** What the baker typed or picked, possibly not a color yet. */
  accent: string;
  tint: string;
  exact: ExactButtons;
  /** A color, or `none`. */
  secondary: string;
  onAccentChange: (accent: string) => void;
  onTintChange: (tint: string) => void;
  onExactChange: (exact: ExactButtons) => void;
  onSecondaryChange: (secondary: string) => void;
  /** Shown in the picker and preview while the typed color can't be read. */
  fallbackAccent?: string;
  fallbackTint?: string;
  /** The shop's background lightness and card contrast, used in the preview. */
  background?: BackgroundLevels;
  /** Shows the Background sliders when given (Appearance only; drops keep the shop's). */
  onBackgroundChange?: (background: BackgroundLevels) => void;
}

/** The accent, background tint and button color choices with a live preview, shared by Appearance and Drop colors. */
export function ColorChoices({
  accent,
  tint,
  exact,
  secondary,
  onAccentChange,
  onTintChange,
  onExactChange,
  onSecondaryChange,
  fallbackAccent = DEFAULT_ACCENT,
  fallbackTint = DEFAULT_TINT,
  background = DEFAULT_BACKGROUND,
  onBackgroundChange,
}: ColorChoicesProps) {
  const [debounced] = useDebouncedValue(accent, 150);
  const [debouncedTint] = useDebouncedValue(tint, 150);
  const [debouncedSecondary] = useDebouncedValue(secondary, 150);
  const [previewBackground] = useDebouncedValue(background, 150);
  const [tintPickerOpen, setTintPickerOpen] = useState(false);

  const chosen = normalizeAccent(accent);
  const chosenTint = normalizeTint(tint);
  const previewAccent = normalizeAccent(debounced);
  const previewTint = normalizeTint(debouncedTint) ?? fallbackTint;
  const previewSecondary = normalizeTint(debouncedSecondary) ?? SECONDARY_NONE;
  const preview = useMemo(
    () => (previewAccent ? buildShopTheme(previewAccent, previewTint, exact, previewSecondary, previewBackground) : null),
    [previewAccent, previewTint, exact, previewSecondary, previewBackground],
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

      <SecondaryChoice secondary={secondary} onChange={onSecondaryChange} />

      {onBackgroundChange && <BackgroundChoice background={background} onChange={onBackgroundChange} />}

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
