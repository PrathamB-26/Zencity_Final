import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { notificationsApi } from '../services/api';
import { HiBars3, HiBell, HiArrowRightOnRectangle } from 'react-icons/hi2';
import LogoMark from '../components/LogoMark';
import ThemeToggle from '../components/ThemeToggle';

const ROLE_LABEL = { ADMIN: 'Administrator', OFFICER: 'Field officer', CITIZEN: 'Resident' };

export default function Navbar({ onToggleSidebar }) {
  const { user, logout, role } = useAuth();
  const { unreadCount: liveUnreadCount } = useNotifications();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const pollRef = useRef(null);

  const currentUnread = liveUnreadCount > unreadCount ? liveUnreadCount : unreadCount;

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

    // Poll every 30 s only while the tab is visible; refresh as soon as it is shown again
    const startPolling = () => {
      if (pollRef.current) return;
      pollRef.current = setInterval(fetchUnreadCount, 30000);
    };
    const stopPolling = () => {
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = null;
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stopPolling();
      } else {
        fetchUnreadCount();
        startPolling();
      }
    };

    fetchUnreadCount(); // immediate fetch on mount
    if (document.visibilityState !== 'hidden') startPolling();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="bg-panel/95 backdrop-blur-md border-b border-line sticky top-0 z-30 shadow-subtle">
      <div className="px-4 sm:px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {user && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="lg:hidden p-2 rounded-control text-muted hover:text-ink hover:bg-sunken min-w-[44px] min-h-[44px] flex items-center justify-center transition"
              aria-label="Toggle navigation drawer"
            >
              <HiBars3 className="w-6 h-6" />
            </button>
          )}
          <Link to="/" className="flex items-center gap-2.5 group">
            <LogoMark size={30} />
            <div className="flex flex-col">
              <span className="font-display font-bold text-xl text-ink leading-tight">ZenCity</span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {user ? (
            <>
              <Link
                to="/notifications"
                className="relative p-2 text-muted hover:text-ink hover:bg-sunken rounded-control transition min-w-[44px] min-h-[44px] flex items-center justify-center"
                title="Notifications"
                aria-label="View notifications"
              >
                <HiBell className="w-5 h-5" />
                {currentUnread > 0 && (
                  <span
                    aria-label={`${currentUnread} unread notification${currentUnread === 1 ? '' : 's'}`}
                    className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-signal text-white
                      text-[10px] font-bold rounded-full flex items-center justify-center
                      px-1 ring-2 ring-panel leading-none num pointer-events-none"
                  >
                    {currentUnread > 99 ? '99+' : currentUnread}
                  </span>
                )}
              </Link>

              <div className="flex items-center gap-2 pl-3 ml-1 border-l border-line">
                <Link
                  to="/profile"
                  className="hidden sm:flex flex-col text-right hover:opacity-85 transition group"
                  title="View user profile"
                >
                  <span className="text-sm font-semibold text-ink leading-tight group-hover:text-brand-ink transition-colors">{user.name}</span>
                  <span className="text-xs text-muted leading-tight">{ROLE_LABEL[role] || role}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 text-muted hover:text-signal-ink hover:bg-signal-soft rounded-control transition min-w-[44px] min-h-[44px] flex items-center justify-center"
                  title="Sign out"
                  aria-label="Sign out of account"
                >
                  <HiArrowRightOnRectangle className="w-5 h-5" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 sm:gap-3 ml-1">
              <Link to="/track" className="text-sm font-semibold text-ink-soft hover:text-brand-ink transition hidden sm:inline-block px-1">
                Track
              </Link>
              <Link to="/login" className="text-sm font-semibold text-ink-soft hover:text-brand-ink transition whitespace-nowrap px-1">
                Sign in
              </Link>
              <Link
                to="/register"
                className="text-xs sm:text-sm font-semibold bg-brand hover:bg-brand-strong text-white px-3 sm:px-4 py-1.5 rounded-control transition-all shadow-subtle hover:shadow-panel active:scale-[0.98] whitespace-nowrap flex-shrink-0"
              >
                <span>Report</span>
                <span className="hidden sm:inline"> a problem</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
