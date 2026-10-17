import React, { useEffect, useState } from 'react';
import { analyticsApi } from '../../../services/api';
import { HiPhoto } from 'react-icons/hi2';

export default function ChartPanel({
  title,
  description,
  pythonChartName,
  isPythonMode = false,
  onToggleMode,
  children,
  footer,
  className = '',
}) {
  const [imgError, setImgError] = useState(false);
  const [imgSrc, setImgSrc] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!isPythonMode || !pythonChartName) return undefined;
    let objectUrl = null;
    let cancelled = false;
    setImgSrc(null);
    analyticsApi
      .getChartBlob(pythonChartName)
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setImgSrc(objectUrl);
        setImgError(false);
      })
      .catch(() => {
        if (!cancelled) setImgError(true);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isPythonMode, pythonChartName, retryKey]);

  return (
    <div className={`bg-panel border border-line rounded-panel shadow-panel p-5 space-y-4 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
        {pythonChartName && (
          <button
            type="button"
            onClick={onToggleMode}
            aria-pressed={isPythonMode}
            className="self-start sm:self-auto text-sm px-3 py-1 border border-line-strong rounded-control text-ink-soft hover:bg-sunken font-semibold transition"
          >
            {isPythonMode ? 'Interactive chart' : 'Python image'}
          </button>
        )}
      </div>

      {isPythonMode && pythonChartName ? (
        <div className="border border-line-soft rounded-control overflow-hidden flex items-center justify-center p-2 bg-white min-h-[300px]" style={{ minHeight: 300 }}>
          {imgError ? (
            <div className="text-center p-8 space-y-2">
              <HiPhoto className="w-8 h-8 text-faint mx-auto" />
              <p className="text-sm text-muted">The Python chart has not been generated yet</p>
              <button
                type="button"
                onClick={() => setRetryKey((k) => k + 1)}
                className="text-xs text-brand-ink font-semibold hover:underline"
              >
                Try again
              </button>
            </div>
          ) : !imgSrc ? (
            <div className="flex flex-col items-center justify-center p-8 space-y-3 text-muted">
              <div className="w-6 h-6 border-2 border-brand border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-muted">Loading chart image...</p>
            </div>
          ) : (
            <img
              src={imgSrc}
              alt={title}
              className="max-h-96 w-auto object-contain mx-auto rounded"
              onError={() => setImgError(true)}
            />
          )}
        </div>
      ) : (
        <div className="min-h-[300px] flex flex-col justify-center" style={{ minHeight: 300 }}>
          {children}
        </div>
      )}

      {footer && <div className="pt-2 border-t border-line-soft">{footer}</div>}
    </div>
  );
}
