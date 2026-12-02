import {
  Alert,
  Button,
  ColorPicker,
  ColorSwatch,
  Group,
  Radio,
  SegmentedControl,
  Skeleton,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import type { EmailsTestData } from '../../logic/alertContracts';
import { hexColorSchema, type ColorSchemeName, type SettingsData } from '../../logic/contracts';
import {
  EMAIL_SIGNOFF_MAX,
  emailChoices,
  emailLookFrom,
  previewEmail,
  type EmailBackgroundSwatch,
  type EmailButtonColor,
  type EmailHeaderColor,
  type EmailHeaderStyle,
  type EmailSample,
} from '../../logic/email';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import classes from './EmailsScreen.module.css';
import { saveSettings, sendTestEmail, settingsKey, useShopSettings } from './settingsApi';
import { showSaved } from '../../components/savedToast';

const errorText = (error: unknown) => {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return 'Update your shop script to the newest version to use this page. The setup guide shows how.';
  }
  return error instanceof ApiError ? error.message : friendlyError(error);
};

const HEADER_COLORS: ReadonlyArray<{ value: EmailHeaderColor; label: string }> = [
  { value: 'soft', label: 'Soft accent' },
  { value: 'accent', label: 'Accent' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'contrast', label: 'High contrast' },
];
const BUTTON_COLORS: ReadonlyArray<{ value: EmailButtonColor; label: string }> = [
  { value: 'accent', label: 'Accent' },
  { value: 'contrast', label: 'High contrast' },
];
type BackgroundChoice = EmailBackgroundSwatch | 'custom';
const BACKGROUNDS: ReadonlyArray<{ value: BackgroundChoice; label: string }> = [
  { value: 'page', label: 'Page' },
  { value: 'soft', label: 'Soft accent' },
  { value: 'accent', label: 'Accent' },
  { value: 'custom', label: 'Custom color' },
];

const HEADER_STYLES: ReadonlyArray<{ value: EmailHeaderStyle; label: string }> = [
  { value: 'band', label: 'Color band' },
  { value: 'plain', label: 'Plain' },
];

const TEST_RESULT: Record<EmailsTestData['email'], string> = {
  sent: 'Test email sent. Check your inbox.',
  limit: 'Didn’t send. Gmail’s daily email limit is reached; it resets tomorrow.',
  failed: 'Didn’t send. Try again in a few minutes.',
};

type EmailValues = {
  headerStyle: EmailHeaderStyle;
  headerColor: EmailHeaderColor;
  buttonColor: EmailButtonColor;
  signoff: string;
  background: BackgroundChoice;
  customColor: string;
};

const validColor = (value: string) => hexColorSchema.safeParse(value.trim()).success;
/** The Settings value: a swatch name, or the custom color as #RRGGBB. */
const backgroundSetting = (values: EmailValues) =>
  values.background === 'custom' ? values.customColor.trim().toUpperCase() : values.background;

/** A radio list where each choice shows its color from the shop's own theme. */
function SwatchChoice<T extends string>({ label, description, options, value, onChange }: {
  label: string;
  description: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <Radio.Group label={label} description={description} value={value} onChange={(next) => onChange(next as T)}>
      <Stack gap="sm" mt="xs">
        {options.map((option) => (
          <Radio
            key={option.value}
            value={option.value}
            label={
              <Group gap="sm" wrap="nowrap">
                <span className={`${classes.swatch} ${classes[option.value]}`} aria-hidden>
                  Aa
                </span>
                {option.label}
              </Group>
            }
          />
        ))}
      </Stack>
    </Radio.Group>
  );
}

/** The email exactly as it's built, in a sandboxed frame with no scripts. */
function EmailPreview({ data, values }: { data: SettingsData; values: EmailValues }) {
  const [mode, setMode] = useState<ColorSchemeName>('light');
  const [sample, setSample] = useState<EmailSample>('invoice');
  const html = useMemo(() => {
    const roles = data.theme.roles[mode];
    const settings = {
      ...data.settings,
      email_header_style: values.headerStyle,
      email_header_color: values.headerColor,
      email_button_color: values.buttonColor,
      email_signoff: values.signoff,
      email_background: backgroundSetting(values),
    };
    // Both modes get the chosen mode's colors, so the frame shows it whatever this device's setting is.
    return previewEmail(emailLookFrom({ light: roles, dark: roles }, settings), sample).htmlBody;
  }, [data, values, mode, sample]);

  return (
    <Stack gap="sm">
      <Title order={2} size="h4">
        Preview
      </Title>
      <Group gap="sm">
        <SegmentedControl
          aria-label="Which email"
          value={sample}
          onChange={(next) => setSample(next as EmailSample)}
          data={[
            { value: 'invoice', label: 'Customer invoice' },
            { value: 'alert', label: 'Alert to you' },
          ]}
        />
        <SegmentedControl
          aria-label="Light or dark"
          value={mode}
          onChange={(next) => setMode(next as ColorSchemeName)}
          data={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </Group>
      <iframe className={classes.preview} title="Email preview" sandbox="" srcDoc={html} />
      <Text size="sm" c="dimmed">
        Apple Mail and iPhone Mail show your fonts and switch to dark mode. Gmail and Outlook use a standard font and
        may keep the light colors.
      </Text>
    </Stack>
  );
}

function EmailsForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const saved = emailChoices(data.settings);
  const form = useForm<EmailValues>({
    initialValues: {
      headerStyle: saved.headerStyle,
      headerColor: saved.headerColor,
      buttonColor: saved.buttonColor,
      signoff: saved.signoff,
      background: saved.background.startsWith('#') ? 'custom' : (saved.background as EmailBackgroundSwatch),
      // A custom color starts from the shop's own page color, so the first pick is a small step.
      customColor: saved.background.startsWith('#') ? saved.background : data.theme.roles.light.background,
    },
    validate: { customColor: (value, values) => (values.background === 'custom' && !validColor(value) ? 'Use # and six letters or numbers.' : null) },
  });
  const save = useMutation({
    mutationFn: (values: EmailValues) =>
      saveSettings(shopId, {
        email_header_style: values.headerStyle,
        email_header_color: values.headerColor,
        email_button_color: values.buttonColor,
        email_signoff: values.signoff.trim(),
        email_background: backgroundSetting(values),
      }),
    onSuccess: (result, values) => {
      form.resetDirty(values);
      queryClient.setQueryData(settingsKey(shopId), result);
      showSaved('Emails saved');
    },
  });
  const test = useMutation({ mutationFn: () => sendTestEmail(shopId) });
  const dirty = form.isDirty();

  return (
    <EmailsPage
      save={{ label: 'Save emails', onSubmit: form.onSubmit((values) => save.mutate(values)), dirty, saving: save.isPending, disabled: !online }}
      feedback={
        <>
          {save.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t save your emails">
              {errorText(save.error)}
            </Alert>
          )}
          {!online && <Text size="sm">You’re offline. Connect to the internet to save changes or send a test.</Text>}
        </>
      }
    >
      <Stack gap="section">
        <Stack gap="lg">
          <Text size="sm" c="dimmed">
            Every email starts with your shop name, uses your storefront colors, and ends with your logo and contact
            details from Brand.
          </Text>
          <Stack gap="xs">
            <Text fw={500} size="sm" id="email-header-style">
              Header style
            </Text>
            <SegmentedControl
              aria-labelledby="email-header-style"
              data={HEADER_STYLES.map((style) => ({ ...style }))}
              {...form.getInputProps('headerStyle')}
            />
          </Stack>
          {form.values.headerStyle === 'band' && (
            <SwatchChoice
              label="Header color"
              description="The band behind your shop name."
              options={HEADER_COLORS}
              value={form.values.headerColor}
              onChange={(value) => form.setFieldValue('headerColor', value)}
            />
          )}
          <SwatchChoice
            label="Button color"
            description="Buttons like View invoice."
            options={BUTTON_COLORS}
            value={form.values.buttonColor}
            onChange={(value) => form.setFieldValue('buttonColor', value)}
          />
          <Stack gap="sm">
            <SwatchChoice
              label="Background"
              description="The color around the email. The email itself stays your card color, so text is always easy to read."
              options={BACKGROUNDS}
              value={form.values.background}
              onChange={(value) => form.setFieldValue('background', value)}
            />
            {form.values.background === 'custom' && (
              <>
                <ColorPicker
                  format="hex"
                  value={validColor(form.values.customColor) ? form.values.customColor.trim() : form.getInitialValues().customColor}
                  onChange={(value) => form.setFieldValue('customColor', value.toUpperCase())}
                  fullWidth
                  aria-label="Background color picker"
                />
                <TextInput
                  label="Background color"
                  description="Pick a color above, or type its code: # and six letters or numbers. In dark mode, email apps show a darker version."
                  leftSection={validColor(form.values.customColor) ? <ColorSwatch color={form.values.customColor.trim()} size={20} /> : null}
                  autoComplete="off"
                  spellCheck={false}
                  {...form.getInputProps('customColor')}
                />
              </>
            )}
          </Stack>
          <TextInput
            label="Sign-off"
            description="The closing line on customer emails. Leave it blank for none."
            maxLength={EMAIL_SIGNOFF_MAX}
            {...form.getInputProps('signoff')}
          />
        </Stack>

        <EmailPreview data={data} values={form.values} />

        <Stack gap="xs">
          <Title order={2} size="h4">
            Try it
          </Title>
          <Text size="sm" c="dimmed">
            {dirty ? 'Save your changes first, then send yourself a test.' : 'Sends a sample invoice to the Google account that owns the shop.'}
          </Text>
          <Group>
            <Button variant="default" onClick={() => test.mutate()} loading={test.isPending} disabled={!online || dirty || test.isPending}>
              Send me a test email
            </Button>
          </Group>
          {test.data && (
            <Text size="sm" role="status">
              {TEST_RESULT[test.data.email]}
            </Text>
          )}
          {test.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t send a test email">
              {errorText(test.error)}
            </Alert>
          )}
        </Stack>
      </Stack>
    </EmailsPage>
  );
}

function EmailsPage({ save, feedback, children }: { save?: EditPageSave; feedback?: ReactNode; children: ReactNode }) {
  return (
    <EditPage back={<BackToMore />} title="Emails" description="How your invoices, reminders and alerts look." save={save} feedback={feedback}>
      {children}
    </EditPage>
  );
}

/** The look of every email the shop sends (EM-01). */
export function EmailsScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  if (settings.data) return <EmailsForm shopId={shopId} data={settings.data} />;
  return (
    <EmailsPage>
      {settings.isPending && (
        <Stack gap="sm" aria-label="Loading your email settings">
          <Skeleton height={44} />
          <Skeleton height={120} />
          <Skeleton height={300} />
        </Stack>
      )}
      {settings.isError && !settings.data && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your email settings">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(settings.error)}</Text>
            <Button variant="light" onClick={() => settings.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
    </EmailsPage>
  );
}
