import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, Text } from '@mantine/core';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { SidePanel } from './SidePanel';

const LONG = 'A very long title for a good that keeps going and going so it has to wrap onto more lines';

describe('SidePanel', () => {
  it.each(['light', 'dark'] as const)('keeps the title and footer fixed while only the middle scrolls (%s mode)', async (colorScheme) => {
    const onClose = vi.fn();
    renderWithProviders(
      <SidePanel opened onClose={onClose} title={LONG} footer={<Button>Add to order</Button>}>
        <Text>Lots of details</Text>
      </SidePanel>,
      { colorScheme, accent: '#2255AA' },
    );
    const panel = await screen.findByRole('dialog', { name: LONG });
    const scroller = panel.querySelector('.mantine-ScrollArea-viewport');
    expect(scroller).not.toBeNull();
    expect(within(scroller as HTMLElement).getByText('Lots of details')).toBeInTheDocument();
    expect(within(scroller as HTMLElement).queryByRole('button', { name: 'Add to order' })).not.toBeInTheDocument();
    expect(within(panel).getByRole('heading', { level: 2, name: LONG })).toBeInTheDocument();
    // Not the bottom-sheet look, which turns into a centered dialog on wider screens.
    expect(panel.className).not.toMatch(/sheet/);

    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('slides in even when it is shown already open, as the good panel and cart are', async () => {
    renderWithProviders(
      <SidePanel opened onClose={() => {}} title="Apple Pie">
        <Text>Details</Text>
      </SidePanel>,
    );
    // Mantine only plays the entry animation when `opened` turns from false to true.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('dialog', { name: 'Apple Pie' })).toBeInTheDocument();
  });

  it('opens at the large size', async () => {
    renderWithProviders(
      <SidePanel opened onClose={() => {}} title="Apple Pie">
        <Text>Details</Text>
      </SidePanel>,
    );
    await screen.findByRole('dialog', { name: 'Apple Pie' });
    expect(document.querySelector('[style*="--drawer-size: var(--drawer-size-lg)"]')).not.toBeNull();
  });

  it('leaves the footer out when there is none', async () => {
    renderWithProviders(
      <SidePanel opened onClose={() => {}} title="Your cart">
        <Text>Nothing here yet</Text>
      </SidePanel>,
    );
    const panel = await screen.findByRole('dialog', { name: 'Your cart' });
    expect(panel.querySelector('[data-panel-footer]')).toBeNull();
  });
});
