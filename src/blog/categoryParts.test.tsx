import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import type { PublicBlogCategory } from '../logic/blogContracts';
import { buildShopTheme } from '../logic/theme';
import { PostCard } from '../storefront/PostCard';
import { CategoryCard, CategoryHeading } from './categoryParts';

const ACCENT = '#2A6FA4';
const theme = buildShopTheme(ACCENT);
const category = (changes: Partial<PublicBlogCategory> = {}): PublicBlogCategory => ({
  slug: 'recipes',
  name: 'Recipes',
  description: 'What comes out of our oven.',
  coverUrl: '',
  icons: [],
  headingStyle: 'page',
  invitation: '',
  ...changes,
});

const heading = (container: HTMLElement) => container.querySelector('header') as HTMLElement;

describe.each(['light', 'dark'] as const)('category heading (BLOG-17, %s mode)', (colorScheme) => {
  it('shows the way back, the name as the page title, its description and post count on the page background', () => {
    const { container } = renderWithProviders(<CategoryHeading category={category()} count={4} theme={theme} />, { accent: ACCENT, colorScheme });
    expect(screen.getByRole('heading', { level: 1, name: 'Recipes' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'Blog' })).toHaveAttribute('href', '/blog/');
    expect(screen.getByText('What comes out of our oven.')).toBeInTheDocument();
    expect(screen.getByText('4 posts')).toBeInTheDocument();
    expect(heading(container)).not.toHaveAttribute('data-dark-accent');
    expect(heading(container)).not.toHaveAttribute('data-mantine-color-scheme');
    expect(container.querySelectorAll('[aria-hidden] svg')).toHaveLength(0);
  });

  it('uses the dark-mode colors on the dark accent, whatever mode the reader picked', () => {
    const { container } = renderWithProviders(<CategoryHeading category={category({ headingStyle: 'darkAccent' })} count={1} theme={theme} />, {
      accent: ACCENT,
      colorScheme,
    });
    const band = heading(container);
    expect(band).toHaveAttribute('data-dark-accent');
    expect(band).toHaveAttribute('data-mantine-color-scheme', 'dark');
    expect(band.style.getPropertyValue('--mantine-color-text')).toBe(theme.roles.dark.text);
    expect(band.style.getPropertyValue('--mantine-color-anchor')).toBe(theme.roles.dark.accentText);
    expect(screen.getByText('1 post')).toBeInTheDocument();
  });

  it('draws the chosen icons in an arc hidden from screen readers', () => {
    const { container } = renderWithProviders(<CategoryHeading category={category({ icons: ['wheat', 'egg', 'cookie'] })} count={2} theme={theme} />, {
      accent: ACCENT,
      colorScheme,
    });
    const arc = container.querySelector('[data-count]');
    expect(arc).toHaveAttribute('aria-hidden', 'true');
    expect(arc?.querySelectorAll('svg')).toHaveLength(3);
  });

  it('shows the invitation in quieter words under the name, on the page and on the dark accent (BLOG-28)', () => {
    for (const headingStyle of ['page', 'darkAccent'] as const) {
      const { unmount } = renderWithProviders(
        <CategoryHeading category={category({ headingStyle, invitation: 'Pull up a chair and bake along.' })} count={2} theme={theme} />,
        { accent: ACCENT, colorScheme },
      );
      expect(screen.getByText('Pull up a chair and bake along.').className).toMatch(/invitation/);
      unmount();
    }
    renderWithProviders(<CategoryCard category={category({ invitation: 'Bake along with us.' })} count={1} />, { accent: ACCENT, colorScheme });
    const words = within(screen.getByRole('link', { name: /Recipes/ })).getByText('Bake along with us.');
    expect(words).toHaveAttribute('data-line-clamp', 'true');
    expect(words.className).toMatch(/wrap/);
  });

  it('lets a very long name wrap', () => {
    const name = `Homesteading${'and'.repeat(40)}`;
    renderWithProviders(<CategoryHeading category={category({ name })} count={2} theme={theme} />, { accent: ACCENT, colorScheme });
    expect(screen.getByRole('heading', { level: 1, name }).className).toMatch(/wrap/);
  });
});

describe('category card (BLOG-17)', () => {
  it('links to the category page with its cover photo, name, description and post count', () => {
    renderWithProviders(<CategoryCard category={category({ coverUrl: 'https://example.com/shelf.jpg', icons: ['egg'] })} count={3} />);
    const link = screen.getByRole('link', { name: /Recipes/ });
    expect(link).toHaveAttribute('href', '/blog/category/recipes/');
    expect(within(link).getByRole('heading', { level: 3, name: 'Recipes' })).toBeInTheDocument();
    expect(within(link).getByText('3 posts')).toBeInTheDocument();
    expect(link.querySelector('img')).toHaveAttribute('src', 'https://example.com/shelf.jpg');
    expect(link.querySelectorAll('svg')).toHaveLength(0);
  });

  it('shows its icons when there is no photo, and just the words with neither', () => {
    const { unmount } = renderWithProviders(<CategoryCard category={category({ icons: ['wheat', 'egg'] })} count={1} />);
    expect(screen.getByRole('link').querySelectorAll('[aria-hidden] svg')).toHaveLength(2);
    unmount();
    renderWithProviders(<CategoryCard category={category()} count={1} />);
    const link = screen.getByRole('link');
    expect(link.querySelector('img')).toBeNull();
    expect(link.querySelectorAll('svg')).toHaveLength(0);
  });
});

describe.each(['light', 'dark'] as const)('post card Read more (BLOG-17, %s mode)', (colorScheme) => {
  const post = { slug: 'pie', title: 'Pie crust', excerpt: '', coverUrl: '', coverAlt: '', publishedOn: '2026-12-20' };

  it('ends with a Read more inside the card’s one link, not a second control', () => {
    renderWithProviders(<PostCard post={{ ...post, excerpt: 'Flaky.' }} />, { accent: ACCENT, colorScheme });
    const link = screen.getByRole('link', { name: /Pie crust/ });
    expect(link).toHaveAttribute('href', '/blog/pie/');
    const more = within(link).getByText('Read more');
    expect(more.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('is a quiet card whose Read more is a link with an arrow, not a pill button (BLOG-25)', () => {
    renderWithProviders(<PostCard post={{ ...post, excerpt: 'Flaky.' }} />, { accent: ACCENT, colorScheme });
    const link = screen.getByRole('link', { name: /Pie crust/ });
    expect(link).not.toHaveAttribute('data-with-border');
    const more = within(link).getByText('Read more');
    expect(more.closest('.mantine-Button-root')).toBeNull();
    expect(more.querySelector('svg')).not.toBeNull();
  });

  it('shows the category as quiet words beside the date, inside the one link, only when given (BLOG-29)', () => {
    const { unmount } = renderWithProviders(<PostCard post={{ ...post, categoryName: 'Recipes' }} />, { accent: ACCENT, colorScheme });
    const link = screen.getByRole('link', { name: /Pie crust/ });
    const label = within(link).getByText('Recipes');
    expect(label.className).toMatch(/postCategory/);
    expect(label.closest('.mantine-Badge-root, .mantine-Button-root')).toBeNull();
    expect(within(link).getByText('December 20, 2026')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    unmount();
    renderWithProviders(<PostCard post={post} />, { colorScheme });
    expect(screen.queryByText('Recipes')).toBeNull();
  });

  it('shows the baker’s summary, else the first lines of the post', () => {
    const { unmount } = renderWithProviders(<PostCard post={{ ...post, excerpt: 'Flaky.', summary: 'Cold butter…' }} />, { colorScheme });
    expect(screen.getByText('Flaky.')).toBeInTheDocument();
    expect(screen.queryByText('Cold butter…')).toBeNull();
    unmount();
    renderWithProviders(<PostCard post={{ ...post, summary: 'Cold butter and a light hand…' }} />, { colorScheme });
    expect(screen.getByText('Cold butter and a light hand…')).toBeInTheDocument();
  });
});
