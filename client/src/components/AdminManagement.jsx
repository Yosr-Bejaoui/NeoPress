import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Eye, EyeOff, CheckCircle2, AlertCircle, Trash2, X, RefreshCw } from 'lucide-react';
import { authService } from '../services/api';

const formatDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const AdminManagement = ({ currentUser }) => {
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [busyId, setBusyId] = useState(null);
  const [deletingAdmin, setDeletingAdmin] = useState(null);
  const [message, setMessage] = useState({ type: '', text: '' });

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await authService.listAdmins();
      setAdmins(list);
    } catch (err) {
      setError(err.message || 'Failed to load administrators');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  const handleInputChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.password !== formData.confirmPassword) {
      setMessage({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    if (formData.password.length < 12) {
      setMessage({ type: 'error', text: 'Password must be at least 12 characters.' });
      return;
    }

    setSubmitting(true);
    setMessage({ type: '', text: '' });

    try {
      await authService.register({
        fullName: formData.fullName.trim(),
        email: formData.email.trim(),
        password: formData.password
      });
      setMessage({ type: 'success', text: 'Administrator account created.' });
      setFormData({ fullName: '', email: '', password: '', confirmPassword: '' });
      setShowForm(false);
      await loadAdmins();
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to create admin.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (admin) => {
    setBusyId(admin.id);
    setMessage({ type: '', text: '' });
    try {
      const updated = await authService.updateAdminStatus(admin.id, !admin.isActive);
      setAdmins((prev) =>
        prev.map((a) => (a.id === admin.id ? { ...a, ...(updated || { isActive: !admin.isActive }) } : a))
      );
      setMessage({
        type: 'success',
        text: `${admin.fullName} is now ${!admin.isActive ? 'active' : 'deactivated'}.`
      });
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to update admin status.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingAdmin) return;
    setBusyId(deletingAdmin.id);
    setMessage({ type: '', text: '' });
    try {
      await authService.deleteAdmin(deletingAdmin.id);
      setAdmins((prev) => prev.filter((a) => a.id !== deletingAdmin.id));
      setMessage({ type: 'success', text: `Removed ${deletingAdmin.fullName}.` });
      setDeletingAdmin(null);
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Failed to remove admin.' });
      setDeletingAdmin(null);
    } finally {
      setBusyId(null);
    }
  };

  const currentUserId = String(currentUser?.id || currentUser?._id || '');
  const activeAdminsCount = admins.filter((a) => a.isActive !== false).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-paper-line dark:border-ink-rule">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-ink dark:text-[#F2EFE9]">
            Team & access
          </h1>
          <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mt-1 tabular-nums">
            {activeAdminsCount} active {activeAdminsCount === 1 ? 'account' : 'accounts'} · {admins.length} total
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadAdmins}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule bg-paper-card dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]"
          >
            <RefreshCw size={14} strokeWidth={1.75} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian hover:bg-lapis-hover transition-colors"
          >
            <UserPlus size={14} strokeWidth={1.75} />
            {showForm ? 'Close Form' : 'Add Admin'}
          </button>
        </div>
      </div>

      {message.text && (
        <div
          role="status"
          className={`flex items-center justify-between px-4 py-2.5 text-sm border rounded-sm ${
            message.type === 'success'
              ? 'border-paper-line dark:border-ink-rule bg-paper-tint dark:bg-ink-charcoal text-ink dark:text-[#F2EFE9]'
              : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {message.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            {message.text}
          </span>
          <button type="button" onClick={() => setMessage({ type: '', text: '' })} aria-label="Dismiss message">
            <X size={15} />
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-ink dark:text-[#F2EFE9]">
            Create Administrator Account
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                name="fullName"
                value={formData.fullName}
                onChange={handleInputChange}
                required
                placeholder="Editor Name"
                className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] focus:outline-none focus:ring-2 focus:ring-lapis dark:focus:ring-lapis-dark"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                required
                placeholder="editor@neopress.com"
                className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] focus:outline-none focus:ring-2 focus:ring-lapis dark:focus:ring-lapis-dark"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  required
                  minLength={12}
                  autoComplete="new-password"
                  placeholder="At least 12 characters"
                  className="w-full px-3 py-2 pr-10 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] focus:outline-none focus:ring-2 focus:ring-lapis dark:focus:ring-lapis-dark"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink dark:hover:text-[#F2EFE9]"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8] mb-1.5">
                Confirm Password
              </label>
              <input
                type="password"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleInputChange}
                required
                minLength={12}
                autoComplete="new-password"
                placeholder="Repeat password"
                className="w-full px-3 py-2 text-sm rounded-sm border border-paper-line dark:border-ink-rule bg-paper dark:bg-ink-obsidian text-ink dark:text-[#F2EFE9] focus:outline-none focus:ring-2 focus:ring-lapis dark:focus:ring-lapis-dark"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setFormData({ fullName: '', email: '', password: '', confirmPassword: '' });
              }}
              className="px-4 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule text-ink-soft dark:text-[#C8C2B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold rounded-sm bg-lapis text-white dark:bg-lapis-dark dark:text-ink-obsidian hover:bg-lapis-hover disabled:opacity-55"
            >
              {submitting ? 'Creating...' : 'Create Admin'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="px-4 py-2.5 text-sm border border-red-300 dark:border-red-800 rounded-sm bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-paper-line dark:border-ink-rule text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted dark:text-[#9E988E]">
              <th className="py-3 px-4">Administrator</th>
              <th className="py-3 px-3">Role</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3">Created</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-paper-line dark:divide-ink-rule text-sm">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-ink-muted dark:text-[#9E988E]">
                  Loading administrators...
                </td>
              </tr>
            ) : admins.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-ink-muted dark:text-[#9E988E]">
                  No administrator accounts found.
                </td>
              </tr>
            ) : (
              admins.map((admin) => {
                const isSelf = currentUserId && String(admin.id) === currentUserId;
                const isOnlyActive = admin.isActive !== false && activeAdminsCount <= 1;
                const disableDanger = isSelf || isOnlyActive || busyId === admin.id;
                return (
                  <tr key={admin.id} className="hover:bg-paper/60 dark:hover:bg-ink-obsidian/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-ink dark:text-[#F2EFE9]">
                        {admin.fullName}
                        {isSelf && (
                          <span className="ml-2 text-[11px] font-normal text-ink-muted dark:text-[#9E988E]">
                            (You)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted dark:text-[#9E988E]">{admin.email}</p>
                    </td>
                    <td className="py-3.5 px-3 text-xs uppercase tracking-[0.06em] text-ink-soft dark:text-[#C8C2B8]">
                      {admin.role || 'admin'}
                    </td>
                    <td className="py-3.5 px-3 text-xs">
                      <span
                        className={
                          admin.isActive !== false
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-ink-muted dark:text-[#8E887E]'
                        }
                      >
                        {admin.isActive !== false ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-ink-muted dark:text-[#9E988E] tabular-nums">
                      {formatDate(admin.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={disableDanger}
                          onClick={() => handleToggleStatus(admin)}
                          title={
                            isSelf
                              ? 'You cannot deactivate your own account'
                              : isOnlyActive
                                ? 'Cannot deactivate the last active admin'
                                : undefined
                          }
                          className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.05em] rounded-sm border border-paper-line dark:border-ink-rule text-ink-soft dark:text-[#C8C2B8] hover:border-lapis dark:hover:border-lapis-dark disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          {admin.isActive !== false ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          disabled={disableDanger}
                          onClick={() => setDeletingAdmin(admin)}
                          aria-label={`Remove ${admin.fullName}`}
                          title={
                            isSelf
                              ? 'You cannot delete your own account'
                              : isOnlyActive
                                ? 'Cannot delete the last active admin'
                                : 'Delete admin'
                          }
                          className="p-1.5 text-ink-soft dark:text-[#C8C2B8] hover:text-red-600 dark:hover:text-red-400 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Delete confirmation modal */}
      {deletingAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-admin-title"
            className="w-full max-w-md bg-paper-card dark:bg-ink-charcoal border border-paper-line dark:border-ink-rule rounded-sm p-6"
          >
            <h2 id="delete-admin-title" className="font-display text-xl font-semibold text-ink dark:text-[#F2EFE9] mb-2">
              Remove administrator?
            </h2>
            <p className="text-sm text-ink-soft dark:text-[#B8B2A8] mb-6">
              {deletingAdmin.fullName} ({deletingAdmin.email}) will immediately lose access to the NeoPress Admin desk.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingAdmin(null)}
                className="px-4 py-2 text-xs font-semibold rounded-sm border border-paper-line dark:border-ink-rule text-ink-soft dark:text-[#C8C2B8]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deletingAdmin.id}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold rounded-sm bg-red-700 hover:bg-red-800 text-white disabled:opacity-55"
              >
                {busyId === deletingAdmin.id ? 'Removing...' : 'Remove Admin'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminManagement;
