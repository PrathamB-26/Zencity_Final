import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import { complaintsApi, feedbackApi } from '../../services/api';
import ComplaintPhoto from '../../components/ComplaintPhoto';
import { getMapDefaultCenter } from '../../config/mapConfig';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import ComplaintTimeline from '../../components/ComplaintTimeline';
import LaneTrack from '../../components/LaneTrack';
import { departmentColor } from '../../utils/department';
import { formatDate, formatDateTime, timeAgo } from '../../utils/time';
import { stationPin } from '../../utils/mapPins';
import Button from '../../components/Button';
import { ComplaintDetailSkeleton } from '../../components/skeletons/PageSkeletons';
import Modal from '../../components/Modal';
import TrackingCodeShare from '../../components/TrackingCodeShare';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  HiArrowLeft,
  HiStar,
  HiXCircle,
} from 'react-icons/hi2';

export default function ComplaintDetails() {
  const { id } = useParams();
  useDocumentTitle(`Complaint #${id}`);
  const toast = useToast();
  const [complaint, setComplaint] = useState(null);
  const [estimate, setEstimate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // 'forbidden' (403), 'missing' (404/400) or 'failed' (network/5xx) decides the error copy
  const [errorKind, setErrorKind] = useState('failed');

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
    // Full records need sign-in; signed-out visitors use the tracking code on /track instead.
    if (!authUser) {
      setLoading(false);
      return;
    }

    complaintsApi.getById(id)
      .then((res) => {
        if (res.data.success) {
          setComplaint(res.data.complaint);
          setError('');
          if (!['RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN'].includes(res.data.complaint.status)) {
            if (typeof complaintsApi.getEstimate === 'function') {
              try {
                complaintsApi.getEstimate(id)
                  .then((estRes) => {
                    if (estRes?.data?.success && estRes.data.prediction) {
                      setEstimate(estRes.data.prediction);
                    }
                  })
                  .catch(() => {
                    // Fail gracefully if prediction is unavailable
                  });
              } catch (_err) {
                // Ignore sync errors
              }
            }
          }
        }
      })
      .catch((err) => {
        const status = err.response?.status;
        setErrorKind(status === 403 ? 'forbidden' : status === 404 || status === 400 ? 'missing' : 'failed');
        setError(err.response?.data?.message || err.userMessage || 'Unable to load complaint details.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDetails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, authUser]);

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
    return <ComplaintDetailSkeleton />;
  }

  if (!authUser) {
    return (
      <div className="max-w-xl mx-auto py-12 bg-panel rounded-panel border border-line p-8">
        <h2 className="font-display text-2xl font-bold text-ink">Sign in to open complaint #{id}</h2>
        <p className="text-muted mt-2">
          Full complaint records are only shown to the person who reported them and to municipal staff.
          To check the status without an account, use the tracking code you received when filing.
        </p>
        <div className="mt-5 flex flex-wrap gap-4">
          <Link to={`/login?redirect=/citizen/complaints/${id}`} className="font-semibold text-brand-ink hover:underline">
            Sign in
          </Link>
          <Link to="/track" className="font-semibold text-brand-ink hover:underline">
            Track with a code
          </Link>
        </div>
      </div>
    );
  }

  if (error || !complaint) {
    const errorBackLink = authUser.role === 'ADMIN'
        ? { to: '/admin/complaints', label: 'Back to all complaints' }
        : authUser.role === 'OFFICER'
          ? { to: '/officer/assigned', label: 'Back to assigned complaints' }
          : { to: '/citizen/complaints', label: 'Back to my complaints' };

    const errorCopy = {
      forbidden: {
        title: 'This complaint isn’t available to your account',
        body: 'It belongs to another reporter or to a department you don’t work in. If you have its tracking code, you can still check its status on the tracking page.',
      },
      missing: {
        title: `Complaint #${id} doesn’t exist`,
        body: 'Check the number and try again.',
      },
      failed: {
        title: 'We couldn’t open this complaint',
        body: error || 'Check your connection and try again.',
      },
    }[errorKind];

    return (
      <div role="alert" className="max-w-xl mx-auto py-12 bg-panel rounded-panel border border-line p-8">
        <h2 className="font-display text-2xl font-bold text-ink">{errorCopy.title}</h2>
        <p className="text-muted mt-2">{errorCopy.body}</p>
        <div className="mt-5 flex flex-wrap gap-4">
          <Link to={errorBackLink.to} className="font-semibold text-brand-ink hover:underline">
            {errorBackLink.label}
          </Link>
          {errorKind === 'forbidden' && (
            <Link to="/track" className="font-semibold text-brand-ink hover:underline">Track with a code</Link>
          )}
        </div>
      </div>
    );
  }

  const coords = complaint.latitude && complaint.longitude
    ? [parseFloat(complaint.latitude), parseFloat(complaint.longitude)]
    : getMapDefaultCenter();

  const isOpen = !['RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN'].includes(complaint.status);
  const dueIn = complaint.due_date ? Math.ceil((new Date(complaint.due_date) - new Date()) / 86400000) : null;
  const dueText =
    dueIn === null || !isOpen
      ? null
      : dueIn < 0
        ? `${-dueIn} day${dueIn === -1 ? '' : 's'} overdue`
        : dueIn === 0
          ? 'Due today'
          : `Due in ${dueIn} day${dueIn === 1 ? '' : 's'}`;
  const isMine = complaint.status === 'SUBMITTED' && authUser && complaint.user_id === authUser.user_id;
  const isOwner = authUser && complaint.user_id === authUser.user_id;
  const showTrackingCode = complaint.tracking_code && (isOwner || authUser.role === 'ADMIN');
  const dept = complaint.department_name;

  const backLink = authUser.role === 'ADMIN'
    ? { to: '/admin/complaints', label: 'All complaints' }
    : authUser.role === 'OFFICER'
      ? { to: '/officer/assigned', label: 'Assigned complaints' }
      : { to: '/citizen/complaints', label: 'My complaints' };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Docket: who, what, where it stands */}
      <header className="bg-panel border border-line rounded-panel shadow-panel p-5 sm:p-7">
        <Link to={backLink.to} className="text-sm text-muted hover:text-brand-ink inline-flex items-center gap-1.5">
          <HiArrowLeft className="w-4 h-4" /> {backLink.label}
        </Link>

        <div className="mt-4 flex flex-col md:flex-row md:items-start justify-between gap-5">
          <div className="min-w-0">
            <p className="text-ink-soft flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-display text-2xl font-bold text-ink num">#{complaint.complaint_id}</span>
              <StatusBadge status={complaint.status} />
              <PriorityBadge priority={complaint.priority} />
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink leading-tight mt-2">{complaint.title}</h1>
            <p className="text-muted mt-2" title={formatDateTime(complaint.created_at)}>
              Reported {timeAgo(complaint.created_at)}
              {complaint.ward_name ? ` in ${complaint.ward_name}` : ''}
            </p>
            {showTrackingCode && <TrackingCodeShare code={complaint.tracking_code} />}
          </div>

          <div className="flex md:flex-col md:items-end gap-4 md:gap-3 flex-none">
            {dueText && (
              <p className={`font-semibold ${dueIn < 0 ? 'text-signal-ink' : 'text-ink'}`} title={`Target date ${formatDate(complaint.due_date)}`}>
                {dueText}
              </p>
            )}
            {estimate && isOpen && (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-control text-xs font-semibold bg-brand-soft text-brand-ink border border-brand-line shadow-subtle"
                title={`Confidence: ${estimate.confidence}. SLA Target: ${estimate.sla_target_hours}h. Model: ${estimate.model_type}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-brand-ink" />
                <span>Est. resolution: ~{estimate.estimated_days > 0 ? `${estimate.estimated_days} day${estimate.estimated_days === 1 ? '' : 's'}` : `${estimate.estimated_hours}h`}</span>
              </div>
            )}
            {isMine && (
              <div className="flex items-center gap-2">
                <Button to={`/citizen/complaints/${complaint.complaint_id}/edit`} variant="secondary" size="sm">
                  Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => setIsWithdrawModalOpen(true)}>
                  Withdraw
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-7 pt-6 border-t border-line-soft">
          {complaint.status === 'REJECTED' ? (
            <div className="flex items-start gap-3 p-3 bg-signal-soft border border-signal-line rounded-control text-signal-ink">
              <HiXCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>This complaint was rejected. The remarks in the activity log explain why.</span>
            </div>
          ) : complaint.status === 'WITHDRAWN' ? (
            <p className="text-muted">You withdrew this complaint, so the crews will not act on it.</p>
          ) : (
            <LaneTrack status={complaint.status} department={dept} labels draw />
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-6">
        <div className="space-y-6 min-w-0">
          <section className="bg-panel border border-line rounded-panel shadow-panel p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold text-ink">What was reported</h2>
            <p className="text-sm text-muted mt-0.5">{complaint.category_group}, {complaint.category_name}</p>
            <p className="text-ink-soft mt-3 whitespace-pre-wrap leading-relaxed max-w-prose">{complaint.description}</p>

            {complaint.image && (
              <ComplaintPhoto
                complaintId={complaint.complaint_id}
                alt="Photo attached to the complaint"
                className="max-h-80 w-full object-contain"
              >
                {(img) => (
                  <figure className="mt-5">
                    <div className="rounded-control overflow-hidden border border-line max-h-80 bg-sunken flex items-center justify-center">
                      {img}
                    </div>
                    <figcaption className="text-sm text-muted mt-1.5">Photo added with the complaint</figcaption>
                  </figure>
                )}
              </ComplaintPhoto>
            )}
          </section>

          {/* Feedback form (only for the citizen who filed it once the crew says it is fixed) */}
          {isOwner && complaint.status === 'RESOLVED' && !complaint.feedback_rating && !feedbackSuccess && (
            <section className="bg-cleared-soft border border-cleared-line rounded-panel p-5 sm:p-6">
              <h2 className="font-display text-xl font-bold text-cleared-ink">The crew says this is fixed. Is it?</h2>
              <p className="text-cleared-ink mt-1 max-w-prose">
                Take a look and rate the repair. Your rating closes the complaint. If it isn&rsquo;t fixed, you can reopen it below.
              </p>

              <form onSubmit={handleFeedbackSubmit} className="space-y-4 bg-panel p-4 mt-4 rounded-panel border border-cleared-line">
                <fieldset>
                  <legend className="block text-sm font-semibold text-ink-soft mb-2">How was the repair?</legend>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        aria-label={`${star} out of 5`}
                        aria-pressed={star === rating}
                        onClick={() => setRating(star)}
                        className={`p-1.5 rounded min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors ${
                          star <= rating ? 'text-warn-ink' : 'text-faint'
                        }`}
                      >
                        <HiStar className="w-7 h-7 fill-current" />
                      </button>
                    ))}
                    <span className="text-sm font-semibold text-ink-soft ml-2 num">{rating} out of 5</span>
                  </div>
                </fieldset>

                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="fb-comment">
                    Anything the department should know?
                  </label>
                  <textarea
                    id="fb-comment"
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="How quickly they came, how well it was done, anything left over"
                    className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
                  />
                </div>

                <Button type="submit" variant="primary" loading={submittingFeedback}>
                  Rate and close complaint
                </Button>
              </form>
            </section>
          )}

          {/* Public / non-owner resolution notice */}
          {!isOwner && complaint.status === 'RESOLVED' && !complaint.feedback_rating && (
            <section className="bg-cleared-soft border border-cleared-line rounded-panel p-5">
              <h2 className="font-display text-lg font-bold text-cleared-ink">Repair completed</h2>
              <p className="text-sm text-cleared-ink mt-1">
                The municipal department marked this issue as resolved.
              </p>
            </section>
          )}

          {(complaint.feedback_rating || feedbackSuccess) && (
            <section className="bg-panel border border-line rounded-panel p-5 sm:p-6">
              <h2 className="font-display text-xl font-bold text-ink">Citizen rating</h2>
              <div className="flex items-center gap-1 text-warn-ink mt-2" aria-label={`${complaint.feedback_rating || rating} out of 5`}>
                {Array.from({ length: complaint.feedback_rating || rating }).map((_, i) => (
                  <HiStar key={i} className="w-5 h-5 fill-current" />
                ))}
                <span className="text-sm font-semibold text-ink-soft ml-2 num">
                  {complaint.feedback_rating || rating} out of 5
                </span>
              </div>
              <p className="text-ink-soft bg-sunken p-3 rounded-control border border-line-soft mt-3">
                &ldquo;{complaint.feedback_comment || comment || 'Repair confirmed.'}&rdquo;
              </p>
            </section>
          )}

          {isOwner && complaint.status === 'RESOLVED' && !complaint.disputed_at && (
            <section className="bg-warn-soft border border-warn-line rounded-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-warn-ink">Still broken?</p>
                <p className="text-warn-ink text-sm">Tell us what was missed and the complaint goes back to the crew.</p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={() => setIsDisputeModalOpen(true)}>
                Reopen complaint
              </Button>
            </section>
          )}

          <ComplaintTimeline currentStatus={complaint.status} history={complaint.history || []} department={dept} showProgress={false} />
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
          <section className="bg-panel border border-line rounded-panel shadow-panel p-5">
            <h2 className="font-display text-lg font-bold text-ink">Who has it</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-muted">Department</dt>
                <dd className="font-semibold text-ink flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full flex-none" style={{ background: departmentColor(dept) }} aria-hidden="true" />
                  {dept || 'Not assigned yet'}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Ward</dt>
                <dd className="font-semibold text-ink">{complaint.ward_name}{complaint.zone ? `, ${complaint.zone}` : ''}</dd>
              </div>
              <div>
                <dt className="text-muted">Officer</dt>
                <dd className="font-semibold text-ink">{complaint.officer_name || 'Not assigned yet'}</dd>
              </div>
              <div>
                <dt className="text-muted">Location</dt>
                <dd className="text-ink-soft">{complaint.location_text || 'Pin on the map'}</dd>
              </div>
            </dl>
          </section>

          <section className="bg-panel border border-line rounded-panel shadow-panel p-5">
            <h2 className="font-display text-lg font-bold text-ink mb-3">On the map</h2>
            <div className="h-52 rounded-control overflow-hidden border border-line">
              <MapContainer center={coords} zoom={15} scrollWheelZoom={false}>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={coords} icon={stationPin(dept, complaint.priority, true)}>
                  <Popup>
                    <div className="text-sm">
                      <strong>#{complaint.complaint_id}</strong> {complaint.title}
                    </div>
                  </Popup>
                </Marker>
              </MapContainer>
            </div>
          </section>
        </aside>
      </div>

      {/* Citizen Dispute Modal Dialog */}
      <Modal
        isOpen={isDisputeModalOpen}
        onClose={() => setIsDisputeModalOpen(false)}
        title="Reopen this complaint"
      >
        <form onSubmit={handleDisputeSubmit} className="space-y-4">
          <p className="text-xs text-ink-soft">
            Tell us what was missed. The complaint goes back to the crew as in progress, and a supervisor is told.
          </p>

          <div>
            <label htmlFor="dispute-reason" className="block text-sm font-semibold text-ink mb-1.5">
              What is still wrong? <span className="text-signal-ink">*</span>
            </label>
            <textarea
              id="dispute-reason"
              rows={4}
              required
              minLength={10}
              maxLength={500}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="For example, the pothole was filled but the edge is already crumbling"
              className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
            />
            <div className="flex justify-between text-[11px] text-faint mt-1">
              <span>At least 10 characters</span>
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
              Reopen complaint
            </Button>
          </div>
        </form>
      </Modal>

      {/* Citizen Withdraw Modal Dialog */}
      <Modal
        isOpen={isWithdrawModalOpen}
        onClose={() => setIsWithdrawModalOpen(false)}
        title="Withdraw this complaint"
      >
        <div className="space-y-4">
          <p className="text-xs text-ink-soft">
            Withdraw complaint <strong>#{complaint?.complaint_id}</strong>? The crews will stop work on it and you can&rsquo;t undo this.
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
              Withdraw complaint
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
