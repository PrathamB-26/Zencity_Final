import React from 'react';

// A status is a dot and a word. Colour carries the stage; the word keeps it readable without colour.
const STATUS = {
  SUBMITTED: { label: 'Submitted', tone: 'text-ink-soft' },
  ASSIGNED: { label: 'Assigned', tone: 'text-brand-ink' },
  IN_PROGRESS: { label: 'In progress', tone: 'text-warn-ink' },
  RESOLVED: { label: 'Resolved', tone: 'text-cleared-ink' },
  CLOSED: { label: 'Closed', tone: 'text-muted' },
  REJECTED: { label: 'Rejected', tone: 'text-signal-ink' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'text-faint' },
};

export default function StatusBadge({ status }) {
  const entry = STATUS[status] || { label: status, tone: 'text-ink-soft' };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${entry.tone}`}>
      <span className="w-2 h-2 rounded-full bg-current" aria-hidden="true"></span>
      {entry.label}
    </span>
  );
}
