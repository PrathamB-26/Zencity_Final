import React from 'react';
import { HiXCircle } from 'react-icons/hi2';
import LaneTrack from './LaneTrack';
import { departmentColor } from '../utils/department';
import { formatDateTime } from '../utils/time';

const STATUS_LABEL = {
  SUBMITTED: 'Submitted',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In progress',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

// showRemarks=false is used by the public docket, where remarks are withheld by the API.
export default function ComplaintTimeline({ currentStatus, history = [], department, showProgress = true, showRemarks = true }) {
  const isRejected = currentStatus === 'REJECTED';

  return (
    <div className="space-y-6">
      {showProgress && (
      <div className="bg-panel border border-line rounded-panel p-5">
        <h4 className="font-display text-lg font-bold text-ink mb-4">Progress</h4>

        {isRejected ? (
          <div className="flex items-start gap-3 p-3 bg-signal-soft border border-signal-line rounded-control text-signal-ink text-sm">
            <HiXCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <span>This complaint was rejected. The remarks below explain why.</span>
          </div>
        ) : (
          <LaneTrack status={currentStatus} department={department} labels draw />
        )}
      </div>
      )}

      <div className="bg-panel border border-line rounded-panel p-5">
        <h4 className="font-display text-lg font-bold text-ink mb-4">Activity</h4>
        {history.length === 0 ? (
          <p className="text-sm text-muted">Nothing has happened to this complaint yet.</p>
        ) : (
          <ol className="relative pl-8 space-y-6">
            <div
              className="lane lane-vertical absolute left-1.5 top-1.5 bottom-1.5"
              style={{ '--progress': '100%', '--lane-dash': '8px', '--lane-gap': '6px', '--lane-fill': departmentColor(department) }}
              aria-hidden="true"
            >
              <div className="lane-fill" />
            </div>
            {history.map((item, idx) => (
              <li key={item.history_id || idx} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[1.375rem] top-[5px] w-3 h-3 rounded-full border-2 border-panel flex-shrink-0 z-10"
                  style={{ background: departmentColor(department) }}
                />
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <span className="font-semibold text-ink">
                    {item.old_status
                      ? `${STATUS_LABEL[item.old_status] || item.old_status} to ${STATUS_LABEL[item.new_status] || item.new_status}`
                      : `Filed as ${STATUS_LABEL[item.new_status] || item.new_status}`}
                  </span>
                  <time className="text-sm text-muted num">{formatDateTime(item.changed_at)}</time>
                </div>
                {showRemarks && (
                  <p className="text-sm text-ink-soft bg-sunken border border-line-soft rounded-control p-2.5 mt-1.5">
                    {item.remarks || 'No remarks were added.'}
                  </p>
                )}
                {item.changer_name && (
                  <p className="text-sm text-muted mt-1">
                    Updated by <span className="font-medium text-ink-soft">{item.changer_name}</span>
                    {item.changer_role ? `, ${item.changer_role.toLowerCase()}` : ''}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
