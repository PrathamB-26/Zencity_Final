import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { HiEnvelope, HiPhone, HiShieldCheck, HiCheckCircle, HiArrowTopRightOnSquare } from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const AVATAR_STYLES = [
  { bg: 'bg-brand-soft',   text: 'text-brand-ink'   },
  { bg: 'bg-cleared-soft', text: 'text-cleared-ink' },
  { bg: 'bg-warn-soft',    text: 'text-warn-ink'    },
  { bg: 'bg-signal-soft',  text: 'text-signal-ink'  },
];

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

export default function ProfilePage() {
  useDocumentTitle('Your Profile');
  const { user, role } = useAuth();

  if (!user) return null;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Profile</h1>
        <p className="text-muted mt-1">Your verified municipal account details.</p>
      </div>

      <div className="bg-panel border border-line rounded-panel p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-line-soft">
          <div className="flex items-center gap-4">
            <NameAvatar name={user.name} size={64} />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-ink">{user.name}</h2>
                <span className="text-xs text-muted num font-mono">#{user.user_id}</span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-soft text-brand-ink">
                  {role}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-cleared-ink font-semibold bg-cleared-soft px-2 py-0.5 rounded-full">
                  <HiCheckCircle className="w-3.5 h-3.5" /> Active
                </span>
              </div>
            </div>
          </div>

          <Link
            to="/forgot-password"
            className="text-xs font-semibold text-brand-ink hover:underline self-start sm:self-auto"
          >
            Change password
          </Link>
        </div>

        <div className="space-y-4 text-sm">
          <div className="flex items-center gap-3">
            <HiEnvelope className="w-5 h-5 text-faint flex-shrink-0" />
            <div>
              <span className="text-xs text-faint font-semibold block">Email</span>
              <span className="text-ink font-medium">{user.email}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <HiPhone className="w-5 h-5 text-faint flex-shrink-0" />
            <div>
              <span className="text-xs text-faint font-semibold block">Phone</span>
              <span className="text-ink font-medium">{user.phone || 'Not provided'}</span>
            </div>
          </div>

          {user.department_name && (
            <div className="flex items-center gap-3">
              <HiShieldCheck className="w-5 h-5 text-faint flex-shrink-0" />
              <div>
                <span className="text-xs text-faint font-semibold block">Assigned Department</span>
                <span className="text-ink font-medium">{user.department_name}</span>
              </div>
            </div>
          )}
        </div>

        {/* Role-based quick links */}
        <div className="pt-6 border-t border-line-soft">
          <span className="text-xs font-semibold text-faint uppercase tracking-wider block mb-3">Quick Navigation</span>
          <div className="flex flex-wrap gap-2">
            {role === 'CITIZEN' && (
              <>
                <Link
                  to="/citizen/dashboard"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control border border-line hover:bg-sunken text-ink transition"
                >
                  Dashboard <HiArrowTopRightOnSquare className="w-3 h-3 text-faint" />
                </Link>
                <Link
                  to="/citizen/complaints"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control border border-line hover:bg-sunken text-ink transition"
                >
                  My Complaints <HiArrowTopRightOnSquare className="w-3 h-3 text-faint" />
                </Link>
                <Link
                  to="/citizen/report"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control bg-brand text-white hover:bg-brand-strong transition"
                >
                  Report Problem
                </Link>
              </>
            )}
            {role === 'OFFICER' && (
              <>
                <Link
                  to="/officer/dashboard"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control border border-line hover:bg-sunken text-ink transition"
                >
                  Work Queue <HiArrowTopRightOnSquare className="w-3 h-3 text-faint" />
                </Link>
                <Link
                  to="/officer/assigned"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control border border-line hover:bg-sunken text-ink transition"
                >
                  Assigned Complaints <HiArrowTopRightOnSquare className="w-3 h-3 text-faint" />
                </Link>
              </>
            )}
            {role === 'ADMIN' && (
              <>
                <Link
                  to="/admin/dashboard"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control border border-line hover:bg-sunken text-ink transition"
                >
                  Analytics Dashboard <HiArrowTopRightOnSquare className="w-3 h-3 text-faint" />
                </Link>
                <Link
                  to="/admin/complaints"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control border border-line hover:bg-sunken text-ink transition"
                >
                  Complaint Management <HiArrowTopRightOnSquare className="w-3 h-3 text-faint" />
                </Link>
                <Link
                  to="/admin/users"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-control border border-line hover:bg-sunken text-ink transition"
                >
                  Users Directory <HiArrowTopRightOnSquare className="w-3 h-3 text-faint" />
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
