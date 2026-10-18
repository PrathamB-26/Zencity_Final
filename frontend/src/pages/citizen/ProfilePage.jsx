import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authApi } from '../../services/api';
import Button from '../../components/Button';
import { HiEnvelope, HiShieldCheck, HiCheckCircle, HiArrowTopRightOnSquare } from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const AVATAR_STYLES = [
  { bg: 'bg-brand-soft',   text: 'text-brand-ink'   },
  { bg: 'bg-cleared-soft', text: 'text-cleared-ink' },
  { bg: 'bg-warn-soft',    text: 'text-warn-ink'    },
  { bg: 'bg-signal-soft',  text: 'text-signal-ink'  },
];

const INPUT_CLASS = 'w-full px-3 py-2.5 text-sm border border-line-strong rounded-control bg-panel text-ink focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand';

function NameAvatar({ name, size = 64 }) {
  const idx = name.split('').reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_STYLES.length;
  const { bg, text } = AVATAR_STYLES[idx];
  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      className={`rounded-full flex items-center justify-center font-bold flex-shrink-0 select-none ${bg} ${text}`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

// Inline error under a field, linked to it through aria-describedby
function FieldError({ id, message }) {
  if (!message) return null;
  return <p id={id} className="mt-1 text-xs text-signal-ink font-medium">{message}</p>;
}

function ProfileDetailsForm({ user, onSaved }) {
  const toast = useToast();
  const [name, setName] = useState(user.name || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const unchanged = name.trim() === (user.name || '') && phone.trim() === (user.phone || '');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await authApi.updateMe({ name: name.trim(), phone: phone.trim() });
      onSaved(res.data.user);
      toast.success('Your details were saved.');
    } catch (err) {
      setError(err.response?.data?.message || 'Your details could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate aria-labelledby="details-heading">
      <h2 id="details-heading" className="font-display text-lg font-bold text-ink">Your details</h2>
      {error && (
        <div id="details-error" role="alert" className="p-3 rounded-control bg-signal-soft border border-signal-line text-signal-ink text-sm font-medium">
          {error}
        </div>
      )}
      <div>
        <label htmlFor="profile-name" className="block text-sm font-semibold text-ink mb-1.5">Full name</label>
        <input
          id="profile-name"
          type="text"
          autoComplete="name"
          value={name}
          maxLength={150}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'details-error' : undefined}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label htmlFor="profile-phone" className="block text-sm font-semibold text-ink mb-1.5">Phone</label>
        <input
          id="profile-phone"
          type="tel"
          autoComplete="tel"
          value={phone}
          maxLength={20}
          onChange={(e) => setPhone(e.target.value)}
          aria-describedby="profile-phone-hint"
          className={INPUT_CLASS}
        />
        <p id="profile-phone-hint" className="mt-1 text-xs text-muted">Optional. Leave empty to remove it.</p>
      </div>
      <div className="flex items-center gap-3 text-sm">
        <HiEnvelope className="w-5 h-5 text-faint flex-shrink-0" aria-hidden="true" />
        <div>
          <span className="text-xs text-faint font-semibold block">Email</span>
          <span className="text-ink font-medium">{user.email}</span>
          <span className="block text-xs text-muted">Contact the municipality to change your email address.</span>
        </div>
      </div>
      <Button type="submit" variant="primary" loading={saving} disabled={unchanged}>
        Save details
      </Button>
    </form>
  );
}

function ChangePasswordForm() {
  const toast = useToast();
  const { replaceToken } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const validate = () => {
    const next = {};
    if (!currentPassword) next.current = 'Enter your current password.';
    if (newPassword.length < 8) next.next = 'Use at least 8 characters.';
    else if (newPassword === currentPassword) next.next = 'Choose a password you are not using now.';
    if (confirmPassword !== newPassword) next.confirm = 'The two new passwords do not match.';
    return next;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const res = await authApi.changePassword({ currentPassword, newPassword });
      replaceToken(res.data.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed. You were signed out on other devices.');
    } catch (err) {
      const message = err.response?.data?.message || 'Your password could not be changed. Try again.';
      setErrors(/current password/i.test(message) ? { current: message } : { form: message });
    } finally {
      setSaving(false);
    }
  };

  const field = (id, label, value, setValue, errorKey, autoComplete, hint) => (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink mb-1.5">{label}</label>
      <input
        id={id}
        type="password"
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-invalid={Boolean(errors[errorKey])}
        aria-describedby={[hint ? `${id}-hint` : null, errors[errorKey] ? `${id}-error` : null].filter(Boolean).join(' ') || undefined}
        className={INPUT_CLASS}
      />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
      <FieldError id={`${id}-error`} message={errors[errorKey]} />
    </div>
  );

  return (
    <form id="change-password" onSubmit={handleSubmit} className="space-y-4" noValidate aria-labelledby="password-heading">
      <h2 id="password-heading" className="font-display text-lg font-bold text-ink">Change password</h2>
      <p className="text-sm text-muted">Changing it signs you out everywhere else.</p>
      {errors.form && (
        <div role="alert" className="p-3 rounded-control bg-signal-soft border border-signal-line text-signal-ink text-sm font-medium">
          {errors.form}
        </div>
      )}
      {field('current-password', 'Current password', currentPassword, setCurrentPassword, 'current', 'current-password')}
      {field('new-password', 'New password', newPassword, setNewPassword, 'next', 'new-password', 'At least 8 characters.')}
      {field('confirm-password', 'Confirm new password', confirmPassword, setConfirmPassword, 'confirm', 'new-password')}
      <Button type="submit" variant="primary" loading={saving}>
        Change password
      </Button>
    </form>
  );
}

const QUICK_LINKS = {
  CITIZEN: [
    { to: '/citizen/dashboard', label: 'Dashboard' },
    { to: '/citizen/complaints', label: 'My Complaints' },
    { to: '/citizen/report', label: 'Report Problem', primary: true },
  ],
  OFFICER: [
    { to: '/officer/dashboard', label: 'Work Queue' },
    { to: '/officer/assigned', label: 'Assigned Complaints' },
  ],
  ADMIN: [
    { to: '/admin/dashboard', label: 'Analytics Dashboard' },
    { to: '/admin/complaints', label: 'Complaint Management' },
    { to: '/admin/users', label: 'Users Directory' },
  ],
};

export default function ProfilePage() {
  useDocumentTitle('Your Profile');
  const { user, role, updateUser } = useAuth();

  if (!user) return null;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Profile</h1>
        <p className="text-muted mt-1">Your municipal account details.</p>
      </div>

      <div className="bg-panel border border-line rounded-panel p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-line-soft">
          <div className="flex items-center gap-4">
            <NameAvatar name={user.name} size={64} />
            <div>
              <div className="flex items-center gap-2">
                <p className="font-display text-lg font-bold text-ink">{user.name}</p>
                <span className="text-xs text-muted num font-mono">#{user.user_id}</span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-soft text-brand-ink">
                  {role}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-cleared-ink font-semibold bg-cleared-soft px-2 py-0.5 rounded-full">
                  <HiCheckCircle className="w-3.5 h-3.5" aria-hidden="true" /> Active
                </span>
              </div>
            </div>
          </div>
          <a href="#change-password" className="text-xs font-semibold text-brand-ink hover:underline self-start sm:self-auto">
            Change password
          </a>
        </div>

        <ProfileDetailsForm user={user} onSaved={updateUser} />

        {user.department_name && (
          <div className="flex items-center gap-3 text-sm pt-6 border-t border-line-soft">
            <HiShieldCheck className="w-5 h-5 text-faint flex-shrink-0" aria-hidden="true" />
            <div>
              <span className="text-xs text-faint font-semibold block">Assigned Department</span>
              <span className="text-ink font-medium">{user.department_name}</span>
            </div>
          </div>
        )}

        <div className="pt-6 border-t border-line-soft">
          <ChangePasswordForm />
        </div>

        {/* Role-based quick links */}
        <nav aria-label="Quick navigation" className="pt-6 border-t border-line-soft">
          <span className="text-xs font-semibold text-faint uppercase tracking-wider block mb-3">Quick Navigation</span>
          <div className="flex flex-wrap gap-2">
            {(QUICK_LINKS[role] || []).map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={link.primary
                  ? 'inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control bg-brand text-white hover:bg-brand-strong transition'
                  : 'inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control border border-line hover:bg-sunken text-ink transition'}
              >
                {link.label} {!link.primary && <HiArrowTopRightOnSquare className="w-3 h-3 text-faint" aria-hidden="true" />}
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
