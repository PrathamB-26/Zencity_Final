import React, { useState, useEffect } from 'react';
import { wardsApi } from '../../services/api';
import { TableSkeleton } from '../../components/skeletons/PageSkeletons';
import Button from '../../components/Button';
import { useToast } from '../../context/ToastContext';
import { HiPlusCircle, HiXMark } from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function WardsManagement() {
  useDocumentTitle('Wards');
  const toast = useToast();
  const [wards, setWards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [wardName, setWardName] = useState('');
  const [zone, setZone] = useState('Zone 1');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const fetchWards = () => {
    setLoading(true);
    wardsApi.list()
      .then((res) => {
        if (res.data.success) setWards(res.data.data);
      })
      .catch((err) => {
        setErrorMessage(err.response?.data?.message || 'Error retrieving wards.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchWards();
  }, []);

  const handleCreateWard = async (e) => {
    e.preventDefault();
    if (!wardName.trim()) {
      setErrorMessage('Ward name cannot be empty.');
      return;
    }
    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);
    if (Number.isNaN(lat) || lat < -90 || lat > 90) {
      setErrorMessage('Latitude must be a valid number between -90 and 90.');
      return;
    }
    if (Number.isNaN(lng) || lng < -180 || lng > 180) {
      setErrorMessage('Longitude must be a valid number between -180 and 180.');
      return;
    }

    setSubmitting(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const res = await wardsApi.create({
        ward_name: wardName.trim(),
        zone: zone.trim(),
        center_latitude: lat,
        center_longitude: lng,
      });

      if (res.data.success) {
        const msg = res.data.message || `Ward "${wardName.trim()}" created successfully.`;
        setSuccessMessage(msg);
        toast.success(msg);
        setWardName('');
        setLatitude('');
        setLongitude('');
        setShowAddForm(false);
        fetchWards();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to create ward.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Wards</h1>
          <p className="text-muted mt-1">Ward areas with their map centre points and open complaints.</p>
        </div>
        <Button
          variant="primary"
          icon={showAddForm ? HiXMark : HiPlusCircle}
          onClick={() => {
            setShowAddForm(!showAddForm);
            setErrorMessage('');
          }}
        >
          {showAddForm ? 'Close Form' : 'Add Ward'}
        </Button>
      </div>

      {/* Inline Feedback Alerts */}
      {errorMessage && (
        <div role="alert" className="p-4 bg-signal-soft border border-signal-line rounded-control text-signal-ink text-sm flex items-center justify-between">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage('')} className="text-signal-ink hover:text-signal-ink font-bold ml-2">×</button>
        </div>
      )}
      {successMessage && (
        <div role="alert" className="p-4 bg-cleared-soft border border-cleared-line rounded-control text-cleared-ink text-sm flex items-center justify-between">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage('')} className="text-cleared-ink hover:text-cleared-ink font-bold ml-2">×</button>
        </div>
      )}

      {/* Add Ward Form */}
      {showAddForm && (
        <div className="bg-panel border border-brand/20 rounded-panel p-6 transition">
          <h2 className="font-display text-base font-bold text-ink mb-4 flex items-center gap-2">
            <HiPlusCircle className="w-5 h-5 text-brand-ink" /> Create New Administrative Ward
          </h2>
          <form onSubmit={handleCreateWard} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="ward-name">
                  Ward Name <span className="text-signal-ink">*</span>
                </label>
                <input
                  id="ward-name"
                  type="text"
                  required
                  value={wardName}
                  onChange={(e) => setWardName(e.target.value)}
                  placeholder="e.g. Ward 13 - Shivajinagar East"
                  className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="ward-zone">
                  Zone <span className="text-signal-ink">*</span>
                </label>
                <input
                  id="ward-zone"
                  type="text"
                  required
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="e.g. Zone 1 - Central"
                  className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="ward-lat">
                  Centroid Latitude <span className="text-signal-ink">*</span>
                </label>
                <input
                  id="ward-lat"
                  type="number"
                  step="any"
                  required
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="e.g. 18.5204"
                  className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
                />
              </div>
              <div className="md:col-span-1">
                <label className="block text-sm font-semibold text-ink mb-1.5" htmlFor="ward-lng">
                  Centroid Longitude <span className="text-signal-ink">*</span>
                </label>
                <input
                  id="ward-lng"
                  type="number"
                  step="any"
                  required
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="e.g. 73.8567"
                  className="w-full px-3 py-2 text-sm border border-line-strong rounded-control focus:outline-none focus:ring-2 focus:ring-brand-ink"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowAddForm(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={submitting}>
                Save Ward
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Wards Table */}
      <div className="bg-panel border border-line rounded-panel overflow-hidden">
        {loading ? (
          <div className="p-6"><TableSkeleton rows={8} /></div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-sunken text-muted text-left">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Ward ID</th>
                    <th className="px-4 py-2.5 font-semibold">Ward Name</th>
                    <th className="px-4 py-2.5 font-semibold">Zone</th>
                    <th className="px-4 py-2.5 font-semibold">Centroid GPS</th>
                    <th className="px-4 py-2.5 font-semibold">Total Reported</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Unresolved Cases</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft bg-panel">
                  {wards.map((w) => (
                    <tr key={w.ward_id} className="hover:bg-sunken/60 transition">
                      <td className="px-4 py-3 font-display font-semibold text-ink num whitespace-nowrap">#{w.ward_id}</td>
                      <td className="px-4 py-3 font-medium text-ink">{w.ward_name}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-sunken text-ink-soft">
                          {w.zone}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted">
                        {w.center_latitude}, {w.center_longitude}
                      </td>
                      <td className="px-4 py-3 font-bold text-ink">{w.total_complaints || 0}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-bold bg-warn-soft text-warn-ink border border-warn-line">
                          {w.unresolved_count || 0} pending
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card / List View */}
            <div className="block md:hidden divide-y divide-line-soft">
              {wards.map((w) => (
                <div key={w.ward_id} className="p-4 space-y-2 hover:bg-sunken/60 transition">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted">Ward #{w.ward_id}</span>
                    <span className="inline-block px-2 py-0.5 rounded text-xs font-bold bg-warn-soft text-warn-ink border border-warn-line">
                      {w.unresolved_count || 0} pending
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-semibold text-sm text-ink">{w.ward_name}</h3>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sunken text-ink-soft">
                      {w.zone}
                    </span>
                  </div>
                  <div className="text-xs text-muted">
                    GPS: {w.center_latitude}, {w.center_longitude}
                  </div>
                  <div className="text-xs text-ink-soft font-medium">
                    Total Reported: <span className="font-bold text-ink">{w.total_complaints || 0}</span>
                  </div>
                </div>
              ))}
              {wards.length === 0 && (
                <div className="p-6 text-center text-xs text-faint">No wards found.</div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
