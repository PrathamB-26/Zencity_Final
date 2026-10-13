import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { complaintsApi, getImageUrl } from '../../services/api';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import StatusBadge from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import {
  HiArrowLeft,
  HiPhoto,
  HiXMark,
  HiExclamationCircle,
  HiExclamationTriangle,
} from 'react-icons/hi2';

export default function EditComplaint() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [complaint, setComplaint] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locationText, setLocationText] = useState('');
  const [existingImage, setExistingImage] = useState(null);

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  useEffect(() => {
    let isMounted = true;
    complaintsApi
      .getById(id)
      .then((res) => {
        if (!isMounted) return;
        if (res.data.success) {
          const c = res.data.complaint;
          setComplaint(c);
          setTitle(c.title || '');
          setDescription(c.description || '');
          setLocationText(c.location_text || '');
          setExistingImage(c.image || null);
        } else {
          setError('Complaint not found.');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err.response?.data?.message || 'Error loading complaint.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id]);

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
      setError(`Image exceeds maximum size of 5MB (${(file.size / (1024 * 1024)).toFixed(1)}MB).`);
      e.target.value = '';
      return;
    }

    setError('');
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const removeNewImage = () => {
    setImageFile(null);
    setImagePreview(null);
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

    setSubmitting(true);
    const formData = new FormData();
    formData.append('title', trimmedTitle);
    formData.append('description', trimmedDesc);
    formData.append('location_text', locationText.trim());

    if (imageFile) {
      formData.append('image', imageFile);
    }

    try {
      const res = await complaintsApi.update(id, formData);
      if (res.data.success) {
        toast.success('Complaint updated successfully.');
        navigate(`/citizen/complaints/${id}`);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    setWithdrawing(true);
    try {
      const res = await complaintsApi.withdraw(id);
      if (res.data.success) {
        toast.success('Complaint withdrawn successfully.');
        setIsWithdrawModalOpen(false);
        navigate(`/citizen/complaints/${id}`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to withdraw complaint.');
    } finally {
      setWithdrawing(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <LoadingSkeleton height="h-10" />
        <LoadingSkeleton height="h-64" />
      </div>
    );
  }

  if (error && !complaint) {
    return (
      <div className="max-w-xl mx-auto text-center py-12 bg-white rounded-xl border border-gray-200 p-8">
        <HiExclamationCircle className="w-10 h-10 text-rose-500 mx-auto mb-2" />
        <h2 className="text-base font-bold text-gray-900">Error Loading Ticket</h2>
        <p className="text-xs text-gray-500 mt-1">{error}</p>
        <Link to="/citizen/complaints" className="inline-block mt-4 text-xs font-semibold text-civic">
          ← Back to complaints list
        </Link>
      </div>
    );
  }

  // If status is not SUBMITTED, show read-only notice
  if (complaint && complaint.status !== 'SUBMITTED') {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <Link to={`/citizen/complaints/${id}`} className="text-xs text-gray-500 hover:text-civic flex items-center gap-1 mb-4">
            <HiArrowLeft className="w-3.5 h-3.5" /> Back to Complaint Details
          </Link>
          <div className="flex items-center gap-3 mb-4">
            <h1 className="text-xl font-bold text-gray-900">Complaint #{id}</h1>
            <StatusBadge status={complaint.status} />
          </div>
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-2">
            <HiExclamationTriangle className="w-5 h-5 flex-shrink-0" />
            <span>
              This complaint is currently in <strong>{complaint.status}</strong> status. Only complaints in <strong>SUBMITTED</strong> status can be edited by citizens.
            </span>
          </div>
          <div className="mt-6 flex justify-end">
            <Link to={`/citizen/complaints/${id}`}>
              <Button variant="secondary">View Complaint Details</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link to={`/citizen/complaints/${id}`} className="text-xs text-gray-500 hover:text-civic flex items-center gap-1 mb-2">
            <HiArrowLeft className="w-3.5 h-3.5" /> Back to Complaint Details
          </Link>
          <h1 className="text-xl font-bold text-gray-900">Edit Complaint #{id}</h1>
          <p className="text-xs text-gray-500 mt-1">
            Update problem title, description, locality, or attachment before municipal dispatch.
          </p>
        </div>
        <div>
          <Button
            type="button"
            variant="danger"
            onClick={() => setIsWithdrawModalOpen(true)}
          >
            Withdraw Complaint
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
          <HiExclamationCircle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="edit-title">
              Complaint Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="edit-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Deep pothole causing two-wheeler skidding"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic focus:border-civic"
            />
            <p className="text-xs text-right mt-1" style={{ color: title.length > 180 ? '#ef4444' : '#9ca3af' }}>
              {title.length} / 200
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="edit-desc">
              Detailed Problem Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="edit-desc"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide exact landmarks, dimensions of damage, and safety hazards..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic focus:border-civic"
            />
            <p className="text-xs text-right mt-1" style={{ color: description.length > 1900 ? '#ef4444' : '#9ca3af' }}>
              {description.length} / 2000
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1" htmlFor="edit-location">
              Reported Locality / Address
            </label>
            <input
              id="edit-location"
              type="text"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder="e.g. Near Shivajinagar Railway Gate, JM Road"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic focus:border-civic"
            />
          </div>

          {/* Media Re-upload / Preview */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-2">
              Issue Photo
            </label>
            {imagePreview ? (
              <div className="relative inline-block border border-gray-200 rounded-lg overflow-hidden">
                <img src={imagePreview} alt="New upload preview" className="h-40 w-auto object-cover" />
                <button
                  type="button"
                  onClick={removeNewImage}
                  className="absolute top-2 right-2 p-1 bg-black/60 hover:bg-black text-white rounded-full transition"
                  title="Remove new image"
                >
                  <HiXMark className="w-4 h-4" />
                </button>
              </div>
            ) : existingImage ? (
              <div className="space-y-2">
                <div className="relative inline-block border border-gray-200 rounded-lg overflow-hidden">
                  <img src={getImageUrl(existingImage)} alt="Current complaint photo" className="h-40 w-auto object-cover" />
                </div>
                <div>
                  <label
                    htmlFor="edit-image-upload"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-100"
                  >
                    <HiPhoto className="w-4 h-4 text-civic" /> Replace Photo
                  </label>
                  <input
                    id="edit-image-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="edit-image-upload"
                  className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-civic transition bg-gray-50/50"
                >
                  <HiPhoto className="w-8 h-8 text-gray-400 mb-1" />
                  <span className="text-xs font-semibold text-gray-700">Attach Photo</span>
                  <span className="text-[11px] text-gray-400">JPEG, PNG, WebP up to 5MB</span>
                </label>
                <input
                  id="edit-image-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <Link to={`/citizen/complaints/${id}`}>
            <Button type="button" variant="secondary">Cancel</Button>
          </Link>
          <Button type="submit" variant="primary" loading={submitting}>
            Save Changes
          </Button>
        </div>
      </form>

      {/* Confirmation Modal for Withdrawal */}
      <Modal
        isOpen={isWithdrawModalOpen}
        onClose={() => setIsWithdrawModalOpen(false)}
        title="Withdraw Complaint"
      >
        <div className="space-y-4">
          <p className="text-xs text-gray-600">
            Are you sure you want to withdraw this complaint? Once withdrawn, municipal crews will not process this ticket and it will be closed.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsWithdrawModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={withdrawing}
              onClick={handleWithdraw}
            >
              Confirm Withdrawal
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
