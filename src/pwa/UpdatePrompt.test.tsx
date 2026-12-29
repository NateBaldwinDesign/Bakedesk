import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { COVER_LIMIT_MS, UpdatePrompt } from './UpdatePrompt';
import { reloadApp } from './updateCheck';

const sw = vi.hoisted(() => {
  const registration = Object.assign(new EventTarget(), {
    installing: null as EventTarget | null,
    waiting: null,
    update: vi.fn(async () => {}),
  });
  return { needRefresh: false, update: vi.fn(async () => {}), registration, onNeedReload: undefined as (() => void) | undefined };
});
vi.mock('./updateCheck', async (importOriginal) => ({
  ...await importOriginal<typeof import('./updateCheck')>(),
  reloadApp: vi.fn(),
}));
vi.mock('virtual:pwa-register/react', async () => {
  const { useEffect } = await import('react');
  return {
    useRegisterSW: (options?: { onRegisteredSW?: (url: string, registration: unknown) => void; onNeedReload?: () => void }) => {
      sw.onNeedReload = options?.onNeedReload;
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
function App({ start = '/admin/orders' }: { start?: string }) {
  const [, setTick] = useState(0);
  const [page, setPage] = useState(start);
  return (
    <>
      <UpdatePrompt screen={page} />
      <input aria-label="Note" />
      <button type="button" onClick={() => setTick((tick) => tick + 1)}>
        Redraw
      </button>
      <button type="button" onClick={() => setPage(page.startsWith('/admin') ? '/admin/goods' : '/request')}>
        Next screen
      </button>
      <button type="button" onClick={() => setPage('/admin/orders')}>
        Open the admin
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

const defaultController = {};
const controller = vi.fn<() => object | null>(() => defaultController);
const serviceWorkers = new EventTarget();
const keepMessage = vi.fn();
Object.defineProperty(serviceWorkers, 'controller', { get: controller });
Object.defineProperty(serviceWorkers, 'ready', { value: Promise.resolve({ active: { postMessage: keepMessage } }) });
Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorkers });

function controllerChanged() {
  act(() => { serviceWorkers.dispatchEvent(new Event('controllerchange')); });
}

afterEach(() => {
  sw.needRefresh = false;
  sw.registration.installing = null;
  controller.mockReturnValue(defaultController);
  vi.useRealTimers();
  sw.update.mockClear();
  sw.registration.update.mockClear();
  vi.mocked(reloadApp).mockClear();
  sw.onNeedReload = undefined;
  hidden.mockReturnValue('visible');
  keepMessage.mockClear();
});

describe('UpdatePrompt (D-055)', () => {
  it.each([
    ['desktop', 'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/605.1.15 Safari/605.1.15', false],
    ['iPhone Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1', false],
    ['iPhone Home Screen', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', true],
  ] as const)('checks immediately after registration or refresh on %s', (_device, userAgent, standalone) => {
    const agent = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    const original = Object.getOwnPropertyDescriptor(navigator, 'standalone');
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: standalone });
    try {
      renderWithProviders(<App />);
      expect(sw.registration.update).toHaveBeenCalledTimes(1);
    } finally {
      agent.mockRestore();
      if (original) Object.defineProperty(navigator, 'standalone', original);
      else Reflect.deleteProperty(navigator, 'standalone');
    }
  });

  it.each(['pageshow', 'focus', 'online'])('checks when the browser sends %s without a visibility change', (event) => {
    renderWithProviders(<App />);
    sw.registration.update.mockClear();
    fireEvent(window, new Event(event));
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
  });

  it('checks once a minute while visible, not while suspended, and removes listeners on unmount', () => {
    vi.useFakeTimers();
    const { unmount } = renderWithProviders(<App />);
    sw.registration.update.mockClear();
    act(() => vi.advanceTimersByTime(60_000));
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
    hidden.mockReturnValue('hidden');
    act(() => vi.advanceTimersByTime(60_000));
    fireEvent(window, new Event('pageshow'));
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
    hidden.mockReturnValue('visible');
    unmount();
    act(() => vi.advanceTimersByTime(60_000));
    fireEvent(window, new Event('online'));
    expect(sw.registration.update).toHaveBeenCalledTimes(1);
  });

  it.each(['light', 'dark'] as const)('reloads an update activated by another tab in %s mode, without a waiting notification', (colorScheme) => {
    const oldWorker = {};
    controller.mockReturnValue(oldWorker);
    renderWithProviders(<App />, { colorScheme, accent: '#2255aa' });
    controller.mockReturnValue({});
    controllerChanged();
    expect(reloadApp).toHaveBeenCalledTimes(1);
    controllerChanged();
    expect(reloadApp).toHaveBeenCalledTimes(1);
    expect(sw.update).not.toHaveBeenCalled();
  });

  it('does not reload on the first installation or a duplicate controller event', () => {
    controller.mockReturnValue(null);
    const { unmount } = renderWithProviders(<App />);
    controller.mockReturnValue({});
    controllerChanged();
    expect(reloadApp).not.toHaveBeenCalled();
    controller.mockReturnValue({});
    controllerChanged();
    expect(reloadApp).toHaveBeenCalledTimes(1);
    unmount();
    vi.mocked(reloadApp).mockClear();
    renderWithProviders(<App />);
    controllerChanged();
    expect(reloadApp).not.toHaveBeenCalled();
  });

  it('defers another tab’s activated update until leaving a typed screen', async () => {
    controller.mockReturnValue({});
    renderWithProviders(<App />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'keep this');
    controller.mockReturnValue({});
    controllerChanged();
    expect(reloadApp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Next screen' }));
    expect(reloadApp).toHaveBeenCalledTimes(1);
  });

  it('detects a controller replaced while the browser was frozen, on restore', () => {
    controller.mockReturnValue({});
    renderWithProviders(<App />);
    controller.mockReturnValue({});
    fireEvent(window, new Event('pageshow'));
    expect(reloadApp).toHaveBeenCalledTimes(1);
  });

  it('applies typing protection to the plugin’s reload callback too', async () => {
    renderWithProviders(<App />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'keep this');
    act(() => sw.onNeedReload?.());
    expect(reloadApp).not.toHaveBeenCalled();
    hidden.mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    expect(reloadApp).toHaveBeenCalledTimes(1);
  });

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

  describe('on customer pages (PERF-01)', () => {
    it.each([
      ['/', 'light'],
      ['/request', 'dark'],
      ['/farmstand', 'light'],
      ['/drops/spring-pies', 'dark'],
      ['/landing', 'light'],
    ] as const)('never covers or reloads %s for a new version (%s)', (path, colorScheme) => {
      controller.mockReturnValue({});
      renderWithProviders(<App start={path} />, { colorScheme, accent: '#2255aa' });
      downloadStarts();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      arrive();
      act(() => sw.onNeedReload?.());
      controller.mockReturnValue({});
      controllerChanged();
      fireEvent.click(screen.getByRole('button', { name: 'Next screen' }));
      expect(sw.update).not.toHaveBeenCalled();
      expect(reloadApp).not.toHaveBeenCalled();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('still checks for new versions, so the next visit is current', () => {
      renderWithProviders(<App start="/" />);
      expect(sw.registration.update).toHaveBeenCalledTimes(1);
    });

    it('follows the admin rules once the person opens the admin', async () => {
      renderWithProviders(<App start="/" />);
      arrive();
      expect(sw.update).not.toHaveBeenCalled();
      expect(keepMessage).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Open the admin' }));
      expect(sw.update).toHaveBeenCalledWith(true);
      await act(async () => {});
      expect(keepMessage).toHaveBeenCalledWith({ type: 'KEEP_APP_FILES' });
    });
  });

  it('asks the service worker to keep every app file when the admin opens (D-191)', async () => {
    renderWithProviders(<App />);
    await act(async () => {});
    expect(keepMessage).toHaveBeenCalledWith({ type: 'KEEP_APP_FILES' });
  });

  describe('while a new version downloads (D-172)', () => {
    const cover = () => screen.queryByText('Getting the newest version…');

    it.each(['light', 'dark'] as const)('covers the admin in %s mode', (colorScheme) => {
      renderWithProviders(<UpdatePrompt screen="/admin/orders" />, { colorScheme, accent: '#2255aa' });
      downloadStarts();
      expect(cover()).toBeInTheDocument();
    });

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
