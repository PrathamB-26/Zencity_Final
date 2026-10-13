import React from 'react';

const ICON_TONE = {
  civic: 'text-brand-ink',
  blue: 'text-brand-ink',
  amber: 'text-warn-ink',
  rose: 'text-signal-ink',
  purple: 'text-ink-soft',
  green: 'text-cleared-ink',
};

export default function KpiCard({ title, label, value, subtext, icon: Icon, trend, color = 'civic' }) {
  const cardTitle = title || label;
  return (
    <div className="bg-panel rounded-panel border border-line p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm text-muted">{cardTitle}</span>
        {Icon && <Icon className={`w-5 h-5 flex-shrink-0 ${ICON_TONE[color] || ICON_TONE.civic}`} />}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="font-display text-3xl font-semibold text-ink num">{value !== undefined ? value : '--'}</span>
        {trend && (
          <span className={`text-xs font-semibold ${trend.startsWith('+') ? 'text-warn-ink' : 'text-cleared-ink'}`}>
            {trend}
          </span>
        )}
      </div>
      {subtext && <p className="mt-1 text-xs text-muted">{subtext}</p>}
    </div>
  );
}
