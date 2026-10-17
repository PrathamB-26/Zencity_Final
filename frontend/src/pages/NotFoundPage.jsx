import React from 'react';
import Button from '../components/Button';
import { HiHome, HiArrowLeft } from 'react-icons/hi2';
import { useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function NotFoundPage() {
  useDocumentTitle('Page Not Found');
  const navigate = useNavigate();
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center space-y-5">
        <div className="font-display font-extrabold text-[7rem] leading-none text-line select-none">
          404
        </div>
        <h1 className="font-display text-2xl font-bold text-ink">
          Page not found
        </h1>
        <p className="text-ink-soft max-w-sm mx-auto">
          The page or complaint you are looking for does not exist, may have moved,
          or you may not have access to it.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button
            variant="ghost"
            icon={HiArrowLeft}
            onClick={() => navigate(-1)}
          >
            Go back
          </Button>
          <Button to="/" variant="primary" icon={HiHome}>
            Home
          </Button>
        </div>
      </div>
    </div>
  );
}
