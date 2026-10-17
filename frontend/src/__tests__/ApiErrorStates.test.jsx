import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('API Interceptor Error States', () => {
  let originalLocation;

  beforeEach(() => {
    localStorage.clear();
    originalLocation = window.location;
    delete window.location;
    window.location = { href: '', pathname: '/citizen/dashboard' };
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

  it('clears the session but does not reload when a 401 arrives on the login page', async () => {
    localStorage.setItem('zencity_token', 'expired-token');
    window.location = { href: '', pathname: '/login' };
    const { default: api } = await import('../services/api');

    const responseErrorHandler = api.interceptors.response.handlers[0].rejected;
    const error401 = {
      config: { url: '/auth/me' },
      response: { status: 401, data: { message: 'Invalid or expired session' } },
    };

    await expect(responseErrorHandler(error401)).rejects.toEqual(error401);
    expect(localStorage.getItem('zencity_token')).toBeNull();
    expect(window.location.href).toBe('');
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
    expect(error500.userMessage).toBe('Database connection failed');
  });

  it('populates userMessage on rate limits, timeouts, and network disconnects', async () => {
    const { default: api } = await import('../services/api');
    const responseErrorHandler = api.interceptors.response.handlers[0].rejected;

    const rateLimitError = {
      config: { url: '/complaints' },
      response: { status: 429, headers: { 'retry-after': '30' }, data: {} },
    };
    await expect(responseErrorHandler(rateLimitError)).rejects.toEqual(rateLimitError);
    expect(rateLimitError.userMessage).toContain('Too many requests. Please try again in 30 seconds.');

    const timeoutError = {
      config: { url: '/analytics/full' },
      code: 'ECONNABORTED',
    };
    await expect(responseErrorHandler(timeoutError)).rejects.toEqual(timeoutError);
    expect(timeoutError.userMessage).toContain('Request timed out');

    const networkError = {
      config: { url: '/complaints' },
    };
    await expect(responseErrorHandler(networkError)).rejects.toEqual(networkError);
    expect(networkError.userMessage).toContain('Network connection lost');
  });
});
