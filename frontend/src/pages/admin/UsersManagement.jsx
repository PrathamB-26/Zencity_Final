import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { usersApi } from '../../services/api';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import LoadingSkeleton from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { HiUsers, HiExclamationTriangle } from 'react-icons/hi2';

export default function UsersManagement() {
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
    fetchUsers();
  }, [roleFilter]);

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
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">User Directory</h1>
          <p className="text-xs text-gray-500 mt-1">Manage platform accounts, roles, and authorization states</p>
        </div>
        <div className="flex gap-2 text-xs">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg bg-white"
          >
            <option value="">All Roles</option>
            <option value="CITIZEN">Citizens</option>
            <option value="OFFICER">Officers</option>
            <option value="ADMIN">Administrators</option>
          </select>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-6">
            <LoadingSkeleton type="table" count={6} />
          </div>
        ) : users.length === 0 ? (
          <EmptyState title="No users found" description="Try clearing filters." icon={HiUsers} />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-semibold">
                  <tr>
                    <th className="px-4 py-3 text-left">User ID</th>
                    <th className="px-4 py-3 text-left">Full Name</th>
                    <th className="px-4 py-3 text-left">Email Address</th>
                    <th className="px-4 py-3 text-left">Phone</th>
                    <th className="px-4 py-3 text-left">Role</th>
                    <th className="px-4 py-3 text-left">Department</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {users.map((u) => (
                    <tr key={u.user_id} className="hover:bg-gray-50/60 transition">
                      <td className="px-4 py-3 font-semibold text-gray-900">#{u.user_id}</td>
                      <td className="px-4 py-3 font-medium text-gray-800">{u.name}</td>
                      <td className="px-4 py-3 text-gray-600">{u.email}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{u.phone || 'N/A'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                          u.role === 'ADMIN' ? 'bg-purple-100 text-purple-800' : u.role === 'OFFICER' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-700'
                        }`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600">{u.department_name || 'N/A'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                          u.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'
                        }`}>
                          {u.is_active ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.user_id !== currentUser?.user_id ? (
                          <button
                            onClick={() => promptToggleUser(u)}
                            className="text-xs font-semibold text-gray-600 hover:text-gray-900 underline"
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-gray-400 font-medium italic">
                            Current Account
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="block md:hidden divide-y divide-gray-100">
              {users.map((u) => (
                <div key={u.user_id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-gray-900">User #{u.user_id}</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                      u.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'
                    }`}>
                      {u.is_active ? 'Active' : 'Suspended'}
                    </span>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900">{u.name}</h4>
                    <p className="text-xs text-gray-500">{u.email}</p>
                    {u.phone && <p className="text-[11px] text-gray-400 mt-0.5">{u.phone}</p>}
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-600 pt-1">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                      u.role === 'ADMIN' ? 'bg-purple-100 text-purple-800' : u.role === 'OFFICER' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-700'
                    }`}>
                      {u.role} {u.department_name ? `• ${u.department_name}` : ''}
                    </span>
                    {u.user_id !== currentUser?.user_id ? (
                      <button
                        onClick={() => promptToggleUser(u)}
                        className="text-xs font-semibold text-gray-600 hover:text-gray-900 underline"
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    ) : (
                      <span className="text-[10px] text-gray-400 italic">Current User</span>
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
          <div className="flex items-start gap-3 p-3 bg-amber-50 rounded-lg border border-amber-200 text-amber-900 text-xs">
            <HiExclamationTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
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
