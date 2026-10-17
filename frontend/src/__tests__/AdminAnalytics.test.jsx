import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AnalyticsKpiGrid from '../pages/admin/analytics/AnalyticsKpiGrid';

describe('Admin AnalyticsKpiGrid Component', () => {
  const sampleKpis = {
    total_complaints: 120,
    resolved_complaints: 96,
    resolution_rate: 80,
    pending_complaints: 14,
    in_progress_complaints: 10,
    rejected_complaints: 0,
    average_resolution_time_days: 2.4,
    average_resolution_time_hours: 58,
    average_citizen_rating: 4.65,
  };

  it('renders key figures and resolution percentage accurately', () => {
    render(
      <MemoryRouter>
        <AnalyticsKpiGrid
          kpis={sampleKpis}
          overdueCount={3}
          generatedAt="2026-10-14T10:00:00Z"
          onRefresh={() => {}}
          refreshing={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /dashboard/i })).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/3 complaints are past their due date/i);
    expect(screen.getByText('4.65')).toBeInTheDocument();
  });

  it('displays all open complaints within SLA when overdue count is zero', () => {
    render(
      <MemoryRouter>
        <AnalyticsKpiGrid
          kpis={sampleKpis}
          overdueCount={0}
          generatedAt="2026-10-14T10:00:00Z"
          onRefresh={() => {}}
          refreshing={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/every open complaint is within its due date/i)).toBeInTheDocument();
  });
});
