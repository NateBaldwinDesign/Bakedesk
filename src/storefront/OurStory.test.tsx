import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { OurStory } from './OurStory';

describe('OurStory (BLOG-26)', () => {
  it.each([
    ['light', undefined],
    ['dark', '#2255AA'],
  ] as const)('shows the story, its photo and the Read our full story link when set (%s mode)', (colorScheme, accent) => {
    const { container } = renderWithProviders(
      <OurStory aboutText="Baking since 2019." aboutImageUrl="https://example.com/about.jpg" aboutLinkUrl="https://annathanfarms.com/about" />,
      { colorScheme, accent },
    );
    expect(screen.getByText('Baking since 2019.')).toBeInTheDocument();
    expect(container.querySelector('img[src="https://example.com/about.jpg"]')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Read our full story' })).toHaveAttribute('href', 'https://annathanfarms.com/about');
  });

  it.each(['', 'http://annathanfarms.com', 'javascript:alert(1)'])('shows no button for %j', (aboutLinkUrl) => {
    renderWithProviders(<OurStory aboutText="Baking since 2019." aboutImageUrl="" aboutLinkUrl={aboutLinkUrl} />);
    expect(screen.getByText('Baking since 2019.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
