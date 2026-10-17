import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReportProblem from '../pages/citizen/ReportProblem';
import { categoriesApi, wardsApi, complaintsApi } from '../services/api';
import { ToastProvider } from '../context/ToastContext';

// Mock Leaflet and React-Leaflet
vi.mock('leaflet', () => {
  function DivIcon() {
    return {};
  }
  return {
    default: {
      DivIcon,
    },
    DivIcon,
  };
});

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="mock-map">{children}</div>,
  TileLayer: () => <div data-testid="mock-tile" />,
  Marker: () => <div data-testid="mock-marker" />,
  useMapEvents: () => ({}),
  useMap: () => ({ setView: vi.fn(), getZoom: () => 15 }),
}));

// Mock API services
vi.mock('../services/api', () => ({
  categoriesApi: {
    list: vi.fn(),
  },
  wardsApi: {
    list: vi.fn(),
  },
  complaintsApi: {
    create: vi.fn(),
  },
}));

describe('ReportProblem Form Validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    categoriesApi.list.mockResolvedValue({
      data: {
        success: true,
        data: [{ category_id: 1, category_name: 'Potholes & Roads', category_group: 'Roads' }],
      },
    });
    wardsApi.list.mockResolvedValue({
      data: {
        success: true,
        data: [{ ward_id: 10, ward_name: 'Ward 10 - Downtown', zone: 'Central' }],
      },
    });
  });

  const renderComponent = () =>
    render(
      <MemoryRouter>
        <ToastProvider>
          <ReportProblem />
        </ToastProvider>
      </MemoryRouter>
    );

  it('loads categories and wards into form dropdowns', async () => {
    renderComponent();

    await waitFor(() => {
      expect(categoriesApi.list).toHaveBeenCalled();
      expect(wardsApi.list).toHaveBeenCalled();
    });

    expect(screen.getByText(/Potholes & Roads/i)).toBeInTheDocument();
    expect(screen.getByText(/Ward 10 - Downtown/i)).toBeInTheDocument();
  });

  it('validates title minimum length (at least 5 characters)', async () => {
    renderComponent();

    await waitFor(() => expect(screen.getByText(/Potholes & Roads/i)).toBeInTheDocument());

    const titleInput = screen.getByPlaceholderText(/Deep pothole outside the bus stop/i);
    const descInput = screen.getByPlaceholderText(/How big is it/i);
    const submitBtn = screen.getByRole('button', { name: /Send complaint/i });

    // Set title with less than 5 characters
    fireEvent.change(titleInput, { target: { value: 'Fix' } });
    fireEvent.change(descInput, { target: { value: 'This is a detailed description of the pothole.' } });
    fireEvent.click(submitBtn);

    expect(screen.getByText('Complaint title must be at least 5 characters long.')).toBeInTheDocument();
    expect(complaintsApi.create).not.toHaveBeenCalled();
  });

  it('validates description minimum length (at least 10 characters)', async () => {
    renderComponent();

    await waitFor(() => expect(screen.getByText(/Potholes & Roads/i)).toBeInTheDocument());

    const titleInput = screen.getByPlaceholderText(/Deep pothole outside the bus stop/i);
    const descInput = screen.getByPlaceholderText(/How big is it/i);
    const submitBtn = screen.getByRole('button', { name: /Send complaint/i });

    fireEvent.change(titleInput, { target: { value: 'Deep Pothole on 5th Ave' } });
    fireEvent.change(descInput, { target: { value: 'Short' } });
    fireEvent.click(submitBtn);

    expect(screen.getByText('Complaint description must be at least 10 characters long.')).toBeInTheDocument();
    expect(complaintsApi.create).not.toHaveBeenCalled();
  });

  it('rejects unsupported image file types', async () => {
    renderComponent();

    await waitFor(() => expect(screen.getByText(/Potholes & Roads/i)).toBeInTheDocument());

    const fileInput = screen.getByLabelText(/Choose a photo of the problem/i);
    const invalidFile = new File(['dummy content'], 'document.pdf', { type: 'application/pdf' });

    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    expect(screen.getByText('Invalid file format. Only JPEG, PNG, and WebP images are accepted.')).toBeInTheDocument();
  });

  it('submits valid complaint and sends multipart form data', async () => {
    complaintsApi.create.mockResolvedValue({
      data: {
        success: true,
        data: { complaint_id: 1045, title: 'Deep Pothole on 5th Ave' },
      },
    });

    renderComponent();

    await waitFor(() => expect(screen.getByText(/Potholes & Roads/i)).toBeInTheDocument());

    const titleInput = screen.getByPlaceholderText(/Deep pothole outside the bus stop/i);
    const descInput = screen.getByPlaceholderText(/How big is it/i);
    const submitBtn = screen.getByRole('button', { name: /Send complaint/i });

    fireEvent.change(titleInput, { target: { value: 'Deep Pothole on 5th Ave' } });
    fireEvent.change(descInput, { target: { value: 'Dangerous road hazard right in front of municipal bus stop.' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(complaintsApi.create).toHaveBeenCalled();
      const sentFormData = complaintsApi.create.mock.calls[0][0];
      expect(sentFormData.get('title')).toBe('Deep Pothole on 5th Ave');
      expect(sentFormData.get('description')).toBe('Dangerous road hazard right in front of municipal bus stop.');
    });
  });
});
