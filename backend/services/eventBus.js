const EventEmitter = require('events');

class NotificationEventBus extends EventEmitter {
  constructor() {
    super();
    // Allow many simultaneous client SSE connections without EventEmitter memory leak warnings
    this.setMaxListeners(1000);
  }

  /**
   * Broadcasts a notification payload to one or more user IDs
   * @param {number|number[]} userIds - Target user ID or array of user IDs
   * @param {object} payload - Notification payload { complaint_id, type, message, created_at, ... }
   */
  emitNotification(userIds, payload) {
    const ids = Array.isArray(userIds) ? userIds : [userIds];
    for (const uid of ids) {
      if (!uid) continue;
      this.emit(`notification:${uid}`, payload);
      this.emit('notification:new', { userId: Number(uid), ...payload });
    }
  }

  /**
   * Broadcasts a notification to all listeners of a specific role (e.g. ADMIN, OFFICER)
   * @param {string} role - Target role name
   * @param {object} payload - Notification payload
   */
  emitToRole(role, payload) {
    if (!role) return;
    this.emit(`notification:role:${role}`, payload);
    this.emit('notification:new', { role, ...payload });
  }
}

const eventBus = new NotificationEventBus();

module.exports = eventBus;
