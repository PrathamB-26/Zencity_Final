const { Pool } = require('pg');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'zencity_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  max: 10,
});

async function runConcurrencyTests() {
  console.log('--- ZenCity Database Concurrency & Integrity Suite ---');
  let passed = 0;
  let failed = 0;

  // Setup: create a temporary test complaint
  const clientSetup = await pool.connect();
  let testComplaintId;
  try {
    const res = await clientSetup.query(`
      INSERT INTO complaints (user_id, category_id, ward_id, title, description, priority, status)
      VALUES (1, 1, 1, 'Concurrency Test Ticket', 'Testing DB isolation', 'MEDIUM', 'SUBMITTED')
      RETURNING complaint_id;
    `);
    testComplaintId = res.rows[0].complaint_id;
    console.log(`[SETUP] Created test complaint ID: ${testComplaintId}`);
  } finally {
    clientSetup.release();
  }

  // TEST 1: Atomicity & Rollback Verification
  console.log('\n[TEST 1] Transaction Atomicity & Rollback Verification...');
  const clientRollback = await pool.connect();
  try {
    await clientRollback.query('BEGIN');
    await clientRollback.query(`
      UPDATE complaints SET status = 'IN_PROGRESS' WHERE complaint_id = $1
    `, [testComplaintId]);

    // Force an error in the second query (invalid foreign key / check violation)
    await clientRollback.query(`
      INSERT INTO complaint_status_history (complaint_id, new_status)
      VALUES ($1, 'INVALID_STATUS_STRING_FAIL')
    `, [testComplaintId]);

    await clientRollback.query('COMMIT');
    console.error('❌ FAIL: Transaction should have aborted');
    failed++;
  } catch (err) {
    await clientRollback.query('ROLLBACK');
    // Verify complaint status was NOT modified
    const checkRes = await pool.query('SELECT status FROM complaints WHERE complaint_id = $1', [testComplaintId]);
    if (checkRes.rows[0].status === 'SUBMITTED') {
      console.log('✅ PASS: Atomicity verified. Rolled back successfully; status remains SUBMITTED.');
      passed++;
    } else {
      console.error(`❌ FAIL: Partial write leaked! Status was ${checkRes.rows[0].status}`);
      failed++;
    }
  } finally {
    clientRollback.release();
  }

  // TEST 2: Concurrent Status Updates (Row Locking)
  console.log('\n[TEST 2] Concurrent Status Transitions Race Condition...');
  const p1 = (async () => {
    const c1 = await pool.connect();
    try {
      await c1.query('BEGIN');
      await c1.query('SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE', [testComplaintId]);
      await new Promise((r) => setTimeout(r, 100)); // Hold lock briefly
      await c1.query(`UPDATE complaints SET status = 'ASSIGNED' WHERE complaint_id = $1`, [testComplaintId]);
      await c1.query('COMMIT');
      return 'T1_SUCCESS';
    } catch (e) {
      await c1.query('ROLLBACK');
      return `T1_ERR: ${e.message}`;
    } finally {
      c1.release();
    }
  })();

  const p2 = (async () => {
    const c2 = await pool.connect();
    try {
      await new Promise((r) => setTimeout(r, 20)); // Delay start slightly
      await c2.query('BEGIN');
      await c2.query('SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE', [testComplaintId]);
      await c2.query(`UPDATE complaints SET status = 'IN_PROGRESS' WHERE complaint_id = $1`, [testComplaintId]);
      await c2.query('COMMIT');
      return 'T2_SUCCESS';
    } catch (e) {
      await c2.query('ROLLBACK');
      return `T2_ERR: ${e.message}`;
    } finally {
      c2.release();
    }
  })();

  const [res1, res2] = await Promise.all([p1, p2]);
  console.log(`Results: T1=${res1}, T2=${res2}`);
  const finalCheck = await pool.query('SELECT status FROM complaints WHERE complaint_id = $1', [testComplaintId]);
  if (res1 === 'T1_SUCCESS' && res2 === 'T2_SUCCESS' && finalCheck.rows[0].status === 'IN_PROGRESS') {
    console.log(`✅ PASS: Row locking serialized both transactions cleanly. Final status: ${finalCheck.rows[0].status}`);
    passed++;
  } else {
    console.error(`❌ FAIL: Unexpected race outcome: ${JSON.stringify({ res1, res2, final: finalCheck.rows[0].status })}`);
    failed++;
  }

  // TEST 3: Check Constraint Enforcement (Rejection of Illegal Values)
  console.log('\n[TEST 3] Check Constraint Rejection...');
  const tests = [
    {
      name: 'Invalid Rating (0)',
      query: 'INSERT INTO feedback (complaint_id, user_id, rating) VALUES ($1, 1, 0)',
      params: [testComplaintId],
    },
    {
      name: 'Invalid Rating (6)',
      query: 'INSERT INTO feedback (complaint_id, user_id, rating) VALUES ($1, 1, 6)',
      params: [testComplaintId],
    },
    {
      name: 'Invalid Latitude (95.0)',
      query: 'UPDATE complaints SET latitude = 95.0 WHERE complaint_id = $1',
      params: [testComplaintId],
    },
    {
      name: 'Invalid Longitude (-190.0)',
      query: 'UPDATE complaints SET longitude = -190.0 WHERE complaint_id = $1',
      params: [testComplaintId],
    },
    {
      name: 'Resolved Before Created',
      query: `UPDATE complaints SET created_at = NOW(), resolved_at = NOW() - INTERVAL '1 hour' WHERE complaint_id = $1`,
      params: [testComplaintId],
    },
  ];

  let constraintPassCount = 0;
  for (const t of tests) {
    try {
      await pool.query(t.query, t.params);
      console.error(`❌ FAIL: Expected constraint violation for ${t.name}`);
    } catch (err) {
      if (err.code === '23514') { // check_violation
        constraintPassCount++;
      } else {
        console.error(`❌ Unexpected error for ${t.name}: ${err.code} ${err.message}`);
      }
    }
  }

  if (constraintPassCount === tests.length) {
    console.log(`✅ PASS: All ${tests.length} CHECK constraints rejected invalid inputs (code 23514)`);
    passed++;
  } else {
    console.error(`❌ FAIL: Only ${constraintPassCount}/${tests.length} check constraints triggered`);
    failed++;
  }

  // TEARDOWN
  await pool.query('DELETE FROM complaints WHERE complaint_id = $1', [testComplaintId]);
  console.log(`\n[TEARDOWN] Cleaned up test complaint ID ${testComplaintId}`);

  await pool.end();
  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

runConcurrencyTests().catch((e) => {
  console.error('Fatal error in test suite:', e);
  process.exit(1);
});
