import React from 'react';
import Button from './Button';

export default function EmptyState({ title, description, message, actionText, onAction, icon: Icon }) {
  const desc = message || description;
  return (
    <div className="text-center py-12 px-4 bg-panel border border-dashed border-line-strong rounded-panel">
      {Icon && <Icon className="mx-auto w-8 h-8 text-faint mb-3" aria-hidden="true" />}
      <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
      <p className="mt-1 text-sm text-muted max-w-sm mx-auto">{desc}</p>
      {actionText && onAction && (
        <div className="mt-5">
          <Button onClick={onAction} variant="primary">
            {actionText}
          </Button>
        </div>
      )}
    </div>
  );
}
