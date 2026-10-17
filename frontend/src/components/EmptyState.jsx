import React from 'react';
import Button from './Button';

export default function EmptyState({ title, description, message, actionText, onAction, actionTo, icon: Icon }) {
  const desc = message || description;
  return (
    <div className="text-center py-12 px-6 bg-panel border border-dashed border-line-strong rounded-panel shadow-subtle max-w-2xl mx-auto">
      {Icon && (
        <div className="mx-auto w-12 h-12 rounded-full bg-sunken flex items-center justify-center mb-3.5 text-muted border border-line">
          <Icon className="w-6 h-6 text-muted" aria-hidden="true" />
        </div>
      )}
      <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
      {desc && <p className="mt-1.5 text-sm text-muted max-w-md mx-auto leading-relaxed">{desc}</p>}
      {actionText && (actionTo || onAction) && (
        <div className="mt-5">
          <Button to={actionTo} onClick={onAction} variant="primary">
            {actionText}
          </Button>
        </div>
      )}
    </div>
  );
}
