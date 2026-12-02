import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { useIsWideScreen } from '../shell/useIsWideScreen';
import { InspirationPhotos } from './InspirationPhotos';

vi.mock('../shell/useIsWideScreen', () => ({ useIsWideScreen: vi.fn(() => false) }));

afterEach(() => vi.mocked(useIsWideScreen).mockReset());

describe('InspirationPhotos (D-076)', () => {
  it.each([
    [false, true],
    [true, false],
  ])('wide screen %s opens the photo full screen: %s', async (wide, fullScreen) => {
    vi.mocked(useIsWideScreen).mockReturnValue(wide);
    renderWithProviders(<InspirationPhotos urls={['https://example.com/a.jpg', 'https://example.com/b.jpg']} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open photo 2 of 2' }));
    const dialog = await screen.findByRole('dialog', { name: 'Photo 2 of 2' });
    expect(dialog.hasAttribute('data-full-screen')).toBe(fullScreen);
    expect(within(dialog).getByRole('img', { name: 'Inspiration photo 2' })).toBeInTheDocument();
  });
});
