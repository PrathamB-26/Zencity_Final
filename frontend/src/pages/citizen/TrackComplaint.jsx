import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { complaintsApi } from '../../services/api';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import { HiMagnifyingGlass, HiArrowRight, HiIdentification, HiExclamationCircle } from 'react-icons/hi2';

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
      <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm text-center">
        <div className="w-12 h-12 bg-civic-pale text-civic-dark rounded-full flex items-center justify-center mx-auto mb-3">
          <HiMagnifyingGlass className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-gray-900">Track Civic Complaint</h1>
        <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
          Enter a municipal case ID (e.g. <span className="font-semibold text-gray-700">#1045</span>) or keywords like <span className="font-semibold text-gray-700">"pothole"</span>, <span className="font-semibold text-gray-700">"drainage"</span>, or your locality to inspect real-time progress.
        </p>

        <form onSubmit={handleSearch} className="mt-6 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
              <HiMagnifyingGlass className="w-4 h-4" />
            </span>
            <input
              type="text"
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter complaint ID (#1045) or keyword (pothole, water leak)..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
            />
          </div>
          <Button type="submit" variant="primary" loading={searching}>
            {isNumericQuery ? 'Track by ID' : 'Search Cases'}
          </Button>
        </form>

        {isNumericQuery && (
          <p className="text-[11px] text-gray-400 mt-2 text-left">
            Pressing enter will navigate directly to complaint tracking #{query.replace('#', '').trim()}
          </p>
        )}
      </div>

      {/* Search Error Alert */}
      {searchError && (
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm flex items-center gap-2">
          <HiExclamationCircle className="w-5 h-5 flex-shrink-0" />
          <span>{searchError}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {searching && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
          <LoadingSkeleton count={3} />
        </div>
      )}

      {/* Keyword Search Results */}
      {!searching && results !== null && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <h2 className="text-sm font-bold text-gray-900">
              Search Results ({results.length} found)
            </h2>
            <span className="text-xs text-gray-400">
              Query: "{query.trim()}"
            </span>
          </div>

          {results.length === 0 ? (
            <div className="py-8 text-center text-gray-500 text-xs">
              No civic complaints matched your keywords. Try searching by Ward name, street, or description keywords.
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {results.map((c) => (
                <div key={c.complaint_id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/50 p-2 rounded-lg transition">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-gray-900">#{c.complaint_id}</span>
                      <StatusBadge status={c.status} />
                      <PriorityBadge priority={c.priority} />
                      <span className="text-[11px] text-gray-400">
                        {c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-gray-900">{c.title}</h3>
                    <p className="text-xs text-gray-500 line-clamp-1">
                      {c.location_address || c.locality || 'No address specified'}
                    </p>
                  </div>
                  <Link
                    to={`/citizen/complaints/${c.complaint_id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-civic bg-civic-pale rounded-lg hover:bg-civic/20 transition self-start sm:self-center"
                  >
                    View Status <HiArrowRight className="w-3.5 h-3.5" />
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
