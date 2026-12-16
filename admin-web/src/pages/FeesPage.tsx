import React, { useEffect, useState } from 'react';
import { Loader2, UserCheck } from 'lucide-react';
import { api, authenticatedFileUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StudentSearchSelect } from '../components/StudentSearchSelect';
import { InlineLoader, PageLoader } from '../components/Loader';
import { Pagination } from '../components/Pagination';
import { StudentDetailModal } from '../components/StudentDetailModal';

interface OfflineCollectionRow {
  id: string;
  receiptNo: string;
  amount: number;
  paymentMode: string;
  issuedAt: string;
  referenceNote: string | null;
  college: { id: string; code: string; name: string };
  student: { id: string; registrationNo: string; studentName: string };
  collectedBy: { id: string; name: string; role: 'SUPER_ADMIN' | 'COLLEGE_STAFF' } | null;
}

export function FeesPage() {
  const { admin, selectedCollegeId } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [collections, setCollections] = useState<OfflineCollectionRow[]>([]);
  const [loadingCollections, setLoadingCollections] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [customForm, setCustomForm] = useState({ studentId: '', title: '', amount: '', isReceipted: true, referenceNote: '' });
  const [payForm, setPayForm] = useState({ studentId: '', amount: '', paymentMode: 'OFFLINE_CASH', referenceNote: '' });
  const [message, setMessage] = useState('');
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [customSubmitting, setCustomSubmitting] = useState(false);
  const [paySubmitting, setPaySubmitting] = useState(false);

  async function loadCollections() {
    setLoadingCollections(true);
    try {
      const q = selectedCollegeId && selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
      const res = await api.get<{ collections: OfflineCollectionRow[] }>(`/admin/fees/offline-payments${q}`);
      setCollections(res.collections);
    } finally {
      setLoadingCollections(false);
    }
  }

  useEffect(() => {
    setPage(1);
    loadCollections().catch(() => {});
  }, [selectedCollegeId]);

  async function submitCustomCharge(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setCustomSubmitting(true);
    try {
      await api.post('/admin/fees/custom-charge', {
        studentId: customForm.studentId,
        title: customForm.title,
        amount: Number(customForm.amount),
        isReceipted: customForm.isReceipted,
        referenceNote: customForm.referenceNote,
      });
      setMessage(
        customForm.isReceipted
          ? 'Custom fee added (Student-Visible & Receipted).'
          : 'Non-receipted internal fee recorded (Admin-Only, hidden from Student App).',
      );
      setCustomForm((p) => ({ ...p, title: '', amount: '', referenceNote: '' }));
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add charge');
    } finally {
      setCustomSubmitting(false);
    }
  }

  async function submitOfflinePay(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setReceiptId(null);
    setPaySubmitting(true);
    try {
      const res = await api.post<{
        receipt: { id: string; receiptNo: string; amount: number; collectedBy?: { name: string } };
      }>('/admin/fees/offline-payment', {
        studentId: payForm.studentId,
        amount: Number(payForm.amount),
        paymentMode: payForm.paymentMode,
        referenceNote: payForm.referenceNote,
      });
      const collectorLabel = res.receipt.collectedBy?.name || admin?.name || 'Admin';
      setMessage(`Offline payment recorded! Receipt No: ${res.receipt.receiptNo} · Collected by: ${collectorLabel}`);
      setReceiptId(res.receipt.id);
      setPayForm((p) => ({ ...p, amount: '', referenceNote: '' }));
      setRefreshKey((k) => k + 1);
      await loadCollections();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setPaySubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Custom Fees, Non-Receipted Charges &amp; Counter Payments</h1>
        <p className="text-xs text-slate-500">Add student-visible custom fees, record Admin-only internal fees (Back Form/Migration/GAP/ITI Exam), or issue counter receipts</p>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex justify-between items-center">
          <span>{message}</span>
          {receiptId && (
            <a href={authenticatedFileUrl(`/receipts/${receiptId}/pdf`)} target="_blank" rel="noreferrer" className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-semibold">
              Download Receipt PDF
            </a>
          )}
        </div>
      )}
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Custom Fee / Non-Receipted Charge */}
        <form onSubmit={submitCustomCharge} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Add Custom Fee or Non-Receipted Charge</h2>
          <div>
            <label className="font-semibold text-slate-600">Select Student*</label>
            <StudentSearchSelect
              key={`c-${refreshKey}`}
              required
              collegeId={selectedCollegeId}
              value={customForm.studentId}
              onChange={(studentId) => setCustomForm({ ...customForm, studentId })}
              placeholder="Search student by Reg No, Name, Mobile..."
            />
          </div>
          <div>
            <label className="font-semibold text-slate-600">Fee Title* (e.g., Hostel Fee, Back Form Fee)</label>
            <input required value={customForm.title} onChange={(e) => setCustomForm({ ...customForm, title: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          <div>
            <label className="font-semibold text-slate-600">Amount (₹)*</label>
            <input required type="number" min={1} value={customForm.amount} onChange={(e) => setCustomForm({ ...customForm, amount: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          <label className="flex items-center gap-2 font-medium text-slate-700 pt-1">
            <input type="checkbox" checked={customForm.isReceipted} onChange={(e) => setCustomForm({ ...customForm, isReceipted: e.target.checked })} />
            Receipted &amp; Visible in Student App (uncheck for Admin-only Back Form / Migration / GAP / ITI Exam fees)
          </label>
          <button
            type="submit"
            disabled={customSubmitting}
            className="w-full py-2.5 rounded-xl brand-grad text-white font-semibold disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {customSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {customSubmitting ? 'Adding Fee Charge...' : 'Add Fee Charge'}
          </button>
        </form>

        {/* Offline Counter Payment */}
        <form onSubmit={submitOfflinePay} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Record Offline / Counter Payment</h2>
          <div>
            <label className="font-semibold text-slate-600">Select Student*</label>
            <StudentSearchSelect
              key={`c-${refreshKey}`}
              required
              collegeId={selectedCollegeId}
              value={payForm.studentId}
              onChange={(studentId) => setPayForm({ ...payForm, studentId })}
              placeholder="Search student by Reg No, Name, Mobile..."
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-semibold text-slate-600">Amount (₹)*</label>
              <input required type="number" min={1} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Mode*</label>
              <select value={payForm.paymentMode} onChange={(e) => setPayForm({ ...payForm, paymentMode: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300">
                <option value="OFFLINE_CASH">Cash</option>
                <option value="OFFLINE_BANK">Bank / Cheque</option>
              </select>
            </div>
          </div>
          <div>
            <label className="font-semibold text-slate-600">Reference Note</label>
            <input value={payForm.referenceNote} onChange={(e) => setPayForm({ ...payForm, referenceNote: e.target.value })} placeholder="Counter / DD / UTR ref" className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          {admin && (
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-900">
              <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>
                Collecting As: <strong>{admin.name}</strong> ({admin.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Staff'})
              </span>
            </div>
          )}
          <button
            type="submit"
            disabled={paySubmitting}
            className="w-full py-2.5 rounded-xl emerald-grad text-white font-semibold disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {paySubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {paySubmitting ? 'Recording Payment...' : 'Record Payment & Issue PDF Receipt'}
          </button>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Offline / Counter Fee Collections ({collections.length})</h2>
            <p className="text-[11px] text-slate-500">Shows which Admin or Staff collected each offline fee payment</p>
          </div>
          {loadingCollections && collections.length > 0 && <InlineLoader label="Refreshing..." />}
        </div>

        {loadingCollections && collections.length === 0 ? (
          <PageLoader label="Loading offline collections..." className="py-10" />
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[740px] text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3">Receipt No</th>
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-3">College</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3">Collected By</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {collections.slice((page - 1) * pageSize, page * pageSize).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{item.receiptNo}</td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => setSelectedStudentId(item.student.id)}
                          className="font-semibold text-indigo-700 hover:underline text-left"
                        >
                          {item.student.studentName}
                        </button>
                        <div className="font-mono text-[11px] text-slate-500">{item.student.registrationNo}</div>
                      </td>
                      <td className="py-2.5 px-3">{item.college.code}</td>
                      <td className="py-2.5 px-3">
                        <div>{item.paymentMode === 'OFFLINE_CASH' ? 'Cash' : 'Bank / Cheque'}</div>
                        {item.referenceNote && <div className="text-[11px] text-slate-500">{item.referenceNote}</div>}
                      </td>
                      <td className="py-2.5 px-3">
                        {item.collectedBy ? (
                          <div>
                            <span className="font-semibold text-slate-900">{item.collectedBy.name}</span>{' '}
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                              {item.collectedBy.role === 'SUPER_ADMIN' ? 'Admin' : 'Staff'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">System / Import</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-emerald-700">₹{item.amount.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-slate-500">
                        {new Date(item.issuedAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3">
                        <a
                          href={authenticatedFileUrl(`/receipts/${item.id}/pdf`)}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-slate-100 text-indigo-700 font-semibold"
                        >
                          PDF ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                  {!loadingCollections && collections.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-slate-500">
                        No offline counter fee collections recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {collections.length > 0 && (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={collections.length}
                onPageChange={setPage}
                onPageSizeChange={(sz) => {
                  setPageSize(sz);
                  setPage(1);
                }}
                itemLabel="collections"
              />
            )}
          </>
        )}
      </div>

      <StudentDetailModal studentId={selectedStudentId} onClose={() => setSelectedStudentId(null)} />
    </div>
  );
}
