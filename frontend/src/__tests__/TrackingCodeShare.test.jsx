import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import TrackingCodeShare from '../components/TrackingCodeShare';

const renderShare = () => render(<MemoryRouter><TrackingCodeShare code="FCD0495AD797" /></MemoryRouter>);

describe('TrackingCodeShare', () => {
  afterEach(() => vi.restoreAllMocks());

  it('links to the public tracking page', () => {
    renderShare();
    expect(screen.getByRole('link', { name: 'FCD0495AD797' }).getAttribute('href')).toBe('/track/FCD0495AD797');
  });

  it('copies the code and confirms it', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    renderShare();
    await user.click(screen.getByRole('button', { name: /copy tracking code/i }));
    expect(writeText).toHaveBeenCalledWith('FCD0495AD797');
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('tells the user when the clipboard refuses', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('NotAllowedError'));
    renderShare();
    await user.click(screen.getByRole('button', { name: /copy tracking code/i }));
    await waitFor(() => expect(screen.getByText(/Couldn.t copy/)).toBeInTheDocument());
  });
});
