import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { CheckForUpdates } from './CheckForUpdates';

const check = vi.hoisted(() => vi.fn());
vi.mock('../../pwa/updateCheck', () => ({ checkForUpdate: check }));

describe('CheckForUpdates', () => {
  it.each([
    ['latest', 'You have the latest version.'],
    ['updating', 'Found a newer version. The app will reload by itself in a moment.'],
    ['offline', 'Couldn’t check. Connect to the internet and try again.'],
    ['unavailable', 'Updates can only be checked in the installed app or a normal browser tab.'],
  ] as const)('tells the baker the result (%s)', async (result, message) => {
    check.mockResolvedValueOnce(result);
    renderWithProviders(<CheckForUpdates />);
    await userEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(await screen.findByRole('status')).toHaveTextContent(message);
  });
});
