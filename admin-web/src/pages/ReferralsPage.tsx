import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StudentDetailModal } from '../components/StudentDetailModal';
import { InlineLoader, PageLoader } from '../components/Loader';

export function ReferralsPage() {
  const { selectedCollegeId } = useAuth();
  const [referrals, setReferrals] = useState<any[]>([]);
  const [colleges, setColleges] = useState<any[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const q = selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
      const [refRes, colRes] = await Promise.all([
        api.get<{ referrals: any[] }>(`/admin/referrals${q}`),
        api.get<{ colleges: any[] }>(`/admin/masters/colleges${q}`),
      ]);
      setReferrals(refRes.referrals);
      setColleges(colRes.colleges);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [selectedCollegeId]);

  async function review(id: string, status: 'APPROVED' | 'REJECTED') {
    setError('');
    try {
      await api.patch(`/admin/referrals/${id}/review`, { status });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed');
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Referral Waivers &amp; 6 ICICI Bank Accounts</h1>
        <p className="text-xs text-slate-500">Approved referral waivers credit the Referring Existing Student's fee balance</p>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">{error}</div>}

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm overflow-x-auto">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">Referral History &amp; Approvals</h2>
            {loading && referrals.length > 0 && <InlineLoader label="Refreshing..." />}
          </div>
          {loading && referrals.length === 0 ? (
            <PageLoader label="Loading referrals..." className="py-10" />
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Referring Student (Gets Waiver)</th>
                  <th className="py-2 px-3">New Admitted Student</th>
                  <th className="py-2 px-3">Waiver</th>
                  <th className="py-2 pl-3">Status / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {referrals.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => setSelectedStudentId(r.referrerStudent.id)}
                        className="font-semibold text-indigo-700 hover:underline text-left"
                      >
                        {r.referrerStudent.studentName}
                      </button>
                      <div className="font-mono text-slate-500">{r.referrerStudent.registrationNo}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => setSelectedStudentId(r.referredStudent.id)}
                        className="font-medium text-indigo-700 hover:underline text-left"
                      >
                        {r.referredStudent.studentName}
                      </button>
                      <div className="font-mono text-slate-500">{r.referredStudent.registrationNo}</div>
                    </td>
                    <td className="py-2.5 px-3 font-bold">₹{r.waiverAmount.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 pl-3">
                      {r.status === 'PENDING' ? (
                        <div className="flex gap-1.5">
                          <button onClick={() => review(r.id, 'APPROVED')} className="px-2.5 py-1 rounded-lg emerald-grad text-white font-semibold">Approve</button>
                          <button onClick={() => review(r.id, 'REJECTED')} className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 font-semibold">Reject</button>
                        </div>
                      ) : (
                        <span className={`font-semibold ${r.status === 'APPROVED' ? 'text-emerald-600' : 'text-rose-600'}`}>{r.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
                  {!loading && referrals.length === 0 && (
                <tr><td colSpan={4} className="py-6 text-center text-slate-500">No referrals recorded yet.</td></tr>
            )}
              </tbody>
            </table>
          )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-slate-900">6 Separate ICICI Payment Gateway Settlement Accounts</h2>
          {loading && colleges.length === 0 ? (
            <PageLoader label="Loading settlement accounts..." className="py-8" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {colleges.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-900">{c.code} — {c.name}</div>
                  <div className="text-emerald-700 font-medium">{c.iciciBankAccountLabel || 'Not Set'}</div>
                  <div className="font-mono text-slate-500">Merchant ID: {c.iciciMerchantId || 'Pending API'}</div>
                  <div className="text-slate-500">Receipt Prefix: {c.receiptPrefix}</div>
                </div>
              ))}
          </div>
        )}
      </div>

      <StudentDetailModal studentId={selectedStudentId} onClose={() => setSelectedStudentId(null)} />
    </div>
  );
}
