/**
 * Centralized GIS & Map Configuration for ZenCity Platform
 * Coordinates default to Pune municipal center [18.5204, 73.8567] unless overridden by env variables.
 */

export const getMapDefaultCenter = () => {
  const envLat = parseFloat(import.meta.env.VITE_MAP_CENTER_LAT);
  const envLon = parseFloat(import.meta.env.VITE_MAP_CENTER_LON);

  const lat = !isNaN(envLat) && envLat >= -90 && envLat <= 90 ? envLat : 20.5937;
  const lon = !isNaN(envLon) && envLon >= -180 && envLon <= 180 ? envLon : 78.9629;

  return [lat, lon];
};

export const getMapDefaultZoom = () => {
  const envZoom = parseInt(import.meta.env.VITE_MAP_DEFAULT_ZOOM, 10);
  return !isNaN(envZoom) && envZoom >= 1 && envZoom <= 18 ? envZoom : 12;
};
