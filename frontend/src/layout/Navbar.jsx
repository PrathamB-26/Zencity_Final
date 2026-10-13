import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { notificationsApi } from '../services/api';
import { HiBars3, HiBell, HiArrowRightOnRectangle } from 'react-icons/hi2';
import LogoMark from '../components/LogoMark';
import ThemeToggle from '../components/ThemeToggle';

const ROLE_LABEL = { ADMIN: 'Administrator', OFFICER: 'Field officer', CITIZEN: 'Resident' };

export default function Navbar({ onToggleSidebar }) {
  const { user, logout, role } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const pollRef = useRef(null);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }

    const fetchUnreadCount = async () => {
      try {
        const res = await notificationsApi.getUnreadCount();
        if (res.data.success) {
          setUnreadCount(res.data.unread_count);
        }
      } catch (_) {
        // Polling network errors are silently ignored
      }
    };

    fetchUnreadCount(); // immediate fetch on mount

    pollRef.current = setInterval(fetchUnreadCount, 30000); // poll every 30s

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="bg-panel border-b border-line sticky top-0 z-30">
      <div className="px-4 sm:px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {user && (
            <button
              onClick={onToggleSidebar}
              className="lg:hidden p-2 rounded-control text-muted hover:text-ink hover:bg-sunken"
              aria-label="Toggle navigation drawer"
            >
              <HiBars3 className="w-6 h-6" />
            </button>
          )}
          <Link to="/" className="flex items-center gap-2.5">
            <LogoMark size={30} />
            <span className="font-display font-bold text-xl text-ink">ZenCity</span>
          </Link>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {user ? (
            <>
              <Link
                to={role === 'ADMIN' ? '/admin/dashboard' : role === 'OFFICER' ? '/officer/dashboard' : '/citizen/notifications'}
                className="relative p-2 text-muted hover:text-ink hover:bg-sunken rounded-control transition"
                title="Notifications"
                aria-label="View notifications"
              >
                <HiBell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-signal rounded-full ring-2 ring-panel" />
                )}
              </Link>

              <div className="flex items-center gap-2 pl-3 ml-1 border-l border-line">
                <div className="hidden sm:flex flex-col text-right">
                  <span className="text-sm font-semibold text-ink leading-tight">{user.name}</span>
                  <span className="text-xs text-muted leading-tight">{ROLE_LABEL[role] || role}</span>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-2 text-muted hover:text-signal-ink hover:bg-signal-soft rounded-control transition"
                  title="Sign out"
                  aria-label="Sign out of account"
                >
                  <HiArrowRightOnRectangle className="w-5 h-5" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3 ml-1">
              <Link to="/login" className="text-sm font-semibold text-ink-soft hover:text-brand-ink transition">
                Sign in
              </Link>
              <Link
                to="/register"
                className="text-sm font-semibold bg-brand hover:bg-brand-strong text-white px-3.5 py-1.5 rounded-control transition"
              >
                Report a problem
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
