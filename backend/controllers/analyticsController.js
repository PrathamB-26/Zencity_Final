const fs = require('fs');
const path = require('path');
const db = require('../config/db');

const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://127.0.0.1:8000';
const BASE_DIR = path.join(__dirname, '..', '..', 'data_visualization');
const CHARTS_DIR = path.join(BASE_DIR, 'charts');
const JSON_PATH = path.join(BASE_DIR, 'dashboard_data', 'analytics_output.json');

// High-performance in-memory analytics cache with mtime invalidation
let inMemoryAnalyticsCache = null;
let lastCacheMtime = 0;

function invalidateAnalyticsCache() {
  inMemoryAnalyticsCache = null;
  lastCacheMtime = 0;
}

exports.invalidateAnalyticsCache = invalidateAnalyticsCache;

function getLocalAnalyticsJson() {
  if (!fs.existsSync(JSON_PATH)) {
    inMemoryAnalyticsCache = null;
    return null;
  }
  try {
    const stats = fs.statSync(JSON_PATH);
    if (inMemoryAnalyticsCache && stats.mtimeMs === lastCacheMtime) {
      return inMemoryAnalyticsCache;
    }
    const raw = fs.readFileSync(JSON_PATH, 'utf8');
    inMemoryAnalyticsCache = JSON.parse(raw);
    lastCacheMtime = stats.mtimeMs;
    return inMemoryAnalyticsCache;
  } catch (err) {
    return inMemoryAnalyticsCache;
  }
}

let pythonServiceLastFailed = 0;
const PYTHON_CIRCUIT_COOLDOWN_MS = 5000;

const WEAK_INTERNAL_KEYS = new Set([
  'zencity-internal-service-secret',
  'replace_with_secure_internal_service_key',
  'changeme',
  'secret',
  'password',
  '1234567890123456',
]);

function getInternalServiceKey() {
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (process.env.NODE_ENV === 'production') {
    if (!key || WEAK_INTERNAL_KEYS.has(key) || key.length < 16) {
      throw new Error(
        'FATAL SECURITY CONFIGURATION: In production mode, INTERNAL_SERVICE_KEY must be set to a secure string of at least 16 characters and cannot be a default placeholder.'
      );
    }
    return key;
  }
  return key || 'zencity-internal-service-secret';
}

exports.getInternalServiceKey = getInternalServiceKey;

exports.getSummary = async (req, res) => {
  try {
    const isCircuitOpen = Date.now() - pythonServiceLastFailed < PYTHON_CIRCUIT_COOLDOWN_MS;
    if (!isCircuitOpen) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 2000);
        const internalToken = getInternalServiceKey();
        const response = await fetch(`${PYTHON_API_URL}/api/analytics/summary`, {
          headers: { 'X-Internal-Token': internalToken },
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (!response.ok) {
          throw new Error(`Python summary API responded with HTTP ${response.status}`);
        }
        const data = await response.json();
        pythonServiceLastFailed = 0;
        return res.json({ success: true, ...data, source: 'python_fastapi' });
      } catch (apiErr) {
        pythonServiceLastFailed = Date.now();
      }
    }

    // Fallback to local generated in-memory JSON cache
    const cached = getLocalAnalyticsJson();
    if (cached) {
      res.setHeader('X-ZenCity-Analytics-Degraded', 'true');
      return res.json({
        success: true,
        degraded: true,
        generated_at: cached.generated_at,
        kpis: cached.kpis,
        source: 'cached_python_json',
      });
    }
    return res.status(503).json({
      success: false,
      message: 'Analytics data is generating. Please run main.py or start FastAPI.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to retrieve analytics summary.' });
  }
};

exports.getFullAnalytics = async (req, res) => {
  try {
    const isCircuitOpen = Date.now() - pythonServiceLastFailed < PYTHON_CIRCUIT_COOLDOWN_MS;
    if (!isCircuitOpen) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const internalToken = getInternalServiceKey();
        const response = await fetch(`${PYTHON_API_URL}/api/analytics/full`, {
          headers: { 'X-Internal-Token': internalToken },
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (!response.ok) {
          throw new Error(`Python API responded with HTTP ${response.status}`);
        }
        const data = await response.json();
        pythonServiceLastFailed = 0;
        return res.json({ success: true, data, source: 'python_fastapi' });
      } catch (apiErr) {
        pythonServiceLastFailed = Date.now();
      }
    }

    const cached = getLocalAnalyticsJson();
    if (cached) {
      res.setHeader('X-ZenCity-Analytics-Degraded', 'true');
      return res.json({ success: true, degraded: true, data: cached, source: 'cached_python_json' });
    }
    res.status(503).json({ success: false, message: 'Analytics data not found. Run python main.py to generate.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to retrieve analytics data.' });
  }
};

const ALLOWED_CHARTS = new Set([
  'complaint_status.png',
  'complaints_by_category.png',
  'complaints_by_ward.png',
  'complaints_over_time.png',
  'complaints_vs_resolution.png',
  'department_performance.png',
  'resolution_time.png',
  'ward_category_heatmap.png',
]);

exports.getChartImage = async (req, res) => {
  const chartName = path.basename(req.params.name);
  if (!ALLOWED_CHARTS.has(chartName)) {
    return res.status(400).json({ success: false, message: 'Invalid or unauthorized chart identifier.' });
  }

  const filePath = path.resolve(CHARTS_DIR, chartName);
  if (!filePath.startsWith(path.resolve(CHARTS_DIR))) {
    return res.status(403).json({ success: false, message: 'Access denied.' });
  }

  if (fs.existsSync(filePath)) {
    res.setHeader('Content-Type', 'image/png');
    // Admin-only data: browsers may cache it, shared proxies must not
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.sendFile(filePath);
  }

  // Fallback: proxy from downstream Python analytics microservice
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const internalToken = getInternalServiceKey();
    const response = await fetch(`${PYTHON_API_URL}/charts/${chartName}`, {
      headers: { 'X-Internal-Token': internalToken },
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!response.ok) {
      throw new Error(`Chart fetch failed with HTTP ${response.status}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    return res.status(404).json({ success: false, message: `Chart image '${chartName}' not found.` });
  }
};


let isRefreshing = false;

// Refresh is delegated to the analytics service, which owns the pipeline and its files.
// When the service is down the admin gets a clear 503 instead of a local Python run.
exports.refreshAnalytics = async (req, res) => {
  if (isRefreshing) {
    return res.status(429).json({
      success: false,
      message: 'Analytics pipeline refresh is currently in progress. Please wait a moment.',
    });
  }

  isRefreshing = true;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    const response = await fetch(`${PYTHON_API_URL}/api/analytics/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': getInternalServiceKey(),
      },
      body: JSON.stringify({}),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    // The service runs one generation at a time (its 30-minute job may be mid-run)
    if (response.status === 409) {
      return res.status(409).json({
        success: false,
        message: 'Analytics are already being regenerated. Try again in a minute.',
      });
    }
    if (!response.ok) {
      throw new Error(`Python refresh API responded with HTTP ${response.status}`);
    }
    const data = await response.json();
    invalidateAnalyticsCache();
    pythonServiceLastFailed = 0;
    return res.json({ success: true, message: 'Analytics refreshed via Python service.', data });
  } catch (err) {
    pythonServiceLastFailed = Date.now();
    console.error('Analytics refresh failed:', err.message);
    return res.status(503).json({
      success: false,
      message: 'The analytics service is unavailable, so the refresh could not run. Try again once it is back.',
    });
  } finally {
    isRefreshing = false;
  }
};

exports.getDatabaseViewStats = async (req, res) => {
  try {
    const [deptPerf, wardSum, monthlyStats, overdueRes] = await Promise.all([
      db.query('SELECT * FROM department_performance;'),
      db.query('SELECT * FROM ward_complaint_summary LIMIT 15;'),
      db.query('SELECT * FROM monthly_complaint_statistics;'),
      db.query('SELECT COUNT(*) AS overdue_count FROM overdue_complaints;'),
    ]);

    return res.json({
      success: true,
      source: 'postgresql_views',
      department_performance: deptPerf.rows,
      ward_summary: wardSum.rows,
      monthly_statistics: monthlyStats.rows,
      overdue_count: parseInt(overdueRes.rows[0]?.overdue_count || 0, 10),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to query database views.' });
  }
};

function getDownstreamStatus() {
  const isCircuitOpen = Date.now() - pythonServiceLastFailed < PYTHON_CIRCUIT_COOLDOWN_MS;
  return {
    analytics_service_url: PYTHON_API_URL,
    circuit_breaker: isCircuitOpen ? 'OPEN' : 'CLOSED',
    cache_loaded: !!inMemoryAnalyticsCache,
  };
}

// Neutralize spreadsheet formula injection: a text cell starting with = + - @ (or tab/CR)
// is executed as a formula by Excel/Sheets, so prefix it with an apostrophe.
function neutralizeFormula(val) {
  const str = String(val);
  return typeof val === 'string' && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

function escapeCsv(val) {
  if (val === null || val === undefined) return '';
  const str = neutralizeFormula(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

exports.exportData = async (req, res) => {
  try {
    const { format = 'csv', from, to } = req.query;

    if (format.toLowerCase() !== 'csv') {
      return res.status(400).json({
        success: false,
        message: 'Invalid export format. Only "csv" format is currently supported.',
      });
    }

    const conditions = [];
    const params = [];

    // Optional date range validation (YYYY-MM-DD)
    const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
    if (from) {
      if (!DATE_REGEX.test(from) || isNaN(Date.parse(from))) {
        return res.status(400).json({ success: false, message: 'Invalid "from" date. Must be YYYY-MM-DD.' });
      }
      params.push(from);
      conditions.push(`c.created_at >= $${params.length}::date`);
    }

    if (to) {
      if (!DATE_REGEX.test(to) || isNaN(Date.parse(to))) {
        return res.status(400).json({ success: false, message: 'Invalid "to" date. Must be YYYY-MM-DD.' });
      }
      params.push(to);
      conditions.push(`c.created_at < ($${params.length}::date + INTERVAL '1 day')`);
    }

    const dateStr = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="zencity_complaints_${dateStr}.csv"`);
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('Cache-Control', 'no-cache');

    const header = [
      'complaint_id', 'title', 'status', 'priority', 'category', 'ward', 'department',
      'citizen_name', 'officer_name', 'created_at', 'due_date', 'resolved_at',
      'resolution_days', 'citizen_rating', 'description',
    ];
    // BOM so Excel opens the UTF-8 file correctly, followed by CSV header row
    res.write('\uFEFF' + header.join(',') + '\r\n');

    const isoOrBlank = (d) => (d ? new Date(d).toISOString() : '');
    const BATCH_SIZE = 500;
    let lastId = 0;

    let client = null;
    let isClosed = false;
    const cleanup = () => {
      isClosed = true;
      if (client) {
        try { client.release(); } catch (_) { /* ignore release failure on client disconnect */ }
        client = null;
      }
    };
    req.on('close', cleanup);

    try {
      client = await db.getClient();
      while (!isClosed) {
        const batchConditions = [...conditions];
        const batchParams = [...params];
        batchParams.push(lastId);
        batchConditions.push(`c.complaint_id > $${batchParams.length}`);
        batchParams.push(BATCH_SIZE);
        const limitParam = `$${batchParams.length}`;

        const whereClause = `WHERE ${batchConditions.join(' AND ')}`;
        const sql = `
          SELECT
            c.complaint_id,
            c.title,
            c.status,
            c.priority,
            cat.category_name AS category,
            w.ward_name AS ward,
            COALESCE(d.department_name, 'Unassigned') AS department,
            u.name AS citizen_name,
            COALESCE(off.name, 'Unassigned') AS officer_name,
            c.created_at,
            c.due_date,
            c.resolved_at,
            CASE
              WHEN c.resolved_at IS NOT NULL
              THEN ROUND(EXTRACT(EPOCH FROM (c.resolved_at - c.created_at)) / 86400.0, 2)
              ELSE NULL
            END AS resolution_days,
            f.rating AS citizen_rating,
            c.description
          FROM complaints c
          JOIN users u ON c.user_id = u.user_id
          JOIN categories cat ON c.category_id = cat.category_id
          JOIN wards w ON c.ward_id = w.ward_id
          LEFT JOIN departments d ON c.department_id = d.department_id
          LEFT JOIN users off ON c.assigned_officer_id = off.user_id
          LEFT JOIN feedback f ON c.complaint_id = f.complaint_id
          ${whereClause}
          ORDER BY c.complaint_id ASC
          LIMIT ${limitParam};
        `;

        const result = await client.query(sql, batchParams);
        if (result.rows.length === 0 || isClosed) {
          break;
        }

        let chunk = '';
        for (const r of result.rows) {
          chunk += [
            r.complaint_id,
            escapeCsv(r.title),
            r.status,
            r.priority,
            escapeCsv(r.category),
            escapeCsv(r.ward),
            escapeCsv(r.department),
            escapeCsv(r.citizen_name),
            escapeCsv(r.officer_name),
            isoOrBlank(r.created_at),
            isoOrBlank(r.due_date),
            isoOrBlank(r.resolved_at),
            r.resolution_days ?? '',
            r.citizen_rating ?? '',
            escapeCsv(r.description),
          ].join(',') + '\r\n';
        }

        const canContinue = res.write(chunk);
        if (!canContinue && !isClosed) {
          await new Promise((resolve) => res.once('drain', resolve));
        }

        lastId = result.rows[result.rows.length - 1].complaint_id;
        if (result.rows.length < BATCH_SIZE) {
          break;
        }
      }

      if (!isClosed) {
        res.end();
      }
    } finally {
      req.off('close', cleanup);
      cleanup();
    }
  } catch (err) {
    if (!res.headersSent) {
      console.error('Export CSV error:', err);
      res.status(500).json({ success: false, message: 'Failed to generate complaints data export.' });
    } else {
      console.error('Export CSV stream error:', err);
      res.destroy(err);
    }
  }
};

exports.exportComplaintsCSV = exports.exportData;
exports.getDownstreamStatus = getDownstreamStatus;

