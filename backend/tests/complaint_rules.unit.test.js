// Unit tests for the complaint business rules, imported from the modules the API uses
// (services/complaintService.js and services/complaintScope.js). No HTTP, no fixtures.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  VALID_TRANSITIONS,
  ADMIN_OVERRIDE_TRANSITIONS,
  calculateDueDate,
  checkStatusTransition,
  nextResolvedAt,
} = require('../services/complaintService');
const { addScopeCondition, canView, maskCitizenContact } = require('../services/complaintScope');

const STATUSES = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN'];
const HOUR = 3600 * 1000;

test('state machine', async (t) => {
  await t.test('every status has an entry and terminal states have no exits', () => {
    assert.deepEqual(Object.keys(VALID_TRANSITIONS).sort(), [...STATUSES].sort());
    for (const terminal of ['CLOSED', 'REJECTED', 'WITHDRAWN']) {
      assert.deepEqual(VALID_TRANSITIONS[terminal], [], `${terminal} must be terminal`);
    }
  });

  await t.test('only the documented forward transitions are open to officers', () => {
    const allowed = [];
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        const current = { status: from, assigned_officer_id: 7 };
        if (checkStatusTransition(current, to, 'OFFICER', 'remarks') === null) allowed.push(`${from}->${to}`);
      }
    }
    assert.deepEqual(allowed.sort(), [
      'ASSIGNED->IN_PROGRESS', 'ASSIGNED->REJECTED', 'ASSIGNED->WITHDRAWN',
      'IN_PROGRESS->RESOLVED',
      'RESOLVED->CLOSED',
      'SUBMITTED->ASSIGNED', 'SUBMITTED->REJECTED', 'SUBMITTED->WITHDRAWN',
    ].sort());
  });

  await t.test('admins get exactly the override transitions on top, and only with remarks', () => {
    const extra = [];
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        const current = { status: from, assigned_officer_id: 7 };
        const officerOk = checkStatusTransition(current, to, 'OFFICER', 'r') === null;
        const adminOk = checkStatusTransition(current, to, 'ADMIN', 'r') === null;
        if (adminOk && !officerOk) extra.push(`${from}->${to}`);
        if (officerOk) assert.ok(adminOk, `admin must be able to do ${from}->${to}`);
      }
    }
    const expected = Object.entries(ADMIN_OVERRIDE_TRANSITIONS).flatMap(([from, tos]) => tos.map((to) => `${from}->${to}`));
    assert.deepEqual(extra.sort(), expected.sort());
    for (const transition of expected) {
      const [from, to] = transition.split('->');
      assert.equal(checkStatusTransition({ status: from }, to, 'ADMIN', null).status, 422, `${transition} needs remarks`);
    }
  });

  await t.test('illegal jumps answer 400 and list what is allowed', () => {
    const rejection = checkStatusTransition({ status: 'SUBMITTED' }, 'RESOLVED', 'OFFICER', null);
    assert.equal(rejection.status, 400);
    assert.match(rejection.message, /Allowed: ASSIGNED, REJECTED, WITHDRAWN/);
    assert.match(checkStatusTransition({ status: 'CLOSED' }, 'IN_PROGRESS', 'OFFICER', 'r').message, /Allowed: none/);
  });

  await t.test('ASSIGNED always requires an officer on the complaint', () => {
    assert.equal(checkStatusTransition({ status: 'SUBMITTED', assigned_officer_id: null }, 'ASSIGNED', 'ADMIN', 'r').status, 409);
    assert.equal(checkStatusTransition({ status: 'SUBMITTED', assigned_officer_id: 3 }, 'ASSIGNED', 'ADMIN', 'r'), null);
  });
});

test('resolved_at bookkeeping', () => {
  const earlier = new Date('2026-03-01T10:00:00Z');
  assert.ok(nextResolvedAt({ resolved_at: null }, 'RESOLVED') instanceof Date, 'first resolution stamps now');
  assert.equal(nextResolvedAt({ resolved_at: earlier }, 'RESOLVED'), earlier, 'keeps the first resolution time');
  assert.equal(nextResolvedAt({ resolved_at: earlier }, 'CLOSED'), earlier);
  assert.equal(nextResolvedAt({ resolved_at: null }, 'CLOSED'), null);
  for (const reopened of ['IN_PROGRESS', 'SUBMITTED', 'ASSIGNED', 'REJECTED', 'WITHDRAWN']) {
    assert.equal(nextResolvedAt({ resolved_at: earlier }, reopened), null, `${reopened} clears resolved_at`);
  }
});

test('SLA due dates', () => {
  const filed = new Date('2026-05-10T08:00:00Z');
  assert.equal(calculateDueDate('CRITICAL', filed) - filed, 24 * HOUR);
  assert.equal(calculateDueDate('HIGH', filed) - filed, 48 * HOUR);
  assert.equal(calculateDueDate('MEDIUM', filed) - filed, 96 * HOUR);
  assert.equal(calculateDueDate('LOW', filed) - filed, 168 * HOUR);
  assert.equal(calculateDueDate('UNKNOWN', filed) - filed, 96 * HOUR, 'unknown priorities fall back to MEDIUM');
});

test('visibility scope', async (t) => {
  const citizen = { role: 'CITIZEN', userId: 14 };
  const officer = { role: 'OFFICER', userId: 3, departmentId: 2 };
  const officerNoDept = { role: 'OFFICER', userId: 4, departmentId: null };
  const admin = { role: 'ADMIN', userId: 1 };

  await t.test('canView follows the documented rule', () => {
    const mine = { user_id: 14, assigned_officer_id: 3, department_id: 9 };
    const deptOnly = { user_id: 20, assigned_officer_id: null, department_id: 2 };
    const other = { user_id: 20, assigned_officer_id: 8, department_id: 5 };

    assert.equal(canView(citizen, mine), true);
    assert.equal(canView(citizen, other), false);
    assert.equal(canView(officer, mine), true, 'assigned to the officer');
    assert.equal(canView(officer, deptOnly), true, "routed to the officer's department");
    assert.equal(canView(officer, other), false);
    assert.equal(canView(officerNoDept, deptOnly), false, 'no department means assigned cases only');
    assert.equal(canView(admin, other), true);
    assert.equal(canView({ role: 'GUEST', userId: 99 }, mine), false, 'unknown roles see nothing');
  });

  await t.test('addScopeCondition builds the matching parameterised SQL', () => {
    const run = (user) => {
      const conditions = [];
      const params = ['already-there'];
      addScopeCondition(user, conditions, params);
      return { conditions, params };
    };
    assert.deepEqual(run(citizen), { conditions: ['c.user_id = $2'], params: ['already-there', 14] });
    assert.deepEqual(run(officer), {
      conditions: ['(c.assigned_officer_id = $2 OR c.department_id = $3)'],
      params: ['already-there', 3, 2],
    });
    assert.deepEqual(run(officerNoDept), { conditions: ['c.assigned_officer_id = $2'], params: ['already-there', 4] });
    assert.deepEqual(run(admin), { conditions: [], params: ['already-there'] });
    assert.deepEqual(run({ role: 'GUEST', userId: 5 }).conditions, ['FALSE']);
  });

  await t.test('only admins and the assigned officer see reporter contact details', () => {
    const fresh = () => ({ assigned_officer_id: 3, citizen_email: 'a@b.c', citizen_phone: '123' });
    assert.equal(maskCitizenContact(fresh(), admin).citizen_email, 'a@b.c');
    assert.equal(maskCitizenContact(fresh(), officer).citizen_email, 'a@b.c', 'assigned officer');
    const masked = maskCitizenContact(fresh(), { role: 'OFFICER', userId: 99, departmentId: 2 });
    assert.equal(masked.citizen_email, null);
    assert.equal(masked.citizen_phone, null);
  });
});
