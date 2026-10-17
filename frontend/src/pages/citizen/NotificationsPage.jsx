import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { notificationsApi } from '../../services/api';
import Button from '../../components/Button';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { HiBell, HiCheck } from 'react-icons/hi2';
import { formatDateTime } from '../../utils/time';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function NotificationsPage() {
  useDocumentTitle('Notifications');
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = () => {
    notificationsApi.list()
      .then((res) => {
        if (res.data.success) {
          setNotifications(res.data.data);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const markAllRead = () => {
    notificationsApi.markRead().then(() => {
      setNotifications(notifications.map((n) => ({ ...n, is_read: true })));
    });
  };

  const markSingleRead = (id) => {
    notificationsApi.markRead(id).then(() => {
      setNotifications(notifications.map((n) => (n.notification_id === id ? { ...n, is_read: true } : n)));
    });
  };

  const groupedNotifications = notifications.reduce((groups, n) => {
    const day = new Date(n.created_at).toDateString();
    if (!groups[day]) groups[day] = [];
    groups[day].push(n);
    return groups;
  }, {});
  const groupKeys = Object.keys(groupedNotifications);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Notifications</h1>
          <p className="text-muted mt-1">Alerts about status changes and assignments.</p>
        </div>
        {notifications.some((n) => !n.is_read) && (
          <Button variant="outline" size="sm" onClick={markAllRead} icon={HiCheck}>
            Mark All as Read
          </Button>
        )}
      </div>

      <div className="bg-panel border border-line rounded-panel p-6">
        {loading ? (
          <LoadingSkeleton count={4} />
        ) : notifications.length === 0 ? (
          <EmptyState
            title="No notifications"
            description="You are caught up. Future updates on your complaints will be listed here."
            icon={HiBell}
          />
        ) : (
          <div className="space-y-4">
            {groupKeys.map((day) => (
              <div key={day}>
                <p className="text-xs font-semibold text-muted px-1 py-2 sticky top-0 bg-panel z-10 border-b border-line-soft">
                  {day === new Date().toDateString()
                    ? 'Today'
                    : day === new Date(Date.now() - 86400000).toDateString()
                    ? 'Yesterday'
                    : day}
                </p>
                <div className="divide-y divide-line-soft">
                  {groupedNotifications[day].map((n) => (
                    <div
                      key={n.notification_id}
                      className={`py-4 flex items-start justify-between gap-4 transition ${
                        !n.is_read ? 'bg-page/80 px-3 rounded-control' : ''
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${!n.is_read ? 'bg-brand' : 'bg-line'}`} />
                          <span className="text-xs font-semibold text-muted">
                            {n.type.replace('_', ' ')}
                          </span>
                          <time className="text-[11px] text-faint">
                            {formatDateTime(n.created_at)}
                          </time>
                        </div>
                        <p className="text-sm text-ink font-medium">{n.message}</p>
                        {n.complaint_id && (
                          <Link
                            to={`/citizen/complaints/${n.complaint_id}`}
                            className="inline-block text-xs font-semibold text-brand-ink hover:underline"
                          >
                            View Complaint #{n.complaint_id}
                          </Link>
                        )}
                      </div>

                      {!n.is_read && (
                        <button
                          onClick={() => markSingleRead(n.notification_id)}
                          className="text-xs text-faint hover:text-brand-ink flex-shrink-0"
                          title="Mark as read"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
