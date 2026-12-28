import { useState, type ReactNode } from 'react';
import { Alert, Button, Group, SegmentedControl, Stack, Text, useMantineColorScheme, type MantineColorScheme } from '@mantine/core';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import type { SettingsData } from '../../logic/contracts';
// This screen is its own lazy chunk, so Chromagentic loads only here (D-034).
import {
  DEFAULT_ACCENT,
  DEFAULT_BACKGROUND,
  DEFAULT_TINT,
  SECONDARY_NONE,
  buildShopTheme,
  normalizeAccent,
  normalizeTint,
  resolveBackground,
  resolveExactButtons,
  resolveSecondary,
  resolveTint,
  type BackgroundLevels,
  type ExactButtons,
} from '../../logic/theme';
import { saveShopTheme } from '../../theme/ShopThemeProvider';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/adminContext';
import { ColorChoices } from './ColorChoices';
import { BackToMore } from './BackToMore';
import { useInstantSettings, useShopSettings } from './settingsApi';
import { showInstantSaved } from '../../components/savedToast';
import { BakeryLoader } from '../../components/BakeryLoader';

/** The shop's own message when it explains the problem, otherwise a friendly one. */
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

const SCHEME_OPTIONS: { value: MantineColorScheme; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Light, dark or the iPhone's own setting, for this device only (not saved in the Sheet). */
function ColorSchemeChoice() {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  return (
    <Stack gap={4}>
      <Text id="scheme-label" fw={500}>
        Light or dark on this device
      </Text>
      <SegmentedControl
        aria-labelledby="scheme-label"
        data={SCHEME_OPTIONS}
        value={colorScheme}
        onChange={(value) => setColorScheme(value as MantineColorScheme)}
        fullWidth
      />
      <Text size="sm" c="dimmed">
        Automatic follows your phone's setting.
      </Text>
    </Stack>
  );
}

const yesNo = (value: boolean) => (value ? 'TRUE' : 'FALSE');

/** A blank cell means standard, so the Sheet shows only what the baker changed. */
const backgroundValues = (background: BackgroundLevels) => {
  const cell = (level: keyof BackgroundLevels) => (background[level] === DEFAULT_BACKGROUND[level] ? '' : String(background[level]));
  return { background_light: cell('light'), background_dark: cell('dark'), card_contrast: cell('contrast') };
};

function AccentEditor({ shopId, settings }: { shopId: string; settings: SettingsData }) {
  const saveSettings = useInstantSettings(shopId);
  const saved = settings.accentColor;
  const savedTint = resolveTint(settings.settings.tint_color ?? '');
  const [draft, setDraft] = useState(saved);
  const [tintDraft, setTintDraft] = useState(savedTint.tint);
  const savedExact = resolveExactButtons(settings.settings);
  const [exactDraft, setExactDraft] = useState<ExactButtons>(savedExact);
  const savedSecondary = resolveSecondary(settings.settings.secondary_color ?? '');
  const [secondaryDraft, setSecondaryDraft] = useState(savedSecondary.secondary);
  const savedBackground = resolveBackground(settings.settings);
  const [backgroundDraft, setBackgroundDraft] = useState<BackgroundLevels>(savedBackground);

  const chosen = normalizeAccent(draft);
  const chosenTint = normalizeTint(tintDraft);
  const chosenSecondary = normalizeTint(secondaryDraft);
  const changed =
    (chosenSecondary !== null && chosenSecondary !== savedSecondary.secondary) ||
    (chosen !== null && chosen !== saved) ||
    (chosenTint !== null && chosenTint !== savedTint.tint) ||
    exactDraft.light !== savedExact.light ||
    exactDraft.dark !== savedExact.dark ||
    backgroundDraft.light !== savedBackground.light ||
    backgroundDraft.dark !== savedBackground.dark ||
    backgroundDraft.contrast !== savedBackground.contrast;

  /** Builds the theme the shop script will send back, so the whole admin changes color at once. */
  const save = (values: Record<string, string>, label: string) => {
    const next = { ...settings.settings, ...values };
    const accentColor = normalizeAccent(next.accent_color) ?? DEFAULT_ACCENT;
    const theme = buildShopTheme(
      accentColor,
      resolveTint(next.tint_color).tint,
      resolveExactButtons(next),
      resolveSecondary(next.secondary_color).secondary,
      resolveBackground(next),
    );
    void saveSettings(values, label, () => ({ accentColor, accentInvalid: false, theme }));
    saveShopTheme(shopId, theme);
    showInstantSaved('Colors saved');
  };

  return (
    <AppearancePage
      save={{
        label: 'Save colors',
        onSubmit: (event) => {
          event.preventDefault();
          if (chosen && chosenTint && chosenSecondary) {
            save(
              {
                accent_color: chosen,
                tint_color: chosenTint,
                exact_buttons_light: yesNo(exactDraft.light),
                exact_buttons_dark: yesNo(exactDraft.dark),
                secondary_color: chosenSecondary === SECONDARY_NONE ? '' : chosenSecondary,
                ...backgroundValues(backgroundDraft),
              },
              'Save colors',
            );
          }
        },
        dirty: changed,
        saving: false,
        disabled: !chosen || !chosenTint || !chosenSecondary,
      }}
    >
      <Stack gap="section">
        {settings.accentInvalid && (
          <Alert color={STATUS_COLOR.warning} title="Your Sheet's color couldn't be read">
            The accent_color in the Settings tab isn't a color like {DEFAULT_ACCENT}, so the default rust red is used. Pick a
            color here and save to fix it.
          </Alert>
        )}
        {savedTint.invalid && (
          <Alert color={STATUS_COLOR.warning} title="Your Sheet's tint couldn't be read">
            The tint_color in the Settings tab isn't a color like {DEFAULT_TINT} or the word none, so the warm tint is used.
            Pick a tint here and save to fix it.
          </Alert>
        )}
        {savedSecondary.invalid && (
          <Alert color={STATUS_COLOR.warning} title="Your Sheet's secondary color couldn't be read">
            The secondary_color in the Settings tab isn't a color like {DEFAULT_ACCENT}, so section labels stay gray. Pick a
            secondary color here and save to fix it.
          </Alert>
        )}

        <ColorChoices
          accent={draft}
          tint={tintDraft}
          exact={exactDraft}
          secondary={secondaryDraft}
          onAccentChange={setDraft}
          onTintChange={setTintDraft}
          onExactChange={setExactDraft}
          onSecondaryChange={setSecondaryDraft}
          fallbackAccent={saved}
          fallbackTint={savedTint.tint}
          background={backgroundDraft}
          onBackgroundChange={setBackgroundDraft}
        />
        <Group>
          <Button
            variant="default"
            onClick={() => {
              setDraft(DEFAULT_ACCENT);
              save({ accent_color: DEFAULT_ACCENT }, 'Reset accent color to rust red');
            }}
            disabled={saved === DEFAULT_ACCENT}
          >
            Reset to rust red
          </Button>
        </Group>
      </Stack>
    </AppearancePage>
  );
}

function AppearancePage({ save, feedback, children }: { save?: EditPageSave; feedback?: ReactNode; children: ReactNode }) {
  return (
    <EditPage
      back={<BackToMore />}
      title="Appearance"
      description="Choose an accent color and a background tint. The rest of your shop's colors are made from them."
      save={save}
      feedback={feedback}
    >
      {children}
    </EditPage>
  );
}

/** Appearance: the shop's accent color, saved in the Sheet, and this device's light or dark choice (plan Section 15.6). */
export function AppearanceScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  return (
    <Stack gap="xl">
      {settings.data ? (
        // A new saved color starts a fresh editor from it.
        <AccentEditor
          key={[
            settings.data.accentColor,
            settings.data.settings.tint_color ?? '',
            settings.data.settings.exact_buttons_light ?? '',
            settings.data.settings.exact_buttons_dark ?? '',
            settings.data.settings.secondary_color ?? '',
          ].join(':')}
          shopId={shopId}
          settings={settings.data}
        />
      ) : (
        <AppearancePage>
          {settings.isPending && (
            <BakeryLoader name="Loading your colors" />
          )}
          {settings.isError && !settings.data && (
            <Alert color={STATUS_COLOR.error} title="Couldn't load your colors">
              <Stack gap="sm" align="flex-start">
                <Text size="sm">{errorText(settings.error)}</Text>
                <Button variant="light" onClick={() => settings.refetch()}>
                  Try again
                </Button>
              </Stack>
            </Alert>
          )}
        </AppearancePage>
      )}

      <ColorSchemeChoice />
    </Stack>
  );
}
