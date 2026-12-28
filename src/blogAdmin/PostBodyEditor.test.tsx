import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { pointAtBlogAdminManifest } from './blogAdminApp';
import PostBodyEditor from './PostBodyEditor';

describe('post writing (BLOG-05)', () => {
  it.each(['light', 'dark'] as const)('shows the writing with its toolbar in %s mode', async (colorScheme) => {
    renderWithProviders(<PostBodyEditor value="<h2>Butter</h2><p>Keep it cold.</p>" onChange={() => {}} uploadPhoto={async () => ''} />, { colorScheme });
    expect(await screen.findByRole('textbox', { name: 'Writing' })).toHaveTextContent('Keep it cold.');
    expect(screen.getByRole('heading', { name: 'Butter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bold' })).toBeInTheDocument();
  });

  it('gives the Home Screen app the blog admin’s own name and start page', () => {
    document.head.innerHTML = '<link rel="manifest" href="/manifest.webmanifest"><meta name="apple-mobile-web-app-title" content="Annathan Farms">';
    pointAtBlogAdminManifest(document, '/');
    expect(document.querySelector('link[rel="manifest"]')).toHaveAttribute('href', '/blog-admin.webmanifest');
    expect(document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute('content')).toMatch(/ Blog$/);
    document.head.innerHTML = '';
  });
});
