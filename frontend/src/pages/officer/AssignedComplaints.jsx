import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { complaintsApi } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import Button from '../../components/Button';
import { TableSkeleton } from '../../components/skeletons/PageSkeletons';
import EmptyState from '../../components/EmptyState';
import { HiBriefcase, HiMagnifyingGlass, HiXMark } from 'react-icons/hi2';
import { formatDate } from '../../utils/time';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function AssignedComplaints() {
  useDocumentTitle('Assigned Complaints');
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Debounce search input by 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Fetch complaints whenever debouncedSearch, statusFilter, priorityFilter, or currentPage changes
  useEffect(() => {
    setLoading(true);
    complaintsApi
      .list({
        page: currentPage,
        limit: 15,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
      })
      .then((res) => {
        if (res.data.success) {
          setComplaints(res.data.data);
          if (res.data.pagination) {
            setTotalPages(res.data.pagination.totalPages || 1);
          }
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [currentPage, debouncedSearch, statusFilter, priorityFilter]);

  const handleClearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setStatusFilter('');
    setPriorityFilter('');
    setCurrentPage(1);
  };
  const hasActiveFilters = Boolean(search || statusFilter || priorityFilter);

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Assigned complaints</h1>
          <p className="text-muted mt-1">Every complaint in your queue.</p>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 sm:w-56">
            <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-faint">
              <HiMagnifyingGlass className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, title, keyword..."
              className="w-full pl-8 pr-7 py-2 text-xs border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink bg-panel"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDebouncedSearch('');
                  setCurrentPage(1);
                }}
                className="absolute inset-y-0 right-0 pr-2 flex items-center text-faint hover:text-ink-soft"
              >
                <HiXMark className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs px-3 py-2 border border-line-strong rounded-control bg-panel focus:outline-none focus:ring-2 focus:ring-brand-ink"
          >
            <option value="">All Statuses</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="REJECTED">Rejected</option>
          </select>

          {/* Priority Dropdown */}
          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs px-3 py-2 border border-line-strong rounded-control bg-panel focus:outline-none focus:ring-2 focus:ring-brand-ink"
          >
            <option value="">All Priorities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>
        </div>
      </div>

      {/* Complaints Table */}
      <div className="bg-panel border border-line rounded-panel shadow-panel overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={8} />
          </div>
        ) : complaints.length === 0 ? (
          hasActiveFilters ? (
            <EmptyState
              title="No complaints match filters"
              description="No complaint in your queue matches the chosen search keywords or status filters."
              actionText="Reset Filters"
              onAction={handleClearFilters}
              icon={HiBriefcase}
            />
          ) : (
            <EmptyState
              title="No assigned complaints"
              description="Your department queue is clear. New assignments from municipal dispatch will appear here."
              icon={HiBriefcase}
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-sunken text-muted text-left border-b border-line">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">No.</th>
                  <th className="px-4 py-2.5 font-semibold">Complaint</th>
                  <th className="px-4 py-2.5 font-semibold">Category</th>
                  <th className="px-4 py-2.5 font-semibold">Priority</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Location</th>
                  <th className="px-4 py-2.5 font-semibold">Reported</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft bg-panel">
                {complaints.map((c) => (
                  <tr key={c.complaint_id} className="hover:bg-sunken/60 transition">
                    <td className="px-4 py-3 font-display font-semibold text-ink num whitespace-nowrap">#{c.complaint_id}</td>
                    <td className="px-4 py-3 font-medium text-ink max-w-xs truncate">
                      <Link to={`/officer/complaints/${c.complaint_id}`} className="hover:text-brand-ink hover:underline">
                        {c.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-ink-soft">{c.category_name}</td>
                    <td className="px-4 py-3">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3 text-ink-soft text-xs">{c.location_text || c.ward_name}</td>
                    <td className="px-4 py-3 text-muted text-sm whitespace-nowrap">
                      {formatDate(c.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/officer/complaints/${c.complaint_id}`}
                        className="text-xs font-semibold text-brand-ink hover:underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {!loading && totalPages > 1 && (
          <div className="px-6 py-4 border-t border-line-soft flex items-center justify-between">
            <span className="text-xs text-muted">
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
