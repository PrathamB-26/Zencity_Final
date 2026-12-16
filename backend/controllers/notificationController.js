const db = require('../config/db');

exports.listNotifications = async (req, res) => {
  const result = await db.query(
    'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
    [req.user.userId]
  );
  res.json({ success: true, data: result.rows });
};

exports.markAsRead = async (req, res) => {
  const userId = req.user.userId;
  const notifId = req.valid && req.valid.params ? req.valid.params.id : null;
  if (notifId) {
    await db.query('UPDATE notifications SET is_read = true WHERE notification_id = $1 AND user_id = $2', [notifId, userId]);
  } else {
    await db.query('UPDATE notifications SET is_read = true WHERE user_id = $1', [userId]);
  }
  res.json({ success: true, message: 'Notification marked as read.' });
};

exports.getUnreadCount = async (req, res) => {
  const result = await db.query(
    'SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND is_read = false',
    [req.user.userId]
  );
  res.json({ success: true, unread_count: parseInt(result.rows[0].count, 10) });
};

const eventBus = require('../services/eventBus');

exports.streamNotifications = async (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  // Initial heartbeat comment
  res.write(': ping\n\n');

  const onNotification = (data) => {
    if ((data.userId && Number(data.userId) === Number(req.user.userId)) ||
        (data.role && data.role === req.user.role)) {
      res.write(`event: notification\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  eventBus.on('notification:new', onNotification);

  // Send periodic ping comment every 25s
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch (_) {
      /* ignore write failure when socket closes */
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    eventBus.off('notification:new', onNotification);
    res.end();
  });
};

