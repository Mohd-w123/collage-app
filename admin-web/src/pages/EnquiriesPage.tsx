import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { InlineLoader, PageLoader } from '../components/Loader';
import { Pagination } from '../components/Pagination';

export function EnquiriesPage() {
  const { selectedCollegeId } = useAuth();
  const navigate = useNavigate();
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [colleges, setColleges] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [form, setForm] = useState({ collegeId: '', courseId: '', studentName: '', mobile: '', email: '', notes: '' });

  async function load() {
    setLoading(true);
    try {
      const q = selectedCollegeId !== 'ALL' ? `?collegeId=${selectedCollegeId}` : '';
      const res = await api.get<{ enquiries: any[] }>(`/admin/enquiries${q}`);
      setEnquiries(res.enquiries);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    Promise.all([
      api.get<{ colleges: any[] }>('/admin/masters/colleges'),
      api.get<{ courses: any[] }>('/admin/masters/courses'),
    ]).then(([c, cr]) => {
      setColleges(c.colleges);
      setCourses(cr.courses);
      setForm((p) => ({ ...p, collegeId: selectedCollegeId !== 'ALL' ? selectedCollegeId : c.colleges[0]?.id || '' }));
    });
  }, []);

  useEffect(() => {
    setPage(1);
    load().catch(() => {});
  }, [selectedCollegeId]);

  async function createEnquiry(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/admin/enquiries', form);
      setForm((p) => ({ ...p, studentName: '', mobile: '', email: '', notes: '' }));
      await load();
    } finally {
      setSubmitting(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    await api.patch(`/admin/enquiries/${id}`, { status });
    await load();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Enquiry Management</h1>
        <p className="text-xs text-slate-500">Track admission enquiries and convert directly into manual admissions</p>
      </div>

      <form onSubmit={createEnquiry} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm grid grid-cols-1 md:grid-cols-6 gap-2.5 text-xs">
        <select required value={form.collegeId} onChange={(e) => setForm({ ...form, collegeId: e.target.value, courseId: '' })} className="px-2.5 py-2 rounded-xl border border-slate-300">
          <option value="">College</option>
          {colleges.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
        </select>
        <select required value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })} className="px-2.5 py-2 rounded-xl border border-slate-300">
          <option value="">Course</option>
          {courses.filter((c) => c.collegeId === form.collegeId).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.admissionType})</option>)}
        </select>
        <input required placeholder="Student Name*" value={form.studentName} onChange={(e) => setForm({ ...form, studentName: e.target.value })} className="px-2.5 py-2 rounded-xl border border-slate-300" />
        <input required placeholder="Mobile*" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="px-2.5 py-2 rounded-xl border border-slate-300" />
        <input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-2.5 py-2 rounded-xl border border-slate-300" />
        <button type="submit" disabled={submitting} className="px-3 py-2 rounded-xl brand-grad text-white font-semibold disabled:opacity-60">
          {submitting ? 'Adding...' : '+ Add Enquiry'}
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Enquiries ({enquiries.length})</h2>
          {loading && enquiries.length > 0 && <InlineLoader label="Refreshing..." />}
        </div>
        {loading && enquiries.length === 0 ? (
          <PageLoader label="Loading enquiries..." className="py-10" />
        ) : (
          <>
            <div className="overflow-auto max-h-[60vh] rounded-xl border border-slate-100">
              <table className="w-full min-w-[640px] text-xs text-left">
                <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
                  <tr className="text-slate-500">
                    <th className="py-2.5 px-3">Applicant</th>
                    <th className="py-2.5 px-3">Institute &amp; Course</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enquiries.slice((page - 1) * pageSize, page * pageSize).map((eq) => (
                    <tr key={eq.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{eq.studentName}</div>
                        <div className="text-slate-500">{eq.mobile} {eq.email ? `· ${eq.email}` : ''}</div>
                      </td>
                      <td className="py-2.5 px-3">{eq.college.code} · {eq.course.name}</td>
                      <td className="py-2.5 px-3">
                        <select value={eq.status} onChange={(e) => updateStatus(eq.id, e.target.value)} className="px-2 py-1 rounded-lg border border-slate-200">
                          <option value="NEW">NEW</option>
                          <option value="FOLLOW_UP">FOLLOW_UP</option>
                          <option value="CONVERTED">CONVERTED</option>
                          <option value="CLOSED">CLOSED</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        {eq.status !== 'CONVERTED' && (
                          <button
                            onClick={() =>
                              navigate('/admin/students', {
                                state: {
                                  prefill: {
                                    enquiryId: eq.id,
                                    collegeId: eq.collegeId,
                                    courseId: eq.courseId,
                                    studentName: eq.studentName,
                                    mobile: eq.mobile,
                                    email: eq.email || '',
                                  },
                                },
                              })
                            }
                            className="px-3 py-1 rounded-lg brand-grad text-white font-semibold"
                          >
                            Convert to Admission →
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!loading && enquiries.length === 0 && (
                    <tr><td colSpan={4} className="py-6 text-center text-slate-500">No enquiries recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {enquiries.length > 0 && (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={enquiries.length}
                onPageChange={setPage}
                onPageSizeChange={(sz) => {
                  setPageSize(sz);
                  setPage(1);
                }}
                itemLabel="enquiries"
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
