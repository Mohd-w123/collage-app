import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Save, Pencil, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { InlineLoader, PageLoader } from '../components/Loader';

interface FeeHeadDraft {
  name: string;
  amount: string;
  isReceipted: boolean;
  isDefaultOnAdmission: boolean;
}

export function CoursesPage() {
  const { admin, selectedCollegeId } = useAuth();
  const isSuperAdmin = admin?.role === 'SUPER_ADMIN';

  const [colleges, setColleges] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [docRules, setDocRules] = useState<any[]>([]);
  const [allDocTypes, setAllDocTypes] = useState<any[]>([]);

  // Add Course State
  const [showAddCourse, setShowAddCourse] = useState(false);
  const [courseForm, setCourseForm] = useState({
    collegeId: '',
    name: '',
    code: '',
    admissionType: 'REGULAR_1ST_YEAR',
    durationYears: '2',
    sessionId: '',
    initialFeeAmount: '',
  });

  // Add Session State
  const [showAddSession, setShowAddSession] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');

  // Fee Structure Editor State
  const [feeSessionId, setFeeSessionId] = useState('');
  const [feeHeadsDraft, setFeeHeadsDraft] = useState<FeeHeadDraft[]>([]);

  // Document Checklist State
  const [selectedDocTypeId, setSelectedDocTypeId] = useState('');
  const [addMandatory, setAddMandatory] = useState(true);
  const [showCreateDocType, setShowCreateDocType] = useState(false);
  const [newDocName, setNewDocName] = useState('');
  const [newDocDesc, setNewDocDesc] = useState('');

  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingRules, setLoadingRules] = useState(false);

  // Edit / Delete Course Modal State (Super Admin)
  const [editingCourse, setEditingCourse] = useState<any | null>(null);
  const [editCourseForm, setEditCourseForm] = useState({
    name: '',
    code: '',
    admissionType: 'REGULAR_1ST_YEAR',
    durationYears: '2',
    isActive: true,
  });
  const [deletingCourse, setDeletingCourse] = useState<any | null>(null);

  async function loadRules(courseId: string) {
    setLoadingRules(true);
    try {
      const res = await api.get<{ rules: any[] }>(`/admin/masters/document-rules?courseId=${courseId}`);
      setDocRules(res.rules);
    } finally {
      setLoadingRules(false);
    }
  }

  async function loadDocTypes() {
    const res = await api.get<{ documentTypes: any[] }>('/admin/masters/document-types');
    setAllDocTypes(res.documentTypes);
  }

  async function loadCoursesAndMasters(preserveCourseId?: string) {
    setLoadingCourses(true);
    try {
      const q = selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
      const [cRes, colRes, sessRes] = await Promise.all([
        api.get<{ courses: any[] }>(`/admin/masters/courses${q}`),
        api.get<{ colleges: any[] }>('/admin/masters/colleges'),
        api.get<{ sessions: any[] }>('/admin/masters/sessions'),
        loadDocTypes(),
      ]);
      setCourses(cRes.courses);
      setColleges(colRes.colleges);
      setSessions(sessRes.sessions);

      const targetCourseId =
        preserveCourseId && cRes.courses.some((c) => c.id === preserveCourseId)
          ? preserveCourseId
          : cRes.courses[0]?.id || '';
      setSelectedCourseId(targetCourseId);

      const defaultCollegeId =
        selectedCollegeId !== 'ALL' ? selectedCollegeId : colRes.colleges[0]?.id || '';
      const defaultSessionId = sessRes.sessions[0]?.id || '';
      setCourseForm((p) => ({
        ...p,
        collegeId: p.collegeId || defaultCollegeId,
        sessionId: p.sessionId || defaultSessionId,
      }));
      setFeeSessionId((prev) => prev || defaultSessionId);
    } finally {
      setLoadingCourses(false);
    }
  }

  useEffect(() => {
    loadCoursesAndMasters().catch((e) => setError(e.message));
  }, [selectedCollegeId]);

  useEffect(() => {
    if (!selectedCourseId) return;
    loadRules(selectedCourseId).catch((e) => setError(e.message));
  }, [selectedCourseId]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);

  // Sync fee structure draft whenever selected course or feeSessionId changes
  useEffect(() => {
    if (!selectedCourse || !feeSessionId) {
      setFeeHeadsDraft([]);
      return;
    }
    const existingFs = selectedCourse.feeStructures?.find((fs: any) => fs.sessionId === feeSessionId);
    if (existingFs && existingFs.feeHeads?.length) {
      setFeeHeadsDraft(
        existingFs.feeHeads.map((h: any) => ({
          name: h.name,
          amount: String(h.amount),
          isReceipted: Boolean(h.isReceipted),
          isDefaultOnAdmission: Boolean(h.isDefaultOnAdmission),
        })),
      );
    } else {
      setFeeHeadsDraft([
        { name: 'Annual Tuition Fee', amount: '0', isReceipted: true, isDefaultOnAdmission: true },
      ]);
    }
  }, [selectedCourseId, feeSessionId, courses]);

  const attachedTypeIds = new Set(docRules.map((r) => r.documentTypeId));
  const availableDocTypes = allDocTypes.filter((dt) => !attachedTypeIds.has(dt.id));

  useEffect(() => {
    setSelectedDocTypeId(availableDocTypes[0]?.id || '');
  }, [selectedCourseId, docRules.length, allDocTypes.length]);

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBanner('');
    try {
      const res = await api.post<{ course: { id: string; collegeId: string; name: string } }>(
        '/admin/masters/courses',
        {
          collegeId: courseForm.collegeId,
          name: courseForm.name.trim(),
          code: courseForm.code.trim().toUpperCase(),
          admissionType: courseForm.admissionType,
          durationYears: Number(courseForm.durationYears),
        },
      );

      if (courseForm.sessionId && Number(courseForm.initialFeeAmount) > 0) {
        await api.post('/admin/masters/fee-structures', {
          collegeId: res.course.collegeId,
          courseId: res.course.id,
          sessionId: courseForm.sessionId,
          feeHeads: [
            {
              name: 'Annual Tuition Fee',
              amount: Number(courseForm.initialFeeAmount),
              isReceipted: true,
              isStudentVisible: true,
              isDefaultOnAdmission: true,
            },
          ],
        });
      }

      setBanner(`Course "${res.course.name}" added! Now configure its fee heads and document checklist on the right.`);
      setCourseForm((p) => ({ ...p, name: '', code: '', initialFeeAmount: '' }));
      setShowAddCourse(false);
      await loadCoursesAndMasters(res.course.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create course');
    }
  }

  async function handleCreateSession(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBanner('');
    try {
      const res = await api.post<{ session: { id: string; name: string } }>('/admin/masters/sessions', {
        name: newSessionName.trim(),
      });
      setBanner(`Session "${res.session.name}" created.`);
      setNewSessionName('');
      setShowAddSession(false);
      await loadCoursesAndMasters(selectedCourseId);
      setFeeSessionId(res.session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add session');
    }
  }

  async function handleSaveFeeStructure(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourse || !feeSessionId) return;
    setError('');
    setBanner('');
    try {
      const validHeads = feeHeadsDraft
        .filter((h) => h.name.trim())
        .map((h) => ({
          name: h.name.trim(),
          amount: Number(h.amount || 0),
          isReceipted: h.isReceipted,
          isStudentVisible: h.isReceipted,
          isDefaultOnAdmission: h.isDefaultOnAdmission,
        }));
      if (validHeads.length === 0) {
        setError('Add at least one fee head');
        return;
      }
      await api.post('/admin/masters/fee-structures', {
        collegeId: selectedCourse.collegeId,
        courseId: selectedCourse.id,
        sessionId: feeSessionId,
        feeHeads: validHeads,
      });
      setBanner(`Fee structure saved for ${selectedCourse.name}.`);
      await loadCoursesAndMasters(selectedCourse.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save fee structure');
    }
  }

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

  function openEditCourse(c: any) {
    setEditingCourse(c);
    setEditCourseForm({
      name: c.name,
      code: c.code,
      admissionType: c.admissionType,
      durationYears: String(c.durationYears),
      isActive: Boolean(c.isActive),
    });
  }

  async function handleSaveCourseEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCourse) return;
    setError('');
    setBanner('');
    try {
      await api.patch(`/admin/masters/courses/${editingCourse.id}`, {
        name: editCourseForm.name.trim(),
        code: editCourseForm.code.trim().toUpperCase(),
        admissionType: editCourseForm.admissionType,
        durationYears: Number(editCourseForm.durationYears),
        isActive: editCourseForm.isActive,
      });
      setBanner(`Course "${editCourseForm.name.trim()}" updated.`);
      const id = editingCourse.id;
      setEditingCourse(null);
      await loadCoursesAndMasters(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update course');
    }
  }

  async function handleConfirmDeleteCourse() {
    if (!deletingCourse) return;
    setError('');
    setBanner('');
    try {
      await api.delete(`/admin/masters/courses/${deletingCourse.id}`);
      const deletedName = deletingCourse.name;
      const wasSelected = deletingCourse.id === selectedCourseId;
      setDeletingCourse(null);
      setBanner(`Course "${deletedName}" deleted.`);
      await loadCoursesAndMasters(wasSelected ? undefined : selectedCourseId);
    } catch (err) {
      setDeletingCourse(null);
      setError(err instanceof Error ? err.message : 'Failed to delete course');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Courses, Fee Structures &amp; Document Requirements</h1>
          <p className="text-xs text-slate-500">Add courses/trades, manage session fee heads, and configure required documents</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setShowAddSession(!showAddSession)}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              + Add Session
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddCourse(!showAddCourse)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl brand-grad text-white text-xs font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            {showAddCourse ? 'Close Form' : 'Add Course / Trade'}
          </button>
        </div>
      </div>

      {banner && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{banner}</div>}
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">{error}</div>}

      {/* Quick Add Session */}
      {isSuperAdmin && showAddSession && (
        <form onSubmit={handleCreateSession} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-3 text-xs">
          <span className="font-bold text-slate-800">New Academic Session:</span>
          <input
            required
            value={newSessionName}
            onChange={(e) => setNewSessionName(e.target.value)}
            placeholder="e.g. 2028-29"
            className="px-3 py-2 rounded-xl border border-slate-300"
          />
          <button type="submit" className="px-4 py-2 rounded-xl brand-grad text-white font-semibold">Create Session</button>
        </form>
      )}

      {/* Add Course / Trade Form */}
      {showAddCourse && (
        <form onSubmit={handleCreateCourse} className="bg-white border border-indigo-200 rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-indigo-900">Add New Course / Trade</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="font-semibold text-slate-600">College / Institute*</label>
              <select
                required
                disabled={selectedCollegeId !== 'ALL'}
                value={courseForm.collegeId}
                onChange={(e) => setCourseForm({ ...courseForm, collegeId: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100"
              >
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Course / Trade Name*</label>
              <input
                required
                value={courseForm.name}
                onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
                placeholder="e.g. Computer Science Engineering"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Course Code*</label>
              <input
                required
                value={courseForm.code}
                onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
                placeholder="e.g. CSE-1Y"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600">Admission Type*</label>
              <select
                value={courseForm.admissionType}
                onChange={(e) => setCourseForm({ ...courseForm, admissionType: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option value="REGULAR_1ST_YEAR">Regular 1st Year</option>
                <option value="DIRECT_2ND_YEAR">Direct 2nd Year (Lateral)</option>
                <option value="WP">WP (Working Professional)</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Duration (Years)*</label>
              <input
                required
                type="number"
                min={1}
                max={6}
                value={courseForm.durationYears}
                onChange={(e) => setCourseForm({ ...courseForm, durationYears: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Initial Yearly Fee (₹ Optional)</label>
              <div className="mt-1 flex gap-2">
                <select
                  value={courseForm.sessionId}
                  onChange={(e) => setCourseForm({ ...courseForm, sessionId: e.target.value })}
                  className="px-2.5 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <input
                  type="number"
                  min={0}
                  value={courseForm.initialFeeAmount}
                  onChange={(e) => setCourseForm({ ...courseForm, initialFeeAmount: e.target.value })}
                  placeholder="e.g. 27000"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2 rounded-xl brand-grad text-white text-xs font-semibold">
              Save Course / Trade
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Courses List */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5 max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800">Courses &amp; Trades ({courses.length})</h2>
              {loadingCourses && courses.length > 0 && <InlineLoader label="Refreshing..." />}
            </div>
          { loadingCourses && courses.length === 0 ? (
              <PageLoader label="Loading courses & fee structures..." className="py-12" />
            ) : (
              courses.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedCourseId(c.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedCourseId(c.id);
                  }}
                  className={`w-full text-left p-3 rounded-xl border text-xs space-y-1 transition cursor-pointer ${selectedCourseId === c.id ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                >
                  <div className="flex justify-between items-start gap-2 font-bold text-slate-900">
                    <span>
                      {c.college.code} · {c.name}{' '}
                      {!c.isActive && (
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px]">Inactive</span>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-indigo-700 mr-1">{c.durationYears} Yr(s)</span>
                      {isSuperAdmin && (
                        <>
                          <button
                            type="button"
                            title="Edit Course"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditCourse(c);
                            }}
                            className="p-1 rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete Course"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingCourse(c);
                            }}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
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
                </div>
          ))
          )}
          {!loadingCourses && courses.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-500">No courses configured yet.</div>
          )}
        </div>

        {/* Right: Fee Structure Editor + Document Checklist */}
        <div className="lg:col-span-6 space-y-4">
          {selectedCourse && (
            <form onSubmit={handleSaveFeeStructure} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-800">Fee Structure ({selectedCourse.name})</h2>
                  <p className="text-slate-500">Edit yearly/custom fee heads per session</p>
                </div>
                <select
                  value={feeSessionId}
                  onChange={(e) => setFeeSessionId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  {sessions.map((s) => <option key={s.id} value={s.id}>Session {s.name}</option>)}
                </select>
              </div>

              <div className="space-y-2">
                {feeHeadsDraft.map((head, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200">
                    <input
                      required
                      value={head.name}
                      onChange={(e) =>
                        setFeeHeadsDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                      }
                      placeholder="Fee Head Name"
                      className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                    <input
                      required
                      type="number"
                      min={0}
                      value={head.amount}
                      onChange={(e) =>
                        setFeeHeadsDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))
                      }
                      className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                    />
                    <label className="flex items-center gap-1 text-[11px] font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={head.isReceipted}
                        onChange={(e) =>
                          setFeeHeadsDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, isReceipted: e.target.checked } : x)))
                        }
                      />
                      Receipted
                    </label>
                    <button
                      type="button"
                      onClick={() => setFeeHeadsDraft((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setFeeHeadsDraft((prev) => [
                      ...prev,
                      { name: '', amount: '0', isReceipted: true, isDefaultOnAdmission: true },
                    ])
                  }
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
                >
                  + Add Fee Head
                </button>
                <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg brand-grad text-white font-semibold">
                  <Save className="w-3.5 h-3.5" /> Save Fee Structure
                </button>
              </div>
            </form>
          )}

          {/* Document Checklist Configuration */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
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
              {loadingRules ? (
                <PageLoader label="Loading checklist..." className="py-6" />
              ) : (
                <>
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
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Super Admin Edit Course Modal */}
      {editingCourse && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSaveCourseEdit} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3.5 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Edit Course ({editingCourse.college.code})</h3>
              <button type="button" onClick={() => setEditingCourse(null)} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600">
                Close
              </button>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Course / Trade Name*</label>
              <input
                required
                value={editCourseForm.name}
                onChange={(e) => setEditCourseForm({ ...editCourseForm, name: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="font-semibold text-slate-600">Course Code*</label>
                <input
                  required
                  value={editCourseForm.code}
                  onChange={(e) => setEditCourseForm({ ...editCourseForm, code: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Duration (Years)*</label>
                <input
                  required
                  type="number"
                  min={1}
                  max={6}
                  value={editCourseForm.durationYears}
                  onChange={(e) => setEditCourseForm({ ...editCourseForm, durationYears: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Admission Type*</label>
              <select
                value={editCourseForm.admissionType}
                onChange={(e) => setEditCourseForm({ ...editCourseForm, admissionType: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option value="REGULAR_1ST_YEAR">Regular 1st Year</option>
                <option value="DIRECT_2ND_YEAR">Direct 2nd Year (Lateral)</option>
                <option value="WP">WP (Working Professional)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 font-medium text-slate-700 pt-1">
              <input
                type="checkbox"
                checked={editCourseForm.isActive}
                onChange={(e) => setEditCourseForm({ ...editCourseForm, isActive: e.target.checked })}
              />
              Active Course (visible for new admissions)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCourse(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-semibold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl brand-grad text-white font-semibold">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Super Admin Delete Course Confirmation Popup */}
      {deletingCourse && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Delete Course / Trade?</h3>
                <p className="text-slate-600">
                  Are you sure you want to delete{' '}
                  <strong className="text-slate-900">
                    {deletingCourse.college.code} · {deletingCourse.name}
                  </strong>{' '}
                  ({deletingCourse.admissionType})? This also removes its fee structures and document rules.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingCourse(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCourse}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-semibold hover:bg-rose-700"
              >
                Yes, Delete Course
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
