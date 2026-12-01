import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { UpdatePrompt } from './UpdatePrompt';

const sw = vi.hoisted(() => ({
  needRefresh: false,
  update: vi.fn(async () => {}),
  registration: { installing: null, waiting: null, update: vi.fn(async () => {}) },
}));
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options?: { onRegisteredSW?: (url: string, registration: unknown) => void }) => ({
    ...(options?.onRegisteredSW?.('sw.js', sw.registration), {}),
    needRefresh: [sw.needRefresh, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: sw.update,
  }),
}));

const hidden = vi.spyOn(document, 'visibilityState', 'get');

/** The app with one text box, so tests can type before the update arrives. */
function App() {
  const [, setTick] = useState(0);
  return (
    <>
      <UpdatePrompt />
      <input aria-label="Note" />
      <button type="button" onClick={() => setTick((tick) => tick + 1)}>
        Redraw
      </button>
    </>
  );
}

function arrive() {
  sw.needRefresh = true;
  fireEvent.click(screen.getByRole('button', { name: 'Redraw' }));
}

afterEach(() => {
  sw.needRefresh = false;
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

    fireEvent(window, new Event('hashchange'));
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
});
