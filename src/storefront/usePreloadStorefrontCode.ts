import { useEffect } from 'react';
import { whenIdle } from '../components/whenIdle';

/** What a customer opens next from the menu; downloaded quietly so the first tap doesn't wait (D-117). */
export const STOREFRONT_NEXT_CODE: Array<() => Promise<unknown>> = [() => import('./GoodSheet'), () => import('./RequestScreen')];

/** Once the menu is showing, downloads the code for the good sheet and the order form while the phone is idle. */
export function usePreloadStorefrontCode(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    let stopped = false;
    const cancel = whenIdle(() => {
      void (async () => {
        for (const load of STOREFRONT_NEXT_CODE) {
          if (stopped) return;
          await load().catch(() => undefined);
        }
      })();
    });
    return () => {
      stopped = true;
      cancel();
    };
  }, [ready]);
}
