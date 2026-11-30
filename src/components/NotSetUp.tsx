import { ScreenPlaceholder } from './ScreenPlaceholder';

/** Shown when the site was built without a valid `SHOP_URL` (docs/SETUP.md). */
export function NotSetUp({ audience }: { audience: 'customer' | 'baker' }) {
  return audience === 'customer' ? (
    <ScreenPlaceholder title="This shop isn't set up yet">Please check back soon.</ScreenPlaceholder>
  ) : (
    <ScreenPlaceholder title="Shop not set up yet">
      Add your shop link as the SHOP_URL variable in your GitHub repository settings, then deploy again. The setup guide
      (docs/SETUP.md) walks through each step.
    </ScreenPlaceholder>
  );
}
