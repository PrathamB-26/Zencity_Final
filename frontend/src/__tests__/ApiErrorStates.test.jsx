import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import axios from 'axios';

describe('API Interceptor Error States', () => {
  let originalLocation;

  beforeEach(() => {
    localStorage.clear();
    originalLocation = window.location;
    delete window.location;
    window.location = { href: '' };
  });

  afterEach(() => {
    window.location = originalLocation;
    vi.restoreAllMocks();
  });

  it('injects Bearer token from localStorage into request headers', async () => {
    localStorage.setItem('zencity_token', 'mocked-jwt-token-123');

    // Dynamically re-import to bind interceptors
    const { default: api } = await import('../services/api');

    const config = { headers: {} };
    // Trigger request interceptor handlers
    const requestHandler = api.interceptors.request.handlers[0].fulfilled;
    const modifiedConfig = requestHandler(config);

    expect(modifiedConfig.headers['Authorization']).toBe('Bearer mocked-jwt-token-123');
  });

  it('handles 401 unauthorized by clearing credentials and redirecting to /login', async () => {
    localStorage.setItem('zencity_token', 'expired-token');
    localStorage.setItem('zencity_user', JSON.stringify({ name: 'Citizen' }));

    const { default: api } = await import('../services/api');

    const responseErrorHandler = api.interceptors.response.handlers[0].rejected;
    const error401 = {
      config: { url: '/complaints' },
      response: { status: 401, data: { message: 'Token expired' } },
    };

    await expect(responseErrorHandler(error401)).rejects.toEqual(error401);

    expect(localStorage.getItem('zencity_token')).toBeNull();
    expect(localStorage.getItem('zencity_user')).toBeNull();
    expect(window.location.href).toBe('/login');
  });

  it('does not redirect on 401 login credential failure', async () => {
    const { default: api } = await import('../services/api');

    const responseErrorHandler = api.interceptors.response.handlers[0].rejected;
    const loginError401 = {
      config: { url: '/auth/login' },
      response: { status: 401, data: { message: 'Invalid credentials' } },
    };

    await expect(responseErrorHandler(loginError401)).rejects.toEqual(loginError401);
    expect(window.location.href).toBe('');
  });

  it('passes through 403 Forbidden and 500 Server Errors without clearing session', async () => {
    localStorage.setItem('zencity_token', 'valid-officer-token');
    const { default: api } = await import('../services/api');

    const responseErrorHandler = api.interceptors.response.handlers[0].rejected;

    const error403 = {
      config: { url: '/admin/users' },
      response: { status: 403, data: { message: 'Access denied: Required role ADMIN' } },
    };
    await expect(responseErrorHandler(error403)).rejects.toEqual(error403);
    expect(localStorage.getItem('zencity_token')).toBe('valid-officer-token');

    const error500 = {
      config: { url: '/analytics/summary' },
      response: { status: 500, data: { message: 'Database connection failed' } },
    };
    await expect(responseErrorHandler(error500)).rejects.toEqual(error500);
    expect(localStorage.getItem('zencity_token')).toBe('valid-officer-token');
  });
});
