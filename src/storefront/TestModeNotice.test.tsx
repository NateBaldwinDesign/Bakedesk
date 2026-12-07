import { afterEach, describe, expect, it } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { readTestCode, resetTestMode, testLinkExpired } from './testMode';
import { TestModeNotice } from './TestModeNotice';

const CODE = 'T'.repeat(32);

describe('TestModeNotice (TEST-01)', () => {
  afterEach(() => {
    window.location.hash = '';
    resetTestMode();
  });

  it.each(['light', 'dark'] as const)('says the page is in test mode and lets the baker leave (%s)', async (colorScheme) => {
    window.location.hash = `#/?test=${CODE}`;
    renderWithProviders(
      <MemoryRouter>
        <TestModeNotice testMode />
      </MemoryRouter>,
      { colorScheme },
    );
    expect(screen.getByText('Test mode')).toBeInTheDocument();
    expect(readTestCode()).toBe(CODE);
    await userEvent.click(screen.getByRole('button', { name: 'Leave test mode' }));
    expect(readTestCode()).toBeNull();
  });

  it('says when the test link no longer works, and shows nothing otherwise', () => {
    renderWithProviders(
      <MemoryRouter>
        <TestModeNotice testMode={false} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('status')).toBeNull();
    act(() => testLinkExpired());
    expect(screen.getByText('This test link no longer works')).toBeInTheDocument();
  });
});
