import * as XLSX from 'xlsx';
import { DEFAULT_OT_FORMULA_SETTINGS } from '../data/seedData';
import {
  APPLICANT_STATUS_LABELS,
  OT_APPROVAL_LABELS,
  pickLocalized,
} from '../i18n';
import {
  Applicant,
  ApplicantStatus,
  InternshipPosition,
  Lang,
  OTAdjustmentReasonCategory,
  OTApprovedRequestRecord,
  OTAuditLogEntry,
  OTDailyCalculationRow,
  OTDepartmentSummary,
  OTEmployee,
  OTEmployeeType,
  OTFormulaSettings,
  OTHoliday,
  OTManualAdjustmentRecord,
  OTMonthlyEmployeeSummary,
  OTRawAttendanceRecord,
  OTRecord,
  OTShiftMode,
} from '../types';
import { getPositionAvailabilityInfo } from './sharePortal';
import { calcIntervalMinutes, formatMinutesHHMM, parseClockMinutes } from './otEngine';

export interface ParsedWorkbook {
  fileName: string;
  sheetNames: string[];
  sheets: Record<
    string,
    {
      headers: string[];
      rows: Record<string, unknown>[];
    }
  >;
}

export interface OTCalculationInput {
  employeeType: OTEmployeeType;
  shiftMode?: OTShiftMode;
  baseSalary: number;
  hours15: number;
  hours10: number;
  hours30: number;
  extraAllowance: number;
  manualHourlyRate?: number;
  manualWeekdayMult?: number;
  manualHolidayMult?: number;
  manualHolidayOtMult?: number;
  useManualTotalOt?: boolean;
  manualTotalOt?: number;
}

export function calculateOTNumbers(
  params: OTCalculationInput,
  settings: OTFormulaSettings = DEFAULT_OT_FORMULA_SETTINGS
) {
  const shiftMode: OTShiftMode = params.shiftMode || '8h';
  const daysPerMonth = Math.max(1, settings.daysPerMonth || 30);
  const shiftHours =
    shiftMode === '9h'
      ? Math.max(1, settings.shiftHours9 || 9)
      : Math.max(1, settings.shiftHours8 || 8);

  const wage = Math.max(0, params.baseSalary || 0);
  const dailyRate = params.employeeType === 'monthly' ? wage / daysPerMonth : wage;
  const autoHourlyRate = dailyRate / shiftHours;

  const isManualMode = shiftMode === 'manual';
  const hourlyRate =
    isManualMode &&
    params.manualHourlyRate !== undefined &&
    Number.isFinite(params.manualHourlyRate) &&
    params.manualHourlyRate >= 0
      ? params.manualHourlyRate
      : autoHourlyRate;

  const defaultHolidayMult =
    params.employeeType === 'monthly'
      ? settings.holidayMonthlyMultiplier ?? 1.0
      : settings.holidayDailyMultiplier ?? 2.0;

  const weekdayMultiplier =
    isManualMode &&
    params.manualWeekdayMult !== undefined &&
    Number.isFinite(params.manualWeekdayMult) &&
    params.manualWeekdayMult >= 0
      ? params.manualWeekdayMult
      : settings.weekdayMultiplier ?? 1.5;

  const holidayMultiplier =
    isManualMode &&
    params.manualHolidayMult !== undefined &&
    Number.isFinite(params.manualHolidayMult) &&
    params.manualHolidayMult >= 0
      ? params.manualHolidayMult
      : defaultHolidayMult;

  const holidayOtMultiplier =
    isManualMode &&
    params.manualHolidayOtMult !== undefined &&
    Number.isFinite(params.manualHolidayOtMult) &&
    params.manualHolidayOtMult >= 0
      ? params.manualHolidayOtMult
      : settings.holidayOtMultiplier ?? 3.0;

  const h15 = Math.max(0, params.hours15 || 0);
  const h10 = Math.max(0, params.hours10 || 0);
  const h30 = Math.max(0, params.hours30 || 0);
  const extra = Math.max(0, params.extraAllowance || 0);

  const pay15 = h15 * hourlyRate * weekdayMultiplier;
  const pay10 = h10 * hourlyRate * holidayMultiplier;
  const pay30 = h30 * hourlyRate * holidayOtMultiplier;
  const computedTotalOt = pay15 + pay10 + pay30 + extra;

  const isManualOverride = Boolean(
    isManualMode &&
      params.useManualTotalOt &&
      params.manualTotalOt !== undefined &&
      Number.isFinite(params.manualTotalOt) &&
      params.manualTotalOt >= 0
  );

  const totalOt = isManualOverride ? Math.max(0, params.manualTotalOt || 0) : computedTotalOt;
  const totalHours = h15 + h10 + h30;

  return {
    daysPerMonth,
    shiftHours,
    shiftMode,
    dailyRate,
    hourlyRate,
    weekdayMultiplier,
    holidayMultiplier,
    holidayOtMultiplier,
    pay15,
    pay10,
    pay30,
    extra,
    computedTotalOt,
    totalOt,
    totalHours,
    isManualOverride,
  };
}

export function isHolidayDate(
  dateStr: string,
  holidays: OTHoliday[],
  settings: OTFormulaSettings
): { isHoliday: boolean; isWeekend: boolean; holiday?: OTHoliday } {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return { isHoliday: false, isWeekend: false };
  }
  const iso = dateStr.slice(0, 10);
  const found = holidays.find((h) => h.date === iso);
  if (found) {
    return { isHoliday: true, isWeekend: false, holiday: found };
  }
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay(); // 0 = Sun, 6 = Sat
  if ((day === 6 && settings.saturdayIsHoliday) || (day === 0 && settings.sundayIsHoliday)) {
    return { isHoliday: true, isWeekend: true };
  }
  return { isHoliday: false, isWeekend: false };
}

function normalizeCellValue(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    if (val.getFullYear() < 1910) {
      const hh = String(val.getHours()).padStart(2, '0');
      const mm = String(val.getMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    }
    const yyyy = val.getFullYear();
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const dd = String(val.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function parseTimeToMinutes(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.getHours() * 60 + val.getMinutes();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    // Excel serial fraction of a day (e.g. 0.375 -> 09:00)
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

export function formatMinutesToHHMM(mins: number): string {
  const normalized = ((Math.round(mins) % (24 * 60)) + 24 * 60) % (24 * 60);
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function computeDailyClockOT(params: {
  dateStr: string;
  clockInRaw: unknown;
  clockOutRaw: unknown;
  shiftHours: number;
  breakHours: number;
  holidays: OTHoliday[];
  settings: OTFormulaSettings;
}) {
  const inMin = parseTimeToMinutes(params.clockInRaw);
  const outMin = parseTimeToMinutes(params.clockOutRaw);
  if (inMin === null || outMin === null) return null;

  let totalSpanMin = outMin - inMin;
  if (totalSpanMin <= 0) {
    totalSpanMin += 24 * 60; // overnight shift
  }
  const breakMin =
    totalSpanMin > 5 * 60 ? Math.max(0, Math.round((params.breakHours || 0) * 60)) : 0;
  const netMinutes = Math.max(0, totalSpanMin - breakMin);
  const netWorkHours = Math.round((netMinutes / 60) * 100) / 100;

  const holidayCheck = isHolidayDate(params.dateStr, params.holidays, params.settings);
  const shiftH = Math.max(1, params.shiftHours || 8);

  let h10 = 0;
  let h15 = 0;
  let h30 = 0;

  if (holidayCheck.isHoliday) {
    h10 = Math.round(Math.min(netWorkHours, shiftH) * 100) / 100;
    h30 = Math.round(Math.max(0, netWorkHours - shiftH) * 100) / 100;
  } else {
    h15 = Math.round(Math.max(0, netWorkHours - shiftH) * 100) / 100;
  }

  return {
    clockInStr: formatMinutesToHHMM(inMin),
    clockOutStr: formatMinutesToHHMM(outMin),
    netWorkHours,
    h10,
    h15,
    h30,
    isHoliday: holidayCheck.isHoliday,
    isWeekend: holidayCheck.isWeekend,
    holiday: holidayCheck.holiday,
  };
}

export function parseNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const str = normalizeCellValue(val).replace(/[,฿\s]/g, '');
  if (!str) return 0;
  const n = Number(str);
  return Number.isFinite(n) ? n : 0;
}

export async function readExcelWorkbook(file: File): Promise<ParsedWorkbook> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheets: ParsedWorkbook['sheets'] = {};

  wb.SheetNames.forEach((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    if (matrix.length === 0) {
      sheets[sheetName] = { headers: [], rows: [] };
      return;
    }

    // Find the first row that looks like a header (at least 2 non-empty cells)
    let headerIdx = 0;
    for (let i = 0; i < Math.min(matrix.length, 6); i++) {
      const nonEmpty = (matrix[i] || []).filter((c) => normalizeCellValue(c) !== '');
      if (nonEmpty.length >= 2) {
        headerIdx = i;
        break;
      }
    }

    const rawHeaderRow = matrix[headerIdx] || [];
    const headers: string[] = rawHeaderRow.map((cell, idx) => {
      const label = normalizeCellValue(cell);
      return label || `Column ${idx + 1}`;
    });

    const rows: Record<string, unknown>[] = [];
    for (let r = headerIdx + 1; r < matrix.length; r++) {
      const rowArr = matrix[r] || [];
      const hasContent = rowArr.some((c) => normalizeCellValue(c) !== '');
      if (!hasContent) continue;
      const obj: Record<string, unknown> = {};
      headers.forEach((h, cIdx) => {
        obj[h] = rowArr[cIdx] ?? '';
      });
      rows.push(obj);
    }

    sheets[sheetName] = { headers, rows };
  });

  return {
    fileName: file.name,
    sheetNames: wb.SheetNames,
    sheets,
  };
}

export function findMatchingColumn(headers: string[], keywords: string[]): string {
  const lowerHeaders = headers.map((h) => ({ raw: h, norm: h.toLowerCase().trim() }));
  for (const kw of keywords) {
    const found = lowerHeaders.find((h) => h.norm === kw.toLowerCase());
    if (found) return found.raw;
  }
  for (const kw of keywords) {
    const found = lowerHeaders.find((h) => h.norm.includes(kw.toLowerCase()));
    if (found) return found.raw;
  }
  return '';
}

export function normalizeCellText(val: unknown): string {
  return normalizeCellValue(val);
}

export function parseEmployeeType(val: unknown): OTEmployeeType {
  const s = normalizeCellValue(val).toLowerCase();
  if (s.includes('daily') || s.includes('รายวัน') || s.includes('day')) {
    return 'daily';
  }
  return 'monthly';
}

export function parseShiftMode(val: unknown, fallback: OTShiftMode = '8h'): OTShiftMode {
  const s = normalizeCellValue(val).toLowerCase();
  if (!s) return fallback;
  if (s.includes('manual') || s.includes('กำหนดเอง')) return 'manual';
  if (s === '9' || s.includes('9h') || s.includes('9 ชม') || s.includes('9ชั่วโมง') || s.includes('9 hr')) {
    return '9h';
  }
  if (s === '8' || s.includes('8h') || s.includes('8 ชม') || s.includes('8ชั่วโมง') || s.includes('8 hr')) {
    return '8h';
  }
  return fallback;
}

export function parseRateType(val: unknown): '1.5' | '1.0' | '3.0' {
  const s = normalizeCellValue(val).toLowerCase();
  if (s.includes('3') || s.includes('3.0')) return '3.0';
  if (
    s.includes('1.0') ||
    s.includes('2.0') ||
    s === '1' ||
    s === '2' ||
    s.includes('วันหยุด') ||
    s.includes('holiday')
  ) {
    return '1.0';
  }
  return '1.5';
}

export function formatShiftModeLabel(mode: OTShiftMode | undefined, lang: Lang): string {
  if (mode === '9h') return lang === 'th' ? 'OT 9 ชม.' : 'OT 9 hrs';
  if (mode === 'manual') return lang === 'th' ? 'Manual (กำหนดเอง)' : 'Manual';
  return lang === 'th' ? 'OT 8 ชม.' : 'OT 8 hrs';
}

export function exportOTToExcel(
  records: OTRecord[],
  monthKey: string,
  monthLabel: string,
  lang: Lang,
  formulaSettings: OTFormulaSettings = DEFAULT_OT_FORMULA_SETTINGS
): void {
  const wb = XLSX.utils.book_new();

  const headers =
    lang === 'th'
      ? [
          'ลำดับ',
          'รหัสพนักงาน',
          'ชื่อ-นามสกุลพนักงาน',
          'แผนก / ตำแหน่ง',
          'ประจำเดือน',
          'ประเภทการจ้าง',
          'สูตรคำนวณ OT',
          'ฐานเงินเดือน/ค่าแรง (บาท)',
          'ค่าจ้างต่อชั่วโมง (บาท)',
          'OT วันปกติ (ชม.)',
          'ค่า OT วันปกติ (บาท)',
          'ทำงานวันหยุด (ชม.)',
          'ค่าวันหยุด (บาท)',
          'OT วันหยุด (ชม.)',
          'ค่า OT วันหยุด (บาท)',
          'ค่าเพิ่มเติม (บาท)',
          'รวมค่า OT สุทธิ (บาท)',
          'รวมเงินเดือน + OT (บาท)',
          'สถานะ',
          'หมายเหตุ',
        ]
      : [
          'No.',
          'Employee Code',
          'Employee Name',
          'Department',
          'Payroll Month',
          'Contract Type',
          'OT Formula',
          'Base Wage (THB)',
          'Hourly Rate (THB)',
          'Weekday OT (hrs)',
          'Weekday OT Pay (THB)',
          'Holiday Work (hrs)',
          'Holiday Pay (THB)',
          'Holiday OT (hrs)',
          'Holiday OT Pay (THB)',
          'Extra Allowance (THB)',
          'Total OT Pay (THB)',
          'Est. Total Payout (THB)',
          'Status',
          'Notes',
        ];

  let sumH15 = 0;
  let sumPay15 = 0;
  let sumH10 = 0;
  let sumPay10 = 0;
  let sumH30 = 0;
  let sumPay30 = 0;
  let sumExtra = 0;
  let sumTotalOt = 0;

  const dataRows = records.map((r, idx) => {
    const c = calculateOTNumbers(r, formulaSettings);
    sumH15 += r.hours15;
    sumPay15 += c.pay15;
    sumH10 += r.hours10;
    sumPay10 += c.pay10;
    sumH30 += r.hours30;
    sumPay30 += c.pay30;
    sumExtra += r.extraAllowance;
    sumTotalOt += c.totalOt;

    const estSalaryPlusOt =
      r.employeeType === 'monthly' ? r.baseSalary + c.totalOt : c.totalOt;

    return [
      idx + 1,
      r.employeeCode || '—',
      pickLocalized(lang, r.employeeName, r.employeeNameTh),
      pickLocalized(lang, r.department, r.departmentTh),
      r.month,
      r.employeeType === 'monthly'
        ? lang === 'th'
          ? 'รายเดือน'
          : 'Monthly'
        : lang === 'th'
        ? 'รายวัน'
        : 'Daily',
      formatShiftModeLabel(r.shiftMode, lang),
      Number(r.baseSalary.toFixed(2)),
      Number(c.hourlyRate.toFixed(2)),
      Number(r.hours15.toFixed(2)),
      Number(c.pay15.toFixed(2)),
      Number(r.hours10.toFixed(2)),
      Number(c.pay10.toFixed(2)),
      Number(r.hours30.toFixed(2)),
      Number(c.pay30.toFixed(2)),
      Number(r.extraAllowance.toFixed(2)),
      Number(c.totalOt.toFixed(2)),
      Number(estSalaryPlusOt.toFixed(2)),
      OT_APPROVAL_LABELS[r.status][lang],
      pickLocalized(lang, r.notes, r.notesTh, ''),
    ];
  });

  const totalRow = [
    '',
    '',
    lang === 'th'
      ? `รวมทั้งหมด (${records.length} รายการ)`
      : `Grand Total (${records.length} employees)`,
    '',
    monthLabel,
    '',
    '',
    '',
    '',
    Number(sumH15.toFixed(2)),
    Number(sumPay15.toFixed(2)),
    Number(sumH10.toFixed(2)),
    Number(sumPay10.toFixed(2)),
    Number(sumH30.toFixed(2)),
    Number(sumPay30.toFixed(2)),
    Number(sumExtra.toFixed(2)),
    Number(sumTotalOt.toFixed(2)),
    '',
    '',
    '',
  ];

  const aoa: (string | number)[][] = [
    [
      lang === 'th'
        ? `รายงานสรุปค่าล่วงเวลา (OT) ประจำเดือน — Kantana Holdings Co., Ltd.`
        : `Monthly Overtime (OT) Summary Report — Kantana Holdings Co., Ltd.`,
    ],
    [
      lang === 'th'
        ? `รอบเดือน: ${monthLabel} · จำนวน ${records.length} รายการ · ฐาน ${formulaSettings.daysPerMonth} วัน (8 ชม. / 9 ชม. / Manual)`
        : `Period: ${monthLabel} · ${records.length} records · Base ${formulaSettings.daysPerMonth} days (8h / 9h / Manual)`,
    ],
    [],
    headers,
    ...dataRows,
    totalRow,
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(aoa);
  wsSummary['!cols'] = [
    { wch: 7 },
    { wch: 14 },
    { wch: 28 },
    { wch: 22 },
    { wch: 13 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 15 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 30 },
  ];

  XLSX.utils.book_append_sheet(
    wb,
    wsSummary,
    lang === 'th' ? 'สรุปค่า OT' : 'OT Summary'
  );

  // Sheet 2: Daily Logs (if present)
  const logRows: (string | number)[][] = [];
  records.forEach((r) => {
    (r.dailyLogs || []).forEach((log) => {
      const timeSpan =
        log.clockIn && log.clockOut ? `${log.clockIn} - ${log.clockOut}` : '—';
      logRows.push([
        r.employeeCode || '—',
        pickLocalized(lang, r.employeeName, r.employeeNameTh),
        pickLocalized(lang, r.department, r.departmentTh),
        formatShiftModeLabel(r.shiftMode, lang),
        log.date,
        timeSpan,
        `${log.rateType}x`,
        log.hours,
        log.note || '',
      ]);
    });
  });

  if (logRows.length > 0) {
    const logHeaders =
      lang === 'th'
        ? [
            'รหัสพนักงาน',
            'ชื่อพนักงาน',
            'แผนก',
            'สูตร OT',
            'วันที่ทำ OT',
            'เวลาเข้า-ออก',
            'อัตราตัวคูณ',
            'จำนวนชั่วโมง OT',
            'รายละเอียด',
          ]
        : [
            'Emp Code',
            'Employee Name',
            'Department',
            'OT Formula',
            'Date',
            'Clock In - Out',
            'Rate',
            'OT Hours',
            'Notes',
          ];
    const wsLogs = XLSX.utils.aoa_to_sheet([logHeaders, ...logRows]);
    wsLogs['!cols'] = [
      { wch: 14 },
      { wch: 28 },
      { wch: 22 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 12 },
      { wch: 14 },
      { wch: 36 },
    ];
    XLSX.utils.book_append_sheet(
      wb,
      wsLogs,
      lang === 'th' ? 'บันทึกรายวัน' : 'Daily Logs'
    );
  }

  XLSX.writeFile(wb, `Kantana_OT_Summary_${monthKey}.xlsx`);
}

export function downloadOTTemplateExcel(lang: Lang): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Raw Time-Clock Logs (Clock In / Clock Out)
  const clockHeaders = [
    'วันที่',
    'รหัสพนักงาน',
    'ชื่อพนักงาน',
    'แผนก',
    'สูตร OT (8h/9h)',
    'เงินเดือน',
    'เวลาเข้างาน',
    'เวลาออกงาน',
    'รายละเอียดงาน',
  ];
  const clockSamples = [
    ['2026-12-03', 'KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที', '8h', 28000, '09:00', '20:30', 'ย้ายข้อมูลระบบเมล'],
    ['2026-12-06', 'KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที', '8h', 28000, '09:00', '20:00', 'Maintenance วันเสาร์ (วันหยุด + เกินกะ 3x)'],
    ['2026-12-09', 'KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที', '8h', 28000, '09:00', '21:00', 'ติดตั้งเครื่องพนักงานใหม่'],
    ['2026-12-10', 'KTN-201', 'นาย สมชาย ประเสริฐ (เอก)', 'ฝ่ายผลิตสตูดิโอ', '9h', 27000, '08:30', '20:30', 'ออกกองวันรัฐธรรมนูญ (กะ 9 ชม.)'],
    ['2026-12-11', 'KTN-305', 'นางสาว มินตรา แสงทอง (มิ้นท์)', 'Digital Production', '8h', 26000, '09:00', '20:00', 'ตัดต่อเทปรายการพิเศษ'],
  ];
  const wsClock = XLSX.utils.aoa_to_sheet([clockHeaders, ...clockSamples]);
  wsClock['!cols'] = [
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
    { wch: 20 },
    { wch: 15 },
    { wch: 14 },
    { wch: 13 },
    { wch: 13 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(
    wb,
    wsClock,
    lang === 'th' ? 'เวลาเข้า-ออกดิบ' : 'Time_Clock_Input'
  );

  // Sheet 2: Raw Daily OT Hour Logs
  const dailyHeaders = [
    'วันที่',
    'รหัสพนักงาน',
    'ชื่อพนักงาน',
    'แผนก',
    'สูตร OT (8h/9h)',
    'เงินเดือน',
    'อัตรา OT',
    'ชั่วโมง',
    'รายละเอียดงาน',
  ];
  const dailySamples = [
    ['2026-12-03', 'KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที', '8h', 28000, '1.5', 3.5, 'ย้ายข้อมูลระบบเมล'],
    ['2026-12-06', 'KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที', '8h', 28000, '1.0', 8, 'ออกปฏิบัติงานวันเสาร์'],
    ['2026-12-10', 'KTN-201', 'นาย สมชาย ประเสริฐ (เอก)', 'ฝ่ายผลิตสตูดิโอ', '9h', 27000, '1.0', 9, 'วันรัฐธรรมนูญ (กะ 9 ชม.)'],
  ];
  const ws2 = XLSX.utils.aoa_to_sheet([dailyHeaders, ...dailySamples]);
  ws2['!cols'] = [
    { wch: 14 },
    { wch: 14 },
    { wch: 26 },
    { wch: 20 },
    { wch: 15 },
    { wch: 14 },
    { wch: 12 },
    { wch: 10 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(
    wb,
    ws2,
    lang === 'th' ? 'ชั่วโมงOTรายวัน' : 'Daily_OT_Hours'
  );

  // Sheet 3: Summary format
  const summaryHeaders = [
    'รหัสพนักงาน',
    'ชื่อพนักงาน',
    'แผนก',
    'ประจำเดือน',
    'ประเภท',
    'สูตร OT (8h/9h)',
    'เงินเดือน',
    'OT 1.5x',
    'วันหยุด 1.0x',
    'OT 3.0x',
    'ค่าเดินทางเพิ่มเติม',
    'หมายเหตุ',
  ];
  const summarySamples = [
    ['KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที', '2026-12', 'รายเดือน', '8h', 28000, 10, 8, 2, 0, 'ดูแลระบบวันหยุด'],
    ['KTN-201', 'นาย สมชาย ประเสริฐ (เอก)', 'ฝ่ายผลิตสตูดิโอ', '2026-12', 'รายเดือน', '9h', 27000, 6.5, 9, 0, 300, 'กะงาน 9 ชม. ออกกอง'],
  ];
  const ws1 = XLSX.utils.aoa_to_sheet([summaryHeaders, ...summarySamples]);
  ws1['!cols'] = [
    { wch: 14 },
    { wch: 26 },
    { wch: 20 },
    { wch: 13 },
    { wch: 12 },
    { wch: 15 },
    { wch: 14 },
    { wch: 11 },
    { wch: 12 },
    { wch: 11 },
    { wch: 16 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(
    wb,
    ws1,
    lang === 'th' ? 'แบบสรุปรายคน' : 'Summary_Input'
  );

  XLSX.writeFile(wb, 'Kantana_OT_Raw_Template.xlsx');
}

export function exportApplicantsToExcel(applicants: Applicant[], lang: Lang): void {
  const wb = XLSX.utils.book_new();
  const headers =
    lang === 'th'
      ? [
          'ลำดับ',
          'ชื่อ-นามสกุลผู้สมัคร',
          'ชื่อเล่น',
          'ตำแหน่งที่สมัคร',
          'สถานะการสมัคร',
          'เบอร์โทรศัพท์',
          'อีเมล',
          'หมายเหตุเพิ่มเติม',
          'วันที่สมัคร',
          'อัปเดตล่าสุด',
        ]
      : [
          'No.',
          'Full Name',
          'Nickname',
          'Position Applied',
          'Status',
          'Phone',
          'Email',
          'Notes',
          'Applied Date',
          'Last Updated',
        ];

  const rows = applicants.map((a, idx) => [
    idx + 1,
    pickLocalized(lang, a.fullName, a.fullNameTh),
    pickLocalized(lang, a.nickname, a.nicknameTh),
    pickLocalized(lang, a.position, a.positionTh),
    APPLICANT_STATUS_LABELS[a.status][lang],
    a.phone,
    a.email,
    pickLocalized(lang, a.notes, a.notesTh, ''),
    a.appliedDate,
    a.lastUpdated,
  ]);

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = [
    { wch: 7 },
    { wch: 28 },
    { wch: 12 },
    { wch: 24 },
    { wch: 24 },
    { wch: 16 },
    { wch: 26 },
    { wch: 32 },
    { wch: 13 },
    { wch: 13 },
  ];
  XLSX.utils.book_append_sheet(
    wb,
    ws,
    lang === 'th' ? 'สถานะผู้สมัครงาน' : 'Applicants'
  );
  XLSX.writeFile(wb, 'Kantana_Recruitment_Status.xlsx');
}

export function downloadApplicantsTemplateExcel(lang: Lang): void {
  const wb = XLSX.utils.book_new();
  const headers = [
    'ชื่อ-นามสกุลผู้สมัคร',
    'ชื่อเล่น',
    'ตำแหน่งที่สมัคร',
    'สถานะการสมัคร',
    'เบอร์โทรศัพท์',
    'อีเมล',
    'หมายเหตุ',
    'วันที่สมัคร',
  ];
  const samples = [
    [
      'นางสาว พิมพ์ชนก วัฒนา',
      'พิม',
      'นักวิเคราะห์การเงิน',
      'นัดสัมภาษณ์แล้ว',
      '089-456-1122',
      'pimchanok@example.com',
      'สะดวกสัมภาษณ์ช่วงบ่ายวันอังคาร',
      '2026-12-10',
    ],
    [
      'นาย ธนากร ศรีสุข',
      'ท็อป',
      'ผู้ช่วยผู้กำกับฝ่ายผลิต',
      'คัดเลือกรอบแรกแล้ว',
      '086-778-9900',
      'thanakorn@example.com',
      'ส่งพอร์ตโฟลิโอเรียบร้อย',
      '2026-12-12',
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet([headers, ...samples]);
  ws['!cols'] = [
    { wch: 26 },
    { wch: 12 },
    { wch: 24 },
    { wch: 22 },
    { wch: 16 },
    { wch: 24 },
    { wch: 30 },
    { wch: 13 },
  ];
  XLSX.utils.book_append_sheet(
    wb,
    ws,
    lang === 'th' ? 'แบบฟอร์มนำเข้าผู้สมัคร' : 'Applicants_Template'
  );
  XLSX.writeFile(wb, 'Kantana_Recruitment_Template.xlsx');
}

export function matchApplicantStatus(raw: string): ApplicantStatus {
  const s = raw.trim().toLowerCase();
  if (!s) return 'Application Received';
  if (s.includes('ยืนยันการจ้าง') || s.includes('confirmed')) return 'Confirmed Employment';
  if (s.includes('รอการยืนยัน') || s.includes('awaiting')) return 'Awaiting Job Confirmation';
  if (s.includes('นัดสัมภาษณ์') || s.includes('interview')) return 'Interview Scheduled';
  if (s.includes('คัดเลือกรอบแรก') || s.includes('shortlist')) return 'Shortlisted';
  if (s.includes('พิจารณา') || s.includes('review')) return 'Under Review';
  if (s.includes('ไม่ผ่าน') || s.includes('not selected') || s.includes('reject'))
    return 'Not Selected';
  if (s.includes('สละสิทธิ์') || s.includes('withdrawn')) return 'Withdrawn';
  return 'Application Received';
}

export function exportTrainingAvailabilityToExcel(
  positions: InternshipPosition[],
  lang: Lang
): void {
  const wb = XLSX.utils.book_new();
  const headers =
    lang === 'th'
      ? [
          'ลำดับ',
          'ตำแหน่งฝึกงาน',
          'แผนก',
          'หัวหน้างานผู้ดูแล',
          'ผู้ฝึกงานปัจจุบัน',
          'วันเริ่มฝึก',
          'วันสิ้นสุดการฝึก',
          'ว่างตั้งแต่วันไหน',
          'จำนวนที่ว่าง',
          'สถานะความว่าง',
          'หมายเหตุ',
        ]
      : [
          'No.',
          'Position',
          'Department',
          'Supervisor',
          'Current Trainee',
          'Start Date',
          'End Date',
          'Vacant From',
          'Open Seats',
          'Availability Status',
          'Notes',
        ];

  const rows = positions.map((p, idx) => {
    const info = getPositionAvailabilityInfo(p);
    const statusText =
      info.category === 'vacant-now'
        ? lang === 'th'
          ? 'ว่างพร้อมรับทันที'
          : 'Vacant Now'
        : info.category === 'opening-soon'
        ? lang === 'th'
          ? 'กำลังจะว่าง (ภายใน 30 วัน)'
          : 'Opening Soon'
        : lang === 'th'
        ? 'กำลังฝึกงานอยู่'
        : 'Occupied';

    return [
      idx + 1,
      pickLocalized(lang, p.position, p.positionTh),
      pickLocalized(lang, p.department, p.departmentTh),
      pickLocalized(lang, p.supervisor, p.supervisorTh),
      pickLocalized(lang, p.currentTrainee, p.currentTraineeTh, lang === 'th' ? 'ว่าง' : 'Vacant'),
      p.startDate || '—',
      p.endDate || '—',
      p.availableFrom,
      `${p.openSlots}/${p.totalSlots}`,
      statusText,
      pickLocalized(lang, p.notes, p.notesTh, ''),
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = [
    { wch: 7 },
    { wch: 28 },
    { wch: 22 },
    { wch: 18 },
    { wch: 22 },
    { wch: 13 },
    { wch: 13 },
    { wch: 14 },
    { wch: 12 },
    { wch: 22 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(
    wb,
    ws,
    lang === 'th' ? 'ระยะเวลาฝึกและตำแหน่งว่าง' : 'Training_Availability'
  );
  XLSX.writeFile(wb, 'Kantana_Training_Availability.xlsx');
}

export interface KantanaWorkbookParseResult {
  fileName: string;
  sheetNames: string[];
  detectedSheets: {
    inputTime?: string;
    inputOtApproved?: string;
    manual?: string;
    dataTime?: string;
    holidays?: string;
    staff?: string;
    summaryPerson?: string;
    summaryDept?: string;
  };
  formulaSamples: Array<{
    sheet: string;
    cell: string;
    formula: string;
  }>;
  staff: Omit<OTEmployee, 'id'>[];
  holidays: Omit<OTHoliday, 'id'>[];
  attendance: Omit<OTRawAttendanceRecord, 'id'>[];
  approvedRequests: Omit<OTApprovedRequestRecord, 'id'>[];
  manualAdjustments: Omit<OTManualAdjustmentRecord, 'id'>[];
  validationIssues: {
    duplicateScans: Array<{ employeeCode: string; workDate: string; count: number }>;
    duplicateApproved: Array<{ employeeCode: string; workDate: string; count: number }>;
    unknownEmployeeCodes: string[];
    missingCheckOuts: Array<{ employeeCode: string; workDate: string }>;
  };
}

export function normalizeExcelDateToISO(val: unknown, fallback = '2026-10-01'): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    let yyyy = val.getFullYear();
    if (yyyy > 2400) yyyy -= 543;
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const dd = String(val.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  const raw = normalizeCellValue(val);
  if (!raw) return fallback;

  // Match YYYY-MM-DD or YYYY/MM/DD (handle BE year > 2400)
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    let yyyy = Number(isoMatch[1]);
    if (yyyy > 2400) yyyy -= 543;
    const mm = String(Number(isoMatch[2])).padStart(2, '0');
    const dd = String(Number(isoMatch[3])).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  // Match DD/MM/YYYY or DD-MM-YYYY (common in Thai Excel)
  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const dd = String(Number(dmyMatch[1])).padStart(2, '0');
    const mm = String(Number(dmyMatch[2])).padStart(2, '0');
    let yyyy = Number(dmyMatch[3]);
    if (yyyy > 2400) yyyy -= 543;
    return `${yyyy}-${mm}-${dd}`;
  }

  return fallback;
}

function normalizeTimeString(val: unknown): string {
  const mins = parseClockMinutes(val);
  if (mins === null) return '';
  return formatMinutesHHMM(mins);
}

function matchKantanaSheetName(sheetNames: string[], patterns: string[]): string | undefined {
  for (const p of patterns) {
    const exact = sheetNames.find((s) => s.trim().toLowerCase() === p.toLowerCase());
    if (exact) return exact;
  }
  for (const p of patterns) {
    const partial = sheetNames.find((s) => s.trim().toLowerCase().includes(p.toLowerCase()));
    if (partial) return partial;
  }
  return undefined;
}

function sheetToObjectsWithSmartHeader(ws: XLSX.WorkSheet): {
  headers: string[];
  rows: Record<string, unknown>[];
} {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  if (matrix.length === 0) return { headers: [], rows: [] };

  let headerIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 10); i++) {
    const nonEmpty = (matrix[i] || []).filter((c) => normalizeCellValue(c) !== '');
    if (nonEmpty.length >= 2) {
      headerIdx = i;
      break;
    }
  }
  const rawHeaderRow = matrix[headerIdx] || [];
  const headers: string[] = rawHeaderRow.map((cell, idx) => {
    const label = normalizeCellValue(cell);
    return label || `Column ${idx + 1}`;
  });
  const rows: Record<string, unknown>[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const rowArr = matrix[r] || [];
    if (!rowArr.some((c) => normalizeCellValue(c) !== '')) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, cIdx) => {
      obj[h] = rowArr[cIdx] ?? '';
    });
    rows.push(obj);
  }
  return { headers, rows };
}

export async function parseKantanaMultiSheetWorkbook(
  file: File,
  existingStaff: OTEmployee[]
): Promise<KantanaWorkbookParseResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true, cellFormula: true });
  const sheetNames = wb.SheetNames;

  const detectedSheets: KantanaWorkbookParseResult['detectedSheets'] = {
    inputTime: matchKantanaSheetName(sheetNames, ['INPUT TIME', 'เวลาเข้า-ออก', 'TIME_CLOCK', 'TIME']),
    inputOtApproved: matchKantanaSheetName(sheetNames, ['INPUT OT อนุมัติ', 'OT อนุมัติ', 'APPROVED OT']),
    manual: matchKantanaSheetName(sheetNames, ['Manual', 'MANUAL']),
    dataTime: matchKantanaSheetName(sheetNames, ['คำนวณโอที DATA TIME', 'DATA TIME']),
    holidays: matchKantanaSheetName(sheetNames, ['2. INPUT HOLIDAY', 'INPUT HOLIDAY', 'HOLIDAY']),
    staff: matchKantanaSheetName(sheetNames, ['STAFF', 'EMPLOYEE', 'พนักงาน']),
    summaryPerson: matchKantanaSheetName(sheetNames, ['สรุปโอทีรายคนรายเดือน', 'สรุปค่า OT']),
    summaryDept: matchKantanaSheetName(sheetNames, ['Summary OT', 'SUMMARY']),
  };

  // Capture representative Excel formulas (up to 15) for HR auditing
  const formulaSamples: KantanaWorkbookParseResult['formulaSamples'] = [];
  const sheetsToInspectFormulas = [
    detectedSheets.dataTime,
    detectedSheets.summaryPerson,
    detectedSheets.summaryDept,
    detectedSheets.manual,
  ].filter(Boolean) as string[];

  sheetsToInspectFormulas.forEach((sName) => {
    const ws = wb.Sheets[sName];
    if (!ws) return;
    const keys = Object.keys(ws).filter((k) => !k.startsWith('!'));
    for (const k of keys) {
      const cell = ws[k] as XLSX.CellObject | undefined;
      if (cell && cell.f) {
        formulaSamples.push({ sheet: sName, cell: k, formula: `=${cell.f}` });
        if (formulaSamples.length >= 16) break;
      }
    }
  });

  const today = new Date().toISOString().slice(0, 10);

  // 1. Parse STAFF
  const staff: Omit<OTEmployee, 'id'>[] = [];
  if (detectedSheets.staff) {
    const { headers, rows } = sheetToObjectsWithSmartHeader(wb.Sheets[detectedSheets.staff]);
    const colCode = findMatchingColumn(headers, ['รหัสพนักงาน', 'รหัส', 'emp code', 'code', 'id']);
    const colName = findMatchingColumn(headers, ['ชื่อ-สกุล', 'ชื่อพนักงาน', 'ชื่อ', 'name']);
    const colPos = findMatchingColumn(headers, ['ตำแหน่ง', 'position', 'role']);
    const colDept = findMatchingColumn(headers, ['แผนก', 'ฝ่าย', 'department', 'dept']);
    const colCompany = findMatchingColumn(headers, ['บริษัทในเครือ', 'บริษัท', 'company', 'affiliate']);
    const colSalary = findMatchingColumn(headers, ['เงินเดือน', 'ฐานเงินเดือน', 'salary', 'wage']);
    const colType = findMatchingColumn(headers, ['ประเภท', 'type']);
    const colShift = findMatchingColumn(headers, ['กะ', 'ชั่วโมง', 'shift']);

    rows.forEach((r) => {
      const code = colCode ? normalizeCellValue(r[colCode]) : '';
      const name = colName ? normalizeCellValue(r[colName]) : '';
      if (!code && !name) return;
      const dept = (colDept ? normalizeCellValue(r[colDept]) : '') || 'ฝ่ายปฏิบัติการ';
      const pos = (colPos ? normalizeCellValue(r[colPos]) : '') || 'พนักงาน';
      const companyRaw = colCompany ? normalizeCellValue(r[colCompany]).toUpperCase() : '';
      const salary = colSalary ? Math.max(0, parseNumber(r[colSalary])) : 25000;
      const empType = colType ? parseEmployeeType(r[colType]) : 'monthly';
      const shiftRaw = colShift
        ? parseShiftMode(r[colShift], companyRaw.includes('KHO') ? '9h' : '8h')
        : companyRaw.includes('KHO')
        ? '9h'
        : '8h';
      const resolvedShift: '8h' | '9h' = shiftRaw === '9h' ? '9h' : '8h';
      const affiliateCompany =
        companyRaw || (resolvedShift === '9h' ? 'KHO' : 'KPOST');
      staff.push({
        employeeCode: code || `KTN-${staff.length + 101}`,
        employeeName: name || code,
        employeeNameTh: name || code,
        position: pos,
        positionTh: pos,
        department: dept,
        departmentTh: dept,
        affiliateCompany,
        employeeType: empType,
        baseSalary: salary,
        defaultShiftMode: resolvedShift,
      });
    });
  }

  // 2. Parse 2. INPUT HOLIDAY
  const holidays: Omit<OTHoliday, 'id'>[] = [];
  if (detectedSheets.holidays) {
    const { headers, rows } = sheetToObjectsWithSmartHeader(wb.Sheets[detectedSheets.holidays]);
    const colDate = findMatchingColumn(headers, ['วันที่', 'วันหยุด', 'date']);
    const colName = findMatchingColumn(headers, ['ชื่อวันหยุด', 'รายละเอียด', 'holiday', 'name']);
    rows.forEach((r) => {
      if (!colDate) return;
      const iso = normalizeExcelDateToISO(r[colDate], '');
      if (!iso) return;
      const name = (colName ? normalizeCellValue(r[colName]) : '') || 'วันหยุดบริษัท';
      holidays.push({ date: iso, name, nameTh: name });
    });
  }

  // 3. Parse INPUT TIME
  const attendance: Omit<OTRawAttendanceRecord, 'id'>[] = [];
  if (detectedSheets.inputTime) {
    const { headers, rows } = sheetToObjectsWithSmartHeader(wb.Sheets[detectedSheets.inputTime]);
    const colCode = findMatchingColumn(headers, ['รหัสพนักงาน', 'รหัส', 'emp code', 'code']);
    const colName = findMatchingColumn(headers, ['ชื่อพนักงาน', 'ชื่อ-สกุล', 'ชื่อ', 'name']);
    const colDept = findMatchingColumn(headers, ['แผนก', 'department', 'dept']);
    const colDate = findMatchingColumn(headers, ['วันที่ทำงาน', 'วันที่', 'date']);
    const colIn = findMatchingColumn(headers, ['เวลาเข้า', 'เข้างาน', 'check-in', 'check in', 'in']);
    const colOut = findMatchingColumn(headers, ['เวลาออก', 'ออกงาน', 'check-out', 'check out', 'out']);
    const colSource = findMatchingColumn(headers, ['เครื่องสแกน', 'แหล่งข้อมูล', 'source']);

    rows.forEach((r) => {
      const code = colCode ? normalizeCellValue(r[colCode]) : '';
      const name = colName ? normalizeCellValue(r[colName]) : '';
      const workDate = colDate ? normalizeExcelDateToISO(r[colDate], '') : '';
      if ((!code && !name) || !workDate) return;
      attendance.push({
        employeeCode: code || name,
        employeeNameRaw: name || code,
        departmentRaw: colDept ? normalizeCellValue(r[colDept]) : undefined,
        workDate,
        rawCheckIn: colIn ? normalizeTimeString(r[colIn]) : '',
        rawCheckOut: colOut ? normalizeTimeString(r[colOut]) : '',
        scanSource: colSource ? normalizeCellValue(r[colSource]) : 'Excel INPUT TIME',
        importedAt: today,
      });
    });
  }

  // 4. Parse INPUT OT อนุมัติ
  const approvedRequests: Omit<OTApprovedRequestRecord, 'id'>[] = [];
  if (detectedSheets.inputOtApproved) {
    const { headers, rows } = sheetToObjectsWithSmartHeader(
      wb.Sheets[detectedSheets.inputOtApproved]
    );
    const colDate = findMatchingColumn(headers, ['วันที่ทำ OT', 'วันที่', 'date']);
    const colCode = findMatchingColumn(headers, ['รหัสพนักงาน', 'รหัส', 'emp code', 'code']);
    const colName = findMatchingColumn(headers, ['ชื่อพนักงาน', 'ชื่อ', 'name']);
    const colDept = findMatchingColumn(headers, ['แผนก', 'department', 'dept']);
    const colProj = findMatchingColumn(headers, ['โปรเจกต์', 'ชื่องาน', 'project', 'task']);
    const colSo = findMatchingColumn(headers, ['sale order', 'so', 'เลขที่']);
    const colStart = findMatchingColumn(headers, ['เวลาเริ่มต้น', 'เริ่ม', 'start']);
    const colEnd = findMatchingColumn(headers, ['เวลาสิ้นสุด', 'สิ้นสุด', 'end']);
    const colHrs = findMatchingColumn(headers, ['ชั่วโมง', 'อนุมัติ', 'hours']);
    const colStatus = findMatchingColumn(headers, ['สถานะ', 'status']);

    rows.forEach((r) => {
      const workDate = colDate ? normalizeExcelDateToISO(r[colDate], '') : '';
      const code = colCode ? normalizeCellValue(r[colCode]) : '';
      const name = colName ? normalizeCellValue(r[colName]) : '';
      if (!workDate || (!code && !name)) return;
      const startTime = colStart ? normalizeTimeString(r[colStart]) : '';
      const endTime = colEnd ? normalizeTimeString(r[colEnd]) : '';
      let approvedMinutes = colHrs ? Math.round(parseNumber(r[colHrs]) * 60) : 0;
      if (startTime && endTime) {
        const sMin = parseClockMinutes(startTime);
        const eMin = parseClockMinutes(endTime);
        if (sMin !== null && eMin !== null) {
          approvedMinutes = calcIntervalMinutes(sMin, eMin).durationMinutes;
        }
      }
      const stRaw = colStatus ? normalizeCellValue(r[colStatus]).toLowerCase() : '';
      const approvalStatus: OTApprovedRequestRecord['approvalStatus'] =
        stRaw.includes('reject') || stRaw.includes('ไม่อนุมัติ')
          ? 'Rejected'
          : stRaw.includes('pending') || stRaw.includes('รอ')
          ? 'Pending'
          : 'Approved';

      approvedRequests.push({
        workDate,
        employeeCode: code || name,
        employeeNameRaw: name || code,
        departmentRaw: colDept ? normalizeCellValue(r[colDept]) : undefined,
        projectTitle: (colProj ? normalizeCellValue(r[colProj]) : '') || 'งาน OT ตามคำขอ',
        saleOrder: (colSo ? normalizeCellValue(r[colSo]) : '') || '—',
        startTime: startTime || '18:00',
        endTime: endTime || '20:00',
        approvedMinutes: Math.max(0, approvedMinutes),
        approvalStatus,
        importedAt: today,
      });
    });
  }

  // 5. Parse Manual
  const manualAdjustments: Omit<OTManualAdjustmentRecord, 'id'>[] = [];
  if (detectedSheets.manual) {
    const { headers, rows } = sheetToObjectsWithSmartHeader(wb.Sheets[detectedSheets.manual]);
    const colCode = findMatchingColumn(headers, ['รหัสพนักงาน', 'รหัส', 'code']);
    const colDate = findMatchingColumn(headers, ['วันที่', 'date']);
    const colIn = findMatchingColumn(headers, ['เวลาเข้า', 'เข้า', 'in']);
    const colOut = findMatchingColumn(headers, ['เวลาออก', 'ออก', 'out']);
    const colReason = findMatchingColumn(headers, ['เหตุผล', 'หมายเหตุ', 'reason', 'note']);
    const colEditor = findMatchingColumn(headers, ['ผู้แก้ไข', 'editor', 'by']);

    rows.forEach((r) => {
      const code = colCode ? normalizeCellValue(r[colCode]) : '';
      const workDate = colDate ? normalizeExcelDateToISO(r[colDate], '') : '';
      if (!code || !workDate) return;
      manualAdjustments.push({
        employeeCode: code,
        workDate,
        reasonCategory: 'special_other' as OTAdjustmentReasonCategory,
        reasonText:
          (colReason ? normalizeCellValue(r[colReason]) : '') || 'นำเข้าจากชีท Manual',
        adjustedCheckIn: colIn ? normalizeTimeString(r[colIn]) || undefined : undefined,
        adjustedCheckOut: colOut ? normalizeTimeString(r[colOut]) || undefined : undefined,
        adjustedBy: (colEditor ? normalizeCellValue(r[colEditor]) : '') || 'HR Import',
        adjustedAt: new Date().toISOString(),
        active: true,
      });
    });
  }

  // Validation Checks
  const scanCounts = new Map<string, number>();
  const missingCheckOuts: Array<{ employeeCode: string; workDate: string }> = [];
  attendance.forEach((a) => {
    const k = `${a.employeeCode.toLowerCase()}__${a.workDate}`;
    scanCounts.set(k, (scanCounts.get(k) || 0) + 1);
    if (!a.rawCheckOut) {
      missingCheckOuts.push({ employeeCode: a.employeeCode, workDate: a.workDate });
    }
  });
  const duplicateScans: Array<{ employeeCode: string; workDate: string; count: number }> = [];
  scanCounts.forEach((count, key) => {
    if (count > 1) {
      const [employeeCode, workDate] = key.split('__');
      duplicateScans.push({ employeeCode: employeeCode.toUpperCase(), workDate, count });
    }
  });

  const appCounts = new Map<string, number>();
  approvedRequests.forEach((r) => {
    const k = `${r.employeeCode.toLowerCase()}__${r.workDate}`;
    appCounts.set(k, (appCounts.get(k) || 0) + 1);
  });
  const duplicateApproved: Array<{ employeeCode: string; workDate: string; count: number }> = [];
  appCounts.forEach((count, key) => {
    if (count > 1) {
      const [employeeCode, workDate] = key.split('__');
      duplicateApproved.push({ employeeCode: employeeCode.toUpperCase(), workDate, count });
    }
  });

  const knownCodes = new Set([
    ...existingStaff.map((s) => s.employeeCode.toLowerCase()),
    ...staff.map((s) => s.employeeCode.toLowerCase()),
  ]);
  const unknownSet = new Set<string>();
  attendance.forEach((a) => {
    if (a.employeeCode && !knownCodes.has(a.employeeCode.toLowerCase())) {
      unknownSet.add(a.employeeCode);
    }
  });
  approvedRequests.forEach((r) => {
    if (r.employeeCode && !knownCodes.has(r.employeeCode.toLowerCase())) {
      unknownSet.add(r.employeeCode);
    }
  });

  return {
    fileName: file.name,
    sheetNames,
    detectedSheets,
    formulaSamples,
    staff,
    holidays,
    attendance,
    approvedRequests,
    manualAdjustments,
    validationIssues: {
      duplicateScans,
      duplicateApproved,
      unknownEmployeeCodes: Array.from(unknownSet),
      missingCheckOuts,
    },
  };
}

export function downloadKantana8SheetTemplateExcel(): void {
  const wb = XLSX.utils.book_new();

  // 1. INPUT TIME
  const wsInputTime = XLSX.utils.aoa_to_sheet([
    ['รหัสพนักงาน', 'ชื่อพนักงาน', 'แผนก', 'วันที่ทำงาน', 'เวลาเข้า', 'เวลาออก', 'เครื่องสแกน'],
    ['KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที (IT Support)', '2026-10-08', '09:00', '21:30', 'ชั้น 4'],
    ['KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที (IT Support)', '2026-10-11', '09:00', '20:00', 'ชั้น 4'],
    ['KTN-102', 'นางสาว พิมพ์ชนก วงศ์สุวรรณ (เมย์)', 'ธุรการสำนักงานใหญ่', '2026-10-14', '09:00', '', 'ชั้น 1'],
    ['KTN-201', 'นาย สมชาย ประเสริฐ (เอก)', 'ฝ่ายผลิตสตูดิโอ', '2026-10-18', '18:00', '04:00', 'สตูดิโอ 1'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsInputTime, 'INPUT TIME');

  // 2. INPUT OT อนุมัติ
  const wsApproved = XLSX.utils.aoa_to_sheet([
    ['วันที่ทำ OT', 'รหัสพนักงาน', 'ชื่อพนักงาน', 'แผนก', 'โปรเจกต์/ชื่องาน', 'Sale Order', 'เวลาเริ่มต้น', 'เวลาสิ้นสุด', 'ชั่วโมง OT ที่อนุมัติ', 'สถานะการอนุมัติ'],
    ['2026-10-08', 'KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที (IT Support)', 'ย้ายระบบเซิร์ฟเวอร์อีเมล', 'SO-2610-0014', '18:00', '21:30', 3.5, 'Approved'],
    ['2026-10-11', 'KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'ฝ่ายไอที (IT Support)', 'บำรุงรักษา Network Switch', 'SO-2610-0021', '09:00', '20:00', 11, 'Approved'],
    ['2026-10-18', 'KTN-201', 'นาย สมชาย ประเสริฐ (เอก)', 'ฝ่ายผลิตสตูดิโอ', 'ติดตั้งไฟฉากข้ามคืน', 'SO-2610-0050', '18:00', '04:00', 10, 'Approved'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsApproved, 'INPUT OT อนุมัติ');

  // 3. Manual
  const wsManual = XLSX.utils.aoa_to_sheet([
    ['รหัสพนักงาน', 'วันที่', 'เวลาเข้า', 'เวลาออก', 'เหตุผลในการแก้ไข', 'ผู้แก้ไข'],
    ['KTN-102', '2026-10-14', '09:00', '20:00', 'พนักงานลืมสแกนออก หัวหน้างานรับรองเวลาออก 20:00 น.', 'พิมพ์พลอย ส.'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsManual, 'Manual');

  // 4. คำนวณโอที DATA TIME
  const wsDataTime = XLSX.utils.aoa_to_sheet([
    ['คำอธิบายโครงสร้าง', 'ชั่วโมงปกติ K2 = 8 ชม. (วันอาทิตย์/วันหยุด = 0 ชม.)', 'คอลัมน์ AB = MIN(OT สแกน, OT อนุมัติ)', 'AF-AH / AK-AM แยก 1x, 1.5x, 3x'],
    ['รหัสพนักงาน', 'วันที่', 'เวลาเข้า', 'เวลาออก', 'นาทีจริง', 'ชั่วโมงปกติ (K2)', 'OT สแกน (ชม.)', 'OT อนุมัติ (ชม.)', 'OT เบิกได้ AB (ชม.)'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsDataTime, 'คำนวณโอที DATA TIME');

  // 5. 2. INPUT HOLIDAY
  const wsHolidays = XLSX.utils.aoa_to_sheet([
    ['วันที่', 'ชื่อวันหยุดประจำปี'],
    ['2026-10-13', 'วันนวมินทรมหาราช'],
    ['2026-10-23', 'วันปิยมหาราช'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsHolidays, '2. INPUT HOLIDAY');

  // 6. STAFF
  const wsStaff = XLSX.utils.aoa_to_sheet([
    ['รหัสพนักงาน', 'ชื่อ-สกุล', 'ตำแหน่ง', 'แผนก', 'เงินเดือน', 'ประเภท', 'กะ (ชม.)'],
    ['KTN-101', 'นาย กฤต ธนสมบัติ (บีม)', 'เจ้าหน้าที่ไอทีอาวุโส', 'ฝ่ายไอที (IT Support)', 28000, 'รายเดือน', '8h'],
    ['KTN-102', 'นางสาว พิมพ์ชนก วงศ์สุวรรณ (เมย์)', 'เจ้าหน้าที่ประสานงานธุรการ', 'ธุรการสำนักงานใหญ่', 22000, 'รายเดือน', '8h'],
    ['KTN-201', 'นาย สมชาย ประเสริฐ (เอก)', 'ช่างเทคนิคแสงสตูดิโอ', 'ฝ่ายผลิตสตูดิโอ', 27000, 'รายเดือน', '9h'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsStaff, 'STAFF');

  // 7. สรุปโอทีรายคนรายเดือน
  const wsSumEmp = XLSX.utils.aoa_to_sheet([
    ['หมายเหตุ: ไฟล์สรุปนี้คำนวณอัตโนมัติในระบบเว็บ HR KANTANA Trainee'],
    ['รหัสพนักงาน', 'ชื่อพนักงาน', 'แผนก', 'เงินเดือน', 'OT 1x (ชม.)', 'OT 1.5x (ชม.)', 'OT 3x (ชม.)', 'รวมเงิน OT (บาท)'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsSumEmp, 'สรุปโอทีรายคนรายเดือน');

  // 8. Summary OT
  const wsSumDept = XLSX.utils.aoa_to_sheet([
    ['แผนก', 'จำนวนพนักงานที่มี OT', 'OT 1x (ชม.)', 'OT 1.5x (ชม.)', 'OT 3x (ชม.)', 'จำนวนเงิน OT รวม (บาท)'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsSumDept, 'Summary OT');

  XLSX.writeFile(wb, 'Kantana_OT_8Sheets_Template.xlsx');
}

export function exportFullOTMonthlyReportExcel(params: {
  month: string;
  employeeSummaries: OTMonthlyEmployeeSummary[];
  departmentSummaries: OTDepartmentSummary[];
  dailyRows: OTDailyCalculationRow[];
  approvedRequests: OTApprovedRequestRecord[];
  manualAdjustments: OTManualAdjustmentRecord[];
  auditLogs: OTAuditLogEntry[];
  holidays: OTHoliday[];
  settings: OTFormulaSettings;
}): void {
  const {
    month,
    employeeSummaries,
    departmentSummaries,
    dailyRows,
    approvedRequests,
    manualAdjustments,
    auditLogs,
    holidays,
    settings,
  } = params;

  const wb = XLSX.utils.book_new();
  const wageDivisorH = settings.wageDivisorHours ?? 7;

  // Sheet 1: สรุปโอทีรายคนรายเดือน
  const empHeaders = [
    'รหัสพนักงาน',
    'ชื่อพนักงาน',
    'ตำแหน่ง',
    'แผนก',
    'เงินเดือน (บาท)',
    `อัตรา/นาที (÷${settings.daysPerMonth}÷${wageDivisorH}÷60)`,
    'OT 1 เท่า (ชม.)',
    'จำนวนเงิน OT 1 เท่า (บาท)',
    'OT 1.5 เท่า (ชม.)',
    'จำนวนเงิน OT 1.5 เท่า (บาท)',
    'OT 3 เท่า (ชม.)',
    'จำนวนเงิน OT 3 เท่า (บาท)',
    'จำนวนเงิน OT รวม (บาท)',
    'จำนวนวันที่มี OT',
    'สถานะ',
  ];
  const empRows = employeeSummaries.map((e) => [
    e.employeeCode,
    e.employeeName,
    e.position,
    e.department,
    Number(e.baseSalary.toFixed(2)),
    Number(e.ratePerMinute.toFixed(4)),
    Number((e.ot1xMinutes / 60).toFixed(2)),
    Number(e.pay1x.toFixed(2)),
    Number((e.ot15xMinutes / 60).toFixed(2)),
    Number(e.pay15x.toFixed(2)),
    Number((e.ot3xMinutes / 60).toFixed(2)),
    Number(e.pay3x.toFixed(2)),
    Number(e.totalPay.toFixed(2)),
    e.otDaysCount,
    e.status,
  ]);
  const wsEmp = XLSX.utils.aoa_to_sheet([
    [`สรุปโอทีรายคนรายเดือน — รอบเดือน ${month} (ตัวหาร: ÷${settings.daysPerMonth} วัน ÷${wageDivisorH} ชม. ÷60 น.)`],
    empHeaders,
    ...empRows,
  ]);
  wsEmp['!cols'] = [
    { wch: 13 },
    { wch: 26 },
    { wch: 22 },
    { wch: 22 },
    { wch: 15 },
    { wch: 20 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsEmp, 'สรุปโอทีรายคนรายเดือน');

  // Sheet 2: Summary OT (ตามแผนก)
  const deptHeaders = [
    'ชื่อแผนก',
    'พนักงานทั้งหมด (คน)',
    'พนักงานที่มี OT (คน)',
    'OT 1 เท่า (ชม.)',
    'OT 1.5 เท่า (ชม.)',
    'OT 3 เท่า (ชม.)',
    'รวมชั่วโมง OT (ชม.)',
    'จำนวนเงิน OT รวมของแผนก (บาท)',
  ];
  const deptRows = departmentSummaries.map((d) => [
    d.department,
    d.totalStaffCount,
    d.staffWithOtCount,
    Number((d.ot1xMinutes / 60).toFixed(2)),
    Number((d.ot15xMinutes / 60).toFixed(2)),
    Number((d.ot3xMinutes / 60).toFixed(2)),
    Number((d.totalOtMinutes / 60).toFixed(2)),
    Number(d.totalPay.toFixed(2)),
  ]);
  const wsDept = XLSX.utils.aoa_to_sheet([deptHeaders, ...deptRows]);
  wsDept['!cols'] = [
    { wch: 26 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDept, 'Summary OT');

  // Sheet 3: คำนวณโอที DATA TIME
  const dtHeaders = [
    'รหัสพนักงาน',
    'ชื่อพนักงาน',
    'แผนก',
    'วันที่ทำงาน',
    'ประเภทวัน',
    'เวลาเข้า (สแกน/แก้)',
    'เวลาออก (สแกน/แก้)',
    'ข้ามวัน',
    'นาทีทำงานจริง',
    'ชม.จริง',
    'ชม.ปกติ (K2)',
    'OT สแกน (ชม.)',
    'OT อนุมัติ (ชม.)',
    'OT เบิกได้ AB (ชม.)',
    'OT 1x (ชม.)',
    'OT 1.5x (ชม.)',
    'OT 3x (ชม.)',
    'รวมเป็นเงิน (บาท)',
    'สถานะ/ความผิดปกติ',
  ];
  const dtRows = dailyRows.map((r) => [
    r.employeeCode,
    r.employeeName,
    r.department,
    r.workDate,
    r.dayType === 'Holiday'
      ? `วันหยุด (${r.holidayName || ''})`
      : r.dayType === 'Sunday'
      ? 'วันอาทิตย์'
      : 'วันทำงานปกติ',
    r.effectiveCheckIn || '—',
    r.effectiveCheckOut || '—',
    r.isOvernight ? 'ใช่' : 'ไม่ใช่',
    r.actualMinutes,
    Number((r.actualMinutes / 60).toFixed(2)),
    Number((r.normalWorkMinutes / 60).toFixed(2)),
    Number((r.scanOtMinutes / 60).toFixed(2)),
    Number((r.approvedOtMinutes / 60).toFixed(2)),
    Number((r.claimableOtMinutes / 60).toFixed(2)),
    Number((r.ot1xMinutes / 60).toFixed(2)),
    Number((r.ot15xMinutes / 60).toFixed(2)),
    Number((r.ot3xMinutes / 60).toFixed(2)),
    Number(r.totalPay.toFixed(2)),
    r.anomalies.length ? r.anomalies.join(', ') : r.hasManualAdjustment ? 'Manual Adjusted' : 'ปกติ',
  ]);
  const wsDT = XLSX.utils.aoa_to_sheet([dtHeaders, ...dtRows]);
  XLSX.utils.book_append_sheet(wb, wsDT, 'คำนวณโอที DATA TIME');

  // Sheet 4: INPUT OT อนุมัติ
  const appHeaders = [
    'วันที่ทำ OT',
    'รหัสพนักงาน',
    'ชื่อพนักงาน',
    'โปรเจกต์/ชื่องาน',
    'Sale Order',
    'เวลาเริ่มต้น',
    'เวลาสิ้นสุด',
    'ชั่วโมงอนุมัติ',
    'สถานะ',
  ];
  const appRows = approvedRequests
    .filter((r) => month === 'ALL' || r.workDate.startsWith(month))
    .map((r) => [
      r.workDate,
      r.employeeCode,
      r.employeeNameRaw,
      r.projectTitle,
      r.saleOrder,
      r.startTime,
      r.endTime,
      Number((r.approvedMinutes / 60).toFixed(2)),
      r.approvalStatus,
    ]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([appHeaders, ...appRows]), 'INPUT OT อนุมัติ');

  // Sheet 5: Manual & Audit Log
  const manHeaders = ['วันที่เวลา', 'ผู้ดำเนินการ', 'ประเภท', 'เป้าหมาย', 'ค่าเดิม', 'ค่าใหม่', 'เหตุผล'];
  const manRows = auditLogs.map((l) => [
    l.timestamp,
    l.actor,
    l.actionType,
    l.targetRef,
    l.previousValue,
    l.newValue,
    l.reason,
  ]);
  if (manualAdjustments.length > 0 && manRows.length === 0) {
    manualAdjustments.forEach((m) =>
      manRows.push([
        m.adjustedAt,
        m.adjustedBy,
        'MANUAL_ADJUST',
        `${m.employeeCode} · ${m.workDate}`,
        'Raw Excel',
        `${m.adjustedCheckIn || '-'} - ${m.adjustedCheckOut || '-'}`,
        m.reasonText,
      ])
    );
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([manHeaders, ...manRows]), 'Manual_Audit_Log');

  // Sheet 6: 2. INPUT HOLIDAY
  const holHeaders = ['วันที่', 'ชื่อวันหยุด'];
  const holRows = holidays.map((h) => [h.date, h.nameTh || h.name]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([holHeaders, ...holRows]), '2. INPUT HOLIDAY');

  XLSX.writeFile(wb, `Kantana_OT_Monthly_Report_${month}.xlsx`);
}

