import React, { useState, useEffect, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import MobileDrawer from './MobileDrawer';
import Footer from './Footer';
import ErrorBoundary from '../components/ErrorBoundary';
import { useAuth } from '../context/AuthContext';

export default function AppLayout() {
  const location = useLocation();
  const { user } = useAuth();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-page">
      {/* First tab stop: lets keyboard users jump past the navigation */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-control focus:bg-brand focus:text-white focus:font-semibold"
      >
        Skip to main content
      </a>
      <Navbar onToggleSidebar={() => setMobileSidebarOpen(true)} />

      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="bg-warn text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 text-center"
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span>You’re offline. Some actions may not work; check whether your submission reached ZenCity once connection is restored.</span>
        </div>
      )}
      
      <div className="flex-1 flex w-full">
        {user && (
          <div className="hidden lg:block flex-shrink-0">
            <Sidebar />
          </div>
        )}

        {user && (
          <MobileDrawer
            isOpen={mobileSidebarOpen}
            onClose={() => setMobileSidebarOpen(false)}
          />
        )}

        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 focus:outline-none">
          <div className="max-w-6xl mx-auto">
          <ErrorBoundary>
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-24 min-h-[350px]">
                  <div
                    className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin"
                    role="status"
                    aria-label="Loading page content"
                  />
                </div>
              }
            >
              <div key={location.pathname} className="animate-page-in">
                <Outlet />
              </div>
            </Suspense>
          </ErrorBoundary>
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
}
