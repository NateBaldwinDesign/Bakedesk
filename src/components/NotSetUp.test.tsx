import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { NotSetUp } from './NotSetUp';

describe('NotSetUp', () => {
  it('tells the baker about .env.local on the local dev server', () => {
    renderWithProviders(<NotSetUp audience="baker" isLocal />);
    expect(screen.getByText(/\.env\.local/)).toBeInTheDocument();
    expect(screen.queryByText(/GitHub repository settings/)).not.toBeInTheDocument();
  });

  it('tells the baker about the GitHub variable on the live site', () => {
    renderWithProviders(<NotSetUp audience="baker" isLocal={false} />);
    expect(screen.getByRole('heading', { level: 1, name: "This site isn't linked to your shop yet" })).toBeInTheDocument();
    expect(screen.queryByText(/docs\/SETUP\.md/)).not.toBeInTheDocument();
    expect(screen.getByText(/GitHub repository settings/)).toBeInTheDocument();
    expect(screen.queryByText(/\.env\.local/)).not.toBeInTheDocument();
  });
});
