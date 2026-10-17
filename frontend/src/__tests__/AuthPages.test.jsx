import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import ResetPasswordPage from '../pages/ResetPasswordPage';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';

// Mock authApi
vi.mock('../services/api', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    me: vi.fn().mockResolvedValue({ data: { success: true, user: null } }),
  },
}));

describe('Authentication Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const renderWithProviders = (ui, initialRoute = '/') => {
    return render(
      <MemoryRouter initialEntries={[initialRoute]}>
        <AuthProvider>
          <ToastProvider>
            {ui}
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    );
  };

  describe('LoginPage', () => {
    it('renders login form with password visibility toggle', () => {
      renderWithProviders(<LoginPage />);

      const emailInput = screen.getByLabelText(/Email address/i);
      const passwordInput = screen.getByLabelText(/^Password/i);
      const toggleBtn = screen.getByRole('button', { name: /Show password/i });

      expect(emailInput).toBeInTheDocument();
      expect(passwordInput).toBeInTheDocument();
      expect(passwordInput).toHaveAttribute('type', 'password');

      // Toggle to show password
      fireEvent.click(toggleBtn);
      expect(passwordInput).toHaveAttribute('type', 'text');
      expect(screen.getByRole('button', { name: /Hide password/i })).toBeInTheDocument();

      // Toggle back
      fireEvent.click(screen.getByRole('button', { name: /Hide password/i }));
      expect(passwordInput).toHaveAttribute('type', 'password');
    });

    it('shows validation error when email is empty or invalid', () => {
      renderWithProviders(<LoginPage />);

      const submitBtn = screen.getByRole('button', { name: /Sign in/i });
      fireEvent.click(submitBtn);

      expect(screen.getByText(/Please provide your registered email address/i)).toBeInTheDocument();

      const emailInput = screen.getByLabelText(/Email address/i);
      fireEvent.change(emailInput, { target: { value: 'not-an-email' } });
      fireEvent.click(submitBtn);

      expect(screen.getByText(/Please enter a valid email address format/i)).toBeInTheDocument();
    });
  });

  describe('RegisterPage', () => {
    it('renders registration form and toggles password visibility', () => {
      renderWithProviders(<RegisterPage />);

      const nameInput = screen.getByLabelText(/Full Name/i);
      const emailInput = screen.getByLabelText(/Email address/i);
      const passwordInput = screen.getByLabelText(/^Password/i);
      const toggleBtn = screen.getByRole('button', { name: /Show password/i });

      expect(nameInput).toBeInTheDocument();
      expect(emailInput).toBeInTheDocument();
      expect(passwordInput).toHaveAttribute('type', 'password');

      fireEvent.click(toggleBtn);
      expect(passwordInput).toHaveAttribute('type', 'text');
    });

    it('validates password mismatch on registration', () => {
      renderWithProviders(<RegisterPage />);

      const nameInput = screen.getByLabelText(/Full Name/i);
      const emailInput = screen.getByLabelText(/Email address/i);
      const passwordInput = screen.getByLabelText(/^Password/i);
      const confirmInput = screen.getByLabelText(/Confirm Password/i);
      const submitBtn = screen.getByRole('button', { name: /Create Account/i });

      fireEvent.change(nameInput, { target: { value: 'Jane Doe' } });
      fireEvent.change(emailInput, { target: { value: 'jane@example.com' } });
      fireEvent.change(passwordInput, { target: { value: 'password123' } });
      fireEvent.change(confirmInput, { target: { value: 'differentpass' } });
      fireEvent.click(submitBtn);

      expect(screen.getByText(/Passwords do not match/i)).toBeInTheDocument();
    });
  });

  describe('ForgotPasswordPage', () => {
    it('renders forgot password form and validates email input', () => {
      renderWithProviders(<ForgotPasswordPage />);

      const emailInput = screen.getByLabelText(/Email address/i);
      const submitBtn = screen.getByRole('button', { name: /Send Reset Instructions/i });

      expect(emailInput).toBeInTheDocument();
      expect(submitBtn).toBeInTheDocument();

      fireEvent.click(submitBtn);
      expect(screen.getByText(/Please provide your registered email address/i)).toBeInTheDocument();
    });
  });

  describe('ResetPasswordPage', () => {
    it('shows invalid link notice when token is missing', () => {
      renderWithProviders(<ResetPasswordPage />, '/reset-password');
      expect(screen.getByText(/Invalid Link/i)).toBeInTheDocument();
    });

    it('renders password fields when token is present', () => {
      renderWithProviders(
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Routes>,
        '/reset-password?token=test-reset-token-123'
      );

      expect(screen.getByText(/Choose a new password/i)).toBeInTheDocument();
      const newPassInput = screen.getByLabelText(/^New Password/i);
      expect(newPassInput).toBeInTheDocument();
      expect(newPassInput).toHaveAttribute('type', 'password');
    });
  });
});
