import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
  ...changes,
});

describe('drop hero (DR-01)', () => {
  it.each(['light', 'dark'] as const)('shows an open drop’s name, dates, message and a button to its goods, in %s mode', async (colorScheme) => {
    const { container } = renderWithProviders(
      <>
        <DropHero drop={drop()} target="menu" />
        <section id="menu" />
      </>,
      { colorScheme, accent: '#2255aa' },
    );
    const hero = screen.getByRole('region', { name: 'Holiday pies' });
    expect(screen.getByRole('heading', { level: 2, name: 'Holiday pies' })).toBeInTheDocument();
    expect(hero).toHaveTextContent('Now taking orders');
    expect(hero).toHaveTextContent(/Order by .*Dec.* 5 · Pickup .*Dec.* 7/);
    expect(hero).toHaveTextContent('Order early!');
    expect(container.querySelector('img')).toBeNull();
    const menu = container.querySelector('#menu') as HTMLElement;
    let scrolled = false;
    menu.scrollIntoView = () => {
      scrolled = true;
    };
    await userEvent.click(screen.getByRole('button', { name: 'Shop the drop' }));
    expect(scrolled).toBe(true);
  });

  it('teases an upcoming drop over its photo', () => {
    const { container } = renderWithProviders(<DropHero drop={drop({ state: 'upcoming', photoUrl: 'https://lh3.googleusercontent.com/d/abc' })} target="drop" />);
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(screen.getByText(/Orders open .*Nov.* 28 · Pickup/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See what’s coming' })).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://lh3.googleusercontent.com/d/abc');
  });

  it('keeps a very long name and message inside the hero', () => {
    renderWithProviders(<DropHero drop={drop({ name: 'Pie'.repeat(60), message: 'Crust'.repeat(200) })} target="menu" />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Pie'.repeat(60));
  });
});
