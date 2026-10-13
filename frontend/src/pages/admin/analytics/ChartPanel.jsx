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
    <div className={`bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-gray-900">{title}</h3>
          {description && <p className="text-xs text-gray-500">{description}</p>}
        </div>
        {pythonChartName && (
          <button
            type="button"
            onClick={onToggleMode}
            className="self-start sm:self-auto text-xs px-2.5 py-1 border border-gray-200 rounded text-gray-600 hover:bg-gray-50 font-medium transition"
          >
            {isPythonMode ? 'View Interactive' : 'View Python PNG'}
          </button>
        )}
      </div>

      {isPythonMode && pythonChartName ? (
        <div className="border border-gray-100 rounded-lg overflow-hidden flex items-center justify-center p-2 bg-white min-h-[300px]">
          {imgError ? (
            <div className="text-center p-8 space-y-2">
              <HiPhoto className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="text-xs text-gray-500">Python static chart not yet generated</p>
              <button
                type="button"
                onClick={() => setRetryKey((k) => k + 1)}
                className="text-xs text-civic font-semibold hover:underline"
              >
                Retry Loading
              </button>
            </div>
          ) : (
            imgSrc && (
              <img
                src={imgSrc}
                alt={title}
                className="max-h-96 w-auto object-contain mx-auto rounded shadow-sm"
                onError={() => setImgError(true)}
              />
            )
          )}
        </div>
      ) : (
        <div className="min-h-[300px] flex flex-col justify-center">
          {children}
        </div>
      )}

      {footer && <div className="pt-2 border-t border-gray-100">{footer}</div>}
    </div>
  );
}
