// Behaviour tests for the app shell: role-specific navigation, the error boundary,
// the offline banner and image URL resolution. They replace the old source-text
// checks in tests/frontend_reliability.test.js.
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from '../layout/Sidebar';
import AppLayout from '../layout/AppLayout';
import ErrorBoundary from '../components/ErrorBoundary';
import * as AuthContextModule from '../context/AuthContext';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, notificationsApi: { getUnreadCount: vi.fn().mockResolvedValue({ data: { success: true, unread_count: 0 } }) } };
});

const asRole = (role) => vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
  user: role ? { user_id: 1, name: 'Test User', role } : null,
  role,
  loading: false,
  logout: vi.fn(),
});

const navLinks = () => within(screen.getByRole('navigation')).getAllByRole('link').map((a) => a.getAttribute('href'));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('Sidebar navigation by role', () => {
  const renderSidebar = () => render(<MemoryRouter><Sidebar /></MemoryRouter>);

  it('gives citizens their reporting pages and no staff pages', () => {
    asRole('CITIZEN');
    renderSidebar();
    const links = navLinks();
    expect(links).toEqual(expect.arrayContaining(['/citizen/dashboard', '/citizen/report', '/citizen/complaints', '/track', '/notifications', '/profile']));
    expect(links.some((l) => l.startsWith('/admin') || l.startsWith('/officer'))).toBe(false);
  });

  it('gives officers their queue and no admin pages', () => {
    asRole('OFFICER');
    renderSidebar();
    const links = navLinks();
    expect(links).toEqual(expect.arrayContaining(['/officer/dashboard', '/officer/assigned', '/profile']));
    expect(links.some((l) => l.startsWith('/admin') || l.startsWith('/citizen'))).toBe(false);
  });

  it('gives admins the management pages', () => {
    asRole('ADMIN');
    renderSidebar();
    const links = navLinks();
    for (const page of ['dashboard', 'complaints', 'map', 'users', 'officers', 'departments', 'categories', 'wards', 'reports', 'settings']) {
      expect(links).toContain(`/admin/${page}`);
    }
  });
});

describe('ErrorBoundary', () => {
  function Bomb({ explode }) {
    if (explode) throw new Error('render failure');
    return <p>Recovered content</p>;
  }

  it('shows an accessible recovery screen instead of a blank page, and can retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // jsdom reports the deliberate render error on window; keep the test output clean
    const swallow = (e) => e.preventDefault();
    window.addEventListener('error', swallow);
    const user = userEvent.setup();
    let explode = true;
    const Harness = () => <Bomb explode={explode} />;
    render(<ErrorBoundary><Harness /></ErrorBoundary>);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('aria-live', 'assertive');

    explode = false;
    await user.click(within(alert).getAllByRole('button')[0]);
    expect(screen.getByText('Recovered content')).toBeInTheDocument();
    window.removeEventListener('error', swallow);
  });
});

describe('AppLayout', () => {
  it('announces when the connection drops and clears the banner when it returns', () => {
    asRole(null);
    render(<MemoryRouter><AppLayout /></MemoryRouter>);
    expect(screen.queryByText(/you.re offline/i)).toBeNull();

    act(() => { window.dispatchEvent(new Event('offline')); });
    const banner = screen.getByText(/you.re offline/i).closest('[role="status"]');
    expect(banner).toHaveAttribute('aria-live', 'polite');

    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.queryByText(/you.re offline/i)).toBeNull();
  });

  it('offers a skip link to the main content as the first focusable element', async () => {
    asRole(null);
    const user = userEvent.setup();
    render(<MemoryRouter><AppLayout /></MemoryRouter>);
    await user.tab();
    expect(document.activeElement).toHaveTextContent(/skip to main content/i);
    expect(document.activeElement.getAttribute('href')).toBe('#main-content');
    expect(document.getElementById('main-content')).not.toBeNull();
  });
});

describe('getImageUrl', () => {
  const load = async (apiUrl) => {
    vi.resetModules();
    vi.stubEnv('VITE_API_URL', apiUrl);
    return (await vi.importActual('../services/api')).getImageUrl;
  };

  it('keeps absolute URLs and returns relative paths under the same origin by default', async () => {
    const getImageUrl = await load('');
    expect(getImageUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(getImageUrl('/uploads/a.jpg')).toBe('/uploads/a.jpg');
    expect(getImageUrl('uploads/a.jpg')).toBe('/uploads/a.jpg');
    expect(getImageUrl(null)).toBe('');
  });

  it('serves uploads from the API host when the API is on another origin', async () => {
    const getImageUrl = await load('https://api.example.com/api');
    expect(getImageUrl('/uploads/a.jpg')).toBe('https://api.example.com/uploads/a.jpg');
  });
});
