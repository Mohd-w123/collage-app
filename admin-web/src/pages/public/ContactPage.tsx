import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Clock, Loader2, Mail, MapPin, Phone, Send, CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useInstitutionsData } from '../../data/institutions';

export function ContactPage() {
  const [searchParams] = useSearchParams();
  const { institutions, isLiveSynced } = useInstitutionsData();

  const initialCode = searchParams.get('college')?.toUpperCase() || '';
  const [selectedCollegeKey, setSelectedCollegeKey] = useState('');
  const [courseId, setCourseId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!institutions.length) return;
    if (initialCode) {
      const match = institutions.find((item) => item.code.toUpperCase() === initialCode);
      if (match) {
        setSelectedCollegeKey(match.id);
        return;
      }
    }
    setSelectedCollegeKey((prev) => {
      if (prev && institutions.some((item) => item.id === prev)) return prev;
      return institutions[0].id;
    });
  }, [institutions, initialCode]);

  const activeInstitution =
    institutions.find((item) => item.id === selectedCollegeKey) || institutions[0];

  useEffect(() => {
    if (!activeInstitution?.courses.length) {
      setCourseId('');
      return;
    }
    setCourseId((prev) =>
      activeInstitution.courses.some((c) => c.id === prev) ? prev : activeInstitution.courses[0].id,
    );
  }, [activeInstitution]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!isLiveSynced || !activeInstitution || !courseId) {
      setErrorMsg(
        'Live admissions server is currently syncing. Please email nipsnawalgarh@gmail.com or call 9982632828, or retry in a moment.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<{ message: string }>('/public/enquiries', {
        collegeId: activeInstitution.id,
        courseId,
        studentName,
        mobile,
        email,
        notes,
      });
      setSuccessMsg(res.message);
      setStudentName('');
      setMobile('');
      setEmail('');
      setNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit enquiry');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-10">
      <section className="brand-grad text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Admissions &amp; Helpdesk</div>
          <h1 className="text-3xl sm:text-4xl font-extrabold">Contact Us</h1>
          <p className="text-sm sm:text-base text-indigo-100 max-w-2xl">
            Reach out to our Central Admissions Office or any of our 6 campuses for course counselling, fee clarifications,
            payment support, and campus visits.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Group Contact Details & 6 Campuses */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900">Central Admissions &amp; Accounts Desk</h2>
            <div className="space-y-3 text-xs text-slate-600">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">Campuses Location</div>
                  <div>Dundlod, Nawalgarh &amp; Jhunjhunu — District Jhunjhunu, Rajasthan</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">Official Email</div>
                  <div>nipsnawalgarh@gmail.com</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">Contact Number</div>
                  <div>+91 9982632828</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">Office Hours</div>
                  <div>Monday – Saturday · 9:00 AM – 4:30 PM (Closed on Sundays &amp; Gazetted Holidays)</div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900">All 6 Campus Locations</h2>
            <div className="space-y-2.5 text-xs">
              {institutions.map((inst) => (
                <Link
                  key={inst.code}
                  to={`/institutions/${inst.slug}`}
                  className="block p-3 rounded-xl bg-slate-50 border border-slate-200 hover:border-indigo-300 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{inst.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-mono text-[10px] font-bold">
                      {inst.code}
                    </span>
                  </div>
                  <div className="text-slate-500 mt-0.5">{inst.address}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Enquiry Form */}
        <div className="lg:col-span-7">
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Send an Admission Enquiry</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enquiries submitted here reach the selected campus office directly.
              </p>
            </div>

            {successMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Select Institution*</label>
                <select
                  required
                  value={activeInstitution?.id || ''}
                  onChange={(e) => setSelectedCollegeKey(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white"
                >
                  {institutions.map((inst) => (
                    <option key={inst.code} value={inst.id}>
                      {inst.code} — {inst.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Course / Trade*</label>
                <select
                  required
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white"
                >
                  {activeInstitution?.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Applicant Full Name*</label>
                <input
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Enter full name"
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Mobile Number*</label>
                <input
                  required
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Email Address (Optional)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Questions / Message (Optional)</label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ask about eligibility, hostel/transport, documents, or fee schedule..."
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-6 py-3 rounded-xl brand-grad text-white text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {submitting ? 'Submitting Enquiry...' : 'Submit Admission Enquiry'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
