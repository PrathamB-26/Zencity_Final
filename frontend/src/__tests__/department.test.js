import { describe, it, expect } from 'vitest';
import { departmentKey, departmentColor, departmentLabel } from '../utils/department';
import { timeAgo, formatDate, formatDateTime } from '../utils/time';

describe('department lines', () => {
  it('maps every seeded department to its own line', () => {
    const names = {
      'Road Department': 'roads',
      'Water Department': 'water',
      'Electricity Department': 'electricity',
      'Waste Management': 'waste',
      'Drainage Department': 'drainage',
      'Environment Department': 'environment',
    };
    Object.entries(names).forEach(([name, key]) => expect(departmentKey(name)).toBe(key));
    expect(new Set(Object.values(names)).size).toBe(6);
  });

  it('uses a theme token for the colour and falls back to the brand blue', () => {
    expect(departmentColor('Water Department')).toBe('rgb(var(--dept-water))');
    expect(departmentColor(null)).toBe('rgb(var(--c-brand-ink))');
    expect(departmentLabel('Waste Management')).toBe('Waste');
    expect(departmentLabel(undefined)).toBe('Unassigned');
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-10-14T10:00:00');
  it('says it the way people do', () => {
    expect(timeAgo('2026-10-14T01:00:00', new Date(now))).toBe('today');
    expect(timeAgo('2026-10-13T23:00:00', new Date(now))).toBe('yesterday');
    expect(timeAgo('2026-10-11T09:00:00', new Date(now))).toBe('3 days ago');
    expect(timeAgo('2026-08-01T09:00:00', new Date(now))).toBe('2 months ago');
    expect(timeAgo('', new Date(now))).toBe('');
  });

  it('writes dates day first, never month first', () => {
    expect(formatDate('2026-09-07T12:57:00')).toBe('7 Sept 2026');
    expect(formatDateTime('2026-09-07T12:57:00')).toMatch(/^7 Sept 2026,? 12:57\s?pm$/i);
    expect(formatDate('nonsense')).toBe('');
  });
});
