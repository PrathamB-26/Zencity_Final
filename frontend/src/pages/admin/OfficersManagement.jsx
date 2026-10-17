import React, { useState, useEffect } from 'react';
import { usersApi } from '../../services/api';
import { TableSkeleton } from '../../components/skeletons/PageSkeletons';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function OfficersManagement() {
  useDocumentTitle('Officers');
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    usersApi.listOfficers()
      .then((res) => {
        if (res.data.success) setOfficers(res.data.data);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Officers</h1>
        <p className="text-muted mt-1">Field staff by department and their current workload.</p>
      </div>

      <div className="bg-panel border border-line rounded-panel overflow-hidden">
        {loading ? (
          <div className="p-6"><TableSkeleton rows={8} /></div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-sunken text-muted text-left">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Officer ID</th>
                    <th className="px-4 py-2.5 font-semibold">Name</th>
                    <th className="px-4 py-2.5 font-semibold">Assigned Department</th>
                    <th className="px-4 py-2.5 font-semibold">Contact Email</th>
                    <th className="px-4 py-2.5 font-semibold">Phone</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Active Cases</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft bg-panel">
                  {officers.map((o) => (
                    <tr key={o.user_id} className="hover:bg-sunken/60 transition">
                      <td className="px-4 py-3 font-display font-semibold text-ink num whitespace-nowrap">#{o.user_id}</td>
                      <td className="px-4 py-3 font-medium text-ink">{o.name}</td>
                      <td className="px-4 py-3 text-ink-soft font-semibold">{o.department_name}</td>
                      <td className="px-4 py-3 text-muted text-sm whitespace-nowrap">{o.email}</td>
                      <td className="px-4 py-3 text-muted text-sm whitespace-nowrap">{o.phone || 'N/A'}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-brand-soft text-brand-ink">
                          {o.active_cases || 0} active
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card / List View */}
            <div className="block md:hidden divide-y divide-line-soft">
              {officers.map((o) => (
                <div key={o.user_id} className="p-4 space-y-2 hover:bg-sunken/60 transition">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted">Officer #{o.user_id}</span>
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-soft text-brand-ink">
                      {o.active_cases || 0} active
                    </span>
                  </div>
                  <h3 className="font-display font-semibold text-sm text-ink">{o.name}</h3>
                  <div className="text-xs text-ink-soft">
                    <span className="font-medium text-ink-soft">Department:</span> {o.department_name}
                  </div>
                  <div className="text-xs text-muted flex flex-col gap-0.5">
                    <span>Email: {o.email}</span>
                    <span>Phone: {o.phone || 'N/A'}</span>
                  </div>
                </div>
              ))}
              {officers.length === 0 && (
                <div className="p-6 text-center text-xs text-faint">No officers found.</div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
