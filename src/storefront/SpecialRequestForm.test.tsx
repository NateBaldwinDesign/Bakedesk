import { useState } from 'react';
import { Button } from '@mantine/core';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { fail, ok, sentRequests, stubShop } from '../../tests/fakeShop';
import { SpecialRequestForm } from './SpecialRequestForm';

const SHOP = `AKfycb${'s'.repeat(60)}`;

function Harness() {
  const [opened, setOpened] = useState(false);
  return (
    <>
      <Button onClick={() => setOpened(true)}>Special request</Button>
      <SpecialRequestForm shopId={SHOP} opened={opened} onClose={() => setOpened(false)} />
    </>
  );
}

async function openAndFill() {
  await userEvent.click(screen.getByRole('button', { name: 'Special request' }));
  await userEvent.type(await screen.findByRole('textbox', { name: 'Your name' }), 'Ada Baker');
  await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'ada@example.com');
  await userEvent.type(screen.getByRole('textbox', { name: 'What are you looking for?' }), 'A cake for our celebration');
}

beforeEach(() => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Special request', () => {
  it.each(['light', 'dark'] as const)('sends a general message with optional phone and confirms in %s mode', async (colorScheme) => {
    const mock = stubShop({ 'message.send': ok({ sent: true }) });
    renderWithProviders(<Harness />, { colorScheme, accent: '#2255aa' });
    await openAndFill();
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Your request has been sent. The baker will get back to you shortly.')).toBeInTheDocument();
    expect(sentRequests(mock)).toEqual([
      expect.objectContaining({
        action: 'message.send',
        payload: expect.objectContaining({ goodId: '', name: 'Ada Baker', email: 'ada@example.com', phone: '', message: 'A cake for our celebration', website: '' }),
      }),
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it.each(['success', 'failure'] as const)('keeps sending after dismissal and reopens to the %s result without resubmission', async (result) => {
    let finish!: (response: Response) => void;
    const mock = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
    vi.stubGlobal('fetch', mock);
    renderWithProviders(<Harness />);
    await openAndFill();
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    const loader = await screen.findByRole('status', { name: 'Sending your request' });
    expect(loader).toHaveAttribute('aria-busy', 'true');
    expect(loader.querySelector('svg')).toBeInTheDocument();
    expect(screen.queryByText('Request sent')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close special request' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'Special request' }));
    expect(await screen.findByText('Sending your request…')).toBeInTheDocument();
    expect(mock).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    delete window.dataLayer;
    await act(async () => finish(Response.json({
      ...(result === 'success' ? ok({ sent: true }) : fail('RATE_LIMITED', 'Please wait a minute before trying again.')),
      version: '0.2.0', serverTime: '2026-11-30T12:00:00Z',
    })));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Special request' }));
    if (result === 'success') {
      expect(await screen.findByText('Request sent')).toBeInTheDocument();
      expect(window.dataLayer).toEqual([{ event: 'generate_lead', lead_source: 'special_request' }]);
    } else {
      expect(await screen.findByRole('alert')).toHaveTextContent('Please wait a minute');
      expect(window.dataLayer).toBeUndefined();
      expect(screen.getByRole('textbox', { name: 'Your name' })).toHaveValue('Ada Baker');
      expect(screen.getByRole('textbox', { name: 'What are you looking for?' })).toHaveValue('A cake for our celebration');
    }
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('requires a name, valid email and request, even when a phone is supplied', async () => {
    const mock = stubShop({});
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Special request' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Please add your name.')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Your name' }), 'Ada');
    await userEvent.type(screen.getByRole('textbox', { name: 'Phone (optional)' }), '5551234567');
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Please add your email.')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'not-an-email');
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Please use an email address like you@example.com.')).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('textbox', { name: 'Email' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'ada@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Please write your message.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'What are you looking for?' })).toHaveAttribute('maxlength', '1000');
    fireEvent.change(screen.getByRole('textbox', { name: 'What are you looking for?' }), { target: { value: 'x'.repeat(1001) } });
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/1000/)).toBeInTheDocument();
    expect(mock).not.toHaveBeenCalled();
  });

  it('preserves input after a network error and retries only when asked', async () => {
    const mock = vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(Response.json({
      ...ok({ sent: true }), version: '0.2.0', serverTime: '2026-11-30T12:00:00Z',
    }));
    vi.stubGlobal('fetch', mock);
    renderWithProviders(<Harness />);
    await openAndFill();
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the shop');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveValue('ada@example.com');
    expect(mock).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Request sent')).toBeInTheDocument();
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it('does not claim success for sent: false', async () => {
    stubShop({ 'message.send': ok({ sent: false }) });
    renderWithProviders(<Harness />);
    await openAndFill();
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The shop sent an answer this app does not understand');
    expect(screen.queryByText('Request sent')).not.toBeInTheDocument();
  });

  it('keeps the draft on close and prevents sending offline', async () => {
    const mock = stubShop({});
    renderWithProviders(<Harness />);
    await openAndFill();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => window.dispatchEvent(new Event('offline')));
    await userEvent.click(screen.getByRole('button', { name: 'Special request' }));
    await screen.findByRole('textbox', { name: 'Your name' });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('textbox', { name: 'Your name' })).toHaveValue('Ada Baker');
    expect(within(dialog).getByRole('button', { name: 'Send request' })).toBeDisabled();
    expect(within(dialog).getByText(/Connect to the internet/)).toBeInTheDocument();
    expect(mock).not.toHaveBeenCalled();
  });
});
