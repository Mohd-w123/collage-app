import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function CoursesPage() {
  const { selectedCollegeId } = useAuth();
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [docRules, setDocRules] = useState<any[]>([]);

  useEffect(() => {
    const q = selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
    api.get<{ courses: any[] }>(`/admin/masters/courses${q}`).then((res) => {
      setCourses(res.courses);
      if (res.courses[0]) setSelectedCourseId(res.courses[0].id);
    });
  }, [selectedCollegeId]);

  useEffect(() => {
    if (!selectedCourseId) return;
    api.get<{ rules: any[] }>(`/admin/masters/document-rules?courseId=${selectedCourseId}`).then((res) => {
      setDocRules(res.rules);
    });
  }, [selectedCourseId]);

  async function toggleRule(rule: any, field: 'isMandatory' | 'isEnabled') {
    const updated = {
      collegeId: rule.collegeId,
      courseId: rule.courseId,
      documentTypeId: rule.documentTypeId,
      isMandatory: field === 'isMandatory' ? !rule.isMandatory : rule.isMandatory,
      isEnabled: field === 'isEnabled' ? !rule.isEnabled : rule.isEnabled,
    };
    await api.put('/admin/masters/document-rules', updated);
    const res = await api.get<{ rules: any[] }>(`/admin/masters/document-rules?courseId=${selectedCourseId}`);
    setDocRules(res.rules);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Courses, Fee Structures &amp; Document Requirements</h1>
        <p className="text-xs text-slate-500">Configure mandatory/optional documents &amp; receipted vs. non-receipted fee rules per course</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5 max-h-[70vh] overflow-y-auto">
          <h2 className="text-sm font-bold text-slate-800">Courses &amp; Trades ({courses.length})</h2>
          {courses.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCourseId(c.id)}
              className={`w-full text-left p-3 rounded-xl border text-xs space-y-1 transition ${
                selectedCourseId === c.id ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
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
                    <span key={h.id} className="inline-block mr-2 px-2 py-0.5 rounded bg-slate-100 text-[11px]">
                      {h.name}: ₹{h.amount.toLocaleString('en-IN')} {!h.isReceipted ? '(No Receipt)' : ''}
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-800">Document Checklist Configuration</h2>
          <p className="text-xs text-slate-500">Toggle Mandatory/Optional and Enabled/Disabled for the selected course</p>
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
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      r.isMandatory ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {r.isMandatory ? 'Mandatory' : 'Optional'}
                  </button>
                  <button
                    onClick={() => toggleRule(r, 'isEnabled')}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      r.isEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {r.isEnabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
