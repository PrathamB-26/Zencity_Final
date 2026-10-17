import L from 'leaflet';
import { departmentColor } from './department';

const PRIORITY_RING = { CRITICAL: 'rgb(var(--c-signal))', HIGH: 'rgb(var(--c-warn))' };
const cache = new Map();

// A map pin is a station dot in the department's colour. Urgent ones get a ring; the selected one is bigger.
export function stationPin(department, priority, selected = false) {
  const key = `${department}|${priority}|${selected}`;
  if (cache.has(key)) return cache.get(key);
  const size = selected ? 24 : 16;
  const ring = PRIORITY_RING[priority];
  const icon = new L.DivIcon({
    className: 'custom-pin',
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${departmentColor(department)};border:3px solid rgb(var(--c-panel));box-shadow:${ring ? `0 0 0 2px ${ring},` : ''}0 1px 4px rgb(0 0 0 / .45);"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
  cache.set(key, icon);
  return icon;
}
