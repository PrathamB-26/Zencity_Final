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
