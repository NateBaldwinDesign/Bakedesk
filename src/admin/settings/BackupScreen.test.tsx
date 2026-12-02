import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { BackupScreen } from './BackupScreen';

const SHOP = `AKfycb${'a'.repeat(60)}`;
const FILE = 'backupFileId1234567890';

const settings = (values: Record<string, string> = {}): SettingsData => ({
  settings: { backup_last_at: '', ...values },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/backups']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/backups" element={<BackupScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('BackupScreen', () => {
  it.each(['light', 'dark'] as const)('backs up now and links to the new copy, in %s mode', async (colorScheme) => {
    stubShop({
      'settings.get': ok(settings({ backup_last_at: '2026-11-29' })),
      'backup.run': ok({ fileId: FILE, name: 'BakeDesk backup 2026-11-30', backedUpOn: '2026-11-30', removed: 1 }),
    });
    renderScreen({ colorScheme, accent: '#2255aa' });
    expect(await screen.findByText(/Last backup: Sunday, November 29/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back up now' }));
    expect(await screen.findByText(/Saved “BakeDesk backup 2026-11-30”/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open the backup/ })).toHaveAttribute('href', `https://docs.google.com/spreadsheets/d/${FILE}`);
  });

  it('explains how weekly backups start when there are none yet', async () => {
    stubShop({ 'settings.get': ok(settings()) });
    renderScreen();
    expect(await screen.findByText(/No backups yet/)).toBeInTheDocument();
    expect(screen.getByText(/run authorize/)).toBeInTheDocument();
  });

  it('asks for a script update when the script is too old', async () => {
    stubShop({ 'settings.get': ok(settings()), 'backup.run': fail('NOT_FOUND', 'Unknown action.') });
    renderScreen();
    await userEvent.click(await screen.findByRole('button', { name: 'Back up now' }));
    expect(await screen.findByText(/Update your shop script/)).toBeInTheDocument();
  });

  it('shows when the settings could not load', async () => {
    stubShop({ 'settings.get': fail('SERVER', 'The shop is busy.') });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your backups', {}, { timeout: 3000 })).toBeInTheDocument();
  });
});
