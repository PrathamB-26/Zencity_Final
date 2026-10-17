import React, { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { authApi } from '../services/api';
import Button from '../components/Button';
import { HiLockClosed, HiEye, HiEyeSlash } from 'react-icons/hi2';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ResetPasswordPage() {
  useDocumentTitle('Reset Password');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword({ token, newPassword: password });
      setSuccess(true);
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      setError(err.response?.data?.message || 'Password reset link is invalid or expired.');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="max-w-md mx-auto my-6 sm:my-12 bg-panel border border-line rounded-panel shadow-panel p-6 sm:p-8 text-center">
        <h2 className="font-display text-lg font-bold text-ink">Invalid Link</h2>
        <p className="text-xs text-muted mt-2">No reset token found in URL parameters.</p>
        <Link to="/forgot-password" className="inline-block mt-4 text-xs font-semibold text-brand-ink">
          Request new reset link
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto my-6 sm:my-12 bg-panel border border-line rounded-panel shadow-panel p-6 sm:p-8">
      <h1 className="font-display text-3xl font-bold text-ink">Choose a new password</h1>
      <p className="text-muted mt-1.5">Use at least 8 characters.</p>

      {error && (
        <div id="reset-error" role="alert" aria-live="polite" className="mt-4 p-3 rounded-control bg-signal-soft border border-signal-line text-signal-ink text-xs font-medium">
          {error}
        </div>
      )}

      {success && (
        <div role="status" aria-live="polite" className="mt-4 p-3 rounded-control bg-cleared-soft border border-cleared-line text-cleared-ink text-xs font-medium">
          Password updated successfully. Redirecting to login...
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="new-pass">
            New Password
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiLockClosed className="w-4 h-4" />
            </span>
            <input
              id="new-pass"
              type={showPassword ? 'text' : 'password'}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'reset-error' : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full pl-9 pr-10 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-faint hover:text-ink-soft transition"
            >
              {showPassword ? <HiEyeSlash className="w-4 h-4" /> : <HiEye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="confirm-pass">
            Confirm New Password
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiLockClosed className="w-4 h-4" />
            </span>
            <input
              id="confirm-pass"
              type={showPassword ? 'text' : 'password'}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'reset-error' : undefined}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full pl-9 pr-10 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
          </div>
        </div>

        <Button type="submit" variant="primary" loading={loading} className="w-full">
          Update Password
        </Button>
      </form>
    </div>
  );
}
