import {
  Alert,
  Button,
  ColorPicker,
  ColorSwatch,
  Group,
  NumberInput,
  Radio,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { useMutation } from '@tanstack/react-query';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import type { EmailsTestData } from '../../logic/alertContracts';
import { hexColorSchema, type ColorSchemeName, type SettingsData } from '../../logic/contracts';
import {
  EMAIL_SIGNOFF_MAX,
  EMAIL_LOGO_HEIGHT,
  emailChoices,
  emailLogoHeightSchema,
  emailLookFrom,
  previewEmail,
  thankYouWords,
  type EmailBackgroundSwatch,
  type EmailButtonColor,
  type EmailHeaderColor,
  type EmailHeaderStyle,
  type EmailHeaderLogo,
  type EmailLogoAlign,
  type EmailSample,
} from '../../logic/email';
import { DEFAULT_THANK_YOU, THANK_YOU_FILL_INS, THANK_YOU_LIMITS, thankYouProblem } from '../../logic/thankYouTemplate';
import { HEADER_LOGO_KEYS } from '../../logic/headerLogo';
import { photoUrlFor } from '../../logic/drive';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import classes from './EmailsScreen.module.css';
import { sendTestEmail, useInstantSettings, useShopSettings } from './settingsApi';
import { showInstantSaved } from '../../components/savedToast';
import { saveQueue } from '../sync/saveQueue';
import { EmailFrame } from '../../components/EmailFrame';
import { BakeryLoader } from '../../components/BakeryLoader';
import { EmailsLeftLine } from './EmailsLeft';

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
const HEADING_LOGOS: ReadonlyArray<{ value: Exclude<EmailHeaderLogo, ''>; label: string }> = [
  { value: 'logo', label: 'Main logo' },
  { value: 'header', label: 'Header logo' },
  { value: 'header2', label: 'Second header logo' },
];

const TEST_RESULT: Record<EmailsTestData['email'], string> = {
  sent: 'Test email sent. Check your inbox.',
  limit: 'Didn’t send. Gmail’s daily email limit is reached; it resets tomorrow.',
  failed: 'Didn’t send. Try again in a few minutes.',
};

type EmailValues = {
  headerStyle: EmailHeaderStyle;
  headerLogo: EmailHeaderLogo;
  headerLogoHeight: number | string;
  headerLogoAlign: EmailLogoAlign;
  headerColor: EmailHeaderColor;
  buttonColor: EmailButtonColor;
  signoff: string;
  background: BackgroundChoice;
  customColor: string;
  thankYouOn: boolean;
  thankYouSubject: string;
  thankYouMessage: string;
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
      email_header_logo: values.headerLogo,
      email_header_logo_height: String(values.headerLogoHeight),
      email_header_logo_align: values.headerLogoAlign,
      email_header_color: values.headerColor,
      email_button_color: values.buttonColor,
      email_signoff: values.signoff,
      email_background: backgroundSetting(values),
    };
    // Both modes get the chosen mode's colors, so the frame shows it whatever this device's setting is.
    const words = { subject: values.thankYouSubject, message: values.thankYouMessage };
    return previewEmail(emailLookFrom({ light: roles, dark: roles }, settings), sample, undefined, words).htmlBody;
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
            { value: 'thankYou', label: 'Thank-you' },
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
      <EmailFrame html={html} />
      <Text size="sm" c="dimmed">
        Apple Mail and iPhone Mail show your fonts and switch to dark mode. Gmail and Outlook use a standard font and
        may keep the light colors.
      </Text>
    </Stack>
  );
}

const wordsProblem = (value: string) => (value.trim() === '' ? 'Write something here, or use the original wording.' : thankYouProblem(value));

/** The thank-you after a completed order, in the baker's own words (DELIVERY-01). */
function ThankYouFields({ form }: { form: UseFormReturnType<EmailValues> }) {
  const message = useRef<HTMLTextAreaElement>(null);
  const original = form.values.thankYouSubject === DEFAULT_THANK_YOU.subject && form.values.thankYouMessage === DEFAULT_THANK_YOU.message;
  const add = (name: string) => {
    const box = message.current;
    const text = form.values.thankYouMessage;
    const at = box?.selectionStart ?? text.length;
    form.setFieldValue('thankYouMessage', `${text.slice(0, at)}{${name}}${text.slice(box?.selectionEnd ?? at)}`);
    box?.focus();
  };
  return (
    <Stack gap="lg">
      <Stack gap="xs">
        <Title order={2} size="h4">
          Thank-you email
        </Title>
        <Text size="sm" c="dimmed">
          Goes out the morning after pickup or delivery, once the order is complete. It asks for a review and has a small tip link.
          Each order gets it once, and orders from more than 3 days ago never do.
        </Text>
      </Stack>
      <Switch label="Send the thank-you email" {...form.getInputProps('thankYouOn', { type: 'checkbox' })} />
      <TextInput label="Subject" description="Your shop name is added in front." maxLength={THANK_YOU_LIMITS.subject} {...form.getInputProps('thankYouSubject')} />
      <Stack gap="xs">
        <Textarea ref={message} label="Message" autosize minRows={5} maxLength={THANK_YOU_LIMITS.message} {...form.getInputProps('thankYouMessage')} />
        <Group gap="xs" role="group" aria-label="Add to the message">
          {THANK_YOU_FILL_INS.map(({ name, label }) => (
            <Button key={name} size="compact-sm" variant="default" onClick={() => add(name)}>
              Add {label.charAt(0).toLowerCase() + label.slice(1)}
            </Button>
          ))}
          <Button
            size="compact-sm"
            variant="subtle"
            disabled={original}
            onClick={() => form.setValues({ thankYouSubject: DEFAULT_THANK_YOU.subject, thankYouMessage: DEFAULT_THANK_YOU.message })}
          >
            Use the original wording
          </Button>
        </Group>
      </Stack>
    </Stack>
  );
}

function EmailsForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const saveSettings = useInstantSettings(shopId);
  const online = useOnline();
  const saved = emailChoices(data.settings);
  const thankYou = thankYouWords(data.settings);
  const form = useForm<EmailValues>({
    initialValues: {
      headerStyle: saved.headerStyle,
      headerLogo: saved.headerLogo,
      headerLogoHeight: saved.headerLogoHeight,
      headerLogoAlign: saved.headerLogoAlign,
      headerColor: saved.headerColor,
      buttonColor: saved.buttonColor,
      signoff: saved.signoff,
      background: saved.background.startsWith('#') ? 'custom' : (saved.background as EmailBackgroundSwatch),
      // A custom color starts from the shop's own page color, so the first pick is a small step.
      customColor: saved.background.startsWith('#') ? saved.background : data.theme.roles.light.background,
      thankYouOn: (data.settings.thank_you_on ?? '').trim().toUpperCase() === 'TRUE',
      thankYouSubject: thankYou.subject,
      thankYouMessage: thankYou.message,
    },
    validate: {
      customColor: (value, values) => (values.background === 'custom' && !validColor(value) ? 'Use # and six letters or numbers.' : null),
      headerLogoHeight: (value, values) => values.headerLogo === '' || emailLogoHeightSchema.safeParse(value).success ? null : `Use a whole number from ${EMAIL_LOGO_HEIGHT.min} to ${EMAIL_LOGO_HEIGHT.max}.`,
      thankYouSubject: (value) => wordsProblem(value),
      thankYouMessage: (value) => wordsProblem(value),
    },
  });
  /** Sent only when changed, so the rest of this page still saves with an older shop script. */
  const wordsChanged = (values: EmailValues) =>
    values.thankYouOn !== ((data.settings.thank_you_on ?? '').trim().toUpperCase() === 'TRUE') || values.thankYouSubject.trim() !== thankYou.subject || values.thankYouMessage.trim() !== thankYou.message;
  const save = (values: EmailValues) => {
    form.resetDirty(values);
    void saveSettings(
      {
        email_header_style: values.headerStyle,
        email_header_logo: values.headerLogo,
        ...(values.headerLogo === '' ? {} : {
          email_header_logo_height: String(values.headerLogoHeight),
          email_header_logo_align: values.headerLogoAlign,
        }),
        email_header_color: values.headerColor,
        email_button_color: values.buttonColor,
        email_signoff: values.signoff.trim(),
        email_background: backgroundSetting(values),
        ...(wordsChanged(values)
          ? { thank_you_on: values.thankYouOn ? 'TRUE' : 'FALSE', thank_you_subject: values.thankYouSubject.trim(), thank_you_message: values.thankYouMessage.trim() }
          : {}),
      },
      'Save emails',
    );
    showInstantSaved('Emails saved');
  };
  const test = useMutation({
    mutationFn: async () => {
      // The test uses the saved look, so send any waiting changes first.
      await saveQueue.waitUntilSent(shopId);
      return sendTestEmail(shopId);
    },
  });
  const dirty = form.isDirty();

  return (
    <EmailsPage
      save={{ label: 'Save emails', onSubmit: form.onSubmit(save), dirty, saving: false }}
      feedback={!online && <Text size="sm">You’re offline. Connect to the internet to send a test email.</Text>}
    >
      <Stack gap="section">
        <Stack gap="lg">
          <Text size="sm" c="dimmed">
            Every email starts with your shop name or a logo, uses your storefront colors, and ends with your logo and contact
            details from Brand.
          </Text>
          <EmailsLeftLine shopId={shopId} />
          <Radio.Group
            label="Email heading"
            description="Choose a logo from Brand instead of the shop name. Its alt text is your shop name when images don't load. If the logo is removed, the heading uses your shop name."
            {...form.getInputProps('headerLogo')}
          >
            <Stack gap="sm" mt="xs">
              <Radio value="" label="Shop name" />
              {HEADING_LOGOS.map(({ value, label }) => {
                const missing = !photoUrlFor(data.settings[HEADER_LOGO_KEYS[value].file]);
                return <Radio key={value} value={value} label={label} disabled={missing} description={missing ? `Add a ${label.toLowerCase()} under Brand first.` : undefined} />;
              })}
            </Stack>
          </Radio.Group>
          {form.values.headerLogo !== '' && (
            <Stack gap="lg">
              <NumberInput
                label="Logo height (pixels)"
                description="Make the heading logo smaller or larger. It keeps its proportions and fits within the email."
                min={EMAIL_LOGO_HEIGHT.min}
                max={EMAIL_LOGO_HEIGHT.max}
                allowDecimal={false}
                {...form.getInputProps('headerLogoHeight')}
              />
              <Radio.Group label="Logo position" {...form.getInputProps('headerLogoAlign')}>
                <Group gap="lg" mt="xs">
                  <Radio value="left" label="Left" />
                  <Radio value="center" label="Center" />
                </Group>
              </Radio.Group>
            </Stack>
          )}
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
              description="The band behind your shop name or logo."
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

        <ThankYouFields form={form} />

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
    <EditPage back={<BackToMore />} title="Emails" description="How your invoices, reminders and alerts look, and what your thank-you email says." save={save} feedback={feedback}>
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
        <BakeryLoader name="Loading your email settings" />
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
