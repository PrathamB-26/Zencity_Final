import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="border-t border-line bg-panel mt-auto py-6 shadow-subtle">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
          <p className="text-muted flex items-center gap-2">
            <span className="font-display font-bold text-ink">ZenCity</span>
            <span className="text-[11px] px-2 py-0.5 rounded-pill bg-brand-soft text-brand-ink font-semibold border border-brand-line/40">
              Civic Operations
            </span>
          </p>
          <span className="hidden sm:inline text-line">•</span>
          <p className="text-xs text-muted">
            Ward-level municipal grievance tracking &amp; verified field resolution.
          </p>
        </div>
        <nav className="flex items-center gap-5 text-muted text-xs sm:text-sm" aria-label="Footer">
          <Link to="/track" className="hover:text-ink font-semibold transition-colors">Track a complaint</Link>
          <Link to="/terms" className="hover:text-ink transition-colors">Terms of Service</Link>
          <Link to="/privacy" className="hover:text-ink transition-colors">Privacy Notice</Link>
          <a
            href="https://github.com/PrathamB-26/Zencity"
            target="_blank"
            rel="noreferrer"
            className="hover:text-ink transition-colors"
          >
            Source
          </a>
        </nav>
      </div>
    </footer>
  );
}
