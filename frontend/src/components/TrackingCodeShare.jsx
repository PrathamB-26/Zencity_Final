import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { HiClipboardDocument, HiClipboardDocumentCheck, HiLink } from 'react-icons/hi2';

// Shows a complaint's public tracking code with buttons to copy the code or a
// shareable /track link. Uses the native share sheet for the link when available.
export default function TrackingCodeShare({ code }) {
  const [copied, setCopied] = useState(null);
  if (!code) return null;

  const link = `${window.location.origin}/track/${code}`;

  // The clipboard can be refused (no permission, plain-HTTP origin, unfocused page),
  // so a failure is shown instead of silently doing nothing.
  const copy = async (value, which) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(which);
    } catch {
      setCopied('failed');
    }
    setTimeout(() => setCopied(null), 3000);
  };

  const shareLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'ZenCity complaint status', url: link });
        return;
      } catch {
        // Dismissed or unsupported; fall back to copying
      }
    }
    copy(link, 'link');
  };

  const buttonClass = 'inline-flex items-center gap-1 px-2 py-1 rounded-control border border-line text-xs font-semibold text-ink hover:bg-sunken transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink';

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted mt-1">
      <span>Public tracking code</span>
      <Link to={`/track/${code}`} className="font-mono font-semibold text-brand-ink hover:underline">{code}</Link>
      <button type="button" onClick={() => copy(code, 'code')} className={buttonClass} aria-label={`Copy tracking code ${code}`}>
        {copied === 'code'
          ? <HiClipboardDocumentCheck className="w-3.5 h-3.5" aria-hidden="true" />
          : <HiClipboardDocument className="w-3.5 h-3.5" aria-hidden="true" />}
        {copied === 'code' ? 'Copied' : 'Copy code'}
      </button>
      <button type="button" onClick={shareLink} className={buttonClass} aria-label="Share the status link">
        <HiLink className="w-3.5 h-3.5" aria-hidden="true" />
        {copied === 'link' ? 'Link copied' : 'Share link'}
      </button>
      {copied === 'failed' && (
        <span className="text-xs text-signal-ink">Couldn&rsquo;t copy. Select the code and copy it yourself.</span>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {copied === 'code' ? 'Tracking code copied'
          : copied === 'link' ? 'Status link copied'
            : copied === 'failed' ? 'Copying failed. Select the code and copy it yourself.' : ''}
      </span>
    </div>
  );
}
