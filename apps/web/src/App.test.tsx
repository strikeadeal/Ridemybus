import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { SafeUpdateController } from './pwa/safeUpdate';

describe('mode shell', () => {
  it('opens local mode from the home screen without changing its game setup', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /play locally/i }));

    expect(screen.getByText(/who's playing tonight/i)).toBeInTheDocument();
  });

  it('opens a normalized room route from a GitHub Pages deep link', () => {
    window.history.replaceState(null, '', '/Ridemybus/?room=abc234');

    render(<App />);

    expect(screen.getByRole('heading', { name: /you’ve been invited/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/room code/i)).toHaveValue('ABC234');
    expect(window.location.pathname).toBe('/Ridemybus/');
  });

  it('offers all four entry actions from home', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: /play online/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /join with code/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play locally/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /house rules/i })).toBeInTheDocument();
  });

  it('returns from local setup without altering browser history', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /play locally/i }));

    await user.click(screen.getByRole('button', { name: /back to home/i }));

    expect(screen.getByRole('heading', { name: /ride the bus/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/Ridemybus/');
  });

  it('keeps updates safe while local play is still on its roster', async () => {
    const user = userEvent.setup();
    const safety: boolean[] = [];
    const updateController: SafeUpdateController = {
      setSafe: safe => safety.push(safe),
      setWaitingUpdate: () => undefined,
    };
    render(<App updateController={updateController} />);

    await user.click(screen.getByRole('button', { name: /play locally/i }));

    expect(safety.at(-1)).toBe(true);
  });

  it('requires user acceptance before activating a waiting update', async () => {
    const acceptUpdate = vi.fn(async () => undefined);
    let announce: () => void = () => undefined;
    render(<App registerUpdates={callback => { announce = callback; }} acceptUpdate={acceptUpdate} />);
    announce();
    expect(await screen.findByRole('button', { name: 'Update ready' })).toBeInTheDocument();
    expect(acceptUpdate).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Update ready' }));
    expect(acceptUpdate).toHaveBeenCalledOnce();
  });

  it('defers a waiting update while an online room is not in a safe state', async () => {
    window.history.replaceState(null, '', '/Ridemybus/?room=ABC234');
    const acceptUpdate = vi.fn(async () => undefined);
    let announce: () => void = () => undefined;
    render(<App registerUpdates={callback => { announce = callback; }} acceptUpdate={acceptUpdate} />);
    announce();
    expect(screen.queryByRole('button', { name: 'Update ready' })).not.toBeInTheDocument();
    expect(acceptUpdate).not.toHaveBeenCalled();
    window.history.replaceState(null, '', '/Ridemybus/');
  });
});
