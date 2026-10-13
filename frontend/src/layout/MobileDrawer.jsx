import React, { useEffect } from 'react';
import Sidebar from './Sidebar';
import { HiXMark } from 'react-icons/hi2';

export default function MobileDrawer({ isOpen, onClose }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
      <div className="fixed inset-0 bg-black/55 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div className="relative bg-rail flex flex-col h-full z-10 animate-slide-right shadow-overlay">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 p-1.5 rounded-control text-rail-muted hover:text-white z-10"
          aria-label="Close navigation menu"
        >
          <HiXMark className="w-5 h-5" />
        </button>
        <div className="flex-1 overflow-y-auto pt-8 [&>aside]:h-full [&>aside]:static">
          <Sidebar onClose={onClose} />
        </div>
      </div>
    </div>
  );
}
