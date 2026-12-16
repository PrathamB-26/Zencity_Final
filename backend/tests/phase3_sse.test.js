const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');
const eventBus = require('../services/eventBus');

test('Phase 3: Real-Time SSE Event Architecture', async (t) => {
  let server;
  let baseUrl;
  let citizenToken;
  let citizenUser;

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });

  // Login as citizen
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'citizen1@zencity.local', password: 'password123' }),
  });
  if (loginRes.status === 200) {
    const data = await loginRes.json();
    citizenToken = data.token;
    citizenUser = data.user;
  }

  await t.test('3.1 SSE endpoint rejects unauthenticated requests with HTTP 401', async () => {
    const res = await fetch(`${baseUrl}/api/notifications/stream`);
    assert.strictEqual(res.status, 401);
  });

  await t.test('3.2 SSE endpoint establishes event-stream and sends initial ping', async () => {
    if (!citizenToken) return;

    const controller = new AbortController();
    const res = await fetch(`${baseUrl}/api/notifications/stream`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
      signal: controller.signal,
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.headers.get('content-type').includes('text/event-stream'));
    assert.ok(res.headers.get('cache-control').includes('no-cache'));

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const { value } = await reader.read();
    const chunk = decoder.decode(value);
    assert.ok(chunk.includes(': ping\n\n'), 'Initial ping heartbeat must be sent');

    controller.abort();
    await new Promise((r) => setTimeout(r, 100));
  });

  await t.test('3.3 Real-time event routing delivers direct notifications and filters other roles', async () => {
    if (!citizenToken || !citizenUser) return;

    const controller = new AbortController();
    const res = await fetch(`${baseUrl}/api/notifications/stream`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
      signal: controller.signal,
    });

    assert.strictEqual(res.status, 200);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();

    // Consume initial ping
    await reader.read();

    // Emit notification to citizen
    const testPayload = {
      complaint_id: 9999,
      type: 'STATUS_UPDATED',
      message: 'Your streetlight complaint has been resolved',
    };
    eventBus.emitNotification(citizenUser.user_id || citizenUser.userId, testPayload);

    // Read notification from stream
    const { value } = await reader.read();
    const message = decoder.decode(value);
    assert.ok(message.includes('event: notification'));
    assert.ok(message.includes('Your streetlight complaint has been resolved'));

    // Emit notification to a different role (OFFICER)
    eventBus.emitToRole('OFFICER', {
      type: 'OFFICER_ALERT',
      message: 'Officer exclusive broadcast',
    });

    // Emit notification to CITIZEN role
    eventBus.emitToRole('CITIZEN', {
      type: 'CITIZEN_ALERT',
      message: 'Citizen broadcast notice',
    });

    // The stream should receive the CITIZEN broadcast, not OFFICER
    const roleRead = await reader.read();
    const roleMessage = decoder.decode(roleRead.value);
    assert.ok(roleMessage.includes('Citizen broadcast notice'));
    assert.ok(!roleMessage.includes('Officer exclusive broadcast'));

    controller.abort();
    await new Promise((r) => setTimeout(r, 100));
  });

  await t.test('3.4 SSE client disconnect cleanly removes event listeners', async () => {
    if (!citizenToken) return;

    await new Promise((r) => setTimeout(r, 100));
    const initialListeners = eventBus.listenerCount('notification:new');
    const controller = new AbortController();

    const res = await fetch(`${baseUrl}/api/notifications/stream`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
      signal: controller.signal,
    });
    assert.strictEqual(res.status, 200);

    const reader = res.body.getReader();
    // Read initial ping to ensure server has connected and registered listener
    await reader.read();

    assert.strictEqual(eventBus.listenerCount('notification:new'), initialListeners + 1);

    // Abort request to simulate client disconnect
    controller.abort();

    // Give server a short moment to handle 'close' event
    await new Promise((resolve) => setTimeout(resolve, 200));

    assert.strictEqual(
      eventBus.listenerCount('notification:new'),
      initialListeners,
      'Event listener must be cleanly detached on disconnect'
    );
  });
});
