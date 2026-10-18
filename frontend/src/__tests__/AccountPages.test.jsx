import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ProfilePage from '../pages/citizen/ProfilePage';
import SettingsPage from '../pages/admin/SettingsPage';
import App from '../App';
import { ToastProvider } from '../context/ToastContext';
import * as AuthContextModule from '../context/AuthContext';
import { authApi } from '../services/api';

vi.mock('../services/api', () => ({
  authApi: {
    updateMe: vi.fn(),
    changePassword: vi.fn(),
  },
}));

const USER = { user_id: 14, name: 'Citizen One', email: 'citizen1@zencity.local', phone: '', role: 'CITIZEN' };

function mockAuth(overrides = {}) {
  const auth = {
    user: USER,
    role: 'CITIZEN',
    loading: false,
    updateUser: vi.fn(),
    replaceToken: vi.fn(),
    ...overrides,
  };
  vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue(auth);
  return auth;
}

const renderProfile = () => render(
  <MemoryRouter>
    <ToastProvider>
      <ProfilePage />
    </ToastProvider>
  </MemoryRouter>
);

describe('Profile page', () => {
  beforeEach(() => vi.clearAllMocks());

  it('saves name and phone and updates the cached user', async () => {
    const user = userEvent.setup();
    const auth = mockAuth();
    const saved = { ...USER, name: 'Citizen Renamed', phone: '+91 98765 43210' };
    authApi.updateMe.mockResolvedValue({ data: { success: true, user: saved } });
    renderProfile();

    const name = screen.getByLabelText('Full name');
    await user.clear(name);
    await user.type(name, 'Citizen Renamed');
    await user.type(screen.getByLabelText('Phone'), '+91 98765 43210');
    await user.click(screen.getByRole('button', { name: /save details/i }));

    await waitFor(() => expect(authApi.updateMe).toHaveBeenCalledWith({ name: 'Citizen Renamed', phone: '+91 98765 43210' }));
    expect(auth.updateUser).toHaveBeenCalledWith(saved);
  });

  it('validates the change-password form before calling the API', async () => {
    const user = userEvent.setup();
    mockAuth();
    renderProfile();

    await user.type(screen.getByLabelText('Current password'), 'OriginalPass#1');
    await user.type(screen.getByLabelText('New password'), 'short');
    await user.type(screen.getByLabelText('Confirm new password'), 'different');
    await user.click(screen.getByRole('button', { name: /^change password$/i }));

    expect(await screen.findByText(/at least 8 characters\./i, { selector: 'p[id$="-error"]' })).toBeInTheDocument();
    expect(screen.getByText(/do not match/i)).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('New password').getAttribute('aria-describedby')).toContain('new-password-error');
    expect(authApi.changePassword).not.toHaveBeenCalled();
  });

  it('changes the password and stores the new session token', async () => {
    const user = userEvent.setup();
    const auth = mockAuth();
    authApi.changePassword.mockResolvedValue({ data: { success: true, token: 'fresh-token' } });
    renderProfile();

    await user.type(screen.getByLabelText('Current password'), 'OriginalPass#1');
    await user.type(screen.getByLabelText('New password'), 'BrandNewPass#2');
    await user.type(screen.getByLabelText('Confirm new password'), 'BrandNewPass#2');
    await user.click(screen.getByRole('button', { name: /^change password$/i }));

    await waitFor(() => expect(authApi.changePassword).toHaveBeenCalledWith({
      currentPassword: 'OriginalPass#1', newPassword: 'BrandNewPass#2',
    }));
    expect(auth.replaceToken).toHaveBeenCalledWith('fresh-token');
    expect(screen.getByLabelText('Current password')).toHaveValue('');
  });

  it('shows a wrong current password next to that field', async () => {
    const user = userEvent.setup();
    mockAuth();
    authApi.changePassword.mockRejectedValue({ response: { status: 422, data: { message: 'Your current password is incorrect.' } } });
    renderProfile();

    await user.type(screen.getByLabelText('Current password'), 'WrongPass#1');
    await user.type(screen.getByLabelText('New password'), 'BrandNewPass#2');
    await user.type(screen.getByLabelText('Confirm new password'), 'BrandNewPass#2');
    await user.click(screen.getByRole('button', { name: /^change password$/i }));

    expect(await screen.findByText(/current password is incorrect/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Settings page', () => {
  const renderSettings = (props) => render(<MemoryRouter><SettingsPage {...props} /></MemoryRouter>);

  it('shows demo accounts and local endpoints in development builds', () => {
    renderSettings({ showDevInfo: true });
    expect(screen.getAllByText('password123').length).toBeGreaterThan(0);
    expect(screen.getByText(/localhost:5000/)).toBeInTheDocument();
  });

  it('hides demo passwords and localhost addresses in production builds', () => {
    renderSettings({ showDevInfo: false });
    expect(screen.queryByText('password123')).toBeNull();
    expect(screen.queryByText(/localhost/)).toBeNull();
    expect(screen.getByText(/managed by your operations team/i)).toBeInTheDocument();
  });
});

describe('Canonical account routes', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(['/citizen/profile', '/officer/profile', '/admin/profile'])('%s redirects to /profile', async (path) => {
    mockAuth();
    render(
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });
});
