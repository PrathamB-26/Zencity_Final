import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from '../components/ProtectedRoute';
import * as AuthContextModule from '../context/AuthContext';

describe('ProtectedRoute Component', () => {
  it('renders loading spinner when auth is loading', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      loading: true,
      role: null,
    });

    render(
      <MemoryRouter>
        <ProtectedRoute>
          <div>Protected Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByTestId('auth-loading')).toBeInTheDocument();
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('redirects to /login when user is not authenticated', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      loading: false,
      role: null,
    });

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route
            path="/protected"
            element={
              <ProtectedRoute>
                <div>Protected Content</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<div>Login Screen</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('renders protected children when user has an allowed role', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 1, email: 'citizen@zencity.org', role: 'CITIZEN' },
      loading: false,
      role: 'CITIZEN',
    });

    render(
      <MemoryRouter initialEntries={['/citizen/report']}>
        <ProtectedRoute allowedRoles={['CITIZEN']}>
          <div>Report Problem Form</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText('Report Problem Form')).toBeInTheDocument();
  });

  it('redirects citizen to citizen dashboard when accessing admin route', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 1, email: 'citizen@zencity.org', role: 'CITIZEN' },
      loading: false,
      role: 'CITIZEN',
    });

    render(
      <MemoryRouter initialEntries={['/admin/analytics']}>
        <Routes>
          <Route
            path="/admin/analytics"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <div>Admin Only Dashboard</div>
              </ProtectedRoute>
            }
          />
          <Route path="/citizen/dashboard" element={<div>Citizen Dashboard View</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Citizen Dashboard View')).toBeInTheDocument();
    expect(screen.queryByText('Admin Only Dashboard')).not.toBeInTheDocument();
  });

  it('redirects officer to officer dashboard when accessing admin route', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { user_id: 2, email: 'officer@zencity.org', role: 'OFFICER' },
      loading: false,
      role: 'OFFICER',
    });

    render(
      <MemoryRouter initialEntries={['/admin/users']}>
        <Routes>
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <div>User Management</div>
              </ProtectedRoute>
            }
          />
          <Route path="/officer/dashboard" element={<div>Officer Dashboard View</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Officer Dashboard View')).toBeInTheDocument();
    expect(screen.queryByText('User Management')).not.toBeInTheDocument();
  });
});
