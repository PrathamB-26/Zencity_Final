import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { complaintsApi, feedbackApi, getImageUrl } from '../../services/api';
import { getMapDefaultCenter } from '../../config/mapConfig';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import ComplaintTimeline from '../../components/ComplaintTimeline';
import Button from '../../components/Button';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import Modal from '../../components/Modal';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import {
  HiArrowLeft,
  HiMapPin,
  HiStar,
  HiCheckCircle,
  HiExclamationCircle,
} from 'react-icons/hi2';

// Offline-capable vector pin icon
const markerIcon = new L.DivIcon({
  className: 'custom-map-pin',
  html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;background:#174a8b;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid white;box-shadow:0 2px 5px rgba(0,0,0,0.4);"><div style="width:8px;height:8px;background:white;border-radius:50%;transform:rotate(45deg);"></div></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28],
});

export default function ComplaintDetails() {
  const { id } = useParams();
  const toast = useToast();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Feedback form
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);

  const { user: authUser } = useAuth();
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  // Dispute form
  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const handleWithdrawSubmit = async () => {
    setSubmittingWithdraw(true);
    try {
      const res = await complaintsApi.withdraw(id);
      if (res.data.success) {
        toast.success('Complaint withdrawn successfully.');
        setIsWithdrawModalOpen(false);
        fetchDetails();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to withdraw complaint.');
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  const fetchDetails = () => {
    complaintsApi.getById(id)
      .then((res) => {
        if (res.data.success) {
          setComplaint(res.data.complaint);
        }
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Unable to load complaint details.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDetails();
  }, [id]);

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    setSubmittingFeedback(true);
    try {
      const res = await feedbackApi.create({
        complaint_id: complaint.complaint_id,
        rating,
        comment,
      });
      if (res.data.success) {
        setFeedbackSuccess(true);
        toast.success('Thank you! Your feedback has been recorded and ticket marked as closed.');
        fetchDetails(); // Refresh to show CLOSED status
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleDisputeSubmit = async (e) => {
    e.preventDefault();
    const trimmed = disputeReason.trim();
    if (trimmed.length < 10) {
      toast.error('Dispute reason must be at least 10 characters.');
      return;
    }
    setSubmittingDispute(true);
    try {
      const res = await complaintsApi.dispute(complaint.complaint_id, {
        dispute_reason: trimmed,
      });
      if (res.data.success) {
        toast.success(res.data.message || 'Complaint resolution disputed successfully. Ticket reopened for review.');
        setIsDisputeModalOpen(false);
        setDisputeReason('');
        fetchDetails();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit dispute.');
    } finally {
      setSubmittingDispute(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <LoadingSkeleton count={3} />
      </div>
    );
  }

  if (error || !complaint) {
    return (
      <div className="max-w-xl mx-auto text-center py-12 bg-panel rounded-panel border border-line p-8">
        <HiExclamationCircle className="w-10 h-10 text-signal-ink mx-auto mb-2" />
        <h2 className="font-display text-base font-bold text-ink">Error Loading Ticket</h2>
        <p className="text-xs text-muted mt-1">{error}</p>
        <Link to="/citizen/complaints" className="inline-block mt-4 text-xs font-semibold text-brand-ink">
          ← Back to complaints list
        </Link>
      </div>
    );
  }

  const coords = complaint.latitude && complaint.longitude
    ? [parseFloat(complaint.latitude), parseFloat(complaint.longitude)]
    : getMapDefaultCenter();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="bg-panel border border-line rounded-panel p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link to="/citizen/complaints" className="text-xs text-muted hover:text-brand-ink flex items-center gap-1 mb-2">
            <HiArrowLeft className="w-3.5 h-3.5" /> Back to My Complaints
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-3xl font-bold text-ink">Complaint #{complaint.complaint_id}</h1>
            <StatusBadge status={complaint.status} />
            <PriorityBadge priority={complaint.priority} />
          </div>
          <p className="text-xs text-muted mt-1">
            Reported on {new Date(complaint.created_at).toLocaleString()}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          {complaint.due_date && (
            <div className="text-left sm:text-right sm:border-l sm:pl-4 sm:border-line">
              <span className="text-[11px] text-faint font-semibold block">SLA Target Due Date</span>
              <span className="text-xs font-bold text-ink">{new Date(complaint.due_date).toLocaleDateString()}</span>
            </div>
          )}

          {complaint.status === 'SUBMITTED' && authUser && complaint.user_id === authUser.user_id && (
            <div className="flex items-center gap-2">
              <Link to={`/citizen/complaints/${complaint.complaint_id}/edit`}>
                <Button variant="secondary" size="sm">
                  Edit
                </Button>
              </Link>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setIsWithdrawModalOpen(true)}
              >
                Withdraw
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Lifecycle Progress Stepper */}
      <ComplaintTimeline currentStatus={complaint.status} history={complaint.history || []} />

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Information & Image */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-panel border border-line rounded-panel p-6 space-y-4">
            <div>
              <span className="text-xs font-semibold text-brand-ink">
                {complaint.category_group} / {complaint.category_name}
              </span>
              <h2 className="font-display text-lg font-bold text-ink mt-1">{complaint.title}</h2>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-faint">Problem Description</h4>
              <p className="text-sm text-ink-soft mt-1 whitespace-pre-wrap leading-relaxed">
                {complaint.description}
              </p>
            </div>

            {/* Evidence Image */}
            {complaint.image && (
              <div>
                <h4 className="text-xs font-semibold text-faint mb-2">Attached Evidence</h4>
                <div className="rounded-control overflow-hidden border border-line max-h-72 bg-sunken flex items-center justify-center">
                  <img
                    src={getImageUrl(complaint.image)}
                    alt="Evidence photograph"
                    className="max-h-72 w-full object-contain"
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Citizen Feedback Form (Only when RESOLVED) */}
          {complaint.status === 'RESOLVED' && !complaint.feedback_rating && !feedbackSuccess && (
            <div className="bg-cleared-soft border border-cleared-line rounded-panel p-6">
              <div className="flex items-center gap-2 mb-2">
                <HiCheckCircle className="w-6 h-6 text-cleared-ink" />
                <h3 className="font-display text-base font-bold text-cleared-ink">Resolution Feedback Required</h3>
              </div>
              <p className="text-xs text-cleared-ink mb-4">
                Field teams marked this civic issue as resolved. Please verify the repair and provide rating feedback to close the case.
              </p>

              <form onSubmit={handleFeedbackSubmit} className="space-y-4 bg-panel p-4 rounded-panel border border-cleared-line">
                <div>
                  <label className="block text-xs font-semibold text-ink-soft mb-2">
                    Satisfaction Rating (1 to 5 Stars)
                  </label>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setRating(star)}
                        className={`p-1 rounded transition ${star <= rating ? 'text-warn-ink' : 'text-faint'}`}
                      >
                        <HiStar className="w-7 h-7 fill-current" />
                      </button>
                    ))}
                    <span className="text-xs font-bold text-ink-soft ml-2">{rating} / 5 Stars</span>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="fb-comment">
                    Remarks on Repair Work
                  </label>
                  <textarea
                    id="fb-comment"
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Comment on repair speed, thoroughness, or remaining issues..."
                    className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
                  />
                </div>

                <Button type="submit" variant="primary" loading={submittingFeedback}>
                  Submit Rating & Close Ticket
                </Button>
              </form>
            </div>
          )}

          {/* Recorded Feedback Display */}
          {(complaint.feedback_rating || feedbackSuccess) && (
            <div className="bg-panel border border-line rounded-panel p-6">
              <h3 className="font-display text-sm font-bold text-ink mb-2">Recorded Citizen Satisfaction</h3>
              <div className="flex items-center gap-1 text-warn-ink mb-2">
                {Array.from({ length: complaint.feedback_rating || rating }).map((_, i) => (
                  <HiStar key={i} className="w-5 h-5 fill-current" />
                ))}
                <span className="text-xs font-bold text-ink-soft ml-2">
                  {complaint.feedback_rating || rating} / 5 Stars
                </span>
              </div>
              <p className="text-xs text-ink-soft bg-sunken p-3 rounded border border-line-soft italic">
                "{complaint.feedback_comment || comment || 'Resolution confirmed.'}"
              </p>
            </div>
          )}

          {/* Citizen Dispute Option (Only when RESOLVED and no prior dispute) */}
          {complaint.status === 'RESOLVED' && !complaint.history?.some((h) => h.remarks && h.remarks.startsWith('Citizen dispute:')) && (
            <div className="bg-warn-soft/80 border border-warn-line rounded-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-warn-ink block">Not satisfied with the repair?</span>
                <span className="text-[11px] text-warn-ink">
                  If the civic issue was not fixed adequately, you may dispute this resolution to reopen the ticket.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsDisputeModalOpen(true)}
                className="text-xs font-bold text-warn-ink hover:text-warn-ink underline text-left sm:text-right shrink-0"
              >
                Dispute this resolution
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Municipal Assignment & Map */}
        <div className="space-y-6">
          <div className="bg-panel border border-line rounded-panel p-6 space-y-4">
            <h3 className="font-display text-sm font-bold text-ink pb-2 border-b border-line-soft">
              Municipal Assignment
            </h3>

            <div>
              <span className="text-[11px] text-faint font-semibold block">Responsible Department</span>
              <span className="text-sm font-bold text-ink">{complaint.department_name || 'Unassigned'}</span>
            </div>

            <div>
              <span className="text-[11px] text-faint font-semibold block">Administrative Ward</span>
              <span className="text-sm font-semibold text-ink">{complaint.ward_name} ({complaint.zone})</span>
            </div>

            <div>
              <span className="text-[11px] text-faint font-semibold block">Assigned Officer</span>
              <span className="text-sm font-semibold text-ink">
                {complaint.officer_name || 'Awaiting field crew allocation'}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-faint font-semibold block">Location</span>
              <span className="text-xs text-ink-soft">{complaint.location_text || 'Coordinates provided'}</span>
            </div>
          </div>

          {/* Interactive Mini Map */}
          <div className="bg-panel border border-line rounded-panel p-6 space-y-2">
            <div className="flex items-center gap-1 text-xs font-bold text-ink">
              <HiMapPin className="w-4 h-4 text-brand-ink" /> Issue Location Map
            </div>
            <div className="h-52 rounded-control overflow-hidden border border-line">
              <MapContainer center={coords} zoom={14} scrollWheelZoom={false}>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={coords} icon={markerIcon}>
                  <Popup>
                    <div className="text-xs">
                      <strong>#{complaint.complaint_id}</strong>: {complaint.title}
                    </div>
                  </Popup>
                </Marker>
              </MapContainer>
            </div>
            <span className="text-[10px] text-faint block text-right">
              Lat: {coords[0].toFixed(4)}, Lon: {coords[1].toFixed(4)}
            </span>
          </div>
        </div>
      </div>

      {/* Citizen Dispute Modal Dialog */}
      <Modal
        isOpen={isDisputeModalOpen}
        onClose={() => setIsDisputeModalOpen(false)}
        title="Dispute Resolution & Reopen Ticket"
      >
        <form onSubmit={handleDisputeSubmit} className="space-y-4">
          <p className="text-xs text-ink-soft">
            Please explain why the resolution was unsatisfactory. Your ticket will be reopened to <strong>IN_PROGRESS</strong> and escalated to field supervisors.
          </p>

          <div>
            <label htmlFor="dispute-reason" className="block text-sm font-semibold text-ink mb-1.5">
              Dispute Reason <span className="text-signal-ink">*</span>
            </label>
            <textarea
              id="dispute-reason"
              rows={4}
              required
              minLength={10}
              maxLength={500}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Detail what repair work was inadequate or incomplete (10-500 characters)..."
              className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
            />
            <div className="flex justify-between text-[11px] text-faint mt-1">
              <span>Minimum 10 characters</span>
              <span>{disputeReason.length} / 500</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-line-soft">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setIsDisputeModalOpen(false)}
              disabled={submittingDispute}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              type="submit"
              loading={submittingDispute}
              disabled={disputeReason.trim().length < 10}
            >
              Confirm Dispute & Reopen
            </Button>
          </div>
        </form>
      </Modal>

      {/* Citizen Withdraw Modal Dialog */}
      <Modal
        isOpen={isWithdrawModalOpen}
        onClose={() => setIsWithdrawModalOpen(false)}
        title="Withdraw Complaint"
      >
        <div className="space-y-4">
          <p className="text-xs text-ink-soft">
            Are you sure you want to withdraw complaint <strong>#{complaint?.complaint_id}</strong>? Once withdrawn, municipal crews will not process this ticket.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-line-soft">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setIsWithdrawModalOpen(false)}
              disabled={submittingWithdraw}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              type="button"
              loading={submittingWithdraw}
              onClick={handleWithdrawSubmit}
            >
              Confirm Withdrawal
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
