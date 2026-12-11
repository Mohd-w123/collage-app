import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  IndianRupee,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import {
  formatAdmissionType,
  getCourseAnnualTotal,
  useInstitutionsData,
} from '../../data/institutions';
import { InlineLoader, PageLoader } from '../../components/Loader';

export function InstitutionPage() {
  const { code } = useParams<{ code: string }>();
  const { institutions, sessions, loading, isLiveSynced } = useInstitutionsData();
  const [selectedSessionId, setSelectedSessionId] = useState('');

  const institution = institutions.find(
    (item) => item.slug.toLowerCase() === (code || '').toLowerCase() || item.code.toLowerCase() === (code || '').toLowerCase(),
  );

  useEffect(() => {
    if (!sessions.length) return;
    setSelectedSessionId((prev) => (prev && sessions.some((s) => s.id === prev) ? prev : sessions[0].id));
  }, [sessions]);

  if (loading && !institution) {
    return <PageLoader label="Loading institution details..." />;
  }

  if (!institution) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Institution Not Found</h1>
        <p className="text-sm text-slate-600">
          Please choose one of our 6 constituent institutions below to view course details and fee structures.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left pt-2">
          {institutions.map((item) => (
            <Link
              key={item.code}
              to={`/institutions/${item.slug}`}
              className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-indigo-400 transition"
            >
              <div className="font-mono text-xs font-bold text-indigo-700">{item.code}</div>
              <div className="font-bold text-sm text-slate-900 mt-0.5">{item.name}</div>
              <div className="text-xs text-slate-500">{item.city}</div>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  const activeSession =
    sessions.find((s) => s.id === selectedSessionId) || sessions[0];

  return (
    <div className="space-y-10">
      {/* Institution Hero Banner */}
      <section className="brand-grad text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-100">
            <div className="flex items-center gap-2">
              <Link to="/" className="hover:text-white underline-offset-2 hover:underline">Home</Link>
              <span>/</span>
              <span>Institutions</span>
              <span>/</span>
              <span className="font-bold text-amber-300">{institution.code}</span>
            </div>
            {loading ? (
              <span className="px-2.5 py-1 rounded-full bg-white/15 text-white">Syncing live fees...</span>
            ) : isLiveSynced ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-300/30 text-emerald-100 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" /> Live DB Fee Schedule
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/15 text-xs font-bold text-amber-200">
                <span>{institution.code}</span>
                <span>·</span>
                <span>{institution.category}</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight">{institution.name}</h1>
              <p className="text-sm sm:text-base text-indigo-100 leading-relaxed max-w-3xl">
                {institution.overview}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-indigo-100 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-300" />
                  {institution.address}
                </span>
                <span>Receipt Prefix: <strong className="text-white font-mono">{institution.receiptPrefix}</strong></span>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-2xl bg-white/10 border border-white/20 p-5 space-y-3 text-xs">
              <div className="font-bold text-sm text-white">Highlights &amp; Eligibility</div>
              <p className="text-indigo-100 leading-relaxed">{institution.eligibilitySummary}</p>
              <ul className="space-y-1.5 text-indigo-50">
                {institution.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
              <Link
                to={`/contact?college=${institution.code}`}
                className="mt-2 w-full py-2.5 rounded-xl gold-grad text-white font-bold text-center inline-flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95"
              >
                Enquire for {institution.code} Admission
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Section Jump Links */}
          <div className="flex flex-wrap gap-2 pt-2 text-xs">
            <a href="#course-details" className="px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 font-semibold transition">
              1. Course Details
            </a>
            <a href="#fee-structure" className="px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 font-semibold transition">
              2. Fee Structure
            </a>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        {/* Quick Institution Switcher */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500 mr-1">Switch Institution:</span>
          {institutions.map((item) => (
            <Link
              key={item.code}
              to={`/institutions/${item.slug}`}
              className={`px-3 py-1.5 rounded-xl border font-semibold transition ${
                item.code === institution.code
                  ? 'brand-grad text-white border-transparent shadow-xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
              }`}
            >
              {item.code}
            </Link>
          ))}
        </div>

        {/* 1. Course Details */}
        <section id="course-details" className="scroll-mt-24 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700">
                <BookOpen className="w-4 h-4" />
                Academic Programs
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">
                Course Details ({institution.courses.length})
              </h2>
            </div>
            {loading && <InlineLoader label="Refreshing courses..." />}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {institution.courses.map((course) => (
              <div
                key={course.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono text-[11px] font-bold">
                      {course.code}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{course.name}</h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {formatAdmissionType(course.admissionType)} · Duration:{' '}
                      <strong className="text-slate-700">
                        {course.durationYears} {course.durationYears === 1 ? 'Year' : 'Years'}
                      </strong>
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1.5">
                    <div>
                      <div className="text-[11px] text-slate-500">Annual Total</div>
                      <div className="text-base font-extrabold text-emerald-700">
                        ₹{getCourseAnnualTotal(course, activeSession?.id).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <Link
                      to={`/pay?college=${institution.code}&course=${encodeURIComponent(course.code)}&amount=${getCourseAnnualTotal(course, activeSession?.id)}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl brand-grad text-white text-xs font-semibold shadow-xs hover:opacity-95 transition"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Pay Now
                    </Link>
                  </div>
                </div>

                {course.documentRules?.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                      <FileCheck2 className="w-3.5 h-3.5 text-indigo-600" />
                      Admission Document Checklist:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {course.documentRules.map((rule) => (
                        <span
                          key={rule.id}
                          className={`px-2 py-0.5 rounded-md text-[11px] ${
                            rule.isMandatory
                              ? 'bg-amber-50 border border-amber-200 text-amber-800 font-medium'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {rule.documentType.name}
                          {rule.isMandatory ? ' *' : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 2. Fee Structure */}
        <section id="fee-structure" className="scroll-mt-24 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                <IndianRupee className="w-4 h-4" />
                Transparent Fee Breakup
              </div>
              <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
                Fee Structure — {institution.code}
              </h2>
              <p className="text-xs text-slate-500">
                Annual course-wise fee heads for Academic Session {activeSession?.name || '2025-26'}
              </p>
            </div>

            {sessions.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600">Session:</span>
                <select
                  value={activeSession?.id || ''}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3">Course / Trade</th>
                  <th className="py-2.5 px-3">Track &amp; Duration</th>
                  <th className="py-2.5 px-3">Fee Components</th>
                  <th className="py-2.5 px-3 text-right">Annual Total</th>
                  <th className="py-2.5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {institution.courses.map((course) => {
                  const fs =
                    course.feeStructures.find((item) => item.sessionId === activeSession?.id) ||
                    course.feeStructures[0];
                  const heads = fs?.feeHeads || [];
                  const total = heads.reduce((sum, h) => sum + h.amount, 0);

                  return (
                    <tr key={course.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-3">
                        <div className="font-bold text-slate-900">{course.name}</div>
                        <div className="font-mono text-slate-500">{course.code}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        <div>{formatAdmissionType(course.admissionType)}</div>
                        <div className="text-slate-500">
                          {course.durationYears} {course.durationYears === 1 ? 'Year' : 'Years'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {heads.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {heads.map((h) => (
                              <span
                                key={h.id}
                                className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700"
                              >
                                {h.name}: <strong>₹{h.amount.toLocaleString('en-IN')}</strong>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">Contact office for session notification</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-extrabold text-emerald-700 whitespace-nowrap">
                        {total > 0 ? `₹${total.toLocaleString('en-IN')}` : 'As Notified'}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <Link
                          to={`/pay?college=${institution.code}&course=${encodeURIComponent(course.code)}&amount=${total}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg brand-grad text-white font-semibold hover:opacity-95 transition"
                        >
                          <CreditCard className="w-3 h-3" />
                          Pay Now
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            Note: University/Board examination form fees, back-paper charges, migration/gap certificates, and hostel or
            transport facilities (if opted) are governed by separate institutional circulars.
          </div>
        </section>
      </div>
    </div>
  );
}
