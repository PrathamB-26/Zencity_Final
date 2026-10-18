import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ComplaintDetails from '../pages/citizen/ComplaintDetails';
import { complaintsApi, feedbackApi } from '../services/api';
import { ToastProvider } from '../context/ToastContext';
import * as AuthContextModule from '../context/AuthContext';

// Mock Leaflet and React-Leaflet
vi.mock('leaflet', () => {
  function DivIcon() {
    return {};
  }
  return {
    default: { DivIcon },
    DivIcon,
  };
});

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="mock-map">{children}</div>,
  TileLayer: () => <div data-testid="mock-tile" />,
  Marker: () => <div data-testid="mock-marker" />,
  Popup: ({ children }) => <div data-testid="mock-popup">{children}</div>,
}));

// Mock API services
vi.mock('../services/api', () => ({
  complaintsApi: {
    getById: vi.fn(),
    getPhotoBlob: vi.fn().mockRejectedValue(new Error('no photo')),
    getPublicDocket: vi.fn(),
    withdraw: vi.fn(),
    reopen: vi.fn(),
  },
  feedbackApi: {
    getByComplaint: vi.fn(),
    create: vi.fn(),
  },
}));

describe('ComplaintDetails Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    feedbackApi.getByComplaint.mockResolvedValue({
      data: { success: true, feedback: null },
    });
  });

  const renderComponent = (initialRoute = '/citizen/complaints/1045') =>
    render(
      <MemoryRouter initialEntries={[initialRoute]}>
        <ToastProvider>
          <Routes>
            <Route path="/citizen/complaints/:id" element={<ComplaintDetails />} />
            <Route path="/admin/complaints/:id" element={<ComplaintDetails />} />
            <Route path="/officer/complaints/:id" element={<ComplaintDetails />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    );

  it('asks unauthenticated visitors to sign in and never loads the record by number', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      loading: false,
      role: null,
    });

    renderComponent('/citizen/complaints/1045');

    expect(await screen.findByText(/Sign in to open complaint #1045/i)).toBeInTheDocument();
    expect(complaintsApi.getById).not.toHaveBeenCalled();
    expect(complaintsApi.getPublicDocket).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: /Track with a code/i }).getAttribute('href')).toBe('/track');
  });

  it('shows an error instead of a public fallback when the user may not view the complaint', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 42, role: 'CITIZEN' },
      loading: false,
      role: 'CITIZEN',
    });
    complaintsApi.getById.mockRejectedValue({
      response: { status: 403, data: { message: 'Forbidden: You can only view your own complaints.' } },
    });

    renderComponent('/citizen/complaints/7');

    expect(await screen.findByText(/isn.t available to your account/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Track with a code/i }).getAttribute('href')).toBe('/track');
    expect(complaintsApi.getPublicDocket).not.toHaveBeenCalled();
  });

  it('says a complaint does not exist on 404', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 42, role: 'CITIZEN' },
      loading: false,
      role: 'CITIZEN',
    });
    complaintsApi.getById.mockRejectedValue({ response: { status: 404, data: { message: 'Complaint not found.' } } });

    renderComponent('/citizen/complaints/999999');

    expect(await screen.findByText(/Complaint #999999 doesn.t exist/i)).toBeInTheDocument();
  });

  it('shows the public tracking code to the owner', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 42, role: 'CITIZEN' },
      loading: false,
      role: 'CITIZEN',
    });
    complaintsApi.getById.mockResolvedValue({
      data: {
        success: true,
        complaint: {
          complaint_id: 1045,
          tracking_code: '7F3A9C21B04E',
          user_id: 42,
          title: 'Overflowing bin',
          description: 'Bin has not been emptied for a week.',
          status: 'ASSIGNED',
          priority: 'MEDIUM',
          category_name: 'Garbage',
          department_name: 'Sanitation',
          ward_name: 'Ward 1',
          created_at: new Date().toISOString(),
        },
      },
    });

    renderComponent('/citizen/complaints/1045');

    const codeLink = await screen.findByRole('link', { name: '7F3A9C21B04E' });
    expect(codeLink.getAttribute('href')).toBe('/track/7F3A9C21B04E');
  });

  it('renders authenticated citizen view with owner controls and back link', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 42, role: 'CITIZEN' },
      loading: false,
      role: 'CITIZEN',
    });

    complaintsApi.getById.mockResolvedValue({
      data: {
        success: true,
        complaint: {
          complaint_id: 1045,
          user_id: 42,
          title: 'Broken street lamp on 4th Ave',
          description: 'Street light has been flickering and completely dark at night.',
          status: 'SUBMITTED',
          priority: 'MEDIUM',
          category_name: 'Street Lighting',
          department_name: 'Electricity and Lighting',
          ward_name: 'Ward 4 - Green Park',
          created_at: new Date().toISOString(),
          timeline: [],
        },
      },
    });

    renderComponent('/citizen/complaints/1045');

    await waitFor(() => {
      expect(complaintsApi.getById).toHaveBeenCalledWith('1045');
    });

    expect(screen.getByText(/Broken street lamp on 4th Ave/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Edit/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Withdraw/i })).toBeInTheDocument();

    const backLink = screen.getByRole('link', { name: /My complaints/i });
    expect(backLink).toBeInTheDocument();
    expect(backLink.getAttribute('href')).toBe('/citizen/complaints');
  });

  it('renders admin view with link to All complaints', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 99, role: 'ADMIN' },
      loading: false,
      role: 'ADMIN',
    });

    complaintsApi.getById.mockResolvedValue({
      data: {
        success: true,
        complaint: {
          complaint_id: 1045,
          user_id: 42,
          title: 'Major water pipeline leak',
          description: 'High pressure leak flooding the service lane.',
          status: 'ASSIGNED',
          priority: 'CRITICAL',
          category_name: 'Water Supply',
          department_name: 'Water and Drainage',
          officer_name: 'Officer Rajesh Kumar',
          ward_name: 'Ward 2 - Riverside',
          created_at: new Date().toISOString(),
          timeline: [],
        },
      },
    });

    renderComponent('/admin/complaints/1045');

    await waitFor(() => {
      expect(complaintsApi.getById).toHaveBeenCalledWith('1045');
    });

    expect(screen.getByText(/Major water pipeline leak/i)).toBeInTheDocument();
    expect(screen.getByText(/Officer Rajesh Kumar/i)).toBeInTheDocument();

    const backLink = screen.getByRole('link', { name: /All complaints/i });
    expect(backLink).toBeInTheDocument();
    expect(backLink.getAttribute('href')).toBe('/admin/complaints');
  });

  it('renders officer view with link to Assigned complaints', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 12, role: 'OFFICER' },
      loading: false,
      role: 'OFFICER',
    });

    complaintsApi.getById.mockResolvedValue({
      data: {
        success: true,
        complaint: {
          complaint_id: 1045,
          user_id: 42,
          title: 'Road subsidence after heavy rain',
          description: 'Asphalt cave-in forming near intersection.',
          status: 'ASSIGNED',
          priority: 'HIGH',
          category_name: 'Potholes & Roads',
          department_name: 'Roads & Infrastructure',
          officer_id: 12,
          officer_name: 'Officer Meera Patel',
          ward_name: 'Ward 8 - North Heights',
          created_at: new Date().toISOString(),
          timeline: [],
        },
      },
    });

    renderComponent('/officer/complaints/1045');

    await waitFor(() => {
      expect(complaintsApi.getById).toHaveBeenCalledWith('1045');
    });

    expect(screen.getByText(/Road subsidence after heavy rain/i)).toBeInTheDocument();

    const backLink = screen.getByRole('link', { name: /Assigned complaints/i });
    expect(backLink).toBeInTheDocument();
    expect(backLink.getAttribute('href')).toBe('/officer/assigned');
  });

  it('renders role-appropriate return link in error state', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 99, role: 'ADMIN' },
      loading: false,
      role: 'ADMIN',
    });

    complaintsApi.getById.mockRejectedValue(new Error('Complaint not found'));

    renderComponent('/admin/complaints/9999');

    await waitFor(() => {
      expect(screen.getByText(/We couldn’t open this complaint/i)).toBeInTheDocument();
    });

    const returnLink = screen.getByRole('link', { name: /Back to all complaints/i });
    expect(returnLink).toBeInTheDocument();
    expect(returnLink.getAttribute('href')).toBe('/admin/complaints');
  });
});
