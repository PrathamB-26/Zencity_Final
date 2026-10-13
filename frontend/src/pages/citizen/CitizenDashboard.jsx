import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { complaintsApi } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import Button from '../../components/Button';
import LaneTrack from '../../components/LaneTrack';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { HiPlusCircle, HiClipboardDocumentList } from 'react-icons/hi2';

function Figure({ label, value }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 font-display text-4xl font-bold text-ink num leading-none">{value}</dd>
    </div>
  );
}

export default function CitizenDashboard() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    complaintsApi.list({ limit: 100 })
      .then((res) => {
        if (res.data.success) {
          setComplaints(res.data.data);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const total = complaints.length;
  const waiting = complaints.filter((c) => c.status === 'SUBMITTED' || c.status === 'ASSIGNED').length;
  const inProgress = complaints.filter((c) => c.status === 'IN_PROGRESS').length;
  const fixed = complaints.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED').length;
  const recent = complaints.slice(0, 5);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Your complaints</h1>
          <p className="text-muted mt-1">Everything you have reported, and where each one stands.</p>
        </div>
        <Link to="/citizen/report">
          <Button size="lg" variant="primary" icon={HiPlusCircle}>
            Report a problem
          </Button>
        </Link>
      </div>

      <dl className="bg-panel border border-line rounded-panel grid grid-cols-2 md:grid-cols-4 md:divide-x divide-line-soft [&>div:nth-child(n+3)]:border-t md:[&>div:nth-child(n+3)]:border-t-0 [&>div]:border-line-soft">
        <Figure label="Reported" value={total} />
        <Figure label="Waiting" value={waiting} />
        <Figure label="Being fixed" value={inProgress} />
        <Figure label="Fixed" value={fixed} />
      </dl>

      <section>
        <div className="flex items-end justify-between gap-4 mb-3">
          <h2 className="font-display text-2xl font-bold text-ink">Recent</h2>
          <Link to="/citizen/complaints" className="text-sm font-semibold text-brand-ink hover:underline">
            See all complaints
          </Link>
        </div>

        {loading ? (
          <LoadingSkeleton type="table" count={4} />
        ) : complaints.length === 0 ? (
          <EmptyState
            title="You have not reported anything yet"
            description="See a pothole, a dark streetlight or a blocked drain in your ward? Report it and follow it here."
            actionText="Report a problem"
            onAction={() => (window.location.href = '/citizen/report')}
            icon={HiClipboardDocumentList}
          />
        ) : (
          <ul className="bg-panel border border-line rounded-panel divide-y divide-line-soft">
            {recent.map((c) => (
              <li key={c.complaint_id}>
                <Link
                  to={`/citizen/complaints/${c.complaint_id}`}
                  className="grid sm:grid-cols-[1fr_14rem] gap-3 sm:gap-8 items-center p-4 sm:p-5 hover:bg-sunken/60 transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-muted">
                      <span className="font-display font-semibold text-ink num">#{c.complaint_id}</span>
                      {' '}
                      {c.category_name}, reported {new Date(c.created_at).toLocaleDateString()}
                    </p>
                    <p className="mt-0.5 font-semibold text-ink truncate">{c.title}</p>
                  </div>
                  <div>
                    <div className="mb-2"><StatusBadge status={c.status} /></div>
                    <LaneTrack status={c.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
