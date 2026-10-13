import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { mapApi, categoriesApi, wardsApi } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import Button from '../../components/Button';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import { getMapDefaultCenter, getMapDefaultZoom } from '../../config/mapConfig';
import { HiXMark } from 'react-icons/hi2';

// Leaflet custom marker icons by priority
const createPin = (color) =>
  new L.DivIcon({
    className: 'custom-pin',
    html: `<div style="background-color: ${color}; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.4);"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });

const PIN_ICONS = {
  CRITICAL: createPin('#be3228'), // red
  HIGH: createPin('#d98a00'),     // orange
  MEDIUM: createPin('#174a8b'),   // civic green
  LOW: createPin('#6b7a8d'),      // gray
};

/**
 * Tracks viewport moveend events and extracts geographic boundaries
 */
function MapViewportWatcher({ onBoundsChange }) {
  const map = useMapEvents({
    moveend: () => {
      const b = map.getBounds();
      onBoundsChange({
        bounds_north: b.getNorth(),
        bounds_south: b.getSouth(),
        bounds_east: b.getEast(),
        bounds_west: b.getWest(),
      });
    },
  });
  return null;
}

export default function CityComplaintMap() {
  const [complaints, setComplaints] = useState([]);
  const [categories, setCategories] = useState([]);
  const [wards, setWards] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('');
  const [wardId, setWardId] = useState('');

  // Viewport bounds & debouncing
  const [viewportBounds, setViewportBounds] = useState(null);
  const debounceTimerRef = useRef(null);

  useEffect(() => {
    Promise.all([categoriesApi.list(), wardsApi.list()])
      .then(([cRes, wRes]) => {
        if (cRes.data.success) setCategories(cRes.data.data);
        if (wRes.data.success) setWards(wRes.data.data);
      });
  }, []);

  const fetchMapData = useCallback((currentBounds = viewportBounds) => {
    setLoading(true);
    const params = {
      status: status || undefined,
      category_id: categoryId || undefined,
      priority: priority || undefined,
      ward_id: wardId || undefined,
      limit: 600,
    };

    if (currentBounds) {
      params.bounds_north = currentBounds.bounds_north;
      params.bounds_south = currentBounds.bounds_south;
      params.bounds_east = currentBounds.bounds_east;
      params.bounds_west = currentBounds.bounds_west;
    }

    mapApi.getComplaints(params)
      .then((res) => {
        if (res.data.success) {
          setComplaints(res.data.data);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [status, categoryId, priority, wardId, viewportBounds]);

  const handleBoundsChange = useCallback((newBounds) => {
    setViewportBounds(newBounds);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    // 300ms debounce to prevent flooding API during active map dragging
    debounceTimerRef.current = setTimeout(() => {
      fetchMapData(newBounds);
    }, 300);
  }, [fetchMapData]);

  useEffect(() => {
    fetchMapData(viewportBounds);
  }, [status, categoryId, priority, wardId]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  return (
    <div className="space-y-4">
      {/* Header & Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">
            City map
          </h1>
          <p className="text-muted mt-1">
            {complaints.length} complaints with a location on the map
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-2.5 py-1.5 border border-line-strong rounded-control bg-panel"
          >
            <option value="">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>

          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="px-2.5 py-1.5 border border-line-strong rounded-control bg-panel"
          >
            <option value="">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            value={wardId}
            onChange={(e) => setWardId(e.target.value)}
            className="px-2.5 py-1.5 border border-line-strong rounded-control bg-panel"
          >
            <option value="">All Wards</option>
            {wards.map((w) => (
              <option key={w.ward_id} value={w.ward_id}>{w.ward_name}</option>
            ))}
          </select>

          {(status || priority || wardId || categoryId) && (
            <Button
              variant="ghost"
              size="sm"
              icon={HiXMark}
              onClick={() => { setStatus(''); setPriority(''); setWardId(''); setCategoryId(''); }}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Map Canvas */}
      <div className="bg-panel border border-line rounded-panel overflow-hidden relative h-[680px]">
        {loading && (
          <div className="absolute top-4 right-4 z-[1000] bg-panel/90 backdrop-blur-sm px-3 py-1.5 rounded-control border border-line shadow text-xs text-ink-soft flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brand animate-ping" />
            Updating viewport...
          </div>
        )}
        {!loading && complaints.length === 0 && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-panel/95 backdrop-blur-sm px-4 py-2 rounded-control border border-line text-xs text-ink-soft font-medium">
            No geo-tagged complaints match the selected filter criteria or visible viewport.
          </div>
        )}
        <MapContainer center={getMapDefaultCenter()} zoom={getMapDefaultZoom()} scrollWheelZoom={true} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapViewportWatcher onBoundsChange={handleBoundsChange} />
          {complaints.map((c) => {
            const lat = parseFloat(c.latitude);
            const lon = parseFloat(c.longitude);
            if (isNaN(lat) || isNaN(lon)) return null;

            const icon = PIN_ICONS[c.priority] || PIN_ICONS.MEDIUM;

            return (
              <Marker key={c.complaint_id} position={[lat, lon]} icon={icon}>
                <Popup>
                  <div className="p-1 space-y-1.5 max-w-xs text-xs font-sans">
                    <div className="flex items-center justify-between gap-2 border-b border-line-soft pb-1">
                      <span className="font-bold text-ink">Case #{c.complaint_id}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <h4 className="font-semibold text-ink text-xs">{c.title}</h4>
                    <p className="text-[11px] text-ink-soft line-clamp-2">{c.description}</p>
                    <div className="text-[10px] text-faint space-y-0.5 pt-1">
                      <div>Category: <strong>{c.category_name}</strong></div>
                      <div>Ward: <strong>{c.ward_name}</strong></div>
                      <div>Reported: {new Date(c.created_at).toLocaleDateString()}</div>
                    </div>
                    <div className="pt-1.5 border-t border-line-soft">
                      <Link
                        to={`/citizen/complaints/${c.complaint_id}`}
                        className="font-bold text-brand-ink hover:underline block text-right"
                      >
                        Open complaint
                      </Link>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>

        {/* Floating Map Legend */}
        <div className="absolute bottom-5 right-5 z-[1000] bg-panel/95 backdrop-blur-sm p-3 rounded-control border border-line text-xs space-y-1.5 pointer-events-auto">
          <span className="font-bold text-ink-soft block text-[10px]">Priority Legend</span>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-signal" />
            <span>Critical SLA (24h)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-warn" />
            <span>High (48h)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-brand" />
            <span>Medium Priority</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-faint" />
            <span>Low Priority</span>
          </div>
        </div>
      </div>
    </div>
  );
}
