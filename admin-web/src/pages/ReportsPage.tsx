import React, { useEffect, useState } from 'react';
import { api, authenticatedFileUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StudentDetailModal } from '../components/StudentDetailModal';
import { InlineLoader, PageLoader } from '../components/Loader';

export function ReportsPage() {
  const { admin, selectedCollegeId } = useAuth();
  const [receipts, setReceipts] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [colleges, setColleges] = useState<any[]>([]);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '', collegeId: '' });
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  async function load() {
    setLoading(true);
    try {
      const q = selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
      const recRes = await api.get<{ receipts: any[] }>(`/admin/reports/receipts${q}`);
      setReceipts(recRes.receipts);

        if (admin?.role === 'SUPER_ADMIN') {
          const [uRes, cRes] = await Promise.all([
            api.get<{ users: any[] }>('/admin/auth/users'),
            api.get<{ colleges: any[] }>('/admin/masters/colleges'),
          ]);
          setUsers(uRes.users);
          setColleges(cRes.colleges);
          if (cRes.colleges[0]) setStaffForm((p) => ({ ...p, collegeId: p.collegeId || cRes.colleges[0].id }));
        }
      } finally {
        setLoading(false);
      }
    }

  useEffect(() => {
      load().catch(() => { });
    }, [selectedCollegeId, admin?.role]);

    async function createStaff(e: React.FormEvent) {
      e.preventDefault();
      await api.post('/admin/auth/users', { ...staffForm, role: 'COLLEGE_STAFF' });
      setMsg(`Created college staff login: ${staffForm.email}`);
      setStaffForm((p) => ({ ...p, name: '', email: '', password: '' }));
      await load();
    }

    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Official Receipts &amp; Staff Access Management</h1>
          <p className="text-xs text-slate-500">Download official fee receipts and manage college-scoped staff logins</p>
        </div>

        {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">{msg}</div>}

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm overflow-x-auto">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900">Issued Payment Receipts ({receipts.length})</h2>
              {loading && receipts.length > 0 && <InlineLoader label="Refreshing..." />}
            </div>
            {loading && receipts.length === 0 ? (
              <PageLoader label="Loading receipts..." className="py-10" />
            ) : (
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Receipt No</th>
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3">College</th>
                    <th className="py-2 px-3">Mode</th>
                    <th className="py-2 px-3">Amount</th>
                    <th className="py-2 pl-3">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receipts.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 font-mono font-bold text-indigo-700">{r.receiptNo}</td>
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
                      <td className="py-2.5 px-3 font-bold">₹{r.amount.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 pl-3">
                        <a href={authenticatedFileUrl(`/receipts/${r.id}/pdf`)} target="_blank" rel="noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-100 text-indigo-700 font-semibold">
                          PDF ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                    {!loading && receipts.length === 0 && (
                  <tr><td colSpan={6} className="py-6 text-center text-slate-500">No live or counter receipts issued yet.</td></tr>
            )}
                </tbody>
              </table>
            )}
        </div>

        {admin?.role === 'SUPER_ADMIN' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900">College Staff Logins (RBAC Management)</h2>
            <form onSubmit={createStaff} className="grid grid-cols-1 md:grid-cols-5 gap-2 text-xs">
              <input required placeholder="Staff Name*" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300" />
              <input required type="email" placeholder="Staff Email*" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300" />
              <input required type="password" placeholder="Password*" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300" />
              <select required value={staffForm.collegeId} onChange={(e) => setStaffForm({ ...staffForm, collegeId: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300">
                {colleges.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
              <button type="submit" className="px-3 py-2 rounded-xl brand-grad text-white font-semibold">+ Create Staff</button>
            </form>
            <div className="space-y-1.5 text-xs">
              {users.map((u) => (
                <div key={u.id} className="flex justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span><strong>{u.name}</strong> ({u.email}) — {u.role} {u.college ? `(${u.college.code})` : '(All 6 Colleges)'}</span>
                  <span className={u.isActive ? 'text-emerald-600 font-semibold' : 'text-rose-600'}>{u.isActive ? 'Active' : 'Inactive'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <StudentDetailModal studentId={selectedStudentId} onClose={() => setSelectedStudentId(null)} />
      </div>
    );
  }
