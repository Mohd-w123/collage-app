import { useEffect, useState } from 'react';
import { Upload, Download, Loader2 } from 'lucide-react';
import { api, authenticatedFileUrl } from '../lib/api';
import { InlineLoader } from '../components/Loader';
import { Pagination } from '../components/Pagination';

export function ExcelImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<'SKIP' | 'UPDATE'>('SKIP');
  const [preview, setPreview] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [batches, setBatches] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewPageSize, setPreviewPageSize] = useState(25);

  async function loadBatches() {
    setLoadingBatches(true);
    try {
      const res = await api.get<{ batches: any[] }>('/admin/excel/batches');
      setBatches(res.batches);
    } finally {
      setLoadingBatches(false);
    }
  }

  useEffect(() => {
    loadBatches().catch(() => {});
  }, []);

  async function handlePreview() {
    if (!file) return;
    setError('');
    setResult(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post('/admin/excel/preview', fd);
      setPreview(res);
      setPreviewPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('duplicateMode', duplicateMode);
      const res = await api.post('/admin/excel/import', fd);
      setResult(res);
      setPreview(null);
      await loadBatches();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Bulk Student Excel Import (.xlsx)</h1>
          <p className="text-xs text-slate-500">Import existing students with historical paid/pending opening balances (never creates live payment transactions)</p>
        </div>
        <a
          href={authenticatedFileUrl('/admin/excel/template.xlsx')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
        >
          <Download className="w-3.5 h-3.5" /> Download Template (.xlsx)
        </a>
      </div>

      <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-slate-700 space-y-1">
        <div className="font-semibold text-indigo-900">Template Tips (Enrollment No &amp; Partial Receipt Breakup):</div>
        <div>
          Use <span className="font-mono bg-white px-1 rounded">Enrollment_No</span> for university/board enrollment numbers, and for partial previous payments list receipts in{' '}
          <span className="font-mono bg-white px-1 rounded">Last_Payment_Reference</span> as{' '}
          <span className="font-mono bg-white px-1 rounded">REC-101:5000:CASH:10-07-2025 | REC-102:10000:UPI:12-08-2025</span> (must sum to <span className="font-mono bg-white px-1 rounded">Previously_Paid_Amount</span>).
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-indigo-50 file:text-indigo-700 file:font-semibold"
          />
          <label className="flex items-center gap-1.5 font-medium">
            <input type="radio" checked={duplicateMode === 'SKIP'} onChange={() => setDuplicateMode('SKIP')} />
            Skip &amp; Report Duplicates (Default)
          </label>
          <label className="flex items-center gap-1.5 font-medium">
            <input type="radio" checked={duplicateMode === 'UPDATE'} onChange={() => setDuplicateMode('UPDATE')} />
            Update Existing Records
          </label>
        </div>

        <div className="flex gap-2">
          <button
            disabled={!file || busy}
            onClick={handlePreview}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold disabled:opacity-50"
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            1. Validate &amp; Preview
          </button>
          <button
            disabled={!file || busy}
            onClick={handleImport}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl brand-grad text-white text-xs font-semibold disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            2. Commit Import
          </button>
        </div>

        {preview && (
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="grid grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50">Total: <strong>{preview.totalRows}</strong></div>
              <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800">Valid New: <strong>{preview.validNewCount}</strong></div>
              <div className="p-3 rounded-xl bg-amber-50 text-amber-800">Duplicates: <strong>{preview.duplicateCount}</strong></div>
              <div className="p-3 rounded-xl bg-rose-50 text-rose-800">Errors: <strong>{preview.errorCount}</strong></div>
            </div>
            <div className="max-h-72 overflow-auto text-xs border border-slate-200 rounded-xl">
              <table className="w-full min-w-[640px] text-left">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500 shadow-[0_1px_0_0_#e2e8f0]">
                  <tr><th className="p-2">Row</th><th className="p-2">Reg No</th><th className="p-2">Enrollment No</th><th className="p-2">Name</th><th className="p-2">Receipts</th><th className="p-2">Validation</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.rows.slice((previewPage - 1) * previewPageSize, previewPage * previewPageSize).map((r: any) => (
                    <tr key={r.rowNumber}>
                      <td className="p-2">{r.rowNumber}</td>
                      <td className="p-2 font-mono">{r.registrationNo || <span className="text-slate-400 italic">Auto-generated</span>}</td>
                      <td className="p-2 font-mono text-slate-500">{r.enrollmentNo || '—'}</td>
                      <td className="p-2">{r.studentName}</td>
                      <td className="p-2">{r.receiptCount > 0 ? `${r.receiptCount} split` : 'Summary'}</td>
                      <td className="p-2">
                        {r.isValid ? (
                          r.isDuplicateInDb ? (
                            <span className="text-amber-600 font-semibold">
                              Duplicate ({r.matchedBy || 'Existing'})
                            </span>
                          ) : (
                            <span className="text-emerald-600 font-semibold">Valid</span>
                          )
                        ) : (
                          <span className="text-rose-600">{r.errors.join('; ')}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.rows.length > 0 && (
              <Pagination
                page={previewPage}
                pageSize={previewPageSize}
                total={preview.rows.length}
                onPageChange={setPreviewPage}
                onPageSizeChange={(sz) => {
                  setPreviewPageSize(sz);
                  setPreviewPage(1);
                }}
                itemLabel="preview rows"
              />
            )}
          </div>
        )}

        {result && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
            <div className="font-bold text-emerald-900">
              Import Finished: {result.batch.successCount} imported/updated · {result.batch.skippedCount} skipped · {result.batch.failedCount} failed
            </div>
            <a
              href={authenticatedFileUrl(`/admin/excel/batches/${result.batch.id}/report.xlsx`)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> Download Import Report (.xlsx)
            </a>
          </div>
        )}
      </div>

      {/* Past Import Batches */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <div className="font-bold text-slate-800">Recent Import Batches</div>
          {loadingBatches && <InlineLoader label="Loading history..." />}
        </div>
        {!loadingBatches && batches.length === 0 && (
          <div className="py-4 text-center text-slate-500">No Excel import batches run yet.</div>
        )}
        {batches.map((b) => (
          <div key={b.id} className="flex flex-wrap justify-between items-center p-2.5 rounded-xl bg-slate-50 border border-slate-100 gap-2">
            <div>
              <span className="font-semibold">{b.fileName}</span> ({b.duplicateMode}) ·{' '}
              <span className="text-emerald-700">{b.successCount} ok</span>,{' '}
              <span className="text-amber-700">{b.skippedCount} skipped</span>,{' '}
              <span className="text-rose-700">{b.failedCount} failed</span>
            </div>
            <a href={authenticatedFileUrl(`/admin/excel/batches/${b.id}/report.xlsx`)} className="text-indigo-700 font-semibold hover:underline">
              Download Report
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
