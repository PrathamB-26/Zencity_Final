import React from 'react';
import { Link } from 'react-router-dom';
import { HiArrowLeft } from 'react-icons/hi2';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function PrivacyPage() {
  useDocumentTitle('Privacy Policy');
  return (
    <div className="max-w-3xl mx-auto bg-panel border border-line rounded-panel p-6 sm:p-10 my-6 sm:my-10">
      <Link to="/" className="text-xs font-semibold text-muted hover:text-brand-ink inline-flex items-center gap-1.5 mb-5 transition">
        <HiArrowLeft className="w-3.5 h-3.5" /> Back to home
      </Link>
      <div className="flex items-center justify-between pb-4 border-b border-line-soft">
        <h1 className="font-display text-3xl font-bold text-ink">Privacy Policy</h1>
        <span className="text-xs px-2.5 py-1 bg-warn-soft text-warn-ink border border-warn-line rounded font-medium">
          Draft for review
        </span>
      </div>

      <div className="mt-6 space-y-6 text-sm text-ink-soft leading-relaxed">
        <section>
          <h2 className="font-display text-base font-semibold text-ink mb-2">1. Information Collection</h2>
          <p>
            ZenCity collects user account credentials (name, email, contact number) to verify complaint authenticity and send updates on ticket resolution progress.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base font-semibold text-ink mb-2">2. Location Data</h2>
          <p>
            Geographic coordinates (latitude and longitude) provided during complaint submission are used exclusively to dispatch municipal field officers to the reported problem site.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base font-semibold text-ink mb-2">3. Photographic Evidence</h2>
          <p>
            Uploaded images are stored on municipal servers to assist field repair crews in assessing repair requirements.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base font-semibold text-ink mb-2">4. Data Security</h2>
          <p>
            Passwords are cryptographically secured using salted bcrypt hashing. Access to administrative controls is protected by JSON Web Tokens with strict role isolation.
          </p>
        </section>
      </div>
    </div>
  );
}
