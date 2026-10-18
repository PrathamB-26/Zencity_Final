import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Button from '../components/Button';
import { HiUser, HiEnvelope, HiPhone, HiLockClosed, HiEye, HiEyeSlash } from 'react-icons/hi2';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function RegisterPage() {
  useDocumentTitle('Create Account');
  const { register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  // Points a field at the form-level error and at its own inline message, when shown
  const describedBy = (field) =>
    [error ? 'register-error' : null, fieldErrors[field] ? `reg-${field}-error` : null].filter(Boolean).join(' ') || undefined;

  const blurValidate = (name, value) => {
    if (name === 'name') {
      if (value.trim().length < 2) return 'Full name must be at least 2 characters.';
    }
    if (name === 'email') {
      if (!value.trim()) return 'Email is required.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Enter a valid email.';
    }
    if (name === 'phone' && value.trim()) {
      if (!/^[+0-9\s\-()]{7,20}$/.test(value.trim())) return 'Enter a valid phone number.';
    }
    if (name === 'password') {
      if (value.length < 8) return 'Password must be at least 8 characters.';
    }
    if (name === 'confirmPassword') {
      if (value !== formData.password) return 'Passwords do not match.';
    }
    return '';
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setFieldErrors((prev) => ({ ...prev, [name]: blurValidate(name, value) }));
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedName = formData.name.trim();
    const trimmedEmail = formData.email.trim();
    const trimmedPhone = formData.phone.trim();

    if (trimmedName.length < 2) {
      setError('Please provide your full name (minimum 2 characters).');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setError('Please provide a valid email address.');
      return;
    }

    if (trimmedPhone && !/^[+0-9\s\-()]{7,20}$/.test(trimmedPhone)) {
      setError('Please enter a valid phone number (digits and standard telephone characters).');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await register({
        name: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone || undefined,
        password: formData.password,
      });
      navigate('/citizen/dashboard');
    } catch (err) {
      const msg = err.message || 'Registration failed. Please check information.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-6 sm:my-12">
      <h1 className="font-display text-3xl font-bold text-ink">Create an account</h1>
      <p className="text-muted mt-1.5 mb-6">Report problems in your ward and follow each one until it is fixed.</p>
      <div className="bg-panel border border-line rounded-panel shadow-panel p-6 sm:p-8">

      {error && (
        <div id="register-error" role="alert" aria-live="polite" className="mb-5 p-3 rounded-control bg-signal-soft border border-signal-line text-signal-ink text-sm font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="reg-name">
            Full Name <span className="text-signal-ink">*</span>
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiUser className="w-4 h-4" />
            </span>
            <input
              id="reg-name"
              name="name"
              type="text"
              required
              aria-invalid={Boolean(error || fieldErrors.name)}
              aria-describedby={describedBy('name')}
              value={formData.name}
              onChange={handleChange}
              onBlur={handleBlur}
              placeholder="e.g. Aarav Sharma"
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
          </div>
          {fieldErrors.name && (
            <p id="reg-name-error" role="alert" className="mt-1 text-xs text-signal-ink font-medium">{fieldErrors.name}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="reg-email">
            Email address <span className="text-signal-ink">*</span>
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiEnvelope className="w-4 h-4" />
            </span>
            <input
              id="reg-email"
              name="email"
              type="email"
              required
              aria-invalid={Boolean(error || fieldErrors.email)}
              aria-describedby={describedBy('email')}
              value={formData.email}
              onChange={handleChange}
              onBlur={handleBlur}
              placeholder="name@example.com"
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
          </div>
          {fieldErrors.email && (
            <p id="reg-email-error" role="alert" className="mt-1 text-xs text-signal-ink font-medium">{fieldErrors.email}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="reg-phone">
            Phone Number
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiPhone className="w-4 h-4" />
            </span>
            <input
              id="reg-phone"
              name="phone"
              type="tel"
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby={describedBy('phone')}
              value={formData.phone}
              onChange={handleChange}
              onBlur={handleBlur}
              placeholder="+91 98000 00000"
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
          </div>
          {fieldErrors.phone && (
            <p id="reg-phone-error" role="alert" className="mt-1 text-xs text-signal-ink font-medium">{fieldErrors.phone}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-sm font-semibold text-ink" htmlFor="reg-password">
              Password <span className="text-signal-ink">*</span>
            </label>
            <span className="text-xs text-muted">Minimum 8 characters</span>
          </div>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiLockClosed className="w-4 h-4" />
            </span>
            <input
              id="reg-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              aria-invalid={Boolean(error || fieldErrors.password)}
              aria-describedby={describedBy('password')}
              value={formData.password}
              onChange={handleChange}
              onBlur={handleBlur}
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
          {fieldErrors.password && (
            <p id="reg-password-error" role="alert" className="mt-1 text-xs text-signal-ink font-medium">{fieldErrors.password}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="reg-confirm">
            Confirm Password <span className="text-signal-ink">*</span>
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiLockClosed className="w-4 h-4" />
            </span>
            <input
              id="reg-confirm"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              required
              aria-invalid={Boolean(error || fieldErrors.confirmPassword)}
              aria-describedby={describedBy('confirmPassword')}
              value={formData.confirmPassword}
              onChange={handleChange}
              onBlur={handleBlur}
              placeholder="••••••••"
              className="w-full pl-9 pr-10 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
          </div>
          {fieldErrors.confirmPassword && (
            <p id="reg-confirmPassword-error" role="alert" className="mt-1 text-xs text-signal-ink font-medium">{fieldErrors.confirmPassword}</p>
          )}
        </div>

        <Button type="submit" variant="primary" loading={loading} className="w-full mt-2">
          Create Account
        </Button>
      </form>

      </div>
      <p className="text-sm text-muted mt-6">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-brand-ink hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
