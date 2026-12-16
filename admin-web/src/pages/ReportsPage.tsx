import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Pencil, X } from 'lucide-react';
import { api, authenticatedFileUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StudentDetailModal } from '../components/StudentDetailModal';
import { InlineLoader, PageLoader } from '../components/Loader';
import { Pagination } from '../components/Pagination';

interface AdminStaffRow {
  id: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN' | 'COLLEGE_STAFF';
  collegeId: string | null;
  collegeIds?: string[];
  isActive: boolean;
  college?: { id: string; code: string; name: string } | null;
  colleges?: Array<{ id: string; code: string; name: string }>;
}

export function ReportsPage() {
  const { admin, selectedCollegeId } = useAuth();
  const [receipts, setReceipts] = useState<any[]>([]);
  const [users, setUsers] = useState<AdminStaffRow[]>([]);
  const [colleges, setColleges] = useState<any[]>([]);
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    password: '',
    collegeIds: [] as string[],
    sendResetEmail: true,
  });
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  const [editingUser, setEditingUser] = useState<AdminStaffRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    role: 'COLLEGE_STAFF' as 'SUPER_ADMIN' | 'COLLEGE_STAFF',
    collegeIds: [] as string[],
    isActive: true,
    newPassword: '',
  });
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [sendingLinkId, setSendingLinkId] = useState<string | null>(null);

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  async function load() {
    setLoading(true);
    try {
      const q = selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
      const recRes = await api.get<{ receipts: any[] }>(`/admin/reports/receipts${q}`);
      setReceipts(recRes.receipts);

      if (admin?.role === 'SUPER_ADMIN') {
        const [uRes, cRes] = await Promise.all([
          api.get<{ users: AdminStaffRow[] }>('/admin/auth/users'),
          api.get<{ colleges: any[] }>('/admin/masters/colleges'),
        ]);
        setUsers(uRes.users);
        setColleges(cRes.colleges);
        if (cRes.colleges[0]) {
          setStaffForm((p) => ({
            ...p,
            collegeIds: p.collegeIds.length > 0 ? p.collegeIds : [cRes.colleges[0].id],
          }));
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    load().catch(() => { });
  }, [selectedCollegeId, admin?.role]);

  function toggleCollegeSelection(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  }

  async function createStaff(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    if (staffForm.collegeIds.length === 0) {
      setErrMsg('Please assign at least one college to the staff user.');
      return;
    }
    try {
      const res = await api.post<{ resetEmailSent?: boolean }>('/admin/auth/users', {
        name: staffForm.name,
        email: staffForm.email,
        password: staffForm.password,
        role: 'COLLEGE_STAFF',
        collegeIds: staffForm.collegeIds,
        sendResetEmail: staffForm.sendResetEmail,
      });
      setMsg(
        res.resetEmailSent
          ? `Created college staff login (${staffForm.email}) and emailed a set-password link.`
          : `Created college staff login: ${staffForm.email}`,
      );
      setStaffForm((p) => ({ ...p, name: '', email: '', password: '' }));
      await load();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to create staff login');
    }
  }

  function openEditUserModal(u: AdminStaffRow) {
    setErrMsg('');
    setShowEditPassword(false);
    setEditingUser(u);
    const assigned =
      u.collegeIds && u.collegeIds.length > 0
        ? u.collegeIds
        : u.colleges && u.colleges.length > 0
          ? u.colleges.map((c) => c.id)
          : u.collegeId
            ? [u.collegeId]
            : colleges[0]?.id
              ? [colleges[0].id]
              : [];
    setEditForm({
      name: u.name,
      email: u.email,
      role: u.role,
      collegeIds: assigned,
      isActive: u.isActive,
      newPassword: '',
    });
  }

  async function handleSaveEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setMsg('');
    setErrMsg('');
    if (editForm.role === 'COLLEGE_STAFF' && editForm.collegeIds.length === 0) {
      setErrMsg('Please assign at least one college for COLLEGE_STAFF.');
      return;
    }
    setSavingUser(true);
    try {
      await api.patch(`/admin/auth/users/${editingUser.id}`, {
        name: editForm.name,
        email: editForm.email,
        role: editForm.role,
        collegeIds: editForm.role === 'SUPER_ADMIN' ? [] : editForm.collegeIds,
        isActive: editForm.isActive,
        ...(editForm.newPassword.trim() ? { newPassword: editForm.newPassword.trim() } : {}),
      });
      setMsg(
        editForm.newPassword.trim()
          ? `Updated details & set new password for ${editForm.email}`
          : `Updated user details for ${editForm.email}`,
      );
      setEditingUser(null);
      await load();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to update user');
    } finally {
      setSavingUser(false);
    }
  }

  async function handleSendResetLink(u: AdminStaffRow) {
    setMsg('');
    setErrMsg('');
    setSendingLinkId(u.id);
    try {
      const res = await api.post<{ message: string }>(`/admin/auth/users/${u.id}/reset-password`, {
        mode: 'EMAIL_LINK',
      });
      setMsg(res.message);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to send reset link email');
    } finally {
      setSendingLinkId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Official Receipts &amp; Staff Access Management</h1>
        <p className="text-xs text-slate-500">Download official fee receipts and manage college-scoped staff logins</p>
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">{msg}</div>}
      {errMsg && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{errMsg}</div>}

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Issued Payment Receipts ({receipts.length})</h2>
          {loading && receipts.length > 0 && <InlineLoader label="Refreshing..." />}
        </div>
        {loading && receipts.length === 0 ? (
          <PageLoader label="Loading receipts..." className="py-10" />
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[680px] text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr className="text-slate-500">
                    <th className="py-2.5 px-3">Receipt No</th>
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-3">College</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3">Collected By</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receipts.slice((page - 1) * pageSize, page * pageSize).map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{r.receiptNo}</td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => setSelectedStudentId(r.student.id)}
                          className="font-semibold text-indigo-700 hover:underline"
                        >
                          {r.student.studentName}
                        </button>{' '}
                        <span className="text-slate-500">({r.student.registrationNo})</span>
                      </td>
                      <td className="py-2.5 px-3">{r.college.code}</td>
                      <td className="py-2.5 px-3">{r.paymentMode}</td>
                      <td className="py-2.5 px-3">
                        {r.collectedBy?.name ? (
                          <div>
                            <span className="font-medium text-slate-800">{r.collectedBy.name}</span>{' '}
                            <span className="text-[10px] text-slate-500">
                              ({r.collectedBy.role === 'SUPER_ADMIN' ? 'Admin' : 'Staff'})
                            </span>
                          </div>
                        ) : r.paymentMode === 'UPI_GATEWAY' ? (
                          <span className="text-slate-500">Online (ICICI)</span>
                        ) : (
                          <span className="text-slate-400">Import / System</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold">₹{r.amount.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3">
                        <a href={authenticatedFileUrl(`/receipts/${r.id}/pdf`)} target="_blank" rel="noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-100 text-indigo-700 font-semibold">
                          PDF ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                  {!loading && receipts.length === 0 && (
                    <tr><td colSpan={7} className="py-6 text-center text-slate-500">No live or counter receipts issued yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {receipts.length > 0 && (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={receipts.length}
                onPageChange={setPage}
                onPageSizeChange={(sz) => {
                  setPageSize(sz);
                  setPage(1);
                }}
                itemLabel="receipts"
              />
            )}
          </>
        )}
      </div>

      {admin?.role === 'SUPER_ADMIN' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900">College Staff Logins (RBAC Management)</h2>
          <form onSubmit={createStaff} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <input required placeholder="Staff Name*" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300" />
              <input required type="email" placeholder="Staff Email*" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300" />
              <div className="relative">
                <input
                  required
                  minLength={6}
                  type={showCreatePassword ? 'text' : 'password'}
                  placeholder="Password* (min 6 chars)"
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-300"
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword((p) => !p)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                >
                  {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button type="submit" className="px-3 py-2 rounded-xl brand-grad text-white font-semibold">+ Create Staff</button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">
                  Assign Colleges* ({staffForm.collegeIds.length} selected)
                </span>
                <div className="flex gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setStaffForm((p) => ({ ...p, collegeIds: colleges.map((c) => c.id) }))}
                    className="text-indigo-700 font-semibold hover:underline"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffForm((p) => ({ ...p, collegeIds: [] }))}
                    className="text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {colleges.map((c) => {
                  const checked = staffForm.collegeIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                        checked ? 'bg-indigo-50 border-indigo-300 text-indigo-900' : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setStaffForm((p) => ({
                            ...p,
                            collegeIds: toggleCollegeSelection(p.collegeIds, c.id),
                          }))
                        }
                      />
                      <span className="truncate">
                        <strong>{c.code}</strong> — {c.name}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={staffForm.sendResetEmail}
                onChange={(e) => setStaffForm({ ...staffForm, sendResetEmail: e.target.checked })}
              />
              <span>Also send &ldquo;Set New Password&rdquo; link to staff email on creation</span>
            </label>
          </form>

          <div className="space-y-1.5 text-xs">
            {users.map((u) => {
              const assignedLabels =
                u.role === 'SUPER_ADMIN'
                  ? 'All 6 Colleges'
                  : u.colleges && u.colleges.length > 0
                    ? u.colleges.map((c) => c.code).join(', ')
                    : u.college?.code || 'None';
              return (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <div>
                  <strong>{u.name}</strong> ({u.email}) — {u.role} ({assignedLabels})
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md font-semibold ${
                      u.isActive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {u.isActive ? 'Active' : 'Inactive'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditUserModal(u)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 inline-flex items-center gap-1 font-medium text-slate-700"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit / Password
                  </button>
                  <button
                    type="button"
                    disabled={!u.isActive || sendingLinkId === u.id}
                    onClick={() => handleSendResetLink(u)}
                    className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 inline-flex items-center gap-1 font-medium text-indigo-700"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {sendingLinkId === u.id ? 'Sending...' : 'Reset Link'}
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveEditUser} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Edit Staff / Admin User</h3>
                <p className="text-[11px] text-slate-500">Update user details, status, or set a new password directly</p>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="font-semibold text-slate-700">Full Name*</label>
              <input
                required
                minLength={2}
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700">Email Address*</label>
              <input
                required
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-slate-700">Role</label>
                <select
                  value={editForm.role}
                  disabled={editingUser.id === admin?.id}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as 'SUPER_ADMIN' | 'COLLEGE_STAFF' })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100"
                >
                  <option value="COLLEGE_STAFF">COLLEGE_STAFF</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Account Status</label>
                <select
                  value={editForm.isActive ? 'ACTIVE' : 'INACTIVE'}
                  disabled={editingUser.id === admin?.id}
                  onChange={(e) => setEditForm({ ...editForm, isActive: e.target.value === 'ACTIVE' })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 disabled:bg-slate-100"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>

            {editForm.role === 'COLLEGE_STAFF' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700">Assigned Colleges* ({editForm.collegeIds.length} selected)</label>
                  <button
                    type="button"
                    onClick={() => setEditForm((p) => ({ ...p, collegeIds: colleges.map((c) => c.id) }))}
                    className="text-[11px] text-indigo-700 font-semibold hover:underline"
                  >
                    Select All
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1.5 p-2 rounded-xl border border-slate-200 bg-slate-50">
                  {colleges.map((c) => {
                    const checked = editForm.collegeIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                          checked ? 'bg-indigo-50 border-indigo-300 text-indigo-900' : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setEditForm((p) => ({
                              ...p,
                              collegeIds: toggleCollegeSelection(p.collegeIds, c.id),
                            }))
                          }
                        />
                        <span className="truncate">
                          <strong>{c.code}</strong> — {c.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="font-semibold text-slate-700">Set New Password (optional)</label>
              <div className="relative mt-1">
                <input
                  type={showEditPassword ? 'text' : 'password'}
                  minLength={6}
                  placeholder="Leave blank to keep existing password"
                  value={editForm.newPassword}
                  onChange={(e) => setEditForm({ ...editForm, newPassword: e.target.value })}
                  className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-300"
                />
                <button
                  type="button"
                  onClick={() => setShowEditPassword((p) => !p)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                >
                  {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setEditingUser(null)} className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600">
                Cancel
              </button>
              <button type="submit" disabled={savingUser} className="px-4 py-2 rounded-xl brand-grad text-white font-semibold disabled:opacity-60">
                {savingUser ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <StudentDetailModal studentId={selectedStudentId} onClose={() => setSelectedStudentId(null)} />
    </div>
  );
}
