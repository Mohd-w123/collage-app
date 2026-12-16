import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { PageLoader } from './Loader';
import { StudentDocumentsSection } from './StudentDocumentsSection';

interface StudentDetailModalProps {
  studentId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
}

function statusBadgeClass(status: string) {
  if (status === 'APPROVED') return 'bg-emerald-100 text-emerald-700';
  if (status === 'REJECTED') return 'bg-rose-100 text-rose-700';
  return 'bg-amber-100 text-amber-700';
}

  export function StudentDetailModal({ studentId, onClose, onUpdated }: StudentDetailModalProps) {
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
          {loading && <PageLoader label="Loading student ledger..." className="py-8" />}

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
                    {data.student.registrationNo}
                    {data.student.enrollmentNo ? ` · Enrollment: ${data.student.enrollmentNo}` : ''}
                    {' · '}
                    {data.student.college.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Student Mobile: <span className="font-mono text-slate-700">{data.student.studentMobile}</span>
                    {' · '}
                    Guardian Mobile:{' '}
                    <span className="font-mono text-slate-700">{data.student.guardianMobile || 'Not provided'}</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Father: <span className="text-slate-700">{data.student.fatherName}</span>
                    {data.student.motherName ? (
                      <>
                        {' · '}Mother: <span className="text-slate-700">{data.student.motherName}</span>
                      </>
                    ) : null}
                    {data.student.gender ? (
                      <>
                        {' · '}Gender: <span className="text-slate-700">{data.student.gender}</span>
                      </>
                    ) : null}
                    {data.student.category ? (
                      <>
                        {' · '}Category: <span className="text-slate-700 font-semibold">{data.student.category}</span>
                      </>
                    ) : null}
                  </p>
                  {data.student.address && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      Address: <span className="text-slate-700">{data.student.address}</span>
                    </p>
                  )}
                </div>
                <button type="button" onClick={onClose} className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200">
                  Close
                </button>
              </div>

              {data.student.accountStatus && data.student.accountStatus !== 'ACTIVE' && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-0.5">
                  <div className="font-bold">
                    Status: {data.student.accountStatus}
                    {data.student.droppedOutAt && (
                      <span className="ml-2 font-normal text-rose-600">
                        ({new Date(data.student.droppedOutAt).toLocaleDateString('en-IN')})
                      </span>
                    )}
                  </div>
                  {data.student.dropoutReason && (
                    <div>
                      <span className="font-semibold">Reason: </span>
                      {data.student.dropoutReason}
                    </div>
                  )}
                </div>
              )}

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

              <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100 space-y-2 text-xs">
                <div className="font-bold text-slate-700">Referral &amp; Waiver Details</div>

                {data.student.referralReceived ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-indigo-100">
                    <div>
                      <span className="text-slate-500">Referred By: </span>
                      <span className="font-semibold text-slate-900">
                        {data.student.referralReceived.referrerStudent?.studentName}
                      </span>
                      <span className="ml-1.5 font-mono text-slate-500">
                        ({data.student.referralReceived.referrerStudent?.registrationNo})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">Referral Waiver:</span>
                      <span className="font-bold text-slate-900">
                        ₹{Number(data.student.referralReceived.waiverAmount || 0).toLocaleString('en-IN')}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${statusBadgeClass(
                          data.student.referralReceived.status
                        )}`}
                      >
                        {data.student.referralReceived.status}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500">
                    Referred By: <span className="font-medium text-slate-700">None</span> · Referral Waiver:{' '}
                    <span className="font-medium text-slate-700">₹0</span>
                  </div>
                )}

                {Array.isArray(data.student.referralsGiven) && data.student.referralsGiven.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <div className="text-[11px] font-semibold text-slate-600">Referrals Given (Waiver Credited to This Student)</div>
                    {data.student.referralsGiven.map((ref: any) => (
                      <div
                        key={ref.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-lg border border-indigo-100"
                      >
                        <div>
                          <span className="text-slate-500">Referred: </span>
                          <span className="font-semibold text-slate-900">{ref.referredStudent?.studentName}</span>
                          <span className="ml-1.5 font-mono text-slate-500">
                            ({ref.referredStudent?.registrationNo})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-emerald-700">
                            ₹{Number(ref.waiverAmount || 0).toLocaleString('en-IN')}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${statusBadgeClass(ref.status)}`}>
                            {ref.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <StudentDocumentsSection studentId={data.student.id} onChanged={onUpdated} />

              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-slate-700">Fee Ledger Entries (Including Admin-Only Non-Receipted)</div>
                {data.feeSummary.entries.map((e: any) => (
                  <div key={e.id} className="flex justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100">
                    <div>
                      <span>
                        {e.title}{' '}
                        {!e.isStudentVisible && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px]">Admin-Only</span>
                        )}
                      </span>
                      {e.createdByName && (
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Collected / Added by: <span className="font-medium text-slate-700">{e.createdByName}</span>
                          {e.createdByRole ? ` (${e.createdByRole === 'SUPER_ADMIN' ? 'Admin' : 'Staff'})` : ''}
                        </div>
                      )}
                    </div>
                    <span className="font-semibold shrink-0">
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
