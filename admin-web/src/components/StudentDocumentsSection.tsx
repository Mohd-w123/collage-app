import { useEffect, useState } from 'react';
import { Check, ExternalLink, FileUp, Pencil, Trash2, X } from 'lucide-react';
import { api, authenticatedFileUrl } from '../lib/api';
import { InlineLoader } from './Loader';

export interface ChecklistDocItem {
  documentTypeId: string;
  code: string;
  name: string;
  description?: string | null;
  isMandatory: boolean;
  submission: {
    id: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    originalName: string | null;
    mimeType: string | null;
    fileSizeBytes?: number | null;
    adminRemarks: string | null;
    uploadedAt: string;
    reviewedAt?: string | null;
    hasFile: boolean;
  } | null;
}

interface StudentDocumentsSectionProps {
  studentId: string;
  onChanged?: () => void;
}

function statusPillClass(status: string) {
  if (status === 'APPROVED') return 'bg-emerald-100 text-emerald-700';
  if (status === 'REJECTED') return 'bg-rose-100 text-rose-700';
  return 'bg-amber-100 text-amber-700';
}

export function StudentDocumentsSection({ studentId, onChanged }: StudentDocumentsSectionProps) {
  const [checklist, setChecklist] = useState<ChecklistDocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyDocTypeId, setBusyDocTypeId] = useState<string | null>(null);
  const [autoApproveUpload, setAutoApproveUpload] = useState(true);
  const [rejectingDocId, setRejectingDocId] = useState<string | null>(null);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadChecklist() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<{ checklist: ChecklistDocItem[] }>(`/admin/documents/student/${studentId}`);
      setChecklist(res.checklist);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student documents');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (studentId) loadChecklist();
  }, [studentId]);

  async function handleFileSelect(documentTypeId: string, docName: string, file: File | null) {
    if (!file) return;
    setError('');
    setMessage('');
    setBusyDocTypeId(documentTypeId);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('status', autoApproveUpload ? 'APPROVED' : 'PENDING');
      await api.post(`/admin/documents/student/${studentId}/${documentTypeId}/upload`, fd);
      setMessage(`Saved "${docName}" (${autoApproveUpload ? 'Approved' : 'Pending Review'}).`);
      await loadChecklist();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to upload ${docName}`);
    } finally {
      setBusyDocTypeId(null);
    }
  }

  async function handleVerify(submissionId: string, status: 'APPROVED' | 'REJECTED', remarks?: string) {
    setError('');
    setMessage('');
    setBusyDocTypeId(submissionId);
    try {
      await api.patch(`/admin/documents/${submissionId}/verify`, { status, adminRemarks: remarks });
      setRejectingDocId(null);
      setRejectRemarks('');
      setMessage(`Document marked as ${status}.`);
      await loadChecklist();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update document status');
    } finally {
      setBusyDocTypeId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteItem) return;
    setError('');
    setMessage('');
    setBusyDocTypeId(confirmDeleteItem.id);
    try {
      await api.delete(`/admin/documents/${confirmDeleteItem.id}`);
      setMessage(`Deleted "${confirmDeleteItem.name}".`);
      setConfirmDeleteItem(null);
      await loadChecklist();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document');
    } finally {
      setBusyDocTypeId(null);
    }
  }

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-slate-800">Student Documents (Upload / Edit / Verify / Delete)</div>
        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={autoApproveUpload}
            onChange={(e) => setAutoApproveUpload(e.target.checked)}
          />
          Auto-approve admin uploads
        </label>
      </div>

      {error && <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}
      {message && <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">{message}</div>}

      {loading ? (
        <InlineLoader label="Loading checklist..." />
      ) : checklist.length === 0 ? (
        <div className="text-slate-500 py-2">No document checklist rules configured for this course yet.</div>
      ) : (
        <div className="space-y-2">
          {checklist.map((item) => {
            const sub = item.submission;
            const isBusy = busyDocTypeId === item.documentTypeId || (sub ? busyDocTypeId === sub.id : false);
            return (
              <div key={item.documentTypeId} className="bg-white rounded-xl border border-slate-200 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-900">{item.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {item.isMandatory ? 'Mandatory' : 'Optional'}
                      </span>
                      {sub ? (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${statusPillClass(sub.status)}`}>
                          {sub.status}
                        </span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">Not Uploaded</span>
                      )}
                    </div>
                    {sub && (
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {sub.originalName || 'Legacy Pre-Approved'}
                        {sub.adminRemarks ? ` · Remarks: ${sub.adminRemarks}` : ''}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {sub?.hasFile && (
                      <a
                        href={authenticatedFileUrl(`/documents/${sub.id}/file`)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-indigo-700 font-semibold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> View
                      </a>
                    )}

                    <label className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold inline-flex items-center gap-1 cursor-pointer">
                      {sub ? <Pencil className="w-3 h-3" /> : <FileUp className="w-3 h-3" />}
                      <span>{isBusy ? 'Saving...' : sub ? 'Edit / Replace' : 'Upload'}</span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        disabled={isBusy}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          e.target.value = '';
                          handleFileSelect(item.documentTypeId, item.name, file);
                        }}
                      />
                    </label>

                    {sub && sub.status !== 'APPROVED' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleVerify(sub.id, 'APPROVED')}
                        className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" /> Approve
                      </button>
                    )}

                    {sub && sub.status !== 'REJECTED' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingDocId(rejectingDocId === sub.id ? null : sub.id);
                          setRejectRemarks(sub.adminRemarks || '');
                        }}
                        className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-semibold inline-flex items-center gap-1"
                      >
                        <X className="w-3 h-3" /> Reject
                      </button>
                    )}

                    {sub && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteItem({ id: sub.id, name: item.name })}
                        className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold inline-flex items-center gap-1"
                        title="Delete uploaded document"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    )}
                  </div>
                </div>

                {sub && rejectingDocId === sub.id && (
                  <div className="flex gap-1.5 pt-1 border-t border-slate-100">
                    <input
                      value={rejectRemarks}
                      onChange={(e) => setRejectRemarks(e.target.value)}
                      placeholder="Enter reason for rejection..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !rejectRemarks.trim()}
                      onClick={() => handleVerify(sub.id, 'REJECTED', rejectRemarks)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-50"
                    >
                      Confirm Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {confirmDeleteItem && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-3 text-xs">
            <h4 className="text-sm font-bold text-slate-900">Delete Student Document?</h4>
            <p className="text-slate-600">
              Remove <strong>{confirmDeleteItem.name}</strong> and its stored file permanently? The student or staff can re-upload it later if needed.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold"
              >
                Delete Document
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
