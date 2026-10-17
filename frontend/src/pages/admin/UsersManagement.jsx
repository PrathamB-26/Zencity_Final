import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { usersApi } from '../../services/api';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import { TableSkeleton } from '../../components/skeletons/PageSkeletons';
import EmptyState from '../../components/EmptyState';
import { HiUsers, HiExclamationTriangle } from 'react-icons/hi2';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function UsersManagement() {
  useDocumentTitle('Users');
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, user: null, loading: false });

  const fetchUsers = () => {
    setLoading(true);
    usersApi.list({ role: roleFilter || undefined, search: search || undefined })
      .then((res) => {
        if (res.data.success) setUsers(res.data.data);
      })
      .catch((err) => {
        toast.error(err.response?.data?.message || 'Failed to load user directory.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers();
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleFilter, search]);

  const promptToggleUser = (user) => {
    if (user.is_active) {
      // Opening confirmation modal for deactivation
      setConfirmModal({ isOpen: true, user, loading: false });
    } else {
      // Direct activation
      executeStatusChange(user, true);
    }
  };

  const executeStatusChange = async (user, newStatus) => {
    try {
      if (confirmModal.isOpen) {
        setConfirmModal((prev) => ({ ...prev, loading: true }));
      }
      const res = await usersApi.updateStatus(user.user_id, { is_active: newStatus });
      if (res.data.success) {
        toast.success(`User account for ${user.name || user.email} successfully ${newStatus ? 'activated' : 'suspended'}.`);
        setConfirmModal({ isOpen: false, user: null, loading: false });
        fetchUsers();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error updating user authorization state.');
      setConfirmModal((prev) => ({ ...prev, loading: false }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Users</h1>
          <p className="text-muted mt-1">Accounts, roles and whether each account is active.</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 text-xs">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="px-3 py-2 border border-line-strong rounded-control bg-panel focus:outline-none focus:ring-2 focus:ring-brand-ink"
          />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 border border-line-strong rounded-control bg-panel focus:outline-none focus:ring-2 focus:ring-brand-ink"
          >
            <option value="">All Roles</option>
            <option value="CITIZEN">Citizens</option>
            <option value="OFFICER">Officers</option>
            <option value="ADMIN">Administrators</option>
          </select>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-panel overflow-hidden">
        {loading ? (
          <div className="p-6">
            <TableSkeleton rows={8} />
          </div>
        ) : users.length === 0 ? (
          <EmptyState title="No users found" description="Try clearing filters." icon={HiUsers} />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-sunken text-muted text-left">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">User ID</th>
                    <th className="px-4 py-2.5 font-semibold">Full Name</th>
                    <th className="px-4 py-2.5 font-semibold">Email Address</th>
                    <th className="px-4 py-2.5 font-semibold">Phone</th>
                    <th className="px-4 py-2.5 font-semibold">Role</th>
                    <th className="px-4 py-2.5 font-semibold">Department</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft bg-panel">
                  {users.map((u) => (
                    <tr key={u.user_id} className="hover:bg-sunken/60 transition">
                      <td className="px-4 py-3 font-display font-semibold text-ink num whitespace-nowrap">#{u.user_id}</td>
                      <td className="px-4 py-3 font-medium text-ink">{u.name}</td>
                      <td className="px-4 py-3 text-ink-soft">{u.email}</td>
                      <td className="px-4 py-3 text-muted text-sm whitespace-nowrap">{u.phone || 'N/A'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
 u.role === 'ADMIN' ? 'bg-ink text-page' : u.role === 'OFFICER' ? 'bg-brand-soft text-brand-ink' : 'bg-sunken text-ink-soft'
 }`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink-soft">{u.department_name || 'N/A'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                          u.is_active ? 'bg-cleared-soft text-cleared-ink' : 'bg-signal-soft text-signal-ink'
                        }`}>
                          {u.is_active ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.user_id !== currentUser?.user_id ? (
                          <button
                            onClick={() => promptToggleUser(u)}
                            className="text-xs font-semibold text-ink-soft hover:text-ink underline"
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-faint font-medium italic">
                            Current Account
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="block md:hidden divide-y divide-line-soft">
              {users.map((u) => (
                <div key={u.user_id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-ink">User #{u.user_id}</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                      u.is_active ? 'bg-cleared-soft text-cleared-ink' : 'bg-signal-soft text-signal-ink'
                    }`}>
                      {u.is_active ? 'Active' : 'Suspended'}
                    </span>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-ink">{u.name}</h4>
                    <p className="text-xs text-muted">{u.email}</p>
                    {u.phone && <p className="text-[11px] text-faint mt-0.5">{u.phone}</p>}
                  </div>
                  <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-ink-soft pt-1">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
 u.role === 'ADMIN' ? 'bg-ink text-page' : u.role === 'OFFICER' ? 'bg-brand-soft text-brand-ink' : 'bg-sunken text-ink-soft'
 }`}>
                      {u.role} {u.department_name ? `• ${u.department_name}` : ''}
                    </span>
                    {u.user_id !== currentUser?.user_id ? (
                      <button
                        onClick={() => promptToggleUser(u)}
                        className="text-xs font-semibold text-ink-soft hover:text-ink underline"
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    ) : (
                      <span className="text-[10px] text-faint italic">Current User</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Confirmation Modal for Account Suspension */}
      <Modal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, user: null, loading: false })}
        title="Confirm Account Suspension"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-3 bg-warn-soft rounded-control border border-warn-line text-warn-ink text-xs">
            <HiExclamationTriangle className="w-5 h-5 text-warn-ink flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-sm">
                Deactivate {confirmModal.user?.name || confirmModal.user?.email}? They will lose access immediately.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmModal({ isOpen: false, user: null, loading: false })}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={confirmModal.loading}
              onClick={() => executeStatusChange(confirmModal.user, false)}
            >
              Deactivate
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
