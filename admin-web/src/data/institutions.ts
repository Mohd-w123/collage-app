import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export type AdmissionTypeCode = 'REGULAR_1ST_YEAR' | 'DIRECT_2ND_YEAR' | 'WP';

export interface PublicFeeHead {
  id: string;
  name: string;
  amount: number;
  isDefaultOnAdmission: boolean;
}

export interface PublicFeeStructure {
  id: string;
  sessionId: string;
  session: { id: string; name: string };
  feeHeads: PublicFeeHead[];
}

export interface PublicDocumentRule {
  id: string;
  isMandatory: boolean;
  documentType: { code: string; name: string };
}

export interface PublicCourse {
  id: string;
  code: string;
  name: string;
  admissionType: AdmissionTypeCode;
  durationYears: number;
  feeStructures: PublicFeeStructure[];
  documentRules: PublicDocumentRule[];
}

export interface InstitutionProfile {
  id: string;
  code: string;
  slug: string;
  shortName: string;
  name: string;
  city: string;
  address: string;
  category: string;
  tagline: string;
  overview: string;
  eligibilitySummary: string;
  highlights: string[];
  receiptPrefix: string;
  contactEmail: string;
  contactPhone: string;
  officeHours: string;
  paymentPolicy: {
    summary: string;
    acceptedModes: string[];
    rules: string[];
  };
  refundPolicy: {
    summary: string;
    rules: string[];
    processingTimeline: string;
  };
  courses: PublicCourse[];
  isLiveSynced?: boolean;
}

export interface PublicSession {
  id: string;
  name: string;
}

interface RawPublicInstitution {
  id: string;
  code: string;
  name: string;
  city: string;
  receiptPrefix: string;
  courses: PublicCourse[];
}

const DEFAULT_SESSIONS: PublicSession[] = [
  { id: 'fallback-2025-26', name: '2025-26' },
  { id: 'fallback-2026-27', name: '2026-27' },
];

function makeFallbackFeeStructures(heads: Array<{ name: string; amount: number }>): PublicFeeStructure[] {
  return [
    {
      id: 'fs-2025-26',
      sessionId: 'fallback-2025-26',
      session: { id: 'fallback-2025-26', name: '2025-26' },
      feeHeads: heads.map((h, i) => ({
        id: `fh-${i}`,
        name: h.name,
        amount: h.amount,
        isDefaultOnAdmission: true,
      })),
    },
  ];
}

function makeFallbackDocs(names: Array<{ name: string; mandatory?: boolean }>): PublicDocumentRule[] {
  return names.map((d, idx) => ({
    id: `doc-${idx}`,
    isMandatory: d.mandatory ?? true,
    documentType: { code: `DOC_${idx}`, name: d.name },
  }));
}

const STANDARD_GROUP_PAYMENT_RULES = [
  'All fee payments must be deposited only through the official Student Mobile App / online ICICI Bank payment gateway or directly at the authorized Campus Accounts Counter.',
  'Each college maintains a dedicated settlement account; official computer-generated PDF receipts carry the institution prefix and unique serial number.',
  'University/Board examination, back-form, migration, or special certificate charges notified separately are payable within the announced circular deadlines.',
  'If an online UPI or net-banking transaction is debited but shows pending, allow 2–3 working days for automated gateway settlement before initiating a second payment.',
  'Partial/installment payments against approved fee heads are credited immediately to the student ledger upon receipt confirmation.',
];

const STANDARD_GROUP_REFUND_RULES = [
  'Admission registration/application processing charges are non-refundable once the admission form is verified and recorded.',
  'Requests for seat cancellation or withdrawal after admission confirmation must be submitted in writing to the Principal/Accounts Office along with original fee receipts.',
  'Duplicate or excess online transactions caused by technical or network errors are verified against bank settlement logs and refunded to the original payment source.',
  'No fee refund applies once the academic session attendance, board/university registration, or examination enrollment is completed, except where mandated by statutory council norms.',
  'Approved refunds are processed exclusively via bank transfer (NEFT/IMPS/Original UPI source) after No-Dues clearance; cash refunds are not issued.',
];

export const INSTITUTION_CATALOG: InstitutionProfile[] = [
  {
    id: 'nipc',
    code: 'NIPC',
    slug: 'nipc',
    shortName: 'Polytechnic College',
    name: 'New Indian Polytechnic College Dundlod',
    city: 'Dundlod, Jhunjhunu',
    address: 'Dundlod Campus, Dist. Jhunjhunu, Rajasthan',
    category: 'Engineering & Polytechnic Diploma',
    tagline: 'Industry-oriented 3-Year & Lateral Entry Diploma Engineering programs.',
    overview:
      'New Indian Polytechnic College Dundlod offers diploma engineering programs in Electrical, Mechanical, and Civil Engineering across Regular 1st Year, Direct 2nd Year (Lateral), and Working Professional streams with hands-on laboratories and workshop training.',
    eligibilitySummary:
      'Regular 1st Year: 10th pass from recognized board. Direct 2nd Year / WP: 12th (PCM/Vocational) or 2-Year ITI pass as per technical board norms.',
    highlights: [
      'Regular 1st Year, Direct 2nd Year & Working Professional (WP) tracks',
      'Dedicated Electrical, Mechanical & Civil engineering labs and workshops',
      'Direct official PDF receipts prefixed with NIPC',
    ],
    receiptPrefix: 'NIPC',
    contactEmail: 'nipsnawalgarh@gmail.com',
    contactPhone: '9982632828',
    officeHours: 'Mon – Sat · 9:00 AM – 4:30 PM',
    paymentPolicy: {
      summary: 'Annual composite tuition fee is settled strictly into the NIPC dedicated institution account with instant ledger update.',
      acceptedModes: ['ICICI Bank UPI / NetBanking / Card (Student App)', 'Campus Cash Counter', 'Bank Transfer / NEFT / Demand Draft'],
      rules: STANDARD_GROUP_PAYMENT_RULES,
    },
    refundPolicy: {
      summary: 'Cancellation, duplicate payment, and withdrawal refunds follow institutional accounts verification and technical board norms.',
      rules: STANDARD_GROUP_REFUND_RULES,
      processingTimeline: '7 – 15 working days after written approval and bank reconciliation',
    },
    courses: [
      {
        id: 'nipc-ee-1y',
        code: 'EE-1Y',
        name: 'Electrical Engineering',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 3,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Composite Tuition Fee', amount: 27000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: 'Aadhar Card' }, { name: 'Photo' }, { name: 'ABC / APAAR ID' }]),
      },
      {
        id: 'nipc-me-1y',
        code: 'ME-1Y',
        name: 'Mechanical Engineering',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 3,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Composite Tuition Fee', amount: 25000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: 'Aadhar Card' }, { name: 'Photo' }, { name: 'ABC / APAAR ID' }]),
      },
      {
        id: 'nipc-ce-1y',
        code: 'CE-1Y',
        name: 'Civil Engineering',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 3,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Composite Tuition Fee', amount: 25000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: 'Aadhar Card' }, { name: 'Photo' }, { name: 'ABC / APAAR ID' }]),
      },
      {
        id: 'nipc-ee-2y',
        code: 'EE-2Y',
        name: 'Electrical Engineering',
        admissionType: 'DIRECT_2ND_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Composite Tuition Fee (Direct 2nd Year)', amount: 34000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: '12th / ITI Marksheet' }, { name: 'Aadhar Card' }, { name: 'ABC / APAAR ID' }]),
      },
      {
        id: 'nipc-me-2y',
        code: 'ME-2Y',
        name: 'Mechanical Engineering',
        admissionType: 'DIRECT_2ND_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Composite Tuition Fee (Direct 2nd Year)', amount: 27000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: '12th / ITI Marksheet' }, { name: 'Aadhar Card' }, { name: 'ABC / APAAR ID' }]),
      },
      {
        id: 'nipc-ce-2y',
        code: 'CE-2Y',
        name: 'Civil Engineering',
        admissionType: 'DIRECT_2ND_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Composite Tuition Fee (Direct 2nd Year)', amount: 27000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: '12th / ITI Marksheet' }, { name: 'Aadhar Card' }, { name: 'ABC / APAAR ID' }]),
      },
      {
        id: 'nipc-wpee',
        code: 'WPEE',
        name: 'WP Electrical Engineering',
        admissionType: 'WP',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([{ name: 'WP Annual Tuition Fee', amount: 27000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: '12th / ITI Marksheet' }, { name: 'Aadhar Card' }, { name: 'ABC / APAAR ID' }]),
      },
      {
        id: 'nipc-wpme',
        code: 'WPME',
        name: 'WP Mechanical Engineering',
        admissionType: 'WP',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([{ name: 'WP Annual Tuition Fee', amount: 27000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: '12th / ITI Marksheet' }, { name: 'Aadhar Card' }, { name: 'ABC / APAAR ID' }]),
      },
    ],
  },
  {
    id: 'niti',
    code: 'NITI',
    slug: 'niti',
    shortName: 'Private ITI Nawalgarh',
    name: 'New Indian Private ITI Nawalgarh',
    city: 'Nawalgarh, Jhunjhunu',
    address: 'Nawalgarh Campus, Dist. Jhunjhunu, Rajasthan',
    category: 'Skill & Vocational Trade Training (ITI)',
    tagline: 'Practical technical skill trades preparing skilled technicians for industry & PSUs.',
    overview:
      'New Indian Private ITI Nawalgarh trains students in high-demand vocational trades including Electrician, Fitter, Mechanic Diesel, and Electronics with practical workshop exposure aligned with NCVT/SCVT skill standards.',
    eligibilitySummary:
      '10th pass from recognized board (Science & Mathematics preferred for Electrician, Fitter, and Electronics trades).',
    highlights: [
      'Job-ready practical workshop & tool training across 4 core trades',
      'Affordable annual fee plan with separate ₹500 registration fee',
      'Official receipts issued with NITI prefix',
    ],
    receiptPrefix: 'NITI',
    contactEmail: 'nipsnawalgarh@gmail.com',
    contactPhone: '9982632828',
    officeHours: 'Mon – Sat · 9:00 AM – 4:30 PM',
    paymentPolicy: {
      summary: 'Annual trade fees and registration fees are collected in the dedicated NITI settlement account with PDF receipts.',
      acceptedModes: ['ICICI Bank UPI / NetBanking / Card (Student App)', 'Campus Cash Counter', 'Bank Transfer / NEFT / Demand Draft'],
      rules: STANDARD_GROUP_PAYMENT_RULES,
    },
    refundPolicy: {
      summary: 'Registration fee is non-refundable post-enrollment; duplicate or pre-commencement cancellation claims follow review.',
      rules: STANDARD_GROUP_REFUND_RULES,
      processingTimeline: '7 – 15 working days after written approval and bank reconciliation',
    },
    courses: [
      {
        id: 'niti-el',
        code: 'ITI-EL',
        name: 'Electrician',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([
          { name: 'Annual Trade Fee', amount: 20000 },
          { name: 'Registration Fee', amount: 500 },
        ]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: 'Aadhar Card' }, { name: 'Domicile Certificate' }, { name: 'Caste Certificate' }]),
      },
      {
        id: 'niti-ft',
        code: 'ITI-FT',
        name: 'Fitter',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([
          { name: 'Annual Trade Fee', amount: 20000 },
          { name: 'Registration Fee', amount: 500 },
        ]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: 'Aadhar Card' }, { name: 'Domicile Certificate' }, { name: 'Caste Certificate' }]),
      },
      {
        id: 'niti-md',
        code: 'ITI-MD',
        name: 'Mechanic Diesel',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 1,
        feeStructures: makeFallbackFeeStructures([
          { name: 'Annual Trade Fee', amount: 20000 },
          { name: 'Registration Fee', amount: 500 },
        ]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: 'Aadhar Card' }, { name: 'Domicile Certificate' }, { name: 'Caste Certificate' }]),
      },
      {
        id: 'niti-ec',
        code: 'ITI-EC',
        name: 'Electronics',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([
          { name: 'Annual Trade Fee', amount: 20000 },
          { name: 'Registration Fee', amount: 500 },
        ]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: 'Aadhar Card' }, { name: 'Domicile Certificate' }, { name: 'Caste Certificate' }]),
      },
    ],
  },
  {
    id: 'niip',
    code: 'NIIP',
    slug: 'niip',
    shortName: 'Institute of Pharmacy',
    name: 'New Indian Institute of Pharmacy',
    city: 'Dundlod, Jhunjhunu',
    address: 'Dundlod Campus, Dist. Jhunjhunu, Rajasthan',
    category: 'Pharmaceutical Sciences',
    tagline: '2-Year Diploma in Pharmacy (D.Pharm) with dedicated pharma laboratories.',
    overview:
      'New Indian Institute of Pharmacy offers the 2-Year Diploma in Pharmacy (D.Pharm) equipping students for careers in hospital pharmacy, clinical dispensing, community healthcare, and pharmaceutical industry.',
    eligibilitySummary:
      '10+2 pass with Physics, Chemistry, and Biology/Mathematics (PCM/PCB) from a recognized board.',
    highlights: [
      '2-Year D.Pharm program with structured Pharmaceutics & Chemistry labs',
      'Transparent itemized fee breakup covering Tuition, Enrollment, Practical & Exam Form fees',
      'Dedicated NIIP settlement account & digital receipt archive',
    ],
    receiptPrefix: 'NIIP',
    contactEmail: 'nipsnawalgarh@gmail.com',
    contactPhone: '9982632828',
    officeHours: 'Mon – Sat · 9:00 AM – 4:30 PM',
    paymentPolicy: {
      summary: 'Tuition, enrollment, practical, and examination fee heads are payable via NIIP payment gateway or accounts office.',
      acceptedModes: ['ICICI Bank UPI / NetBanking / Card (Student App)', 'Campus Cash Counter', 'Bank Transfer / NEFT / Demand Draft'],
      rules: STANDARD_GROUP_PAYMENT_RULES,
    },
    refundPolicy: {
      summary: 'Fee cancellation and refund claims are processed in alignment with statutory pharmacy council and college guidelines.',
      rules: STANDARD_GROUP_REFUND_RULES,
      processingTimeline: '7 – 15 working days after written approval and bank reconciliation',
    },
    courses: [
      {
        id: 'niip-dpharm',
        code: 'DPHARM',
        name: 'Diploma in Pharmacy',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([
          { name: 'Tuition Fees', amount: 65000 },
          { name: 'Enrollment Fees', amount: 5000 },
          { name: 'Practical Fees', amount: 6000 },
          { name: 'Exam Form Fees', amount: 4000 },
        ]),
        documentRules: makeFallbackDocs([
          { name: '10th Marksheet' },
          { name: '12th Marksheet' },
          { name: 'Aadhar Card' },
          { name: 'ABC / APAAR ID' },
          { name: 'Domicile Certificate' },
          { name: 'Migration Certificate' },
        ]),
      },
    ],
  },
  {
    id: 'lsrk',
    code: 'LSRK',
    slug: 'lsrk',
    shortName: 'Special Education College (D.Ed)',
    name: 'Late Shri Ram Kumar College of Special Education',
    city: 'Jhunjhunu',
    address: 'Jhunjhunu Campus, Rajasthan',
    category: 'Special Education Diploma (D.Ed SE)',
    tagline: 'Training compassionate educators in Hearing Impairment & Intellectual/Developmental Disabilities.',
    overview:
      'Late Shri Ram Kumar College of Special Education offers specialized 2-year D.Ed SE programs in Hearing Impairment (HI) and Intellectual & Developmental Disabilities (IDD), combining pedagogy with practical inclusive-teaching exposure.',
    eligibilitySummary:
      '10+2 or equivalent passed with minimum required aggregate marks from a recognized board.',
    highlights: [
      'Specializations in Hearing Impairment (HI) & Intellectual/Developmental Disabilities (IDD)',
      'Structured practical & teaching practicum integrated across 2 years',
      'Dedicated LSRK official receipt generation & online ledger',
    ],
    receiptPrefix: 'LSRK',
    contactEmail: 'nipsnawalgarh@gmail.com',
    contactPhone: '9982632828',
    officeHours: 'Mon – Sat · 9:00 AM – 4:30 PM',
    paymentPolicy: {
      summary: 'Annual tuition and practical fee heads are settled directly to the LSRK college account with instant digital receipts.',
      acceptedModes: ['ICICI Bank UPI / NetBanking / Card (Student App)', 'Campus Cash Counter', 'Bank Transfer / NEFT / Demand Draft'],
      rules: STANDARD_GROUP_PAYMENT_RULES,
    },
    refundPolicy: {
      summary: 'Cancellation and duplicate transaction refund claims are settled strictly via bank transfer post-verification.',
      rules: STANDARD_GROUP_REFUND_RULES,
      processingTimeline: '7 – 15 working days after written approval and bank reconciliation',
    },
    courses: [
      {
        id: 'lsrk-ded-hi',
        code: 'DED-HI',
        name: 'D.Ed SE HI',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([
          { name: 'Annual Tuition Fee', amount: 60000 },
          { name: 'Practical Fees', amount: 5000 },
        ]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: '12th Marksheet' }, { name: 'Aadhar Card' }]),
      },
      {
        id: 'lsrk-ded-idd',
        code: 'DED-IDD',
        name: 'D.Ed SE IDD',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([
          { name: 'Annual Tuition Fee', amount: 60000 },
          { name: 'Practical Fees', amount: 5000 },
        ]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: '12th Marksheet' }, { name: 'Aadhar Card' }]),
      },
    ],
  },
  {
    id: 'niah',
    code: 'NIAH',
    slug: 'niah',
    shortName: 'Allied & Healthcare Science',
    name: 'New Indian Institute of Allied and Healthcare Science',
    city: 'Jhunjhunu',
    address: 'Jhunjhunu Campus, Rajasthan',
    category: 'Allied Health & Paramedical Sciences',
    tagline: 'Clinical diagnostic diploma programs in Medical Lab Technology & Radiation Technology.',
    overview:
      'New Indian Institute of Allied and Healthcare Science prepares allied healthcare professionals through 2-year diploma programs in Medical Laboratory Technology (DMLT) and Radiation Technology (DRT) with clinical lab focus.',
    eligibilitySummary:
      '10+2 pass with Science stream (Biology/Mathematics) from a recognized board.',
    highlights: [
      '2-Year Diploma programs in DMLT and DRT',
      'Clinical diagnostic laboratory and imaging curriculum focus',
      'Official NIAH receipts & mobile fee ledger support',
    ],
    receiptPrefix: 'NIAH',
    contactEmail: 'nipsnawalgarh@gmail.com',
    contactPhone: '9982632828',
    officeHours: 'Mon – Sat · 9:00 AM – 4:30 PM',
    paymentPolicy: {
      summary: 'Annual course fee payments are accepted via NIAH online payment gateway or authorized accounts desk.',
      acceptedModes: ['ICICI Bank UPI / NetBanking / Card (Student App)', 'Campus Cash Counter', 'Bank Transfer / NEFT / Demand Draft'],
      rules: STANDARD_GROUP_PAYMENT_RULES,
    },
    refundPolicy: {
      summary: 'Pre-registration cancellations and duplicate payment reversals are reviewed against official bank settlement logs.',
      rules: STANDARD_GROUP_REFUND_RULES,
      processingTimeline: '7 – 15 working days after written approval and bank reconciliation',
    },
    courses: [
      {
        id: 'niah-dmlt',
        code: 'DMLT',
        name: 'DMLT',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Course Fee', amount: 55000 }]),
        documentRules: makeFallbackDocs([
          { name: '10th Marksheet' },
          { name: '12th Marksheet' },
          { name: 'Aadhar Card' },
          { name: 'Domicile Certificate' },
          { name: 'Migration Certificate' },
        ]),
      },
      {
        id: 'niah-drt',
        code: 'DRT',
        name: 'DRT',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 2,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Course Fee', amount: 55000 }]),
        documentRules: makeFallbackDocs([
          { name: '10th Marksheet' },
          { name: '12th Marksheet' },
          { name: 'Aadhar Card' },
          { name: 'Domicile Certificate' },
          { name: 'Migration Certificate' },
        ]),
      },
    ],
  },
  {
    id: 'nist',
    code: 'NIST',
    slug: 'nist',
    shortName: 'Special Teacher Training (B.Ed)',
    name: 'New Indian Special Teacher Training College',
    city: 'Jhunjhunu',
    address: 'Jhunjhunu Campus, Rajasthan',
    category: 'Special Education Degree (B.Ed SE)',
    tagline: '4-Year integrated B.Ed Special Education degree programs for inclusive schooling.',
    overview:
      'New Indian Special Teacher Training College conducts 4-year B.Ed Special Education degree programs in Hearing Impairment (HI) and Intellectual & Developmental Disabilities (IDD), preparing qualified educators for special and inclusive schools.',
    eligibilitySummary:
      '10+2 or qualifying degree/academic credentials as prescribed by affiliating university and special education regulatory norms.',
    highlights: [
      '4-Year B.Ed SE specializations in HI & IDD',
      'Structured teaching internship and inclusive pedagogy',
      'Official NIST account receipts & digital document tracking',
    ],
    receiptPrefix: 'NIST',
    contactEmail: 'nipsnawalgarh@gmail.com',
    contactPhone: '9982632828',
    officeHours: 'Mon – Sat · 9:00 AM – 4:30 PM',
    paymentPolicy: {
      summary: 'Annual degree fees are collected directly through NIST official online payment channels or accounts office.',
      acceptedModes: ['ICICI Bank UPI / NetBanking / Card (Student App)', 'Campus Cash Counter', 'Bank Transfer / NEFT / Demand Draft'],
      rules: STANDARD_GROUP_PAYMENT_RULES,
    },
    refundPolicy: {
      summary: 'Withdrawal and duplicate payment refunds are settled via bank transfer following affiliating norms and verification.',
      rules: STANDARD_GROUP_REFUND_RULES,
      processingTimeline: '7 – 15 working days after written approval and bank reconciliation',
    },
    courses: [
      {
        id: 'nist-bed-hi',
        code: 'BED-HI',
        name: 'B.Ed SE HI',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 4,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Course Fee', amount: 40000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: '12th Marksheet' }, { name: 'Aadhar Card' }, { name: 'Photo' }]),
      },
      {
        id: 'nist-bed-idd',
        code: 'BED-IDD',
        name: 'B.Ed SE IDD',
        admissionType: 'REGULAR_1ST_YEAR',
        durationYears: 4,
        feeStructures: makeFallbackFeeStructures([{ name: 'Annual Course Fee', amount: 40000 }]),
        documentRules: makeFallbackDocs([{ name: '10th Marksheet' }, { name: '12th Marksheet' }, { name: 'Aadhar Card' }, { name: 'Photo' }]),
      },
    ],
  },
];

export function formatAdmissionType(type: AdmissionTypeCode): string {
  if (type === 'DIRECT_2ND_YEAR') return 'Direct 2nd Year (Lateral)';
  if (type === 'WP') return 'Working Professional (WP)';
  return 'Regular 1st Year';
}

export function getCourseAnnualTotal(course: PublicCourse, sessionId?: string): number {
  const fs =
    (sessionId ? course.feeStructures.find((item) => item.sessionId === sessionId) : undefined) ||
    course.feeStructures[0];
  if (!fs) return 0;
  return fs.feeHeads.reduce((sum, head) => sum + head.amount, 0);
}

/**
 * Loads live institution, course, and visible fee structure data from /api/public/institutions,
 * merging it with static institutional metadata and falling back gracefully if offline.
 */
export function useInstitutionsData() {
  const [institutions, setInstitutions] = useState<InstitutionProfile[]>(INSTITUTION_CATALOG);
  const [sessions, setSessions] = useState<PublicSession[]>(DEFAULT_SESSIONS);
  const [loading, setLoading] = useState(true);
  const [isLiveSynced, setIsLiveSynced] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get<{ institutions: RawPublicInstitution[]; sessions: PublicSession[] }>('/public/institutions')
      .then((res) => {
        if (!active || !res.institutions?.length) return;

        const liveByCode = new Map(res.institutions.map((item) => [item.code.toUpperCase(), item]));
        const merged = INSTITUTION_CATALOG.map((base) => {
          const live = liveByCode.get(base.code.toUpperCase());
          if (!live) return base;
          return {
            ...base,
            id: live.id,
            name: live.name || base.name,
            city: live.city || base.city,
            receiptPrefix: live.receiptPrefix || base.receiptPrefix,
            courses: live.courses.length ? live.courses : base.courses,
            isLiveSynced: true,
          };
        });

        // Include any new institutions added dynamically from the Admin Panel
        const knownCodes = new Set(INSTITUTION_CATALOG.map((item) => item.code.toUpperCase()));
        const extra = res.institutions
          .filter((item) => !knownCodes.has(item.code.toUpperCase()))
          .map((item): InstitutionProfile => ({
            id: item.id,
            code: item.code,
            slug: item.code.toLowerCase(),
            shortName: item.name,
            name: item.name,
            city: item.city,
            address: `${item.city}, Rajasthan`,
            category: 'Constituent Institution',
            tagline: `Career-focused academic programs at ${item.name}.`,
            overview: `${item.name} is part of the New Indian Group of Institutions located in ${item.city}.`,
            eligibilitySummary: 'Admissions conducted strictly as per state and regulatory board eligibility norms.',
            highlights: [`Official receipts prefixed with ${item.receiptPrefix}`, 'Digital student ledger & document portal'],
            receiptPrefix: item.receiptPrefix,
            contactEmail: 'nipsnawalgarh@gmail.com',
            contactPhone: '9982632828',
            officeHours: 'Mon – Sat · 9:00 AM – 4:30 PM',
            paymentPolicy: {
              summary: `Fees are payable directly to the ${item.code} institutional account via online gateway or campus counter.`,
              acceptedModes: ['ICICI Bank UPI / NetBanking / Card (Student App)', 'Campus Cash Counter', 'Bank Transfer / NEFT / Demand Draft'],
              rules: STANDARD_GROUP_PAYMENT_RULES,
            },
            refundPolicy: {
              summary: 'Cancellation and excess payment refunds follow accounts verification and statutory academic norms.',
              rules: STANDARD_GROUP_REFUND_RULES,
              processingTimeline: '7 – 15 working days after written approval and bank reconciliation',
            },
            courses: item.courses,
            isLiveSynced: true,
          }));

        setInstitutions([...merged, ...extra]);
        if (res.sessions?.length) setSessions(res.sessions);
        setIsLiveSynced(true);
      })
      .catch(() => {
        // Keep built-in fallback catalog cleanly on offline / preview failure
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return { institutions, sessions, loading, isLiveSynced };
}
