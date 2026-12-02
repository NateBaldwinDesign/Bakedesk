import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { ShopHero } from './ShopHero';

const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDA==';
vi.mock('../../components/photo', async (original) => ({
  ...(await original<typeof import('../../components/photo')>()),
  shrinkPhoto: vi.fn(async () => JPEG),
}));

const SHOP = `AKfycb${'f'.repeat(60)}`;
const HERO_ID = 'hero_file_0000000000000';
const data = (hero = ''): SettingsData => ({
  settings: { cover_file_id: hero },
  accentColor: DEFAULT_ACCENT,
  accentInvalid: false,
  theme: buildShopTheme(DEFAULT_ACCENT),
});

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});

describe('ShopHero (SF-02)', () => {
  it.each(['light', 'dark'] as const)('uploads a hero image and sends it to the shop script in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.uploadHero': ok(data(HERO_ID)) });
    renderWithProviders(<ShopHero shopId={SHOP} data={data()} />, { colorScheme, accent: '#2255aa' });
    expect(screen.getByText('No hero image yet.')).toBeInTheDocument();

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File(['jpeg'], 'cakes.jpg', { type: 'image/jpeg' }));

    expect(await screen.findByText('Hero image saved')).toBeInTheDocument();
    expect(sentRequests(shop).find((r) => r.action === 'settings.uploadHero')?.payload).toEqual({ image: JPEG });
  });

  it('shows the saved hero image, removes it, and explains a failure', async () => {
    const shop = stubShop({ 'settings.removeHero': fail('SERVER', 'Drive is busy. Try again.') });
    renderWithProviders(<ShopHero shopId={SHOP} data={data(HERO_ID)} />);
    expect(screen.getByRole('img', { name: 'Your hero image' })).toHaveAttribute('src', expect.stringContaining(HERO_ID));
    expect(screen.getByRole('button', { name: 'Replace hero image' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Remove hero image' }));
    expect(await screen.findByText('Drive is busy. Try again.')).toBeInTheDocument();
    expect(sentRequests(shop).map((r) => r.action)).toContain('settings.removeHero');
  });
});
