import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/** Opening another admin page or view starts at the top; Back keeps the browser's own scroll spot. */
export function useScrollToTop() {
  const { pathname, search } = useLocation();
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0);
    // Only a new page or view should move the page, not a change in how it got here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);
}
