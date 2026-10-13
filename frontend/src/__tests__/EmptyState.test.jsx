import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import EmptyState from '../components/EmptyState';

describe('EmptyState Component', () => {
  it('renders message and title', () => {
    render(<EmptyState title="No data" message="Nothing to show here." />);
    expect(screen.getByText('No data')).toBeDefined();
    expect(screen.getByText('Nothing to show here.')).toBeDefined();
  });
});
