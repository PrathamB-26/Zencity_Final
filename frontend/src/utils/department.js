// Every department runs on its own "line". The colour is a theme token, so it stays readable in dark mode.
const LINES = [
  { key: 'roads', test: /road|footpath|traffic/i },
  { key: 'water', test: /water/i },
  { key: 'electricity', test: /electric|light|power/i },
  { key: 'waste', test: /waste|garbage|sanitation/i },
  { key: 'drainage', test: /drain|sewer/i },
  { key: 'environment', test: /environment|tree|park|green/i },
];

export const DEPARTMENT_LINES = [
  { key: 'roads', label: 'Roads' },
  { key: 'water', label: 'Water' },
  { key: 'electricity', label: 'Electricity' },
  { key: 'waste', label: 'Waste' },
  { key: 'drainage', label: 'Drainage' },
  { key: 'environment', label: 'Environment' },
];

export function departmentKey(name) {
  if (!name) return null;
  const hit = LINES.find((l) => l.test.test(name));
  return hit ? hit.key : null;
}

// CSS colour for a department; falls back to the brand blue for unassigned complaints.
export function departmentColor(name) {
  const key = departmentKey(name);
  return key ? `rgb(var(--dept-${key}))` : 'rgb(var(--c-brand-ink))';
}

export function departmentLabel(name) {
  const key = departmentKey(name);
  const hit = DEPARTMENT_LINES.find((l) => l.key === key);
  return hit ? hit.label : 'Unassigned';
}
