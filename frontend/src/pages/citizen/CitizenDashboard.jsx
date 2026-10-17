import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { complaintsApi } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import Button from '../../components/Button';
import LaneTrack from '../../components/LaneTrack';
import { CitizenDashboardSkeleton } from '../../components/skeletons/PageSkeletons';
import EmptyState from '../../components/EmptyState';
import { HiPlusCircle, HiClipboardDocumentList } from 'react-icons/hi2';
import { timeAgo } from '../../utils/time';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

function Figure({ label, value }) {
  return (
    <div className="px-5 py-4.5 bg-panel transition-colors">
      <dt className="text-xs uppercase tracking-wider font-semibold text-muted">{label}</dt>
      <dd className="mt-1.5 font-display text-3xl sm:text-4xl font-bold text-ink num leading-none tracking-tight">{value}</dd>
    </div>
  );
}

export default function CitizenDashboard() {
  useDocumentTitle('Your Complaints');
  const [recent, setRecent] = useState([]);
  const [stats, setStats] = useState({ total: 0, waiting: 0, inProgress: 0, fixed: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    complaintsApi.list({ limit: 100, page: 1 })
      .then((res) => {
        if (res.data?.success) {
          const list = res.data.data || [];
          setRecent(list.slice(0, 5));
          const sub = list.filter((c) => c.status === 'SUBMITTED').length;
          const asg = list.filter((c) => c.status === 'ASSIGNED').length;
          const inp = list.filter((c) => c.status === 'IN_PROGRESS').length;
          const rsl = list.filter((c) => c.status === 'RESOLVED').length;
          const cls = list.filter((c) => c.status === 'CLOSED').length;
          const total = res.data.pagination?.total || list.length;
          setStats({
            total,
            waiting: sub + asg,
            inProgress: inp,
            fixed: rsl + cls,
          });
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">Your complaints</h1>
          <p className="text-muted mt-1">Everything you have reported, and where each one stands.</p>
        </div>
        <Button to="/citizen/report" size="lg" variant="primary" icon={HiPlusCircle}>
          Report a problem
        </Button>
      </div>

      <dl className="bg-panel border border-line rounded-panel shadow-panel grid grid-cols-2 md:grid-cols-4 md:divide-x divide-line-soft [&>div:nth-child(n+3)]:border-t md:[&>div:nth-child(n+3)]:border-t-0 [&>div]:border-line-soft overflow-hidden">
        <Figure label="Reported" value={stats.total} />
        <Figure label="Waiting" value={stats.waiting} />
        <Figure label="Being fixed" value={stats.inProgress} />
        <Figure label="Fixed" value={stats.fixed} />
      </dl>

      <section>
        <div className="flex items-end justify-between gap-4 mb-3">
          <h2 className="font-display text-2xl font-bold text-ink tracking-tight">Recent</h2>
          <Link to="/citizen/complaints" className="text-sm font-semibold text-brand-ink hover:underline">
            See all complaints
          </Link>
        </div>

        {loading ? (
          <CitizenDashboardSkeleton />
        ) : recent.length === 0 && stats.total === 0 ? (
          <EmptyState
            title="You have not reported anything yet"
            description="See a pothole, a dark streetlight or a blocked drain in your ward? Report it and follow it here."
            actionText="Report a problem"
            actionTo="/citizen/report"
            icon={HiClipboardDocumentList}
          />
        ) : (
          <ul className="bg-panel border border-line rounded-panel shadow-panel divide-y divide-line-soft overflow-hidden">
            {recent.map((c) => (
              <li key={c.complaint_id}>
                <Link
                  to={`/citizen/complaints/${c.complaint_id}`}
                  className="grid sm:grid-cols-[1fr_14rem] gap-3 sm:gap-8 items-center p-4 sm:p-5 hover:bg-sunken/60 transition group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-muted flex items-center gap-2 flex-wrap">
                      <span className="font-display font-semibold text-ink num px-1.5 py-0.5 rounded bg-sunken border border-line-soft">
                        #{c.complaint_id}
                      </span>
                      <span>{c.category_name}</span>
                      <span className="text-faint">•</span>
                      <span>reported {timeAgo(c.created_at)}</span>
                    </p>
                    <p className="mt-1 font-semibold text-ink group-hover:text-brand-ink transition-colors truncate">
                      {c.title}
                    </p>
                  </div>
                  <div>
                    <div className="mb-2"><StatusBadge status={c.status} /></div>
                    <LaneTrack status={c.status} department={c.department_name} />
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
