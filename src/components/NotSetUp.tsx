import { ScreenPlaceholder } from './ScreenPlaceholder';

interface NotSetUpProps {
  audience: 'customer' | 'baker';
  /** True on the local dev server (`npm run dev`), which reads `.env.local` instead of GitHub variables. */
  isLocal?: boolean;
}

/** Shown when the site was built without a valid `SHOP_URL` (docs/SETUP.md). */
export function NotSetUp({ audience, isLocal = import.meta.env.DEV }: NotSetUpProps) {
  if (audience === 'customer') {
    return <ScreenPlaceholder title="This shop isn't set up yet">Please check back soon.</ScreenPlaceholder>;
  }
  return (
    <ScreenPlaceholder title="Shop not set up yet">
      {isLocal
        ? 'On your computer, add VITE_SHOP_URL to a .env.local file in the project folder, then restart npm run dev. '
        : 'Add your shop link as the SHOP_URL variable in your GitHub repository settings, then deploy again. '}
      The setup guide (docs/SETUP.md) walks through each step.
    </ScreenPlaceholder>
  );
}
