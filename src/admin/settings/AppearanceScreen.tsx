import { useMemo, useState, type ReactNode } from 'react';
import {
  Alert,
  Button,
  ColorPicker,
  ColorSwatch,
  Group,
  SegmentedControl,
  Skeleton,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
  useMantineColorScheme,
  type MantineColorScheme,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import type { SettingsData } from '../../logic/contracts';
// This screen is its own lazy chunk, so Chromagentic loads only here (D-034).
import { ACCENT_PRESETS, DEFAULT_ACCENT, buildShopTheme, normalizeAccent } from '../../logic/theme';
import { saveShopTheme } from '../../theme/ShopThemeProvider';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { AppearancePreview } from './AppearancePreview';
import { BackToMore } from './BackToMore';
import { saveSettings, settingsKey, useShopSettings } from './settingsApi';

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

function AccentEditor({ shopId, settings }: { shopId: string; settings: SettingsData }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const saved = settings.accentColor;
  const [draft, setDraft] = useState(saved);
  const [debounced] = useDebouncedValue(draft, 150);

  const chosen = normalizeAccent(draft);
  const previewAccent = normalizeAccent(debounced);
  const preview = useMemo(() => (previewAccent ? buildShopTheme(previewAccent) : null), [previewAccent]);

  const save = useMutation({
    mutationFn: (accent: string) => saveSettings(shopId, { accent_color: accent }),
    onSuccess: (data) => {
      queryClient.setQueryData(settingsKey(shopId), data);
      saveShopTheme(shopId, data.theme);
      notifications.show({ color: STATUS_COLOR.success, message: 'Colors saved' });
    },
  });

  const writeBlocked = !online || save.isPending;

  return (
    <AppearancePage
      save={{
        label: 'Save colors',
        onSubmit: (event) => {
          event.preventDefault();
          if (chosen) save.mutate(chosen);
        },
        dirty: chosen !== saved,
        saving: save.isPending,
        disabled: !online || !chosen,
      }}
      feedback={
        <>
          {save.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn't save your colors">
              {errorText(save.error)}
            </Alert>
          )}
          {!online && <Text size="sm">You're offline. Connect to the internet to save your colors.</Text>}
        </>
      }
    >
      <Stack gap="lg">
        {settings.accentInvalid && (
          <Alert color={STATUS_COLOR.warning} title="Your Sheet's color couldn't be read">
            The accent_color in the Settings tab isn't a color like {DEFAULT_ACCENT}, so the default rust red is used. Pick a
            color here and save to fix it.
          </Alert>
        )}

        <Stack gap="xs">
          <Text fw={500}>Ready-made colors</Text>
          <Group gap="sm">
            {ACCENT_PRESETS.map((preset) => (
              <UnstyledButton
                key={preset.hex}
                onClick={() => setDraft(preset.hex)}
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
        <ColorPicker
          format="hex"
          value={chosen ?? saved}
          onChange={setDraft}
          fullWidth
          aria-label="Color picker"
        />
        <TextInput
          label="Accent color"
          description={`Pick a color above, or type one like ${DEFAULT_ACCENT}.`}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          error={chosen ? undefined : `Use a color like ${DEFAULT_ACCENT}.`}
          leftSection={chosen ? <ColorSwatch color={chosen} size={20} /> : null}
          autoComplete="off"
          spellCheck={false}
        />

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

        <Group>
          <Button
            variant="default"
            onClick={() => {
              setDraft(DEFAULT_ACCENT);
              save.mutate(DEFAULT_ACCENT);
            }}
            disabled={saved === DEFAULT_ACCENT || writeBlocked}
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
      description="Choose one accent color. BakeDesk makes the rest of your shop's colors from it."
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
        <AccentEditor key={settings.data.accentColor} shopId={shopId} settings={settings.data} />
      ) : (
        <AppearancePage>
          {settings.isPending && (
            <Stack gap="sm" aria-label="Loading your colors">
              <Skeleton height={60} />
              <Skeleton height={44} />
              <Skeleton height={160} />
            </Stack>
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
