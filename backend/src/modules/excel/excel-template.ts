import ExcelJS from 'exceljs';

interface TemplateColumnDef {
  header: string;
  group: string;
  groupColor: string;
  width: number;
  align: 'left' | 'center' | 'right';
  isCurrency: boolean;
  isText?: boolean;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
};

const SUB_HEADER_FILLS: Record<string, string> = {
  '1E3A8A': 'DBEAFE',
  '065F46': 'D1FAE5',
  '5B21B6': 'EDE9FE',
  '9A3412': 'FFEDD5',
  '374151': 'F3F4F6',
};

const COLUMNS: TemplateColumnDef[] = [
  { header: 'College_Name*', group: 'Institute & Academic', groupColor: '1E3A8A', width: 42, align: 'left', isCurrency: false },
  { header: 'Admission_Session*', group: 'Institute & Academic', groupColor: '1E3A8A', width: 18, align: 'center', isCurrency: false },
  { header: 'Course_Or_Trade*', group: 'Institute & Academic', groupColor: '1E3A8A', width: 26, align: 'left', isCurrency: false },
  { header: 'Admission_Type*', group: 'Institute & Academic', groupColor: '1E3A8A', width: 24, align: 'center', isCurrency: false },
  { header: 'Current_Study_Year*', group: 'Institute & Academic', groupColor: '1E3A8A', width: 18, align: 'center', isCurrency: false },

  { header: 'Registration_No', group: 'Student Identity', groupColor: '065F46', width: 20, align: 'center', isCurrency: false },
  { header: 'Enrollment_No', group: 'Student Identity', groupColor: '065F46', width: 20, align: 'center', isCurrency: false, isText: true },
  { header: 'Student_Name*', group: 'Student Identity', groupColor: '065F46', width: 22, align: 'left', isCurrency: false },
  { header: 'Father_Name*', group: 'Student Identity', groupColor: '065F46', width: 22, align: 'left', isCurrency: false },
  { header: 'Mother_Name', group: 'Student Identity', groupColor: '065F46', width: 20, align: 'left', isCurrency: false },
  { header: 'DOB (DD-MM-YYYY)*', group: 'Student Identity', groupColor: '065F46', width: 18, align: 'center', isCurrency: false },
  { header: 'Gender*', group: 'Student Identity', groupColor: '065F46', width: 12, align: 'center', isCurrency: false },
  { header: 'Category', group: 'Student Identity', groupColor: '065F46', width: 12, align: 'center', isCurrency: false },

  { header: 'Student_Mobile*', group: 'Contact & Govt IDs', groupColor: '5B21B6', width: 16, align: 'center', isCurrency: false, isText: true },
  { header: 'Guardian_Mobile', group: 'Contact & Govt IDs', groupColor: '5B21B6', width: 16, align: 'center', isCurrency: false, isText: true },
  { header: 'Email_ID', group: 'Contact & Govt IDs', groupColor: '5B21B6', width: 28, align: 'left', isCurrency: false },
  { header: 'Aadhar_Number*', group: 'Contact & Govt IDs', groupColor: '5B21B6', width: 18, align: 'center', isCurrency: false, isText: true },
  { header: 'ABC_APAAR_ID', group: 'Contact & Govt IDs', groupColor: '5B21B6', width: 18, align: 'center', isCurrency: false, isText: true },
  { header: 'Address', group: 'Contact & Govt IDs', groupColor: '5B21B6', width: 32, align: 'left', isCurrency: false },

  { header: 'Total_Applicable_Fee*', group: 'Historical Fee & Opening Balance', groupColor: '9A3412', width: 20, align: 'right', isCurrency: true },
  { header: 'Registration_Or_Extra_Fee', group: 'Historical Fee & Opening Balance', groupColor: '9A3412', width: 22, align: 'right', isCurrency: true },
  { header: 'Fee_Waiver_Discount', group: 'Historical Fee & Opening Balance', groupColor: '9A3412', width: 20, align: 'right', isCurrency: true },
  { header: 'Previously_Paid_Amount*', group: 'Historical Fee & Opening Balance', groupColor: '9A3412', width: 22, align: 'right', isCurrency: true },
  { header: 'Pending_Fee_Amount*', group: 'Historical Fee & Opening Balance', groupColor: '9A3412', width: 20, align: 'right', isCurrency: true },
  { header: 'Last_Payment_Reference', group: 'Historical Fee & Opening Balance', groupColor: '9A3412', width: 52, align: 'left', isCurrency: false },

  { header: 'Referred_By_Reg_No', group: 'Referral & Portal Access', groupColor: '374151', width: 20, align: 'center', isCurrency: false },
  { header: 'Portal_Login_Status*', group: 'Referral & Portal Access', groupColor: '374151', width: 20, align: 'center', isCurrency: false },
  { header: 'Docs_Already_Verified', group: 'Referral & Portal Access', groupColor: '374151', width: 20, align: 'center', isCurrency: false },
];

function solidFill(hex: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${hex}` } };
}

function buildReferenceSheet(wb: ExcelJS.Workbook) {
  const wsRef = wb.addWorksheet('Reference_Dropdowns');

  const refColumns: Array<[string, Array<string | number>]> = [
    [
      'Colleges',
      [
        'New Indian Polytechnic College Dundlod',
        'New Indian Private ITI Nawalgarh',
        'New Indian Institute of Pharmacy',
        'Late Shri Ram Kumar College of Special Education',
        'New Indian Institute of Allied and Healthcare Science',
        'New Indian Special Teacher Training College',
      ],
    ],
    [
      'Courses_Or_Trades',
      [
        'Electrical Engineering',
        'Mechanical Engineering',
        'Civil Engineering',
        'WP Electrical Engineering',
        'WP Mechanical Engineering',
        'Electrician',
        'Fitter',
        'Mechanic Diesel',
        'Electronics',
        'Diploma in Pharmacy',
        'D.Ed SE HI',
        'D.Ed SE IDD',
        'DMLT',
        'DRT',
        'B.Ed SE HI',
        'B.Ed SE IDD',
      ],
    ],
    ['Admission_Types', ['Regular 1st Year', 'Direct 2nd Year', 'WP (Working Professional)']],
    ['Study_Years', [1, 2, 3, 4]],
    ['Gender', ['Male', 'Female', 'Other']],
    ['Category', ['GEN', 'OBC', 'SC', 'ST', 'EWS', 'Other']],
    ['Login_Status', ['Active', 'Inactive']],
    ['Yes_No', ['Yes', 'No']],
  ];

  refColumns.forEach(([title, items], idx) => {
    const colIdx = idx + 1;
    const headerCell = wsRef.getCell(1, colIdx);
    headerCell.value = title;
    headerCell.fill = solidFill('1E3A5F');
    headerCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    headerCell.alignment = { horizontal: 'center', vertical: 'middle' };

    items.forEach((val, itemIdx) => {
      const c = wsRef.getCell(itemIdx + 2, colIdx);
      c.value = val;
      c.font = { name: 'Calibri', size: 10 };
      c.border = THIN_BORDER;
    });

    const maxLen = Math.max(title.length, ...items.map((x) => String(x).length)) + 4;
    wsRef.getColumn(colIdx).width = maxLen;
  });

  wsRef.views = [{ state: 'frozen', ySplit: 1 }];
}

function buildInstructionsSheet(wb: ExcelJS.Workbook) {
  const wsInfo = wb.addWorksheet('Instructions_&_Fee_Rules');
  wsInfo.getColumn(1).width = 34;
  wsInfo.getColumn(2).width = 38;
  wsInfo.getColumn(3).width = 24;
  wsInfo.getColumn(4).width = 52;
  wsInfo.getColumn(5).width = 40;

  wsInfo.mergeCells('A1:E1');
  const titleCell = wsInfo.getCell('A1');
  titleCell.value = 'Bulk Student Excel Import — Client Guidelines & College Rules';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.alignment = { vertical: 'middle' };
  for (let c = 1; c <= 5; c++) {
    wsInfo.getCell(1, c).fill = solidFill('1E3A5F');
  }
  wsInfo.getRow(1).height = 28;

  const rulesHeader = wsInfo.getCell('A3');
  rulesHeader.value = 'General Import Rules';
  rulesHeader.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };

  const guidelines: Array<[string, string]> = [
    ['1. Mandatory Columns (*)', 'Columns marked with * are compulsory. Rows missing mandatory data will fail validation and appear in the Import Failure Report.'],
    ['2. Optional Reg No, Enrollment & Email', 'Registration_No and Email_ID are optional. If Registration_No is blank, the system auto-generates a unique Registration No. When entered, Registration_No and Email_ID must be unique for every student. Enrollment_No stores the optional university/board enrollment number.'],
    ['3. Partial Payment Breakup Syntax', 'For split historical payments (e.g. 25,000 paid as 5k + 10k + 10k), enter total 25000 in Previously_Paid_Amount* and list receipts in Last_Payment_Reference separated by | as: REC-101:5000:CASH:10-07-2025 | REC-102:10000:UPI:12-08-2025 | REC-103:10000:BANK:15-09-2025.'],
    ['4. Auto-Calculated Pending Fee', 'Pending_Fee_Amount* (Column X) auto-calculates via formula: Total_Applicable_Fee + Registration_Or_Extra_Fee - Fee_Waiver_Discount - Previously_Paid_Amount.'],
    ['5. Referral Waiver Rule (Important)', 'Referred_By_Reg_No records who referred this student. Fee_Waiver_Discount on a row applies to THAT student\'s own fee balance.'],
    ['6. Non-Receipted Fees Excluded', 'Do NOT include non-receipted internal fees (Polytechnic: Back Form, Migration, GAP Certificate fees; ITI: Extra Exam & Practical fees) in student fee balances.'],
    ['7. Student Portal Login', 'Only Active students can log in to the Mobile App. Inactive/Dropout students are blocked from login and password resets.'],
    ['8. Sample Rows (Rows 3–10)', 'Rows 3 to 10 in "Student_Data_Import" are demo examples covering all 6 institutes and split receipt syntax. Clear or replace them before uploading live data.'],
  ];

  guidelines.forEach(([ruleTitle, ruleDesc], i) => {
    const rowIdx = i + 4;
    const c1 = wsInfo.getCell(rowIdx, 1);
    c1.value = ruleTitle;
    c1.font = { name: 'Calibri', size: 10, bold: true };
    c1.border = THIN_BORDER;
    c1.fill = solidFill('F3F4F6');

    wsInfo.mergeCells(rowIdx, 2, rowIdx, 5);
    const c2 = wsInfo.getCell(rowIdx, 2);
    c2.value = ruleDesc;
    c2.font = { name: 'Calibri', size: 10 };
    c2.alignment = { wrapText: true, vertical: 'middle' };
    for (let c = 2; c <= 5; c++) {
      wsInfo.getCell(rowIdx, c).border = THIN_BORDER;
    }
    wsInfo.getRow(rowIdx).height = i === 2 ? 40 : 28;
  });

  const startTbl = 14;
  const matrixHeading = wsInfo.getCell(startTbl - 1, 1);
  matrixHeading.value = 'Institute-Wise Courses, Fees & Document Reference';
  matrixHeading.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1E3A8A' } };

  const tblHeaders = ['College / Institute', 'Courses / Trades & Duration', 'Fee Reference', 'Mandatory Documents (*)', 'Optional / Conditional Docs & No-Receipt Rules'];
  tblHeaders.forEach((h, idx) => {
    const cell = wsInfo.getCell(startTbl, idx + 1);
    cell.value = h;
    cell.fill = solidFill('1E3A5F');
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
  });
  wsInfo.getRow(startTbl).height = 24;

  const collegeMatrix = [
    [
      '1. New Indian Polytechnic College Dundlod',
      '1st Yr (3 Yrs): EE, ME, CE\n2nd Yr Direct (2 Yrs): EE, ME, CE, WP EE, WP ME',
      'Differs by branch & session (e.g., 2027-28 notice: EE 1st Yr ₹27k, CE/ME 1st Yr ₹25k, Direct 2nd Yr CE/ME ₹27k, EE ₹34k; WP ₹27k/yr)',
      '10th Marksheet, 12th/ITI Marksheet (for 2nd Yr), Aadhar, Photo, Sign, ABC ID',
      'Optional: Last Yr Marksheet, Domicile, Caste, Gap, Migration\nNo Receipt: Back Form, Migration, GAP Certificate Fees',
    ],
    [
      '2. New Indian Private ITI Nawalgarh',
      'Electrician (2 Yrs), Fitter (2 Yrs), Mechanic Diesel (1 Yr), Electronics (2 Yrs)',
      '₹20,000/yr + ₹500 Registration Fee',
      '10th Marksheet, Aadhar, Domicile, Caste Certificate, Photo, Sign',
      'Optional: Last Year Marksheet\nNo Receipt: Extra Exam & Practical Fees',
    ],
    [
      '3. New Indian Institute of Pharmacy',
      'Diploma in Pharmacy (2 Yrs)',
      '₹80,000/yr (Tuition, Enrollment, Practical, Exam Form)',
      '10th, 12th, Aadhar, ABC ID, Domicile, Photo, Sign, Migration',
      'Optional: Caste Certificate, Gap Certificate',
    ],
    [
      '4. Late Shri Ram Kumar College of Special Education',
      'D.Ed SE HI (2 Yrs), D.Ed SE IDD (2 Yrs)',
      '₹60,000/yr + ₹5,000/yr Practical Fee',
      '10th Marksheet, 12th Marksheet, Aadhar',
      'Optional: Last Year Marksheet, Domicile, Caste Certificate',
    ],
    [
      '5. New Indian Institute of Allied and Healthcare Science',
      'DMLT (2 Yrs), DRT (2 Yrs)',
      '₹55,000/yr',
      '10th, 12th, Aadhar, Domicile, Photo, Sign, Migration Certificate',
      'Optional: Caste Certificate, Medical Certificate',
    ],
    [
      '6. New Indian Special Teacher Training College',
      'B.Ed SE HI (4 Yrs), B.Ed SE IDD (4 Yrs)',
      '₹40,000/yr',
      '10th Marksheet, 12th Marksheet, Aadhar, Photo, Sign',
      'Optional: Last Year Marksheet, Domicile, Caste Certificate',
    ],
  ];

  collegeMatrix.forEach((rowVals, i) => {
    const rowIdx = startTbl + 1 + i;
    wsInfo.getRow(rowIdx).height = 48;
    const bg = rowIdx % 2 === 0 ? 'F9FAFB' : 'FFFFFF';
    rowVals.forEach((val, cIdx) => {
      const cell = wsInfo.getCell(rowIdx, cIdx + 1);
      cell.value = val;
      cell.font = { name: 'Calibri', size: 10, bold: cIdx === 0 };
      cell.fill = solidFill(bg);
      cell.alignment = { vertical: 'middle', wrapText: true };
      cell.border = THIN_BORDER;
    });
  });

  wsInfo.views = [{ state: 'frozen', ySplit: 1 }];
}

export function buildStudentBulkImportWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Student_Data_Import');

  ws.getRow(1).height = 24;
  ws.getRow(2).height = 30;

  // Row 1: Color-coded merged group banners
  let colIdx = 1;
  while (colIdx <= COLUMNS.length) {
    const grpName = COLUMNS[colIdx - 1].group;
    const grpColor = COLUMNS[colIdx - 1].groupColor;
    const startCol = colIdx;
    while (colIdx <= COLUMNS.length && COLUMNS[colIdx - 1].group === grpName) {
      colIdx++;
    }
    const endCol = colIdx - 1;
    ws.mergeCells(1, startCol, 1, endCol);
    for (let c = startCol; c <= endCol; c++) {
      const cell = ws.getCell(1, c);
      cell.fill = solidFill(grpColor);
      cell.border = THIN_BORDER;
    }
    const topCell = ws.getCell(1, startCol);
    topCell.value = grpName.toUpperCase();
    topCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    topCell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  // Row 2: Soft group-tinted column headers
  COLUMNS.forEach((col, idx) => {
    const cNum = idx + 1;
    const cell = ws.getCell(2, cNum);
    cell.value = col.header;
    cell.fill = solidFill(SUB_HEADER_FILLS[col.groupColor]);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF111827' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BORDER;
    ws.getColumn(cNum).width = col.width;
  });

  // Sample rows (Rows 3..10), matching original demo examples + Enrollment_No + split receipt demo
  const sampleRows: Array<Array<string | number | null>> = [
    [
      'New Indian Polytechnic College Dundlod', '2025-26', 'Electrical Engineering', 'Regular 1st Year', 1,
      'NIPC-2025-EE-001', 'BTER-2025-10001', 'Rahul Sharma', 'Rajesh Sharma', 'Sunita Devi', '14-05-2007', 'Male', 'GEN',
      '9876543210', '9876501234', 'rahul.sharma@example.com', '451288771101', '123456789012', 'Ward 4, Dundlod, Jhunjhunu',
      50000, 0, 0, 25000, null, 'REC-101:5000:CASH:10-07-2025 | REC-102:10000:UPI:12-08-2025 | REC-103:10000:BANK:15-09-2025',
      '', 'Active', 'Yes',
    ],
    [
      'New Indian Polytechnic College Dundlod', '2025-26', 'Electrical Engineering', 'Direct 2nd Year', 2,
      'NIPC-2025-EE-108', 'BTER-2025-10108', 'Vikash Saini', 'Mahesh Saini', 'Kamla Devi', '22-08-2005', 'Male', 'OBC',
      '9829011223', '9829044556', 'vikash.saini@example.com', '551299882202', '234567890123', 'Nawalgarh, Jhunjhunu',
      34000, 0, 0, 20000, null, 'REC-1180:20000:CASH:14-07-2025',
      'NIPC-2025-EE-001', 'Active', 'Yes',
    ],
    [
      'New Indian Polytechnic College Dundlod', '2025-26', 'WP Mechanical Engineering', 'WP (Working Professional)', 2,
      'NIPC-2025-WPME-014', 'BTER-2025-20014', 'Deepak Jangir', 'Suresh Jangir', 'Geeta Devi', '10-02-2002', 'Male', 'OBC',
      '9785123456', '9785654321', 'deepak.jangir@example.com', '661277663303', '345678901234', 'Sikar Road, Jhunjhunu',
      27000, 0, 0, 27000, null, 'REC-1205:27000:BANK:20-07-2025',
      '', 'Active', 'No',
    ],
    [
      'New Indian Private ITI Nawalgarh', '2025-26', 'Electrician', 'Regular 1st Year', 1,
      'NITI-2025-EL-019', 'NCVT-2025-30019', 'Amit Kumar', 'Ramesh Kumar', 'Santosh Devi', '03-11-2006', 'Male', 'SC',
      '9610223344', '9610556677', 'amit.iti@example.com', '771266554404', '', 'Near Railway Station, Nawalgarh',
      20000, 500, 0, 10500, null, 'REC-ITI-309:10500:CASH:01-08-2025',
      '', 'Active', 'No',
    ],
    [
      'New Indian Institute of Pharmacy', '2025-26', 'Diploma in Pharmacy', 'Regular 1st Year', 1,
      'NIIP-2025-DP-008', 'RUHS-2025-40008', 'Priya Verma', 'Anil Verma', 'Meena Verma', '19-07-2006', 'Female', 'OBC',
      '9414334455', '9414667788', 'priya.verma@example.com', '881255445505', '456789012345', 'Khetri Mod, Jhunjhunu',
      80000, 0, 0, 40000, null, 'REC-PH-211:20000:CASH:10-08-2025 | REC-PH-212:20000:UPI:10-09-2025',
      'NIPC-2025-EE-001', 'Active', 'Yes',
    ],
    [
      'Late Shri Ram Kumar College of Special Education', '2025-26', 'D.Ed SE HI', 'Regular 1st Year', 1,
      'LSRK-2025-HI-012', 'RCI-2025-50012', 'Pooja Shekhawat', 'Bhanwar Singh', 'Suman Kanwar', '25-01-2005', 'Female', 'GEN',
      '9928445566', '9928778899', 'pooja.se@example.com', '991244336606', '', 'Mandawa Road, Jhunjhunu',
      60000, 5000, 0, 35000, null, 'REC-SE-405:35000:BANK:15-08-2025',
      '', 'Active', 'No',
    ],
    [
      'New Indian Institute of Allied and Healthcare Science', '2025-26', 'DMLT', 'Regular 1st Year', 1,
      'NIAH-2025-DMLT-027', 'RPMC-2025-60027', 'Rohit Meena', 'Harish Meena', 'Kanta Meena', '09-09-2006', 'Male', 'ST',
      '9887556677', '9887990011', 'rohit.meena@example.com', '331233227707', '', 'Udaipurwati, Jhunjhunu',
      55000, 0, 0, 25000, null, 'REC-AHS-118:25000:CASH:18-08-2025',
      '', 'Active', 'No',
    ],
    [
      'New Indian Special Teacher Training College', '2024-25', 'B.Ed SE IDD', 'Regular 1st Year', 2,
      'NIST-2024-BED-031', 'UNIV-2024-70031', 'Neha Choudhary', 'Prakash Choudhary', 'Saroj Devi', '12-12-2003', 'Female', 'OBC',
      '9549667788', '9549112233', 'neha.bed@example.com', '221222118808', '', 'Chirawa, Jhunjhunu',
      40000, 0, 0, 40000, null, 'REC-BED-089:40000:UPI:22-08-2024',
      '', 'Active', 'Yes',
    ],
  ];

  const TOTAL_TEMPLATE_ROWS = 100;
  for (let r = 3; r <= TOTAL_TEMPLATE_ROWS; r++) {
    ws.getRow(r).height = 20;
    const isSample = r - 3 < sampleRows.length;
    const rowData = isSample ? sampleRows[r - 3] : new Array(COLUMNS.length).fill(null);
    const zebraColor = r % 2 === 0 ? 'F9FAFB' : 'FFFFFF';
    const rowFill = solidFill(zebraColor);

    COLUMNS.forEach((col, idx) => {
      const cNum = idx + 1;
      const cell = ws.getCell(r, cNum);
      // Column 24 (X) = Pending_Fee_Amount*
      if (cNum === 24) {
        const expectedPending = isSample
          ? Number(rowData[19] || 0) + Number(rowData[20] || 0) - Number(rowData[21] || 0) - Number(rowData[22] || 0)
          : undefined;
        cell.value = {
          formula: `IF(AND(T${r}="",U${r}="",V${r}="",W${r}=""),"",T${r}+U${r}-V${r}-W${r})`,
          ...(expectedPending !== undefined ? { result: expectedPending } : {}),
        };
      } else {
        cell.value = rowData[idx];
      }

      cell.font = { name: 'Calibri', size: 10, bold: cNum === 24 && isSample };
      cell.fill = cNum === 24 && isSample ? solidFill('FEF3C7') : rowFill;
      cell.alignment = { horizontal: col.align, vertical: 'middle' };
      cell.border = THIN_BORDER;

      if (col.isCurrency) {
        cell.numFmt = '₹#,##0';
      } else if (col.isText) {
        cell.numFmt = '@';
      }
    });
  }

  // Data Validations (Rows 3..100) adjusted for Enrollment_No at Col G
  const validations: Array<[string, string, string, string]> = [
    ['A3:A100', 'Reference_Dropdowns!$A$2:$A$7', 'Select College', 'Please choose one of the 6 colleges from the dropdown.'],
    ['C3:C100', 'Reference_Dropdowns!$B$2:$B$17', 'Select Course / Trade', 'Please choose a valid Course or Trade from the dropdown.'],
    ['D3:D100', 'Reference_Dropdowns!$C$2:$C$4', 'Select Admission Type', 'Regular 1st Year, Direct 2nd Year, or WP.'],
    ['E3:E100', 'Reference_Dropdowns!$D$2:$D$5', 'Select Current Study Year', 'Choose 1, 2, 3, or 4.'],
    ['L3:L100', 'Reference_Dropdowns!$E$2:$E$4', 'Select Gender', 'Male, Female, or Other.'],
    ['M3:M100', 'Reference_Dropdowns!$F$2:$F$7', 'Select Category (Optional)', 'GEN, OBC, SC, ST, EWS, or Other (optional).'],
    ['AA3:AA100', 'Reference_Dropdowns!$G$2:$G$3', 'Select Login Status', 'Active or Inactive.'],
    ['AB3:AB100', 'Reference_Dropdowns!$H$2:$H$3', 'Documents Verified?', 'Yes or No.'],
  ];

  for (const [sqref, formula, title, prompt] of validations) {
    (ws as any).dataValidations.add(sqref, {
      type: 'list',
      allowBlank: true,
      formulae: [formula],
      showInputMessage: true,
      promptTitle: title,
      prompt,
      showErrorMessage: true,
    });
  }

  ws.views = [{ state: 'frozen', xSplit: 7, ySplit: 2 }];

  buildReferenceSheet(wb);
  buildInstructionsSheet(wb);
  return wb;
}
