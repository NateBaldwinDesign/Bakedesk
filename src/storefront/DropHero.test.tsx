import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { renderWithProviders } from '../../tests/renderWithProviders';
import type { PublicDrop } from '../logic/storefrontContracts';
import { DropHero } from './DropHero';

const drop = (changes: Partial<PublicDrop> = {}): PublicDrop => ({
  dropId: 'd1',
  name: 'Holiday pies',
  message: 'Pies for your table.\nOrder early!',
  state: 'open',
  opensOn: '2026-11-28',
  closesOn: '2026-12-05',
  pickupDate: '2026-12-07',
  goods: [],
  photoUrl: '',
  featured: [],
  theme: null,
  ...changes,
});

describe('drop hero (DR-01, SF-R08)', () => {
  it('puts the shop logo on the drop photo when the baker turned it on, and leaves it off otherwise', () => {
    const on = renderWithProviders(
      <DropHero
        drop={drop({ photoUrl: 'https://lh3.googleusercontent.com/d/pies' })}
        coverUrl=""
        menuId="menu"
        logoUrl="https://example.com/logo.png"
        heroLogoShape="rounded"
      />,
    );
    const logo = on.container.querySelector('[data-hero-logo]');
    expect(logo).toHaveAttribute('data-hero-logo', 'rounded');
    expect(logo?.querySelector('img')).toHaveAttribute('src', 'https://example.com/logo.png');
    on.unmount();
    const off = renderWithProviders(
      <DropHero drop={drop()} coverUrl="https://example.com/cover.jpg" menuId="menu" logoUrl="https://example.com/logo.png" heroLogoShape={null} />,
    );
    expect(off.container.querySelector('[data-hero-logo]')).toBeNull();
    off.unmount();
    const noPhoto = renderWithProviders(<DropHero drop={drop()} coverUrl="" menuId="menu" logoUrl="https://example.com/logo.png" heroLogoShape="circle" />);
    expect(noPhoto.container.querySelector('[data-hero-logo]')).toBeNull();
  });
  it('adds the pickup time to the pickup day, and leaves it off once the drop has ended (DROP-PICKUP-01)', () => {
    const timed = drop({ pickupFrom: '14:00', pickupUntil: '16:00' });
    const open = renderWithProviders(<DropHero drop={timed} coverUrl="" menuId="menu" />);
    expect(screen.getByText('Pickup Monday, December 7, 2:00 PM to 4:00 PM')).toBeInTheDocument();
    open.unmount();
    renderWithProviders(
      <MemoryRouter>
        <DropHero drop={{ ...timed, state: 'closed', slug: 'christmas' }} coverUrl="" menuId="menu" />
      </MemoryRouter>,
    );
    expect(screen.getByText('Pickup was Monday, December 7')).toBeInTheDocument();
  });
  it.each([
    [{ fee: 500, full: false, from: '15:00', until: '17:00' }, 'Delivery available in certain areas · $5.00 · 3:00 PM to 5:00 PM'],
    [{ fee: 0, full: false, from: '', until: '' }, 'Delivery available in certain areas · Free'],
    [{ fee: 500, full: true, from: '', until: '' }, 'Delivery is full · Pickup still available'],
  ])('says whether the drop delivers (DELIVERY-01)', (delivery, words) => {
    const { unmount } = renderWithProviders(<DropHero drop={drop({ delivery })} coverUrl="" menuId="menu" />);
    expect(screen.getByText(words)).toBeInTheDocument();
    unmount();
    renderWithProviders(<DropHero drop={drop()} coverUrl="" menuId="menu" />);
    expect(screen.queryByText(/Delivery/)).not.toBeInTheDocument();
  });
  it.each(['light', 'dark'] as const)('leads with an open drop’s name, message, dates and a button to its goods, in %s mode', async (colorScheme) => {
    const { container } = renderWithProviders(
      <>
        <DropHero drop={drop()} coverUrl="" menuId="menu" />
        <section id="menu" />
      </>,
      { colorScheme, accent: '#2255aa' },
    );
    const hero = screen.getByRole('region', { name: 'Holiday pies' });
    expect(within(hero).getByRole('heading', { level: 1, name: 'Holiday pies' })).toBeInTheDocument();
    expect(within(hero).getByText('Now taking orders')).toHaveClass('mantine-Badge-label');
    expect(hero).toHaveTextContent('Order early!');
    const facts = within(hero).getByRole('list', { name: 'Good to know' });
    expect(within(facts).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Order by Saturday, December 5',
      'Pickup Monday, December 7',
    ]);
    expect(container.querySelector('img')).toBeNull();
    expect(within(hero).queryByRole('button', { name: 'Our story' })).not.toBeInTheDocument();
    const menu = container.querySelector('#menu') as HTMLElement;
    let scrolled = false;
    menu.scrollIntoView = () => {
      scrolled = true;
    };
    await userEvent.click(screen.getByRole('button', { name: 'Shop the drop' }));
    expect(scrolled).toBe(true);
  });

  it('shows the drop photo in the cover’s place, or the shop cover when the drop has none, and links to Our story', () => {
    const first = renderWithProviders(
      <DropHero drop={drop({ photoUrl: 'https://lh3.googleusercontent.com/d/pies' })} coverUrl="https://example.com/cover.jpg" menuId="menu" aboutId="about" />,
    );
    expect(first.container.querySelectorAll('img')).toHaveLength(1);
    expect(first.container.querySelector('img')).toHaveAttribute('src', 'https://lh3.googleusercontent.com/d/pies');
    expect(screen.getByRole('button', { name: 'Our story' })).toBeInTheDocument();
    first.unmount();
    const second = renderWithProviders(<DropHero drop={drop()} coverUrl="https://example.com/cover.jpg" menuId="menu" />);
    expect(second.container.querySelector('img')).toHaveAttribute('src', 'https://example.com/cover.jpg');
  });

  it('adds the shop location with a map pin when the baker shows it', () => {
    renderWithProviders(<DropHero drop={drop()} coverUrl="" menuId="menu" location="Prescott Valley, AZ" />, { colorScheme: 'dark' });
    const facts = screen.getByRole('list', { name: 'Good to know' });
    expect(within(facts).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Order by Saturday, December 5',
      'Pickup Monday, December 7',
      'Prescott Valley, AZ',
    ]);
  });

  it('keeps a very long name and message inside the hero', () => {
    renderWithProviders(<DropHero drop={drop({ name: 'Pie'.repeat(60), message: 'Crust'.repeat(200) })} coverUrl="" menuId="menu" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Pie'.repeat(60));
  });
});
