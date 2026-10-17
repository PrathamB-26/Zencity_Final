import React from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from '../../../components/StatusBadge';
import PriorityBadge from '../../../components/PriorityBadge';
import EmptyState from '../../../components/EmptyState';

export default function RecentComplaintsTable({ complaints = [] }) {
  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-4">
        <h2 className="font-display text-2xl font-bold text-ink">Critical complaints</h2>
        <Link to="/admin/complaints" className="text-sm font-semibold text-brand-ink hover:underline">
          Open the complaint desk
        </Link>
      </div>

      <div className="bg-panel border border-line rounded-panel shadow-panel overflow-hidden">
        {complaints.length === 0 ? (
          <EmptyState
            title="No critical complaints"
            description="Every critical complaint has been assigned or resolved."
          />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="sticky top-0 bg-sunken text-muted text-left border-b border-line">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">No.</th>
                    <th className="px-4 py-2.5 font-semibold">Complaint</th>
                    <th className="px-4 py-2.5 font-semibold">Ward</th>
                    <th className="px-4 py-2.5 font-semibold">Priority</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5"><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {complaints.map((c) => (
                    <tr key={c.complaint_id} className="hover:bg-sunken/60 transition">
                      <td className="px-4 py-3 font-display font-semibold text-ink num">#{c.complaint_id}</td>
                      <td className="px-4 py-3 max-w-sm">
                        <Link to={`/admin/complaints/${c.complaint_id}`} className="font-medium text-ink hover:text-brand-ink hover:underline block truncate">
                          {c.title}
                        </Link>
                        <p className="text-xs text-muted truncate">{c.category_name}</p>
                      </td>
                      <td className="px-4 py-3 text-ink-soft whitespace-nowrap">{c.ward_name}</td>
                      <td className="px-4 py-3"><PriorityBadge priority={c.priority} /></td>
                      <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <Link to={`/admin/complaints/${c.complaint_id}`} className="text-sm font-semibold text-brand-ink hover:underline">
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="md:hidden divide-y divide-line-soft">
              {complaints.map((c) => (
                <li key={c.complaint_id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display font-semibold text-ink num">#{c.complaint_id}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <Link to={`/admin/complaints/${c.complaint_id}`} className="text-sm font-semibold text-ink leading-snug hover:text-brand-ink hover:underline block">
                    {c.title}
                  </Link>
                  <p className="text-sm text-muted">{c.category_name}, {c.ward_name || 'ward not set'}</p>
                  <div className="flex items-center justify-between pt-1">
                    <PriorityBadge priority={c.priority} />
                    <Link to={`/admin/complaints/${c.complaint_id}`} className="text-sm font-semibold text-brand-ink hover:underline">
                      Open
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
