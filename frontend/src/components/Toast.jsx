import React from 'react';
import {
  HiCheckCircle,
  HiXCircle,
  HiExclamationTriangle,
  HiInformationCircle,
  HiXMark,
} from 'react-icons/hi2';

const TOAST_VARIANTS = {
  success: {
    container: 'bg-cleared-soft border-cleared-line text-cleared-ink',
    icon: <HiCheckCircle className="w-5 h-5 text-cleared-ink flex-shrink-0" />,
    title: 'Success',
  },
  error: {
    container: 'bg-signal-soft border-signal-line text-signal-ink',
    icon: <HiXCircle className="w-5 h-5 text-signal-ink flex-shrink-0" />,
    title: 'Error',
  },
  warning: {
    container: 'bg-warn-soft border-warn-line text-warn-ink',
    icon: <HiExclamationTriangle className="w-5 h-5 text-warn-ink flex-shrink-0" />,
    title: 'Warning',
  },
  info: {
    container: 'bg-brand-soft border-brand-line text-brand-ink',
    icon: <HiInformationCircle className="w-5 h-5 text-brand-ink flex-shrink-0" />,
    title: 'Notice',
  },
};

export default function Toast({ toast, onClose }) {
  const variant = TOAST_VARIANTS[toast.type] || TOAST_VARIANTS.info;

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
      className={`pointer-events-auto relative overflow-hidden flex items-start gap-3 p-4
  rounded-panel border shadow-overlay transition-all duration-300 animate-toast-enter ${variant.container}`}
    >
      <div className="pt-0.5">{variant.icon}</div>
      <div className="flex-1 text-sm leading-snug break-words">
        {toast.title && (
          <div className="font-semibold text-sm mb-0.5">
            {toast.title}
          </div>
        )}
        <div className="font-medium text-ink">{toast.message}</div>
      </div>
      <button
        onClick={() => onClose(toast.id)}
        className="p-1 -mr-1 -mt-1 text-faint hover:text-ink-soft rounded-control hover:bg-ink/10 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
        aria-label="Close notification"
      >
        <HiXMark className="w-4 h-4" />
      </button>
      {toast.duration > 0 && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-0.5 bg-current opacity-25 rounded-full"
          style={{ animation: `toast-drain ${toast.duration}ms linear forwards` }}
        />
      )}
    </div>
  );
}
