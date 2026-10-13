import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import KpiCard from '../components/KpiCard';

describe('KpiCard Component', () => {
  it('renders label and value', () => {
    render(<KpiCard label="Total Complaints" value={142} />);
    expect(screen.getByText('Total Complaints')).toBeDefined();
    expect(screen.getByText('142')).toBeDefined();
  });

  it('renders 0 without crashing', () => {
    render(<KpiCard label="Overdue" value={0} />);
    expect(screen.getByText('0')).toBeDefined();
  });
});
