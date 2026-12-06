import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { COVER_LIMIT_MS, UpdatePrompt } from './UpdatePrompt';

const sw = vi.hoisted(() => {
  const registration = Object.assign(new EventTarget(), {
    installing: null as EventTarget | null,
    waiting: null,
    update: vi.fn(async () => {}),
  });
  return { needRefresh: false, update: vi.fn(async () => {}), registration };
});
vi.mock('virtual:pwa-register/react', async () => {
  const { useEffect } = await import('react');
  return {
    useRegisterSW: (options?: { onRegisteredSW?: (url: string, registration: unknown) => void }) => {
      // The real hook reports the registration once.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      useEffect(() => options?.onRegisteredSW?.('sw.js', sw.registration), []);
      return {
        needRefresh: [sw.needRefresh, vi.fn()],
        offlineReady: [false, vi.fn()],
        updateServiceWorker: sw.update,
      };
    },
  };
});

const hidden = vi.spyOn(document, 'visibilityState', 'get');

/** The app with one text box, so tests can type before the update arrives. */
function App() {
  const [, setTick] = useState(0);
  const [page, setPage] = useState('/admin/orders');
  return (
    <>
      <UpdatePrompt screen={page} />
      <input aria-label="Note" />
      <button type="button" onClick={() => setTick((tick) => tick + 1)}>
        Redraw
      </button>
      <button type="button" onClick={() => setPage('/admin/goods')}>
        Next screen
      </button>
    </>
  );
}

function arrive() {
  sw.needRefresh = true;
  fireEvent.click(screen.getByRole('button', { name: 'Redraw' }));
}

/** A new version starts downloading; `worker` lets a test end it. */
function downloadStarts() {
  const worker = Object.assign(new EventTarget(), { state: 'installing' });
  sw.registration.installing = worker;
  act(() => {
    sw.registration.dispatchEvent(new Event('updatefound'));
  });
  return worker;
}

const controller = vi.fn<() => object | null>(() => ({}));
Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { get controller() { return controller(); } } });

afterEach(() => {
  sw.needRefresh = false;
  sw.registration.installing = null;
  controller.mockImplementation(() => ({}));
  vi.useRealTimers();
  sw.update.mockClear();
  sw.registration.update.mockClear();
  hidden.mockReturnValue('visible');
});

describe('UpdatePrompt (D-055)', () => {
  it('reloads straight away when nothing has been typed', () => {
    hidden.mockReturnValue('visible');
    renderWithProviders(<App />);
    arrive();
    expect(sw.update).toHaveBeenCalledWith(true);
    expect(screen.queryByText(/Update available/)).not.toBeInTheDocument();
  });

  it('waits while something is typed, then reloads when the app goes to the background', async () => {
    hidden.mockReturnValue('visible');
    renderWithProviders(<App />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'half an order');
    arrive();
    expect(sw.update).not.toHaveBeenCalled();

    hidden.mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    expect(sw.update).toHaveBeenCalledWith(true);
  });

  it('waits while something is typed, then reloads on the next screen', async () => {
    hidden.mockReturnValue('visible');
    renderWithProviders(<App />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'x');
    arrive();
    expect(sw.update).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Next screen' }));
    expect(sw.update).toHaveBeenCalledWith(true);
  });

  it('checks for a new version each time the app comes back to the front', () => {
    renderWithProviders(<App />);
    sw.registration.update.mockClear();
    hidden.mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    expect(sw.registration.update).not.toHaveBeenCalled();
    hidden.mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
  });

  describe('while a new version downloads (D-172)', () => {
    const cover = () => screen.queryByText('Getting the newest version…');

    it('covers the app until the reload, so no edit is started and lost', () => {
      renderWithProviders(<App />);
      downloadStarts();
      expect(cover()).toBeInTheDocument();
      arrive();
      expect(sw.update).toHaveBeenCalledWith(true);
    });

    it('lifts the cover if the download fails or takes too long', () => {
      vi.useFakeTimers();
      renderWithProviders(<App />);
      const worker = downloadStarts();
      worker.state = 'redundant';
      act(() => {
        worker.dispatchEvent(new Event('statechange'));
      });
      expect(cover()).not.toBeInTheDocument();
      downloadStarts();
      expect(cover()).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(COVER_LIMIT_MS);
      });
      expect(cover()).not.toBeInTheDocument();
    });

    it('doesn’t cover typing, or the very first install', async () => {
      controller.mockImplementation(() => null);
      renderWithProviders(<App />);
      downloadStarts();
      expect(cover()).not.toBeInTheDocument();
      controller.mockImplementation(() => ({}));
      await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'x');
      downloadStarts();
      expect(cover()).not.toBeInTheDocument();
    });
  });
});
