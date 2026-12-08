import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { useScrollToTop } from './useScrollToTop';

function Shell() {
  useScrollToTop();
  return <Outlet />;
}

function setup(initialEntry = '/admin/orders') {
  const router = createMemoryRouter(
    [{ element: <Shell />, children: [
      { path: '/admin/orders', element: null },
      { path: '/admin/goods', element: null },
      { path: '/admin/good', element: null },
    ] }],
    { initialEntries: [initialEntry] },
  );
  render(<RouterProvider router={router} />);
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  return { router, scrollTo };
}

describe('useScrollToTop', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts a new page at the top', async () => {
    const { router, scrollTo } = setup();
    await act(() => router.navigate('/admin/goods'));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    scrollTo.mockClear();
    await act(() => router.navigate('/admin/good?id=g1', { replace: true }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it.each([
    ['/admin/goods', '/admin/goods?type=boxes'],
    ['/admin/goods?type=boxes', '/admin/goods?type=addons'],
    ['/admin/goods?type=addons', '/admin/goods'],
    ['/admin/good?id=g1', '/admin/good?id=g1&tab=recipe'],
    ['/admin/good?id=g1&tab=recipe', '/admin/good?id=g1'],
    ['/admin/good?id=b1', '/admin/good?id=b1&tab=contents'],
  ])('keeps the scroll spot when switching tabs from %s to %s', async (from, to) => {
    const { router, scrollTo } = setup(from);
    await act(() => router.navigate(to, { replace: true }));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it.each([false, true])('starts another record at the top (replace: %s)', async (replace) => {
    const { router, scrollTo } = setup('/admin/good?id=g1&tab=recipe');
    await act(() => router.navigate('/admin/good?id=g2&tab=recipe', { replace }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('leaves the scroll spot alone on Back', async () => {
    const { router, scrollTo } = setup();
    await act(() => router.navigate('/admin/goods'));
    scrollTo.mockClear();
    await act(() => router.navigate(-1));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('leaves the scroll spot alone on Back to another record', async () => {
    const { router, scrollTo } = setup('/admin/good?id=g1');
    await act(() => router.navigate('/admin/good?id=g2'));
    scrollTo.mockClear();
    await act(() => router.navigate(-1));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
