import React from 'react';

// Where a complaint is on its way from "reported" to "fixed", drawn as a road centreline.
export const LANE_STAGES = [
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'ASSIGNED', label: 'Assigned' },
  { key: 'IN_PROGRESS', label: 'In progress' },
  { key: 'RESOLVED', label: 'Resolved' },
];

export function laneProgress(status) {
  if (status === 'CLOSED') return 100;
  const idx = LANE_STAGES.findIndex((s) => s.key === status);
  return idx < 0 ? 0 : ((idx + 1) / LANE_STAGES.length) * 100;
}

export default function LaneTrack({ status, labels = false, draw = false, className = '' }) {
  const stopped = status === 'REJECTED' || status === 'WITHDRAWN';
  const progress = stopped ? 0 : laneProgress(status);
  const activeIdx = status === 'CLOSED' ? LANE_STAGES.length - 1 : LANE_STAGES.findIndex((s) => s.key === status);

  return (
    <div className={className}>
      <div
        className={`lane ${draw ? 'lane-draw' : ''}`}
        style={{ '--progress': `${progress}%` }}
        role="img"
        aria-label={stopped ? `Complaint ${status.toLowerCase()}` : `Stage ${activeIdx + 1} of ${LANE_STAGES.length}: ${LANE_STAGES[activeIdx]?.label}`}
      >
        <div className="lane-fill" />
      </div>
      {labels && (
        <ol className="mt-2 grid grid-cols-4 text-xs text-muted">
          {LANE_STAGES.map((s, i) => (
            <li key={s.key} className={i <= activeIdx && !stopped ? 'text-ink font-semibold' : ''}>
              {s.label}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
