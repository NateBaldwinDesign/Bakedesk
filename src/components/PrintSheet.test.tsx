import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { PRINT_CHECK_MS, PrintSheetHelp, usePrintSheet } from './PrintSheet';

function Harness() {
  const { print, blocked, dismiss } = usePrintSheet();
  return (
    <>
      <button onClick={print}>Print</button>
      {blocked && <PrintSheetHelp onClose={dismiss} extra="use Download CSV" />}
    </>
  );
}

const homeScreenApp = (on: boolean) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) => ({ matches: on && query === '(display-mode: standalone)', media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList,
  );

const tapPrint = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Print' }));
  act(() => vi.advanceTimersByTime(PRINT_CHECK_MS));
};

const helpTitle = 'Your iPhone didn’t open the print sheet';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('usePrintSheet (PRINT-FIX-01)', () => {
  it.each(['light', 'dark'] as const)('explains when the Home Screen app’s print sheet never opens, in %s mode', (colorScheme) => {
    vi.useFakeTimers();
    homeScreenApp(true);
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderWithProviders(<Harness />, { colorScheme, accent: '#2255aa' });
    tapPrint();
    expect(print).toHaveBeenCalledTimes(1);
    expect(screen.getByText(helpTitle)).toBeInTheDocument();
    expect(screen.getByText(/iOS 27\.3 or later/)).toBeInTheDocument();
    expect(screen.getByText(/or use Download CSV\.$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText(helpTitle)).not.toBeInTheDocument();
  });

  it('stays quiet when the print sheet opens', () => {
    vi.useFakeTimers();
    homeScreenApp(true);
    vi.spyOn(window, 'print').mockImplementation(() => window.dispatchEvent(new Event('beforeprint')));
    renderWithProviders(<Harness />);
    tapPrint();
    expect(screen.queryByText(helpTitle)).not.toBeInTheDocument();
  });

  it('stays quiet in a browser tab', () => {
    vi.useFakeTimers();
    homeScreenApp(false);
    vi.spyOn(window, 'print').mockImplementation(() => {});
    renderWithProviders(<Harness />);
    tapPrint();
    expect(screen.queryByText(helpTitle)).not.toBeInTheDocument();
  });
});
