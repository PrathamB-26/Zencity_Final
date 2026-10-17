import React from 'react';
import { Link } from 'react-router-dom';
import { HiArrowLeft } from 'react-icons/hi2';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function TermsPage() {
  useDocumentTitle('Terms of Use');
  return (
    <div className="max-w-3xl mx-auto bg-panel border border-line rounded-panel p-6 sm:p-10 my-6 sm:my-10">
      <Link to="/" className="text-xs font-semibold text-muted hover:text-brand-ink inline-flex items-center gap-1.5 mb-5 transition">
        <HiArrowLeft className="w-3.5 h-3.5" /> Back to home
      </Link>
      <div className="flex items-center justify-between pb-4 border-b border-line-soft">
        <h1 className="font-display text-3xl font-bold text-ink">Terms of Service</h1>
        <span className="text-xs px-2.5 py-1 bg-warn-soft text-warn-ink border border-warn-line rounded font-medium">
          Draft for review
        </span>
      </div>

      <div className="mt-6 space-y-6 text-sm text-ink-soft leading-relaxed">
        <section>
          <h2 className="font-display text-base font-semibold text-ink mb-2">1. Scope and Purpose</h2>
          <p>
            ZenCity is a municipal complaint tracking and database analytics demonstration platform. By using this service to report civic concerns or monitor resolution status, you agree to comply with truthful reporting standards.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base font-semibold text-ink mb-2">2. Civic Reports and Evidence</h2>
          <p>
            Citizens submitting complaints must ensure that photographic evidence and location pins represent actual public civic matters within the municipality. Submitting intentionally fraudulent or malicious reports is strictly prohibited.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base font-semibold text-ink mb-2">3. Municipal Response and SLAs</h2>
          <p>
            Target resolution timelines are estimated based on complaint category and priority classification. Emergency services should be contacted directly via emergency municipal phone lines.
          </p>
        </section>

        <section>
          <h2 className="font-display text-base font-semibold text-ink mb-2">4. Analytics and Public Data</h2>
          <p>
            Aggregated, non-personal complaint metrics, response durations, and geographic problem distributions are processed for urban planning and public operational dashboards.
          </p>
        </section>
      </div>
    </div>
  );
}
