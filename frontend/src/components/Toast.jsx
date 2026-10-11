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
    container: 'bg-emerald-50/95 border-emerald-200 text-emerald-950 shadow-emerald-900/5',
    icon: <HiCheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />,
    title: 'Success',
  },
  error: {
    container: 'bg-rose-50/95 border-rose-200 text-rose-950 shadow-rose-900/5',
    icon: <HiXCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />,
    title: 'Error',
  },
  warning: {
    container: 'bg-amber-50/95 border-amber-200 text-amber-950 shadow-amber-900/5',
    icon: <HiExclamationTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />,
    title: 'Warning',
  },
  info: {
    container: 'bg-sky-50/95 border-sky-200 text-sky-950 shadow-sky-900/5',
    icon: <HiInformationCircle className="w-5 h-5 text-sky-600 flex-shrink-0" />,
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
      className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-lg backdrop-blur-md transition-all duration-300 ${variant.container}`}
    >
      <div className="pt-0.5">{variant.icon}</div>
      <div className="flex-1 text-sm leading-snug break-words">
        {toast.title && (
          <div className="font-semibold text-xs uppercase tracking-wider mb-0.5 opacity-80">
            {toast.title}
          </div>
        )}
        <div className="font-medium text-gray-800">{toast.message}</div>
      </div>
      <button
        onClick={() => onClose(toast.id)}
        className="p-1 -mr-1 -mt-1 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-black/5 transition"
        aria-label="Close notification"
      >
        <HiXMark className="w-4 h-4" />
      </button>
    </div>
  );
}
