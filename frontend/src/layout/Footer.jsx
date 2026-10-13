import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="border-t border-line bg-panel mt-auto py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
        <p className="text-muted">
          <span className="font-display font-semibold text-ink">ZenCity</span> is a demo of ward-level complaint tracking, built for a DBMS and Data Visualization course.
        </p>
        <nav className="flex items-center gap-5 text-muted" aria-label="Footer">
          <Link to="/terms" className="hover:text-brand-ink transition">Terms</Link>
          <Link to="/privacy" className="hover:text-brand-ink transition">Privacy</Link>
          <a href="https://github.com/PrathamB-26/Zencity" target="_blank" rel="noreferrer" className="hover:text-brand-ink transition">
            Source code
          </a>
        </nav>
      </div>
    </footer>
  );
}
