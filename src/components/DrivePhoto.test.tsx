import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { DRIVE_PHOTO_RETRIES, DrivePhoto } from './DrivePhoto';

const SRC = 'https://drive.google.com/thumbnail?id=abc&sz=w1000';

afterEach(() => vi.useRealTimers());

describe('DrivePhoto', () => {
  it.each(['light', 'dark'] as const)('waits and asks Drive again while a new photo is being prepared (%s)', (colorScheme) => {
    vi.useFakeTimers();
    renderWithProviders(<DrivePhoto src={SRC} alt="Your hero image" h={180} />, { colorScheme });
    expect(screen.getByAltText('Your hero image')).toHaveAttribute('src', SRC);

    fireEvent.error(screen.getByAltText('Your hero image'));
    expect(screen.getByRole('status')).toHaveTextContent('Getting your photo ready…');
    expect(screen.queryByAltText('Your hero image')).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(DRIVE_PHOTO_RETRIES[0]!));
    expect(screen.getByAltText('Your hero image')).toHaveAttribute('src', `${SRC}&try=1`);
  });

  it('gives up with a plain message after the last try', () => {
    vi.useFakeTimers();
    renderWithProviders(<DrivePhoto src={SRC} alt="Your logo" />);
    for (const wait of DRIVE_PHOTO_RETRIES) {
      fireEvent.error(screen.getByAltText('Your logo'));
      act(() => vi.advanceTimersByTime(wait));
    }
    fireEvent.error(screen.getByAltText('Your logo'));
    expect(screen.getByText('Couldn’t show this photo. Reload the page to try again.')).toBeInTheDocument();
  });
});
