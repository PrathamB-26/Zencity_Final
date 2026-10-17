/** @type {import('tailwindcss').Config} */
// Every colour is a CSS variable (see src/styles/tokens.css) so a theme change
// is one attribute on <html>, and opacity modifiers (bg-brand/10) still work.
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        page: token('page'),
        panel: token('panel'),
        elevated: token('elevated'),
        sunken: token('sunken'),
        inset: token('inset'),
        line: { DEFAULT: token('line'), soft: token('line-soft'), strong: token('line-strong') },
        ink: { DEFAULT: token('ink'), soft: token('ink-soft') },
        muted: token('muted'),
        faint: token('faint'),
        focus: token('focus-ring'),
        brand: {
          DEFAULT: token('brand'),
          strong: token('brand-strong'),
          ink: token('brand-ink'),
          soft: token('brand-soft'),
          line: token('brand-line'),
        },
        lane: token('lane'),
        signal: {
          DEFAULT: token('signal'),
          strong: token('signal-strong'),
          ink: token('signal-ink'),
          soft: token('signal-soft'),
          line: token('signal-line'),
        },
        cleared: {
          DEFAULT: token('cleared'),
          ink: token('cleared-ink'),
          soft: token('cleared-soft'),
          line: token('cleared-line'),
        },
        warn: {
          DEFAULT: token('warn'),
          ink: token('warn-ink'),
          soft: token('warn-soft'),
          line: token('warn-line'),
        },
        rail: {
          DEFAULT: token('rail'),
          ink: token('rail-ink'),
          muted: token('rail-muted'),
          line: token('rail-line'),
          active: token('rail-active'),
        },
      },
      fontFamily: {
        sans: ['"Public Sans Variable"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['"Archivo Variable"', '"Public Sans Variable"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        control: '6px',
        panel: '10px',
        badge: '4px',
        pill: '9999px',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-right': { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(0)' } },
      },
      animation: {
        'fade-in': 'fade-in 0.15s ease-out',
        'slide-right': 'slide-right 0.2s ease-out',
      },
      boxShadow: {
        subtle: '0 1px 2px 0 rgb(var(--c-shadow) / 0.05)',
        panel: '0 1px 3px 0 rgb(var(--c-shadow) / 0.06), 0 1px 2px -1px rgb(var(--c-shadow) / 0.04)',
        card: '0 3px 10px -2px rgb(var(--c-shadow) / 0.07), 0 1px 3px 0 rgb(var(--c-shadow) / 0.04)',
        overlay: '0 18px 40px -12px rgb(var(--c-shadow) / 0.45), 0 2px 6px rgb(var(--c-shadow) / 0.2)',
      },
    },
  },
  plugins: [],
};
