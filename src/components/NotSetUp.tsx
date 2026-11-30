import { ScreenPlaceholder } from './ScreenPlaceholder';

interface NotSetUpProps {
  audience: 'customer' | 'baker';
  /** True on the local dev server (`npm run dev`), which reads `.env.local` instead of GitHub variables. */
  isLocal?: boolean;
}

/** Shown when the site was built without a valid `SHOP_URL` (docs/SETUP.md). */
export function NotSetUp({ audience, isLocal = import.meta.env.DEV }: NotSetUpProps) {
  if (audience === 'customer') {
    return (
      <ScreenPlaceholder title="This shop isn't set up yet" order={1}>
        Please check back soon.
      </ScreenPlaceholder>
    );
  }
  return (
    <ScreenPlaceholder title="This site isn't linked to your shop yet" order={1}>
      {isLocal
        ? 'This copy runs on your computer. Add your shop link as VITE_SHOP_URL in the .env.local file in the project folder, then restart npm run dev. '
        : 'Add your shop link as the SHOP_URL variable in your GitHub repository settings, then run the deploy again. '}
      The setup guide's "Set up your shop" steps show where to find the link.
    </ScreenPlaceholder>
  );
}
