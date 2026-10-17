import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { complaintsApi, departmentsApi, usersApi, analyticsApi } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import { TableSkeleton } from '../../components/skeletons/PageSkeletons';
import EmptyState from '../../components/EmptyState';
import { useToast } from '../../context/ToastContext';
import { HiUserPlus, HiMagnifyingGlass, HiXMark, HiArrowDownTray } from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function ComplaintManagement() {
  useDocumentTitle('Complaints');
  const toast = useToast();
  const [complaints, setComplaints] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Pagination & Search
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Assign Modal
  const [assigningComplaint, setAssigningComplaint] = useState(null);
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedOfficer, setSelectedOfficer] = useState('');
  const [selectedPriority, setSelectedPriority] = useState('MEDIUM');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState('');

  // Reject Modal
  const [rejectingComplaint, setRejectingComplaint] = useState(null);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [rejecting, setRejecting] = useState(false);

  // CSV Export state
  const [exporting, setExporting] = useState(false);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const res = await analyticsApi.exportComplaintsCSV();
      const filename = `zencity_complaints_${new Date().toISOString().split('T')[0]}.csv`;
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Complaints CSV export downloaded successfully.');
    } catch (_) {
      toast.error('Failed to export complaints CSV.');
    } finally {
      setExporting(false);
    }
  };

  const fetchComplaints = () => {
    setLoading(true);
    complaintsApi.list({
      page,
      limit: 15,
      status: statusFilter || undefined,
      search: search || undefined,
    })
      .then((res) => {
        if (res.data.success) {
          setComplaints(res.data.data);
          setTotalPages(res.data.pagination.totalPages || 1);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    departmentsApi.list().then((res) => {
      if (res.data.success) setDepartments(res.data.data);
    });
    usersApi.listOfficers().then((res) => {
      if (res.data.success) setOfficers(res.data.data);
    });
  }, []);

  useEffect(() => {
    fetchComplaints();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statusFilter]);

  const handleOpenAssignModal = (complaint) => {
    setAssigningComplaint(complaint);
    setSelectedDept(complaint.department_id || (departments[0]?.department_id || ''));
    setSelectedOfficer(complaint.assigned_officer_id || '');
    setSelectedPriority(complaint.priority || 'MEDIUM');
    setAssignRemarks('');
    setAssignError('');
  };

  const handleConfirmAssignment = async (e) => {
    e.preventDefault();
    if (!assigningComplaint) return;
    setAssigning(true);
    setAssignError('');
    try {
      const res = await complaintsApi.assign(assigningComplaint.complaint_id, {
        department_id: selectedDept,
        assigned_officer_id: selectedOfficer || null,
        priority: selectedPriority,
        remarks: assignRemarks || 'Assigned by municipal administrator.',
      });
      if (res.data.success) {
        toast.success(
          res.data.status === 'SUBMITTED'
            ? `Complaint #${assigningComplaint.complaint_id} routed to the department. Pick an officer to assign it.`
            : `Complaint #${assigningComplaint.complaint_id} assigned successfully.`
        );
        setAssigningComplaint(null);
        fetchComplaints();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Error assigning complaint.';
      setAssignError(msg);
      toast.error(msg);
    } finally {
      setAssigning(false);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectingComplaint) return;
    setRejecting(true);
    try {
      const res = await complaintsApi.updateStatus(rejectingComplaint.complaint_id, {
        status: 'REJECTED',
        remarks: rejectRemarks.trim() || 'Rejected by municipal administrator.',
      });
      if (res.data.success) {
        toast.success(`Complaint #${rejectingComplaint.complaint_id} rejected.`);
        setRejectingComplaint(null);
        setRejectRemarks('');
        fetchComplaints();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Error rejecting complaint.';
      toast.error(msg);
    } finally {
      setRejecting(false);
    }
  };

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    setPage(1);
    fetchComplaints();
  };

  const deptOfficers = officers.filter((o) => !selectedDept || o.department_id === parseInt(selectedDept, 10));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Complaints</h1>
          <p className="text-muted mt-1">Review cases, route them to departments and assign field officers.</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:w-64">
            <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-faint">
              <HiMagnifyingGlass className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by number or title"
              className="w-full pl-8 pr-7 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink bg-panel"
            />
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); setPage(1); }}
                className="absolute inset-y-0 right-0 pr-2 flex items-center text-faint hover:text-ink-soft"
              >
                <HiXMark className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="text-sm px-3 py-2 border border-line-strong rounded-control bg-panel"
          >
            <option value="">All statuses</option>
            <option value="SUBMITTED">Submitted (not assigned)</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <Button
            variant="outline"
            icon={HiArrowDownTray}
            loading={exporting}
            onClick={handleExportCsv}
            title="Download municipal complaints CSV report"
          >
            Export CSV
          </Button>
        </div>
      </div>

      {/* Table & Mobile Cards */}
      <div className="bg-panel border border-line rounded-panel shadow-panel overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={8} />
          </div>
        ) : complaints.length === 0 ? (
          (statusFilter || search) ? (
            <EmptyState
              title="No complaints match filters"
              description="No municipal complaints match the selected filter criteria."
              actionText="Clear Filters"
              onAction={() => { setStatusFilter(''); setSearch(''); setPage(1); }}
            />
          ) : (
            <EmptyState
              title="No complaints in the system"
              description="The municipal database has no complaints recorded."
            />
          )
        ) : (
          <>
            {/* Desktop Table View (md:block) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="sticky top-0 bg-sunken text-muted text-left border-b border-line">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">No.</th>
                    <th className="px-4 py-2.5 font-semibold">Complaint</th>
                    <th className="px-4 py-2.5 font-semibold">Priority</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Handled by</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {complaints.map((c) => (
                    <tr key={c.complaint_id} className="hover:bg-sunken/60 transition">
                      <td className="px-4 py-3 font-display font-semibold text-ink num whitespace-nowrap">#{c.complaint_id}</td>
                      <td className="px-4 py-3 max-w-xs lg:max-w-sm">
                        <Link to={`/admin/complaints/${c.complaint_id}`} className="font-medium text-ink hover:text-brand-ink hover:underline block truncate">
                          {c.title}
                        </Link>
                        <p className="text-xs text-muted truncate">{c.ward_name}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap"><PriorityBadge priority={c.priority} /></td>
                      <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={c.status} /></td>
                      <td className="px-4 py-3 max-w-[11rem]">
                        <p className="text-ink-soft truncate">{c.officer_name || 'No officer yet'}</p>
                        <p className="text-xs text-muted truncate">{c.department_name || 'No department'}</p>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleOpenAssignModal(c)}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink border border-brand-line px-2.5 py-1 rounded-control hover:bg-brand-soft transition"
                          >
                            <HiUserPlus className="w-4 h-4" /> Assign
                          </button>
                          {!['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status) && (
                            <button
                              onClick={() => {
                                setRejectingComplaint(c);
                                setRejectRemarks('');
                              }}
                              className="text-sm font-semibold text-signal-ink px-2 py-1 rounded-control hover:bg-signal-soft transition"
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card / List View (block md:hidden) */}
            <div className="block md:hidden divide-y divide-line-soft">
              {complaints.map((c) => (
                <div key={c.complaint_id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold text-ink num">#{c.complaint_id}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink leading-snug">{c.title}</h3>
                    <p className="text-xs text-muted mt-1">
                      {c.ward_name || 'Ward not set'}, {c.department_name || 'no department yet'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-ink-soft">
                    <PriorityBadge priority={c.priority} />
                    <span>Officer: <strong className="text-ink">{c.officer_name || 'None'}</strong></span>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-line-soft">
                    <Link
                      to={`/admin/complaints/${c.complaint_id}`}
                      className="text-xs font-semibold text-ink-soft bg-sunken px-2.5 py-1.5 rounded hover:bg-line transition"
                    >
                      Inspect
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleOpenAssignModal(c)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink bg-brand-soft px-2.5 py-1.5 rounded hover:bg-brand hover:text-white transition"
                    >
                      <HiUserPlus className="w-3.5 h-3.5" /> Assign
                    </button>
                    {!['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingComplaint(c);
                          setRejectRemarks('');
                        }}
                        className="inline-flex items-center text-xs font-semibold text-signal-ink bg-signal-soft px-2.5 py-1.5 rounded hover:bg-signal hover:text-white transition"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {totalPages > 1 && (
          <div className="p-4 border-t border-line-soft flex items-center justify-between text-xs text-muted">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Assignment Modal */}
      {assigningComplaint && (
        <Modal
          isOpen={true}
          onClose={() => setAssigningComplaint(null)}
          title={`Assign Case #${assigningComplaint.complaint_id}`}
        >
          <form onSubmit={handleConfirmAssignment} className="space-y-4">
            {assignError && (
              <div className="p-3 rounded-control bg-signal-soft border border-signal-line text-signal-ink text-xs font-medium">
                {assignError}
              </div>
            )}
            <div>
              <span className="text-xs text-faint font-semibold block">Complaint</span>
              <p className="text-sm font-bold text-ink">{assigningComplaint.title}</p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="assign-dept">
                Municipal Department <span className="text-signal-ink">*</span>
              </label>
              <select
                id="assign-dept"
                required
                value={selectedDept}
                onChange={(e) => {
                  setSelectedDept(e.target.value);
                  setSelectedOfficer('');
                }}
                className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink bg-panel"
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.department_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="assign-officer">
                Assign Field Officer
              </label>
              <select
                id="assign-officer"
                value={selectedOfficer}
                onChange={(e) => setSelectedOfficer(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink bg-panel"
              >
                <option value="">Allocate later (Queue for Department)</option>
                {deptOfficers.map((o) => (
                  <option key={o.user_id} value={o.user_id}>
                    {o.name} ({o.active_cases || 0} active cases)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="assign-priority">
                Priority (sets the SLA deadline)
              </label>
              <select
                id="assign-priority"
                value={selectedPriority}
                onChange={(e) => setSelectedPriority(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink bg-panel"
              >
                <option value="LOW">Low (7 days)</option>
                <option value="MEDIUM">Medium (4 days)</option>
                <option value="HIGH">High (48 hours)</option>
                <option value="CRITICAL">Critical (24 hours)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="assign-remarks">
                Assignment Remarks / Instructions
              </label>
              <textarea
                id="assign-remarks"
                rows={3}
                value={assignRemarks}
                onChange={(e) => setAssignRemarks(e.target.value)}
                placeholder="Dispatched team, priority instructions, site notes..."
                className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" type="button" onClick={() => setAssigningComplaint(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={assigning}>
                Confirm Assignment
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Rejection Confirmation Modal */}
      {rejectingComplaint && (
        <Modal
          isOpen={true}
          onClose={() => setRejectingComplaint(null)}
          title={`Reject Complaint #${rejectingComplaint.complaint_id}`}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleConfirmReject} className="space-y-4">
            <div className="p-3 bg-signal-soft border border-signal-line rounded-control text-signal-ink text-xs">
              <p className="font-semibold text-sm">
                Reject complaint #{rejectingComplaint.complaint_id}? This cannot be undone.
              </p>
              <p className="mt-1 text-signal-ink">
                The citizen will be notified that this report was determined to be invalid or out of municipal jurisdiction.
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="reject-remarks">
                Rejection Remarks (Optional)
              </label>
              <textarea
                id="reject-remarks"
                rows={3}
                value={rejectRemarks}
                onChange={(e) => setRejectRemarks(e.target.value)}
                placeholder="Reason for rejecting this complaint (e.g., duplicate submission, outside municipal jurisdiction)..."
                className="w-full px-3 py-2 text-xs border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-signal"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setRejectingComplaint(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                type="submit"
                loading={rejecting}
              >
                Reject
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
