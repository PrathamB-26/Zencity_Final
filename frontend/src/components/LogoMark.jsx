import React from 'react';

// A signboard square with a road centreline: the product in one glyph.
export default function LogoMark({ size = 32, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} role="img" aria-label="ZenCity">
      <rect width="32" height="32" rx="7" fill="rgb(var(--c-brand))" />
      <path d="M16 5.5v5M16 13.5v5M16 21.5v5" stroke="rgb(var(--c-lane))" strokeWidth="3.4" strokeLinecap="butt" />
    </svg>
  );
}
