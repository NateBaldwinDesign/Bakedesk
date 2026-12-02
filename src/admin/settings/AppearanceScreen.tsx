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
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import type { SettingsData } from '../../logic/contracts';
// This screen is its own lazy chunk, so Chromagentic loads only here (D-034).
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT,
  DEFAULT_TINT,
  TINT_NONE,
  TINT_PRESETS,
  buildShopTheme,
  normalizeAccent,
  normalizeTint,
  resolveExactButtons,
  resolveTint,
  type ExactButtons,
} from '../../logic/theme';
import { saveShopTheme } from '../../theme/ShopThemeProvider';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { AppearancePreview } from './AppearancePreview';
import { BackToMore } from './BackToMore';
import { saveSettings, settingsKey, useShopSettings } from './settingsApi';
import { showSaved } from '../../components/savedToast';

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

const yesNo = (value: boolean) => (value ? 'TRUE' : 'FALSE');

function AccentEditor({ shopId, settings }: { shopId: string; settings: SettingsData }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const saved = settings.accentColor;
  const savedTint = resolveTint(settings.settings.tint_color ?? '');
  const [draft, setDraft] = useState(saved);
  const [tintDraft, setTintDraft] = useState(savedTint.tint);
  const savedExact = resolveExactButtons(settings.settings);
  const [exactDraft, setExactDraft] = useState<ExactButtons>(savedExact);
  const [debounced] = useDebouncedValue(draft, 150);
  const [debouncedTint] = useDebouncedValue(tintDraft, 150);
  const [tintPickerOpen, setTintPickerOpen] = useState(false);

  const chosen = normalizeAccent(draft);
  const chosenTint = normalizeTint(tintDraft);
  const previewAccent = normalizeAccent(debounced);
  const previewTint = normalizeTint(debouncedTint) ?? savedTint.tint;
  const preview = useMemo(
    () => (previewAccent ? buildShopTheme(previewAccent, previewTint, exactDraft) : null),
    [previewAccent, previewTint, exactDraft],
  );
  const changed =
    (chosen !== null && chosen !== saved) ||
    (chosenTint !== null && chosenTint !== savedTint.tint) ||
    exactDraft.light !== savedExact.light ||
    exactDraft.dark !== savedExact.dark;

  const save = useMutation({
    mutationFn: (values: Record<string, string>) => saveSettings(shopId, values),
    onSuccess: (data) => {
      queryClient.setQueryData(settingsKey(shopId), data);
      saveShopTheme(shopId, data.theme);
      showSaved('Colors saved');
    },
  });

  const writeBlocked = !online || save.isPending;

  return (
    <AppearancePage
      save={{
        label: 'Save colors',
        onSubmit: (event) => {
          event.preventDefault();
          if (chosen && chosenTint) {
            save.mutate({
              accent_color: chosen,
              tint_color: chosenTint,
              exact_buttons_light: yesNo(exactDraft.light),
              exact_buttons_dark: yesNo(exactDraft.dark),
            });
          }
        },
        dirty: changed,
        saving: save.isPending,
        disabled: !online || !chosen || !chosenTint,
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
                onClick={() => setTintDraft(preset.hex)}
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
            value={tintDraft === TINT_NONE ? '' : tintDraft}
            placeholder="No tint"
            onChange={(event) => setTintDraft(event.currentTarget.value.trim() === '' ? TINT_NONE : event.currentTarget.value)}
            error={chosenTint ? undefined : `Use a color like ${DEFAULT_TINT}.`}
            leftSection={chosenTint && chosenTint !== TINT_NONE ? <ColorSwatch color={chosenTint} size={20} /> : null}
            autoComplete="off"
            spellCheck={false}
          />
          <Group>
            <Button
              variant="subtle"
              size="compact-sm"
              onClick={() => setTintPickerOpen((open) => !open)}
              aria-expanded={tintPickerOpen}
            >
              {tintPickerOpen ? 'Hide color picker' : 'Pick any color'}
            </Button>
          </Group>
          {tintPickerOpen && (
            <ColorPicker
              format="hex"
              value={chosenTint && chosenTint !== TINT_NONE ? chosenTint : DEFAULT_TINT}
              onChange={setTintDraft}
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
              To keep buttons easy to spot, we may lighten or darken your color. Choose My color to use it exactly. The
              text on buttons still switches between dark and light so it stays easy to read.
            </Text>
          </Stack>
          <ButtonColorChoice mode="light" exact={exactDraft.light} onChange={(light) => setExactDraft((d) => ({ ...d, light }))} />
          <ButtonColorChoice mode="dark" exact={exactDraft.dark} onChange={(dark) => setExactDraft((d) => ({ ...d, dark }))} />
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

        <Group>
          <Button
            variant="default"
            onClick={() => {
              setDraft(DEFAULT_ACCENT);
              save.mutate({ accent_color: DEFAULT_ACCENT });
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
      description="Choose an accent color and a background tint. BakeDesk makes the rest of your shop's colors from them."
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
          ].join(':')}
          shopId={shopId}
          settings={settings.data}
        />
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
