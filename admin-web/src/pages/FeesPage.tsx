import React, { useEffect, useState } from 'react';
import { api, authenticatedFileUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function FeesPage() {
  const { selectedCollegeId } = useAuth();
  const [students, setStudents] = useState<any[]>([]);
  const [customForm, setCustomForm] = useState({ studentId: '', title: '', amount: '', isReceipted: true, referenceNote: '' });
  const [payForm, setPayForm] = useState({ studentId: '', amount: '', paymentMode: 'OFFLINE_CASH', referenceNote: '' });
  const [message, setMessage] = useState('');
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function loadStudents() {
    const q = selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
    const res = await api.get<{ students: any[] }>(`/admin/students${q}`);
    setStudents(res.students);
    if (res.students[0]) {
      setCustomForm((p) => ({ ...p, studentId: p.studentId || res.students[0].id }));
      setPayForm((p) => ({ ...p, studentId: p.studentId || res.students[0].id }));
    }
  }

  useEffect(() => {
    loadStudents().catch(() => {});
  }, [selectedCollegeId]);

  async function submitCustomCharge(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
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
      await loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add charge');
    }
  }

  async function submitOfflinePay(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setReceiptId(null);
    try {
      const res = await api.post<{ receipt: { id: string; receiptNo: string; amount: number } }>('/admin/fees/offline-payment', {
        studentId: payForm.studentId,
        amount: Number(payForm.amount),
        paymentMode: payForm.paymentMode,
        referenceNote: payForm.referenceNote,
      });
      setMessage(`Offline payment recorded! Receipt No: ${res.receipt.receiptNo}`);
      setReceiptId(res.receipt.id);
      setPayForm((p) => ({ ...p, amount: '', referenceNote: '' }));
      await loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment');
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
            <select required value={customForm.studentId} onChange={(e) => setCustomForm({ ...customForm, studentId: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300">
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.registrationNo} — {s.studentName} (Pending: ₹{s.pendingFee})</option>
              ))}
            </select>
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
          <button type="submit" className="w-full py-2.5 rounded-xl brand-grad text-white font-semibold">Add Fee Charge</button>
        </form>

        {/* Offline Counter Payment */}
        <form onSubmit={submitOfflinePay} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Record Offline / Counter Payment</h2>
          <div>
            <label className="font-semibold text-slate-600">Select Student*</label>
            <select required value={payForm.studentId} onChange={(e) => setPayForm({ ...payForm, studentId: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300">
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.registrationNo} — {s.studentName} (Pending: ₹{s.pendingFee})</option>
              ))}
            </select>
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
          <button type="submit" className="w-full py-2.5 rounded-xl emerald-grad text-white font-semibold">Record Payment &amp; Issue PDF Receipt</button>
        </form>
      </div>
    </div>
  );
}
