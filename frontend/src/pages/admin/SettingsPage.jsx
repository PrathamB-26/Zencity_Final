import React, { useState } from 'react';
import { HiClipboard, HiCheck } from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="ml-1.5 p-0.5 rounded text-faint hover:text-brand-ink transition"
      aria-label={`Copy ${text}`}
      title="Copy to clipboard"
    >
      {copied
        ? <HiCheck className="w-3 h-3 text-cleared-ink" />
        : <HiClipboard className="w-3 h-3" />}
    </button>
  );
}

// Local service addresses and demo passwords are only meaningful on a developer machine,
// so production builds (import.meta.env.DEV === false) leave them out.
export default function SettingsPage({ showDevInfo = import.meta.env.DEV }) {
  useDocumentTitle('System Reference');
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">System Reference</h1>
        <p className="text-muted mt-1">
          {showDevInfo
            ? 'Local service addresses, demo accounts and the database concepts used in this project.'
            : 'The database concepts used in this project.'}
        </p>
      </div>

      <div className="bg-panel border border-line rounded-panel p-6 space-y-6 text-sm">
        {!showDevInfo && (
          <p className="text-ink-soft">
            Service addresses and accounts for this deployment are managed by your operations team.
          </p>
        )}
        {showDevInfo && (
        <>
        <div>
          <h3 className="font-display font-bold text-ink mb-2">Service Endpoints</h3>
          <div className="space-y-2 text-xs font-mono bg-sunken p-4 rounded-control border border-line-soft">
            <div>Frontend React (Vite): <strong>http://localhost:5173</strong></div>
            <div>Backend Express API: <strong>http://localhost:5000/api</strong></div>
            <div>Python Analytics API: <strong>http://127.0.0.1:8000</strong></div>
            <div>PostgreSQL Database: <strong>localhost:5432 (zencity_db)</strong></div>
          </div>
        </div>

        <div>
          <h3 className="font-display font-bold text-ink mb-2">Default Demo Credentials</h3>
          <div className="overflow-x-auto text-xs">
            <table className="min-w-full divide-y divide-line border border-line-soft rounded">
              <thead className="bg-sunken font-semibold text-ink-soft">
                <tr>
                  <th className="p-2 text-left">Role</th>
                  <th className="p-2 text-left">Email</th>
                  <th className="p-2 text-left">Password</th>
                  <th className="p-2 text-left">Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                <tr>
                  <td className="p-2 font-bold text-brand-ink">ADMIN</td>
                  <td className="p-2 font-mono flex items-center gap-0.5">
                    admin@zencity.local <CopyButton text="admin@zencity.local" />
                  </td>
                  <td className="p-2 font-mono flex items-center gap-0.5">
                    password123 <CopyButton text="password123" />
                  </td>
                  <td className="p-2 text-muted">Full municipal control & analytics</td>
                </tr>
                <tr>
                  <td className="p-2 font-bold text-brand-ink">OFFICER</td>
                  <td className="p-2 font-mono flex items-center gap-0.5">
                    officer.road1@zencity.local <CopyButton text="officer.road1@zencity.local" />
                  </td>
                  <td className="p-2 font-mono flex items-center gap-0.5">
                    password123 <CopyButton text="password123" />
                  </td>
                  <td className="p-2 text-muted">Road Department field work queue</td>
                </tr>
                <tr>
                  <td className="p-2 font-bold text-cleared-ink">CITIZEN</td>
                  <td className="p-2 font-mono flex items-center gap-0.5">
                    citizen1@zencity.local <CopyButton text="citizen1@zencity.local" />
                  </td>
                  <td className="p-2 font-mono flex items-center gap-0.5">
                    password123 <CopyButton text="password123" />
                  </td>
                  <td className="p-2 text-muted">Civic reporting & feedback tracking</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        </>
        )}

        <div>
          <h3 className="font-display font-bold text-ink mb-2">DBMS Concepts Implemented</h3>
          <ul className="list-disc list-inside text-xs text-ink-soft space-y-1">
            <li>PostgreSQL schema with PRIMARY KEY, FOREIGN KEY, CHECK, UNIQUE, NOT NULL</li>
            <li>6 Relational Views for pre-aggregated statistical summaries</li>
            <li>Window functions (ROW_NUMBER, SUM OVER, LAG) for ward ranking and running totals</li>
            <li>Database transactions (BEGIN / COMMIT / ROLLBACK) for status lifecycle and audit log integrity</li>
            <li>Versioned migrations, a BEFORE UPDATE trigger, and pg_trgm GIN indexes for text search</li>
            <li>B-Tree multi-column indexing on spatial coordinates, categories, and status</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
