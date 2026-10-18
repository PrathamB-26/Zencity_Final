import React, { useEffect, useState } from 'react';
import { complaintsApi } from '../services/api';

// Loads a complaint photo through the authenticated API (photos are never public) and
// shows it from an object URL. Renders nothing if there is no photo or it can't be loaded.
export default function ComplaintPhoto({ complaintId, alt, className, children }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let objectUrl = null;
    let cancelled = false;
    complaintsApi.getPhotoBlob(complaintId)
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [complaintId]);

  if (!src) return null;
  const img = <img src={src} alt={alt} className={className} />;
  return children ? children(img) : img;
}
