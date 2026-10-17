import React from 'react';

const ICON_TONE = {
  civic: 'text-brand-ink',
  blue: 'text-brand-ink',
  amber: 'text-warn-ink',
  rose: 'text-signal-ink',
  purple: 'text-ink-soft',
  green: 'text-cleared-ink',
};

export default function KpiCard({ title, label, value, subtext, icon: Icon, trend, trendPositive = true, color = 'civic' }) {
  const cardTitle = title || label;
  return (
    <div className="bg-panel rounded-panel border border-line p-5 shadow-panel card-tactile flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-muted leading-tight">{cardTitle}</span>
        {Icon && (
          <div className="p-1.5 rounded-control bg-sunken/70 border border-line-soft">
            <Icon className={`w-4 h-4 flex-shrink-0 ${ICON_TONE[color] || ICON_TONE.civic}`} aria-hidden="true" />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-baseline gap-2.5">
        <span className="font-display text-3xl sm:text-4xl font-bold text-ink num tracking-tight">
          {value !== undefined ? value : '--'}
        </span>
        {trend && (
          <span
            className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
              trendPositive
                ? trend.startsWith('+') ? 'text-cleared-ink bg-cleared-soft' : 'text-signal-ink bg-signal-soft'
                : trend.startsWith('+') ? 'text-signal-ink bg-signal-soft' : 'text-cleared-ink bg-cleared-soft'
            }`}
          >
            {trend}
          </span>
        )}
      </div>
      {subtext && <p className="mt-2 text-xs text-muted leading-relaxed">{subtext}</p>}
    </div>
  );
}
