import React, { useRef, useState, useEffect } from 'react';
import { departmentColor } from '../utils/department';

// Where a complaint is on its way from "reported" to "fixed". It reads like a transit line:
// solid in the department's colour up to the current station, dashed road marking beyond it.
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

export default function LaneTrack({ status, department, labels = false, draw = false, className = '' }) {
  const stopped = status === 'REJECTED' || status === 'WITHDRAWN';
  const last = LANE_STAGES.length - 1;
  const activeIdx = stopped ? -1 : status === 'CLOSED' ? last : LANE_STAGES.findIndex((s) => s.key === status);
  const doneWidth = activeIdx <= 0 ? 0 : (activeIdx / last) * 100;

  const ref = useRef(null);
  const [hasPlayed, setHasPlayed] = useState(false);

  useEffect(() => {
    if (!draw) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setHasPlayed(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasPlayed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [draw]);

  return (
    <div
      ref={ref}
      className={`line-track ${labels ? 'line-track-labelled' : ''} ${draw && hasPlayed ? 'line-draw' : ''} ${className}`}
      style={{ '--line': departmentColor(department) }}
      role="img"
      aria-label={stopped ? `Complaint ${status.toLowerCase()}` : `Stage ${activeIdx + 1} of ${LANE_STAGES.length}: ${LANE_STAGES[activeIdx]?.label}`}
    >
      <div className="line-rail">
        <div className="line-base" />
        <div className="line-done" style={{ width: `${doneWidth}%` }} />
        {LANE_STAGES.map((s, i) => {
          const state = i < activeIdx ? 'done' : i === activeIdx ? 'current' : 'todo';
          return (
            <span
              key={s.key}
              className={`line-stop line-stop-${state}`}
              style={{ left: `${(i / last) * 100}%`, '--i': i }}
            />
          );
        })}
      </div>
      {labels && (
        <div className="line-labels" aria-hidden="true">
          {LANE_STAGES.map((s, i) => (
            <span
              key={s.key}
              className={i <= activeIdx ? 'text-ink font-semibold' : 'text-muted'}
              style={{ left: `${(i / last) * 100}%` }}
            >
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
