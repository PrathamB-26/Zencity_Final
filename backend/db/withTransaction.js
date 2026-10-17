const db = require('../config/db');

// Runs fn(client) inside BEGIN/COMMIT on one pooled connection. Any thrown error
// (including an HttpError used to reject a request) rolls the transaction back.
async function withTransaction(fn) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = withTransaction;
