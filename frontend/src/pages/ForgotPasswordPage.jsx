import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../services/api';
import Button from '../components/Button';
import { HiEnvelope } from 'react-icons/hi2';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ForgotPasswordPage() {
  useDocumentTitle('Forgot Password');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState({ loading: false, success: false, message: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setStatus({ loading: false, success: false, message: 'Please provide your registered email address.' });
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setStatus({ loading: false, success: false, message: 'Please enter a valid email address format.' });
      return;
    }

    setStatus({ loading: true, success: false, message: '' });
    try {
      const res = await authApi.forgotPassword(trimmedEmail);
      setStatus({
        loading: false,
        success: true,
        message: res.data.message || 'Reset instructions dispatched.',
      });
    } catch (err) {
      setStatus({
        loading: false,
        success: false,
        message: err.response?.data?.message || 'Error requesting reset link.',
      });
    }
  };

  return (
    <div className="max-w-md mx-auto my-6 sm:my-12 bg-panel border border-line rounded-panel shadow-panel p-6 sm:p-8">
      <h1 className="font-display text-3xl font-bold text-ink">Reset your password</h1>
      <p className="text-muted mt-1.5">
        Enter the email you registered with and we will send you a reset link.
      </p>

      {status.message && (
        <div
          id="forgot-status"
          role={status.success ? 'status' : 'alert'}
          aria-live="polite"
          className={`mt-4 p-3 rounded-control text-sm font-medium border ${
            status.success ? 'bg-cleared-soft text-cleared-ink border-cleared-line' : 'bg-signal-soft text-signal-ink border-signal-line'
          }`}
        >
          {status.message}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="forgot-email">
            Email address
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiEnvelope className="w-4 h-4" />
            </span>
            <input
              id="forgot-email"
              type="email"
              required
              aria-invalid={Boolean(status.message && !status.success)}
              aria-describedby={status.message ? 'forgot-status' : undefined}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
          </div>
        </div>

        <Button type="submit" variant="primary" loading={status.loading} className="w-full">
          Send Reset Instructions
        </Button>
      </form>

      <p className="text-xs text-center text-muted mt-6">
        Remembered password?{' '}
        <Link to="/login" className="text-brand-ink font-semibold hover:underline">
          Return to login
        </Link>
      </p>
    </div>
  );
}
