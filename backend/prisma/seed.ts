import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { AdmissionType, AdminRole, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DOCUMENT_TYPES = [
  { code: 'TENTH_MARKSHEET', name: '10th Marksheet', description: 'Secondary / 10th board marksheet' },
  { code: 'TWELFTH_OR_ITI_MARKSHEET', name: '12th / ITI Marksheet', description: '12th or ITI marksheet' },
  { code: 'TWELFTH_MARKSHEET', name: '12th Marksheet', description: 'Senior Secondary / 12th marksheet' },
  { code: 'LAST_YEAR_MARKSHEET', name: 'Last Year Marksheet', description: 'Previous qualifying year marksheet' },
  { code: 'AADHAR_CARD', name: 'Aadhar Card', description: 'Government Aadhar identity card' },
  { code: 'PHOTO', name: 'Photo', description: 'Passport size photograph' },
  { code: 'SIGN', name: 'Sign', description: 'Student signature scan' },
  { code: 'ABC_ID', name: 'ABC ID', description: 'Academic Bank of Credits / APAAR ID' },
  { code: 'DOMICILE_CERT', name: 'Domicile Certificate', description: 'State domicile / bonafide certificate' },
  { code: 'CASTE_CERT', name: 'Caste Certificate', description: 'Category / caste certificate if applicable' },
  { code: 'GAP_CERT', name: 'Gap Certificate', description: 'Gap affidavit / certificate if applicable' },
  { code: 'MIGRATION_CERT', name: 'Migration Certificate', description: 'Board / university migration certificate' },
  { code: 'MEDICAL_CERT', name: 'Medical Certificate', description: 'Medical fitness certificate' },
] as const;

type DocCode = (typeof DOCUMENT_TYPES)[number]['code'];

interface CourseSeed {
  name: string;
  code: string;
  admissionType: AdmissionType;
  durationYears: number;
  fees: Array<{ name: string; amount: number; isReceipted: boolean; isStudentVisible: boolean; isDefaultOnAdmission: boolean }>;
  docs: Array<{ code: DocCode; isMandatory: boolean }>;
}

interface CollegeSeed {
  code: string;
  name: string;
  city: string;
  receiptPrefix: string;
  iciciMerchantId: string;
  iciciBankAccountLabel: string;
  courses: CourseSeed[];
}

const POLYTECHNIC_1ST_YR_DOCS: Array<{ code: DocCode; isMandatory: boolean }> = [
  { code: 'TENTH_MARKSHEET', isMandatory: true },
  { code: 'TWELFTH_OR_ITI_MARKSHEET', isMandatory: false },
  { code: 'LAST_YEAR_MARKSHEET', isMandatory: false },
  { code: 'AADHAR_CARD', isMandatory: true },
  { code: 'PHOTO', isMandatory: true },
  { code: 'SIGN', isMandatory: true },
  { code: 'ABC_ID', isMandatory: true },
  { code: 'DOMICILE_CERT', isMandatory: false },
  { code: 'CASTE_CERT', isMandatory: false },
  { code: 'GAP_CERT', isMandatory: false },
  { code: 'MIGRATION_CERT', isMandatory: false },
];

const POLYTECHNIC_2ND_YR_DOCS: Array<{ code: DocCode; isMandatory: boolean }> = [
  { code: 'TENTH_MARKSHEET', isMandatory: true },
  { code: 'TWELFTH_OR_ITI_MARKSHEET', isMandatory: true },
  { code: 'LAST_YEAR_MARKSHEET', isMandatory: false },
  { code: 'AADHAR_CARD', isMandatory: true },
  { code: 'PHOTO', isMandatory: true },
  { code: 'SIGN', isMandatory: true },
  { code: 'ABC_ID', isMandatory: true },
  { code: 'DOMICILE_CERT', isMandatory: false },
  { code: 'CASTE_CERT', isMandatory: false },
  { code: 'GAP_CERT', isMandatory: false },
  { code: 'MIGRATION_CERT', isMandatory: false },
];

const POLYTECHNIC_NON_RECEIPTED = [
  { name: 'Back Form Fees', amount: 0, isReceipted: false, isStudentVisible: false, isDefaultOnAdmission: false },
  { name: 'Migration Fees', amount: 0, isReceipted: false, isStudentVisible: false, isDefaultOnAdmission: false },
  { name: 'GAP Certificate Fees', amount: 0, isReceipted: false, isStudentVisible: false, isDefaultOnAdmission: false },
];

const ITI_DOCS: Array<{ code: DocCode; isMandatory: boolean }> = [
  { code: 'TENTH_MARKSHEET', isMandatory: true },
  { code: 'LAST_YEAR_MARKSHEET', isMandatory: false },
  { code: 'AADHAR_CARD', isMandatory: true },
  { code: 'DOMICILE_CERT', isMandatory: true },
  { code: 'CASTE_CERT', isMandatory: true },
  { code: 'PHOTO', isMandatory: true },
  { code: 'SIGN', isMandatory: true },
];

const PHARMACY_DOCS: Array<{ code: DocCode; isMandatory: boolean }> = [
  { code: 'TENTH_MARKSHEET', isMandatory: true },
  { code: 'TWELFTH_MARKSHEET', isMandatory: true },
  { code: 'AADHAR_CARD', isMandatory: true },
  { code: 'ABC_ID', isMandatory: true },
  { code: 'DOMICILE_CERT', isMandatory: true },
  { code: 'CASTE_CERT', isMandatory: false },
  { code: 'PHOTO', isMandatory: true },
  { code: 'SIGN', isMandatory: true },
  { code: 'MIGRATION_CERT', isMandatory: true },
  { code: 'GAP_CERT', isMandatory: false },
];

const SPECIAL_ED_DOCS: Array<{ code: DocCode; isMandatory: boolean }> = [
  { code: 'TENTH_MARKSHEET', isMandatory: true },
  { code: 'TWELFTH_MARKSHEET', isMandatory: true },
  { code: 'LAST_YEAR_MARKSHEET', isMandatory: false },
  { code: 'AADHAR_CARD', isMandatory: true },
  { code: 'DOMICILE_CERT', isMandatory: false },
  { code: 'CASTE_CERT', isMandatory: false },
];

const ALLIED_HEALTH_DOCS: Array<{ code: DocCode; isMandatory: boolean }> = [
  { code: 'TENTH_MARKSHEET', isMandatory: true },
  { code: 'TWELFTH_MARKSHEET', isMandatory: true },
  { code: 'AADHAR_CARD', isMandatory: true },
  { code: 'DOMICILE_CERT', isMandatory: true },
  { code: 'CASTE_CERT', isMandatory: false },
  { code: 'PHOTO', isMandatory: true },
  { code: 'SIGN', isMandatory: true },
  { code: 'MIGRATION_CERT', isMandatory: true },
  { code: 'MEDICAL_CERT', isMandatory: false },
];

const BED_SPECIAL_DOCS: Array<{ code: DocCode; isMandatory: boolean }> = [
  { code: 'TENTH_MARKSHEET', isMandatory: true },
  { code: 'TWELFTH_MARKSHEET', isMandatory: true },
  { code: 'LAST_YEAR_MARKSHEET', isMandatory: false },
  { code: 'AADHAR_CARD', isMandatory: true },
  { code: 'DOMICILE_CERT', isMandatory: false },
  { code: 'CASTE_CERT', isMandatory: false },
  { code: 'PHOTO', isMandatory: true },
  { code: 'SIGN', isMandatory: true },
];

const COLLEGES: CollegeSeed[] = [
  {
    code: 'NIPC',
    name: 'New Indian Polytechnic College Dundlod',
    city: 'Dundlod, Jhunjhunu',
    receiptPrefix: 'NIPC',
    iciciMerchantId: 'ICICI_NIPC_PLACEHOLDER',
    iciciBankAccountLabel: 'ICICI Bank Account #1 (NIPC)',
    courses: [
      {
        name: 'Electrical Engineering',
        code: 'EE-1Y',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 3,
        fees: [
          { name: 'Annual Composite Tuition Fee', amount: 27000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          ...POLYTECHNIC_NON_RECEIPTED,
        ],
        docs: POLYTECHNIC_1ST_YR_DOCS,
      },
      {
        name: 'Mechanical Engineering',
        code: 'ME-1Y',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 3,
        fees: [
          { name: 'Annual Composite Tuition Fee', amount: 25000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          ...POLYTECHNIC_NON_RECEIPTED,
        ],
        docs: POLYTECHNIC_1ST_YR_DOCS,
      },
      {
        name: 'Civil Engineering',
        code: 'CE-1Y',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 3,
        fees: [
          { name: 'Annual Composite Tuition Fee', amount: 25000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          ...POLYTECHNIC_NON_RECEIPTED,
        ],
        docs: POLYTECHNIC_1ST_YR_DOCS,
      },
      {
        name: 'Electrical Engineering',
        code: 'EE-2Y',
        admissionType: AdmissionType.DIRECT_2ND_YEAR,
        durationYears: 2,
        fees: [
          { name: 'Annual Composite Tuition Fee (Direct 2nd Year)', amount: 34000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          ...POLYTECHNIC_NON_RECEIPTED,
        ],
        docs: POLYTECHNIC_2ND_YR_DOCS,
      },
      {
        name: 'Mechanical Engineering',
        code: 'ME-2Y',
        admissionType: AdmissionType.DIRECT_2ND_YEAR,
        durationYears: 2,
        fees: [
          { name: 'Annual Composite Tuition Fee (Direct 2nd Year)', amount: 27000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          ...POLYTECHNIC_NON_RECEIPTED,
        ],
        docs: POLYTECHNIC_2ND_YR_DOCS,
      },
      {
        name: 'Civil Engineering',
        code: 'CE-2Y',
        admissionType: AdmissionType.DIRECT_2ND_YEAR,
        durationYears: 2,
        fees: [
          { name: 'Annual Composite Tuition Fee (Direct 2nd Year)', amount: 27000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          ...POLYTECHNIC_NON_RECEIPTED,
        ],
        docs: POLYTECHNIC_2ND_YR_DOCS,
      },
      {
        name: 'WP Electrical Engineering',
        code: 'WPEE',
        admissionType: AdmissionType.WP,
        durationYears: 2,
        fees: [
          { name: 'WP Annual Tuition Fee', amount: 27000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          ...POLYTECHNIC_NON_RECEIPTED,
        ],
        docs: POLYTECHNIC_2ND_YR_DOCS,
      },
      {
        name: 'WP Mechanical Engineering',
        code: 'WPME',
        admissionType: AdmissionType.WP,
        durationYears: 2,
        fees: [
          { name: 'WP Annual Tuition Fee', amount: 27000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          ...POLYTECHNIC_NON_RECEIPTED,
        ],
        docs: POLYTECHNIC_2ND_YR_DOCS,
      },
    ],
  },
  {
    code: 'NITI',
    name: 'New Indian Private ITI Nawalgarh',
    city: 'Nawalgarh, Jhunjhunu',
    receiptPrefix: 'NITI',
    iciciMerchantId: 'ICICI_NITI_PLACEHOLDER',
    iciciBankAccountLabel: 'ICICI Bank Account #2 (NITI)',
    courses: [
      { name: 'Electrician', code: 'ITI-EL', admissionType: AdmissionType.REGULAR_1ST_YEAR, durationYears: 2, fees: [
        { name: 'Annual Trade Fee', amount: 20000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        { name: 'Registration Fee', amount: 500, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        { name: 'Extra Exam & Practical Fees', amount: 0, isReceipted: false, isStudentVisible: false, isDefaultOnAdmission: false },
      ], docs: ITI_DOCS },
      { name: 'Fitter', code: 'ITI-FT', admissionType: AdmissionType.REGULAR_1ST_YEAR, durationYears: 2, fees: [
        { name: 'Annual Trade Fee', amount: 20000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        { name: 'Registration Fee', amount: 500, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        { name: 'Extra Exam & Practical Fees', amount: 0, isReceipted: false, isStudentVisible: false, isDefaultOnAdmission: false },
      ], docs: ITI_DOCS },
      { name: 'Mechanic Diesel', code: 'ITI-MD', admissionType: AdmissionType.REGULAR_1ST_YEAR, durationYears: 1, fees: [
        { name: 'Annual Trade Fee', amount: 20000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        { name: 'Registration Fee', amount: 500, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        { name: 'Extra Exam & Practical Fees', amount: 0, isReceipted: false, isStudentVisible: false, isDefaultOnAdmission: false },
      ], docs: ITI_DOCS },
      { name: 'Electronics', code: 'ITI-EC', admissionType: AdmissionType.REGULAR_1ST_YEAR, durationYears: 2, fees: [
        { name: 'Annual Trade Fee', amount: 20000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        { name: 'Registration Fee', amount: 500, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        { name: 'Extra Exam & Practical Fees', amount: 0, isReceipted: false, isStudentVisible: false, isDefaultOnAdmission: false },
      ], docs: ITI_DOCS },
    ],
  },
  {
    code: 'NIIP',
    name: 'New Indian Institute of Pharmacy',
    city: 'Dundlod, Jhunjhunu',
    receiptPrefix: 'NIIP',
    iciciMerchantId: 'ICICI_NIIP_PLACEHOLDER',
    iciciBankAccountLabel: 'ICICI Bank Account #3 (NIIP)',
    courses: [
      {
        name: 'Diploma in Pharmacy',
        code: 'DPHARM',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 2,
        fees: [
          { name: 'Tuition Fees', amount: 65000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          { name: 'Enrollment Fees', amount: 5000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          { name: 'Practical Fees', amount: 6000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          { name: 'Exam Form Fees', amount: 4000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        ],
        docs: PHARMACY_DOCS,
      },
    ],
  },
  {
    code: 'LSRK',
    name: 'Late Shri Ram Kumar College of Special Education',
    city: 'Jhunjhunu',
    receiptPrefix: 'LSRK',
    iciciMerchantId: 'ICICI_LSRK_PLACEHOLDER',
    iciciBankAccountLabel: 'ICICI Bank Account #4 (LSRK)',
    courses: [
      {
        name: 'D.Ed SE HI',
        code: 'DED-HI',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 2,
        fees: [
          { name: 'Annual Tuition Fee', amount: 60000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          { name: 'Practical Fees', amount: 5000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        ],
        docs: SPECIAL_ED_DOCS,
      },
      {
        name: 'D.Ed SE IDD',
        code: 'DED-IDD',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 2,
        fees: [
          { name: 'Annual Tuition Fee', amount: 60000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
          { name: 'Practical Fees', amount: 5000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true },
        ],
        docs: SPECIAL_ED_DOCS,
      },
    ],
  },
  {
    code: 'NIAH',
    name: 'New Indian Institute of Allied and Healthcare Science',
    city: 'Jhunjhunu',
    receiptPrefix: 'NIAH',
    iciciMerchantId: 'ICICI_NIAH_PLACEHOLDER',
    iciciBankAccountLabel: 'ICICI Bank Account #5 (NIAH)',
    courses: [
      {
        name: 'DMLT',
        code: 'DMLT',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 2,
        fees: [{ name: 'Annual Course Fee', amount: 55000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true }],
        docs: ALLIED_HEALTH_DOCS,
      },
      {
        name: 'DRT',
        code: 'DRT',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 2,
        fees: [{ name: 'Annual Course Fee', amount: 55000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true }],
        docs: ALLIED_HEALTH_DOCS,
      },
    ],
  },
  {
    code: 'NIST',
    name: 'New Indian Special Teacher Training College',
    city: 'Jhunjhunu',
    receiptPrefix: 'NIST',
    iciciMerchantId: 'ICICI_NIST_PLACEHOLDER',
    iciciBankAccountLabel: 'ICICI Bank Account #6 (NIST)',
    courses: [
      {
        name: 'B.Ed SE HI',
        code: 'BED-HI',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 4,
        fees: [{ name: 'Annual Course Fee', amount: 40000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true }],
        docs: BED_SPECIAL_DOCS,
      },
      {
        name: 'B.Ed SE IDD',
        code: 'BED-IDD',
        admissionType: AdmissionType.REGULAR_1ST_YEAR,
        durationYears: 4,
        fees: [{ name: 'Annual Course Fee', amount: 40000, isReceipted: true, isStudentVisible: true, isDefaultOnAdmission: true }],
        docs: BED_SPECIAL_DOCS,
      },
    ],
  },
];

async function main() {
  console.log('Seeding database...');

  // 1. Document Types
  const docTypeMap = new Map<string, string>();
  for (const dt of DOCUMENT_TYPES) {
    const record = await prisma.documentType.upsert({
      where: { code: dt.code },
      update: { name: dt.name, description: dt.description },
      create: dt,
    });
    docTypeMap.set(dt.code, record.id);
  }

  // 2. Academic Sessions
  const sessionNames = ['2024-25', '2025-26', '2026-27', '2027-28'];
  const sessionMap = new Map<string, string>();
  for (const name of sessionNames) {
    const s = await prisma.academicSession.upsert({
      where: { name },
      update: { isActive: true },
      create: { name, isActive: true },
    });
    sessionMap.set(name, s.id);
  }

  // 3. Colleges, Courses, FeeStructures, Document Rules
  const collegeIdByCode = new Map<string, string>();
  for (const colSeed of COLLEGES) {
    const college = await prisma.college.upsert({
      where: { code: colSeed.code },
      update: {
        name: colSeed.name,
        city: colSeed.city,
        receiptPrefix: colSeed.receiptPrefix,
        iciciBankAccountLabel: colSeed.iciciBankAccountLabel,
      },
      create: {
        code: colSeed.code,
        name: colSeed.name,
        city: colSeed.city,
        receiptPrefix: colSeed.receiptPrefix,
        iciciMerchantId: colSeed.iciciMerchantId,
        iciciBankAccountLabel: colSeed.iciciBankAccountLabel,
        iciciConfigJson: { mode: 'placeholder', settlementAccount: colSeed.iciciBankAccountLabel },
      },
    });
    collegeIdByCode.set(colSeed.code, college.id);

    for (const cSeed of colSeed.courses) {
      const course = await prisma.course.upsert({
        where: {
          collegeId_name_admissionType: {
            collegeId: college.id,
            name: cSeed.name,
            admissionType: cSeed.admissionType,
          },
        },
        update: { code: cSeed.code, durationYears: cSeed.durationYears },
        create: {
          collegeId: college.id,
          name: cSeed.name,
          code: cSeed.code,
          admissionType: cSeed.admissionType,
          durationYears: cSeed.durationYears,
        },
      });

      // Seed default document rules for this course
      for (const d of cSeed.docs) {
        const docTypeId = docTypeMap.get(d.code);
        if (!docTypeId) continue;
        await prisma.courseDocumentRule.upsert({
          where: {
            collegeId_courseId_documentTypeId: {
              collegeId: college.id,
              courseId: course.id,
              documentTypeId: docTypeId,
            },
          },
          update: { isMandatory: d.isMandatory, isEnabled: true },
          create: {
            collegeId: college.id,
            courseId: course.id,
            documentTypeId: docTypeId,
            isMandatory: d.isMandatory,
            isEnabled: true,
          },
        });
      }

      // Seed fee structures for 2025-26 and 2027-28
      for (const sessName of ['2025-26', '2027-28']) {
        const sessionId = sessionMap.get(sessName)!;
        const existingFs = await prisma.feeStructure.findUnique({
          where: { collegeId_courseId_sessionId: { collegeId: college.id, courseId: course.id, sessionId } },
        });
        if (!existingFs) {
          await prisma.feeStructure.create({
            data: {
              collegeId: college.id,
              courseId: course.id,
              sessionId,
              feeHeads: {
                create: cSeed.fees.map((f) => ({
                  name: f.name,
                  amount: f.amount,
                  isReceipted: f.isReceipted,
                  isStudentVisible: f.isStudentVisible,
                  isDefaultOnAdmission: f.isDefaultOnAdmission,
                })),
              },
            },
          });
        }
      }
    }
  }

  // 4. Admin Users (Super Admin + sample College Staff)
  const superPass = await bcrypt.hash('Admin@123', 10);
  await prisma.adminUser.upsert({
    where: { email: 'admin@newindiancolleges.edu.in' },
    update: {},
    create: {
      name: 'Super Admin',
      email: 'admin@newindiancolleges.edu.in',
      passwordHash: superPass,
      role: AdminRole.SUPER_ADMIN,
      collegeId: null,
    },
  });

  const staffPass = await bcrypt.hash('Staff@123', 10);
  await prisma.adminUser.upsert({
    where: { email: 'nipc.staff@newindiancolleges.edu.in' },
    update: {},
    create: {
      name: 'Polytechnic Office Staff',
      email: 'nipc.staff@newindiancolleges.edu.in',
      passwordHash: staffPass,
      role: AdminRole.COLLEGE_STAFF,
      collegeId: collegeIdByCode.get('NIPC')!,
    },
  });

  // 5. System Settings
  await prisma.systemSetting.upsert({
    where: { key: 'referral_program_enabled' },
    update: {},
    create: { key: 'referral_program_enabled', valueJson: { enabled: true } },
  });

  // 6. Demo Test Students (across Polytechnic, ITI, Pharmacy)
  const studentPass = await bcrypt.hash('Student@123', 10);

  async function ensureStudentSeed(params: {
    registrationNo: string;
    email: string;
    collegeCode: string;
    courseCode: string;
    studyYear: number;
    studentName: string;
    fatherName: string;
    dob: string;
    gender: string;
    category: string;
    studentMobile: string;
    aadharNumber: string;
    abcApaarId?: string;
    charges: Array<{ title: string; amount: number; isStudentVisible: boolean; isReceipted: boolean }>;
    openingPaid: number;
  }) {
    const existing = await prisma.student.findUnique({ where: { registrationNo: params.registrationNo } });
    if (existing) return existing;

    const college = await prisma.college.findUniqueOrThrow({ where: { code: params.collegeCode } });
    const course = await prisma.course.findFirstOrThrow({
      where: { collegeId: college.id, code: params.courseCode },
    });
    const session = await prisma.academicSession.findUniqueOrThrow({ where: { name: '2025-26' } });

    const created = await prisma.student.create({
      data: {
        collegeId: college.id,
        courseId: course.id,
        sessionId: session.id,
        studyYear: params.studyYear,
        registrationNo: params.registrationNo,
        email: params.email,
        passwordHash: studentPass,
        accountStatus: 'ACTIVE',
        studentName: params.studentName,
        fatherName: params.fatherName,
        dob: params.dob,
        gender: params.gender,
        category: params.category,
        studentMobile: params.studentMobile,
        guardianMobile: '9876500001',
        aadharNumber: params.aadharNumber,
        abcApaarId: params.abcApaarId ?? null,
        address: 'Jhunjhunu, Rajasthan',
      },
    });

    for (const ch of params.charges) {
      await prisma.feeLedgerEntry.create({
        data: {
          studentId: created.id,
          collegeId: college.id,
          entryType: ch.isStudentVisible ? 'BASE_FEE' : 'NON_RECEIPTED_INTERNAL',
          title: ch.title,
          amount: ch.amount,
          direction: 'DEBIT',
          isStudentVisible: ch.isStudentVisible,
          isReceipted: ch.isReceipted,
        },
      });
    }

    if (params.openingPaid > 0) {
      await prisma.feeLedgerEntry.create({
        data: {
          studentId: created.id,
          collegeId: college.id,
          entryType: 'OPENING_PAID',
          title: 'Historical Paid Fee (Seeded Opening Record)',
          amount: params.openingPaid,
          direction: 'CREDIT',
          isStudentVisible: true,
          isReceipted: true,
          referenceNote: 'SEED-OLD-REC',
        },
      });
    }

    return created;
  }

  const rahul = await ensureStudentSeed({
    registrationNo: 'NIPC-2025-EE-001',
    email: 'rahul.sharma@example.com',
    collegeCode: 'NIPC',
    courseCode: 'EE-1Y',
    studyYear: 1,
    studentName: 'Rahul Sharma',
    fatherName: 'Rajesh Sharma',
    dob: '14-05-2007',
    gender: 'Male',
    category: 'GEN',
    studentMobile: '9876543210',
    aadharNumber: '451288771101',
    abcApaarId: '123456789012',
    charges: [{ title: 'Annual Composite Tuition Fee', amount: 27000, isStudentVisible: true, isReceipted: true }],
    openingPaid: 15000,
  });

  const vikash = await ensureStudentSeed({
    registrationNo: 'NIPC-2025-EE-108',
    email: 'vikash.saini@example.com',
    collegeCode: 'NIPC',
    courseCode: 'EE-2Y',
    studyYear: 2,
    studentName: 'Vikash Saini',
    fatherName: 'Mahesh Saini',
    dob: '22-08-2005',
    gender: 'Male',
    category: 'OBC',
    studentMobile: '9829011223',
    aadharNumber: '551299882202',
    abcApaarId: '234567890123',
    charges: [{ title: 'Annual Composite Tuition Fee (Direct 2nd Year)', amount: 34000, isStudentVisible: true, isReceipted: true }],
    openingPaid: 20000,
  });

  // Seed referral from Rahul -> Vikash (credits ₹2,000 waiver to Rahul)
  const existingRef = await prisma.referral.findUnique({ where: { referredStudentId: vikash.id } });
  if (!existingRef) {
    const waiverEntry = await prisma.feeLedgerEntry.create({
      data: {
        studentId: rahul.id,
        collegeId: rahul.collegeId,
        entryType: 'REFERRAL_WAIVER',
        title: `Referral Waiver (Referred ${vikash.studentName} - ${vikash.registrationNo})`,
        amount: 2000,
        direction: 'CREDIT',
        isStudentVisible: true,
        isReceipted: true,
        referenceNote: 'Seeded Referral Waiver',
      },
    });
    await prisma.referral.create({
      data: {
        referrerStudentId: rahul.id,
        referredStudentId: vikash.id,
        waiverAmount: 2000,
        status: 'APPROVED',
        ledgerEntryId: waiverEntry.id,
        reviewedAt: new Date(),
      },
    });
  }

  // Seed sample doc statuses for Rahul (1 Approved, 1 Rejected with remarks for re-upload test)
  const doc10th = docTypeMap.get('TENTH_MARKSHEET');
  const docDomicile = docTypeMap.get('DOMICILE_CERT');
  if (doc10th) {
    await prisma.studentDocument.upsert({
      where: { studentId_documentTypeId: { studentId: rahul.id, documentTypeId: doc10th } },
      update: {},
      create: {
        studentId: rahul.id,
        documentTypeId: doc10th,
        status: 'APPROVED',
        adminRemarks: 'Verified 10th marksheet',
        reviewedAt: new Date(),
      },
    });
  }
  if (docDomicile) {
    await prisma.studentDocument.upsert({
      where: { studentId_documentTypeId: { studentId: rahul.id, documentTypeId: docDomicile } },
      update: {},
      create: {
        studentId: rahul.id,
        documentTypeId: docDomicile,
        status: 'REJECTED',
        adminRemarks: 'Scan is blurry — please upload a clear PDF or JPG',
        reviewedAt: new Date(),
      },
    });
  }

  await ensureStudentSeed({
    registrationNo: 'NITI-2025-EL-019',
    email: 'amit.iti@example.com',
    collegeCode: 'NITI',
    courseCode: 'ITI-EL',
    studyYear: 1,
    studentName: 'Amit Kumar',
    fatherName: 'Ramesh Kumar',
    dob: '03-11-2006',
    gender: 'Male',
    category: 'SC',
    studentMobile: '9610223344',
    aadharNumber: '771266554404',
    charges: [
      { title: 'Annual Trade Fee', amount: 20000, isStudentVisible: true, isReceipted: true },
      { title: 'Registration Fee', amount: 500, isStudentVisible: true, isReceipted: true },
      { title: 'Extra Exam & Practical Fees', amount: 1500, isStudentVisible: false, isReceipted: false },
    ],
    openingPaid: 10500,
  });

  await ensureStudentSeed({
    registrationNo: 'NIIP-2025-DP-008',
    email: 'priya.verma@example.com',
    collegeCode: 'NIIP',
    courseCode: 'DPHARM',
    studyYear: 1,
    studentName: 'Priya Verma',
    fatherName: 'Anil Verma',
    dob: '19-07-2006',
    gender: 'Female',
    category: 'OBC',
    studentMobile: '9414334455',
    aadharNumber: '881255445505',
    abcApaarId: '456789012345',
    charges: [
      { title: 'Tuition + Enrollment + Practical + Exam Fee', amount: 80000, isStudentVisible: true, isReceipted: true },
      { title: 'Custom Fee: Hostel Fee', amount: 12000, isStudentVisible: true, isReceipted: true },
    ],
    openingPaid: 40000,
  });

  console.log('Seed completed successfully (6 colleges, courses, doc rules, fee structures, admins, 4 demo students).');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
