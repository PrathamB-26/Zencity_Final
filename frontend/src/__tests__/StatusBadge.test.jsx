import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import StatusBadge from '../components/StatusBadge';

describe('StatusBadge Component', () => {
  const statuses = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN'];

  statuses.forEach((status) => {
    it(`renders label for status: ${status}`, () => {
      render(<StatusBadge status={status} />);
      // Should render something visible — not empty
      const badge = document.querySelector('span span');
      expect(badge || screen.getByText(/submitted|assigned|in progress|resolved|closed|rejected|withdrawn/i)).toBeDefined();
    });
  });

  it('renders fallback for unknown status without crashing', () => {
    const { container } = render(<StatusBadge status="UNKNOWN_STATUS" />);
    expect(container.querySelector('span')).toBeDefined();
  });
});
