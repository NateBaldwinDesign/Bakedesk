import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { ROUTE_PROGRESS_DELAY_MS, RouteProgress } from './RouteProgress';
import { renderWithProviders } from '../../tests/renderWithProviders';

function renderWithSlowPage(colorScheme: 'light' | 'dark') {
  let finish: () => void = () => {};
  const router = createMemoryRouter([
    {
      element: (
        <>
          <RouteProgress />
          <Outlet />
        </>
      ),
      children: [
        { path: '/', element: <p>Home</p> },
        {
          path: '/slow',
          lazy: () => new Promise((resolve) => (finish = () => resolve({ element: <p>Slow page</p> }))),
        },
      ],
    },
  ]);
  renderWithProviders(<RouterProvider router={router} />, { colorScheme, accent: '#2255aa' });
  return { router, finish: () => finish() };
}

afterEach(() => vi.useRealTimers());

describe('RouteProgress', () => {
  it.each(['light', 'dark'] as const)('shows a loading line only while a slow page loads (%s)', async (colorScheme) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { router, finish } = renderWithSlowPage(colorScheme);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();

    act(() => void router.navigate('/slow'));
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(ROUTE_PROGRESS_DELAY_MS));
    expect(screen.getByRole('progressbar', { name: 'Loading the page' })).toBeInTheDocument();

    await act(async () => finish());
    expect(await screen.findByText('Slow page')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
