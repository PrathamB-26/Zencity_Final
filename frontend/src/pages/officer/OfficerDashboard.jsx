import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { complaintsApi } from '../../services/api';
import KpiCard from '../../components/KpiCard';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import { TableSkeleton } from '../../components/skeletons/PageSkeletons';
import EmptyState from '../../components/EmptyState';
import {
  HiBriefcase,
  HiClock,
  HiCheckCircle,
  HiExclamationTriangle,
  HiPencilSquare,
} from 'react-icons/hi2';
import { formatDate } from '../../utils/time';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

// Moves an assigned officer may make, matching VALID_TRANSITIONS in the API's complaintService
const OFFICER_NEXT_STATUS = {
  ASSIGNED: [
    { value: 'IN_PROGRESS', label: 'IN_PROGRESS (Dispatched work crew)' },
    { value: 'REJECTED', label: 'REJECTED (Not actionable; explain why)' },
  ],
  IN_PROGRESS: [
    { value: 'RESOLVED', label: 'RESOLVED (Maintenance completed)' },
  ],
};

export default function OfficerDashboard() {
  useDocumentTitle('Work Queue');
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  // Status update modal state
  const [activeComplaint, setActiveComplaint] = useState(null);
  const [targetStatus, setTargetStatus] = useState('IN_PROGRESS');
  const [remarks, setRemarks] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState('');

  const fetchAssigned = () => {
    setLoading(true);
    complaintsApi.list({ limit: 50 })
      .then((res) => {
        if (res.data.success) {
          setComplaints(res.data.data);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchAssigned();
  }, []);

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!activeComplaint) return;
    setUpdating(true);
    setUpdateError('');
    try {
      const res = await complaintsApi.updateStatus(activeComplaint.complaint_id, {
        status: targetStatus,
        remarks: remarks || `Field update by assigned officer to ${targetStatus}`,
      });
      if (res.data.success) {
        setActiveComplaint(null);
        setRemarks('');
        fetchAssigned();
      }
    } catch (err) {
      setUpdateError(err.response?.data?.message || 'Error updating status.');
    } finally {
      setUpdating(false);
    }
  };

  const totalAssigned = complaints.length;
  const inProgress = complaints.filter((c) => c.status === 'IN_PROGRESS').length;
  const resolved = complaints.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED').length;
  const highPriority = complaints.filter((c) => ['HIGH', 'CRITICAL'].includes(c.priority) && !['RESOLVED', 'CLOSED'].includes(c.status)).length;
  const overdue = complaints.filter((c) => c.due_date && new Date(c.due_date) < new Date() && !['RESOLVED', 'CLOSED'].includes(c.status)).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Your work queue</h1>
        <p className="text-muted mt-1">
          Complaints assigned to you, what is due next, and the remarks you have recorded.
        </p>
      </div>

      {/* Operational KPI Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <KpiCard title="Total Assigned" value={totalAssigned} icon={HiBriefcase} color="civic" />
        <KpiCard title="In Progress" value={inProgress} icon={HiClock} color="amber" />
        <KpiCard title="Resolved" value={resolved} icon={HiCheckCircle} color="civic" />
        <KpiCard title="High / Critical" value={highPriority} icon={HiExclamationTriangle} color="rose" />
        <KpiCard title="Overdue SLA" value={overdue} icon={HiClock} color="rose" />
      </div>

      {/* Assigned Cases Table */}
      <div className="bg-panel border border-line rounded-panel shadow-panel p-6">
        <h2 className="font-display text-base font-bold text-ink mb-4">Assigned to you</h2>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : complaints.length === 0 ? (
          <EmptyState
            title="Queue Clear"
            description="There are currently no civic complaints assigned to your department queue."
            icon={HiCheckCircle}
          />
        ) : (
          <div className="overflow-x-auto rounded-control border border-line-soft">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-sunken text-muted text-left border-b border-line">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">No.</th>
                  <th className="px-4 py-2.5 font-semibold">Complaint</th>
                  <th className="px-4 py-2.5 font-semibold">Ward</th>
                  <th className="px-4 py-2.5 font-semibold">Category</th>
                  <th className="px-4 py-2.5 font-semibold">Priority</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Due</th>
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
                    <td className="px-4 py-3 text-ink-soft text-xs">{c.ward_name}</td>
                    <td className="px-4 py-3 text-ink-soft">{c.category_name}</td>
                    <td className="px-4 py-3">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3 text-sm text-muted whitespace-nowrap">
                      {c.due_date ? formatDate(c.due_date) : 'Not set'}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <Link
                        to={`/officer/complaints/${c.complaint_id}`}
                        className="text-xs font-semibold text-ink-soft hover:text-ink"
                      >
                        Inspect
                      </Link>
                      {OFFICER_NEXT_STATUS[c.status] && (
                        <button
                          onClick={() => {
                            setActiveComplaint(c);
                            setTargetStatus(OFFICER_NEXT_STATUS[c.status][0].value);
                            setUpdateError('');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink bg-brand-soft px-2.5 py-1 rounded hover:bg-brand hover:text-white transition"
                        >
                          <HiPencilSquare className="w-3.5 h-3.5" /> Update Status
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Status Update Modal */}
      {activeComplaint && (
        <Modal
          isOpen={true}
          onClose={() => setActiveComplaint(null)}
          title={`Update Complaint #${activeComplaint.complaint_id}`}
        >
          <form onSubmit={handleUpdateStatus} className="space-y-4">
            {updateError && (
              <div className="p-3 rounded-control bg-signal-soft border border-signal-line text-signal-ink text-xs font-medium">
                {updateError}
              </div>
            )}
            <div>
              <span className="text-xs text-faint font-semibold block">Complaint</span>
              <p className="text-sm font-bold text-ink">{activeComplaint.title}</p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="status-select">
                Target Transition Status
              </label>
              <select
                id="status-select"
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink bg-panel"
              >
                {(OFFICER_NEXT_STATUS[activeComplaint.status] || []).map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="status-remarks">
                Work Remarks & Resolution Information
              </label>
              <textarea
                id="status-remarks"
                rows={3}
                required
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Document repairs completed, materials used, or inspection outcome..."
                className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" type="button" onClick={() => setActiveComplaint(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={updating}>
                Confirm Status Transition
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
