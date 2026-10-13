const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const db = require('../config/db');
const tokenService = require('../services/tokenService');

// Reset tokens and session revocation must survive a restart and be shared between
// instances, so they are stored in PostgreSQL. These tests run only when a database is available.
describe('Persistent auth state (PostgreSQL)', { concurrency: 1 }, () => {
  let usable = false;

  before(async () => {
    try {
      await db.query('SELECT 1 FROM password_reset_tokens LIMIT 1');
      await db.query('SELECT 1 FROM user_session_revocations LIMIT 1');
      usable = db.isPostgresAvailable();
    } catch {
      usable = false;
    }
  });

  after(async () => {
    if (usable) await tokenService.clearTokenStateForTests();
  });

  test('a reset token is stored hashed and can be consumed exactly once', async (t) => {
    if (!usable) return t.skip('PostgreSQL not available');
    const user = { user_id: 1, email: 'admin@zencity.local' };
    const raw = await tokenService.createPasswordResetToken(user, 15);
    const hash = crypto.createHash('sha256').update(raw).digest('hex');

    const stored = await db.query('SELECT user_id, used_at FROM password_reset_tokens WHERE token_hash = $1', [hash]);
    assert.equal(stored.rows.length, 1, 'token hash persisted');
    assert.equal(stored.rows[0].used_at, null);
    const plain = await db.query('SELECT 1 FROM password_reset_tokens WHERE token_hash = $1', [raw]);
    assert.equal(plain.rows.length, 0, 'raw token must never be stored');

    const first = await tokenService.consumePasswordResetToken(raw);
    assert.equal(first.valid, true);
    const second = await tokenService.consumePasswordResetToken(raw);
    assert.equal(second.valid, false);
    assert.match(second.reason, /already been used/);
  });

  test('concurrent consumption of one reset token succeeds only once', async (t) => {
    if (!usable) return t.skip('PostgreSQL not available');
    const raw = await tokenService.createPasswordResetToken({ user_id: 1, email: 'admin@zencity.local' }, 15);
    const results = await Promise.all([1, 2, 3, 4].map(() => tokenService.consumePasswordResetToken(raw)));
    assert.equal(results.filter((r) => r.valid).length, 1);
  });

  test('session revocation is persisted and invalidates older tokens only', async (t) => {
    if (!usable) return t.skip('PostgreSQL not available');
    const before = Date.now() - 5000;
    await tokenService.revokeAllUserSessions(1);
    const row = await db.query('SELECT revoked_at FROM user_session_revocations WHERE user_id = 1');
    assert.equal(row.rows.length, 1);
    assert.equal(await tokenService.isUserSessionRevoked(1, Math.floor(before / 1000), before), true);
    const later = Date.now() + 5000;
    assert.equal(await tokenService.isUserSessionRevoked(1, Math.floor(later / 1000), later), false);
  });
});
