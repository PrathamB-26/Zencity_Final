import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor injecting JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('zencity_token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor handling 401s (excluding login attempts)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isLoginRequest = error.config?.url?.includes('/auth/login');
    if (error.response && error.response.status === 401 && !isLoginRequest) {
      // Clear token if expired or unauthorized session
      if (localStorage.getItem('zencity_token')) {
        localStorage.removeItem('zencity_token');
        localStorage.removeItem('zencity_user');
        // Avoid a reload loop when the 401 comes from a request made on the login page itself
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }
    }
    if (error.response && error.response.status === 429) {
      // Surface a readable message instead of a bare "Request failed with status code 429"
      const retryAfter = error.response.headers?.['retry-after'];
      error.userMessage = error.response.data?.message
        || (retryAfter
          ? `Too many requests. Please try again in ${retryAfter} seconds.`
          : 'Too many requests. Please wait a moment and try again.');
    } else if (!error.response) {
      if (error.code === 'ECONNABORTED') {
        error.userMessage = 'Request timed out. Please check your connection and try again.';
      } else {
        error.userMessage = 'Network connection lost. Please check your internet connection.';
      }
    } else if (error.response.status >= 500) {
      error.userMessage = error.response.data?.message || 'Municipal server error. Please try again shortly.';
    }
    return Promise.reject(error);
  }
);

/**
 * Resolves full URL for uploaded media assets across environments
 */
export const getImageUrl = (imagePath) => {
  if (!imagePath) return '';
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  const normalized = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl && (apiUrl.startsWith('http://') || apiUrl.startsWith('https://'))) {
    const base = apiUrl.replace(/\/api\/?$/, '');
    return `${base}${normalized}`;
  }
  return normalized;
};

export const authApi = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (data) => api.post('/auth/register', data),
  getMe: () => api.get('/auth/me'),
  updateMe: (payload) => api.patch('/auth/me', payload),
  changePassword: (payload) => api.post('/auth/change-password', payload),
  logout: () => api.post('/auth/logout'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (payload) => api.post('/auth/reset-password', payload),
};

export const complaintsApi = {
  create: (formData) => api.post('/complaints', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  list: (params) => api.get('/complaints', { params }),
  getById: (id) => api.get(`/complaints/${id}`),
  getPublicDocket: (id) => api.get(`/complaints/public/${id}`),
  updateStatus: (id, payload) => api.patch(`/complaints/${id}/status`, payload),
  assign: (id, payload) => api.patch(`/complaints/${id}/assign`, payload),
  dispute: (id, payload) => api.post(`/complaints/${id}/dispute`, payload),
  update: (id, formData) => api.patch(`/complaints/${id}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  withdraw: (id) => api.post(`/complaints/${id}/withdraw`),
};

export const feedbackApi = {
  create: (payload) => api.post('/feedback', payload),
};

export const categoriesApi = {
  list: () => api.get('/categories'),
  create: (payload) => api.post('/categories', payload),
  update: (id, payload) => api.patch(`/categories/${id}`, payload),
  toggleStatus: (id) => api.patch(`/categories/${id}/status`),
};

export const departmentsApi = {
  list: () => api.get('/departments'),
  create: (payload) => api.post('/departments', payload),
};

export const wardsApi = {
  list: () => api.get('/wards'),
  create: (payload) => api.post('/wards', payload),
};

export const usersApi = {
  list: (params) => api.get('/users', { params }),
  listOfficers: (params) => api.get('/users/officers', { params }),
  updateStatus: (id, payload) => api.patch(`/users/${id}`, payload),
};

export const notificationsApi = {
  list: () => api.get('/notifications'),
  markRead: (id) => api.patch(id ? `/notifications/${id}/read` : '/notifications/read'),
  getUnreadCount: () => api.get('/notifications/unread-count'),
};

export const mapApi = {
  getComplaints: (params) => api.get('/map/complaints', { params }),
};

export const analyticsApi = {
  getSummary: () => api.get('/analytics/summary'),
  getFull: () => api.get('/analytics/full'),
  getDbViews: () => api.get('/analytics/db-views'),
  refresh: () => api.post('/analytics/refresh'),
  // CSV of all complaints; optional { from, to } as YYYY-MM-DD
  exportData: (params) => api.get('/analytics/export', { params, responseType: 'blob' }),
  // Charts require authentication, so they are fetched as a blob with the Authorization
  // header (never with the JWT in the URL) and shown through an object URL.
  getChartBlob: (chartName) =>
    api.get(`/analytics/charts/${encodeURIComponent(chartName)}`, { responseType: 'blob' }),
};

export default api;
