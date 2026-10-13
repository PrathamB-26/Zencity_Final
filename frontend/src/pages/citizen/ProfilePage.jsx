import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { HiUserCircle, HiEnvelope, HiPhone, HiShieldCheck } from 'react-icons/hi2';

export default function ProfilePage() {
  const { user, role } = useAuth();

  if (!user) return null;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Profile</h1>
        <p className="text-muted mt-1">Your account details.</p>
      </div>

      <div className="bg-panel border border-line rounded-panel p-6 space-y-6">
        <div className="flex items-center gap-4 pb-6 border-b border-line-soft">
          <div className="w-16 h-16 rounded-full bg-brand-soft text-brand-ink flex items-center justify-center font-bold text-2xl">
            {user.name.charAt(0)}
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-ink">{user.name}</h2>
            <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-soft text-brand-ink">
              {role}
            </span>
          </div>
        </div>

        <div className="space-y-4 text-sm">
          <div className="flex items-center gap-3">
            <HiEnvelope className="w-5 h-5 text-faint" />
            <div>
              <span className="text-xs text-faint font-semibold block">Email</span>
              <span className="text-ink font-medium">{user.email}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <HiPhone className="w-5 h-5 text-faint" />
            <div>
              <span className="text-xs text-faint font-semibold block">Phone</span>
              <span className="text-ink font-medium">{user.phone || 'Not provided'}</span>
            </div>
          </div>

          {user.department_name && (
            <div className="flex items-center gap-3">
              <HiShieldCheck className="w-5 h-5 text-faint" />
              <div>
                <span className="text-xs text-faint font-semibold block">Assigned Department</span>
                <span className="text-ink font-medium">{user.department_name}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
