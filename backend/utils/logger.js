// Minimal structured logger. In production (or with LOG_FORMAT=json) every line is one JSON
// object, ready for a log platform; otherwise lines are human-readable. Pass request-scoped
// fields such as req_id so a request can be followed across log lines.
//
// Error tracking: set SENTRY_DSN and install @sentry/node to forward error() calls that carry
// an `err`. Without the package the logger keeps working and warns once.

const jsonOutput = () => process.env.LOG_FORMAT === 'json'
  || (process.env.NODE_ENV === 'production' && process.env.LOG_FORMAT !== 'pretty');

let sentry;
function errorTracker() {
  if (sentry !== undefined) return sentry;
  sentry = null;
  if (!process.env.SENTRY_DSN) return sentry;
  try {
    // Optional dependency, loaded only when configured
    const Sentry = require('@sentry/node');
    Sentry.init({ dsn: process.env.SENTRY_DSN, environment: process.env.NODE_ENV || 'development' });
    sentry = Sentry;
  } catch {
    write('warn', 'SENTRY_DSN is set but @sentry/node is not installed; errors are only logged', {});
  }
  return sentry;
}

function write(level, message, fields) {
  const { err, ...rest } = fields || {};
  const entry = { time: new Date().toISOString(), level, msg: message, ...rest };
  if (err) entry.error = { message: err.message, name: err.name, ...(jsonOutput() ? {} : { stack: err.stack }) };

  const stream = level === 'error' || level === 'warn' ? process.stderr : process.stdout;
  if (jsonOutput()) {
    stream.write(`${JSON.stringify(entry)}\n`);
  } else {
    const extras = Object.entries(rest).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' ');
    stream.write(`[${level.toUpperCase()}] ${message}${extras ? ` ${extras}` : ''}${err ? `\n${err.stack || err.message}` : ''}\n`);
  }
}

module.exports = {
  info: (message, fields) => write('info', message, fields),
  warn: (message, fields) => write('warn', message, fields),
  error(message, fields = {}) {
    write('error', message, fields);
    const tracker = fields.err ? errorTracker() : null;
    if (tracker) {
      const { err, ...context } = fields;
      tracker.captureException(err, { extra: context });
    }
  },
  _jsonOutput: jsonOutput,
};
