import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'zencity-theme';

const readStored = () => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch (_) {
    return null;
  }
};

const systemPrefersDark = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches;

const readChartColors = () => {
  const fallback = {
    series: ['#174a8b', '#3f86d6', '#e8a800', '#1d7a58', '#be3228', '#7b8aa0'],
    grid: '#d5dde6',
    axis: '#4f5e72',
    tooltipBg: '#ffffff',
  };
  if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') return fallback;
  const css = getComputedStyle(document.documentElement);
  const get = (name, alt) => css.getPropertyValue(name).trim() || alt;
  return {
    series: [1, 2, 3, 4, 5, 6].map((n, i) => get(`--chart-${n}`, fallback.series[i])),
    grid: get('--chart-grid', fallback.grid),
    axis: get('--chart-axis', fallback.axis),
    tooltipBg: get('--chart-tooltip-bg', fallback.tooltipBg),
  };
};

const ThemeContext = createContext({
  theme: 'light',
  toggleTheme: () => {},
  setTheme: () => {},
  chart: readChartColors(),
});

const readUrlTheme = () => {
  try {
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const q = new URLSearchParams(window.location.search).get('theme');
      if (q === 'light' || q === 'dark') return q;
    }
  } catch (_) {
    // Ignore query parsing errors in non-browser or test environments
  }
  return null;
};

export function ThemeProvider({ children }) {
  const urlTheme = readUrlTheme();
  const [explicit, setExplicit] = useState(() => urlTheme || readStored());
  const [theme, setThemeState] = useState(() => urlTheme || readStored() || (systemPrefersDark() ? 'dark' : 'light'));
  const [chart, setChart] = useState(readChartColors);

  // Follow the operating system until the person picks a theme themselves.
  useEffect(() => {
    if (explicit || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setThemeState(e.matches ? 'dark' : 'light');
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [explicit]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d131a' : '#e4eaf0');
    setChart(readChartColors());
  }, [theme]);

  const setTheme = useCallback((next) => {
    setExplicit(next);
    setThemeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (_) {
      // Storage can be blocked; the choice then lasts for this visit only.
    }
  }, []);

  const toggleTheme = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme]);

  const value = useMemo(() => ({ theme, toggleTheme, setTheme, chart }), [theme, toggleTheme, setTheme, chart]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
