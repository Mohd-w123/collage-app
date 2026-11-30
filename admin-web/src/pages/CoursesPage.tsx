import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function CoursesPage() {
  const { admin, selectedCollegeId } = useAuth();
  const isSuperAdmin = admin?.role === 'SUPER_ADMIN';

  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [docRules, setDocRules] = useState<any[]>([]);
  const [allDocTypes, setAllDocTypes] = useState<any[]>([]);

  const [selectedDocTypeId, setSelectedDocTypeId] = useState('');
  const [addMandatory, setAddMandatory] = useState(true);
  const [showCreateDocType, setShowCreateDocType] = useState(false);
  const [newDocName, setNewDocName] = useState('');
  const [newDocDesc, setNewDocDesc] = useState('');
  const [error, setError] = useState('');

  async function loadRules(courseId: string) {
    const res = await api.get<{ rules: any[] }>(`/admin/masters/document-rules?courseId=${courseId}`);
    setDocRules(res.rules);
  }

  async function loadDocTypes() {
    const res = await api.get<{ documentTypes: any[] }>('/admin/masters/document-types');
    setAllDocTypes(res.documentTypes);
  }

  useEffect(() => {
    const q = selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
    Promise.all([api.get<{ courses: any[] }>(`/admin/masters/courses${q}`), loadDocTypes()]).then(([cRes]) => {
      setCourses(cRes.courses);
      if (cRes.courses[0]) setSelectedCourseId(cRes.courses[0].id);
    });
  }, [selectedCollegeId]);

  useEffect(() => {
    if (!selectedCourseId) return;
    loadRules(selectedCourseId).catch((e) => setError(e.message));
  }, [selectedCourseId]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);
  const attachedTypeIds = new Set(docRules.map((r) => r.documentTypeId));
  const availableDocTypes = allDocTypes.filter((dt) => !attachedTypeIds.has(dt.id));

  useEffect(() => {
    setSelectedDocTypeId(availableDocTypes[0]?.id || '');
  }, [selectedCourseId, docRules.length, allDocTypes.length]);

  async function toggleRule(rule: any, field: 'isMandatory' | 'isEnabled') {
    setError('');
    try {
      await api.put('/admin/masters/document-rules', {
        collegeId: rule.collegeId,
        courseId: rule.courseId,
        documentTypeId: rule.documentTypeId,
        isMandatory: field === 'isMandatory' ? !rule.isMandatory : rule.isMandatory,
        isEnabled: field === 'isEnabled' ? !rule.isEnabled : rule.isEnabled,
      });
      await loadRules(selectedCourseId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update rule');
    }
  }

  async function handleAddExistingDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourse || !selectedDocTypeId) return;
    setError('');
    try {
      await api.put('/admin/masters/document-rules', {
        collegeId: selectedCourse.collegeId,
        courseId: selectedCourse.id,
        documentTypeId: selectedDocTypeId,
        isMandatory: addMandatory,
        isEnabled: true,
      });
      await loadRules(selectedCourse.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add document');
    }
  }

  async function handleCreateAndAttachDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourse || !newDocName.trim()) return;
    setError('');
    try {
      const code = newDocName
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const res = await api.post<{ documentType: { id: string } }>('/admin/masters/document-types', {
        code,
        name: newDocName.trim(),
        description: newDocDesc.trim() || undefined,
      });
      await api.put('/admin/masters/document-rules', {
        collegeId: selectedCourse.collegeId,
        courseId: selectedCourse.id,
        documentTypeId: res.documentType.id,
        isMandatory: addMandatory,
        isEnabled: true,
      });
      setNewDocName('');
      setNewDocDesc('');
      setShowCreateDocType(false);
      await Promise.all([loadDocTypes(), loadRules(selectedCourse.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create document type');
    }
  }

  async function handleRemoveRule(ruleId: string) {
    setError('');
    try {
      await api.delete(`/admin/masters/document-rules/${ruleId}`);
      await loadRules(selectedCourseId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove document');
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Courses, Fee Structures &amp; Document Requirements</h1>
        <p className="text-xs text-slate-500">Configure mandatory/optional documents &amp; receipted vs. non-receipted fee rules per course</p>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5 max-h-[75vh] overflow-y-auto">
          <h2 className="text-sm font-bold text-slate-800">Courses &amp; Trades ({courses.length})</h2>
          {courses.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCourseId(c.id)}
              className={`w-full text-left p-3 rounded-xl border text-xs space-y-1 transition ${selectedCourseId === c.id ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
                }`}
            >
              <div className="flex justify-between font-bold text-slate-900">
                <span>{c.college.code} · {c.name}</span>
                <span className="text-indigo-700">{c.durationYears} Yr(s)</span>
              </div>
              <div className="text-slate-500">{c.admissionType} · Code: {c.code}</div>
              {c.feeStructures?.[0] && (
                <div className="text-slate-700 pt-1">
                  {c.feeStructures[0].feeHeads.map((h: any) => (
                    <span key={h.id} className="inline-block mr-2 mb-1 px-2 py-0.5 rounded bg-slate-100 text-[11px]">
                      {h.name}: ₹{h.amount.toLocaleString('en-IN')} {!h.isReceipted ? '(No Receipt)' : ''}
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Document Checklist Configuration</h2>
              <p className="text-xs text-slate-500">
                {selectedCourse ? `${selectedCourse.college.code} · ${selectedCourse.name} (${selectedCourse.admissionType})` : 'Select a course'}
              </p>
            </div>
            {isSuperAdmin && selectedCourse && (
              <button
                type="button"
                onClick={() => setShowCreateDocType(!showCreateDocType)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
              >
                <Plus className="w-3.5 h-3.5" />
                {showCreateDocType ? 'Cancel New Type' : 'New Document Type'}
              </button>
            )}
          </div>

          {/* Super Admin: Add existing document to this course */}
          {isSuperAdmin && selectedCourse && availableDocTypes.length > 0 && (
            <form onSubmit={handleAddExistingDoc} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
              <select
                value={selectedDocTypeId}
                onChange={(e) => setSelectedDocTypeId(e.target.value)}
                className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              >
                {availableDocTypes.map((dt) => (
                  <option key={dt.id} value={dt.id}>
                    {dt.name} ({dt.code})
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 font-medium text-slate-700">
                <input type="checkbox" checked={addMandatory} onChange={(e) => setAddMandatory(e.target.checked)} />
                Mandatory
              </label>
              <button type="submit" className="px-3 py-1.5 rounded-lg brand-grad text-white font-semibold">
                + Add to Course
              </button>
            </form>
          )}

          {/* Super Admin: Create brand new Document Type and attach to this course */}
          {isSuperAdmin && showCreateDocType && selectedCourse && (
            <form onSubmit={handleCreateAndAttachDoc} className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2 text-xs">
              <div className="font-semibold text-indigo-900">Create New Document Type &amp; Add to Checklist</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <input
                  required
                  value={newDocName}
                  onChange={(e) => setNewDocName(e.target.value)}
                  placeholder="Document Name (e.g., Transfer Certificate)"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
                <input
                  value={newDocDesc}
                  onChange={(e) => setNewDocDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-medium text-slate-700">
                  <input type="checkbox" checked={addMandatory} onChange={(e) => setAddMandatory(e.target.checked)} />
                  Mark as Mandatory
                </label>
                <button type="submit" className="px-3.5 py-1.5 rounded-lg brand-grad text-white font-semibold">
                  Create &amp; Add
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2 text-xs">
            {docRules.map((r) => (
              <div key={r.id} className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">{r.documentType.name}</div>
                  <div className="text-[11px] text-slate-500">{r.documentType.code}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleRule(r, 'isMandatory')}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${r.isMandatory ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    {r.isMandatory ? 'Mandatory' : 'Optional'}
                  </button>
                  <button
                    onClick={() => toggleRule(r, 'isEnabled')}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${r.isEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                      }`}
                  >
                    {r.isEnabled ? 'Enabled' : 'Disabled'}
                  </button>
                  {isSuperAdmin && (
                    <button
                      onClick={() => handleRemoveRule(r.id)}
                      title="Remove from course checklist"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {docRules.length === 0 && (
              <div className="p-4 text-center text-slate-500">No documents configured for this course yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
