import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { InstitutionProfile, useInstitutionsData } from '../../data/institutions';

function PolicyPageShell({
  badge,
  title,
  subtitle,
  activePath,
  icon: Icon,
  institution,
  institutions,
  onSelectCode,
  children,
}: {
  badge: string;
  title: string;
  subtitle: string;
  activePath: '/payment-policy' | '/refund-policy' | '/cancellation-policy';
  icon: React.ComponentType<{ className?: string }>;
  institution: InstitutionProfile;
  institutions: InstitutionProfile[];
  onSelectCode: (code: string) => void;
  children: React.ReactNode;
}) {
  const collegeParam = `?college=${institution.code}`;

  return (
    <div className="space-y-8">
      {/* Banner */}
      <section className="brand-grad text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-semibold text-amber-200">
            <Icon className="w-3.5 h-3.5" />
            <span>{badge}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight">{title}</h1>
          <p className="text-sm sm:text-base text-indigo-100 max-w-3xl leading-relaxed">{subtitle}</p>

          {/* Institution Selector + Policy Tabs */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 text-xs">
              <Link
                to={`/payment-policy${collegeParam}`}
                className={`px-3.5 py-2 rounded-xl font-semibold transition ${
                  activePath === '/payment-policy'
                    ? 'bg-white text-indigo-900 shadow-sm'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                1. Payment Policy
              </Link>
              <Link
                to={`/refund-policy${collegeParam}`}
                className={`px-3.5 py-2 rounded-xl font-semibold transition ${
                  activePath === '/refund-policy'
                    ? 'bg-white text-indigo-900 shadow-sm'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                2. Refund Policy
              </Link>
              <Link
                to={`/cancellation-policy${collegeParam}`}
                className={`px-3.5 py-2 rounded-xl font-semibold transition ${
                  activePath === '/cancellation-policy'
                    ? 'bg-white text-indigo-900 shadow-sm'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                3. Cancellation Policy
              </Link>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-indigo-100 font-medium">Institution:</span>
              <select
                aria-label="Select Institution"
                value={institution.code}
                onChange={(e) => onSelectCode(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white text-slate-900 font-semibold border border-white/30"
              >
                {institutions.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Body */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
        {children}

        {/* Shared Section: Contact Information */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900">Contact Information</h2>
          <p className="text-xs sm:text-sm text-slate-600">
            For payment-related queries, refund requests, cancellation submissions, or transaction assistance, please
            contact:
          </p>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs sm:text-sm">
            <div className="font-bold text-indigo-900 text-base">{institution.name}</div>
            <div className="flex items-start gap-2.5 text-slate-700">
              <MapPin className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <span>
                <strong>Address:</strong> {institution.address}
              </span>
            </div>
            <div className="flex items-start gap-2.5 text-slate-700">
              <Mail className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <span>
                <strong>Email:</strong> {institution.contactEmail}
              </span>
            </div>
            <div className="flex items-start gap-2.5 text-slate-700">
              <Phone className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <span>
                <strong>Contact Number:</strong> Campus Accounts &amp; Admissions Helpdesk (available via{' '}
                <Link to={`/contact?college=${institution.code}`} className="text-indigo-700 font-semibold underline">
                  Contact Us Form
                </Link>
                )
              </span>
            </div>
            <div className="flex items-start gap-2.5 text-slate-700">
              <Clock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <span>
                <strong>Office Hours:</strong> {institution.officeHours}
              </span>
            </div>
          </div>
        </section>

        {/* Shared Section: Policy Updates */}
        <section className="bg-indigo-50/70 rounded-2xl border border-indigo-100 p-5 space-y-1.5 text-xs sm:text-sm text-slate-700">
          <div className="font-bold text-indigo-950">Policy Updates</div>
          <p>
            {institution.name} reserves the right to update or modify this policy from time to time. Any changes will be
            published on the official website. By proceeding with an online payment, students, parents, and applicants
            acknowledge that they have read and agreed to these terms.
          </p>
        </section>
      </div>
    </div>
  );
}

function useSelectedPolicyInstitution() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { institutions } = useInstitutionsData();
  const queryCode = (searchParams.get('college') || 'NIPC').toUpperCase();
  const [selectedCode, setSelectedCode] = useState(queryCode);

  useEffect(() => {
    setSelectedCode(queryCode);
  }, [queryCode]);

  const institution =
    institutions.find((item) => item.code.toUpperCase() === selectedCode.toUpperCase()) || institutions[0];

  function handleSelectCode(code: string) {
    setSelectedCode(code);
    setSearchParams({ college: code });
  }

  return { institution, institutions, handleSelectCode };
}

function BulletList({ items, iconColor = 'text-indigo-600' }: { items: string[]; iconColor?: string }) {
  return (
    <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5">
          <CheckCircle2 className={`w-4 h-4 ${iconColor} shrink-0 mt-0.5`} />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function PaymentPolicyPage() {
  const { institution, institutions, handleSelectCode } = useSelectedPolicyInstitution();

  return (
    <PolicyPageShell
      badge="Official Online Payment Terms"
      title="Payment Policy"
      subtitle={`Online payment terms and conditions for ${institution.name} covering Mobile Application and website fee payments.`}
      activePath="/payment-policy"
      icon={CreditCard}
      institution={institution}
      institutions={institutions}
      onSelectCode={handleSelectCode}
    >
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900">1. Introduction</h2>
        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
          Welcome to the official website of <strong>{institution.name}</strong>. This Payment Policy explains the terms
          and conditions related to online payments made through our Mobile Application and official website for
          admission fees, registration fees, tuition fees, examination fees, and other academic services.
        </p>
        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
          By making an online payment through our Mobile Application or website, students, parents, and applicants agree
          to the terms mentioned in this policy.
        </p>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900">2. Online Payment Policy</h2>
        <BulletList
          items={[
            'The college provides an online payment facility for students, parents, and applicants.',
            'Payments can be made through available payment methods such as Debit Cards, Credit Cards, UPI, Net Banking, and other supported payment gateways.',
            'All payments must be made through the official college Mobile Application or authorized payment gateway.',
            'Students are advised to verify the fee amount and student details before making payment.',
            `A payment receipt (prefixed with ${institution.receiptPrefix}) or transaction confirmation will be generated after successful payment.`,
            'Students should keep the payment receipt for future reference.',
          ]}
        />
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-amber-600" />
          <h2 className="text-lg font-extrabold text-slate-900">3. Failed or Pending Transactions</h2>
        </div>
        <BulletList
          iconColor="text-amber-600"
          items={[
            'If the payment amount has been deducted from your bank account but the transaction status shows Failed or Pending, please wait for the bank or payment gateway to update the transaction.',
            'In case of a failed transaction, any amount deducted will be refunded automatically by the bank or payment gateway, subject to its processing rules.',
            'Students should not make repeated payments without checking the previous transaction status.',
            'For assistance, contact the college accounts department with your transaction ID and payment details.',
          ]}
        />
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5 text-emerald-600" />
          <h2 className="text-lg font-extrabold text-slate-900">4. Payment Security &amp; Duplicate Payment</h2>
        </div>
        <BulletList
          iconColor="text-emerald-600"
          items={[
            'All online payments are processed through a secure third-party payment gateway.',
            "The college does not store students' debit card, credit card, UPI PIN, or banking passwords.",
            'Students should never share their OTP, PIN, or confidential banking details with anyone.',
            'Users are advised to make payments only through the official Mobile Application.',
            'Duplicate Payment: If a student accidentally makes a duplicate payment for the same fee, they should immediately contact the college accounts department with both transaction receipts. The college will verify the transactions and take appropriate action according to its Refund Policy.',
          ]}
        />
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <Link
          to={`/refund-policy?college=${institution.code}`}
          className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 transition flex items-center justify-between"
        >
          <div>
            <div className="font-bold text-slate-900">Read Fee Refund Policy →</div>
            <div className="text-slate-500 mt-0.5">Refund eligibility, written request &amp; bank timelines</div>
          </div>
          <RotateCcw className="w-4 h-4 text-indigo-600" />
        </Link>
        <Link
          to={`/cancellation-policy?college=${institution.code}`}
          className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 transition flex items-center justify-between"
        >
          <div>
            <div className="font-bold text-slate-900">Read Cancellation Policy →</div>
            <div className="text-slate-500 mt-0.5">Admission cancellation &amp; gateway rules</div>
          </div>
          <XCircle className="w-4 h-4 text-indigo-600" />
        </Link>
      </div>
    </PolicyPageShell>
  );
}

export function RefundPolicyPage() {
  const { institution, institutions, handleSelectCode } = useSelectedPolicyInstitution();

  return (
    <PolicyPageShell
      badge="Fee Refund Eligibility & Procedure"
      title="Refund Policy"
      subtitle={`Fee refund eligibility, documentation procedure, and settlement timelines for ${institution.name}.`}
      activePath="/refund-policy"
      icon={RotateCcw}
      institution={institution}
      institutions={institutions}
      onSelectCode={handleSelectCode}
    >
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900">1. Fee Refund Policy &amp; Eligibility</h2>
        <BulletList
          items={[
            'Fees paid to the college are subject to the applicable admission and refund rules of the college and relevant regulatory authorities.',
            'Refund requests must be submitted in writing to the college administration along with the payment receipt and necessary documents.',
            "Refund eligibility and the applicable deduction, if any, will be determined according to the college's approved refund rules and applicable regulatory guidelines.",
            'Admission, registration, tuition, and other fees may have different refund conditions.',
            'Any eligible refund will be processed through the original payment method or another approved method (bank transfer).',
            'The refund processing time may depend on the bank, payment gateway, and applicable institutional procedures.',
          ]}
        />
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-indigo-600" />
          <h2 className="text-lg font-extrabold text-slate-900">2. Refund Request Procedure</h2>
        </div>
        <BulletList
          items={[
            'Step 1: Submit a signed written refund application addressed to the Principal / Accounts Department clearly stating student registration number, course, and reason.',
            'Step 2: Attach copies of the official fee payment receipt, transaction ID / UTR reference, and No-Dues / withdrawal clearance if applicable.',
            'Step 3: Institutional accounts team verifies fee ledger entries and bank settlement confirmation.',
            `Expected Turnaround: ${institution.refundPolicy.processingTimeline} after formal approval.`,
          ]}
        />
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <h2 className="text-lg font-extrabold text-slate-900">3. Failed &amp; Duplicate Payment Refunds</h2>
        </div>
        <BulletList
          iconColor="text-emerald-600"
          items={[
            'If a transaction amount is debited while status shows Failed or Pending, the amount is automatically reconciled and refunded by the bank or payment gateway as per settlement rules.',
            'If a student accidentally makes a duplicate payment for the same fee head, both transaction receipts must be shared immediately with the college accounts department for verification and adjustment or refund.',
          ]}
        />
      </section>
    </PolicyPageShell>
  );
}

export function CancellationPolicyPage() {
  const { institution, institutions, handleSelectCode } = useSelectedPolicyInstitution();

  return (
    <PolicyPageShell
      badge="Admission & Payment Cancellation Rules"
      title="Cancellation Policy"
      subtitle={`Online payment cancellation limits and admission/course withdrawal rules for ${institution.name}.`}
      activePath="/cancellation-policy"
      icon={XCircle}
      institution={institution}
      institutions={institutions}
      onSelectCode={handleSelectCode}
    >
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900">1. Payment Cancellation Policy</h2>
        <BulletList
          iconColor="text-amber-600"
          items={[
            'Students must carefully verify all details (student name, registration number, course, fee head, and amount) before confirming an online payment.',
            'Once a payment has been successfully completed, it cannot be cancelled directly through the payment gateway.',
            'If a student wishes to cancel an admission or withdraw from a course, the request must be submitted in writing to the college administration.',
            "Cancellation and any applicable refund will be governed by the college's admission and refund rules.",
            'Convenience fees or payment gateway charges, if applicable, will be treated according to the applicable rules and regulations.',
          ]}
        />
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900">2. Admission / Course Withdrawal Rules</h2>
        <BulletList
          items={[
            'Written withdrawal / admission cancellation applications must be lodged at the campus administrative office along with original fee receipts and student ID.',
            'Registration / prospectus processing fees are non-refundable after document verification and seat allotment.',
            'Upon approval of withdrawal, the student portal login and access are updated accordingly, and any eligible fee balance refund is handled per the Refund Policy.',
          ]}
        />
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-extrabold text-slate-900">3. Pending / Interrupted Gateway Payments</h2>
        <BulletList
          items={[
            'Do not attempt multiple rapid repayments if a transaction is interrupted or marked Pending.',
            'Wait for gateway status reconciliation and contact the college accounts office with your Transaction ID if the status does not update automatically.',
          ]}
        />
      </section>
    </PolicyPageShell>
  );
}
