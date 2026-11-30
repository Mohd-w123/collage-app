import { useEffect, useState } from 'react';
import { api } from '../lib/api';

interface StudentDetailModalProps {
  studentId: string | null;
  onClose: () => void;
}

export function StudentDetailModal({ studentId, onClose }: StudentDetailModalProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!studentId) {
      setData(null);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    api
      .get(`/admin/students/${studentId}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load student details'))
      .finally(() => setLoading(false));
  }, [studentId]);

  if (!studentId) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {loading && <div className="py-8 text-center text-xs text-slate-500">Loading student ledger...</div>}

        {error && (
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">Student Details</h3>
              <button type="button" onClick={onClose} className="text-xs px-2.5 py-1 rounded-lg bg-slate-100">
                Close
              </button>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
          </div>
        )}

        {!loading && !error && data && (
          <>
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-base font-bold text-slate-900">{data.student.studentName}</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {data.student.registrationNo} · {data.student.college.name}
                </p>
              </div>
              <button type="button" onClick={onClose} className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200">
                Close
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Total Charges</div>
                <div className="text-base font-bold">₹{data.feeSummary.totalCharges.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-emerald-700">Paid + Waivers</div>
                <div className="text-base font-bold text-emerald-800">₹{data.feeSummary.totalCredits.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-amber-700">Pending Balance</div>
                <div className="text-base font-bold text-amber-800">₹{data.feeSummary.pendingFee.toLocaleString('en-IN')}</div>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="font-bold text-slate-700">Fee Ledger Entries (Including Admin-Only Non-Receipted)</div>
              {data.feeSummary.entries.map((e: any) => (
                <div key={e.id} className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                  <span>
                    {e.title}{' '}
                    {!e.isStudentVisible && (
                      <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px]">Admin-Only</span>
                    )}
                  </span>
                  <span className="font-semibold">
                    {e.direction === 'CREDIT' ? '− ' : ''}₹{e.amount.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
