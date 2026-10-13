import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { complaintsApi, departmentsApi, usersApi } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { useToast } from '../../context/ToastContext';
import { HiUserPlus, HiPencilSquare, HiMagnifyingGlass, HiXMark } from 'react-icons/hi2';

export default function ComplaintManagement() {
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
        toast.success(`Complaint #${assigningComplaint.complaint_id} assigned successfully.`);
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
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Municipal Complaint Desk</h1>
          <p className="text-xs text-gray-500 mt-1">Review cases, dispatch departments, and assign field officers</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:w-64">
            <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-gray-400">
              <HiMagnifyingGlass className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, title, keyword..."
              className="w-full pl-8 pr-7 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic bg-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); setPage(1); }}
                className="absolute inset-y-0 right-0 pr-2 flex items-center text-gray-400 hover:text-gray-600"
              >
                <HiXMark className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="text-xs px-3 py-2 border border-gray-300 rounded-lg bg-white"
          >
            <option value="">All Statuses</option>
            <option value="SUBMITTED">Submitted (Unassigned)</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
      </div>

      {/* Table & Mobile Cards */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-6">
            <LoadingSkeleton type="table" count={5} />
          </div>
        ) : complaints.length === 0 ? (
          <EmptyState
            title="No complaints found"
            description="No cases match current filter criteria."
          />
        ) : (
          <>
            {/* Desktop Table View (md:block) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-semibold">
                  <tr>
                    <th className="px-4 py-3 text-left">Case ID</th>
                    <th className="px-4 py-3 text-left">Problem Title</th>
                    <th className="px-4 py-3 text-left">Ward Area</th>
                    <th className="px-4 py-3 text-left">Priority</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Department</th>
                    <th className="px-4 py-3 text-left">Handling Officer</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {complaints.map((c) => (
                    <tr key={c.complaint_id} className="hover:bg-gray-50/60 transition">
                      <td className="px-4 py-3 font-semibold text-gray-900">#{c.complaint_id}</td>
                      <td className="px-4 py-3 font-medium text-gray-800 max-w-xs truncate">{c.title}</td>
                      <td className="px-4 py-3 text-xs text-gray-600">{c.ward_name}</td>
                      <td className="px-4 py-3"><PriorityBadge priority={c.priority} /></td>
                      <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                      <td className="px-4 py-3 text-xs text-gray-700">{c.department_name || 'Unassigned'}</td>
                      <td className="px-4 py-3 text-xs text-gray-700">{c.officer_name || 'None'}</td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <Link
                          to={`/citizen/complaints/${c.complaint_id}`}
                          className="text-xs font-semibold text-gray-600 hover:text-gray-900"
                        >
                          Inspect
                        </Link>
                        <button
                          onClick={() => handleOpenAssignModal(c)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-civic bg-civic-pale px-2.5 py-1 rounded hover:bg-civic hover:text-white transition"
                        >
                          <HiUserPlus className="w-3.5 h-3.5" /> Assign
                        </button>
                        {!['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status) && (
                          <button
                            onClick={() => {
                              setRejectingComplaint(c);
                              setRejectRemarks('');
                            }}
                            className="inline-flex items-center text-xs font-semibold text-rose-600 bg-rose-50 px-2 py-1 rounded hover:bg-rose-600 hover:text-white transition"
                          >
                            Reject
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card / List View (block md:hidden) */}
            <div className="block md:hidden divide-y divide-gray-100">
              {complaints.map((c) => (
                <div key={c.complaint_id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-gray-900">Case #{c.complaint_id}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 leading-snug">{c.title}</h3>
                    <p className="text-xs text-gray-500 mt-1">
                      {c.ward_name || 'Ward Area'} &bull; {c.department_name || 'Unassigned Dept'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-600">
                    <PriorityBadge priority={c.priority} />
                    <span>Officer: <strong className="text-gray-800">{c.officer_name || 'None'}</strong></span>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-gray-50">
                    <Link
                      to={`/citizen/complaints/${c.complaint_id}`}
                      className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1.5 rounded hover:bg-gray-200 transition"
                    >
                      Inspect
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleOpenAssignModal(c)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-civic bg-civic-pale px-2.5 py-1.5 rounded hover:bg-civic hover:text-white transition"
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
                        className="inline-flex items-center text-xs font-semibold text-rose-600 bg-rose-50 px-2.5 py-1.5 rounded hover:bg-rose-600 hover:text-white transition"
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
          <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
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
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {assignError}
              </div>
            )}
            <div>
              <span className="text-xs text-gray-400 font-semibold uppercase block">Problem Title</span>
              <p className="text-sm font-bold text-gray-800">{assigningComplaint.title}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="assign-dept">
                Municipal Department <span className="text-rose-500">*</span>
              </label>
              <select
                id="assign-dept"
                required
                value={selectedDept}
                onChange={(e) => {
                  setSelectedDept(e.target.value);
                  setSelectedOfficer('');
                }}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic bg-white"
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
              <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="assign-officer">
                Assign Field Officer
              </label>
              <select
                id="assign-officer"
                value={selectedOfficer}
                onChange={(e) => setSelectedOfficer(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic bg-white"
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
              <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="assign-priority">
                Priority (sets the SLA deadline)
              </label>
              <select
                id="assign-priority"
                value={selectedPriority}
                onChange={(e) => setSelectedPriority(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic bg-white"
              >
                <option value="LOW">Low (7 days)</option>
                <option value="MEDIUM">Medium (4 days)</option>
                <option value="HIGH">High (48 hours)</option>
                <option value="CRITICAL">Critical (24 hours)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="assign-remarks">
                Assignment Remarks / Instructions
              </label>
              <textarea
                id="assign-remarks"
                rows={3}
                value={assignRemarks}
                onChange={(e) => setAssignRemarks(e.target.value)}
                placeholder="Dispatched team, priority instructions, site notes..."
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setAssigningComplaint(null)}>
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
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 text-xs">
              <p className="font-semibold text-sm">
                Reject complaint #{rejectingComplaint.complaint_id}? This cannot be undone.
              </p>
              <p className="mt-1 text-rose-800">
                The citizen will be notified that this report was determined to be invalid or out of municipal jurisdiction.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="reject-remarks">
                Rejection Remarks (Optional)
              </label>
              <textarea
                id="reject-remarks"
                rows={3}
                value={rejectRemarks}
                onChange={(e) => setRejectRemarks(e.target.value)}
                placeholder="Reason for rejecting this complaint (e.g., duplicate submission, outside municipal jurisdiction)..."
                className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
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
