import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import ComplaintPhoto from '../components/ComplaintPhoto';
import { complaintsApi } from '../services/api';

vi.mock('../services/api', () => ({ complaintsApi: { getPhotoBlob: vi.fn() } }));

describe('ComplaintPhoto', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:photo-1');
    URL.revokeObjectURL = vi.fn();
  });

  it('loads the photo through the authenticated API and frees the object URL on unmount', async () => {
    complaintsApi.getPhotoBlob.mockResolvedValue({ data: new Blob(['x'], { type: 'image/png' }) });
    const { unmount } = render(<ComplaintPhoto complaintId={42} alt="Pothole photo" />);

    const img = await screen.findByAltText('Pothole photo');
    expect(complaintsApi.getPhotoBlob).toHaveBeenCalledWith(42);
    expect(img).toHaveAttribute('src', 'blob:photo-1');

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo-1');
  });

  it('renders nothing when the photo cannot be loaded', async () => {
    complaintsApi.getPhotoBlob.mockRejectedValue({ response: { status: 403 } });
    const { container } = render(<ComplaintPhoto complaintId={7} alt="Hidden" />);
    await waitFor(() => expect(complaintsApi.getPhotoBlob).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('lets the caller wrap the image', async () => {
    complaintsApi.getPhotoBlob.mockResolvedValue({ data: new Blob(['x']) });
    render(<ComplaintPhoto complaintId={1} alt="Wrapped">{(img) => <figure data-testid="frame">{img}</figure>}</ComplaintPhoto>);
    expect(await screen.findByTestId('frame')).toContainElement(screen.getByAltText('Wrapped'));
  });
});
