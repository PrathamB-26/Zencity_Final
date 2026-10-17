const express = require('express');
const cors = require('cors');
const path = require('path');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const dotenv = require('dotenv');
const crypto = require('crypto');

// Load environment configuration with deterministic path resolution
const localEnvPath = path.join(__dirname, '.env');
if (fs.existsSync(localEnvPath)) {
  dotenv.config({ path: localEnvPath });
} else {
  dotenv.config();
}

const db = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const feedbackRoutes = require('./routes/feedbackRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const wardRoutes = require('./routes/wardRoutes');
const userRoutes = require('./routes/userRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const mapRoutes = require('./routes/mapRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const analyticsController = require('./controllers/analyticsController');
const tokenService = require('./services/tokenService');

const helmet = require('helmet');
const compression = require('compression');

const app = express();
app.set('trust proxy', 1);

// Periodic cleanup job for expired revoked tokens (runs every 6 hours)
const TOKEN_CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
setInterval(() => {
  tokenService.cleanupExpiredTokens().catch((err) => {
    console.error('Error during scheduled token cleanup:', err.message);
  });
}, TOKEN_CLEANUP_INTERVAL_MS).unref();

// Periodic SLA breach escalation job (runs every 1 hour)
const SLA_CHECK_INTERVAL_MS = 60 * 60 * 1000;
setInterval(async () => {
  if (!db.isPostgresAvailable()) return;
  try {
    const overdue = await db.query(`
      SELECT c.complaint_id, c.title, c.assigned_officer_id, c.user_id,
             ROUND(EXTRACT(EPOCH FROM (NOW() - c.due_date)) / 86400.0, 1) AS days_overdue
      FROM complaints c
      WHERE c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN')
        AND c.due_date IS NOT NULL
        AND c.due_date < NOW()
        AND c.complaint_id NOT IN (
          SELECT DISTINCT complaint_id FROM notifications
          WHERE type = 'SLA_BREACH' AND created_at > NOW() - INTERVAL '6 hours'
        )
      LIMIT 50
    `, []);

    for (const row of overdue.rows) {
      if (row.assigned_officer_id) {
        await db.query(
          `INSERT INTO notifications (user_id, complaint_id, type, message)
           VALUES ($1, $2, 'SLA_BREACH', $3)`,
          [
            row.assigned_officer_id,
            row.complaint_id,
            `⚠️ SLA Breach: Complaint #${row.complaint_id} "${row.title}" is ${row.days_overdue} days overdue.`,
          ]
        );
      }
    }
    if (overdue.rows.length > 0) {
      console.log(`[SLA Job] Sent ${overdue.rows.length} SLA breach notifications.`);
    }
  } catch (err) {
    console.error('[SLA Job] Error during SLA escalation check:', err.message);
  }
}, SLA_CHECK_INTERVAL_MS).unref();

function parsePort(val, defaultPort = 5000) {
  if (val === undefined || val === null || val === '') return defaultPort;
  const str = String(val).trim();
  if (!/^\d+$/.test(str)) {
    throw new Error(`[Configuration Error] Invalid PORT specified: "${val}". PORT must be an integer between 0 and 65535.`);
  }
  const parsed = parseInt(str, 10);
  if (parsed < 0 || parsed > 65535) {
    throw new Error(`[Configuration Error] Invalid PORT specified: "${val}". PORT must be an integer between 0 and 65535.`);
  }
  return parsed;
}

let PORT = 5000;
try {
  PORT = parsePort(process.env.PORT, 5000);
} catch (err) {
  if (require.main === module) {
    console.error(err.message);
    process.exit(1);
  }
}

// Security Headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// Gzip response compression
app.use(compression());

// Request Correlation ID Middleware (X-Request-Id)
app.use((req, res, next) => {
  const incoming = req.headers['x-request-id'];
  const reqId = (incoming && typeof incoming === 'string' && incoming.length <= 128)
    ? incoming
    : crypto.randomUUID();
  req.id = reqId;
  res.setHeader('X-Request-Id', reqId);
  next();
});

// Logging with request correlation tracking
morgan.token('req-id', (req) => req.id || '-');
if (process.env.NODE_ENV === 'production') {
  app.use(morgan(':remote-addr - :remote-user [:date[clf]] ":method :url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent" [req_id=:req-id] :response-time ms'));
} else {
  app.use(morgan('dev'));
}

// Dynamic CORS configuration reading CLIENT_URL
function getAllowedOrigins() {
  const isProduction = process.env.NODE_ENV === 'production';
  const configured = process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map((s) => s.trim()) : [];
  if (isProduction) {
    const list = configured.filter(Boolean);
    if (list.length > 0) return Array.from(new Set(list));
    return ['http://localhost', 'http://localhost:80', 'http://127.0.0.1', 'http://127.0.0.1:80', 'http://localhost:5173', 'http://127.0.0.1:5173'];
  }
  const defaults = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost', 'http://localhost:80'];
  return Array.from(new Set([...configured, ...defaults].filter(Boolean)));
}

app.use(cors({
  origin: (origin, callback) => {
    // allow requests with no origin (like mobile apps, curl, or Postman)
    if (!origin) {
      return callback(null, true);
    }
    const currentAllowed = getAllowedOrigins();
    if (currentAllowed.includes(origin)) {
      return callback(null, true);
    }
    if (process.env.NODE_ENV === 'production') {
      const err = new Error(`Origin ${origin} not allowed by CORS policy.`);
      err.status = 403;
      return callback(err);
    }
    return callback(null, true); // Permissive in dev, logged in audit
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Internal-Token'],
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const isTestEnv = process.env.NODE_ENV !== 'production'
  && (process.env.NODE_ENV === 'test' || !!process.env.NODE_TEST_CONTEXT);

// Rate limiter for general API endpoints (DoS defense)
// 200 req/15 minutes per IP (production default; override with RATE_LIMIT_MAX env var)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 200,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.RATE_LIMIT_DISABLED === 'true',
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again after 15 minutes.',
  },
});
app.use('/api', apiLimiter);

// Brute-force defense for the login endpoint only. Successful logins do not count,
// so a legitimate user is never locked out by normal use. Other auth routes
// (/me, /logout) fall under the general apiLimiter; register and password-reset
// have their own limiters in routes/authRoutes.js.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.RATE_LIMIT_DISABLED === 'true' || isTestEnv,
  message: {
    success: false,
    message: 'Too many authentication requests from this IP. Please try again after 15 minutes.',
  },
});

// Serve uploaded complaint images statically (no directory indexing, no dotfiles, strict nosniff)
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  dotfiles: 'ignore',
  index: false,
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
  },
}));
// Explicit 404 for missing uploads
app.use('/uploads', (req, res) => {
  res.status(404).json({ success: false, message: 'Requested image not found.' });
});

// Health check endpoint (serves both /health and /api/health for container orchestrators and API clients)
const handleHealthCheck = async (req, res) => {
  const mem = process.memoryUsage();
  const downstream = (analyticsController && typeof analyticsController.getDownstreamStatus === 'function')
    ? analyticsController.getDownstreamStatus()
    : { circuit_breaker: 'CLOSED', cache_loaded: false };

  // PostgreSQL is required: without it the API is unhealthy (re-checked at most every 5 s)
  const isOnline = await db.checkDatabaseConnection();
  const isHealthy = isOnline;
  const statusCode = isHealthy ? 200 : 503;

  res.status(statusCode).json({
    status: isHealthy ? 'healthy' : 'unhealthy',
    timestamp: new Date().toISOString(),
    uptime: Math.round(process.uptime()),
    environment: process.env.NODE_ENV || 'development',
    service: 'ZenCity Municipal Backend API',
    version: '1.0.0',
    node_version: process.version,
    process: {
      pid: process.pid,
      memory_mb: {
        rss: Number((mem.rss / 1024 / 1024).toFixed(2)),
        heap_used: Number((mem.heapUsed / 1024 / 1024).toFixed(2)),
        heap_total: Number((mem.heapTotal / 1024 / 1024).toFixed(2)),
      },
    },
    database: isOnline ? 'postgresql_connected' : 'postgresql_unavailable',
    database_engine: 'PostgreSQL',
    downstream,
  });
};

app.get('/health', handleHealthCheck);
app.get('/api/health', handleHealthCheck);

// Answer 503 on /api data routes while PostgreSQL is unreachable
app.use('/api', db.databaseGuard);

// Mount Routes
app.use('/api/auth/login', authLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/wards', wardRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/map', mapRoutes);
app.use('/api/analytics', analyticsRoutes);

// OpenAPI / Swagger Interactive Documentation (development & staging only)
if (process.env.NODE_ENV !== 'production') {
  const swaggerUi = require('swagger-ui-express');
  const swaggerSpec = require('./swagger');
  app.get('/api/docs.json', (req, res) => res.json(swaggerSpec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

// 404 Handler for undefined API routes
app.use('*', (req, res) => {
  res.status(404).json({ success: false, message: 'Resource not found.' });
});

// Centralized Error Handler (must be the terminal 4-argument middleware)
app.use((err, req, res, next) => {
  // Graceful handling of invalid JSON request payloads
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Malformed JSON payload: request body syntax is invalid.',
    });
  }

  // Graceful handling of oversized request payloads
  if (err.type === 'entity.too.large' || err.status === 413) {
    return res.status(413).json({
      success: false,
      message: 'Payload Too Large: request body exceeds maximum allowed size (1MB).',
    });
  }

  // Multer and image upload validation errors
  if (err.name === 'MulterError' || err.message?.includes('Only image files')) {
    let message = err.message;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'File exceeds maximum allowed size (5MB).';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Unexpected file field encountered in multipart upload.';
    }
    return res.status(400).json({
      success: false,
      message,
    });
  }

  if (err.status === 403 && err.message?.includes('CORS policy')) {
    return res.status(403).json({
      success: false,
      message: 'Access forbidden: Origin not allowed by CORS policy.',
    });
  }

  // PostgreSQL constraint violations that reach here are client errors
  if (err.code === '23505') {
    return res.status(409).json({ success: false, message: 'A record with these details already exists.' });
  }
  if (err.code === '23503') {
    return res.status(422).json({ success: false, message: 'A referenced record does not exist.' });
  }

  // HttpErrors thrown by services carry their own 4xx status and message
  if (err.status && err.status < 500) {
    return res.status(err.status).json({ success: false, message: err.message });
  }

  console.error('Unhandled Server Error:', err);
  const status = err.status || 500;
  const isProduction = process.env.NODE_ENV === 'production';
  res.status(status).json({
    success: false,
    message: isProduction && status === 500
      ? 'An unexpected internal server error occurred.'
      : (err.message || 'An unexpected server error occurred.'),
  });
});

function validateProductionConfiguration() {
  if (process.env.NODE_ENV === 'production') {
    const { getJwtSecret } = require('./config/jwt');
    getJwtSecret();

    const { getInternalServiceKey } = require('./controllers/analyticsController');
    getInternalServiceKey();

    const dbPassword = process.env.DB_PASSWORD;
    if (!dbPassword || dbPassword === 'postgres' || dbPassword.trim() === '') {
      throw new Error(
        'FATAL CONFIGURATION: In production mode, DB_PASSWORD must be explicitly set and cannot use the default "postgres" credentials.'
      );
    }
  }
}

let server = null;

function startServer(port = null) {
  validateProductionConfiguration();
  const listenPort = port !== null ? parsePort(port, 5000) : PORT;
  if (server && server.listening) {
    return server;
  }

  // Preload revoked tokens into memory
  tokenService.preloadRevokedTokens().catch((err) => {
    console.warn('[TokenService] Preload revoked tokens failed:', err.message);
  });


  server = app.listen(listenPort, () => {
    console.log(`🚀 ZenCity Backend Server running on port ${listenPort}`);
    console.log(`🔗 API Base URL: http://localhost:${listenPort}/api`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[Configuration Error] Port ${listenPort} is already in use. Please stop the conflicting process or specify a different PORT.`);
    } else {
      console.error(`[Server Error] Failed to start server on port ${listenPort}:`, err.message);
    }
    if (require.main === module) {
      process.exit(1);
    }
  });

  module.exports.server = server;
  app.server = server;
  return server;
}

function stopServer() {
  return new Promise((resolve) => {
    if (server && server.listening) {
      if (typeof server.closeIdleConnections === 'function') {
        server.closeIdleConnections();
      }
      server.close(() => {
        server = null;
        module.exports.server = null;
        resolve();
      });
    } else {
      resolve();
    }
  });
}

const gracefulShutdown = (signal) => {
  console.log(`\nReceived ${signal || 'shutdown'} signal, closing server gracefully...`);
  if (server) {
    if (typeof server.closeIdleConnections === 'function') {
      server.closeIdleConnections();
    }
    const forceTimer = setTimeout(() => {
      console.warn('Forcing server shutdown after timeout.');
      process.exit(1);
    }, 5000);
    forceTimer.unref();

    server.close(async () => {
      console.log('HTTP server closed.');
      clearTimeout(forceTimer);
      try {
        await db.closePool();
        console.log('Database pool drained.');
      } catch (err) {
        console.error('Error draining database pool:', err.message);
      }
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
};

if (require.main === module) {
  startServer();
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

module.exports = app;
module.exports.app = app;
module.exports.server = server;
module.exports.startServer = startServer;
module.exports.stopServer = stopServer;
module.exports.gracefulShutdown = gracefulShutdown;
module.exports.parsePort = parsePort;
module.exports.validateProductionConfiguration = validateProductionConfiguration;


