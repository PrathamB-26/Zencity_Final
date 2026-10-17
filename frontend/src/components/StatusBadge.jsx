import React from 'react';
import {
  HiClock,
  HiUserPlus as HiUserCheck,
  HiArrowPath,
  HiCheckCircle,
  HiArchiveBox,
  HiXCircle,
  HiMinusCircle,
} from 'react-icons/hi2';

const STATUS = {
  SUBMITTED:   { label: 'Submitted',   Icon: HiClock,        tone: 'text-ink-soft',    bg: 'bg-sunken',       border: 'border-line-strong'    },
  ASSIGNED:    { label: 'Assigned',    Icon: HiUserCheck,    tone: 'text-brand-ink',   bg: 'bg-brand-soft',   border: 'border-brand-line'     },
  IN_PROGRESS: { label: 'In progress', Icon: HiArrowPath,    tone: 'text-warn-ink',    bg: 'bg-warn-soft',    border: 'border-warn-line'      },
  RESOLVED:    { label: 'Resolved',    Icon: HiCheckCircle,  tone: 'text-cleared-ink', bg: 'bg-cleared-soft', border: 'border-cleared-line'   },
  CLOSED:      { label: 'Closed',      Icon: HiArchiveBox,   tone: 'text-muted',       bg: 'bg-sunken',       border: 'border-line-strong'    },
  REJECTED:    { label: 'Rejected',    Icon: HiXCircle,      tone: 'text-signal-ink',  bg: 'bg-signal-soft',  border: 'border-signal-line'    },
  WITHDRAWN:   { label: 'Withdrawn',   Icon: HiMinusCircle,  tone: 'text-faint',       bg: '',                border: 'border-line'           },
};

export default function StatusBadge({ status }) {
  const entry = STATUS[status] || { label: status, Icon: HiClock, tone: 'text-ink-soft', bg: '', border: 'border-line' };
  const { Icon, label, tone, bg, border } = entry;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap
        px-2.5 py-0.5 rounded-badge border tracking-tight ${tone} ${bg} ${border}`}
    >
      <Icon className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
