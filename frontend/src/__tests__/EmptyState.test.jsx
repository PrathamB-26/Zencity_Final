import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import EmptyState from '../components/EmptyState';

describe('EmptyState Component', () => {
  it('renders message and title', () => {
    render(<EmptyState title="No data" message="Nothing to show here." />);
    expect(screen.getByText('No data')).toBeDefined();
    expect(screen.getByText('Nothing to show here.')).toBeDefined();
  });

  it('renders action button with onAction click handler', () => {
    const handleAction = vi.fn();
    render(
      <EmptyState
        title="No complaints"
        description="Nothing here."
        actionText="Report now"
        onAction={handleAction}
      />
    );
    const btn = screen.getByRole('button', { name: 'Report now' });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(handleAction).toHaveBeenCalledTimes(1);
  });

  it('renders action button as link when actionTo is provided', () => {
    render(
      <MemoryRouter>
        <EmptyState
          title="No complaints"
          description="Nothing here."
          actionText="Report problem"
          actionTo="/citizen/report"
        />
      </MemoryRouter>
    );
    const link = screen.getByRole('link', { name: 'Report problem' });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/citizen/report');
  });
});
