import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { api } from '../lib/api';
import { PageLoader } from './Loader';

interface EditStudentModalProps {
  studentId: string | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface StudentDetailResponse {
  student: {
    id: string;
    registrationNo: string;
    enrollmentNo?: string | null;
    studentName: string;
    fatherName: string;
    motherName?: string | null;
    dob: string;
    gender: string;
    category: string;
    email: string;
    studentMobile: string;
    guardianMobile?: string | null;
    aadharNumber: string;
    abcApaarId?: string | null;
    address?: string | null;
    studyYear: number;
    college: { code: string; name: string };
    course: { name: string };
    session: { name: string };
  };
}

const STANDARD_GENDERS = ['Male', 'Female', 'Other'];
const STANDARD_CATEGORIES = ['GEN', 'OBC', 'SC', 'ST', 'EWS', 'Other'];

export function EditStudentModal({ studentId, onClose, onSaved }: EditStudentModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [meta, setMeta] = useState<{
    registrationNo: string;
    collegeName: string;
    courseName: string;
    sessionName: string;
  } | null>(null);

  const [form, setForm] = useState({
    studentName: '',
    fatherName: '',
    motherName: '',
    dob: '',
    gender: 'Male',
    category: '',
    email: '',
    studentMobile: '',
    guardianMobile: '',
    aadharNumber: '',
    enrollmentNo: '',
    abcApaarId: '',
    studyYear: '1',
    address: '',
    newPassword: '',
  });

  useEffect(() => {
    if (!studentId) {
      setMeta(null);
      setLoadError('');
      setSubmitError('');
      setShowPassword(false);
      return;
    }

    let active = true;
    setLoading(true);
    setLoadError('');
    setSubmitError('');
    setShowPassword(false);

    api
      .get<StudentDetailResponse>(`/admin/students/${studentId}`)
      .then((res) => {
        if (!active) return;
        const s = res.student;
        setMeta({
          registrationNo: s.registrationNo,
          collegeName: s.college.name,
          courseName: s.course.name,
          sessionName: s.session.name,
        });
        setForm({
          studentName: s.studentName || '',
          fatherName: s.fatherName || '',
          motherName: s.motherName || '',
          dob: s.dob || '',
          gender: s.gender || 'Male',
          category: s.category || '',
          email: s.email || '',
          studentMobile: s.studentMobile || '',
          guardianMobile: s.guardianMobile || '',
          aadharNumber: s.aadharNumber || '',
          enrollmentNo: s.enrollmentNo || '',
          abcApaarId: s.abcApaarId || '',
          studyYear: String(s.studyYear || 1),
          address: s.address || '',
          newPassword: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load student details');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [studentId]);

  if (!studentId) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId) return;
    setSubmitError('');

    if (form.newPassword !== '' && form.newPassword.length < 6) {
      setSubmitError('New password must be at least 6 characters.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.patch<{ student: { studentName: string }; passwordUpdated?: boolean }>(
        `/admin/students/${studentId}`,
        {
          studentName: form.studentName,
          fatherName: form.fatherName,
          motherName: form.motherName,
          dob: form.dob,
          gender: form.gender,
          category: form.category,
          email: form.email,
          studentMobile: form.studentMobile,
          guardianMobile: form.guardianMobile,
          aadharNumber: form.aadharNumber,
          enrollmentNo: form.enrollmentNo,
          abcApaarId: form.abcApaarId,
          address: form.address,
          studyYear: Number(form.studyYear),
          ...(form.newPassword !== '' ? { newPassword: form.newPassword } : {}),
        },
      );
      const msg = res.passwordUpdated
        ? `Updated details and login password for ${res.student.studentName}.`
        : `Updated student details for ${res.student.studentName}.`;
      onSaved(msg);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to update student details');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50"
      onClick={() => !saving && onClose()}
    >
      <div
        className="bg-white rounded-2xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-5 space-y-4 shadow-xl text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Edit Student Details</h3>
            {meta && (
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {meta.registrationNo} · {meta.collegeName} · {meta.courseName} ({meta.sessionName})
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200"
          >
            Close
          </button>
        </div>

        {loading && <PageLoader label="Loading student record..." className="py-8" />}

        {loadError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{loadError}</div>
        )}

        {!loading && !loadError && meta && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {submitError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-600">Student Full Name*</label>
                <input
                  required
                  minLength={2}
                  value={form.studentName}
                  onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Father Name*</label>
                <input
                  required
                  minLength={2}
                  value={form.fatherName}
                  onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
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
                <input
                  required
                  value={form.dob}
                  onChange={(e) => setForm({ ...form, dob: e.target.value })}
                  placeholder="14-05-2007"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Gender*</label>
                <select
                  required
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                >
                  {form.gender && !STANDARD_GENDERS.includes(form.gender) && (
                    <option value={form.gender}>{form.gender}</option>
                  )}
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
                  {form.category && !STANDARD_CATEGORIES.includes(form.category) && (
                    <option value={form.category}>{form.category}</option>
                  )}
                  <option value="GEN">GEN (General)</option>
                  <option value="OBC">OBC</option>
                  <option value="SC">SC</option>
                  <option value="ST">ST</option>
                  <option value="EWS">EWS</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="Optional student email"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Student Mobile*</label>
                <input
                  required
                  minLength={10}
                  maxLength={15}
                  value={form.studentMobile}
                  onChange={(e) => setForm({ ...form, studentMobile: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Guardian Mobile</label>
                <input
                  type="tel"
                  maxLength={15}
                  value={form.guardianMobile}
                  onChange={(e) => setForm({ ...form, guardianMobile: e.target.value })}
                  placeholder="Parent / Guardian phone"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Aadhar (12 Digits)*</label>
                <input
                  required
                  minLength={12}
                  maxLength={12}
                  value={form.aadharNumber}
                  onChange={(e) => setForm({ ...form, aadharNumber: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Enrollment No</label>
                <input
                  value={form.enrollmentNo}
                  onChange={(e) => setForm({ ...form, enrollmentNo: e.target.value })}
                  placeholder="University / Board Enrollment No"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">ABC / APAAR ID</label>
                <input
                  value={form.abcApaarId}
                  onChange={(e) => setForm({ ...form, abcApaarId: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Study Year*</label>
                <input
                  required
                  type="number"
                  min={1}
                  max={6}
                  value={form.studyYear}
                  onChange={(e) => setForm({ ...form, studyYear: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="md:col-span-2">
                <label className="font-semibold text-slate-600">Address</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Full residential address"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
              <label className="font-semibold text-amber-900 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> Set New Student Password (Optional — Super Admin Only)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  minLength={6}
                  autoComplete="new-password"
                  value={form.newPassword}
                  onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                  placeholder="Leave blank to keep existing password, or enter new password (min 6 chars)"
                  className="w-full pr-9 pl-3 py-2 rounded-xl border border-amber-300 bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-700"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl brand-grad text-white font-semibold disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
