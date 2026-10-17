import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { complaintsApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import LaneTrack from '../../components/LaneTrack';
import ComplaintTimeline from '../../components/ComplaintTimeline';
import { timeAgo, formatDate } from '../../utils/time';
import { isTrackingCode, normalizeTrackingCode } from '../../utils/trackingCode';
import { HiMagnifyingGlass, HiExclamationCircle, HiInformationCircle, HiArrowRight } from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

// Status-level view returned by GET /api/complaints/public/:code. The API withholds the
// description, photo, location, officer and remarks, so none of them are shown here.
function PublicDocket({ docket }) {
  const isOpen = !['RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN'].includes(docket.status);
  return (
    <section aria-label="Public complaint status" className="space-y-6">
      <div className="bg-panel border border-line rounded-panel shadow-panel p-5 sm:p-7">
        <p className="text-ink-soft flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-mono text-sm text-muted">Tracking code {docket.tracking_code}</span>
          <StatusBadge status={docket.status} />
          <PriorityBadge priority={docket.priority} />
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink leading-tight mt-2">{docket.title}</h2>
        <p className="text-muted mt-2">
          {docket.category_name}
          {docket.ward_name ? ` in ${docket.ward_name}` : ''}
          {docket.created_at ? `, reported ${timeAgo(docket.created_at)}` : ''}
        </p>
        <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-muted">Department</dt>
            <dd className="font-semibold text-ink">{docket.department_name || 'Not assigned yet'}</dd>
          </div>
          <div>
            <dt className="text-muted">{isOpen ? 'Target date' : 'Resolved'}</dt>
            <dd className="font-semibold text-ink">
              {isOpen
                ? (docket.due_date ? formatDate(docket.due_date) : 'Not set')
                : (docket.resolved_at ? formatDate(docket.resolved_at) : '—')}
            </dd>
          </div>
        </dl>
        {!['REJECTED', 'WITHDRAWN'].includes(docket.status) && (
          <div className="mt-6 pt-5 border-t border-line-soft">
            <LaneTrack status={docket.status} department={docket.department_name} labels draw />
          </div>
        )}
      </div>
      <ComplaintTimeline
        currentStatus={docket.status}
        history={docket.history || []}
        department={docket.department_name}
        showProgress={false}
        showRemarks={false}
      />
      <p className="text-sm text-muted">
        Details, photos and officer remarks are only shown to the person who reported it.{' '}
        <Link to="/login" className="font-semibold text-brand-ink hover:underline">Sign in</Link> to see everything.
      </p>
    </section>
  );
}

export default function TrackComplaint() {
  useDocumentTitle('Track a Complaint');
  const { id: routeParam } = useParams();
  const { user } = useAuth();
  const [query, setQuery] = useState(routeParam || '');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [authPromptRequired, setAuthPromptRequired] = useState(false);
  const [docket, setDocket] = useState(null);
  const [docketLoading, setDocketLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!routeParam) {
      setDocket(null);
      return;
    }
    if (isTrackingCode(routeParam)) {
      const code = normalizeTrackingCode(routeParam);
      setDocketLoading(true);
      setSearchError('');
      complaintsApi.getPublicDocket(code)
        .then((res) => setDocket(res.data.success ? res.data.complaint : null))
        .catch((err) => {
          setDocket(null);
          setSearchError(
            err.response?.status === 404
              ? 'No complaint matches this tracking code. Check the code and try again.'
              : 'The complaint could not be loaded. Check your connection and try again.'
          );
        })
        .finally(() => setDocketLoading(false));
    } else if (/^\d+$/.test(routeParam)) {
      // Old /track/<number> links: complaint numbers are only viewable after sign-in
      navigate(`/citizen/complaints/${routeParam}`, { replace: true });
    }
  }, [routeParam, navigate]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const clean = query.replace('#', '').trim();
    if (!clean) return;

    setSearchError('');
    setAuthPromptRequired(false);

    // Public tracking code lookup (no account needed)
    if (isTrackingCode(clean)) {
      navigate(`/track/${normalizeTrackingCode(clean)}`);
      return;
    }

    // Complaint numbers open the full record, which requires sign-in and access
    if (/^\d+$/.test(clean)) {
      navigate(`/citizen/complaints/${clean}`);
      return;
    }

    // Keyword search requires authenticated session for backend complaints query
    if (!user) {
      setAuthPromptRequired(true);
      setSearchError('Searching municipal records by keyword requires an account session. If you have your 12-character tracking code, enter it above, or sign in to browse your records.');
      return;
    }

    // Keyword search using pg_trgm backend endpoint
    setSearching(true);
    try {
      const res = await complaintsApi.list({ search: clean, limit: 10 });
      if (res.data.success) {
        setResults(res.data.data);
      } else {
        setResults([]);
      }
    } catch (err) {
      console.error('Error searching complaints:', err);
      if (err.response?.status === 401) {
        setAuthPromptRequired(true);
        setSearchError('Your session expired. Please sign in to search records.');
      } else {
        setSearchError('The search could not be completed. Check your connection and try again.');
      }
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const trimmedQuery = query.replace('#', '').trim();
  const isCodeQuery = isTrackingCode(trimmedQuery);
  const isNumericQuery = !isCodeQuery && /^\d+$/.test(trimmedQuery);

  return (
    <div className="max-w-3xl mx-auto my-8 space-y-6">
      {!user && (
        <div className="p-4 bg-brand-soft border border-brand-line rounded-panel flex items-start gap-3">
          <HiInformationCircle className="w-5 h-5 text-brand-ink flex-shrink-0 mt-0.5" />
          <div className="text-sm">
            <span className="font-semibold text-brand-ink">Public Docket Tracking</span>
            <p className="text-ink mt-0.5 text-sm/relaxed">
              Enter the 12-character tracking code you received when you filed to see its status without signing in. To see full details or search your history, sign in with your citizen account.
            </p>
          </div>
        </div>
      )}

      <div className="bg-panel border border-line rounded-panel shadow-panel p-6 sm:p-8">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">Track a complaint</h1>
        <p className="text-ink-soft mt-2 max-w-xl">
          Type your tracking code, like <span className="font-semibold text-ink font-mono">7F3A9C21B04E</span>, your complaint number, or keywords like <span className="font-semibold text-ink">pothole</span> or the street name.
        </p>

        <form onSubmit={handleSearch} className="mt-6 flex flex-col sm:flex-row gap-2">
          <label htmlFor="track-query" className="sr-only">Tracking code, complaint number or keywords</label>
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-faint">
              <HiMagnifyingGlass className="w-5 h-5" />
            </span>
            <input
              id="track-query"
              type="text"
              required
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (searchError) setSearchError('');
                if (authPromptRequired) setAuthPromptRequired(false);
              }}
              placeholder="7F3A9C21B04E, 1045, or water leak near the market"
              className="w-full pl-11 pr-4 py-3 border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink bg-panel text-ink"
            />
          </div>
          <Button type="submit" variant="primary" size="lg" loading={searching}>
            {isCodeQuery ? 'Check status' : isNumericQuery ? 'Open complaint' : 'Search'}
          </Button>
        </form>

        <p className="mt-3 text-xs text-muted">
          {isCodeQuery
            ? 'Shows the public status for this tracking code.'
            : isNumericQuery
              ? `Opens complaint #${trimmedQuery}. You need to be signed in with access to it.`
              : 'Tracking codes work without an account; complaint numbers need sign-in.'}
        </p>
      </div>

      {searchError && (
        <div role="alert" className="p-4 bg-signal-soft border border-signal-line rounded-panel text-signal-ink flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <HiExclamationCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <span className="text-sm font-medium">{searchError}</span>
          </div>
          {authPromptRequired && (
            <Button
              to="/login?redirect=/track"
              size="sm"
              variant="primary"
              className="flex-shrink-0"
              icon={HiArrowRight}
            >
              Sign in to search
            </Button>
          )}
        </div>
      )}

      {(searching || docketLoading) && (
        <div className="bg-panel border border-line rounded-panel p-6 space-y-4">
          <LoadingSkeleton count={3} />
        </div>
      )}

      {!docketLoading && docket && <PublicDocket docket={docket} />}

      {!searching && results !== null && (
        <section className="bg-panel border border-line rounded-panel shadow-panel overflow-hidden" aria-live="polite">
          <h2 className="font-display text-lg font-bold text-ink px-5 pt-5">
            {results.length === 0 ? 'No matches' : `${results.length} match${results.length === 1 ? '' : 'es'} for “${query.trim()}”`}
          </h2>

          {results.length === 0 ? (
            <p className="px-5 py-6 text-ink-soft max-w-prose">
              Nothing matched. Try one distinctive word, such as the street, the ward or the kind of problem, or use the complaint number if you have it.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line-soft">
              {results.map((c) => (
                <li key={c.complaint_id}>
                  <Link to={`/citizen/complaints/${c.complaint_id}`} className="block px-5 py-4 hover:bg-sunken/60 transition group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold text-ink group-hover:text-brand-ink transition-colors leading-snug">
                        <span className="num text-muted font-medium mr-2">#{c.complaint_id}</span>
                        {c.title}
                      </span>
                      <PriorityBadge priority={c.priority} />
                    </span>
                    <span className="block text-sm text-muted mt-0.5 truncate">
                      {c.location_address || c.locality || 'No address given'}
                      {c.created_at ? `, reported ${timeAgo(c.created_at)}` : ''}
                    </span>
                    <LaneTrack status={c.status} department={c.department_name} className="mt-3" />
                    <span className="block mt-2"><StatusBadge status={c.status} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
