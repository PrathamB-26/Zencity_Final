import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import Supercluster from 'supercluster';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap } from 'react-leaflet';
import { mapApi, wardsApi } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import PriorityBadge from '../../components/PriorityBadge';
import Button from '../../components/Button';
import { getMapDefaultCenter, getMapDefaultZoom } from '../../config/mapConfig';
import { departmentColor, DEPARTMENT_LINES } from '../../utils/department';
import { timeAgo } from '../../utils/time';
import { stationPin } from '../../utils/mapPins';
import { HiXMark } from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const PRIORITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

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

// Centres the map on whichever complaint was picked from the list.
function FocusOn({ target }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    map.setView([target.lat, target.lon], Math.max(map.getZoom(), 15), { animate: true });
  }, [target, map]);
  return null;
}

// First time complaints arrive, zoom the map to where they are instead of the country-wide default.
function FitOnce({ points }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || points.length === 0) return;
    done.current = true;
    map.fitBounds(points, { padding: [48, 48], maxZoom: 15 });
  }, [points, map]);
  return null;
}

function ClusteredComplaintMarkers({ complaints, selectedId, onSelectComplaint, markerRefs }) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  const [bounds, setBounds] = useState(() => map.getBounds());

  useMapEvents({
    moveend: () => {
      setZoom(map.getZoom());
      setBounds(map.getBounds());
    },
    zoomend: () => {
      setZoom(map.getZoom());
      setBounds(map.getBounds());
    },
  });

  const clusterIndex = useMemo(() => {
    const index = new Supercluster({
      radius: 60,
      maxZoom: 16,
      map: (props) => ({
        hasCritical: props.priority === 'CRITICAL' ? 1 : 0,
        hasHigh: props.priority === 'HIGH' ? 1 : 0,
      }),
      reduce: (accumulated, props) => {
        accumulated.hasCritical += props.hasCritical;
        accumulated.hasHigh += props.hasHigh;
      },
    });

    const points = complaints.map((c) => ({
      type: 'Feature',
      properties: {
        cluster: false,
        complaint: c,
        priority: c.priority,
      },
      geometry: {
        type: 'Point',
        coordinates: [parseFloat(c.longitude), parseFloat(c.latitude)],
      },
    }));

    index.load(points);
    return index;
  }, [complaints]);

  const clusters = useMemo(() => {
    if (!bounds) return [];
    const bbox = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
    return clusterIndex.getClusters(bbox, Math.floor(zoom));
  }, [clusterIndex, bounds, zoom]);

  const createClusterIcon = useCallback((count, hasCritical, hasHigh) => {
    let extraClass = '';
    if (hasCritical) extraClass = ' has-critical';
    else if (hasHigh) extraClass = ' has-high';

    return L.divIcon({
      html: `<div role="button" tabindex="0" aria-label="${count} complaints in this area" aria-haspopup="dialog" class="zencity-cluster-marker${extraClass}"><span>${count}</span></div>`,
      className: 'zencity-cluster-wrapper',
      iconSize: [44, 44],
      iconAnchor: [22, 22],
    });
  }, []);

  return (
    <>
      {clusters.map((feature) => {
        const [lon, lat] = feature.geometry.coordinates;
        const { cluster, point_count: count, cluster_id, hasCritical, hasHigh, complaint } = feature.properties;

        if (cluster) {
          const expand = () => {
            const expansionZoom = Math.min(clusterIndex.getClusterExpansionZoom(cluster_id), 18);
            map.setView([lat, lon], expansionZoom, { animate: true });
          };

          return (
            <Marker
              key={`cluster-${cluster_id}`}
              position={[lat, lon]}
              icon={createClusterIcon(count, hasCritical > 0, hasHigh > 0)}
              eventHandlers={{
                click: expand,
                keydown: (e) => {
                  if (e.originalEvent?.key === 'Enter' || e.originalEvent?.key === ' ') {
                    e.originalEvent.preventDefault();
                    expand();
                  }
                },
              }}
            />
          );
        }

        const c = complaint;
        const isSelected = c.complaint_id === selectedId;
        return (
          <Marker
            key={c.complaint_id}
            position={[lat, lon]}
            icon={stationPin(c.department_name, c.priority, isSelected)}
            zIndexOffset={isSelected ? 1000 : 0}
            ref={(m) => {
              if (m) markerRefs.current[c.complaint_id] = m;
            }}
            eventHandlers={{ click: () => onSelectComplaint(c.complaint_id) }}
          >
            <Popup>
              <div className="space-y-1.5 min-w-[13rem] max-w-xs text-sm font-sans" role="dialog" aria-label={`Complaint #${c.complaint_id}`}>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-ink num">#{c.complaint_id}</span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="font-semibold text-ink leading-snug">{c.title}</p>
                <p className="text-ink-soft line-clamp-2">{c.description}</p>
                <p className="text-muted">
                  {c.category_name}, {c.ward_name}. Reported {timeAgo(c.created_at)}.
                </p>
                <Link to={`/admin/complaints/${c.complaint_id}`} className="font-semibold text-brand-ink hover:underline block text-right">
                  Open complaint
                </Link>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

const selectClass = 'w-full px-2.5 py-2 text-sm border border-line-strong rounded-control bg-inset text-ink';

export default function CityComplaintMap() {
  useDocumentTitle('City Map');
  const [complaints, setComplaints] = useState([]);
  const [wards, setWards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [wardId, setWardId] = useState('');
  const [viewportBounds, setViewportBounds] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [focus, setFocus] = useState(null);
  const debounceTimerRef = useRef(null);
  const markerRefs = useRef({});

  useEffect(() => {
    wardsApi.list().then((res) => {
      if (res.data.success) setWards(res.data.data);
    });
  }, []);

  const fetchMapData = useCallback((currentBounds = viewportBounds) => {
    setLoading(true);
    const params = {
      status: status || undefined,
      priority: priority || undefined,
      ward_id: wardId || undefined,
      limit: 600,
    };
    if (currentBounds) Object.assign(params, currentBounds);

    mapApi.getComplaints(params)
      .then((res) => {
        if (res.data.success) setComplaints(res.data.data);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [status, priority, wardId, viewportBounds]);

  const handleBoundsChange = useCallback((newBounds) => {
    setViewportBounds(newBounds);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    // Wait for the drag to settle so the API isn't flooded while the map is moving.
    debounceTimerRef.current = setTimeout(() => fetchMapData(newBounds), 300);
  }, [fetchMapData]);

  useEffect(() => {
    fetchMapData(viewportBounds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, priority, wardId]);

  useEffect(() => () => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
  }, []);

  const located = useMemo(
    () =>
      complaints
        .filter((c) => !Number.isNaN(parseFloat(c.latitude)) && !Number.isNaN(parseFloat(c.longitude)))
        .sort(
          (a, b) =>
            (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) ||
            new Date(b.created_at) - new Date(a.created_at)
        ),
    [complaints]
  );

  const pick = (c) => {
    setSelectedId(c.complaint_id);
    setFocus({ lat: parseFloat(c.latitude), lon: parseFloat(c.longitude), nonce: Date.now() });
    // Open the popup once the pan has had a moment to start.
    setTimeout(() => markerRefs.current[c.complaint_id]?.openPopup(), 350);
  };

  const filtered = status || priority || wardId;

  return (
    <div className="grid lg:grid-cols-[22rem_1fr] border border-line rounded-panel shadow-panel overflow-hidden bg-panel lg:h-[calc(100vh-8.5rem)] lg:min-h-[560px]">
      {/* Register: what is in view, most urgent first */}
      <section className="order-2 lg:order-1 flex flex-col min-h-0 border-t lg:border-t-0 lg:border-r border-line" aria-label="Complaints in view">
        <div className="p-4 border-b border-line">
          <h1 className="font-display text-2xl font-bold text-ink">City map</h1>
          <p className="text-sm text-muted mt-0.5">
            {loading ? 'Looking…' : located.length === 0 ? 'Nothing here' : `${located.length} complaint${located.length === 1 ? '' : 's'} in view`}
          </p>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
              <option value="">Any status</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
            </select>
            <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className={selectClass}>
              <option value="">Any priority</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <select aria-label="Ward" value={wardId} onChange={(e) => setWardId(e.target.value)} className={`${selectClass} col-span-2`}>
              <option value="">Every ward</option>
              {wards.map((w) => (
                <option key={w.ward_id} value={w.ward_id}>{w.ward_name}</option>
              ))}
            </select>
          </div>
          {filtered && (
            <Button variant="ghost" size="sm" icon={HiXMark} className="mt-2" onClick={() => { setStatus(''); setPriority(''); setWardId(''); }}>
              Clear filters
            </Button>
          )}
        </div>

        <ul className="flex-1 overflow-y-auto max-h-72 lg:max-h-none divide-y divide-line-soft">
          {!loading && located.length === 0 && (
            <li className="p-6 text-sm text-muted">
              No located complaints match here. Zoom out, move the map, or clear the filters.
            </li>
          )}
          {located.map((c) => {
            const on = c.complaint_id === selectedId;
            return (
              <li key={c.complaint_id}>
                <button
                  type="button"
                  onClick={() => pick(c)}
                  aria-current={on ? 'true' : undefined}
                  className={`w-full text-left px-4 py-3 flex gap-3 items-start hover:bg-sunken ${on ? 'bg-brand-soft' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 w-3 h-3 rounded-full flex-none"
                    style={{ background: departmentColor(c.department_name) }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink leading-snug truncate">{c.title}</span>
                    <span className="block text-sm text-muted truncate">
                      {c.ward_name}, {timeAgo(c.created_at)}
                    </span>
                    <span className="mt-1 flex items-center gap-3">
                      <PriorityBadge priority={c.priority} />
                      <StatusBadge status={c.status} />
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Map */}
      <div className="order-1 lg:order-2 relative h-[52vh] lg:h-auto min-h-[320px]">
        <MapContainer center={getMapDefaultCenter()} zoom={getMapDefaultZoom()} scrollWheelZoom className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapViewportWatcher onBoundsChange={handleBoundsChange} />
          <FocusOn target={focus} />
          <FitOnce points={located.map((c) => [parseFloat(c.latitude), parseFloat(c.longitude)])} />
          <ClusteredComplaintMarkers
            complaints={located}
            selectedId={selectedId}
            onSelectComplaint={setSelectedId}
            markerRefs={markerRefs}
          />
        </MapContainer>

        <ul className="absolute bottom-4 left-4 z-[1000] bg-panel/95 border border-line rounded-control px-3 py-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-ink-soft pointer-events-none" aria-label="Department colours">
          {DEPARTMENT_LINES.map((d) => (
            <li key={d.key} className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: `rgb(var(--dept-${d.key}))` }} />
              {d.label}
            </li>
          ))}
          <li className="col-span-2 mt-1 pt-1 border-t border-line-soft text-muted">Red or amber ring: critical or high</li>
        </ul>
      </div>
    </div>
  );
}
