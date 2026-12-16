const db = require('../config/db');
const tokenService = require('../services/tokenService');
const logger = require('../utils/logger');

// Background jobs. Every API instance runs the timers, but each run first takes a
// transaction-scoped PostgreSQL advisory lock, so only one instance does the work per tick
// and the others skip. Set ENABLE_JOBS=false to keep an instance out entirely.

const LOCKS = { slaEscalation: 7301, tokenCleanup: 7302 };
const SLA_INTERVAL_MS = 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
// A complaint is escalated at most once per this window
const SLA_RENOTIFY_HOURS = 6;

// Runs fn(client) inside a transaction holding advisory lock `key`.
// Returns { ran: false } without running fn when another session holds the lock.
async function runExclusive(key, fn) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT pg_try_advisory_xact_lock($1) AS locked', [key]);
    if (!rows[0].locked) {
      await client.query('ROLLBACK');
      return { ran: false };
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return { ran: true, ...result };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Notifies the assigned officer about each overdue open complaint, or every active admin
// when nobody is assigned yet. Complaints escalated in the last SLA_RENOTIFY_HOURS are skipped.
function runSlaEscalation() {
  return runExclusive(LOCKS.slaEscalation, async (client) => {
    const overdue = await client.query(
      `SELECT c.complaint_id, c.title, c.assigned_officer_id,
              ROUND(EXTRACT(EPOCH FROM (NOW() - c.due_date)) / 86400.0, 1) AS days_overdue
         FROM complaints c
        WHERE c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN')
          AND c.due_date < NOW()
          AND NOT EXISTS (
                SELECT 1 FROM notifications n
                 WHERE n.complaint_id = c.complaint_id
                   AND n.type = 'SLA_BREACH'
                   AND n.created_at > NOW() - make_interval(hours => $1))
        ORDER BY c.due_date ASC
        LIMIT 200`,
      [SLA_RENOTIFY_HOURS]
    );
    if (overdue.rows.length === 0) return { escalated: 0 };

    const admins = (await client.query("SELECT user_id FROM users WHERE role = 'ADMIN' AND is_active = true")).rows.map((r) => r.user_id);
    let notifications = 0;
const eventBus = require('../services/eventBus');

    for (const row of overdue.rows) {
      const unassigned = !row.assigned_officer_id;
      const recipients = unassigned ? admins : [row.assigned_officer_id];
      const message = unassigned
        ? `SLA breach: complaint #${row.complaint_id} "${row.title}" is ${row.days_overdue} days overdue and has no officer assigned.`
        : `SLA breach: complaint #${row.complaint_id} "${row.title}" is ${row.days_overdue} days overdue.`;
      for (const userId of recipients) {
        await client.query(
          "INSERT INTO notifications (user_id, complaint_id, type, message) VALUES ($1, $2, 'SLA_BREACH', $3)",
          [userId, row.complaint_id, message]
        );
        eventBus.emitNotification(userId, {
          complaint_id: row.complaint_id,
          type: 'SLA_BREACH',
          message,
          created_at: new Date().toISOString(),
        });
        notifications++;
      }
    }
    return { escalated: overdue.rows.length, notifications };
  });
}

function runTokenCleanup() {
  return runExclusive(LOCKS.tokenCleanup, async () => {
    await tokenService.cleanupExpiredTokens();
    return {};
  });
}

const timers = [];

function schedule(name, intervalMs, job) {
  const tick = () => job()
    .then((result) => {
      if (result.ran && (result.escalated || result.notifications)) logger.info('job finished', { job: name, ...result });
    })
    .catch((err) => logger.error('job failed', { job: name, error: err.message }));
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  timers.push(timer);
}

function startScheduler() {
  if (process.env.ENABLE_JOBS === 'false' || timers.length > 0) return;
  schedule('sla_escalation', SLA_INTERVAL_MS, runSlaEscalation);
  schedule('token_cleanup', CLEANUP_INTERVAL_MS, runTokenCleanup);
}

function stopScheduler() {
  while (timers.length) clearInterval(timers.pop());
}

module.exports = { startScheduler, stopScheduler, runSlaEscalation, runTokenCleanup, runExclusive, LOCKS };
