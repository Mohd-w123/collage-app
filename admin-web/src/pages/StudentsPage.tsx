import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Search, UserPlus, Eye, Pencil, KeyRound, FileUp, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StudentSearchSelect } from '../components/StudentSearchSelect';
import { StudentDetailModal } from '../components/StudentDetailModal';
import { EditStudentModal } from '../components/EditStudentModal';
import { InlineLoader, PageLoader } from '../components/Loader';
import { Pagination } from '../components/Pagination';

interface StudentRow {
  id: string;
  registrationNo: string;
  enrollmentNo?: string | null;
  studentName: string;
  email?: string | null;
  studentMobile: string;
  studyYear: number;
  accountStatus: 'ACTIVE' | 'INACTIVE' | 'DROPOUT';
  dropoutReason?: string | null;
  droppedOutAt?: string | null;
  pendingFee: number;
  docStats: { approved: number; pending: number; rejected: number };
  college: { id: string; code: string; name: string };
  course: { id: string; name: string; admissionType: string };
  session: { id: string; name: string };
}

interface College {
  id: string;
  code: string;
  name: string;
}

interface Course {
  id: string;
  collegeId: string;
  name: string;
  admissionType: string;
}

interface Session {
  id: string;
  name: string;
}

export function StudentsPage() {
  const { admin, selectedCollegeId } = useAuth();
  const isSuperAdmin = admin?.role === 'SUPER_ADMIN';
  const location = useLocation();
  const prefill = (location.state as { prefill?: Record<string, string> } | null)?.prefill;

  const [students, setStudents] = useState<StudentRow[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalStudents, setTotalStudents] = useState(0);
  const [showAddModal, setShowAddModal] = useState(Boolean(prefill));
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [editStudentId, setEditStudentId] = useState<string | null>(null);
  const [statusModal, setStatusModal] = useState<{
    student: StudentRow;
    accountStatus: 'ACTIVE' | 'INACTIVE' | 'DROPOUT';
    reason: string;
    notifyStudent: boolean;
  } | null>(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [admitting, setAdmitting] = useState(false);
  const [courseDocRules, setCourseDocRules] = useState<
    Array<{ id: string; documentTypeId: string; isMandatory: boolean; isEnabled: boolean; documentType: { id: string; code: string; name: string } }>
  >([]);
  const [selectedDocFiles, setSelectedDocFiles] = useState<Record<string, File>>({});
  const [autoApproveDocs, setAutoApproveDocs] = useState(true);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    collegeId: prefill?.collegeId || '',
    courseId: prefill?.courseId || '',
    sessionId: prefill?.sessionId || '',
    studyYear: '1',
    registrationNo: '',
    enrollmentNo: '',
    studentName: prefill?.studentName || '',
    fatherName: '',
    motherName: '',
    dob: '',
    gender: 'Male',
    category: '',
    studentMobile: prefill?.mobile || '',
    guardianMobile: '',
    email: prefill?.email || '',
    aadharNumber: '',
    abcApaarId: '',
    address: '',
    customFeeOverride: '',
    enquiryId: prefill?.enquiryId || '',
    referrerStudentId: '',
    waiverAmount: '',
    autoApproveReferral: true,
    sendSetPasswordEmail: true,
  });

  async function loadStudents() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCollegeId && selectedCollegeId !== 'ALL') params.set('collegeId', selectedCollegeId);
      if (statusFilter !== 'ALL') params.set('accountStatus', statusFilter);
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      params.set('page', String(page));
      params.set('limit', String(pageSize));
      const res = await api.get<{
        students: StudentRow[];
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      }>(`/admin/students?${params.toString()}`);
      setStudents(res.students);
      setTotalStudents(res.pagination?.total ?? res.students.length);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    Promise.all([
      api.get<{ colleges: College[] }>('/admin/masters/colleges'),
      api.get<{ courses: Course[] }>('/admin/masters/courses'),
      api.get<{ sessions: Session[] }>('/admin/masters/sessions'),
    ]).then(([c, cr, s]) => {
      setColleges(c.colleges);
      setCourses(cr.courses);
      setSessions(s.sessions);
      setForm((prev) => ({
        ...prev,
        collegeId: prev.collegeId || (selectedCollegeId !== 'ALL' ? selectedCollegeId : c.colleges[0]?.id || ''),
        sessionId: prev.sessionId || s.sessions[0]?.id || '',
      }));
    });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [selectedCollegeId]);

  useEffect(() => {
    loadStudents().catch((e) => setError(e.message));
  }, [selectedCollegeId, statusFilter, debouncedSearch, page, pageSize]);

  useEffect(() => {
    setSelectedDocFiles({});
    if (!form.collegeId || !form.courseId) {
      setCourseDocRules([]);
      return;
    }
    api
      .get<{ rules: Array<{ id: string; documentTypeId: string; isMandatory: boolean; isEnabled: boolean; documentType: { id: string; code: string; name: string } }> }>(
        `/admin/masters/document-rules?collegeId=${encodeURIComponent(form.collegeId)}&courseId=${encodeURIComponent(form.courseId)}`,
      )
      .then((res) => setCourseDocRules(res.rules.filter((r) => r.isEnabled)))
      .catch(() => setCourseDocRules([]));
  }, [form.collegeId, form.courseId]);

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBanner('');
    setAdmitting(true);
    try {
      const payload: Record<string, unknown> = {
        collegeId: form.collegeId,
        courseId: form.courseId,
        sessionId: form.sessionId,
        studyYear: Number(form.studyYear),
        ...(form.registrationNo.trim() ? { registrationNo: form.registrationNo.trim() } : {}),
        ...(form.enrollmentNo.trim() ? { enrollmentNo: form.enrollmentNo.trim() } : {}),
        studentName: form.studentName,
        fatherName: form.fatherName,
        motherName: form.motherName || undefined,
        dob: form.dob,
        gender: form.gender,
        category: form.category,
        studentMobile: form.studentMobile,
        guardianMobile: form.guardianMobile || undefined,
        email: form.email,
        aadharNumber: form.aadharNumber,
        abcApaarId: form.abcApaarId || undefined,
        address: form.address || undefined,
        ...(form.customFeeOverride ? { customFeeOverride: Number(form.customFeeOverride) } : {}),
        ...(form.enquiryId ? { enquiryId: form.enquiryId } : {}),
        sendSetPasswordEmail: form.sendSetPasswordEmail,
      };
      if (form.referrerStudentId && form.waiverAmount) {
        payload.referral = {
          referrerStudentId: form.referrerStudentId,
          waiverAmount: Number(form.waiverAmount),
          autoApprove: form.autoApproveReferral,
        };
      }
      const res = await api.post<{
        student: { id: string };
        initialCredentials: { userId: string; temporaryPassword: string; email: string };
      }>('/admin/students', payload);

      const entries = Object.entries(selectedDocFiles);
      let uploadedCount = 0;
      const docErrors: string[] = [];
      for (const [documentTypeId, file] of entries) {
        try {
          const fd = new FormData();
          fd.append('file', file);
          fd.append('status', autoApproveDocs ? 'APPROVED' : 'PENDING');
          await api.post(`/admin/documents/student/${res.student.id}/${documentTypeId}/upload`, fd);
          uploadedCount++;
        } catch (docErr) {
          const docName = courseDocRules.find((r) => r.documentTypeId === documentTypeId)?.documentType.name || documentTypeId;
          docErrors.push(`${docName}: ${docErr instanceof Error ? docErr.message : 'Upload failed'}`);
        }
      }

      const docsSummary = uploadedCount > 0 ? ` | Uploaded ${uploadedCount} document(s)` : '';
      setBanner(
        `Student admitted! User ID: ${res.initialCredentials.userId} | Temp Password: ${res.initialCredentials.temporaryPassword} (Set-password link sent to ${res.initialCredentials.email})${docsSummary}`,
      );
      if (docErrors.length > 0) {
        setError(`Student was created, but some optional document uploads failed: ${docErrors.join('; ')}`);
      }
      setSelectedDocFiles({});
      setShowAddModal(false);
      await loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to admit student');
    } finally {
      setAdmitting(false);
    }
  }

  function openStatusModal(s: StudentRow) {
    setError('');
    setStatusModal({
      student: s,
      accountStatus: s.accountStatus === 'ACTIVE' ? 'DROPOUT' : 'ACTIVE',
      reason: s.accountStatus === 'ACTIVE' ? '' : s.dropoutReason || '',
      notifyStudent: Boolean(s.email),
    });
  }

  async function handleStatusSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!statusModal) return;
    const trimmedReason = statusModal.reason.trim();
    if (statusModal.accountStatus !== 'ACTIVE' && !trimmedReason) {
      setError(`Please enter a reason before marking ${statusModal.student.studentName} as ${statusModal.accountStatus}.`);
      return;
    }

    setStatusSubmitting(true);
    setError('');
    setBanner('');
    try {
      const res = await api.patch<{ notificationMessage?: string }>(
        `/admin/students/${statusModal.student.id}/status`,
        {
          accountStatus: statusModal.accountStatus,
          ...(statusModal.accountStatus !== 'ACTIVE' ? { reason: trimmedReason } : {}),
          notifyStudent: statusModal.notifyStudent,
        },
      );
      setBanner(res.notificationMessage || `Student status updated to ${statusModal.accountStatus}.`);
      setStatusModal(null);
      await loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update student status');
    } finally {
      setStatusSubmitting(false);
    }
  }

  async function triggerResetEmail(s: StudentRow) {
    setError('');
    setBanner('');
    try {
      const res = await api.post<{ message: string }>(`/admin/students/${s.id}/reset-password`, { mode: 'EMAIL_LINK' });
      setBanner(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset link');
    }
  }

  function openDetails(id: string) {
    setSelectedStudentId(id);
  }

  const filteredCourses = courses.filter((c) => c.collegeId === form.collegeId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Students Directory &amp; Manual Admission</h1>
          <p className="text-xs text-slate-500">Admin-controlled student registration, login activation, and referral linking</p>
        </div>
        <button
          onClick={() => setShowAddModal(!showAddModal)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl brand-grad text-white text-xs font-semibold shadow-sm"
        >
          <UserPlus className="w-4 h-4" />
          {showAddModal ? 'Close Admission Form' : 'New Manual Admission'}
        </button>
      </div>

      {banner && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">{banner}</div>}
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">{error}</div>}

      {showAddModal && (
        <form onSubmit={handleCreateStudent} className="bg-white border border-indigo-200 rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-indigo-900">Manual Student Admission Form</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="font-semibold text-slate-600">College*</label>
              <select
                required
                value={form.collegeId}
                onChange={(e) => setForm({ ...form, collegeId: e.target.value, courseId: '' })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              >
                <option value="">Select College</option>
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Course / Trade*</label>
              <select
                required
                value={form.courseId}
                onChange={(e) => setForm({ ...form, courseId: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              >
                <option value="">Select Course</option>
                {filteredCourses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.admissionType})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Session* &amp; Year</label>
              <div className="mt-1 flex gap-2">
                <select
                  required
                  value={form.sessionId}
                  onChange={(e) => setForm({ ...form, sessionId: e.target.value })}
                  className="flex-1 px-2.5 py-2 rounded-xl border border-slate-300"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={form.studyYear}
                  onChange={(e) => setForm({ ...form, studyYear: e.target.value })}
                  className="w-16 px-2.5 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-600">Student Full Name*</label>
              <input required value={form.studentName} onChange={(e) => setForm({ ...form, studentName: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Father Name*</label>
              <input required value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Mother Name</label>
              <input
                value={form.motherName}
                onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                placeholder="Mother's full name"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600">DOB (DD-MM-YYYY)*</label>
              <input required placeholder="14-05-2007" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Gender*</label>
              <select
                required
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              >
                <option value="">Select Category (Optional)</option>
                <option value="GEN">GEN (General)</option>
                <option value="OBC">OBC</option>
                <option value="SC">SC</option>
                <option value="ST">ST</option>
                <option value="EWS">EWS</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-600">Unique Email* (Reset Link)</label>
              <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Student Mobile*</label>
              <input required minLength={10} maxLength={15} value={form.studentMobile} onChange={(e) => setForm({ ...form, studentMobile: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Guardian Mobile</label>
              <input
                type="tel"
                minLength={10}
                maxLength={15}
                placeholder="Parent / Guardian phone"
                value={form.guardianMobile}
                onChange={(e) => setForm({ ...form, guardianMobile: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600">Aadhar (12 Digits)*</label>
              <input required minLength={12} maxLength={12} value={form.aadharNumber} onChange={(e) => setForm({ ...form, aadharNumber: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Registration No (Auto if blank)</label>
              <input value={form.registrationNo} onChange={(e) => setForm({ ...form, registrationNo: e.target.value })} placeholder="Auto-generated" className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Enrollment No (Optional)</label>
              <input value={form.enrollmentNo} onChange={(e) => setForm({ ...form, enrollmentNo: e.target.value })} placeholder="University / Board Enrollment No" className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>

            <div>
              <label className="font-semibold text-slate-600">ABC / APAAR ID (If applicable)</label>
              <input value={form.abcApaarId} onChange={(e) => setForm({ ...form, abcApaarId: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Custom Fee Override (₹ Optional)</label>
              <input type="number" value={form.customFeeOverride} onChange={(e) => setForm({ ...form, customFeeOverride: e.target.value })} placeholder="Use default structure" className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Address</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Full residential address"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
              />
            </div>

            <div className="md:col-start-1">
              <label className="font-semibold text-slate-600">Referred By (Existing Student)</label>
              <StudentSearchSelect
                value={form.referrerStudentId}
                onChange={(studentId) => setForm({ ...form, referrerStudentId: studentId })}
                placeholder="Search referrer by Reg No, Name, Mobile..."
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Referrer Fee Waiver (₹)</label>
              <input type="number" value={form.waiverAmount} onChange={(e) => setForm({ ...form, waiverAmount: e.target.value })} placeholder="Credits referring student" className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300" />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 font-medium text-slate-700">
                <input type="checkbox" checked={form.autoApproveReferral} onChange={(e) => setForm({ ...form, autoApproveReferral: e.target.checked })} />
                Auto-approve referral waiver now
              </label>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-800">Student Documents (Optional — PDF / JPG / PNG, max 3 MB)</div>
                <div className="text-[11px] text-slate-500">Attach any available documents now or upload/edit them later via Student Details or the Student App.</div>
              </div>
              {courseDocRules.length > 0 && (
                <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoApproveDocs}
                    onChange={(e) => setAutoApproveDocs(e.target.checked)}
                  />
                  Auto-approve uploaded documents
                </label>
              )}
            </div>

            {!form.courseId ? (
              <div className="text-slate-500 py-1">Select a College and Course/Trade above to see its optional document upload fields.</div>
            ) : courseDocRules.length === 0 ? (
              <div className="text-slate-500 py-1">No document checklist rules configured for this course.</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {courseDocRules.map((rule) => {
                  const chosenFile = selectedDocFiles[rule.documentTypeId];
                  return (
                    <div key={rule.documentTypeId} className="bg-white rounded-xl border border-slate-200 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-slate-800 truncate">{rule.documentType.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">Optional</span>
                      </div>
                      {chosenFile ? (
                        <div className="flex items-center justify-between gap-2 bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-1 text-[11px]">
                          <span className="truncate text-indigo-900 font-medium">{chosenFile.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedDocFiles((prev) => {
                                const next = { ...prev };
                                delete next[rule.documentTypeId];
                                return next;
                              })
                            }
                            className="text-slate-500 hover:text-rose-600 shrink-0"
                            title="Remove selected file"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-indigo-50/40 hover:border-indigo-300 cursor-pointer text-slate-600 font-medium">
                          <FileUp className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Choose PDF / Image</span>
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) {
                                setSelectedDocFiles((prev) => ({ ...prev, [rule.documentTypeId]: file }));
                              }
                            }}
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
              <button type="submit" disabled={admitting} className="px-5 py-2 rounded-xl brand-grad text-white text-xs font-semibold disabled:opacity-60">
                {admitting ? 'Admitting Student...' : 'Admit Student & Generate Account'}
              </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3 min-h-[calc(100vh-13rem)]">
        <div className="space-y-3">
        <div className="flex flex-wrap gap-2 text-xs">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Registration No, Enrollment No, Name, Email, Mobile..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-300"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="DROPOUT">Dropout Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
          {loading && students.length > 0 && <InlineLoader label="Updating..." className="px-2" />}
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-100">
          {loading && students.length === 0 ? (
            <PageLoader label="Loading students..." className="py-10" />
          ) : (
            <table className="w-full min-w-[780px] text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-slate-500">
                  <th className="py-2.5 px-3">Student &amp; Reg No</th>
                  <th className="py-2.5 px-3">Institute &amp; Course</th>
                  <th className="py-2.5 px-3">Pending Fee</th>
                  <th className="py-2.5 px-3">Docs Status</th>
                  <th className="py-2.5 px-3">Account Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => openDetails(s.id)}
                        className="font-semibold text-indigo-700 hover:underline text-left"
                      >
                        {s.studentName}
                      </button>
                      <div className="font-mono text-slate-500">
                        {s.registrationNo}
                        {s.enrollmentNo ? ` · Enr: ${s.enrollmentNo}` : ''}
                        {' · '}
                        {s.email || 'No email'}
                      </div>
                      {s.accountStatus !== 'ACTIVE' && s.dropoutReason && (
                        <div className="mt-1 inline-block px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                          {s.accountStatus}: {s.dropoutReason}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-800">{s.college.code} · {s.course.name}</div>
                      <div className="text-slate-500">{s.session.name} · Year {s.studyYear}</div>
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-900">₹{s.pendingFee.toLocaleString('en-IN')}</td>
                    <td className="py-3 px-3">
                      <span className="text-emerald-600 font-medium">{s.docStats.approved} App</span> ·{' '}
                      <span className="text-amber-600 font-medium">{s.docStats.pending} Pen</span> ·{' '}
                      <span className="text-rose-600 font-medium">{s.docStats.rejected} Rej</span>
                    </td>
                    <td className="py-3 pl-3 space-x-1.5 whitespace-nowrap">
                      <button onClick={() => openDetails(s.id)} className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 inline-flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                      {isSuperAdmin && (
                        <button
                          onClick={() => {
                            setError('');
                            setEditStudentId(s.id);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                      <button
                        onClick={() => openStatusModal(s)}
                        title={s.accountStatus === 'ACTIVE' ? 'Mark Dropout / Deactivate' : 'Manage Status / Reactivate'}
                        className={`px-2.5 py-1 rounded-lg border font-medium ${s.accountStatus === 'ACTIVE'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : s.accountStatus === 'DROPOUT'
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                          }`}
                      >
                        {s.accountStatus}
                      </button>
                      <button
                        onClick={() => triggerResetEmail(s)}
                        disabled={!s.email}
                        title={s.email ? 'Send password reset email' : 'No email address on file'}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Reset Link
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && students.length === 0 && (
                  <tr><td colSpan={5} className="py-6 text-center text-slate-500">No students found. Admit a student or run Bulk Excel Import.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        </div>

        {totalStudents > 0 && (
          <Pagination
            page={page}
            pageSize={pageSize}
            total={totalStudents}
            onPageChange={setPage}
            onPageSizeChange={(sz) => {
              setPageSize(sz);
              setPage(1);
            }}
            itemLabel="students"
          />
        )}
      </div>

      <StudentDetailModal studentId={selectedStudentId} onClose={() => setSelectedStudentId(null)} onUpdated={() => loadStudents().catch(() => { })} />

      {isSuperAdmin && (
        <EditStudentModal
          studentId={editStudentId}
          onClose={() => setEditStudentId(null)}
          onSaved={(msg) => {
            setError('');
            setBanner(msg);
            loadStudents().catch(() => { });
          }}
        />
      )}

      {
        statusModal && (
          <div
            className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50"
            onClick={() => !statusSubmitting && setStatusModal(null)}
          >
            <form
              onSubmit={handleStatusSubmit}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {statusModal.student.accountStatus === 'ACTIVE'
                      ? 'Mark Student Dropout / Deactivate'
                      : 'Update Student Account Status'}
                  </h3>
                  <p className="text-slate-500 mt-0.5">
                    {statusModal.student.studentName} · <span className="font-mono">{statusModal.student.registrationNo}</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={statusSubmitting}
                  onClick={() => setStatusModal(null)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200"
                >
                  Close
                </button>
              </div>

              {statusModal.student.accountStatus !== 'ACTIVE' && statusModal.student.dropoutReason && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
                  <span className="font-semibold">Current ({statusModal.student.accountStatus}): </span>
                  {statusModal.student.dropoutReason}
                </div>
              )}

              <div>
                <label className="font-semibold text-slate-600">Account Status*</label>
                <select
                  value={statusModal.accountStatus}
                  onChange={(e) =>
                    setStatusModal({
                      ...statusModal,
                      accountStatus: e.target.value as 'ACTIVE' | 'INACTIVE' | 'DROPOUT',
                    })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                >
                  <option value="DROPOUT">DROPOUT (Student Dropped Out)</option>
                  <option value="INACTIVE">INACTIVE (Portal Temporarily Disabled)</option>
                  {statusModal.student.accountStatus !== 'ACTIVE' && <option value="ACTIVE">ACTIVE (Reactivate Student)</option>}
                </select>
              </div>

              {statusModal.accountStatus !== 'ACTIVE' && (
                <div>
                  <label className="font-semibold text-slate-600">
                    {statusModal.accountStatus === 'DROPOUT' ? 'Dropout Reason*' : 'Deactivation Reason*'}
                  </label>
                  <textarea
                    required
                    rows={3}
                    maxLength={500}
                    value={statusModal.reason}
                    onChange={(e) => setStatusModal({ ...statusModal, reason: e.target.value })}
                    placeholder="Enter reason (e.g., Discontinued course, transferred to another institute, fee non-payment)..."
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              )}

              {statusModal.student.email && (
                <label className="flex items-start gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={statusModal.notifyStudent}
                    onChange={(e) => setStatusModal({ ...statusModal, notifyStudent: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    Notify student by email (<span className="font-mono">{statusModal.student.email}</span>) with status and reason
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={statusSubmitting}
                  onClick={() => setStatusModal(null)}
                  className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={statusSubmitting}
                  className={`px-4 py-2 rounded-xl text-white font-semibold ${statusModal.accountStatus === 'ACTIVE' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                    }`}
                >
                  {statusSubmitting
                    ? 'Saving...'
                    : statusModal.accountStatus === 'DROPOUT'
                      ? 'Confirm Dropout'
                      : statusModal.accountStatus === 'INACTIVE'
                        ? 'Deactivate Student'
                        : 'Reactivate Student'}
                </button>
              </div>
            </form>
          </div>
        )
      }
    </div >
  );
}
