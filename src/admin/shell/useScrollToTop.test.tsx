import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { useScrollToTop } from './useScrollToTop';

function Shell() {
  useScrollToTop();
  return <Outlet />;
}

function setup() {
  const router = createMemoryRouter(
    [{ element: <Shell />, children: [{ path: '/admin/orders', element: null }, { path: '/admin/goods', element: null }] }],
    { initialEntries: ['/admin/orders'] },
  );
  render(<RouterProvider router={router} />);
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  return { router, scrollTo };
}

describe('useScrollToTop', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts a new page or view at the top', async () => {
    const { router, scrollTo } = setup();
    await act(() => router.navigate('/admin/goods'));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    scrollTo.mockClear();
    await act(() => router.navigate('/admin/goods?view=boxes', { replace: true }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('leaves the scroll spot alone on Back', async () => {
    const { router, scrollTo } = setup();
    await act(() => router.navigate('/admin/goods'));
    scrollTo.mockClear();
    await act(() => router.navigate(-1));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
