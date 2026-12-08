import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/** Opening another admin page or record starts at the top; tabs and Back keep their scroll spot. */
export function useScrollToTop() {
  const { pathname, search } = useLocation();
  const recordId = new URLSearchParams(search).get('id');
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0);
    // Only a new page or record should move the page, not a change in how it got here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, recordId]);
}
