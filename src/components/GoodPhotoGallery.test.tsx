import { fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { GoodPhotoGallery } from './GoodPhotoGallery';

const urls = ['https://example.com/front.jpg', 'https://example.com/inside.jpg', 'https://example.com/side.jpg'];
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function viewport() {
  const element = screen.getByRole('group', { name: 'Sourdough photos' });
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: 300 });
  Object.defineProperty(element, 'scrollTo', { configurable: true, value: vi.fn(({ left }: ScrollToOptions) => {
    element.scrollLeft = Number(left);
    fireEvent.scroll(element);
  }) });
  return element;
}

function ChangingGallery() {
  const [pictures, setPictures] = useState(urls);
  return <>
    <button onClick={() => setPictures([urls[0]!])}>Show one</button>
    <button onClick={() => setPictures([])}>Show none</button>
    <button onClick={() => setPictures(urls)}>Show all</button>
    <GoodPhotoGallery name="Sourdough" urls={pictures} kind="bread" />
  </>;
}

describe('GoodPhotoGallery', () => {
  it('uses instant navigation for reduced motion and retains position when resized', async () => {
    const media = window.matchMedia;
    vi.stubGlobal('matchMedia', (query: string) => ({ ...media(query), matches: query.includes('prefers-reduced-motion') }));
    let resize: (() => void) | undefined;
    class TestResizeObserver implements ResizeObserver {
      constructor(private callback: ResizeObserverCallback) {}
      observe(target: Element) {
        if (target.getAttribute('aria-roledescription') === 'carousel') resize = () => this.callback([], this);
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', TestResizeObserver);
    renderWithProviders(<GoodPhotoGallery name="Sourdough" urls={urls} kind="bread" />);
    const track = viewport();
    await userEvent.click(screen.getByRole('button', { name: 'Show photo 3 of 3' }));
    expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 600, behavior: 'instant' });
    Object.defineProperty(track, 'clientWidth', { configurable: true, value: 600 });
    resize?.();
    expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 1200, behavior: 'instant' });
    expect(screen.getByRole('status', { name: 'Photo position' })).toHaveTextContent('Photo 3 of 3');
  });

  it.each(['light', 'dark'] as const)('supports arrows, dots and keyboard with quiet end stops (%s)', async (colorScheme) => {
    renderWithProviders(<GoodPhotoGallery name="Sourdough" urls={urls} kind="bread" />, { colorScheme, accent: '#2255aa' });
    const user = userEvent.setup();
    const track = viewport();
    expect(screen.getByRole('button', { name: 'Previous photo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Show photo 1 of 3' })).toHaveAttribute('aria-current', 'true');
    await user.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(track.scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ left: 300 }));
    expect(screen.getByRole('status')).toHaveTextContent('Photo 2 of 3');
    await user.click(screen.getByRole('button', { name: 'Show photo 3 of 3' }));
    expect(screen.getByRole('button', { name: 'Next photo' })).toBeDisabled();
    fireEvent.keyDown(track, { key: 'Home' });
    expect(screen.getByRole('status')).toHaveTextContent('Photo 1 of 3');
    fireEvent.keyDown(track, { key: 'ArrowRight' });
    fireEvent.keyDown(track, { key: 'ArrowLeft' });
    expect(screen.getByRole('status')).toHaveTextContent('Photo 1 of 3');
    fireEvent.keyDown(track, { key: 'End' });
    expect(screen.getByRole('status')).toHaveTextContent('Photo 3 of 3');
    expect(screen.queryByRole('button', { name: /play/i })).not.toBeInTheDocument();
  });

  it('updates the active position after native scrolling and can navigate past an image error', async () => {
    renderWithProviders(<GoodPhotoGallery name="Sourdough" urls={urls} kind="bread" />);
    const track = viewport();
    track.scrollLeft = 600;
    fireEvent.scroll(track);
    expect(screen.getByRole('button', { name: 'Show photo 3 of 3' })).toHaveAttribute('aria-current', 'true');
    fireEvent.error(screen.getByRole('img', { name: 'Sourdough, photo 3 of 3' }));
    expect(screen.getByText('Getting your photo ready…')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Previous photo' }));
    expect(screen.getByRole('status')).toHaveTextContent('Photo 2 of 3');
  });

  it('keeps a legacy single image simple, shows the stand-in for none, and resets when the list changes', () => {
    const { container } = renderWithProviders(<ChangingGallery />);
    const track = viewport();
    track.scrollLeft = 600;
    fireEvent.scroll(track);
    fireEvent.click(screen.getByRole('button', { name: 'Show one' }));
    expect(screen.getByRole('img', { name: 'Sourdough' })).toHaveAttribute('src', urls[0]);
    expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show none' }));
    expect(container.querySelector('[data-stand-in="bread"]')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getByRole('status')).toHaveTextContent('Photo 1 of 3');
    expect(within(screen.getByRole('group', { name: 'Sourdough photos' })).getAllByRole('img', { hidden: true })).toHaveLength(2);
  });
});
