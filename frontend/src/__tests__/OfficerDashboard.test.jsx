import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import OfficerDashboard from '../pages/officer/OfficerDashboard';
import { complaintsApi } from '../services/api';

vi.mock('../services/api', () => ({
  complaintsApi: { list: vi.fn(), updateStatus: vi.fn() },
}));

const complaint = (id, status) => ({
  complaint_id: id, title: `Case ${id}`, status, priority: 'MEDIUM', ward_name: 'Ward 1', category_name: 'Potholes',
  due_date: '2099-01-01T00:00:00Z',
});

describe('Officer status dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    complaintsApi.list.mockResolvedValue({ data: { success: true, data: [
      complaint(1, 'ASSIGNED'), complaint(2, 'IN_PROGRESS'), complaint(3, 'RESOLVED'), complaint(4, 'REJECTED'), complaint(5, 'WITHDRAWN'),
    ] } });
  });

  const renderPage = () => render(<MemoryRouter><OfficerDashboard /></MemoryRouter>);
  const optionValues = () => within(screen.getByLabelText(/target transition status/i)).getAllByRole('option').map((o) => o.value);

  it('offers only the moves the state machine allows', async () => {
    const user = userEvent.setup();
    renderPage();
    const buttons = await screen.findAllByRole('button', { name: /update status/i });
    expect(buttons).toHaveLength(2); // finished, rejected and withdrawn cases have no next step

    await user.click(buttons[0]);
    expect(optionValues()).toEqual(['IN_PROGRESS', 'REJECTED']);
    await user.click(screen.getByRole('button', { name: /cancel/i }));

    await user.click(buttons[1]);
    expect(optionValues()).toEqual(['RESOLVED']);
  });
});
