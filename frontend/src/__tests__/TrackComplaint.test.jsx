import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import TrackComplaint from '../pages/citizen/TrackComplaint';
import * as AuthContextModule from '../context/AuthContext';
import { complaintsApi } from '../services/api';

vi.mock('../services/api', () => ({
  complaintsApi: {
    getPublicDocket: vi.fn(),
    list: vi.fn(),
  },
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('TrackComplaint Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders public tracking banner and form for unauthenticated visitors', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      loading: false,
      role: null,
    });

    render(
      <MemoryRouter>
        <TrackComplaint />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /track a complaint/i })).toBeInTheDocument();
    expect(screen.getByText(/public docket tracking/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/1045, or water leak/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /search/i })).toBeInTheDocument();
  });

  it('navigates directly to /citizen/complaints/:id when a numeric docket is submitted', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      loading: false,
      role: null,
    });

    render(
      <MemoryRouter>
        <TrackComplaint />
      </MemoryRouter>
    );

    const input = screen.getByPlaceholderText(/1045, or water leak/i);
    fireEvent.change(input, { target: { value: '#1045' } });

    // When numeric, button text becomes 'Open complaint'
    const submitBtn = screen.getByRole('button', { name: /open complaint/i });
    fireEvent.click(submitBtn);

    expect(mockNavigate).toHaveBeenCalledWith('/citizen/complaints/1045');
  });

  it('displays helpful auth guidance when an unauthenticated visitor searches by keyword', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      loading: false,
      role: null,
    });

    render(
      <MemoryRouter>
        <TrackComplaint />
      </MemoryRouter>
    );

    const input = screen.getByPlaceholderText(/1045, or water leak/i);
    fireEvent.change(input, { target: { value: 'broken streetlight' } });

    const submitBtn = screen.getByRole('button', { name: /search/i });
    fireEvent.click(submitBtn);

    expect(screen.getByRole('alert')).toHaveTextContent(/searching municipal records by keyword requires an account session/i);
    expect(screen.getByRole('link', { name: /sign in to search/i })).toHaveAttribute('href', '/login?redirect=/track');
  });

  it('navigates to /track/:code when a tracking code is submitted', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({ user: null, loading: false, role: null });

    render(
      <MemoryRouter>
        <TrackComplaint />
      </MemoryRouter>
    );

    const input = screen.getByPlaceholderText(/1045, or water leak/i);
    fireEvent.change(input, { target: { value: '7f3a9c21b04e' } });
    fireEvent.click(screen.getByRole('button', { name: /check status/i }));

    expect(mockNavigate).toHaveBeenCalledWith('/track/7F3A9C21B04E');
    expect(complaintsApi.list).not.toHaveBeenCalled();
  });

  it('shows the status-only public docket for a valid tracking code', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({ user: null, loading: false, role: null });
    complaintsApi.getPublicDocket.mockResolvedValue({
      data: {
        success: true,
        complaint: {
          tracking_code: '7F3A9C21B04E',
          title: 'Damaged storm drain cover',
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          category_name: 'Drainage',
          department_name: 'Drainage Department',
          ward_name: 'Ward 10 - Downtown',
          created_at: new Date().toISOString(),
          is_public_view: true,
          history: [{ old_status: null, new_status: 'SUBMITTED', changed_at: new Date().toISOString(), changer_role: 'CITIZEN' }],
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/track/7F3A9C21B04E']}>
        <Routes>
          <Route path="/track/:id" element={<TrackComplaint />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(complaintsApi.getPublicDocket).toHaveBeenCalledWith('7F3A9C21B04E');
    });
    expect(await screen.findByText(/Damaged storm drain cover/i)).toBeInTheDocument();
    expect(screen.getByText(/Tracking code 7F3A9C21B04E/i)).toBeInTheDocument();
    expect(screen.queryByText(/No remarks were added/i)).not.toBeInTheDocument();
  });

  it('reports an unknown tracking code', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({ user: null, loading: false, role: null });
    complaintsApi.getPublicDocket.mockRejectedValue({ response: { status: 404 } });

    render(
      <MemoryRouter initialEntries={['/track/AAAAAAAAAAAA']}>
        <Routes>
          <Route path="/track/:id" element={<TrackComplaint />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/no complaint matches this tracking code/i);
  });
});
