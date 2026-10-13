import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';

vi.mock('../services/api', () => ({
  authApi: {
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    register: vi.fn(),
  },
}));

function ConsumerComponent() {
  const { user, token, loading, isAuthenticated, login, logout } = useAuth();
  return (
    <div>
      <div data-testid="auth-status">{isAuthenticated ? 'AUTHENTICATED' : 'ANONYMOUS'}</div>
      <div data-testid="auth-loading">{loading ? 'LOADING' : 'READY'}</div>
      <div data-testid="user-email">{user?.email || 'NO_USER'}</div>
      <div data-testid="token-val">{token || 'NO_TOKEN'}</div>
      <button onClick={() => login('admin@zencity.org', 'Secret123!')}>LoginBtn</button>
      <button onClick={() => logout()}>LogoutBtn</button>
    </div>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('initializes in unauthenticated state when localStorage is empty', async () => {
    render(
      <AuthProvider>
        <ConsumerComponent />
      </AuthProvider>
    );

    expect(screen.getByTestId('auth-status')).toHaveTextContent('ANONYMOUS');
    expect(screen.getByTestId('auth-loading')).toHaveTextContent('READY');
    expect(screen.getByTestId('user-email')).toHaveTextContent('NO_USER');
  });

  it('restores session when valid token exists in localStorage', async () => {
    localStorage.setItem('zencity_token', 'valid-jwt-token');
    authApi.getMe.mockResolvedValue({
      data: {
        success: true,
        user: { user_id: 1, email: 'citizen@zencity.org', role: 'CITIZEN' },
      },
    });

    render(
      <AuthProvider>
        <ConsumerComponent />
      </AuthProvider>
    );

    await act(async () => {});

    expect(screen.getByTestId('auth-status')).toHaveTextContent('AUTHENTICATED');
    expect(screen.getByTestId('user-email')).toHaveTextContent('citizen@zencity.org');
    expect(localStorage.getItem('zencity_user')).toContain('citizen@zencity.org');
  });

  it('logs out and clears storage when token validation fails', async () => {
    localStorage.setItem('zencity_token', 'expired-jwt-token');
    authApi.getMe.mockRejectedValue(Object.assign(new Error('Token expired'), { response: { status: 401 } }));

    render(
      <AuthProvider>
        <ConsumerComponent />
      </AuthProvider>
    );

    await act(async () => {});

    expect(screen.getByTestId('auth-status')).toHaveTextContent('ANONYMOUS');
    expect(localStorage.getItem('zencity_token')).toBeNull();
    expect(localStorage.getItem('zencity_user')).toBeNull();
  });

  it('keeps the session when token validation is rate limited (429)', async () => {
    localStorage.setItem('zencity_token', 'valid-jwt-token');
    localStorage.setItem('zencity_user', JSON.stringify({ user_id: 5, email: 'citizen@zencity.org', role: 'CITIZEN' }));
    authApi.getMe.mockRejectedValue(Object.assign(new Error('Too many requests'), { response: { status: 429 } }));

    render(
      <AuthProvider>
        <ConsumerComponent />
      </AuthProvider>
    );

    await act(async () => {});

    expect(screen.getByTestId('auth-status')).not.toHaveTextContent('ANONYMOUS');
    expect(localStorage.getItem('zencity_token')).toBe('valid-jwt-token');
  });

  it('updates state and localStorage on successful login', async () => {
    authApi.login.mockResolvedValue({
      data: {
        success: true,
        token: 'new-jwt-token',
        user: { user_id: 99, email: 'admin@zencity.org', role: 'ADMIN' },
      },
    });
    authApi.getMe.mockResolvedValue({
      data: {
        success: true,
        user: { user_id: 99, email: 'admin@zencity.org', role: 'ADMIN' },
      },
    });

    render(
      <AuthProvider>
        <ConsumerComponent />
      </AuthProvider>
    );

    await act(async () => {
      screen.getByText('LoginBtn').click();
    });

    expect(screen.getByTestId('auth-status')).toHaveTextContent('AUTHENTICATED');
    expect(screen.getByTestId('user-email')).toHaveTextContent('admin@zencity.org');
    expect(localStorage.getItem('zencity_token')).toBe('new-jwt-token');
  });

  it('clears state and storage on logout', async () => {
    localStorage.setItem('zencity_token', 'active-token');
    authApi.getMe.mockResolvedValue({
      data: {
        success: true,
        user: { user_id: 5, email: 'user@zencity.org', role: 'CITIZEN' },
      },
    });
    authApi.logout.mockResolvedValue({ data: { success: true } });

    render(
      <AuthProvider>
        <ConsumerComponent />
      </AuthProvider>
    );

    await act(async () => {});

    await act(async () => {
      screen.getByText('LogoutBtn').click();
    });

    expect(screen.getByTestId('auth-status')).toHaveTextContent('ANONYMOUS');
    expect(screen.getByTestId('user-email')).toHaveTextContent('NO_USER');
    expect(localStorage.getItem('zencity_token')).toBeNull();
  });
});
