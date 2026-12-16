import { useEffect, useState } from 'react';
import { FileUp, Trash2 } from 'lucide-react';
import { api, authenticatedFileUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { InlineLoader, PageLoader } from '../components/Loader';
import { StudentSearchSelect } from '../components/StudentSearchSelect';
import { StudentDocumentsSection } from '../components/StudentDocumentsSection';

export function DocumentsPage() {
  const { selectedCollegeId } = useAuth();
  const [docs, setDocs] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [selected, setSelected] = useState<any>(null);
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState<any>(null);
  const [lookupStudentId, setLookupStudentId] = useState('');
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  async function loadQueue(keepSelectedId?: string) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCollegeId !== 'ALL') params.set('collegeId', selectedCollegeId);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      const res = await api.get<{ documents: any[] }>(`/admin/documents/queue?${params.toString()}`);
      setDocs(res.documents);
      const matched = keepSelectedId ? res.documents.find((d) => d.id === keepSelectedId) : null;
      setSelected(matched || res.documents[0] || null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQueue().catch((e) => setError(e.message));
  }, [selectedCollegeId, statusFilter]);

  async function verify(status: 'APPROVED' | 'REJECTED') {
    if (!selected) return;
    setError('');
    setBanner('');
    setVerifying(true);
    try {
      await api.patch(`/admin/documents/${selected.id}/verify`, { status, adminRemarks: remarks });
      setRemarks('');
      setBanner(`Marked ${selected.documentType.name} as ${status}.`);
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setVerifying(false);
    }
  }

  async function handleReplaceSelected(file: File | null) {
    if (!selected || !file) return;
    setError('');
    setBanner('');
    setVerifying(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('status', selected.status === 'REJECTED' ? 'PENDING' : selected.status);
      const res = await api.post<{ document: any }>(
        `/admin/documents/student/${selected.student.id}/${selected.documentTypeId}/upload`,
        fd,
      );
      setBanner(`Replaced file for ${selected.student.studentName} — ${selected.documentType.name}.`);
      await loadQueue(res.document?.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Replace file failed');
    } finally {
      setVerifying(false);
    }
  }

  async function handleConfirmDeleteSelected() {
    if (!deletingDoc) return;
    setError('');
    setBanner('');
    setVerifying(true);
    try {
      await api.delete(`/admin/documents/${deletingDoc.id}`);
      setBanner(`Deleted ${deletingDoc.documentType.name} for ${deletingDoc.student.studentName}.`);
      setDeletingDoc(null);
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Document Verification &amp; Upload Management</h1>
          <p className="text-xs text-slate-500">Approve, reject, upload, replace, or delete student documents</p>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs">
          <option value="PENDING">Pending Only</option>
          <option value="REJECTED">Rejected</option>
          <option value="APPROVED">Approved</option>
          <option value="ALL">All Submissions</option>
        </select>
      </div>

      {/* Quick Student Lookup for Direct Admin/Staff Upload, Edit & Delete */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Manage Any Student&apos;s Documents Directly</h2>
            <p className="text-slate-500">Search a student to upload missing documents, edit/replace files, or delete documents</p>
          </div>
          <div className="w-full sm:w-80">
            <StudentSearchSelect
              value={lookupStudentId}
              collegeId={selectedCollegeId}
              onChange={(id) => setLookupStudentId(id)}
              placeholder="Search student by Reg No, Name, Mobile..."
            />
          </div>
        </div>
        {lookupStudentId && (
          <StudentDocumentsSection studentId={lookupStudentId} onChanged={() => loadQueue(selected?.id).catch(() => {})} />
        )}
      </div>

      {banner && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">{banner}</div>}
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-2 max-h-[70vh] overflow-y-auto">
          {loading && docs.length === 0 ? (
            <PageLoader label="Loading documents..." className="py-10" />
          ) : (
            <>
              {loading && (
                <div className="px-2 py-1">
                  <InlineLoader label="Refreshing queue..." />
                </div>
              )}
              {docs.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setSelected(d)}
                  className={`w-full text-left p-3 rounded-xl border text-xs space-y-1 ${
                    selected?.id === d.id ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{d.student.studentName} · {d.documentType.name}</span>
                    <span className={d.status === 'APPROVED' ? 'text-emerald-600' : d.status === 'REJECTED' ? 'text-rose-600' : 'text-amber-600'}>
                      {d.status}
                    </span>
                  </div>
                  <div className="text-slate-500">{d.student.college.code} · {d.student.registrationNo}</div>
                </button>
              ))}
              {!loading && docs.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500">No documents in this status.</div>
              )}
            </>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
          {selected ? (
            <>
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">{selected.student.studentName} — {selected.documentType.name}</h2>
                  <p className="text-xs text-slate-500">{selected.originalName || 'Legacy Pre-Approved'} · {selected.mimeType || 'N/A'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {selected.fileKey && (
                    <a
                      href={authenticatedFileUrl(`/documents/${selected.id}/file`)}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-100 font-semibold text-indigo-700"
                    >
                      Open Full File ↗
                    </a>
                  )}
                  <label className="px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 font-semibold inline-flex items-center gap-1 cursor-pointer">
                    <FileUp className="w-3.5 h-3.5" />
                    Replace File
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      disabled={verifying}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        e.target.value = '';
                        handleReplaceSelected(file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => setDeletingDoc(selected)}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              {selected.fileKey ? (
                selected.mimeType === 'application/pdf' ? (
                  <iframe
                    src={authenticatedFileUrl(`/documents/${selected.id}/file`)}
                    className="w-full h-72 rounded-xl border border-slate-200"
                    title="Document Preview"
                  />
                ) : (
                  <img
                    src={authenticatedFileUrl(`/documents/${selected.id}/file`)}
                    alt={selected.documentType.name}
                    className="w-full max-h-72 object-contain rounded-xl border border-slate-200 bg-slate-50"
                  />
                )
              ) : (
                <div className="h-40 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-xs text-slate-500">
                  Pre-verified physically via Legacy Import (no file uploaded)
                </div>
              )}

              <div className="space-y-2 text-xs">
                <input
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Admin Remarks (Required when rejecting)..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
                <div className="flex gap-2">
                  <button
                    disabled={verifying}
                    onClick={() => verify('APPROVED')}
                    className="px-4 py-2 rounded-xl emerald-grad text-white font-semibold disabled:opacity-60"
                  >
                    {verifying ? 'Saving...' : 'Approve Document'}
                  </button>
                  <button
                    disabled={verifying}
                    onClick={() => verify('REJECTED')}
                    className="px-4 py-2 rounded-xl bg-rose-600 text-white font-semibold disabled:opacity-60"
                  >
                    {verifying ? 'Saving...' : 'Reject with Remarks'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">Select a submission from the queue to inspect.</div>
          )}
        </div>
      </div>

      {deletingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Delete Uploaded Document?</h3>
            <p className="text-slate-600">
              Delete <strong>{deletingDoc.documentType.name}</strong> for{' '}
              <strong>{deletingDoc.student.studentName}</strong> ({deletingDoc.student.registrationNo})?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingDoc(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={verifying}
                onClick={handleConfirmDeleteSelected}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold"
              >
                {verifying ? 'Deleting...' : 'Delete Document'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
