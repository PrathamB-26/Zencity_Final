import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { complaintsApi, categoriesApi } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import Button from '../../components/Button';
import { TableSkeleton } from '../../components/skeletons/PageSkeletons';
import EmptyState from '../../components/EmptyState';
import { HiMagnifyingGlass, HiXMark, HiPlusCircle } from 'react-icons/hi2';
import { formatDate } from '../../utils/time';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function MyComplaints() {
  useDocumentTitle('My Complaints');
  const [complaints, setComplaints] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  useEffect(() => {
    categoriesApi.list().then((res) => {
      if (res.data.success) setCategories(res.data.data);
    });
  }, []);

  const fetchComplaints = () => {
    setLoading(true);
    complaintsApi.list({
      page,
      limit: 12,
      search: search || undefined,
      status: status || undefined,
      category_id: categoryId || undefined,
      priority: priority || undefined,
    })
      .then((res) => {
        if (res.data.success) {
          setComplaints(res.data.data);
          setTotalPages(res.data.pagination.totalPages || 1);
          setTotalCount(res.data.pagination.total || 0);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchComplaints();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status, categoryId, priority]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchComplaints();
  };

  const handleClearFilters = () => {
    setSearch('');
    setStatus('');
    setCategoryId('');
    setPriority('');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">My Complaints</h1>
          <p className="text-muted mt-1">
            Tracking {totalCount} reported complaints and resolution progress
          </p>
        </div>
        <Button to="/citizen/report" variant="primary" icon={HiPlusCircle}>
          Report Problem
        </Button>
      </div>

      {/* Filter and Search Panel */}
      <div className="bg-panel border border-line rounded-panel shadow-panel p-4 space-y-3">
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-faint">
              <HiMagnifyingGlass className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, description or locality..."
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand"
            />
          </div>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-line-soft">
          <select
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            className="text-xs px-2.5 py-1.5 border border-line-strong rounded-control bg-panel"
          >
            <option value="">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <select
            value={categoryId}
            onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
            className="text-xs px-2.5 py-1.5 border border-line-strong rounded-control bg-panel"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.category_id} value={c.category_id}>{c.category_name}</option>
            ))}
          </select>

          <select
            value={priority}
            onChange={(e) => { setPriority(e.target.value); setPage(1); }}
            className="text-xs px-2.5 py-1.5 border border-line-strong rounded-control bg-panel"
          >
            <option value="">All Priorities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>

          <Button variant="ghost" size="sm" onClick={handleClearFilters} icon={HiXMark}>
            Clear Filters
          </Button>
        </div>
      </div>

      {/* Complaints Table */}
      <div className="bg-panel border border-line rounded-panel shadow-panel overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={8} />
          </div>
        ) : complaints.length === 0 ? (
          (search || status || categoryId || priority) ? (
            <EmptyState
              title="No complaints match filters"
              description="Try modifying search keywords or resetting filter options."
              actionText="Reset All Filters"
              onAction={handleClearFilters}
            />
          ) : (
            <EmptyState
              title="You haven't reported any complaints yet"
              description="See an issue in your ward? Report a pothole, broken streetlight or drainage problem to notify municipal crews."
              actionText="Report a problem"
              actionTo="/citizen/report"
              icon={HiPlusCircle}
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
                  <th className="px-4 py-2.5 font-semibold">Department</th>
                  <th className="px-4 py-2.5 font-semibold">Reported</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft bg-panel">
                {complaints.map((c) => (
                  <tr key={c.complaint_id} className="hover:bg-sunken/60 transition">
                    <td className="px-4 py-3 font-display font-semibold text-ink num whitespace-nowrap">#{c.complaint_id}</td>
                    <td className="px-4 py-3 font-medium text-ink max-w-xs truncate">{c.title}</td>
                    <td className="px-4 py-3 text-ink-soft">{c.category_name}</td>
                    <td className="px-4 py-3">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3 text-ink-soft text-xs">{c.department_name}</td>
                    <td className="px-4 py-3 text-muted text-sm whitespace-nowrap">
                      {formatDate(c.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <Link
                        to={`/citizen/complaints/${c.complaint_id}`}
                        className="text-xs font-semibold text-brand-ink hover:underline"
                      >
                        Details
                      </Link>
                      {c.status === 'RESOLVED' && (
                        <Link
                          to={`/citizen/complaints/${c.complaint_id}`}
                          className="text-xs font-semibold text-warn-ink bg-warn-soft px-2 py-0.5 rounded border border-warn-line hover:bg-warn-soft"
                        >
                          Rate
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-line-soft flex items-center justify-between text-xs text-muted">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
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
