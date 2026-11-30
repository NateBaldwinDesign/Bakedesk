/**
 * Loads Google's sign-in button (Google Identity Services) only on the sign-in screen.
 * It hands back a Google ID token, which the shop script checks (plan Section 5.2).
 */
interface GoogleIdentity {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (reply: { credential?: string }) => void }): void;
      renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
    };
  };
}

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';
let loading: Promise<GoogleIdentity> | null = null;

const loaded = () => (window as Window & { google?: GoogleIdentity }).google;

function loadGoogleIdentity(): Promise<GoogleIdentity> {
  const ready = loaded();
  if (ready?.accounts?.id) return Promise.resolve(ready);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const google = loaded();
      if (google?.accounts?.id) resolve(google);
      else reject(new Error('Google sign-in did not load.'));
    };
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('Google sign-in did not load.'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** Draws Google's "Sign in with Google" button into `parent`; `onIdToken` runs after the baker picks an account. */
export async function renderGoogleButton(
  parent: HTMLElement,
  clientId: string,
  colorScheme: 'light' | 'dark',
  onIdToken: (idToken: string) => void,
): Promise<void> {
  const google = await loadGoogleIdentity();
  google.accounts.id.initialize({
    client_id: clientId,
    callback: (reply) => {
      if (reply.credential) onIdToken(reply.credential);
    },
  });
  google.accounts.id.renderButton(parent, {
    type: 'standard',
    theme: colorScheme === 'dark' ? 'filled_black' : 'outline',
    size: 'large',
    text: 'signin_with',
    shape: 'pill',
    width: Math.min(parent.clientWidth || 320, 400),
  });
}
