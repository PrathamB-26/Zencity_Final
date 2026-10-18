import React from 'react';
import { Link } from 'react-router-dom';

export default function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  onClick,
  className = '',
  icon: Icon,
  to,
  href,
  ...rest
}) {
  const baseStyles =
    'inline-flex items-center justify-center font-semibold rounded-control transition-all duration-150 active:scale-[0.98] select-none disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100';

  const variants = {
    primary: 'bg-brand hover:bg-brand-strong text-white shadow-subtle hover:shadow-panel',
    secondary: 'bg-sunken hover:bg-line text-ink border border-line',
    outline: 'border border-line-strong bg-panel hover:bg-sunken text-ink shadow-subtle',
    danger: 'bg-signal hover:bg-signal-strong text-white shadow-subtle',
    ghost: 'text-ink-soft hover:text-ink hover:bg-sunken',
    inverse: 'border border-white/35 text-white hover:bg-white/10 bg-transparent',
    'inverse-solid': 'bg-white text-brand-strong hover:bg-white/90 shadow-subtle',
  };

  const sizes = {
    sm: 'text-xs px-3 py-1.5 gap-1.5',
    md: 'text-sm px-4 py-2 gap-2',
    lg: 'text-base px-5 py-2.5 gap-2.5',
  };

  const classes = `${baseStyles} ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`;

  const content = (
    <>
      {loading && (
        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24" aria-hidden="true">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
        </svg>
      )}
      {!loading && Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
      {children}
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        onClick={disabled ? (e) => e.preventDefault() : onClick}
        aria-disabled={disabled ? 'true' : undefined}
        className={`${classes} ${disabled ? 'opacity-50 pointer-events-none' : ''}`}
        {...rest}
      >
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a
        href={href}
        onClick={disabled ? (e) => e.preventDefault() : onClick}
        aria-disabled={disabled ? 'true' : undefined}
        className={`${classes} ${disabled ? 'opacity-50 pointer-events-none' : ''}`}
        {...rest}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading ? 'true' : undefined}
      onClick={onClick}
      className={classes}
      {...rest}
    >
      {content}
    </button>
  );
}
