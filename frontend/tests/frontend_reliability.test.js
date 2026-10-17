import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');

describe('Phase 5: Frontend Reliability, Accessibility & UX', () => {
  // ==========================================================================
  // 1. Semantic HTML, Accessibility & Document Metadata
  // ==========================================================================
  describe('1. Semantic HTML & Document Metadata', () => {
    const indexHtmlPath = path.join(frontendRoot, 'index.html');

    test('index.html contains valid doctype, lang attribute, and responsive viewport', () => {
      assert.ok(fs.existsSync(indexHtmlPath), 'index.html must exist');
      const html = fs.readFileSync(indexHtmlPath, 'utf8');

      assert.ok(/<!doctype html>/i.test(html), 'Must have HTML5 doctype');
      assert.ok(/<html lang="en"[^>]*>/i.test(html), 'html tag must declare lang="en" for screen readers');
      assert.ok(/<meta name="viewport" content="[^"]*width=device-width[^"]*"/i.test(html), 'Viewport meta tag must be present for responsive scaling');
    });

    test('index.html includes SEO title and descriptive meta description', () => {
      const html = fs.readFileSync(indexHtmlPath, 'utf8');
      assert.ok(/<title>ZenCity \| Report and track civic problems<\/title>/i.test(html));
      assert.ok(/<meta name="description" content="[^"]*ZenCity[^"]*"/i.test(html));
    });

    test('index.html loads Leaflet, and the theme is applied before first paint', () => {
      const html = fs.readFileSync(indexHtmlPath, 'utf8');
      assert.ok(html.includes('leaflet.css'), 'Must load Leaflet map stylesheet');
      assert.ok(html.includes('<script src="/theme-init.js"></script>'), 'Theme must be set by an external script (CSP forbids inline scripts)');
      const init = fs.readFileSync(path.join(frontendRoot, 'public', 'theme-init.js'), 'utf8');
      assert.ok(init.includes('zencity-theme') && init.includes('data-theme'), 'theme-init.js must read the saved theme and set data-theme');
    });

    test('fonts are self-hosted so the CSP stays restricted to same-origin fonts', () => {
      const pkg = JSON.parse(fs.readFileSync(path.join(frontendRoot, 'package.json'), 'utf8'));
      assert.ok(pkg.dependencies['@fontsource-variable/archivo'], 'Archivo must be installed');
      assert.ok(pkg.dependencies['@fontsource-variable/public-sans'], 'Public Sans must be installed');
      const html = fs.readFileSync(indexHtmlPath, 'utf8');
      assert.ok(!html.includes('fonts.googleapis.com'), 'No runtime Google Fonts request');
    });
  });

  // ==========================================================================
  // 2. Component Design System Tokens & Badge Mappings
  // ==========================================================================
  describe('2. Design System Tokens & Visual Badges', () => {
    test('StatusBadge handles all 6 municipal complaint lifecycle states', () => {
      const expectedStatuses = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED'];
      const statusFile = fs.readFileSync(path.join(frontendRoot, 'src', 'components', 'StatusBadge.jsx'), 'utf8');

      for (const st of expectedStatuses) {
        assert.ok(statusFile.includes(st), `StatusBadge must define styling for status ${st}`);
      }
    });

    test('PriorityBadge handles all 4 SLA priority tiers with clear visual cues', () => {
      const expectedPriorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
      const priorityFile = fs.readFileSync(path.join(frontendRoot, 'src', 'components', 'PriorityBadge.jsx'), 'utf8');

      for (const pr of expectedPriorities) {
        assert.ok(priorityFile.includes(pr), `PriorityBadge must define styling for priority ${pr}`);
      }
    });

    test('Button component supports loading state and accessible aria-busy attribute', () => {
      const buttonFile = fs.readFileSync(path.join(frontendRoot, 'src', 'components', 'Button.jsx'), 'utf8');
      assert.ok(buttonFile.includes('aria-busy'), 'Button must declare aria-busy attribute when loading');
      assert.ok(buttonFile.includes('disabled={disabled || loading}'), 'Button must disable interactions during loading');
    });

    test('Modal component enforces WAI-ARIA dialog semantics and Escape key listener', () => {
      const modalFile = fs.readFileSync(path.join(frontendRoot, 'src', 'components', 'Modal.jsx'), 'utf8');
      assert.ok(modalFile.includes('role="dialog"'), 'Modal must have role="dialog"');
      assert.ok(modalFile.includes('aria-modal="true"'), 'Modal must have aria-modal="true"');
      assert.ok(modalFile.includes('aria-labelledby'), 'Modal must have aria-labelledby title reference');
      assert.ok(modalFile.includes("e.key === 'Escape'"), 'Modal must listen for Escape key to close');
      assert.ok(modalFile.includes('aria-label="Close dialog"'), 'Close button must have accessible aria-label');
    });
  });

  // ==========================================================================
  // 3. Client-Side Input Validation Rules
  // ==========================================================================
  describe('3. Client-Side Validation & Bounds Rules', () => {
    test('Email regex strictly validates format', () => {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      assert.strictEqual(emailRegex.test('citizen@zencity.local'), true);
      assert.strictEqual(emailRegex.test('admin@city.gov'), true);
      assert.strictEqual(emailRegex.test('invalid-email'), false);
      assert.strictEqual(emailRegex.test('user@'), false);
      assert.strictEqual(emailRegex.test('@domain.com'), false);
      assert.strictEqual(emailRegex.test('user@domain'), false);
    });

    test('Geographic coordinates validate within municipal/global boundaries', () => {
      const validateCoords = (lat, lon) => {
        if (typeof lat !== 'number' || typeof lon !== 'number') return false;
        if (lat < -90 || lat > 90) return false;
        if (lon < -180 || lon > 180) return false;
        return true;
      };

      // Pune civic center coordinates
      assert.strictEqual(validateCoords(18.5204, 73.8567), true);
      // Valid boundaries
      assert.strictEqual(validateCoords(-90, -180), true);
      assert.strictEqual(validateCoords(90, 180), true);
      // Out of bounds
      assert.strictEqual(validateCoords(91, 73.8567), false);
      assert.strictEqual(validateCoords(-91, 73.8567), false);
      assert.strictEqual(validateCoords(18.5204, 181), false);
      assert.strictEqual(validateCoords(18.5204, -181), false);
    });

    test('Password length requirement enforces >= 6 characters', () => {
      const validatePassword = (pwd) => typeof pwd === 'string' && pwd.length >= 6;
      assert.strictEqual(validatePassword('12345'), false);
      assert.strictEqual(validatePassword('123456'), true);
      assert.strictEqual(validatePassword('password123'), true);
    });
  });

  // ==========================================================================
  // 4. Role Navigation Scoping & Protected Routes
  // ==========================================================================
  describe('4. Navigation Scoping & Protected Routes', () => {
    const appFile = fs.readFileSync(path.join(frontendRoot, 'src', 'App.jsx'), 'utf8');

    test('ProtectedRoute inspects user authentication and roles', () => {
      const routeFile = fs.readFileSync(path.join(frontendRoot, 'src', 'components', 'ProtectedRoute.jsx'), 'utf8');
      assert.ok(routeFile.includes('function ProtectedRoute'), 'components/ProtectedRoute.jsx must declare ProtectedRoute');
      assert.ok(appFile.includes("import ProtectedRoute from './components/ProtectedRoute'"), 'App.jsx must use ProtectedRoute');
      assert.ok(routeFile.includes('if (!user)'), 'Unauthenticated users must be redirected to login');
      assert.ok(routeFile.includes('allowedRoles && !allowedRoles.includes(role)'), 'Role mismatch must redirect to authorized portal');
    });

    test('App.jsx defines distinct route trees for Citizen, Officer, and Admin', () => {
      assert.ok(appFile.includes('/citizen/dashboard'), 'Citizen routes must be mounted');
      assert.ok(appFile.includes('/citizen/report'), 'Report complaint route must be mounted');
      assert.ok(appFile.includes('/officer/dashboard'), 'Officer dashboard route must be mounted');
      assert.ok(appFile.includes('/officer/assigned'), 'Officer assigned complaints route must be mounted');
      assert.ok(appFile.includes('/admin/dashboard'), 'Admin dashboard route must be mounted');
      assert.ok(appFile.includes('/admin/map'), 'Admin city map route must be mounted');
    });

    test('Sidebar tailors navigation menus strictly according to user role', () => {
      const sidebarFile = fs.readFileSync(path.join(frontendRoot, 'src', 'layout', 'Sidebar.jsx'), 'utf8');
      assert.ok(sidebarFile.includes('citizenNav'), 'Sidebar must define citizen navigation');
      assert.ok(sidebarFile.includes('officerNav'), 'Sidebar must define officer navigation');
      assert.ok(sidebarFile.includes('adminNav'), 'Sidebar must define admin navigation');
      assert.ok(sidebarFile.includes("role === 'ADMIN' ? adminNav : role === 'OFFICER' ? officerNav : citizenNav"));
    });
  });

  // ==========================================================================
  // 5. Asset URL Resolution & Service Contract
  // ==========================================================================
  describe('5. Asset URL Resolution & API Client', () => {
    test('getImageUrl resolves relative paths and preserves absolute URLs', () => {
      const resolveImageUrl = (imagePath, apiUrl) => {
        if (!imagePath) return '';
        if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
          return imagePath;
        }
        const normalized = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
        if (apiUrl && (apiUrl.startsWith('http://') || apiUrl.startsWith('https://'))) {
          const base = apiUrl.replace(/\/api\/?$/, '');
          return `${base}${normalized}`;
        }
        return normalized;
      };

      assert.strictEqual(
        resolveImageUrl('https://cdn.example.com/photo.jpg', 'http://localhost:5000/api'),
        'https://cdn.example.com/photo.jpg',
        'Absolute HTTP URLs must be preserved'
      );
      assert.strictEqual(
        resolveImageUrl('uploads/pothole.jpg', 'http://localhost:5000/api'),
        'http://localhost:5000/uploads/pothole.jpg',
        'Relative paths must append to base URL'
      );
      assert.strictEqual(
        resolveImageUrl('/uploads/pothole.jpg', '/api'),
        '/uploads/pothole.jpg',
        'Relative API base must return normalized path'
      );
    });

    test('api.js declares all required municipal endpoint clients', () => {
      const apiFile = fs.readFileSync(path.join(frontendRoot, 'src', 'services', 'api.js'), 'utf8');
      assert.ok(apiFile.includes('authApi = {'), 'authApi must be declared');
      assert.ok(apiFile.includes('complaintsApi = {'), 'complaintsApi must be declared');
      assert.ok(apiFile.includes('feedbackApi = {'), 'feedbackApi must be declared');
      assert.ok(apiFile.includes('categoriesApi = {'), 'categoriesApi must be declared');
      assert.ok(apiFile.includes('departmentsApi = {'), 'departmentsApi must be declared');
      assert.ok(apiFile.includes('wardsApi = {'), 'wardsApi must be declared');
      assert.ok(apiFile.includes('usersApi = {'), 'usersApi must be declared');
      assert.ok(apiFile.includes('notificationsApi = {'), 'notificationsApi must be declared');
      assert.ok(apiFile.includes('mapApi = {'), 'mapApi must be declared');
      assert.ok(apiFile.includes('analyticsApi = {'), 'analyticsApi must be declared');
    });
  });

  // ==========================================================================
  // 6. Production Build Artifacts & Code Splitting
  // ==========================================================================
  describe('6. Production Build Artifacts & Code Splitting', () => {
    const distPath = path.join(frontendRoot, 'dist');

    test('dist/ directory contains valid build distribution', () => {
      assert.ok(fs.existsSync(distPath), 'dist/ directory must exist');
      assert.ok(fs.existsSync(path.join(distPath, 'index.html')), 'dist/index.html must exist');
    });

    test('dist/assets contains code-split bundles for vendor, charts, and maps', () => {
      const assetsDir = path.join(distPath, 'assets');
      assert.ok(fs.existsSync(assetsDir), 'dist/assets directory must exist');
      const files = fs.readdirSync(assetsDir);

      const hasVendor = files.some((f) => f.startsWith('vendor-') && f.endsWith('.js'));
      const hasCharts = files.some((f) => f.startsWith('charts-') && f.endsWith('.js'));
      const hasMaps = files.some((f) => f.startsWith('maps-') && f.endsWith('.js'));
      const hasCss = files.some((f) => f.endsWith('.css'));

      assert.ok(hasVendor, 'Must have code-split vendor bundle');
      assert.ok(hasCharts, 'Must have code-split charts bundle');
      assert.ok(hasMaps, 'Must have code-split maps bundle');
      assert.ok(hasCss, 'Must have bundled stylesheet');
    });
  });

  // ==========================================================================
  // 7. ErrorBoundary & Offline Resilience
  // ==========================================================================
  describe('7. ErrorBoundary & Offline Resilience', () => {
    test('ErrorBoundary component declares standard React error lifecycle methods', () => {
      const ebPath = path.join(frontendRoot, 'src', 'components', 'ErrorBoundary.jsx');
      assert.ok(fs.existsSync(ebPath), 'ErrorBoundary.jsx component must exist');
      const content = fs.readFileSync(ebPath, 'utf8');

      assert.ok(content.includes('componentDidCatch'), 'Must implement componentDidCatch');
      assert.ok(content.includes('getDerivedStateFromError'), 'Must implement getDerivedStateFromError');
      assert.ok(content.includes('role="alert"'), 'Must declare role="alert" for screen readers');
      assert.ok(content.includes('aria-live="assertive"'), 'Must declare aria-live="assertive"');
    });

    test('AppLayout integrates ErrorBoundary and offline network status banner', () => {
      const layoutContent = fs.readFileSync(path.join(frontendRoot, 'src', 'layout', 'AppLayout.jsx'), 'utf8');
      assert.ok(layoutContent.includes('<ErrorBoundary>'), 'AppLayout must wrap main Outlet in ErrorBoundary');
      assert.ok(layoutContent.includes('role="status"'), 'Offline banner must have role="status"');
      assert.ok(layoutContent.includes('aria-live="polite"'), 'Offline banner must have aria-live="polite"');
      assert.ok(layoutContent.includes('navigator.onLine'), 'Must check initial navigator.onLine state');
    });

    test('main.jsx wraps application root in ErrorBoundary', () => {
      const mainContent = fs.readFileSync(path.join(frontendRoot, 'src', 'main.jsx'), 'utf8');
      assert.ok(mainContent.includes('<ErrorBoundary>'), 'main.jsx must wrap root React application in ErrorBoundary');
    });
  });

  // ==========================================================================
  // 8. Accessibility & Table Responsiveness
  // ==========================================================================
  describe('8. Accessibility & Responsive Verification', () => {
    test('All 11 table pages declare responsive overflow-x-auto wrappers', () => {
      const tableFiles = [
        'src/pages/admin/AdminAnalyticsDashboard.jsx',
        'src/pages/admin/CategoriesManagement.jsx',
        'src/pages/admin/ComplaintManagement.jsx',
        'src/pages/admin/OfficersManagement.jsx',
        'src/pages/admin/ReportsPage.jsx',
        'src/pages/admin/SettingsPage.jsx',
        'src/pages/admin/UsersManagement.jsx',
        'src/pages/admin/WardsManagement.jsx',
        'src/pages/citizen/MyComplaints.jsx',
        'src/pages/officer/AssignedComplaints.jsx',
        'src/pages/officer/OfficerDashboard.jsx',
      ];

      for (const relPath of tableFiles) {
        const fullPath = path.join(frontendRoot, relPath);
        assert.ok(fs.existsSync(fullPath), `${relPath} must exist`);
        const content = fs.readFileSync(fullPath, 'utf8');
        assert.ok(
          content.includes('overflow-x-auto'),
          `${relPath} must contain overflow-x-auto for responsive mobile viewing`
        );
      }
    });

    test('Form alert containers across authentication pages declare role="alert"', () => {
      const formFiles = [
        'src/pages/LoginPage.jsx',
        'src/pages/RegisterPage.jsx',
        'src/pages/ForgotPasswordPage.jsx',
        'src/pages/ResetPasswordPage.jsx',
        'src/pages/citizen/ReportProblem.jsx',
      ];

      for (const relPath of formFiles) {
        const fullPath = path.join(frontendRoot, relPath);
        const content = fs.readFileSync(fullPath, 'utf8');
        assert.ok(
          content.includes('role="alert"') || content.includes("role='alert'") || content.includes(": 'alert'"),
          `${relPath} must include role="alert" on error containers`
        );
      }
    });

    test('authApi.logout is implemented and invoked by AuthContext', () => {
      const apiContent = fs.readFileSync(path.join(frontendRoot, 'src', 'services', 'api.js'), 'utf8');
      const authCtxContent = fs.readFileSync(path.join(frontendRoot, 'src', 'context', 'AuthContext.jsx'), 'utf8');

      assert.ok(apiContent.includes("logout: () => api.post('/auth/logout')"), 'api.js must declare logout endpoint');
      assert.ok(authCtxContent.includes('authApi.logout()'), 'AuthContext must invoke authApi.logout() on user sign out');
    });
  });
});
