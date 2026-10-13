import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { complaintsApi } from '../../services/api';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import { HiMagnifyingGlass, HiIdentification, HiExclamationCircle } from 'react-icons/hi2';

export default function TrackComplaint() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const navigate = useNavigate();

  const handleSearch = async (e) => {
    e.preventDefault();
    const clean = query.replace('#', '').trim();
    if (!clean) return;

    // Direct numeric ID navigation
    if (/^\d+$/.test(clean)) {
      navigate(`/citizen/complaints/${clean}`);
      return;
    }

    // Keyword search using pg_trgm backend endpoint
    setSearching(true);
    setSearchError('');
    try {
      const res = await complaintsApi.list({ search: clean, limit: 10 });
      if (res.data.success) {
        setResults(res.data.data);
      } else {
        setResults([]);
      }
    } catch (err) {
      console.error('Error searching complaints:', err);
      setSearchError('Failed to search complaints. Please try again.');
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const isNumericQuery = /^\d+$/.test(query.replace('#', '').trim());

  return (
    <div className="max-w-2xl mx-auto my-10 space-y-6">
      <div className="bg-panel border border-line rounded-panel p-8 text-center">
        <div className="w-12 h-12 bg-brand-soft text-brand-ink rounded-full flex items-center justify-center mx-auto mb-3">
          <HiMagnifyingGlass className="w-6 h-6" />
        </div>
        <h1 className="font-display text-3xl font-bold text-ink">Track a complaint</h1>
        <p className="text-xs text-muted mt-1 max-w-md mx-auto">
          Enter a municipal case ID (e.g. <span className="font-semibold text-ink-soft">#1045</span>) or keywords like <span className="font-semibold text-ink-soft">"pothole"</span>, <span className="font-semibold text-ink-soft">"drainage"</span>, or your locality to inspect real-time progress.
        </p>

        <form onSubmit={handleSearch} className="mt-6 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-faint">
              <HiMagnifyingGlass className="w-4 h-4" />
            </span>
            <input
              type="text"
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter complaint ID (#1045) or keyword (pothole, water leak)..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
            />
          </div>
          <Button type="submit" variant="primary" loading={searching}>
            {isNumericQuery ? 'Track by ID' : 'Search Cases'}
          </Button>
        </form>

        {isNumericQuery && (
          <p className="text-[11px] text-faint mt-2 text-left">
            Pressing enter will navigate directly to complaint tracking #{query.replace('#', '').trim()}
          </p>
        )}
      </div>

      {/* Search Error Alert */}
      {searchError && (
        <div role="alert" className="p-4 bg-signal-soft border border-signal-line rounded-panel text-signal-ink text-sm flex items-center gap-2">
          <HiExclamationCircle className="w-5 h-5 flex-shrink-0" />
          <span>{searchError}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {searching && (
        <div className="bg-panel border border-line rounded-panel p-6 space-y-4">
          <LoadingSkeleton count={3} />
        </div>
      )}

      {/* Keyword Search Results */}
      {!searching && results !== null && (
        <div className="bg-panel border border-line rounded-panel p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-line-soft pb-3">
            <h2 className="font-display text-sm font-bold text-ink">
              Search Results ({results.length} found)
            </h2>
            <span className="text-xs text-faint">
              Query: "{query.trim()}"
            </span>
          </div>

          {results.length === 0 ? (
            <div className="py-8 text-center text-muted text-xs">
              No civic complaints matched your keywords. Try searching by Ward name, street, or description keywords.
            </div>
          ) : (
            <div className="divide-y divide-line-soft">
              {results.map((c) => (
                <div key={c.complaint_id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-sunken/50 p-2 rounded-control transition">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-ink">#{c.complaint_id}</span>
                      <StatusBadge status={c.status} />
                      <PriorityBadge priority={c.priority} />
                      <span className="text-[11px] text-faint">
                        {c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-semibold text-ink">{c.title}</h3>
                    <p className="text-xs text-muted line-clamp-1">
                      {c.location_address || c.locality || 'No address specified'}
                    </p>
                  </div>
                  <Link
                    to={`/citizen/complaints/${c.complaint_id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-ink bg-brand-soft rounded-control hover:bg-brand/20 transition self-start sm:self-center"
                  >
                    View status
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
