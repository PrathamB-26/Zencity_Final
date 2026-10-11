import React, { useState, useEffect } from 'react';
import { wardsApi } from '../../services/api';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import Button from '../../components/Button';
import { useToast } from '../../context/ToastContext';
import { HiMap, HiPlusCircle, HiXMark } from 'react-icons/hi2';

export default function WardsManagement() {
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
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Municipal Wards & Zones</h1>
          <p className="text-xs text-gray-500 mt-1">Administrative subdivisions with geographic centroid coordinates</p>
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
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-sm flex items-center justify-between">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage('')} className="text-rose-500 hover:text-rose-800 font-bold ml-2">×</button>
        </div>
      )}
      {successMessage && (
        <div role="alert" className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-sm flex items-center justify-between">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage('')} className="text-emerald-500 hover:text-emerald-900 font-bold ml-2">×</button>
        </div>
      )}

      {/* Add Ward Form */}
      {showAddForm && (
        <div className="bg-white border border-civic/20 rounded-xl p-6 shadow-sm transition">
          <h2 className="text-base font-bold text-gray-900 mb-4 flex items-center gap-2">
            <HiPlusCircle className="w-5 h-5 text-civic" /> Create New Administrative Ward
          </h2>
          <form onSubmit={handleCreateWard} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="ward-name">
                  Ward Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="ward-name"
                  type="text"
                  required
                  value={wardName}
                  onChange={(e) => setWardName(e.target.value)}
                  placeholder="e.g. Ward 13 - Shivajinagar East"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="ward-zone">
                  Zone <span className="text-rose-500">*</span>
                </label>
                <input
                  id="ward-zone"
                  type="text"
                  required
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="e.g. Zone 1 - Central"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="ward-lat">
                  Centroid Latitude <span className="text-rose-500">*</span>
                </label>
                <input
                  id="ward-lat"
                  type="number"
                  step="any"
                  required
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="e.g. 18.5204"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
                />
              </div>
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="ward-lng">
                  Centroid Longitude <span className="text-rose-500">*</span>
                </label>
                <input
                  id="ward-lng"
                  type="number"
                  step="any"
                  required
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="e.g. 73.8567"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic"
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
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-6"><LoadingSkeleton type="table" count={6} /></div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-semibold">
                  <tr>
                    <th className="px-4 py-3 text-left">Ward ID</th>
                    <th className="px-4 py-3 text-left">Ward Name</th>
                    <th className="px-4 py-3 text-left">Zone</th>
                    <th className="px-4 py-3 text-left">Centroid GPS</th>
                    <th className="px-4 py-3 text-left">Total Reported</th>
                    <th className="px-4 py-3 text-right">Unresolved Cases</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {wards.map((w) => (
                    <tr key={w.ward_id} className="hover:bg-gray-50/60 transition">
                      <td className="px-4 py-3 font-semibold text-gray-900">#{w.ward_id}</td>
                      <td className="px-4 py-3 font-medium text-gray-800">{w.ward_name}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold uppercase bg-gray-100 text-gray-700">
                          {w.zone}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {w.center_latitude}, {w.center_longitude}
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-900">{w.total_complaints || 0}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          {w.unresolved_count || 0} pending
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card / List View */}
            <div className="block md:hidden divide-y divide-gray-100">
              {wards.map((w) => (
                <div key={w.ward_id} className="p-4 space-y-2 hover:bg-gray-50/60 transition">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-500">Ward #{w.ward_id}</span>
                    <span className="inline-block px-2 py-0.5 rounded text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                      {w.unresolved_count || 0} pending
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-sm text-gray-900">{w.ward_name}</h3>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-gray-100 text-gray-700">
                      {w.zone}
                    </span>
                  </div>
                  <div className="text-xs text-gray-500">
                    GPS: {w.center_latitude}, {w.center_longitude}
                  </div>
                  <div className="text-xs text-gray-700 font-medium">
                    Total Reported: <span className="font-bold text-gray-900">{w.total_complaints || 0}</span>
                  </div>
                </div>
              ))}
              {wards.length === 0 && (
                <div className="p-6 text-center text-xs text-gray-400">No wards found.</div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
