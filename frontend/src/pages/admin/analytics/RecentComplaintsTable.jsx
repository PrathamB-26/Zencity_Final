import React from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from '../../../components/StatusBadge';
import PriorityBadge from '../../../components/PriorityBadge';
import EmptyState from '../../../components/EmptyState';

export default function RecentComplaintsTable({ complaints = [] }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
          8. High Priority & Critical Action Queue
        </h2>
        <Link to="/admin/complaints" className="text-xs font-semibold text-civic hover:underline">
          Manage All in Complaint Desk &rarr;
        </Link>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        {complaints.length === 0 ? (
          <EmptyState
            title="No high-priority cases"
            description="All critical and high-priority complaints have been dispatched or addressed."
          />
        ) : (
          <>
            {/* Desktop Table View (md and up) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-semibold">
                  <tr>
                    <th className="px-4 py-3 text-left">Case ID</th>
                    <th className="px-4 py-3 text-left">Title</th>
                    <th className="px-4 py-3 text-left">Ward Area</th>
                    <th className="px-4 py-3 text-left">Category</th>
                    <th className="px-4 py-3 text-left">Priority</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {complaints.map((c) => (
                    <tr key={c.complaint_id} className="hover:bg-gray-50/60 transition">
                      <td className="px-4 py-3 font-semibold text-gray-900">#{c.complaint_id}</td>
                      <td className="px-4 py-3 font-medium text-gray-800 max-w-xs truncate">{c.title}</td>
                      <td className="px-4 py-3 text-gray-600 text-xs">{c.ward_name}</td>
                      <td className="px-4 py-3 text-gray-600">{c.category_name}</td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={c.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/citizen/complaints/${c.complaint_id}`}
                          className="text-xs font-semibold text-civic hover:underline"
                        >
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card / List View (< md) */}
            <div className="block md:hidden divide-y divide-gray-100">
              {complaints.map((c) => (
                <div key={c.complaint_id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-gray-900">Case #{c.complaint_id}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900 leading-snug">{c.title}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {c.category_name} &bull; {c.ward_name || 'Ward Area'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <PriorityBadge priority={c.priority} />
                    <Link
                      to={`/citizen/complaints/${c.complaint_id}`}
                      className="text-xs font-semibold text-civic hover:underline"
                    >
                      Inspect Case &rarr;
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
