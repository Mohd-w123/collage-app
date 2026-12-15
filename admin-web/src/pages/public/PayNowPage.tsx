import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CreditCard, Info, Smartphone } from 'lucide-react';
import { getCourseAnnualTotal, useInstitutionsData } from '../../data/institutions';

interface SubmittedRequest {
  refNo: string;
  institutionCode: string;
  institutionName: string;
  courseName: string;
  courseCode: string;
  feeType: string;
  studentName: string;
  registrationNo: string;
  mobile: string;
  amount: number;
  notes: string;
  submittedAt: string;
}

export function PayNowPage() {
  const [searchParams] = useSearchParams();
  const { institutions } = useInstitutionsData();

  const initialCollege = (searchParams.get('college') || 'NIPC').toUpperCase();
  const initialCourse = (searchParams.get('course') || '').toUpperCase();
  const initialAmount = searchParams.get('amount') || '';

  const [collegeCode, setCollegeCode] = useState(initialCollege);
  const [courseCode, setCourseCode] = useState(initialCourse);
  const [feeType, setFeeType] = useState('Tuition / Annual Course Fee');
  const [studentName, setStudentName] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [mobile, setMobile] = useState('');
  const [amount, setAmount] = useState(initialAmount);
  const [notes, setNotes] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [submitted, setSubmitted] = useState<SubmittedRequest | null>(null);

  const activeInstitution =
    institutions.find((item) => item.code.toUpperCase() === collegeCode.toUpperCase()) || institutions[0];

  const activeCourse =
    activeInstitution.courses.find((c) => c.code.toUpperCase() === courseCode.toUpperCase()) ||
    activeInstitution.courses[0];

  // Sync course & default amount whenever institution or query params change
  useEffect(() => {
    if (!activeInstitution.courses.length) return;
    const matched = activeInstitution.courses.find((c) => c.code.toUpperCase() === courseCode.toUpperCase());
    if (!matched) {
      const first = activeInstitution.courses[0];
      setCourseCode(first.code);
      const total = getCourseAnnualTotal(first);
      if (!initialAmount && total > 0) setAmount(String(total));
    } else if (!amount) {
      const total = getCourseAnnualTotal(matched);
      if (total > 0) setAmount(String(total));
    }
  }, [activeInstitution, courseCode]);

  function handleInstitutionChange(nextCode: string) {
    setCollegeCode(nextCode);
    setSubmitted(null);
    const nextInst = institutions.find((item) => item.code.toUpperCase() === nextCode.toUpperCase());
    if (nextInst?.courses[0]) {
      setCourseCode(nextInst.courses[0].code);
      const total = getCourseAnnualTotal(nextInst.courses[0]);
      setAmount(total > 0 ? String(total) : '');
    }
  }

  function handleCourseChange(nextCourseCode: string) {
    setCourseCode(nextCourseCode);
    setSubmitted(null);
    const nextCourse = activeInstitution.courses.find((c) => c.code === nextCourseCode);
    if (nextCourse) {
      const total = getCourseAnnualTotal(nextCourse);
      setAmount(total > 0 ? String(total) : '');
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !acceptedTerms) return;

    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    setSubmitted({
      refNo: `FEE-${activeInstitution.code}-${suffix}`,
      institutionCode: activeInstitution.code,
      institutionName: activeInstitution.name,
      courseName: activeCourse?.name || courseCode,
      courseCode: activeCourse?.code || courseCode,
      feeType,
      studentName: studentName.trim(),
      registrationNo: registrationNo.trim() || 'New Applicant',
      mobile: mobile.trim(),
      amount: numericAmount,
      notes: notes.trim(),
      submittedAt: new Date().toLocaleString('en-IN'),
    });
  }

  return (
    <div className="space-y-8">
      <section className="brand-grad text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-3">
          <Link
            to={`/institutions/${activeInstitution.slug}`}
            className="inline-flex items-center gap-1.5 text-xs text-indigo-100 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {activeInstitution.name}
          </Link>
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-6 h-6 text-amber-300" />
            <h1 className="text-2xl sm:text-3xl font-extrabold">Course Fee Payment Form</h1>
          </div>
          <p className="text-xs sm:text-sm text-indigo-100 max-w-2xl">
            Submit your fee payment request details below for {activeInstitution.name}. Online bank payment gateway
            transactions are enabled inside the official Student Mobile App.
          </p>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-start gap-3 text-xs text-indigo-950">
          <Info className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">Notice Regarding Payment Gateway Mode</div>
            <p className="text-indigo-900/90 leading-relaxed">
              This website provides a simple fee request &amp; challan details form. Direct bank payment gateway
              (UPI / Debit Card / Credit Card / Net Banking) is dedicated to the official Campus Student Mobile App
              subject to bank API approval, or fees may be deposited at the College Accounts Counter.
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Fee Payment Details Recorded</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reference No: <strong className="font-mono text-emerald-700">{submitted.refNo}</strong> ·{' '}
                  {submitted.submittedAt}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500">Institution:</span>
                <div className="font-bold text-slate-900">{submitted.institutionName}</div>
              </div>
              <div>
                <span className="text-slate-500">Course / Trade:</span>
                <div className="font-bold text-slate-900">
                  {submitted.courseName} ({submitted.courseCode})
                </div>
              </div>
              <div>
                <span className="text-slate-500">Student Name:</span>
                <div className="font-bold text-slate-900">{submitted.studentName}</div>
              </div>
              <div>
                <span className="text-slate-500">Registration / Application No:</span>
                <div className="font-mono font-semibold text-slate-800">{submitted.registrationNo}</div>
              </div>
              <div>
                <span className="text-slate-500">Mobile Number:</span>
                <div className="font-mono font-semibold text-slate-800">{submitted.mobile}</div>
              </div>
              <div>
                <span className="text-slate-500">Fee Amount ({submitted.feeType}):</span>
                <div className="font-extrabold text-emerald-700 text-sm">
                  ₹{submitted.amount.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Please complete your payment inside the <strong>New Indian Campus Student App</strong> or share reference{' '}
                <strong className="font-mono">{submitted.refNo}</strong> at the campus accounts counter to receive your
                official receipt.
              </span>
            </div>

            <div className="flex flex-wrap gap-3 text-xs">
              <button
                type="button"
                onClick={() => setSubmitted(null)}
                className="px-4 py-2.5 rounded-xl brand-grad text-white font-semibold"
              >
                Submit Another Fee Request
              </button>
              <Link
                to={`/institutions/${activeInstitution.slug}`}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50"
              >
                Return to {activeInstitution.code} Courses
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900">Student &amp; Course Fee Details</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Institution*</label>
                <select
                  required
                  value={activeInstitution.code}
                  onChange={(e) => handleInstitutionChange(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white"
                >
                  {institutions.map((inst) => (
                    <option key={inst.code} value={inst.code}>
                      {inst.code} — {inst.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Course / Trade*</label>
                <select
                  required
                  value={activeCourse?.code || ''}
                  onChange={(e) => handleCourseChange(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white"
                >
                  {activeInstitution.courses.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Student Full Name*</label>
                <input
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Enter student name"
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Registration / Application No</label>
                <input
                  value={registrationNo}
                  onChange={(e) => setRegistrationNo(e.target.value)}
                  placeholder="e.g. NIPC-2025-EE-001 (or New Admission)"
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

              <div>
                <label className="font-semibold text-slate-700">Fee Type*</label>
                <select
                  value={feeType}
                  onChange={(e) => setFeeType(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="Tuition / Annual Course Fee">Tuition / Annual Course Fee</option>
                  <option value="Admission / Registration Fee">Admission / Registration Fee</option>
                  <option value="Examination Fee">Examination Fee</option>
                  <option value="Other Academic Fee">Other Academic Fee</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Amount (₹)*</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Enter amount in INR"
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Remarks / Notes (Optional)</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Installment / semester note"
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-700 pt-1">
              <input
                type="checkbox"
                required
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I have read and agree to the{' '}
                <Link to={`/payment-policy?college=${activeInstitution.code}`} className="text-indigo-700 font-semibold underline">
                  Payment Terms and Conditions
                </Link>
                ,{' '}
                <Link to={`/refund-policy?college=${activeInstitution.code}`} className="text-indigo-700 font-semibold underline">
                  Refund Policy
                </Link>
                , and{' '}
                <Link to={`/cancellation-policy?college=${activeInstitution.code}`} className="text-indigo-700 font-semibold underline">
                  Cancellation Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              className="w-full sm:w-auto px-6 py-3 rounded-xl brand-grad text-white text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition inline-flex items-center justify-center gap-2"
            >
              <CreditCard className="w-4 h-4" />
              Continue with Payment Request
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
