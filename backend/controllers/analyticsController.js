const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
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
    res.setHeader('Cache-Control', 'public, max-age=300');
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
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    return res.status(404).json({ success: false, message: `Chart image '${chartName}' not found.` });
  }
};


let isRefreshing = false;

function getPythonCommand() {
  if (process.env.PYTHON_CMD) return process.env.PYTHON_CMD;
  const venvPythonWin = path.join(BASE_DIR, '.venv', 'Scripts', 'python.exe');
  const venvPythonUnix = path.join(BASE_DIR, '.venv', 'bin', 'python');
  if (fs.existsSync(venvPythonWin)) return venvPythonWin;
  if (fs.existsSync(venvPythonUnix)) return venvPythonUnix;
  return 'python';
}

exports.refreshAnalytics = async (req, res) => {
  if (isRefreshing) {
    return res.status(429).json({
      success: false,
      message: 'Analytics pipeline refresh is currently in progress. Please wait a moment.',
    });
  }

  isRefreshing = true;
  try {
    const internalToken = getInternalServiceKey();

    // Attempt Python API trigger first
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(`${PYTHON_API_URL}/api/analytics/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Token': internalToken,
        },
        body: JSON.stringify({}),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!response.ok) {
        throw new Error(`Python refresh API responded with HTTP ${response.status}`);
      }
      const data = await response.json();
      invalidateAnalyticsCache();
      isRefreshing = false;
      return res.json({ success: true, message: 'Analytics refreshed via Python service.', data });
    } catch (e) {
      // Fallback: execute main.py via child_process
      const scriptPath = path.join(BASE_DIR, 'main.py');
      const pythonCmd = getPythonCommand();
      execFile(pythonCmd, [scriptPath], { cwd: BASE_DIR }, (error, stdout, stderr) => {
        isRefreshing = false;
        if (error) {
          console.error('Refresh script error:', error);
          const isProduction = process.env.NODE_ENV === 'production';
          const errMsg = isProduction ? 'Internal analytics execution error.' : (stderr || error.message);
          return res.status(500).json({ success: false, message: 'Error executing Python analytics refresh.', error: errMsg });
        }
        invalidateAnalyticsCache();
        const updated = getLocalAnalyticsJson();
        return res.json({
          success: true,
          message: 'Analytics pipeline successfully re-executed from PostgreSQL data.',
          generated_at: updated ? updated.generated_at : new Date().toISOString(),
          kpis: updated ? updated.kpis : null,
        });
      });
    }
  } catch (err) {
    isRefreshing = false;
    res.status(500).json({ success: false, message: 'Failed to trigger analytics refresh.' });
  }
};

exports.getDatabaseViewStats = async (req, res) => {
  try {
    if (db.isPostgresAvailable()) {
      const [deptPerf, wardSum, monthlyStats, overdueRes] = await Promise.all([
        db.query('SELECT * FROM department_performance;'),
        db.query('SELECT * FROM ward_complaint_summary LIMIT 15;'),
        db.query('SELECT * FROM monthly_complaint_statistics;'),
        db.query('SELECT COUNT(*) AS overdue_count FROM overdue_complaints;').catch(() => ({ rows: [{ overdue_count: 0 }] })),
      ]);

      const overdueCount = parseInt(overdueRes.rows[0]?.overdue_count || 0, 10);

      return res.json({
        success: true,
        source: 'postgresql_views',
        department_performance: deptPerf.rows,
        ward_summary: wardSum.rows,
        monthly_statistics: monthlyStats.rows,
        overdue_count: overdueCount,
      });
    } else {
      const cached = getLocalAnalyticsJson();
      const mDb = db.getMemoryDb();
      const overdueFallback = mDb ? mDb.complaints.filter((c) => {
        const isClosed = ['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status);
        return !isClosed && c.due_date && new Date(c.due_date) < new Date();
      }).length : 0;

      return res.json({
        success: true,
        source: 'cached_python_json',
        department_performance: cached?.department_statistics?.department_breakdown || [],
        ward_summary: cached?.ward_statistics?.ward_breakdown || [],
        monthly_statistics: cached?.time_statistics?.monthly_series || [],
        overdue_count: overdueFallback,
      });
    }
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

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let rows = [];

    if (db.isPostgresAvailable()) {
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
          c.resolved_at,
          CASE 
            WHEN c.resolved_at IS NOT NULL 
            THEN ROUND(EXTRACT(EPOCH FROM (c.resolved_at - c.created_at)) / 86400.0, 2)
            ELSE NULL 
          END AS resolution_days
        FROM complaints c
        JOIN users u ON c.user_id = u.user_id
        JOIN categories cat ON c.category_id = cat.category_id
        JOIN wards w ON c.ward_id = w.ward_id
        LEFT JOIN departments d ON c.department_id = d.department_id
        LEFT JOIN users off ON c.assigned_officer_id = off.user_id
        ${whereClause}
        ORDER BY c.created_at DESC;
      `;
      const result = await db.query(sql, params);
      rows = result.rows;
    } else {
      const mDb = db.getMemoryDb();
      let list = mDb.complaints.slice();

      if (from) {
        const fromDate = new Date(`${from}T00:00:00Z`);
        list = list.filter((c) => new Date(c.created_at) >= fromDate);
      }
      if (to) {
        const toDate = new Date(`${to}T23:59:59.999Z`);
        list = list.filter((c) => new Date(c.created_at) <= toDate);
      }

      list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      rows = list.map((c) => {
        const u = mDb.users.find((x) => x.user_id === c.user_id);
        const cat = mDb.categories.find((x) => x.category_id === c.category_id);
        const w = mDb.wards.find((x) => x.ward_id === c.ward_id);
        const d = mDb.departments.find((x) => x.department_id === c.department_id);
        const off = mDb.users.find((x) => x.user_id === c.assigned_officer_id);

        let resDays = null;
        if (c.resolved_at) {
          resDays = Math.round(((new Date(c.resolved_at) - new Date(c.created_at)) / 86400000) * 100) / 100;
        }

        return {
          complaint_id: c.complaint_id,
          title: c.title,
          status: c.status,
          priority: c.priority,
          category: cat ? cat.category_name : 'Unknown',
          ward: w ? w.ward_name : 'Unknown',
          department: d ? d.department_name : 'Unassigned',
          citizen_name: u ? u.name : 'Citizen',
          officer_name: off ? off.name : 'Unassigned',
          created_at: c.created_at,
          resolved_at: c.resolved_at,
          resolution_days: resDays,
        };
      });
    }

    const header = [
      'complaint_id',
      'title',
      'status',
      'priority',
      'category',
      'ward',
      'department',
      'citizen_name',
      'officer_name',
      'created_at',
      'resolved_at',
      'resolution_days',
    ];

    const csvLines = [header.join(',')];

    for (const r of rows) {
      csvLines.push([
        r.complaint_id,
        escapeCsv(r.title),
        r.status,
        r.priority,
        escapeCsv(r.category),
        escapeCsv(r.ward),
        escapeCsv(r.department),
        escapeCsv(r.citizen_name),
        escapeCsv(r.officer_name),
        r.created_at ? new Date(r.created_at).toISOString() : '',
        r.resolved_at ? new Date(r.resolved_at).toISOString() : '',
        r.resolution_days !== null && r.resolution_days !== undefined ? r.resolution_days : '',
      ].join(','));
    }

    const dateStr = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="zencity_complaints_${dateStr}.csv"`);
    return res.status(200).send(csvLines.join('\n'));
  } catch (err) {
    console.error('Export CSV error:', err);
    res.status(500).json({ success: false, message: 'Failed to generate complaints data export.' });
  }
};

exports.exportComplaintsCSV = async (req, res) => {
  try {
    if (!db.isPostgresAvailable()) {
      return res.status(503).json({ success: false, message: 'CSV export requires a live database connection.' });
    }

    const sql = `
      SELECT
        c.complaint_id AS "ID",
        c.title AS "Title",
        c.status AS "Status",
        c.priority AS "Priority",
        cat.category_name AS "Category",
        d.department_name AS "Department",
        w.ward_name AS "Ward",
        u.name AS "Citizen",
        off.name AS "Assigned Officer",
        TO_CHAR(c.created_at, 'YYYY-MM-DD HH24:MI') AS "Submitted At",
        TO_CHAR(c.due_date, 'YYYY-MM-DD HH24:MI') AS "Due Date",
        TO_CHAR(c.resolved_at, 'YYYY-MM-DD HH24:MI') AS "Resolved At",
        f.rating AS "Citizen Rating",
        c.description AS "Description"
      FROM complaints c
      JOIN categories cat ON c.category_id = cat.category_id
      LEFT JOIN departments d ON c.department_id = d.department_id
      JOIN wards w ON c.ward_id = w.ward_id
      JOIN users u ON c.user_id = u.user_id
      LEFT JOIN users off ON c.assigned_officer_id = off.user_id
      LEFT JOIN feedback f ON c.complaint_id = f.complaint_id
      ORDER BY c.created_at DESC;
    `;

    const result = await db.query(sql, []);
    const rows = result.rows;

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'No complaints to export.' });
    }

    // Build CSV without external libraries
    const headers = Object.keys(rows[0]);
    const escapeCsvLocal = (val) => {
      if (val === null || val === undefined) return '';
      const str = neutralizeFormula(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const csvLines = [
      headers.map(escapeCsvLocal).join(','),
      ...rows.map((row) => headers.map((h) => escapeCsvLocal(row[h])).join(',')),
    ];

    const csv = csvLines.join('\r\n');
    const filename = `zencity_complaints_${new Date().toISOString().split('T')[0]}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('\uFEFF' + csv); // BOM prefix for Excel compatibility
  } catch (error) {
    console.error('CSV export error:', error);
    res.status(500).json({ success: false, message: 'Error generating CSV export.' });
  }
};

exports.getDownstreamStatus = getDownstreamStatus;

