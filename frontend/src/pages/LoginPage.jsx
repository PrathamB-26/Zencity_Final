import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Button from '../components/Button';
import { HiLockClosed, HiEnvelope } from 'react-icons/hi2';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please provide your registered email address.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setError('Please enter a valid email address format.');
      return;
    }

    if (!password) {
      setError('Please enter your account password.');
      return;
    }

    setLoading(true);

    try {
      const user = await login(trimmedEmail, password);
      if (user.role === 'ADMIN') {
        navigate('/admin/dashboard');
      } else if (user.role === 'OFFICER') {
        navigate('/officer/dashboard');
      } else {
        navigate('/citizen/dashboard');
      }
    } catch (err) {
      const msg = err.message || 'Email or password is incorrect.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('password123');
    setError('');
  };

  return (
    <div className="max-w-md mx-auto my-6 sm:my-12">
      <h1 className="font-display text-3xl font-bold text-ink">Sign in</h1>
      <p className="text-muted mt-1.5 mb-6">Use the email address you registered with.</p>
      <div className="bg-panel border border-line rounded-panel p-6 sm:p-8">

      {error && (
        <div role="alert" aria-live="polite" className="mb-5 p-3 rounded-control bg-signal-soft border border-signal-line text-signal-ink text-sm font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="login-email">
            Email address <span className="text-signal-ink">*</span>
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiEnvelope className="w-4 h-4" />
            </span>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-sm font-semibold text-ink" htmlFor="login-password">
              Password <span className="text-signal-ink">*</span>
            </label>
            <Link to="/forgot-password" className="text-sm text-brand-ink hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiLockClosed className="w-4 h-4" />
            </span>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
          </div>
        </div>

        <Button type="submit" variant="primary" loading={loading} className="w-full mt-2">
          Sign in
        </Button>
      </form>

      {/* Demo Credentials Quick-Fill Panel */}
      <div className="mt-7 pt-5 border-t border-line-soft">
        <span className="text-sm text-muted block mb-3">
          Demo accounts (password: password123)
        </span>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleQuickFill('admin@zencity.local')}
            className="p-2 border border-line-strong rounded-control text-sm font-semibold text-ink-soft hover:bg-brand-soft hover:text-brand-ink transition text-center"
          >
            Admin
          </button>
          <button
            type="button"
            onClick={() => handleQuickFill('officer.road1@zencity.local')}
            className="p-2 border border-line-strong rounded-control text-sm font-semibold text-ink-soft hover:bg-brand-soft hover:text-brand-ink transition text-center"
          >
            Officer
          </button>
          <button
            type="button"
            onClick={() => handleQuickFill('citizen1@zencity.local')}
            className="p-2 border border-line-strong rounded-control text-sm font-semibold text-ink-soft hover:bg-brand-soft hover:text-brand-ink transition text-center"
          >
            Citizen
          </button>
        </div>
      </div>

      </div>
      <p className="text-sm text-muted mt-6">
        New to ZenCity?{' '}
        <Link to="/register" className="font-semibold text-brand-ink hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
