import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import { categoriesApi, wardsApi, complaintsApi } from '../../services/api';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import { useToast } from '../../context/ToastContext';
import { getMapDefaultCenter, getMapDefaultZoom } from '../../config/mapConfig';
import { departmentColor } from '../../utils/department';
import { stationPin } from '../../utils/mapPins';
import {
  HiMapPin,
  HiPhoto,
  HiXMark,
  HiExclamationCircle,
  HiClipboardDocument,
  HiClipboardDocumentCheck,
} from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

function MapRecenter({ coords }) {
  const map = useMap();
  useEffect(() => {
    if (map && typeof map.setView === 'function' && coords && Array.isArray(coords) && coords.length === 2 && coords[0] && coords[1]) {
      const zoom = typeof map.getZoom === 'function' ? map.getZoom() : 15;
      map.setView(coords, zoom, { animate: true });
    }
  }, [coords, map]);
  return null;
}

function LocationMarker({ position, setPosition, icon }) {
  useMapEvents({
    click(e) {
      setPosition([e.latlng.lat, e.latlng.lng]);
    },
  });

  return position ? <Marker position={position} icon={icon} /> : null;
}

export default function ReportProblem() {
  useDocumentTitle('Report a Problem');
  const navigate = useNavigate();
  const toast = useToast();

  const [categories, setCategories] = useState([]);
  const [wards, setWards] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [wardId, setWardId] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [locationText, setLocationText] = useState('');
  const [coords, setCoords] = useState(getMapDefaultCenter()); // Default city center

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedComplaint, setSubmittedComplaint] = useState(null);
  const [copiedDocket, setCopiedDocket] = useState(false);

  useEffect(() => {
    Promise.all([categoriesApi.list(), wardsApi.list()])
      .then(([catRes, wardRes]) => {
        if (catRes.data.success) {
          setCategories(catRes.data.data);
          if (catRes.data.data.length > 0) setCategoryId(catRes.data.data[0].category_id);
        }
        if (wardRes.data.success) {
          setWards(wardRes.data.data);
          if (wardRes.data.data.length > 0) setWardId(wardRes.data.data[0].ward_id);
        }
      })
      .catch((err) => console.error('Error fetching lookups:', err))
      .finally(() => setLoadingLookups(false));
  }, []);

  const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Invalid file format. Only JPEG, PNG, and WebP images are accepted.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError(`Image file exceeds maximum allowable size of 5MB (${(file.size / (1024 * 1024)).toFixed(1)}MB).`);
      e.target.value = '';
      return;
    }

    setError('');
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    e.target.value = '';
  };

  const removeImage = () => {
    setImageFile(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
  };

  const handleUseCurrentLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords([pos.coords.latitude, pos.coords.longitude]);
          setError('');
          toast.success('Location updated from device GPS.');
        },
        () => {
          setError('Unable to access device GPS coordinates. Please click on the map to set location manually.');
        }
      );
    } else {
      setError('Geolocation is not supported by your browser. Please select location on the map.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();

    if (trimmedTitle.length < 5) {
      setError('Complaint title must be at least 5 characters long.');
      return;
    }

    if (trimmedDesc.length < 10) {
      setError('Complaint description must be at least 10 characters long.');
      return;
    }

    if (!categoryId) {
      setError('Please select a valid complaint category.');
      return;
    }

    if (!wardId) {
      setError('Please select a valid municipal ward.');
      return;
    }

    const [lat, lon] = coords;
    if (isNaN(lat) || lat < -90 || lat > 90 || isNaN(lon) || lon < -180 || lon > 180) {
      setError('Coordinates out of valid geographical bounds.');
      return;
    }

    setSubmitting(true);
    const formData = new FormData();
    formData.append('title', trimmedTitle);
    formData.append('description', trimmedDesc);
    formData.append('category_id', categoryId);
    formData.append('ward_id', wardId);
    formData.append('priority', priority);
    formData.append('location_text', locationText.trim());
    formData.append('latitude', lat);
    formData.append('longitude', lon);

    if (imageFile) {
      formData.append('image', imageFile);
    }

    try {
      const res = await complaintsApi.create(formData);
      if (res.data.success) {
        setSubmittedComplaint(res.data.complaint);
        toast.success('Complaint sent. You can follow it from your dashboard.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'The complaint could not be sent. Check the form and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const chosenCategory = categories.find((c) => String(c.category_id) === String(categoryId));
  const chosenDept = chosenCategory?.department_name;
  const field = 'w-full px-3 py-2.5 border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink focus:border-brand bg-inset';

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">Report a problem</h1>
        <p className="text-ink-soft mt-2 max-w-xl">
          Say what is wrong and drop a pin where it is. We send it to the department that handles it and you can follow it from there.
        </p>
      </div>

      {error && (
        <div role="alert" aria-live="polite" className="p-4 rounded-control bg-signal-soft border border-signal-line text-signal-ink font-medium flex items-center gap-2">
          <HiExclamationCircle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-[1fr_26rem] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          <section className="bg-panel border border-line rounded-panel shadow-panel p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-ink">What is wrong?</h2>

            <div>
              <label className="block font-semibold text-ink mb-1.5" htmlFor="c-title">
                Short title <span className="text-signal-ink" aria-hidden="true">*</span>
              </label>
              <input
                id="c-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Deep pothole outside the bus stop"
                className={field}
              />
              <p className="text-sm text-right mt-1" style={{ color: title.length > 180 ? 'rgb(var(--c-signal-ink))' : 'rgb(var(--c-faint))' }}>
                {title.length} of 200
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-ink mb-1.5" htmlFor="c-cat">Kind of problem</label>
                <select id="c-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={field} disabled={loadingLookups}>
                  {loadingLookups ? (
                    <option value="">Loading categories...</option>
                  ) : (
                    categories.map((c) => (
                      <option key={c.category_id} value={c.category_id}>
                        {c.category_name}
                      </option>
                    ))
                  )}
                </select>
                {chosenDept && (
                  <p className="text-sm text-ink-soft mt-2 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full flex-none" style={{ background: departmentColor(chosenDept) }} aria-hidden="true" />
                    This goes to the {chosenDept}.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-ink mb-1.5" htmlFor="c-priority">How urgent is it?</label>
                <select id="c-priority" value={priority} onChange={(e) => setPriority(e.target.value)} className={field}>
                  <option value="LOW">Can wait. Fixed within 7 days</option>
                  <option value="MEDIUM">Normal. Fixed within 4 days</option>
                  <option value="HIGH">Urgent. Fixed within 48 hours</option>
                </select>
                <p className="text-sm text-muted mt-2">Pick urgent only if someone could get hurt.</p>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-ink mb-1.5" htmlFor="c-desc">
                Tell us more <span className="text-signal-ink" aria-hidden="true">*</span>
              </label>
              <textarea
                id="c-desc"
                rows={5}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="How big is it, what is nearby, and is anyone at risk? A landmark helps the crew find it."
                className={field}
              />
              <p className="text-sm text-right mt-1" style={{ color: description.length > 1900 ? 'rgb(var(--c-signal-ink))' : 'rgb(var(--c-faint))' }}>
                {description.length} of 2000
              </p>
            </div>
          </section>

          <section className="bg-panel border border-line rounded-panel shadow-panel p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-ink">Add a photo</h2>
            <p className="text-ink-soft -mt-2">A clear photo helps the crew confirm the problem and bring the right tools. It is optional.</p>

            {!imagePreview ? (
              <label
                htmlFor="c-image-upload"
                className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-line-strong rounded-panel cursor-pointer hover:border-brand bg-sunken focus-within:ring-2 focus-within:ring-brand-ink transition-colors"
              >
                <HiPhoto className="w-8 h-8 text-faint mb-2" />
                <span className="font-semibold text-ink-soft">Choose a photo</span>
                <span className="text-sm text-muted mt-1">JPEG, PNG or WEBP, up to 5 MB</span>
                <input
                  id="c-image-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="sr-only"
                  aria-label="Choose a photo of the problem"
                />
              </label>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-panel bg-sunken border border-line">
                <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-control overflow-hidden border border-line flex-shrink-0 bg-panel">
                  <img src={imagePreview} alt="Your photo of the problem" className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0 text-center sm:text-left space-y-1">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-brand-soft text-brand-ink border border-brand-line">
                      Photo attached
                    </span>
                  </div>
                  <p className="font-medium text-ink truncate text-sm" title={imageFile?.name}>
                    {imageFile?.name || 'Photo'}
                  </p>
                  <p className="text-xs text-muted">
                    {imageFile
                      ? imageFile.size > 1024 * 1024
                        ? `${(imageFile.size / (1024 * 1024)).toFixed(2)} MB`
                        : `${Math.round(imageFile.size / 1024)} KB`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <label
                    htmlFor="c-image-upload-change"
                    className="px-3 py-1.5 text-xs font-semibold text-ink-soft bg-panel border border-line rounded-control hover:bg-lane cursor-pointer focus-within:ring-2 focus-within:ring-brand-ink transition-colors"
                  >
                    Change
                    <input
                      id="c-image-upload-change"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageChange}
                      className="sr-only"
                      aria-label="Change photo"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={removeImage}
                    className="px-3 py-1.5 text-xs font-semibold text-signal-ink bg-signal-soft border border-signal-line rounded-control hover:bg-signal-line/30 flex items-center gap-1 transition-colors"
                    aria-label="Remove photo"
                  >
                    <HiXMark className="w-4 h-4" /> Remove
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        <section className="bg-panel border border-line rounded-panel shadow-panel p-5 sm:p-6 space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-ink">Where is it?</h2>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              className="text-sm font-semibold text-brand-ink hover:underline flex items-center gap-1"
            >
              <HiMapPin className="w-4 h-4" /> Use my location
            </button>
          </div>

          <div>
            <label className="block font-semibold text-ink mb-1.5" htmlFor="c-ward">Ward</label>
            <select
              id="c-ward"
              value={wardId}
              disabled={loadingLookups}
              onChange={(e) => {
                setWardId(e.target.value);
                const selected = wards.find((w) => w.ward_id === parseInt(e.target.value, 10));
                if (selected && selected.center_latitude && selected.center_longitude) {
                  setCoords([parseFloat(selected.center_latitude), parseFloat(selected.center_longitude)]);
                }
              }}
              className={field}
            >
              {loadingLookups ? (
                <option value="">Loading wards...</option>
              ) : (
                wards.map((w) => (
                  <option key={w.ward_id} value={w.ward_id}>
                    {w.ward_name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2 gap-2">
              <p className="text-sm text-muted">Tap the map to put the pin exactly on the problem.</p>
              {coords && Array.isArray(coords) && (
                <span className="text-xs font-mono font-medium text-ink-soft bg-sunken px-2 py-0.5 rounded border border-line flex-shrink-0">
                  {coords[0].toFixed(4)}°, {coords[1].toFixed(4)}°
                </span>
              )}
            </div>
            <div className="h-72 rounded-control overflow-hidden border border-line relative">
              <MapContainer center={coords} zoom={getMapDefaultZoom()} scrollWheelZoom={false}>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapRecenter coords={coords} />
                <LocationMarker position={coords} setPosition={setCoords} icon={stationPin(chosenDept, priority, true)} />
              </MapContainer>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-ink mb-1.5" htmlFor="c-loc-text">Street or landmark</label>
            <input
              id="c-loc-text"
              type="text"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder="Opposite the Ganpati temple, Main Street"
              className={field}
            />
          </div>

          <div className="pt-4 border-t border-line-soft flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
            <Button variant="outline" type="button" onClick={() => navigate('/citizen/dashboard')}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting} disabled={loadingLookups}>
              Send complaint
            </Button>
          </div>
        </section>
      </form>

      {submittedComplaint && (
        <Modal
          isOpen={true}
          onClose={() => navigate(`/citizen/complaints/${submittedComplaint.complaint_id}`)}
          title="Complaint sent"
        >
          <div className="py-2 space-y-4">
            <div className="flex items-center justify-between gap-4 p-4 rounded-control bg-sunken border border-line">
              <div>
                <span className="text-xs font-semibold text-muted uppercase tracking-wider">Complaint #{submittedComplaint.complaint_id}</span>
                <p className="text-xs font-semibold text-muted uppercase tracking-wider mt-2">Tracking code</p>
                <p className="font-display text-2xl font-bold text-ink font-mono">{submittedComplaint.tracking_code}</p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (submittedComplaint?.tracking_code) {
                    navigator.clipboard?.writeText(String(submittedComplaint.tracking_code));
                    setCopiedDocket(true);
                    toast.success(`Tracking code ${submittedComplaint.tracking_code} copied to clipboard`);
                    setTimeout(() => setCopiedDocket(false), 2500);
                  }
                }}
                icon={copiedDocket ? HiClipboardDocumentCheck : HiClipboardDocument}
              >
                {copiedDocket ? 'Copied' : 'Copy code'}
              </Button>
            </div>
            <p className="text-ink-soft text-sm max-w-sm">
              It has reached the department. Keep this tracking code: anyone with it can check the status under Track a complaint without signing in.
            </p>
            <div className="pt-4 flex flex-wrap gap-3 border-t border-line-soft">
              <Button
                variant="primary"
                onClick={() => navigate(`/citizen/complaints/${submittedComplaint.complaint_id}`)}
              >
                See this complaint
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setSubmittedComplaint(null);
                  setTitle('');
                  setDescription('');
                  removeImage();
                }}
              >
                Report another
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
