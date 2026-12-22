import { DEFAULT_OT_FORMULA_SETTINGS } from '../data/seedData';
import {
  OTAdjustmentReasonCategory,
  OTAnomalyCode,
  OTApprovedRequestRecord,
  OTDailyCalculationRow,
  OTDayType,
  OTDepartmentSummary,
  OTEmployee,
  OTFormulaSettings,
  OTHoliday,
  OTManualAdjustmentRecord,
  OTMonthlyEmployeeSummary,
  OTPeriodState,
  OTPeriodWorkflowStatus,
  OTRawAttendanceRecord,
  OTRoundingMode,
} from '../types';

export interface OTTestCaseResult {
  id: number;
  title: string;
  scenario: string;
  inputSummary: string;
  expectedHours1x: number;
  expectedHours15x: number;
  expectedHours3x: number;
  actualHours1x: number;
  actualHours15x: number;
  actualHours3x: number;
  excelMoneyDiv7: number;
  webMoneyActiveDivisor: number;
  moneyDiff: number;
  expectedAnomaly?: string;
  actualAnomalies: OTAnomalyCode[];
  passed: boolean;
  notes: string;
}

export const ADJUSTMENT_REASON_LABELS: Record<OTAdjustmentReasonCategory, string> = {
  forgot_clock_in: 'ลืมสแกนเข้า',
  forgot_clock_out: 'ลืมสแกนออก',
  incomplete_time: 'ข้อมูลเวลาไม่สมบูรณ์',
  overnight_work: 'ทำงานข้ามวัน',
  additional_work_time: 'มีข้อมูลเวลาทำงานเพิ่มเติม',
  approved_ot_override: 'แก้ไขชั่วโมง OT ที่อนุมัติ',
  special_other: 'เหตุผลอื่นที่ต้องตรวจสอบเป็นกรณีพิเศษ',
};

export const WORKFLOW_STATUS_META: Record<
  OTPeriodWorkflowStatus,
  {
    labelTh: string;
    labelEn: string;
    descriptionTh: string;
    nextActionTh: string;
    badgeClass: string;
    order: number;
  }
> = {
  Imported: {
    labelTh: 'นำเข้าข้อมูลแล้ว',
    labelEn: 'Imported',
    descriptionTh: 'นำเข้าข้อมูลสแกนเวลาและคำขอ OT จาก Excel เรียบร้อยแล้ว',
    nextActionTh: 'ตรวจสอบเวลาเข้า–ออกในส่วนที่ 2–3 จากนั้นเลื่อนเป็น “รอตรวจสอบ” หรือ “คำนวณแล้ว”',
    badgeClass: 'bg-[#F3F4F6] text-[#374151]',
    order: 1,
  },
  'Pending Review': {
    labelTh: 'รอตรวจสอบ',
    labelEn: 'Pending Review',
    descriptionTh:
      'มีรายการที่ควรตรวจซ้ำ (เช่น เวลาสแกนเกินแต่ไม่มีคำขอ OT, คำขอซ้อนทับวันเดียวกัน หรือรอบันทึกยืนยัน)',
    nextActionTh:
      'กด “ดูรายวัน” เพื่อตรวจความถูกต้อง จากนั้นเปลี่ยนสถานะเป็น “คำนวณแล้ว” หรือ “อนุมัติแล้ว” ได้ทันที',
    badgeClass: 'bg-[#FEF3C7] text-[#78350F]',
    order: 2,
  },
  'Needs Correction': {
    labelTh: 'พบข้อมูลผิดปกติ',
    labelEn: 'Needs Correction',
    descriptionTh:
      'พบข้อมูลสำคัญขาดหาย (เช่น ลืมสแกนออก/สแกนเข้า หรือไม่พบรหัสพนักงานใน STAFF) ระบบจึงยังไม่คำนวณ OT อัตโนมัติ',
    nextActionTh:
      'ไปที่ส่วนที่ 2 “ตรวจสอบเวลาทำงาน” แล้วกด “แก้ไข Manual” หรือเพิ่มพนักงานใน STAFF ก่อนจึงจะเปลี่ยนสถานะได้',
    badgeClass: 'bg-[#FEE2E2] text-[#7F1D1D]',
    order: 3,
  },
  Calculated: {
    labelTh: 'คำนวณแล้ว',
    labelEn: 'Calculated',
    descriptionTh: 'ตรวจสอบข้อมูลเวลาและคำนวณยอดชั่วโมง/เงิน OT ตามสูตรครบถ้วนแล้ว',
    nextActionTh: 'ส่งให้หัวหน้า HR ตรวจต่อ (“รอ HR อนุมัติ”) หรือกด “อนุมัติผลการคำนวณแล้ว”',
    badgeClass: 'bg-[#E0EEFF] text-[#00468B]',
    order: 4,
  },
  'Pending Approval': {
    labelTh: 'รอ HR ตรวจสอบและอนุมัติ',
    labelEn: 'Pending Approval',
    descriptionTh: 'อยู่ระหว่างรอหัวหน้าฝ่าย HR ตรวจสอบยอดสรุปและยืนยันตัวหารก่อนอนุมัติจ่าย',
    nextActionTh: 'ตรวจสอบสูตรและยอดสุทธิ จากนั้นกด “อนุมัติผล OT”',
    badgeClass: 'bg-[#FCE7F3] text-[#9E005D]',
    order: 5,
  },
  Approved: {
    labelTh: 'อนุมัติผลการคำนวณแล้ว',
    labelEn: 'Approved',
    descriptionTh: 'ฝ่าย HR อนุมัติผลการคำนวณค่า OT เรียบร้อย พร้อมส่งออกไฟล์เข้า Payroll',
    nextActionTh: 'Export Excel ส่งบัญชี แล้วกด “ปิดรอบ OT รายเดือน” เพื่อล็อกข้อมูลไม่ให้แก้ไขย้อนหลัง',
    badgeClass: 'bg-[#DCFCE7] text-[#14532D]',
    order: 6,
  },
  Locked: {
    labelTh: 'ปิดรอบ OT รายเดือนแล้ว',
    labelEn: 'Locked',
    descriptionTh: 'ปิดงวดบัญชี OT ประจำเดือนถาวร ไม่สามารถแก้ไขยอดได้ (ต้องปลดล็อกพร้อมระบุเหตุผล)',
    nextActionTh: 'หากจำเป็นต้องแก้ไขย้อนหลัง ให้กด “ปลดล็อกรอบเพื่อแก้ไข” พร้อมระบุเหตุผลลง Audit Log',
    badgeClass: 'bg-[#161B22] text-white',
    order: 7,
  },
};

export const ANOMALY_LABELS: Record<OTAnomalyCode, string> = {
  MISSING_CHECK_OUT: 'ไม่มีเวลาสแกนออก (ไม่คำนวณ OT อัตโนมัติ)',
  MISSING_CHECK_IN: 'ไม่มีเวลาสแกนเข้า',
  UNKNOWN_EMPLOYEE: 'ไม่พบรหัสพนักงานในฐานข้อมูล STAFF',
  DUPLICATE_SCAN: 'พบรหัสพนักงานและวันที่สแกนซ้ำ',
  APPROVED_OVERLAP: 'คำขอ OT อนุมัติซ้อนทับกันในวันเดียวกัน (ระบบตัดเวลาซ้ำออก)',
  SCAN_OT_WITHOUT_APPROVAL: 'เวลาสแกนเกินเกณฑ์ แต่ไม่มีคำขอ OT อนุมัติ',
  APPROVED_WITHOUT_SCAN: 'มีคำขอ OT อนุมัติ แต่ไม่มีข้อมูลสแกนเข้า–ออก',
};

export function parseClockMinutes(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.getHours() * 60 + val.getMinutes();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const frac = val % 1;
    if (val >= 0 && val < 2) {
      return Math.round(frac * 24 * 60);
    }
  }
  const str = String(val).trim();
  if (!str) return null;
  const match = str.match(/(\d{1,2})\s*[:.]\s*(\d{1,2})/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

export function formatMinutesHHMM(mins: number): string {
  const normalized = ((Math.round(mins) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function minutesToHours(mins: number): number {
  return Math.round((mins / 60) * 100) / 100;
}

export function formatHoursMinsThai(mins: number): string {
  const clean = Math.max(0, Math.round(mins));
  const h = Math.floor(clean / 60);
  const m = clean % 60;
  if (m === 0) return `${h} ชม.`;
  return `${h} ชม. ${m} น.`;
}

export function calcIntervalMinutes(
  inMin: number,
  outMin: number
): { durationMinutes: number; isOvernight: boolean } {
  if (outMin < inMin) {
    return {
      durationMinutes: outMin + 1440 - inMin,
      isOvernight: true,
    };
  }
  return {
    durationMinutes: outMin - inMin,
    isOvernight: false,
  };
}

export function applyRoundingMinutes(mins: number, mode: OTRoundingMode = 'none'): number {
  const clean = Math.max(0, Math.round(mins));
  if (mode === 'floor_15m') return Math.floor(clean / 15) * 15;
  if (mode === 'floor_30m') return Math.floor(clean / 30) * 30;
  if (mode === 'round_hour') return Math.round(clean / 60) * 60;
  return clean;
}

export function getDayTypeInfo(
  workDate: string,
  holidays: OTHoliday[],
  settings: OTFormulaSettings
): { dayType: OTDayType; holidayName?: string; weekdayLabel: string } {
  if (!workDate || !/^\d{4}-\d{2}-\d{2}/.test(workDate)) {
    return { dayType: 'Workday', weekdayLabel: '' };
  }
  const iso = workDate.slice(0, 10);
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekdayLabel = Number.isNaN(dt.getTime())
    ? ''
    : dt.toLocaleDateString('th-TH', { weekday: 'short' });

  const holiday = holidays.find((h) => h.date === iso);
  if (holiday) {
    return {
      dayType: 'Holiday',
      holidayName: holiday.nameTh || holiday.name,
      weekdayLabel,
    };
  }

  const dow = dt.getDay();
  if (dow === 0 && settings.sundayIsHoliday) {
    return { dayType: 'Sunday', weekdayLabel };
  }
  if (dow === 6 && settings.saturdayIsHoliday) {
    return {
      dayType: 'Holiday',
      holidayName: 'วันเสาร์ (วันหยุดประจำสัปดาห์)',
      weekdayLabel,
    };
  }

  return { dayType: 'Workday', weekdayLabel };
}

/**
 * Merges overlapping approved OT intervals on the same day so duplicate/overlapping requests
 * are never silently double-counted.
 */
export function resolveApprovedIntervalsForDay(requests: OTApprovedRequestRecord[]): {
  rawSumMinutes: number;
  dedupedMinutes: number;
  overlapMinutes: number;
  hasOverlap: boolean;
} {
  const approvedOnly = requests.filter((r) => r.approvalStatus === 'Approved');
  if (approvedOnly.length === 0) {
    return { rawSumMinutes: 0, dedupedMinutes: 0, overlapMinutes: 0, hasOverlap: false };
  }

  const intervals: Array<[number, number]> = [];
  let rawSumMinutes = 0;

  approvedOnly.forEach((req) => {
    const startMin = parseClockMinutes(req.startTime);
    const endMin = parseClockMinutes(req.endTime);
    if (startMin !== null && endMin !== null) {
      const { durationMinutes } = calcIntervalMinutes(startMin, endMin);
      const effectiveDur = durationMinutes > 0 ? durationMinutes : req.approvedMinutes;
      rawSumMinutes += effectiveDur;
      intervals.push([startMin, startMin + effectiveDur]);
    } else if (req.approvedMinutes > 0) {
      rawSumMinutes += req.approvedMinutes;
    }
  });

  if (intervals.length <= 1) {
    return {
      rawSumMinutes,
      dedupedMinutes: rawSumMinutes,
      overlapMinutes: 0,
      hasOverlap: false,
    };
  }

  intervals.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [intervals[0]];
  for (let i = 1; i < intervals.length; i++) {
    const [curStart, curEnd] = intervals[i];
    const last = merged[merged.length - 1];
    if (curStart < last[1]) {
      last[1] = Math.max(last[1], curEnd);
    } else {
      merged.push([curStart, curEnd]);
    }
  }

  const dedupedMinutes = merged.reduce((sum, [s, e]) => sum + Math.max(0, e - s), 0);
  const overlapMinutes = Math.max(0, rawSumMinutes - dedupedMinutes);
  return {
    rawSumMinutes,
    dedupedMinutes,
    overlapMinutes,
    hasOverlap: overlapMinutes > 0,
  };
}

export function splitOtMinutesByRule(
  otMinutes: number,
  dayType: OTDayType,
  k2Minutes: number
): { ot1x: number; ot15x: number; ot3x: number } {
  const clean = Math.max(0, Math.round(otMinutes));
  if (clean === 0) return { ot1x: 0, ot15x: 0, ot3x: 0 };

  if (dayType === 'Workday') {
    return { ot1x: 0, ot15x: clean, ot3x: 0 };
  }

  // Sunday or Holiday: normal hours threshold = 0, first K2 hours (e.g. 8h = 480m) are 1x, above K2 are 3x
  const upToShift = Math.min(clean, k2Minutes);
  const beyondShift = Math.max(0, clean - k2Minutes);
  return {
    ot1x: upToShift,
    ot15x: 0,
    ot3x: beyondShift,
  };
}

export function computeMonthlyOTLedger(params: {
  month: string; // 'YYYY-MM' or 'ALL'
  shiftBasis?: '8h' | '9h';
  staff: OTEmployee[];
  holidays: OTHoliday[];
  rawAttendance: OTRawAttendanceRecord[];
  approvedRequests: OTApprovedRequestRecord[];
  manualAdjustments: OTManualAdjustmentRecord[];
  settings: OTFormulaSettings;
  periodState?: OTPeriodState;
}): {
  dailyRows: OTDailyCalculationRow[];
  employeeSummaries: OTMonthlyEmployeeSummary[];
  departmentSummaries: OTDepartmentSummary[];
  totals: {
    staffCount: number;
    staffWithOtCount: number;
    workDaysCount: number;
    anomalyRowsCount: number;
    manualAdjustedCount: number;
    overlapCount: number;
    ot1xMinutes: number;
    ot15xMinutes: number;
    ot3xMinutes: number;
    totalOtMinutes: number;
    pay1x: number;
    pay15x: number;
    pay3x: number;
    totalPay: number;
  };
} {
  const {
    month,
    shiftBasis = '8h',
    staff,
    holidays,
    rawAttendance,
    approvedRequests,
    manualAdjustments,
    settings,
    periodState,
  } = params;

  const staffMap = new Map<string, OTEmployee>();
  staff.forEach((emp) => {
    staffMap.set(emp.employeeCode.trim().toLowerCase(), emp);
  });

  // Group raw attendance by employeeCode + workDate to detect duplicates
  const attendanceMap = new Map<string, OTRawAttendanceRecord[]>();
  rawAttendance.forEach((rec) => {
    if (month !== 'ALL' && !rec.workDate.startsWith(month)) return;
    const key = `${rec.employeeCode.trim().toLowerCase()}__${rec.workDate.slice(0, 10)}`;
    const list = attendanceMap.get(key) || [];
    list.push(rec);
    attendanceMap.set(key, list);
  });

  // Group approved requests by employeeCode + workDate
  const approvedMap = new Map<string, OTApprovedRequestRecord[]>();
  approvedRequests.forEach((req) => {
    if (month !== 'ALL' && !req.workDate.startsWith(month)) return;
    const key = `${req.employeeCode.trim().toLowerCase()}__${req.workDate.slice(0, 10)}`;
    const list = approvedMap.get(key) || [];
    list.push(req);
    approvedMap.set(key, list);
  });

  // Group active manual adjustments by employeeCode + workDate (latest wins)
  const manualMap = new Map<string, OTManualAdjustmentRecord>();
  manualAdjustments.forEach((adj) => {
    if (!adj.active) return;
    if (month !== 'ALL' && !adj.workDate.startsWith(month)) return;
    const key = `${adj.employeeCode.trim().toLowerCase()}__${adj.workDate.slice(0, 10)}`;
    manualMap.set(key, adj);
  });

  const allKeys = new Set<string>([
    ...attendanceMap.keys(),
    ...approvedMap.keys(),
    ...manualMap.keys(),
  ]);

  const k2Hours = shiftBasis === '9h' ? settings.shiftHours9 || 9 : settings.shiftHours8 || 8;
  const k2Minutes = Math.round(k2Hours * 60);
  const daysPerMonth = Math.max(1, settings.daysPerMonth || 30);
  const wageDivisorHours = Math.max(1, settings.wageDivisorHours ?? 7);
  const breakMinutesConfig = Math.max(0, settings.breakMinutes ?? 60);
  const roundingMode: OTRoundingMode = settings.roundingMode || 'none';

  const dailyRows: OTDailyCalculationRow[] = [];

  allKeys.forEach((rowKey) => {
    const scans = attendanceMap.get(rowKey) || [];
    const reqs = approvedMap.get(rowKey) || [];
    const adj = manualMap.get(rowKey);

    const primaryScan = scans[0];
    const primaryReq = reqs[0];
    const empCodeRaw =
      primaryScan?.employeeCode || primaryReq?.employeeCode || adj?.employeeCode || '';
    const workDate =
      primaryScan?.workDate || primaryReq?.workDate || adj?.workDate || '';
    const master = staffMap.get(empCodeRaw.trim().toLowerCase());

    const employeeCode = master?.employeeCode || empCodeRaw;
    const employeeName =
      (master ? master.employeeNameTh || master.employeeName : '') ||
      primaryScan?.employeeNameRaw ||
      primaryReq?.employeeNameRaw ||
      employeeCode;
    const department =
      (master ? master.departmentTh || master.department : '') ||
      primaryScan?.departmentRaw ||
      primaryReq?.departmentRaw ||
      'ไม่ระบุแผนก';
    const position = (master ? master.positionTh || master.position : '') || 'พนักงาน';
    const employeeType = master?.employeeType || 'monthly';
    const baseSalary = master?.baseSalary ?? 0;

    const { dayType, holidayName, weekdayLabel } = getDayTypeInfo(
      workDate,
      holidays,
      settings
    );

    const rawCheckIn = primaryScan?.rawCheckIn || '';
    const rawCheckOut = primaryScan?.rawCheckOut || '';
    const effectiveCheckIn =
      adj?.adjustedCheckIn !== undefined && adj.adjustedCheckIn !== ''
        ? adj.adjustedCheckIn
        : rawCheckIn;
    const effectiveCheckOut =
      adj?.adjustedCheckOut !== undefined && adj.adjustedCheckOut !== ''
        ? adj.adjustedCheckOut
        : rawCheckOut;

    const anomalies: OTAnomalyCode[] = [];
    if (!master) anomalies.push('UNKNOWN_EMPLOYEE');
    if (scans.length > 1) anomalies.push('DUPLICATE_SCAN');

    const inMin = parseClockMinutes(effectiveCheckIn);
    const outMin = parseClockMinutes(effectiveCheckOut);

    if (scans.length === 0 && !adj && reqs.length > 0) {
      anomalies.push('APPROVED_WITHOUT_SCAN');
    } else {
      if (inMin === null) anomalies.push('MISSING_CHECK_IN');
      if (outMin === null) anomalies.push('MISSING_CHECK_OUT');
    }

    let isOvernight = false;
    let grossSpanMinutes = 0;
    let breakDeductedMinutes = 0;
    let actualMinutes = 0;

    if (inMin !== null && outMin !== null) {
      const span = calcIntervalMinutes(inMin, outMin);
      grossSpanMinutes = span.durationMinutes;
      isOvernight = span.isOvernight;
      breakDeductedMinutes =
        grossSpanMinutes > 5 * 60 ? Math.min(grossSpanMinutes, breakMinutesConfig) : 0;
      actualMinutes = Math.max(0, grossSpanMinutes - breakDeductedMinutes);
    }

    const empShiftK2Hours =
      master?.defaultShiftMode === '9h' ? settings.shiftHours9 || 9 : k2Hours;
    const empK2Minutes = Math.round(empShiftK2Hours * 60);

    const defaultNormalMinutes = dayType === 'Workday' ? empK2Minutes : 0;
    const normalWorkMinutes =
      adj?.overrideNormalMinutes !== undefined
        ? Math.max(0, adj.overrideNormalMinutes)
        : defaultNormalMinutes;

    // Missing check-in or missing check-out: do NOT auto-calculate OT
    const canComputeScanOt = inMin !== null && outMin !== null;
    const rawScanOtMinutes = canComputeScanOt
      ? Math.max(0, actualMinutes - normalWorkMinutes)
      : 0;
    const scanOtMinutes = applyRoundingMinutes(rawScanOtMinutes, roundingMode);

    const approvedIntervalInfo = resolveApprovedIntervalsForDay(reqs);
    if (approvedIntervalInfo.hasOverlap) {
      anomalies.push('APPROVED_OVERLAP');
    }

    const approvedOtMinutes =
      adj?.overrideApprovedMinutes !== undefined
        ? Math.max(0, adj.overrideApprovedMinutes)
        : approvedIntervalInfo.dedupedMinutes;

    if (canComputeScanOt && scanOtMinutes > 0 && approvedOtMinutes === 0) {
      anomalies.push('SCAN_OT_WITHOUT_APPROVAL');
    }

    // Column AB: Claimable OT = MIN(Scan OT, Approved OT)
    const claimableOtMinutes = canComputeScanOt
      ? Math.min(scanOtMinutes, approvedOtMinutes)
      : 0;

    // Split AF-AH (from Scan OT) & AK-AM (from Claimable OT)
    const scanSplit = splitOtMinutesByRule(scanOtMinutes, dayType, empK2Minutes);
    const claimSplit = splitOtMinutesByRule(claimableOtMinutes, dayType, empK2Minutes);

    // Rate per minute: salary / 30 / wageDivisorHours / 60
    const ratePerMinute =
      employeeType === 'monthly'
        ? baseSalary / daysPerMonth / wageDivisorHours / 60
        : baseSalary / wageDivisorHours / 60;
    const ratePerHour = ratePerMinute * 60;

    const holidayMult =
      employeeType === 'monthly'
        ? settings.holidayMonthlyMultiplier ?? 1.0
        : settings.holidayDailyMultiplier ?? 2.0;
    const weekdayMult = settings.weekdayMultiplier ?? 1.5;
    const holidayOtMult = settings.holidayOtMultiplier ?? 3.0;

    const pay1x = ratePerMinute * claimSplit.ot1x * holidayMult;
    const pay15x = ratePerMinute * claimSplit.ot15x * weekdayMult;
    const pay3x = ratePerMinute * claimSplit.ot3x * holidayOtMult;
    const totalPay = pay1x + pay15x + pay3x;

    let rowStatus: OTPeriodWorkflowStatus = periodState?.status || 'Calculated';
    if (
      anomalies.includes('MISSING_CHECK_OUT') ||
      anomalies.includes('MISSING_CHECK_IN') ||
      anomalies.includes('UNKNOWN_EMPLOYEE')
    ) {
      rowStatus = 'Needs Correction';
    } else if (
      anomalies.includes('SCAN_OT_WITHOUT_APPROVAL') ||
      anomalies.includes('DUPLICATE_SCAN') ||
      anomalies.includes('APPROVED_OVERLAP') ||
      anomalies.includes('APPROVED_WITHOUT_SCAN')
    ) {
      rowStatus = periodState?.status === 'Locked' || periodState?.status === 'Approved'
        ? periodState.status
        : 'Pending Review';
    } else if (!periodState) {
      rowStatus = 'Calculated';
    }

    dailyRows.push({
      rowKey,
      employeeCode,
      employeeName,
      department,
      position,
      employeeType,
      baseSalary,
      workDate,
      weekdayLabel,
      dayType,
      holidayName,
      rawCheckIn,
      rawCheckOut,
      effectiveCheckIn,
      effectiveCheckOut,
      isOvernight,
      hasManualAdjustment: Boolean(adj),
      manualAdjustment: adj,
      grossSpanMinutes,
      breakDeductedMinutes,
      actualMinutes,
      normalWorkMinutes,
      scanOtMinutes,
      approvedRequests: reqs,
      approvedOtMinutes,
      approvedOverlapMinutes: approvedIntervalInfo.overlapMinutes,
      hasApprovedOverlap: approvedIntervalInfo.hasOverlap,
      claimableOtMinutes,
      scanOt1xMinutes: scanSplit.ot1x,
      scanOt15xMinutes: scanSplit.ot15x,
      scanOt3xMinutes: scanSplit.ot3x,
      ot1xMinutes: claimSplit.ot1x,
      ot15xMinutes: claimSplit.ot15x,
      ot3xMinutes: claimSplit.ot3x,
      ratePerMinute,
      ratePerHour,
      pay1x,
      pay15x,
      pay3x,
      totalPay,
      anomalies,
      rowStatus,
    });
  });

  dailyRows.sort((a, b) => {
    const dCmp = a.workDate.localeCompare(b.workDate);
    if (dCmp !== 0) return dCmp;
    return a.employeeCode.localeCompare(b.employeeCode);
  });

  // Aggregate per employee (สรุปโอทีรายคนรายเดือน)
  const empGroup = new Map<string, OTMonthlyEmployeeSummary>();
  staff.forEach((emp) => {
    const ratePerMinute =
      emp.employeeType === 'monthly'
        ? emp.baseSalary / daysPerMonth / wageDivisorHours / 60
        : emp.baseSalary / wageDivisorHours / 60;
    empGroup.set(emp.employeeCode.toLowerCase(), {
      employeeCode: emp.employeeCode,
      employeeName: emp.employeeNameTh || emp.employeeName,
      department: emp.departmentTh || emp.department,
      position: emp.positionTh || emp.position || 'พนักงาน',
      employeeType: emp.employeeType,
      baseSalary: emp.baseSalary,
      ratePerMinute,
      ratePerHour: ratePerMinute * 60,
      ot1xMinutes: 0,
      ot15xMinutes: 0,
      ot3xMinutes: 0,
      totalOtMinutes: 0,
      pay1x: 0,
      pay15x: 0,
      pay3x: 0,
      totalPay: 0,
      otDaysCount: 0,
      workDaysCount: 0,
      anomalyCount: 0,
      manualCount: 0,
      status: periodState?.status || 'Calculated',
      dailyRows: [],
    });
  });

  dailyRows.forEach((row) => {
    const key = row.employeeCode.toLowerCase();
    let sum = empGroup.get(key);
    if (!sum) {
      sum = {
        employeeCode: row.employeeCode,
        employeeName: row.employeeName,
        department: row.department,
        position: row.position,
        employeeType: row.employeeType,
        baseSalary: row.baseSalary,
        ratePerMinute: row.ratePerMinute,
        ratePerHour: row.ratePerHour,
        ot1xMinutes: 0,
        ot15xMinutes: 0,
        ot3xMinutes: 0,
        totalOtMinutes: 0,
        pay1x: 0,
        pay15x: 0,
        pay3x: 0,
        totalPay: 0,
        otDaysCount: 0,
        workDaysCount: 0,
        anomalyCount: 0,
        manualCount: 0,
        status: periodState?.status || 'Calculated',
        dailyRows: [],
      };
      empGroup.set(key, sum);
    }

    sum.dailyRows.push(row);
    sum.workDaysCount += 1;
    sum.ot1xMinutes += row.ot1xMinutes;
    sum.ot15xMinutes += row.ot15xMinutes;
    sum.ot3xMinutes += row.ot3xMinutes;
    sum.totalOtMinutes += row.claimableOtMinutes;
    sum.pay1x += row.pay1x;
    sum.pay15x += row.pay15x;
    sum.pay3x += row.pay3x;
    sum.totalPay += row.totalPay;
    if (row.claimableOtMinutes > 0) sum.otDaysCount += 1;
    if (row.anomalies.length > 0) sum.anomalyCount += 1;
    if (row.hasManualAdjustment) sum.manualCount += 1;
  });

  const employeeSummaries = Array.from(empGroup.values())
    .filter((s) => s.workDaysCount > 0 || staff.some((e) => e.employeeCode === s.employeeCode))
    .map((s) => {
      const overrideStatus = periodState?.employeeStatusOverrides?.[s.employeeCode];
      let status: OTPeriodWorkflowStatus = periodState?.status || 'Calculated';
      if (periodState?.status === 'Locked') {
        status = 'Locked';
      } else if (s.dailyRows.some((r) => r.rowStatus === 'Needs Correction')) {
        status = 'Needs Correction';
      } else if (overrideStatus) {
        status = overrideStatus;
      } else if (
        s.dailyRows.some((r) => r.rowStatus === 'Pending Review') &&
        status !== 'Approved'
      ) {
        status = 'Pending Review';
      }
      return { ...s, status };
    })
    .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));

  // Aggregate per Department (Summary OT)
  const deptMap = new Map<string, OTDepartmentSummary>();
  employeeSummaries.forEach((emp) => {
    const deptKey = emp.department || 'ไม่ระบุแผนก';
    const cur = deptMap.get(deptKey) || {
      department: deptKey,
      staffWithOtCount: 0,
      totalStaffCount: 0,
      ot1xMinutes: 0,
      ot15xMinutes: 0,
      ot3xMinutes: 0,
      totalOtMinutes: 0,
      pay1x: 0,
      pay15x: 0,
      pay3x: 0,
      totalPay: 0,
    };
    cur.totalStaffCount += 1;
    if (emp.totalOtMinutes > 0) cur.staffWithOtCount += 1;
    cur.ot1xMinutes += emp.ot1xMinutes;
    cur.ot15xMinutes += emp.ot15xMinutes;
    cur.ot3xMinutes += emp.ot3xMinutes;
    cur.totalOtMinutes += emp.totalOtMinutes;
    cur.pay1x += emp.pay1x;
    cur.pay15x += emp.pay15x;
    cur.pay3x += emp.pay3x;
    cur.totalPay += emp.totalPay;
    deptMap.set(deptKey, cur);
  });

  const departmentSummaries = Array.from(deptMap.values()).sort(
    (a, b) => b.totalPay - a.totalPay
  );

  const totals = {
    staffCount: employeeSummaries.length,
    staffWithOtCount: employeeSummaries.filter((e) => e.totalOtMinutes > 0).length,
    workDaysCount: dailyRows.length,
    anomalyRowsCount: dailyRows.filter((r) => r.anomalies.length > 0).length,
    manualAdjustedCount: dailyRows.filter((r) => r.hasManualAdjustment).length,
    overlapCount: dailyRows.filter((r) => r.hasApprovedOverlap).length,
    ot1xMinutes: dailyRows.reduce((s, r) => s + r.ot1xMinutes, 0),
    ot15xMinutes: dailyRows.reduce((s, r) => s + r.ot15xMinutes, 0),
    ot3xMinutes: dailyRows.reduce((s, r) => s + r.ot3xMinutes, 0),
    totalOtMinutes: dailyRows.reduce((s, r) => s + r.claimableOtMinutes, 0),
    pay1x: dailyRows.reduce((s, r) => s + r.pay1x, 0),
    pay15x: dailyRows.reduce((s, r) => s + r.pay15x, 0),
    pay3x: dailyRows.reduce((s, r) => s + r.pay3x, 0),
    totalPay: dailyRows.reduce((s, r) => s + r.totalPay, 0),
  };

  return {
    dailyRows,
    employeeSummaries,
    departmentSummaries,
    totals,
  };
}

/**
 * Executes the 12 standardized HR OT test cases required by Section 8
 * and compares Excel formula (/30/7/60) vs Active Web Settings.
 */
export function runOTBuiltInTestCases(settings: OTFormulaSettings): OTTestCaseResult[] {
  const testEmp: OTEmployee = {
    id: 999,
    employeeCode: 'TEST-001',
    employeeName: 'Test Staff (Salary 21,000)',
    employeeNameTh: 'พนักงานทดสอบ (เงินเดือน 21,000)',
    position: 'Test Officer',
    department: 'Test Dept',
    employeeType: 'monthly',
    baseSalary: 21000,
    defaultShiftMode: '8h',
  };
  const testHolidays: OTHoliday[] = [
    { id: 1, date: '2026-10-23', name: 'Chulalongkorn Day', nameTh: 'วันปิยมหาราช' },
  ];

  // Ensure standard 8h K2 & break 60m for reproducible unit comparison
  const normalizedSettings: OTFormulaSettings = {
    ...DEFAULT_OT_FORMULA_SETTINGS,
    ...settings,
    shiftHours8: settings.shiftHours8 || 8,
    breakMinutes: settings.breakMinutes ?? 60,
    sundayIsHoliday: true,
    roundingMode: 'none',
  };

  const cases: Array<{
    id: number;
    title: string;
    scenario: string;
    date: string;
    rawIn: string;
    rawOut: string;
    approvedList: Array<{ start: string; end: string }>;
    manual?: Partial<OTManualAdjustmentRecord>;
    exp1x: number;
    exp15x: number;
    exp3x: number;
    expectedAnomaly?: string;
    notes: string;
  }> = [
    {
      id: 1,
      title: '1. วันทำงานปกติ (ครบ 8 ชม. ไม่มี OT)',
      scenario: '09:00–18:00 (หักพัก 1 ชม. = 8 ชม.)',
      date: '2026-10-05', // Monday
      rawIn: '09:00',
      rawOut: '18:00',
      approvedList: [],
      exp1x: 0,
      exp15x: 0,
      exp3x: 0,
      notes: 'ทำงานครบ K2 (8 ชม.) พอดี -> OT = 0 ชม.',
    },
    {
      id: 2,
      title: '2. วันอาทิตย์ (8 ชม. + เกิน 2 ชม.)',
      scenario: '09:00–20:00 วันอาทิตย์ (ปกติ 0 ชม. / หักพัก 1 ชม. = 10 ชม.)',
      date: '2026-10-11', // Sunday
      rawIn: '09:00',
      rawOut: '20:00',
      approvedList: [{ start: '09:00', end: '20:00' }],
      exp1x: 8,
      exp15x: 0,
      exp3x: 2,
      notes: 'วันอาทิตย์: ชั่วโมงปกติ = 0 → 8 ชม.แรกเป็น 1x + 2 ชม.เกินเป็น 3x',
    },
    {
      id: 3,
      title: '3. วันหยุดนักขัตฤกษ์ (23 ต.ค.)',
      scenario: '09:00–19:00 วันปิยมหาราช (หักพัก 1 ชม. = 9 ชม.)',
      date: '2026-10-23', // Holiday
      rawIn: '09:00',
      rawOut: '19:00',
      approvedList: [{ start: '09:00', end: '19:00' }],
      exp1x: 8,
      exp15x: 0,
      exp3x: 1,
      notes: 'วันหยุดใน 2. INPUT HOLIDAY: ปกติ = 0 → 8 ชม. (1x) + 1 ชม. (3x)',
    },
    {
      id: 4,
      title: '4. ทำงานไม่ครบ 8 ชม. ในวันปกติ',
      scenario: '09:00–16:00 (หักพัก 1 ชม. = 6 ชม.)',
      date: '2026-10-06', // Tuesday
      rawIn: '09:00',
      rawOut: '16:00',
      approvedList: [{ start: '18:00', end: '19:00' }],
      exp1x: 0,
      exp15x: 0,
      exp3x: 0,
      notes: 'ทำงานจริง 6 ชม. น้อยกว่า 8 ชม. -> Scan OT = 0 (ไม่จ่ายแม้มีคำขออนุมัติ)',
    },
    {
      id: 5,
      title: '5. ทำงานเกิน 8 ชม. ในวันปกติ',
      scenario: '09:00–21:00 (จริง 11 ชม. เกินมา 3 ชม.) + อนุมัติ 3 ชม.',
      date: '2026-10-07', // Wednesday
      rawIn: '09:00',
      rawOut: '21:00',
      approvedList: [{ start: '18:00', end: '21:00' }],
      exp1x: 0,
      exp15x: 3,
      exp3x: 0,
      notes: 'เกินเกณฑ์ 8 ชม. -> OT 1.5x จำนวน 3.00 ชม.',
    },
    {
      id: 6,
      title: '6. OT ที่อนุมัติน้อยกว่า OT จากการสแกน (AB = MIN)',
      scenario: 'สแกน 09:00–22:00 (OT จริง 4 ชม.) แต่อนุมัติ 2 ชม.',
      date: '2026-10-08', // Thursday
      rawIn: '09:00',
      rawOut: '22:00',
      approvedList: [{ start: '18:00', end: '20:00' }],
      exp1x: 0,
      exp15x: 2,
      exp3x: 0,
      notes: 'คอลัมน์ AB ใช้ MIN(4, 2) = เบิกได้ 2.00 ชม. เท่านั้น',
    },
    {
      id: 7,
      title: '7. OT ที่อนุมัติมากกว่า OT จากการสแกน (AB = MIN)',
      scenario: 'สแกน 09:00–19:30 (OT จริง 1.5 ชม.) แต่อนุมัติ 4 ชม.',
      date: '2026-10-09', // Friday
      rawIn: '09:00',
      rawOut: '19:30',
      approvedList: [{ start: '18:00', end: '22:00' }],
      exp1x: 0,
      exp15x: 1.5,
      exp3x: 0,
      notes: 'คอลัมน์ AB ใช้ MIN(1.5, 4) = เบิกได้ตามที่สแกนจริง 1.50 ชม.',
    },
    {
      id: 8,
      title: '8. ลืมสแกนออก (Missing Check-out)',
      scenario: 'สแกนเข้า 09:00 เวลาออกว่าง + อนุมัติ 2 ชม.',
      date: '2026-10-12', // Monday
      rawIn: '09:00',
      rawOut: '',
      approvedList: [{ start: '18:00', end: '20:00' }],
      exp1x: 0,
      exp15x: 0,
      exp3x: 0,
      expectedAnomaly: 'MISSING_CHECK_OUT',
      notes: 'แจ้งเตือนผิดปกติทันที และไม่คำนวณ OT อัตโนมัติ (0 ชม.) จนกว่าจะแก้ Manual',
    },
    {
      id: 9,
      title: '9. ทำงานข้ามวัน (Overnight Check-out < Check-in)',
      scenario: 'เข้า 18:00 ออก 04:00 (+24 ชม. หักพัก 1 ชม. = 9 ชม. ปกติ -> OT 1 ชม.)',
      date: '2026-10-14', // Wednesday
      rawIn: '18:00',
      rawOut: '04:00',
      approvedList: [{ start: '03:00', end: '04:00' }],
      exp1x: 0,
      exp15x: 1,
      exp3x: 0,
      notes: 'รองรับเวลาออกน้อยกว่าเวลาเข้า (ข้ามวัน) คำนวณได้ 10 ชม. - พัก 1 ชม. = 9 ชม. -> OT 1 ชม.',
    },
    {
      id: 10,
      title: '10. กรณีกรอก Manual แก้ไขเวลาสแกนออก',
      scenario: 'ต้นฉบับขาดเวลาออก แต่กรอก Manual 20:30 + อนุมัติ 2.5 ชม.',
      date: '2026-10-15', // Thursday
      rawIn: '09:00',
      rawOut: '',
      approvedList: [{ start: '18:00', end: '20:30' }],
      manual: {
        reasonCategory: 'forgot_clock_out',
        reasonText: 'พนักงานออกกองลืมสแกนบัตร หัวหน้างานยืนยัน',
        adjustedCheckOut: '20:30',
      },
      exp1x: 0,
      exp15x: 2.5,
      exp3x: 0,
      notes: 'ข้อมูลดิบเดิมคงอยู่ครบ แต่ระบบใช้เวลาหลัง Manual (20:30) คำนวณได้ 2.50 ชม.',
    },
    {
      id: 11,
      title: '11. แบ่ง OT 1x, 1.5x และ 3x พร้อมตรวจซ้ำวันเดียวกัน',
      scenario: 'วันอาทิตย์ 09:00–21:00 (11 ชม.) + คำขอซ้อนทับ 09:00-18:00 & 17:00-21:00',
      date: '2026-10-18', // Sunday
      rawIn: '09:00',
      rawOut: '21:00',
      approvedList: [
        { start: '09:00', end: '18:00' },
        { start: '17:00', end: '21:00' }, // 1h overlap! union = 12h span
      ],
      exp1x: 8,
      exp15x: 0,
      exp3x: 3,
      expectedAnomaly: 'APPROVED_OVERLAP',
      notes: 'ตรวจจับช่วงซ้อนทับ 1 ชม. และแบ่ง 11 ชม.จริงเป็น 8 ชม. (1x) + 3 ชม. (3x)',
    },
    {
      id: 12,
      title: '12. เปรียบเทียบตัวหาร Excel (÷30÷7÷60) กับ (÷30÷8÷60)',
      scenario: 'เงินเดือน 21,000 ทำ OT 1.5x จำนวน 2 ชม. (120 นาที)',
      date: '2026-10-19', // Monday
      rawIn: '09:00',
      rawOut: '20:00',
      approvedList: [{ start: '18:00', end: '20:00' }],
      exp1x: 0,
      exp15x: 2,
      exp3x: 0,
      notes:
        'ฐาน Excel (÷30÷7÷60) = 1.6667 บ./นาที → ฿300.00 | ฐาน 8 ชม. (÷30÷8÷60) = 1.4583 บ./นาที → ฿262.50',
    },
  ];

  return cases.map((tc) => {
    const rawAttendance: OTRawAttendanceRecord[] = [
      {
        id: tc.id,
        employeeCode: testEmp.employeeCode,
        employeeNameRaw: testEmp.employeeNameTh || testEmp.employeeName,
        workDate: tc.date,
        rawCheckIn: tc.rawIn,
        rawCheckOut: tc.rawOut,
        importedAt: '2026-10-31',
      },
    ];
    const approvedRequests: OTApprovedRequestRecord[] = tc.approvedList.map((a, idx) => {
      const sMin = parseClockMinutes(a.start) || 0;
      const eMin = parseClockMinutes(a.end) || 0;
      return {
        id: idx + 1,
        workDate: tc.date,
        employeeCode: testEmp.employeeCode,
        employeeNameRaw: testEmp.employeeNameTh || testEmp.employeeName,
        projectTitle: `Test Case #${tc.id}`,
        saleOrder: `SO-TEST-${tc.id}`,
        startTime: a.start,
        endTime: a.end,
        approvedMinutes: calcIntervalMinutes(sMin, eMin).durationMinutes,
        approvalStatus: 'Approved',
        importedAt: '2026-10-31',
      };
    });
    const manualAdjustments: OTManualAdjustmentRecord[] = tc.manual
      ? [
          {
            id: 1,
            employeeCode: testEmp.employeeCode,
            workDate: tc.date,
            reasonCategory: tc.manual.reasonCategory || 'special_other',
            reasonText: tc.manual.reasonText || 'Manual test adjustment',
            adjustedCheckIn: tc.manual.adjustedCheckIn,
            adjustedCheckOut: tc.manual.adjustedCheckOut,
            adjustedBy: 'HR Tester',
            adjustedAt: '2026-10-31T09:00:00',
            active: true,
          },
        ]
      : [];

    // Run with active HR divisor settings
    const activeRun = computeMonthlyOTLedger({
      month: '2026-10',
      shiftBasis: '8h',
      staff: [testEmp],
      holidays: testHolidays,
      rawAttendance,
      approvedRequests,
      manualAdjustments,
      settings: normalizedSettings,
    });

    // Run with strict Excel divisor (30 / 7 / 60) for comparison
    const excelDiv7Run = computeMonthlyOTLedger({
      month: '2026-10',
      shiftBasis: '8h',
      staff: [testEmp],
      holidays: testHolidays,
      rawAttendance,
      approvedRequests,
      manualAdjustments,
      settings: {
        ...normalizedSettings,
        daysPerMonth: 30,
        wageDivisorHours: 7,
      },
    });

    const row = activeRun.dailyRows[0];
    const excelRow = excelDiv7Run.dailyRows[0];

    const act1x = minutesToHours(row?.ot1xMinutes || 0);
    const act15x = minutesToHours(row?.ot15xMinutes || 0);
    const act3x = minutesToHours(row?.ot3xMinutes || 0);
    const actualAnomalies = row?.anomalies || [];

    const hoursMatch =
      Math.abs(act1x - tc.exp1x) < 0.01 &&
      Math.abs(act15x - tc.exp15x) < 0.01 &&
      Math.abs(act3x - tc.exp3x) < 0.01;
    const anomalyMatch =
      !tc.expectedAnomaly || actualAnomalies.includes(tc.expectedAnomaly as OTAnomalyCode);

    const excelMoneyDiv7 = Math.round((excelRow?.totalPay || 0) * 100) / 100;
    const webMoneyActiveDivisor = Math.round((row?.totalPay || 0) * 100) / 100;

    return {
      id: tc.id,
      title: tc.title,
      scenario: tc.scenario,
      inputSummary: `${tc.date} | Scan: ${tc.rawIn || '—'}–${tc.rawOut || 'ว่าง'} | Approved: ${
        tc.approvedList.map((a) => `${a.start}-${a.end}`).join(', ') || 'ไม่มี'
      }`,
      expectedHours1x: tc.exp1x,
      expectedHours15x: tc.exp15x,
      expectedHours3x: tc.exp3x,
      actualHours1x: act1x,
      actualHours15x: act15x,
      actualHours3x: act3x,
      excelMoneyDiv7,
      webMoneyActiveDivisor,
      moneyDiff: Math.round((webMoneyActiveDivisor - excelMoneyDiv7) * 100) / 100,
      expectedAnomaly: tc.expectedAnomaly,
      actualAnomalies,
      passed: hoursMatch && anomalyMatch,
      notes: tc.notes,
    };
  });
}
