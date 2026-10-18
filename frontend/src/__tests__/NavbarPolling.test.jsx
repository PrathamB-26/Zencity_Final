import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Navbar from '../layout/Navbar';
import * as AuthContextModule from '../context/AuthContext';
import { notificationsApi } from '../services/api';

vi.mock('../services/api', () => ({
  notificationsApi: { getUnreadCount: vi.fn() },
}));
vi.mock('../components/ThemeToggle', () => ({ default: () => null }));

function setVisibility(state) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('Navbar unread-count polling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    notificationsApi.getUnreadCount.mockResolvedValue({ data: { success: true, unread_count: 2 } });
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 14, name: 'Citizen One', role: 'CITIZEN' }, role: 'CITIZEN', logout: vi.fn(),
    });
    setVisibility('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('polls while visible, stops while hidden, and refreshes on return', async () => {
    render(<MemoryRouter><Navbar onToggleSidebar={() => {}} /></MemoryRouter>);
    expect(notificationsApi.getUnreadCount).toHaveBeenCalledTimes(1);

    await act(async () => { vi.advanceTimersByTime(30000); });
    expect(notificationsApi.getUnreadCount).toHaveBeenCalledTimes(2);

    act(() => setVisibility('hidden'));
    await act(async () => { vi.advanceTimersByTime(120000); });
    expect(notificationsApi.getUnreadCount).toHaveBeenCalledTimes(2);

    act(() => setVisibility('visible'));
    expect(notificationsApi.getUnreadCount).toHaveBeenCalledTimes(3);
    await act(async () => { vi.advanceTimersByTime(30000); });
    expect(notificationsApi.getUnreadCount).toHaveBeenCalledTimes(4);
  });
});
