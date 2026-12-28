import { useEffect, useRef, useState } from 'react';
import { Alert, Anchor, Button, Divider, Stack, Text, TextInput, Title, useComputedColorScheme } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useCallbackRef, useNetwork } from '@mantine/hooks';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router';
import { authPairRedeemPayloadSchema } from '../../logic/contracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { deviceLabel, isHomeScreenApp, signInErrorMessage, signInWithGoogle, signInWithPairCode } from './authApi';
import { renderGoogleButton } from './googleIdentity';
import { saveSessionToken } from './session';
import classes from './SignInScreen.module.css';

interface SignInScreenProps {
  shopId: string;
  /** The OAuth client ID, or null when the site was built without one (pairing still works). */
  googleClientId: string | null;
  /** Which admin this is: the shop admin, or the blog admin on annathanfarms.com/admin (BLOG-05). */
  admin?: 'shop' | 'blog';
}

const ADMIN_TEXT = {
  shop: {
    title: 'Baker sign-in',
    google:
      'Click the Google button below to sign in. Use the shop’s Google account or one added in its Sheet. The button shows your name before you sign in; that only means your browser knows your Google account.',
    back: { to: '/', label: 'Back to the storefront' },
  },
  blog: {
    title: 'Blog sign-in',
    google:
      'Sign in to write and publish blog posts. Use the shop’s Google account or one added in its Sheet. The button shows your name before you sign in; that only means your browser knows your Google account.',
    back: { to: '/blog', label: 'Back to the blog' },
  },
} as const;

const codeIsValid = (code: string) => authPairRedeemPayloadSchema.shape.code.safeParse(code).success;

/** The baker's sign-in (plan Section 5.2): Google for the shop's account or an added one (D-124), or a pairing code from a signed-in device. */
export function SignInScreen({ shopId, googleClientId, admin = 'shop' }: SignInScreenProps) {
  const text = ADMIN_TEXT[admin];
  const [error, setError] = useState<string | null>(null);
  const online = useNetwork().online;
  // Pairing is mainly for the Home Screen app, so elsewhere it stays tucked behind a link.
  const [showCode, setShowCode] = useState(() => !googleClientId || isHomeScreenApp());

  const signedIn = (token: string) => saveSessionToken(shopId, token);
  const google = useMutation({
    mutationFn: (idToken: string) => signInWithGoogle(shopId, idToken, deviceLabel()),
    onMutate: () => setError(null),
    onSuccess: (result) => signedIn(result.data.token),
    onError: (failure) => setError(signInErrorMessage(failure)),
  });
  const pair = useMutation({
    mutationFn: (code: string) => signInWithPairCode(shopId, code, deviceLabel()),
    onMutate: () => setError(null),
    onSuccess: (result) => signedIn(result.data.token),
    onError: (failure) => setError(signInErrorMessage(failure)),
  });

  const form = useForm({
    initialValues: { code: '' },
    validate: { code: (value) => (codeIsValid(value) ? null : 'Enter the 8-character code from your signed-in device.') },
  });

  return (
    <Stack gap="lg">
      <Stack gap="xs">
        <Title order={1}>{text.title}</Title>
        <Text c="dimmed">
          {googleClientId
            ? text.google
            : 'Use a pairing code from a device that’s already signed in.'}
        </Text>
      </Stack>

      {!online && (
        <Alert color={STATUS_COLOR.warning} title="You're offline">
          Connect to the internet to sign in.
        </Alert>
      )}
      {error && (
        <Alert color={STATUS_COLOR.error} title="Couldn't sign in" role="alert">
          {error}
        </Alert>
      )}

      {googleClientId ? (
        <GoogleButton clientId={googleClientId} busy={google.isPending} onIdToken={(idToken) => google.mutate(idToken)} />
      ) : (
        <Text size="sm">
          Google sign-in isn’t set up for this site yet. The setup guide’s “Get the Google client ID” steps show how.
        </Text>
      )}

      {!showCode && (
        <Anchor component="button" type="button" size="sm" onClick={() => setShowCode(true)}>
          Signing in to the iPhone Home Screen app? Use a pairing code
        </Anchor>
      )}

      {showCode && (
        <Stack gap="lg">
          <Divider label="or use a pairing code" labelPosition="center" />
          <form onSubmit={form.onSubmit(({ code }) => pair.mutate(code))} noValidate>
            <Stack gap="sm">
              <TextInput
                label="Pairing code"
                description="On a computer where you’re signed in, open Settings in the menu, then Pair a device."
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                {...form.getInputProps('code')}
              />
              {/* eslint-disable-next-line no-restricted-syntax -- a one-field sign-in step, not a page that edits saved settings */}
              <Button type="submit" variant="light" loading={pair.isPending} disabled={!online}>
                Use code
              </Button>
            </Stack>
          </form>
        </Stack>
      )}

      <Anchor component={Link} to={text.back.to} reloadDocument size="sm">
        {text.back.label}
      </Anchor>
    </Stack>
  );
}

interface GoogleButtonProps {
  clientId: string;
  busy: boolean;
  onIdToken: (idToken: string) => void;
}

function GoogleButton({ clientId, busy, onIdToken }: GoogleButtonProps) {
  const holder = useRef<HTMLDivElement>(null);
  const colorScheme = useComputedColorScheme('light');
  const [failed, setFailed] = useState(false);
  const handleIdToken = useCallbackRef(onIdToken);

  useEffect(() => {
    const parent = holder.current;
    if (!parent) return;
    let active = true;
    setFailed(false);
    renderGoogleButton(parent, clientId, colorScheme, handleIdToken).catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      parent.replaceChildren();
    };
  }, [clientId, colorScheme, handleIdToken]);

  return (
    <Stack gap="xs" align="center">
      <div ref={holder} className={classes.google} aria-busy={busy} />
      {busy && <Text size="sm">Checking your Google account…</Text>}
      {failed && (
        <Text size="sm" c="dimmed">
          The Google button didn’t load. Check your connection and reload, or use a pairing code.
        </Text>
      )}
    </Stack>
  );
}
