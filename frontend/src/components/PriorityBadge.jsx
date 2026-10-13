import React from 'react';

// Priority reads like signal strength: more bars, more urgent. LOW, MEDIUM, HIGH and CRITICAL
// share one glyph so a column of them can be scanned without reading.
const PRIORITY = {
  LOW: { label: 'Low', bars: 1, tone: 'text-muted' },
  MEDIUM: { label: 'Medium', bars: 2, tone: 'text-brand-ink' },
  HIGH: { label: 'High', bars: 3, tone: 'text-warn-ink' },
  CRITICAL: { label: 'Critical', bars: 4, tone: 'text-signal-ink' },
};

export default function PriorityBadge({ priority }) {
  const entry = PRIORITY[priority] || { label: priority, bars: 0, tone: 'text-muted' };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${entry.tone}`}>
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" className="flex-shrink-0">
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={i * 3.7}
            y={9 - i * 3}
            width="2.4"
            height={3 + i * 3}
            rx="0.5"
            fill="currentColor"
            opacity={i < entry.bars ? 1 : 0.22}
          />
        ))}
      </svg>
      {entry.label}
    </span>
  );
}
