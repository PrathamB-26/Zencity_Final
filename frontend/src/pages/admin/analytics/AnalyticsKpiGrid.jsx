import React from 'react';
import { Link } from 'react-router-dom';
import Button from '../../../components/Button';
import { HiArrowPath, HiExclamationTriangle, HiCheckCircle } from 'react-icons/hi2';
import { formatDateTime } from '../../../utils/time';

function Figure({ label, value, unit, note }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 font-display text-4xl font-bold text-ink num leading-none">
        {value}
        {unit && <span className="ml-1.5 text-lg font-semibold text-muted">{unit}</span>}
      </dd>
      {note && <p className="mt-2 text-sm text-muted">{note}</p>}
    </div>
  );
}

export default function AnalyticsKpiGrid({
  kpis = {},
  overdueCount = 0,
  generatedAt,
  onRefresh,
  refreshing = false,
}) {
  const segments = [
    { key: 'pending', label: 'Waiting', value: Number(kpis.pending_complaints) || 0, bar: 'bg-faint', dot: 'bg-faint' },
    { key: 'progress', label: 'In progress', value: Number(kpis.in_progress_complaints) || 0, bar: 'bg-lane', dot: 'bg-lane' },
    { key: 'resolved', label: 'Resolved', value: Number(kpis.resolved_complaints) || 0, bar: 'bg-cleared', dot: 'bg-cleared' },
    { key: 'rejected', label: 'Rejected', value: Number(kpis.rejected_complaints) || 0, bar: 'bg-signal', dot: 'bg-signal' },
  ];
  const segmentTotal = segments.reduce((n, s) => n + s.value, 0) || 1;
  const rating = Number(kpis.average_citizen_rating) || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Dashboard</h1>
          <p className="text-muted mt-1">Real-time civic operations metrics, SLA resolution rates, and ward performance.</p>
        </div>
        <div className="flex items-center gap-4">
          <p className="text-sm text-muted text-right">
            Updated
            <span className="block font-semibold text-ink-soft num">
              {generatedAt ? formatDateTime(generatedAt) : 'just now'}
            </span>
          </p>
          <Button variant="outline" size="sm" onClick={onRefresh} loading={refreshing} icon={HiArrowPath}>
            Refresh
          </Button>
        </div>
      </div>

      {overdueCount > 0 ? (
        <div
          role="alert"
          className="bg-panel border border-line border-l-4 border-l-signal rounded-panel p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <HiExclamationTriangle className="w-6 h-6 text-signal-ink flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-ink">
                <span className="num">{overdueCount}</span> complaints are past their due date
              </p>
              <p className="text-sm text-muted mt-0.5">Assign or resolve them from the complaints list.</p>
            </div>
          </div>
          <Link
            to="/admin/complaints"
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold bg-signal hover:bg-signal-strong text-white rounded-control transition whitespace-nowrap"
          >
            Review overdue complaints
          </Link>
        </div>
      ) : (
        <div className="bg-panel border border-line border-l-4 border-l-cleared rounded-panel p-4 flex items-center gap-3">
          <HiCheckCircle className="w-6 h-6 text-cleared-ink flex-shrink-0" aria-hidden="true" />
          <p className="font-semibold text-ink">Every open complaint is within its due date.</p>
        </div>
      )}

      <section aria-label="Key figures" className="bg-panel border border-line rounded-panel">
        <dl className="grid grid-cols-2 lg:grid-cols-4 divide-line-soft lg:divide-x [&>div:nth-child(n+3)]:border-t lg:[&>div:nth-child(n+3)]:border-t-0 [&>div]:border-line-soft">
          <Figure label="Complaints logged" value={kpis.total_complaints ?? '--'} />
          <Figure
            label="Resolved"
            value={`${kpis.resolution_rate || 0}%`}
            note={`${kpis.resolved_complaints ?? 0} of ${kpis.total_complaints ?? 0}`}
          />
          <Figure
            label="Average time to resolve"
            value={kpis.average_resolution_time_days || 0}
            unit="days"
            note={`${kpis.average_resolution_time_hours || 0} hours`}
          />
          <Figure label="Average rating" value={`${rating ? rating.toFixed(2) : '--'}`} note="out of 5, from residents" />
        </dl>

        <div className="border-t border-line-soft px-5 py-4">
          <div className="flex h-3 rounded-sm overflow-hidden gap-0.5" role="img" aria-label={segments.map((s) => `${s.label}: ${s.value}`).join(', ')}>
            {segments.map((s) => (
              <div key={s.key} className={s.bar} style={{ width: `${(s.value / segmentTotal) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
            {segments.map((s) => (
              <li key={s.key} className="flex items-center gap-2 text-ink-soft">
                <span className={`w-2.5 h-2.5 rounded-sm ${s.dot}`} aria-hidden="true" />
                {s.label}
                <span className="font-semibold text-ink num">{s.value}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
