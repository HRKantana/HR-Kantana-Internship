import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calculator,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Layers,
  Lock,
  ShieldCheck,
  Unlock,
  Users,
  Wallet,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { OTApprovedReviewPanel } from '../components/ot/OTApprovedReviewPanel';
import { OTAttendanceReviewPanel } from '../components/ot/OTAttendanceReviewPanel';
import { OTCalculationPanel } from '../components/ot/OTCalculationPanel';
import { OTImportPanel } from '../components/ot/OTImportPanel';
import { OTManualModal } from '../components/ot/OTManualModal';
import { OTQuickCalculatorModal } from '../components/ot/OTQuickCalculatorModal';
import { OTSummaryPanel } from '../components/ot/OTSummaryPanel';
import { useApp } from '../context/AppContext';
import {
  INITIAL_OT_APPROVED_REQUESTS,
  INITIAL_OT_MANUAL_ADJUSTMENTS,
  INITIAL_OT_PERIOD_STATES,
  INITIAL_OT_RAW_ATTENDANCE,
} from '../data/otSeedData';
import {
  DEFAULT_OT_FORMULA_SETTINGS,
  INITIAL_OT_EMPLOYEES,
  INITIAL_OT_HOLIDAYS,
} from '../data/seedData';
import {
  OTAdjustmentReasonCategory,
  OTApprovedRequestRecord,
  OTDailyCalculationRow,
  OTEmployee,
  OTEmployeeType,
  OTFormulaSettings,
  OTHoliday,
  OTManualAdjustmentRecord,
  OTPeriodState,
  OTPeriodWorkflowStatus,
} from '../types';
import {
  KantanaWorkbookParseResult,
  exportFullOTMonthlyReportExcel,
} from '../utils/excelUtils';
import {
  WORKFLOW_STATUS_META,
  computeMonthlyOTLedger,
  minutesToHours,
} from '../utils/otEngine';

type OTWorkspacePart = 'import' | 'attendance' | 'approved' | 'calculation' | 'summary';

const WORKFLOW_STAGES: OTPeriodWorkflowStatus[] = [
  'Imported',
  'Pending Review',
  'Needs Correction',
  'Calculated',
  'Pending Approval',
  'Approved',
  'Locked',
];

function formatMoney(v: number): string {
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const THAI_MONTH_NAMES = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

function formatMonthThai(ym: string): string {
  if (ym === 'ALL') return 'ทุกเดือนทุกปี';
  if (/^\d{4}$/.test(ym)) {
    return `รวมทั้งปี พ.ศ. ${Number(ym) + 543} (${ym})`;
  }
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [yStr, mStr] = ym.split('-');
  const yearBe = Number(yStr) + 543;
  const mIdx = Number(mStr) - 1;
  return `${THAI_MONTH_NAMES[mIdx] || mStr} ${yearBe}`;
}

export const OTCalculatorPage: React.FC = () => {
  const {
    displayUserName,
    otEmployees,
    setOtEmployees,
    otFormulaSettings,
    setOtFormulaSettings,
    otHolidays,
    setOtHolidays,
    otAttendanceRecords,
    setOtAttendanceRecords,
    otApprovedRequests,
    setOtApprovedRequests,
    otManualAdjustments,
    setOtManualAdjustments,
    otAuditLogs,
    otPeriodStates,
    setOtPeriodStates,
    appendOtAuditLog,
    showToast,
  } = useApp();

  const [activePart, setActivePart] = useState<OTWorkspacePart>('summary');
  const [selectedMonth, setSelectedMonth] = useState<string>('2026-10');
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>('ALL');
  const [activeShiftBasis, setActiveShiftBasis] = useState<'8h' | '9h'>('8h');
  const [showStatusGuide, setShowStatusGuide] = useState<boolean>(false);
  const [showSheetInfo, setShowSheetInfo] = useState<boolean>(false);

  // Manual Adjustment Modal
  const [manualModalRow, setManualModalRow] = useState<OTDailyCalculationRow | null>(null);

  // Quick OT Verification Calculator Modal
  const [calcModalOpen, setCalcModalOpen] = useState<boolean>(false);
  const [calcInitialEmpCode, setCalcInitialEmpCode] = useState<string | null>(null);

  // Period Lock / Unlock / Pre-Lock Check / Custom Year-Month Modals
  const [lockModalOpen, setLockModalOpen] = useState<boolean>(false);
  const [unlockModalOpen, setUnlockModalOpen] = useState<boolean>(false);
  const [unlockReason, setUnlockReason] = useState<string>('');
  const [deleteStaffTarget, setDeleteStaffTarget] = useState<OTEmployee | null>(null);
  const [addPeriodModalOpen, setAddPeriodModalOpen] = useState<boolean>(false);
  const [customYearBe, setCustomYearBe] = useState<string>('2570');
  const [customMonthNum, setCustomMonthNum] = useState<string>('01');

  const isSingleMonth = /^\d{4}-\d{2}$/.test(selectedMonth);

  const monthsWithDataSet = useMemo(() => {
    const set = new Set<string>(['2026-10', '2026-12']);
    otAttendanceRecords.forEach((r) => {
      if (/^\d{4}-\d{2}/.test(r.workDate)) set.add(r.workDate.slice(0, 7));
    });
    otApprovedRequests.forEach((r) => {
      if (/^\d{4}-\d{2}/.test(r.workDate)) set.add(r.workDate.slice(0, 7));
    });
    otPeriodStates.forEach((p) => {
      if (/^\d{4}-\d{2}$/.test(p.month)) set.add(p.month);
    });
    return set;
  }, [otApprovedRequests, otAttendanceRecords, otPeriodStates]);

  const availableYears = useMemo(() => {
    const yrs = new Set<string>(['2025', '2026', '2027', '2028']);
    otAttendanceRecords.forEach((r) => {
      if (/^\d{4}/.test(r.workDate)) yrs.add(r.workDate.slice(0, 4));
    });
    otApprovedRequests.forEach((r) => {
      if (/^\d{4}/.test(r.workDate)) yrs.add(r.workDate.slice(0, 4));
    });
    otPeriodStates.forEach((p) => {
      if (/^\d{4}/.test(p.month)) yrs.add(p.month.slice(0, 4));
    });
    otHolidays.forEach((h) => {
      if (/^\d{4}/.test(h.date)) yrs.add(h.date.slice(0, 4));
    });
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [otApprovedRequests, otAttendanceRecords, otHolidays, otPeriodStates]);

  const monthOptionsForSelectedYear = useMemo(() => {
    if (selectedYearFilter !== 'ALL') {
      return Array.from({ length: 12 }, (_, idx) => {
        const mm = String(idx + 1).padStart(2, '0');
        return `${selectedYearFilter}-${mm}`;
      });
    }
    return [];
  }, [selectedYearFilter]);

  const activeDataMonths = useMemo(() => {
    return Array.from(monthsWithDataSet).sort((a, b) => b.localeCompare(a));
  }, [monthsWithDataSet]);

  const currentPeriodState: OTPeriodState | undefined = useMemo(() => {
    if (!isSingleMonth) return undefined;
    return otPeriodStates.find((p) => p.month === selectedMonth);
  }, [isSingleMonth, otPeriodStates, selectedMonth]);

  const isPeriodLocked = currentPeriodState?.status === 'Locked';

  const ledger = useMemo(() => {
    return computeMonthlyOTLedger({
      month: selectedMonth,
      shiftBasis: activeShiftBasis,
      staff: otEmployees,
      holidays: otHolidays,
      rawAttendance: otAttendanceRecords,
      approvedRequests: otApprovedRequests,
      manualAdjustments: otManualAdjustments,
      settings: otFormulaSettings,
      periodState: currentPeriodState,
    });
  }, [
    activeShiftBasis,
    currentPeriodState,
    otApprovedRequests,
    otAttendanceRecords,
    otEmployees,
    otFormulaSettings,
    otHolidays,
    otManualAdjustments,
    selectedMonth,
  ]);

  const activeWorkflowStatus: OTPeriodWorkflowStatus =
    currentPeriodState?.status ||
    (ledger.totals.anomalyRowsCount > 0 ? 'Needs Correction' : 'Calculated');

  const upsertPeriodState = (
    monthKey: string,
    updater: (prev?: OTPeriodState) => OTPeriodState
  ) => {
    if (monthKey === 'ALL') return;
    setOtPeriodStates((prev) => {
      const idx = prev.findIndex((p) => p.month === monthKey);
      if (idx === -1) {
        return [...prev, updater(undefined)];
      }
      return prev.map((p, i) => (i === idx ? updater(p) : p));
    });
  };

  // --- Part 1: Commit Imported Workbook ---
  const handleCommitWorkbook = (payload: {
    result: KantanaWorkbookParseResult;
    strategy: 'replace_month' | 'append';
    autoAddMissingStaff: boolean;
    targetMonth: string;
  }) => {
    const { result, strategy, autoAddMissingStaff, targetMonth } = payload;

    // 1. Merge / Add STAFF
    if (result.staff.length > 0 || autoAddMissingStaff) {
      setOtEmployees((prev) => {
        const next = [...prev];
        let maxId = next.length ? Math.max(...next.map((e) => e.id)) : 0;
        const knownCodes = new Set(next.map((e) => e.employeeCode.toLowerCase()));

        result.staff.forEach((imp) => {
          const existingIdx = next.findIndex(
            (e) => e.employeeCode.toLowerCase() === imp.employeeCode.toLowerCase()
          );
          if (existingIdx >= 0) {
            next[existingIdx] = { ...next[existingIdx], ...imp, id: next[existingIdx].id };
          } else {
            maxId += 1;
            next.push({ ...imp, id: maxId });
            knownCodes.add(imp.employeeCode.toLowerCase());
          }
        });

        if (autoAddMissingStaff) {
          [...result.attendance, ...result.approvedRequests].forEach((row) => {
            if (!row.employeeCode || knownCodes.has(row.employeeCode.toLowerCase())) return;
            maxId += 1;
            knownCodes.add(row.employeeCode.toLowerCase());
            next.push({
              id: maxId,
              employeeCode: row.employeeCode,
              employeeName: row.employeeNameRaw || row.employeeCode,
              employeeNameTh: row.employeeNameRaw || row.employeeCode,
              position: 'พนักงาน',
              positionTh: 'พนักงาน',
              department: row.departmentRaw || 'ฝ่ายปฏิบัติการ',
              departmentTh: row.departmentRaw || 'ฝ่ายปฏิบัติการ',
              affiliateCompany: activeShiftBasis === '9h' ? 'KHO' : 'KPOST',
              employeeType: 'monthly',
              baseSalary: 22000,
              defaultShiftMode: activeShiftBasis,
            });
          });
        }
        return next;
      });
    }

    // 2. Merge Holidays
    if (result.holidays.length > 0) {
      setOtHolidays((prev) => {
        const next = [...prev];
        let maxId = next.length ? Math.max(...next.map((h) => h.id)) : 0;
        const dates = new Set(next.map((h) => h.date));
        result.holidays.forEach((h) => {
          if (!dates.has(h.date)) {
            maxId += 1;
            dates.add(h.date);
            next.push({ ...h, id: maxId });
          }
        });
        return next;
      });
    }

    // 3. Attendance
    if (result.attendance.length > 0) {
      setOtAttendanceRecords((prev) => {
        const base =
          strategy === 'replace_month'
            ? prev.filter((r) => !r.workDate.startsWith(targetMonth))
            : [...prev];
        let maxId = base.length ? Math.max(...base.map((x) => x.id)) : 0;
        const additions = result.attendance.map((a) => {
          maxId += 1;
          return { ...a, id: maxId };
        });
        return [...base, ...additions];
      });
    }

    // 4. Approved OT Requests
    if (result.approvedRequests.length > 0) {
      setOtApprovedRequests((prev) => {
        const base =
          strategy === 'replace_month'
            ? prev.filter((r) => !r.workDate.startsWith(targetMonth))
            : [...prev];
        let maxId = base.length ? Math.max(...base.map((x) => x.id)) : 0;
        const additions = result.approvedRequests.map((req) => {
          maxId += 1;
          return { ...req, id: maxId };
        });
        return [...base, ...additions];
      });
    }

    // 5. Manual adjustments from sheet
    if (result.manualAdjustments.length > 0) {
      setOtManualAdjustments((prev) => {
        const base =
          strategy === 'replace_month'
            ? prev.filter((m) => !m.workDate.startsWith(targetMonth))
            : [...prev];
        let maxId = base.length ? Math.max(...base.map((x) => x.id)) : 0;
        const additions = result.manualAdjustments.map((m) => {
          maxId += 1;
          return { ...m, id: maxId };
        });
        return [...base, ...additions];
      });
    }

    const hasAnomalies =
      result.validationIssues.missingCheckOuts.length > 0 ||
      (!autoAddMissingStaff && result.validationIssues.unknownEmployeeCodes.length > 0);
    const nextStatus: OTPeriodWorkflowStatus = hasAnomalies ? 'Needs Correction' : 'Imported';

    upsertPeriodState(targetMonth, (prev) => ({
      month: targetMonth,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
      updatedBy: displayUserName,
      hrFormulaConfirmed: prev?.hrFormulaConfirmed ?? false,
      confirmedDivisorLabel: prev?.confirmedDivisorLabel,
    }));

    appendOtAuditLog({
      month: targetMonth,
      actor: displayUserName,
      actionType: 'IMPORT',
      targetRef: result.fileName,
      previousValue: strategy === 'replace_month' ? `แทนที่ข้อมูลรอบ ${targetMonth}` : 'เพิ่มต่อท้ายเดิม',
      newValue: `สแกน ${result.attendance.length} · อนุมัติ ${result.approvedRequests.length} · STAFF ${result.staff.length}`,
      reason: `นำเข้าข้อมูล Excel หลายชีท (${result.sheetNames.join(', ')})`,
    });

    if (selectedYearFilter !== 'ALL' && !targetMonth.startsWith(selectedYearFilter)) {
      setSelectedYearFilter(targetMonth.slice(0, 4));
    }
    setSelectedMonth(targetMonth);
    showToast(`นำเข้าข้อมูลไฟล์ "${result.fileName}" เข้าสู่รอบ ${formatMonthThai(targetMonth)} แล้ว`);
  };

  const handleResetOctoberDemo = () => {
    setOtEmployees(INITIAL_OT_EMPLOYEES);
    setOtHolidays(INITIAL_OT_HOLIDAYS);
    setOtAttendanceRecords(INITIAL_OT_RAW_ATTENDANCE);
    setOtApprovedRequests(INITIAL_OT_APPROVED_REQUESTS);
    setOtManualAdjustments(INITIAL_OT_MANUAL_ADJUSTMENTS);
    setOtPeriodStates(INITIAL_OT_PERIOD_STATES);
    setSelectedMonth('2026-10');
    appendOtAuditLog({
      month: '2026-10',
      actor: displayUserName,
      actionType: 'IMPORT',
      targetRef: 'ชุดข้อมูลทดสอบ ต.ค. 2569',
      previousValue: 'ข้อมูลปัจจุบัน',
      newValue: 'โหลดชุดข้อมูลอ้างอิง ตุลาคม 2569 ครบทุกกรณี',
      reason: 'รีเซ็ตชุดข้อมูลทดสอบเพื่อตรวจสอบระบบ OT',
    });
    showToast('โหลดชุดข้อมูลทดสอบ ตุลาคม 2569 เรียบร้อยแล้ว');
  };

  // --- Part 2: Add Raw Scan & Manual Adjustment Handlers ---
  const handleAddRawScan = (payload: {
    employeeCode: string;
    employeeNameRaw: string;
    departmentRaw: string;
    workDate: string;
    rawCheckIn: string;
    rawCheckOut: string;
    scanSource: string;
  }) => {
    if (isPeriodLocked) return;
    const today = new Date().toISOString().slice(0, 10);
    setOtAttendanceRecords((prev) => {
      const nextId = prev.length ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
      return [...prev, { ...payload, id: nextId, importedAt: today }];
    });
    appendOtAuditLog({
      month: payload.workDate.slice(0, 7),
      actor: displayUserName,
      actionType: 'IMPORT',
      targetRef: `${payload.employeeCode} · ${payload.workDate}`,
      previousValue: 'ไม่มีข้อมูลสแกน',
      newValue: `${payload.rawCheckIn || '—'} – ${payload.rawCheckOut || 'ว่าง'}`,
      reason: `เพิ่มบันทึกเวลาสแกน (${payload.scanSource})`,
    });
    showToast(`เพิ่มเวลาสแกน ${payload.employeeCode} วันที่ ${payload.workDate} แล้ว`);
  };

  const handleSaveManualAdjustment = (payload: {
    employeeCode: string;
    workDate: string;
    reasonCategory: OTAdjustmentReasonCategory;
    reasonText: string;
    adjustedCheckIn: string;
    adjustedCheckOut: string;
    overrideNormalMinutes?: number;
    overrideApprovedMinutes?: number;
  }) => {
    if (isPeriodLocked) return;
    const nowIso = new Date().toISOString();
    const targetRow = ledger.dailyRows.find(
      (r) => r.employeeCode === payload.employeeCode && r.workDate === payload.workDate
    );

    setOtManualAdjustments((prev) => {
      const filtered = prev.map((m) =>
        m.employeeCode.toLowerCase() === payload.employeeCode.toLowerCase() &&
        m.workDate === payload.workDate
          ? { ...m, active: false }
          : m
      );
      const nextId = prev.length ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
      const newRecord: OTManualAdjustmentRecord = {
        id: nextId,
        employeeCode: payload.employeeCode,
        workDate: payload.workDate,
        reasonCategory: payload.reasonCategory,
        reasonText: payload.reasonText,
        adjustedCheckIn: payload.adjustedCheckIn || undefined,
        adjustedCheckOut: payload.adjustedCheckOut || undefined,
        overrideNormalMinutes: payload.overrideNormalMinutes,
        overrideApprovedMinutes: payload.overrideApprovedMinutes,
        adjustedBy: displayUserName,
        adjustedAt: nowIso,
        active: true,
      };
      return [...filtered, newRecord];
    });

    appendOtAuditLog({
      month: payload.workDate.slice(0, 7),
      actor: displayUserName,
      actionType: 'MANUAL_ADJUST',
      targetRef: `${payload.employeeCode} · ${payload.workDate}`,
      previousValue: targetRow
        ? `เวลา ${targetRow.effectiveCheckIn || 'ว่าง'}–${targetRow.effectiveCheckOut || 'ว่าง'} | อนุมัติ ${minutesToHours(targetRow.approvedOtMinutes)} ชม.`
        : '—',
      newValue: `เวลา ${payload.adjustedCheckIn || 'ว่าง'}–${payload.adjustedCheckOut || 'ว่าง'}${
        payload.overrideApprovedMinutes !== undefined
          ? ` | อนุมัติ ${(payload.overrideApprovedMinutes / 60).toFixed(2)} ชม.`
          : ''
      }`,
      reason: payload.reasonText,
    });

    showToast(`บันทึกการแก้ไข Manual และลง Audit Log เรียบร้อยแล้ว`);
  };

  const handleRevertManualAdjustment = (
    employeeCode: string,
    workDate: string,
    reasonText: string
  ) => {
    if (isPeriodLocked) return;
    setOtManualAdjustments((prev) =>
      prev.map((m) =>
        m.employeeCode.toLowerCase() === employeeCode.toLowerCase() && m.workDate === workDate
          ? { ...m, active: false }
          : m
      )
    );
    appendOtAuditLog({
      month: workDate.slice(0, 7),
      actor: displayUserName,
      actionType: 'MANUAL_ADJUST',
      targetRef: `${employeeCode} · ${workDate}`,
      previousValue: 'ค่าปรับแก้ Manual',
      newValue: 'คืนค่าใช้ข้อมูลสแกนต้นฉบับจาก Excel',
      reason: reasonText,
    });
    showToast('ยกเลิกการปรับแก้ Manual และกลับไปใช้ข้อมูลสแกนต้นฉบับแล้ว');
  };

  // --- Part 3: Approved OT Request CRUD ---
  const handleAddApprovedRequest = (
    req: Omit<OTApprovedRequestRecord, 'id' | 'importedAt'>
  ) => {
    if (isPeriodLocked) return;
    const today = new Date().toISOString().slice(0, 10);
    setOtApprovedRequests((prev) => {
      const nextId = prev.length ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
      return [...prev, { ...req, id: nextId, importedAt: today }];
    });
    appendOtAuditLog({
      month: req.workDate.slice(0, 7),
      actor: displayUserName,
      actionType: 'APPROVED_OT_EDIT',
      targetRef: `${req.employeeCode} · ${req.workDate} (${req.saleOrder})`,
      previousValue: 'ไม่มีคำขอ',
      newValue: `${req.startTime}–${req.endTime} (${(req.approvedMinutes / 60).toFixed(2)} ชม.) [${req.approvalStatus}]`,
      reason: `เพิ่มคำขอ OT อนุมัติ: ${req.projectTitle}`,
    });
    showToast('เพิ่มคำขอ OT อนุมัติเรียบร้อยแล้ว');
  };

  const handleUpdateApprovalStatus = (
    id: number,
    nextStatus: OTApprovedRequestRecord['approvalStatus']
  ) => {
    if (isPeriodLocked) return;
    const target = otApprovedRequests.find((r) => r.id === id);
    if (!target) return;
    setOtApprovedRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, approvalStatus: nextStatus } : r))
    );
    appendOtAuditLog({
      month: target.workDate.slice(0, 7),
      actor: displayUserName,
      actionType: 'APPROVED_OT_EDIT',
      targetRef: `${target.employeeCode} · ${target.workDate}`,
      previousValue: target.approvalStatus,
      newValue: nextStatus,
      reason: `ปรับสถานะคำขอ OT (${target.projectTitle})`,
    });
    showToast(`อัปเดตสถานะคำขอ OT เป็น "${nextStatus}" แล้ว`);
  };

  const handleDeleteApprovedRequest = (id: number) => {
    if (isPeriodLocked) return;
    const target = otApprovedRequests.find((r) => r.id === id);
    setOtApprovedRequests((prev) => prev.filter((r) => r.id !== id));
    if (target) {
      appendOtAuditLog({
        month: target.workDate.slice(0, 7),
        actor: displayUserName,
        actionType: 'DELETE_DATA',
        targetRef: `${target.employeeCode} · ${target.workDate}`,
        previousValue: `${target.startTime}–${target.endTime} (${target.saleOrder})`,
        newValue: 'ลบรายการ',
        reason: `ลบคำขอ OT: ${target.projectTitle}`,
      });
    }
    showToast('ลบคำขอ OT แล้ว');
  };

  const handleUpdateApprovedRequest = (updated: OTApprovedRequestRecord) => {
    if (isPeriodLocked) return;
    const prevReq = otApprovedRequests.find((r) => r.id === updated.id);
    setOtApprovedRequests((prev) =>
      prev.map((r) => (r.id === updated.id ? updated : r))
    );
    appendOtAuditLog({
      month: updated.workDate.slice(0, 7),
      actor: displayUserName,
      actionType: 'APPROVED_OT_EDIT',
      targetRef: `${updated.employeeCode} · ${updated.workDate} (${updated.saleOrder})`,
      previousValue: prevReq
        ? `${prevReq.startTime}–${prevReq.endTime} · ${prevReq.projectTitle}`
        : '—',
      newValue: `${updated.startTime}–${updated.endTime} · ${updated.projectTitle} [${updated.approvalStatus}]`,
      reason: 'แก้ไขข้อมูลคำขอ OT ที่ได้รับอนุมัติ',
    });
    showToast(`บันทึกการแก้ไขคำขอ OT ของ ${updated.employeeCode} แล้ว`);
  };

  const handleBulkDeleteApprovedRequests = (ids: number[]) => {
    if (isPeriodLocked || ids.length === 0) return;
    const idSet = new Set(ids);
    setOtApprovedRequests((prev) => prev.filter((r) => !idSet.has(r.id)));
    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'DELETE_DATA',
      targetRef: `คำขอ OT อนุมัติ (${ids.length} รายการ)`,
      previousValue: `${ids.length} รายการ`,
      newValue: 'ลบรายการที่เลือก',
      reason: `HR ลบคำขอ OT ที่เลือกจำนวน ${ids.length} รายการ`,
    });
    showToast(`ลบคำขอ OT ที่เลือก ${ids.length} รายการแล้ว`);
  };

  const handleClearAllApprovedRequestsInPeriod = () => {
    if (isPeriodLocked) return;
    const removedCount = otApprovedRequests.filter(
      (r) => selectedMonth === 'ALL' || r.workDate.startsWith(selectedMonth)
    ).length;
    if (removedCount === 0) return;
    setOtApprovedRequests((prev) =>
      selectedMonth === 'ALL'
        ? []
        : prev.filter((r) => !r.workDate.startsWith(selectedMonth))
    );
    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'DELETE_DATA',
      targetRef: `คำขอ OT อนุมัติทั้งหมด (${formatMonthThai(selectedMonth)})`,
      previousValue: `${removedCount} รายการ`,
      newValue: '0 รายการ (ล้างทั้งหมด)',
      reason: `ล้างคำขอ OT อนุมัติทั้งหมดในรอบ ${formatMonthThai(selectedMonth)}`,
    });
    showToast(`ลบคำขอ OT ทั้งหมด ${removedCount} รายการในรอบ ${formatMonthThai(selectedMonth)} แล้ว`);
  };

  const handleDeleteAttendanceRows = (
    targets: Array<{ employeeCode: string; workDate: string }>
  ) => {
    if (isPeriodLocked || targets.length === 0) return;
    const targetKeys = new Set(
      targets.map((t) => `${t.employeeCode.trim().toLowerCase()}__${t.workDate}`)
    );
    setOtAttendanceRecords((prev) =>
      prev.filter(
        (r) => !targetKeys.has(`${r.employeeCode.trim().toLowerCase()}__${r.workDate}`)
      )
    );
    setOtManualAdjustments((prev) =>
      prev.filter(
        (m) => !targetKeys.has(`${m.employeeCode.trim().toLowerCase()}__${m.workDate}`)
      )
    );
    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'DELETE_DATA',
      targetRef: `ข้อมูลสแกนเวลา (${targets.length} รายการ)`,
      previousValue: `${targets.length} รายการ`,
      newValue: 'ลบรายการที่เลือก',
      reason: `HR ลบข้อมูลเวลาสแกนรายวัน (${targets.length} รายการ)`,
    });
    showToast(`ลบรายการสแกนเวลา ${targets.length} รายการแล้ว`);
  };

  const handleClearAllAttendanceInPeriod = () => {
    if (isPeriodLocked) return;
    const removedCount = otAttendanceRecords.filter(
      (r) => selectedMonth === 'ALL' || r.workDate.startsWith(selectedMonth)
    ).length;
    setOtAttendanceRecords((prev) =>
      selectedMonth === 'ALL'
        ? []
        : prev.filter((r) => !r.workDate.startsWith(selectedMonth))
    );
    setOtManualAdjustments((prev) =>
      selectedMonth === 'ALL'
        ? []
        : prev.filter((m) => !m.workDate.startsWith(selectedMonth))
    );
    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'DELETE_DATA',
      targetRef: `ข้อมูลสแกนเวลาทั้งหมด (${formatMonthThai(selectedMonth)})`,
      previousValue: `${removedCount} รายการ`,
      newValue: '0 รายการ (ล้างทั้งหมด)',
      reason: `ล้างเวลาสแกนเข้า–ออกทั้งหมดในรอบ ${formatMonthThai(selectedMonth)}`,
    });
    showToast(`ลบเวลาสแกนทั้งหมดในรอบ ${formatMonthThai(selectedMonth)} แล้ว`);
  };

  // --- Part 4: Formula, Holidays & STAFF CRUD ---
  const handleSaveFormulaSettings = (next: OTFormulaSettings, confirmHr: boolean) => {
    if (isPeriodLocked) return;
    const divisor = next.wageDivisorHours ?? 7;
    const prevDivisor = otFormulaSettings.wageDivisorHours ?? 7;
    setOtFormulaSettings(next);

    if (confirmHr && selectedMonth !== 'ALL') {
      const label = `÷${next.daysPerMonth} วัน ÷${divisor} ชม. ÷60 น. (K2=${
        activeShiftBasis === '9h' ? next.shiftHours9 : next.shiftHours8
      } ชม.)`;
      upsertPeriodState(selectedMonth, (prev) => ({
        month: selectedMonth,
        status: prev?.status || 'Calculated',
        updatedAt: new Date().toISOString(),
        updatedBy: displayUserName,
        hrFormulaConfirmed: true,
        confirmedDivisorLabel: label,
      }));
    }

    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'SETTINGS_CHANGE',
      targetRef: 'สูตรคำนวณ OT & ตัวหารค่าแรง',
      previousValue: `÷${otFormulaSettings.daysPerMonth}÷${prevDivisor}÷60 | พัก ${otFormulaSettings.breakMinutes ?? 60}น.`,
      newValue: `÷${next.daysPerMonth}÷${divisor}÷60 | พัก ${next.breakMinutes ?? 60}น. | ปัดเศษ ${next.roundingMode || 'none'}`,
      reason: confirmHr
        ? 'ฝ่าย HR บันทึกและยืนยันสูตรคำนวณประจำรอบเดือน'
        : 'อัปเดตค่าตั้งต้นสูตรคำนวณ OT',
    });

    showToast('บันทึกและยืนยันสูตรคำนวณ OT เรียบร้อยแล้ว');
  };

  const handleResetFormulaDefaults = () => {
    if (isPeriodLocked) return;
    setOtFormulaSettings(DEFAULT_OT_FORMULA_SETTINGS);
    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'SETTINGS_CHANGE',
      targetRef: 'สูตรคำนวณ OT',
      previousValue: 'ค่ากำหนดเอง',
      newValue: 'ค่าเริ่มต้น Excel (30 วัน / 7 ชม. / K2=8 ชม. / พัก 60 น.)',
      reason: 'คืนค่าสูตรมาตรฐานเริ่มต้น',
    });
    showToast('คืนค่าสูตรเริ่มต้น Excel เรียบร้อยแล้ว');
  };

  const handleSaveHoliday = (payload: { id: number | null; date: string; name: string }) => {
    if (isPeriodLocked) return;
    if (payload.id !== null) {
      setOtHolidays((prev) =>
        prev.map((h) =>
          h.id === payload.id
            ? { ...h, date: payload.date, name: payload.name, nameTh: payload.name }
            : h
        )
      );
      showToast('อัปเดตวันหยุดประจำปีแล้ว');
    } else {
      setOtHolidays((prev) => {
        const nextId = prev.length ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
        return [
          ...prev,
          { id: nextId, date: payload.date, name: payload.name, nameTh: payload.name },
        ];
      });
      showToast('เพิ่มวันหยุดเข้าปฏิทินแล้ว');
    }
  };

  const handleDeleteHoliday = (id: number) => {
    if (isPeriodLocked) return;
    setOtHolidays((prev) => prev.filter((h) => h.id !== id));
    showToast('ลบวันหยุดออกจากปฏิทินแล้ว');
  };

  const handleResetHolidays = () => {
    if (isPeriodLocked) return;
    setOtHolidays(INITIAL_OT_HOLIDAYS);
    showToast('คืนค่ารายการวันหยุดประจำปี 2569 แล้ว');
  };

  const handleSaveStaff = (payload: {
    id: number | null;
    oldEmployeeCode?: string;
    employeeCode: string;
    employeeName: string;
    position: string;
    department: string;
    affiliateCompany?: string;
    employeeType: OTEmployeeType;
    baseSalary: number;
    defaultShiftMode: '8h' | '9h';
    syncRename: boolean;
  }) => {
    if (isPeriodLocked) return;
    const resolvedCompany =
      payload.affiliateCompany || (payload.defaultShiftMode === '9h' ? 'KHO' : 'KPOST');
    const existingById =
      payload.id !== null ? otEmployees.find((e) => e.id === payload.id) : undefined;
    const existingByCode = otEmployees.find(
      (e) =>
        e.employeeCode.toLowerCase() ===
        (payload.oldEmployeeCode || payload.employeeCode).toLowerCase()
    );
    const existing = existingById || existingByCode;

    if (existing) {
      setOtEmployees((prev) =>
        prev.map((emp) =>
          emp.id === existing.id
            ? {
                ...emp,
                employeeCode: payload.employeeCode,
                employeeName: payload.employeeName,
                employeeNameTh: payload.employeeName,
                position: payload.position,
                positionTh: payload.position,
                department: payload.department,
                departmentTh: payload.department,
                affiliateCompany: resolvedCompany,
                employeeType: payload.employeeType,
                baseSalary: payload.baseSalary,
                defaultShiftMode: payload.defaultShiftMode,
              }
            : emp
        )
      );
      if (payload.syncRename) {
        const oldLower = (payload.oldEmployeeCode || existing.employeeCode).toLowerCase();
        setOtAttendanceRecords((prev) =>
          prev.map((r) =>
            r.employeeCode.toLowerCase() === oldLower
              ? {
                  ...r,
                  employeeCode: payload.employeeCode,
                  employeeNameRaw: payload.employeeName,
                  departmentRaw: payload.department,
                }
              : r
          )
        );
        setOtApprovedRequests((prev) =>
          prev.map((r) =>
            r.employeeCode.toLowerCase() === oldLower
              ? {
                  ...r,
                  employeeCode: payload.employeeCode,
                  employeeNameRaw: payload.employeeName,
                  departmentRaw: payload.department,
                }
              : r
          )
        );
        if (oldLower !== payload.employeeCode.toLowerCase()) {
          setOtManualAdjustments((prev) =>
            prev.map((m) =>
              m.employeeCode.toLowerCase() === oldLower
                ? { ...m, employeeCode: payload.employeeCode }
                : m
            )
          );
        }
      }
      showToast(`อัปเดตข้อมูลพนักงาน ${payload.employeeCode} แล้ว`);
    } else {
      setOtEmployees((prev) => {
        const nextId = prev.length ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
        return [
          ...prev,
          {
            id: nextId,
            employeeCode: payload.employeeCode,
            employeeName: payload.employeeName,
            employeeNameTh: payload.employeeName,
            position: payload.position,
            positionTh: payload.position,
            department: payload.department,
            departmentTh: payload.department,
            affiliateCompany: resolvedCompany,
            employeeType: payload.employeeType,
            baseSalary: payload.baseSalary,
            defaultShiftMode: payload.defaultShiftMode,
          },
        ];
      });
      if (payload.syncRename && payload.oldEmployeeCode) {
        const oldLower = payload.oldEmployeeCode.toLowerCase();
        setOtAttendanceRecords((prev) =>
          prev.map((r) =>
            r.employeeCode.toLowerCase() === oldLower
              ? {
                  ...r,
                  employeeCode: payload.employeeCode,
                  employeeNameRaw: payload.employeeName,
                  departmentRaw: payload.department,
                }
              : r
          )
        );
        setOtApprovedRequests((prev) =>
          prev.map((r) =>
            r.employeeCode.toLowerCase() === oldLower
              ? {
                  ...r,
                  employeeCode: payload.employeeCode,
                  employeeNameRaw: payload.employeeName,
                  departmentRaw: payload.department,
                }
              : r
          )
        );
      }
      showToast(`เพิ่ม/บันทึกข้อมูลพนักงาน ${payload.employeeCode} เข้าทะเบียน STAFF แล้ว`);
    }
  };

  const confirmDeleteStaff = () => {
    if (!deleteStaffTarget || isPeriodLocked) return;
    setOtEmployees((prev) => prev.filter((e) => e.id !== deleteStaffTarget.id));
    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'DELETE_DATA',
      targetRef: `STAFF: ${deleteStaffTarget.employeeCode}`,
      previousValue: deleteStaffTarget.employeeNameTh || deleteStaffTarget.employeeName,
      newValue: 'ลบออกจากทะเบียน STAFF',
      reason: 'ลบรายชื่อพนักงานรายคนออกจาก STAFF',
    });
    showToast(`ลบพนักงาน ${deleteStaffTarget.employeeCode} ออกจาก STAFF แล้ว`);
    setDeleteStaffTarget(null);
  };

  const handleBulkDeleteStaff = (ids: number[]) => {
    if (isPeriodLocked || ids.length === 0) return;
    const idSet = new Set(ids);
    setOtEmployees((prev) => prev.filter((e) => !idSet.has(e.id)));
    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'DELETE_DATA',
      targetRef: `STAFF (${ids.length} คน)`,
      previousValue: `${ids.length} คน`,
      newValue: 'ลบรายการที่เลือก',
      reason: `HR ลบพนักงานที่เลือกออกจาก STAFF จำนวน ${ids.length} คน`,
    });
    showToast(`ลบพนักงานที่เลือก ${ids.length} คนออกจาก STAFF แล้ว`);
  };

  const handleClearAllStaff = () => {
    if (isPeriodLocked || otEmployees.length === 0) return;
    const count = otEmployees.length;
    setOtEmployees([]);
    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'DELETE_DATA',
      targetRef: 'STAFF ทั้งหมด',
      previousValue: `${count} คน`,
      newValue: '0 คน (ล้างทะเบียน STAFF)',
      reason: 'HR ล้างทะเบียนพนักงาน STAFF ทั้งหมด',
    });
    showToast(`ลบพนักงานทั้งหมด ${count} คนออกจาก STAFF แล้ว`);
  };

  const handleDeleteEmployeesInPeriod = (payload: {
    employeeCodes: string[];
    alsoRemoveFromStaff: boolean;
  }) => {
    if (isPeriodLocked || payload.employeeCodes.length === 0) return;
    const codeSet = new Set(payload.employeeCodes.map((c) => c.trim().toLowerCase()));
    const matchesPeriod = (dateStr: string) =>
      selectedMonth === 'ALL' || dateStr.startsWith(selectedMonth);

    setOtAttendanceRecords((prev) =>
      prev.filter(
        (r) => !(matchesPeriod(r.workDate) && codeSet.has(r.employeeCode.trim().toLowerCase()))
      )
    );
    setOtApprovedRequests((prev) =>
      prev.filter(
        (r) => !(matchesPeriod(r.workDate) && codeSet.has(r.employeeCode.trim().toLowerCase()))
      )
    );
    setOtManualAdjustments((prev) =>
      prev.filter(
        (m) => !(matchesPeriod(m.workDate) && codeSet.has(m.employeeCode.trim().toLowerCase()))
      )
    );

    if (isSingleMonth) {
      upsertPeriodState(selectedMonth, (prev) => {
        const nextOverrides = { ...(prev?.employeeStatusOverrides || {}) };
        payload.employeeCodes.forEach((c) => delete nextOverrides[c]);
        return {
          month: selectedMonth,
          status: prev?.status || activeWorkflowStatus,
          updatedAt: new Date().toISOString(),
          updatedBy: displayUserName,
          hrFormulaConfirmed: prev?.hrFormulaConfirmed ?? false,
          confirmedDivisorLabel: prev?.confirmedDivisorLabel,
          employeeStatusOverrides: nextOverrides,
        };
      });
    }

    if (payload.alsoRemoveFromStaff) {
      setOtEmployees((prev) =>
        prev.filter((e) => !codeSet.has(e.employeeCode.trim().toLowerCase()))
      );
    }

    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'DELETE_DATA',
      targetRef: `พนักงาน ${payload.employeeCodes.join(', ')} (${formatMonthThai(selectedMonth)})`,
      previousValue: `ข้อมูล OT ของ ${payload.employeeCodes.length} คน`,
      newValue: payload.alsoRemoveFromStaff
        ? 'ลบข้อมูล OT รอบนี้ + ลบออกจาก STAFF'
        : 'ล้างข้อมูล OT รอบนี้แล้ว',
      reason: `HR ลบข้อมูล OT พนักงานรายคน/ที่เลือก (${payload.employeeCodes.length} คน)`,
    });
    showToast(
      payload.alsoRemoveFromStaff
        ? `ลบข้อมูล OT และรายชื่อพนักงาน ${payload.employeeCodes.length} คนเรียบร้อยแล้ว`
        : `ล้างข้อมูล OT รอบ ${formatMonthThai(selectedMonth)} ของ ${payload.employeeCodes.length} คนแล้ว`
    );
  };

  const handleClearAllPeriodData = (alsoRemoveFromStaff: boolean) => {
    if (isPeriodLocked) return;
    const matchesPeriod = (dateStr: string) =>
      selectedMonth === 'ALL' || dateStr.startsWith(selectedMonth);

    setOtAttendanceRecords((prev) => prev.filter((r) => !matchesPeriod(r.workDate)));
    setOtApprovedRequests((prev) => prev.filter((r) => !matchesPeriod(r.workDate)));
    setOtManualAdjustments((prev) => prev.filter((m) => !matchesPeriod(m.workDate)));

    if (selectedMonth === 'ALL') {
      setOtPeriodStates([]);
    } else if (isSingleMonth) {
      setOtPeriodStates((prev) => prev.filter((p) => p.month !== selectedMonth));
    } else {
      setOtPeriodStates((prev) => prev.filter((p) => !p.month.startsWith(selectedMonth)));
    }

    if (alsoRemoveFromStaff) {
      setOtEmployees([]);
    }

    appendOtAuditLog({
      month: selectedMonth === 'ALL' ? 'GLOBAL' : selectedMonth,
      actor: displayUserName,
      actionType: 'DELETE_DATA',
      targetRef: `ล้างข้อมูล OT ทั้งรอบ (${formatMonthThai(selectedMonth)})`,
      previousValue: 'เวลาสแกน · คำขอ OT · Manual',
      newValue: alsoRemoveFromStaff ? 'ล้างข้อมูล OT + ลบ STAFF ทั้งหมด' : 'ล้างข้อมูล OT ทั้งรอบเป็น 0',
      reason: `HR สั่งลบข้อมูล OT ทั้งหมดในรอบ ${formatMonthThai(selectedMonth)}`,
    });
    showToast(
      alsoRemoveFromStaff
        ? `ลบข้อมูล OT รอบ ${formatMonthThai(selectedMonth)} และรายชื่อ STAFF ทั้งหมดแล้ว`
        : `ลบข้อมูล OT ทั้งหมดในรอบ ${formatMonthThai(selectedMonth)} เรียบร้อยแล้ว`
    );
  };

  const handleYearFilterChange = (nextYear: string) => {
    if (nextYear === '__ADD_YEAR__') {
      setAddPeriodModalOpen(true);
      return;
    }
    setSelectedYearFilter(nextYear);
    if (nextYear === 'ALL') {
      if (/^\d{4}$/.test(selectedMonth)) {
        setSelectedMonth('ALL');
      }
      return;
    }
    if (!selectedMonth.startsWith(nextYear)) {
      const existingInYear = activeDataMonths.find((m) => m.startsWith(nextYear));
      setSelectedMonth(existingInYear || `${nextYear}-01`);
    }
  };

  const handleMonthSelectChange = (nextVal: string) => {
    if (nextVal === '__ADD_PERIOD__') {
      setAddPeriodModalOpen(true);
      return;
    }
    setSelectedMonth(nextVal);
  };

  const handleCreateCustomPeriod = (e: React.FormEvent) => {
    e.preventDefault();
    const rawYear = Number(customYearBe);
    if (Number.isNaN(rawYear) || rawYear < 2000 || rawYear > 2700) {
      showToast('กรุณาระบุปี พ.ศ. หรือ ค.ศ. ให้ถูกต้อง (เช่น 2570 หรือ 2027)');
      return;
    }
    const ceYear = rawYear > 2400 ? rawYear - 543 : rawYear;
    const ceYearStr = String(ceYear);
    const monthKey = `${ceYearStr}-${customMonthNum}`;

    upsertPeriodState(monthKey, (prev) => ({
      month: monthKey,
      status: prev?.status || 'Imported',
      updatedAt: new Date().toISOString(),
      updatedBy: displayUserName,
      hrFormulaConfirmed: prev?.hrFormulaConfirmed ?? false,
      confirmedDivisorLabel: prev?.confirmedDivisorLabel,
      employeeStatusOverrides: prev?.employeeStatusOverrides,
    }));

    setSelectedYearFilter(ceYearStr);
    setSelectedMonth(monthKey);
    setAddPeriodModalOpen(false);
    showToast(`เปิดใช้งานรอบบัญชี ${formatMonthThai(monthKey)} เรียบร้อยแล้ว`);
  };

  // --- Workflow Stage & Period Closing Handlers ---
  const handleChangeWorkflowStage = (nextStatus: OTPeriodWorkflowStatus) => {
    if (!isSingleMonth) {
      showToast('กรุณาเลือกเดือนเฉพาะ (เช่น มกราคม 2570) เพื่อปรับสถานะรอบเดือน');
      return;
    }
    if (isPeriodLocked && nextStatus !== 'Locked') {
      setUnlockModalOpen(true);
      return;
    }
    if (nextStatus === 'Locked') {
      setLockModalOpen(true);
      return;
    }
    const prevStatus = activeWorkflowStatus;
    upsertPeriodState(selectedMonth, (prev) => ({
      month: selectedMonth,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
      updatedBy: displayUserName,
      hrFormulaConfirmed: prev?.hrFormulaConfirmed ?? false,
      confirmedDivisorLabel: prev?.confirmedDivisorLabel,
      approvedBy: nextStatus === 'Approved' ? displayUserName : prev?.approvedBy,
      approvedAt: nextStatus === 'Approved' ? new Date().toISOString() : prev?.approvedAt,
      employeeStatusOverrides: prev?.employeeStatusOverrides,
    }));
    appendOtAuditLog({
      month: selectedMonth,
      actor: displayUserName,
      actionType: 'STATUS_CHANGE',
      targetRef: `รอบเดือน ${selectedMonth}`,
      previousValue: WORKFLOW_STATUS_META[prevStatus].labelTh,
      newValue: WORKFLOW_STATUS_META[nextStatus].labelTh,
      reason: `เปลี่ยนสถานะตรวจสอบรอบ OT ประจำเดือน ${formatMonthThai(selectedMonth)}`,
    });
    showToast(`อัปเดตสถานะรอบ ${formatMonthThai(selectedMonth)} เป็น "${WORKFLOW_STATUS_META[nextStatus].labelTh}" แล้ว`);
  };

  const handleChangeEmployeeStatus = (
    employeeCode: string,
    nextStatus: OTPeriodWorkflowStatus | 'AUTO',
    prevStatus: OTPeriodWorkflowStatus
  ) => {
    if (!isSingleMonth || isPeriodLocked) return;
    upsertPeriodState(selectedMonth, (prev) => {
      const nextOverrides = { ...(prev?.employeeStatusOverrides || {}) };
      if (nextStatus === 'AUTO') {
        delete nextOverrides[employeeCode];
      } else {
        nextOverrides[employeeCode] = nextStatus;
      }
      return {
        month: selectedMonth,
        status: prev?.status || activeWorkflowStatus,
        updatedAt: new Date().toISOString(),
        updatedBy: displayUserName,
        hrFormulaConfirmed: prev?.hrFormulaConfirmed ?? false,
        confirmedDivisorLabel: prev?.confirmedDivisorLabel,
        employeeStatusOverrides: nextOverrides,
      };
    });

    const newLabel =
      nextStatus === 'AUTO'
        ? 'คืนค่าตามสถานะรอบเดือน'
        : WORKFLOW_STATUS_META[nextStatus].labelTh;
    appendOtAuditLog({
      month: selectedMonth,
      actor: displayUserName,
      actionType: 'STATUS_CHANGE',
      targetRef: `รายคน: ${employeeCode} (${selectedMonth})`,
      previousValue: WORKFLOW_STATUS_META[prevStatus].labelTh,
      newValue: newLabel,
      reason: `HR โอนย้ายสถานะรายบุคคลเป็น "${newLabel}"`,
    });
    showToast(`เปลี่ยนสถานะพนักงาน ${employeeCode} เป็น "${newLabel}" แล้ว`);
  };

  const handleConfirmLockPeriod = () => {
    if (selectedMonth === 'ALL') return;
    const prevStatus = activeWorkflowStatus;
    const nowIso = new Date().toISOString();
    upsertPeriodState(selectedMonth, (prev) => ({
      month: selectedMonth,
      status: 'Locked',
      updatedAt: nowIso,
      updatedBy: displayUserName,
      approvedBy: prev?.approvedBy || displayUserName,
      approvedAt: prev?.approvedAt || nowIso,
      lockedAt: nowIso,
      hrFormulaConfirmed: prev?.hrFormulaConfirmed ?? true,
      confirmedDivisorLabel: prev?.confirmedDivisorLabel,
    }));
    appendOtAuditLog({
      month: selectedMonth,
      actor: displayUserName,
      actionType: 'STATUS_CHANGE',
      targetRef: `ปิดรอบ OT ${selectedMonth}`,
      previousValue: WORKFLOW_STATUS_META[prevStatus].labelTh,
      newValue: WORKFLOW_STATUS_META.Locked.labelTh,
      reason: `ยืนยันปิดรอบ OT รายเดือน ${formatMonthThai(selectedMonth)} (ยอดจ่ายสุทธิ ฿${formatMoney(ledger.totals.totalPay)})`,
    });
    setLockModalOpen(false);
    showToast(`ปิดล็อกรอบ OT ${formatMonthThai(selectedMonth)} เรียบร้อยแล้ว`);
  };

  const handleConfirmUnlockPeriod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockReason.trim() || selectedMonth === 'ALL') return;
    upsertPeriodState(selectedMonth, (prev) => ({
      month: selectedMonth,
      status: 'Pending Review',
      updatedAt: new Date().toISOString(),
      updatedBy: displayUserName,
      hrFormulaConfirmed: prev?.hrFormulaConfirmed ?? false,
      confirmedDivisorLabel: prev?.confirmedDivisorLabel,
      unlockReason: unlockReason.trim(),
    }));
    appendOtAuditLog({
      month: selectedMonth,
      actor: displayUserName,
      actionType: 'UNLOCK_PERIOD',
      targetRef: `ปลดล็อกรอบ ${selectedMonth}`,
      previousValue: WORKFLOW_STATUS_META.Locked.labelTh,
      newValue: WORKFLOW_STATUS_META['Pending Review'].labelTh,
      reason: unlockReason.trim(),
    });
    setUnlockReason('');
    setUnlockModalOpen(false);
    showToast(`ปลดล็อกรอบ ${formatMonthThai(selectedMonth)} พร้อมบันทึก Audit Log แล้ว`);
  };

  const handleExportFullExcel = () => {
    exportFullOTMonthlyReportExcel({
      month: selectedMonth,
      employeeSummaries: ledger.employeeSummaries,
      departmentSummaries: ledger.departmentSummaries,
      dailyRows: ledger.dailyRows,
      approvedRequests: otApprovedRequests.filter(
        (r) => selectedMonth === 'ALL' || r.workDate.startsWith(selectedMonth)
      ),
      manualAdjustments: otManualAdjustments.filter(
        (m) => m.active && (selectedMonth === 'ALL' || m.workDate.startsWith(selectedMonth))
      ),
      auditLogs: otAuditLogs.filter(
        (l) => selectedMonth === 'ALL' || l.month === selectedMonth || l.month === 'GLOBAL'
      ),
      holidays: otHolidays,
      settings: otFormulaSettings,
    });
    showToast(`ส่งออกรายงาน OT ครบทุกชีท (.xlsx) รอบ ${formatMonthThai(selectedMonth)} เรียบร้อยแล้ว`);
  };

  const criticalAnomaliesCount = ledger.dailyRows.filter(
    (r) =>
      r.anomalies.includes('MISSING_CHECK_OUT') ||
      r.anomalies.includes('MISSING_CHECK_IN') ||
      r.anomalies.includes('UNKNOWN_EMPLOYEE')
  ).length;

  const statusMeta = WORKFLOW_STATUS_META[activeWorkflowStatus];
  const divisorH = otFormulaSettings.wageDivisorHours ?? 7;
  const activeCompanyCode = activeShiftBasis === '9h' ? 'KHO' : 'KPOST';
  const activeShiftHours =
    activeShiftBasis === '9h' ? otFormulaSettings.shiftHours9 : otFormulaSettings.shiftHours8;

  const currentStageIdx = WORKFLOW_STAGES.indexOf(activeWorkflowStatus);
  const nextWorkflowStage: OTPeriodWorkflowStatus | null =
    currentStageIdx >= 0 && currentStageIdx < WORKFLOW_STAGES.length - 1
      ? WORKFLOW_STAGES[currentStageIdx + 1]
      : null;

  const supportedSheets = [
    '1. INPUT TIME',
    '2. INPUT OT อนุมัติ',
    '3. Manual',
    '4. คำนวณโอที DATA TIME',
    '5. 2. INPUT HOLIDAY',
    '6. STAFF',
    '7. สรุปโอทีรายคนรายเดือน',
    '8. Summary OT',
  ];

  const workspaceTabs = [
    {
      id: 'import' as const,
      step: '1',
      label: 'นำเข้าข้อมูล',
      hint: 'อัปโหลดไฟล์ Excel',
      icon: FileSpreadsheet,
      badge: undefined as number | undefined,
    },
    {
      id: 'attendance' as const,
      step: '2',
      label: 'ตรวจสอบเวลา',
      hint: 'เวลาสแกนเข้า–ออก',
      icon: Clock,
      badge: ledger.totals.anomalyRowsCount > 0 ? ledger.totals.anomalyRowsCount : undefined,
    },
    {
      id: 'approved' as const,
      step: '3',
      label: 'OT อนุมัติ',
      hint: 'คำขอที่อนุมัติแล้ว',
      icon: ClipboardCheck,
      badge: ledger.totals.overlapCount > 0 ? ledger.totals.overlapCount : undefined,
    },
    {
      id: 'calculation' as const,
      step: '4',
      label: 'คำนวณ & สูตร',
      hint: 'ตั้งค่าและทดสอบสูตร',
      icon: Calculator,
      badge: undefined as number | undefined,
    },
    {
      id: 'summary' as const,
      step: '5',
      label: 'สรุปรายเดือน',
      hint: 'สรุปรายคนและแผนก',
      icon: Users,
      badge: undefined as number | undefined,
    },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-5 max-w-[1440px] mx-auto">
      {/* Row 1: Balanced Page Header (Title on left, 2 clean actions on right) */}
      <header className="flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#D9E0E9]">
          <div className="min-w-0 max-w-2xl">
            <p className="font-label text-xs font-medium text-[#9E005D] tracking-wide">
              โมดูล 5 · ระบบคำนวณค่าล่วงเวลา (OT) · Kantana Holdings
            </p>
            <h1 className="font-title font-bold text-2xl sm:text-[30px] leading-tight text-[#161B22] mt-1">
              คำนวณ OT รายเดือน
            </h1>
            <p className="font-body text-sm text-[#4B5563] mt-1.5 leading-relaxed">
              จัดการข้อมูลสแกนเวลา ตรวจสอบคำขออนุมัติ และสรุปยอดจ่าย OT รายคนและรายแผนกครบในที่เดียว
              <button
                type="button"
                onClick={() => setShowSheetInfo((v) => !v)}
                className="ml-2 inline-flex items-center gap-1 text-xs font-label font-medium text-[#00468B] hover:underline whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showSheetInfo ? 'ซ่อนโครงสร้างไฟล์' : 'ดู 8 ชีทมาตรฐานที่รองรับ'}</span>
              </button>
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCalcInitialEmpCode(null);
                setCalcModalOpen(true);
              }}
              title="เปิดเครื่องคิดเลขสำหรับคำนวณเช็คความถูกต้องค่า OT รายคน"
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-[#C3CBD6] bg-white hover:bg-[#EFF3F8] text-sm font-label font-medium text-[#00468B] transition-colors whitespace-nowrap shrink-0"
            >
              <Calculator className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>เครื่องคิดเลข</span>
            </button>

            <button
              type="button"
              onClick={handleExportFullExcel}
              className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-[#00468B] text-white hover:bg-[#00356B] text-sm font-label font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Collapsible 8-Sheet Reference Info */}
        {showSheetInfo && (
          <div className="bg-[#F7F9FC] border border-[#D9E0E9] rounded-xl px-4 py-3 flex flex-col gap-2">
            <p className="font-label text-xs font-semibold text-[#161B22]">
              โครงสร้าง 8 ชีท Excel มาตรฐานที่ระบบรองรับการนำเข้าและส่งออก
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 font-mono text-xs text-[#424B57]">
              {supportedSheets.map((sheetName) => (
                <span key={sheetName} className="truncate">
                  {sheetName}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Row 2: Unified Context Toolbar (Period · Affiliate Company · Active Formula) */}
        <div className="bg-white border border-[#D9E0E9] rounded-xl px-4 py-3 flex flex-col xl:flex-row xl:items-center gap-4">
          {/* Group A: Period Selector */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs font-label font-semibold text-[#424B57] shrink-0">
              <CalendarDays className="w-4 h-4 text-[#00468B]" aria-hidden="true" />
              <span>รอบบัญชี</span>
            </div>

            <select
              value={selectedYearFilter}
              onChange={(e) => handleYearFilterChange(e.target.value)}
              aria-label="กรองปี"
              className="h-9 px-3 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] hover:bg-white text-xs font-label font-medium text-[#161B22] focus:outline-none focus:ring-2 focus:ring-[#00468B]/30"
            >
              <option value="ALL">ทุกปี (2568–2571+)</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  พ.ศ. {Number(y) + 543} ({y})
                </option>
              ))}
              <option value="__ADD_YEAR__">+ เพิ่มปี พ.ศ. อื่น...</option>
            </select>

            <select
              value={selectedMonth}
              onChange={(e) => handleMonthSelectChange(e.target.value)}
              aria-label="เลือกรอบเดือน"
              className="h-9 px-3 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] hover:bg-white text-xs font-label font-medium text-[#161B22] focus:outline-none focus:ring-2 focus:ring-[#00468B]/30"
            >
              {selectedYearFilter !== 'ALL' ? (
                <>
                  <optgroup label={`เดือนทั้งหมดของปี พ.ศ. ${Number(selectedYearFilter) + 543}`}>
                    {monthOptionsForSelectedYear.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthThai(m)}
                        {monthsWithDataSet.has(m) ? ' (มีข้อมูล)' : ''}
                      </option>
                    ))}
                  </optgroup>
                  <option value={selectedYearFilter}>
                    รวมทั้งปี พ.ศ. {Number(selectedYearFilter) + 543}
                  </option>
                </>
              ) : (
                <>
                  {activeDataMonths.length > 0 && (
                    <optgroup label="รอบเดือนที่มีข้อมูลแล้ว">
                      {activeDataMonths.map((m) => (
                        <option key={`data-${m}`} value={m}>
                          {formatMonthThai(m)} (มีข้อมูล)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {availableYears.map((y) => (
                    <optgroup key={y} label={`พ.ศ. ${Number(y) + 543} (${y}) — ทั้ง 12 เดือน`}>
                      {Array.from({ length: 12 }, (_, idx) => {
                        const m = `${y}-${String(idx + 1).padStart(2, '0')}`;
                        return (
                          <option key={m} value={m}>
                            {formatMonthThai(m)}
                            {monthsWithDataSet.has(m) ? ' •' : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  ))}
                  <option value="ALL">รวมทุกเดือนทุกปี</option>
                </>
              )}
              <option value="__ADD_PERIOD__">+ เพิ่มรอบเดือน / ปีอื่น...</option>
            </select>

            <button
              type="button"
              onClick={() => setAddPeriodModalOpen(true)}
              title="เพิ่มรอบเดือนหรือปี พ.ศ. ใหม่ (เช่น 2570, 2572)"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-dashed border-[#00468B]/45 bg-[#EFF3F8]/60 hover:bg-[#EFF3F8] text-xs font-label font-medium text-[#00468B] transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>เพิ่มปี/เดือน</span>
            </button>
          </div>

          <div className="hidden xl:block h-7 w-px bg-[#D9E0E9] shrink-0" aria-hidden="true" />

          {/* Group B: Affiliate Company & Shift Basis */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs font-label font-semibold text-[#424B57] shrink-0">
              <Building2 className="w-4 h-4 text-[#00468B]" aria-hidden="true" />
              <span>บริษัทในเครือ</span>
            </div>

            <div
              role="group"
              aria-label="เลือกบริษัทในเครือและเกณฑ์ชั่วโมงทำงาน OT"
              className="inline-flex items-center rounded-lg bg-[#EFF3F8] p-1 border border-[#D9E0E9]"
            >
              {(['8h', '9h'] as const).map((basis) => {
                const active = activeShiftBasis === basis;
                const companyCode = basis === '8h' ? 'KPOST' : 'KHO';
                const shiftHrs =
                  basis === '8h' ? otFormulaSettings.shiftHours8 : otFormulaSettings.shiftHours9;
                return (
                  <button
                    key={basis}
                    type="button"
                    onClick={() => setActiveShiftBasis(basis)}
                    title={`บริษัทในเครือ ${companyCode} — เกณฑ์ชั่วโมงทำงานปกติ K2: ${shiftHrs} ชม./วัน`}
                    className={`px-3 py-1.5 rounded-md text-xs font-label font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#00468B] shadow-sm font-semibold'
                        : 'text-[#424B57] hover:text-[#161B22]'
                    }`}
                  >
                    {`${companyCode} · ${shiftHrs} ชม.`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Summary: Active Formula Context */}
          <div className="xl:ml-auto flex items-center gap-2 text-xs text-[#4B5563] border-t xl:border-t-0 pt-2.5 xl:pt-0 border-[#EFF3F8]">
            <span>เกณฑ์ปัจจุบัน:</span>
            <span className="font-mono font-medium text-[#161B22] tabular-nums whitespace-nowrap">
              {activeCompanyCode} (K2={activeShiftHours} ชม.) · ÷{otFormulaSettings.daysPerMonth} ÷{divisorH} ÷60
            </span>
          </div>
        </div>
      </header>

      {/* Clean, Guided 7-Stage Workflow Bar */}
      <section
        aria-label="สถานะและการดำเนินงานรอบบัญชี OT"
        className="bg-white border border-[#D9E0E9] rounded-xl p-4 sm:p-5 flex flex-col gap-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-label text-xs font-medium text-[#4B5563]">
                สถานะรอบ {formatMonthThai(selectedMonth)}
              </span>
              <span className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${statusMeta.badgeClass}`}>
                {statusMeta.labelTh}
              </span>
              <button
                type="button"
                onClick={() => setShowStatusGuide((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-label font-medium text-[#00468B] hover:bg-[#EFF3F8] transition-colors whitespace-nowrap"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showStatusGuide ? 'ซ่อนคำอธิบายสถานะ' : 'คำอธิบายสถานะ'}</span>
              </button>
            </div>
            <p className="font-body text-xs sm:text-[13px] text-[#4B5563] leading-relaxed">
              {statusMeta.descriptionTh}
              <span className="text-[#00468B] font-medium inline-flex items-center gap-1 ml-1.5">
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{statusMeta.nextActionTh}</span>
              </span>
            </p>
          </div>

          {isSingleMonth && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isPeriodLocked ? (
                <>
                  {nextWorkflowStage && nextWorkflowStage !== 'Locked' && (
                    <button
                      type="button"
                      onClick={() => handleChangeWorkflowStage(nextWorkflowStage)}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#EFF3F8] hover:bg-[#DCE7F7] border border-[#00468B]/20 text-xs font-label font-semibold text-[#00468B] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>ไปขั้นถัดไป: {WORKFLOW_STATUS_META[nextWorkflowStage].labelTh}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleChangeWorkflowStage('Locked')}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#161B22] text-white hover:bg-[#27303D] text-xs font-label font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>ปิดรอบ OT รายเดือน</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setUnlockModalOpen(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] hover:bg-[#FECACA] text-xs font-label font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ปลดล็อกรอบเพื่อแก้ไข</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* 7-Stage Interactive Progress Stepper (single clear way to switch status) */}
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const meta = WORKFLOW_STATUS_META[stage];
              const isCurrent = activeWorkflowStatus === stage;
              const isPassed = meta.order < statusMeta.order;
              return (
                <button
                  key={stage}
                  type="button"
                  disabled={!isSingleMonth}
                  onClick={() => handleChangeWorkflowStage(stage)}
                  title={`${meta.labelTh}: ${meta.descriptionTh}`}
                  className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 text-left transition-colors disabled:cursor-default ${
                    isCurrent
                      ? 'border-[#00468B] bg-[#00468B] text-white font-semibold'
                      : isPassed
                      ? 'border-[#C3CBD6] bg-[#EFF3F8] text-[#161B22] hover:border-[#00468B]/60'
                      : 'border-[#E2E7EE] bg-[#F9FAFB] text-[#4B5563] hover:bg-[#EFF3F8] hover:border-[#C3CBD6]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full inline-flex items-center justify-center font-mono text-[10px] font-semibold shrink-0 ${
                      isCurrent
                        ? 'bg-white/20 text-white'
                        : isPassed
                        ? 'bg-[#00468B]/15 text-[#00468B]'
                        : 'bg-white border border-[#D9E0E9] text-[#6B7280]'
                    }`}
                  >
                    {isPassed ? <Check className="w-3 h-3" aria-hidden="true" /> : idx + 1}
                  </span>
                  <span className="truncate">{meta.labelTh}</span>
                </button>
              );
            })}
          </div>
          {isSingleMonth && !isPeriodLocked && (
            <p className="font-body text-[11px] text-[#6B7280]">
              คลิกที่ขั้นตอน 1–7 ด้านบน เพื่อสลับสถานะรอบเดือนนี้ได้โดยตรง
            </p>
          )}
        </div>

        {showStatusGuide && (
          <div className="pt-4 border-t border-[#E2E7EE] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const m = WORKFLOW_STATUS_META[stage];
              return (
                <div
                  key={stage}
                  className="p-3 rounded-lg bg-[#F7F9FC] border border-[#D9E0E9] flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#4B5563]">
                      ขั้นที่ {idx + 1}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${m.badgeClass}`}>
                      {m.labelTh}
                    </span>
                  </div>
                  <p className="text-xs text-[#161B22] leading-snug">{m.descriptionTh}</p>
                  <p className="text-[11px] text-[#00468B] leading-snug">
                    → {m.nextActionTh}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4 Balanced KPI Summary Cards */}
      <section aria-label="สรุปตัวเลขสำคัญประจำรอบ OT" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#D9E0E9] rounded-xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-[#4B5563]">
            <span className="font-label font-medium">ยอดจ่ายค่า OT สุทธิ</span>
            <Wallet className="w-4 h-4 text-[#00468B] shrink-0" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#00468B] tabular-nums tracking-tight">
            ฿{formatMoney(ledger.totals.totalPay)}
          </p>
          <p className="font-mono text-[11px] text-[#6B7280] tabular-nums pt-1 border-t border-[#F1F5F9]">
            1x: ฿{formatMoney(ledger.totals.pay1x)} · 1.5x: ฿{formatMoney(ledger.totals.pay15x)} · 3x: ฿{formatMoney(ledger.totals.pay3x)}
          </p>
        </div>

        <div className="bg-white border border-[#D9E0E9] rounded-xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-[#4B5563]">
            <span className="font-label font-medium">ชั่วโมง OT เบิกได้รวม</span>
            <Clock className="w-4 h-4 text-[#9E005D] shrink-0" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#161B22] tabular-nums tracking-tight">
            {minutesToHours(ledger.totals.totalOtMinutes).toFixed(2)}{' '}
            <span className="text-sm font-medium text-[#6B7280]">ชม.</span>
          </p>
          <p className="font-mono text-[11px] text-[#6B7280] tabular-nums pt-1 border-t border-[#F1F5F9]">
            1x: {minutesToHours(ledger.totals.ot1xMinutes).toFixed(2)} · 1.5x:{' '}
            {minutesToHours(ledger.totals.ot15xMinutes).toFixed(2)} · 3x:{' '}
            {minutesToHours(ledger.totals.ot3xMinutes).toFixed(2)} ชม.
          </p>
        </div>

        <div className="bg-white border border-[#D9E0E9] rounded-xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-[#4B5563]">
            <span className="font-label font-medium">พนักงานที่มี OT / ทั้งหมด</span>
            <Users className="w-4 h-4 text-[#00468B] shrink-0" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#161B22] tabular-nums tracking-tight">
            {ledger.totals.staffWithOtCount}{' '}
            <span className="text-sm font-medium text-[#6B7280]">/ {ledger.totals.staffCount} คน</span>
          </p>
          <p className="font-body text-[11px] text-[#6B7280] tabular-nums pt-1 border-t border-[#F1F5F9]">
            บันทึกการทำงาน {ledger.totals.workDaysCount} วัน · {ledger.departmentSummaries.length} แผนก
          </p>
        </div>

        <div className="bg-white border border-[#D9E0E9] rounded-xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs text-[#4B5563]">
            <span className="font-label font-medium">รายการผิดปกติ / แก้ไข Manual</span>
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                ledger.totals.anomalyRowsCount > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
              }`}
              aria-hidden="true"
            />
          </div>
          <p className="font-mono text-2xl font-bold text-[#161B22] tabular-nums tracking-tight">
            {ledger.totals.anomalyRowsCount}{' '}
            <span className="text-sm font-medium text-[#6B7280]">
              / {ledger.totals.manualAdjustedCount} รายการ
            </span>
          </p>
          <p className="font-body text-[11px] text-[#6B7280] tabular-nums pt-1 border-t border-[#F1F5F9]">
            {criticalAnomaliesCount > 0
              ? `ขาดเวลาสแกนสำคัญ ${criticalAnomaliesCount} รายการ`
              : 'ไม่พบข้อมูลสแกนตกหล่นสำคัญ'}
          </p>
        </div>
      </section>

      {/* Balanced 5-Step Workspace Segmented Navigation */}
      <nav
        aria-label="ส่วนการทำงานคำนวณ OT 5 ขั้นตอน"
        className="bg-[#EFF3F8] border border-[#D9E0E9] rounded-xl p-1.5 overflow-x-auto"
      >
        <div className="grid grid-cols-5 min-w-[680px] gap-1.5">
          {workspaceTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activePart === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActivePart(tab.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-left transition-colors ${
                  active
                    ? 'bg-white text-[#00468B] shadow-sm border border-[#C3CBD6]/80'
                    : 'text-[#424B57] hover:bg-white/60 hover:text-[#161B22] border border-transparent'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 ${
                    active ? 'bg-[#00468B] text-white' : 'bg-white text-[#424B57] border border-[#D9E0E9]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="font-label text-xs sm:text-[13px] font-semibold truncate">
                      {tab.step}. {tab.label}
                    </span>
                    {tab.badge !== undefined && (
                      <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold shrink-0 tabular-nums bg-[#FEE2E2] text-[#7F1D1D]">
                        {tab.badge}
                      </span>
                    )}
                  </span>
                  <span className="block font-body text-[11px] text-[#6B7280] truncate">
                    {tab.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Active Part Content */}
      {activePart === 'import' && (
        <OTImportPanel
          selectedMonth={selectedMonth}
          staff={otEmployees}
          isPeriodLocked={isPeriodLocked}
          onCommitWorkbook={handleCommitWorkbook}
          onResetOctoberDemo={handleResetOctoberDemo}
          onNavigateNext={() => setActivePart('attendance')}
        />
      )}

      {activePart === 'attendance' && (
        <OTAttendanceReviewPanel
          dailyRows={ledger.dailyRows}
          staff={otEmployees}
          selectedMonth={selectedMonth}
          isPeriodLocked={isPeriodLocked}
          onOpenManualModal={(row) => setManualModalRow(row)}
          onAddRawScan={handleAddRawScan}
          onDeleteAttendanceRows={handleDeleteAttendanceRows}
          onClearAllAttendance={handleClearAllAttendanceInPeriod}
        />
      )}

      {activePart === 'approved' && (
        <OTApprovedReviewPanel
          selectedMonth={selectedMonth}
          approvedRequests={otApprovedRequests}
          staff={otEmployees}
          isPeriodLocked={isPeriodLocked}
          onAddApprovedRequest={handleAddApprovedRequest}
          onUpdateApprovedRequest={handleUpdateApprovedRequest}
          onUpdateApprovalStatus={handleUpdateApprovalStatus}
          onDeleteApprovedRequest={handleDeleteApprovedRequest}
          onBulkDeleteApprovedRequests={handleBulkDeleteApprovedRequests}
          onClearAllApprovedRequests={handleClearAllApprovedRequestsInPeriod}
        />
      )}

      {activePart === 'calculation' && (
        <OTCalculationPanel
          selectedMonth={selectedMonth}
          activeShiftBasis={activeShiftBasis}
          dailyRows={ledger.dailyRows}
          formulaSettings={otFormulaSettings}
          holidays={otHolidays}
          staff={otEmployees}
          auditLogs={otAuditLogs}
          periodState={currentPeriodState}
          isPeriodLocked={isPeriodLocked}
          onOpenManualModal={(row) => setManualModalRow(row)}
          onSaveFormulaSettings={handleSaveFormulaSettings}
          onResetFormulaDefaults={handleResetFormulaDefaults}
          onSaveHoliday={handleSaveHoliday}
          onDeleteHoliday={handleDeleteHoliday}
          onResetHolidays={handleResetHolidays}
          onSaveStaff={handleSaveStaff}
          onDeleteStaff={(emp) => setDeleteStaffTarget(emp)}
          onBulkDeleteStaff={handleBulkDeleteStaff}
          onClearAllStaff={handleClearAllStaff}
        />
      )}

      {activePart === 'summary' && (
        <OTSummaryPanel
          selectedMonth={selectedMonth}
          employeeSummaries={ledger.employeeSummaries}
          departmentSummaries={ledger.departmentSummaries}
          staff={otEmployees}
          formulaSettings={otFormulaSettings}
          isPeriodLocked={isPeriodLocked}
          onExportFullExcel={handleExportFullExcel}
          onOpenManualModal={(row) => setManualModalRow(row)}
          onChangeEmployeeStatus={isSingleMonth ? handleChangeEmployeeStatus : undefined}
          onJumpToAttendance={() => setActivePart('attendance')}
          onSaveEmployee={handleSaveStaff}
          onDeleteEmployeesInPeriod={handleDeleteEmployeesInPeriod}
          onClearAllPeriodData={handleClearAllPeriodData}
          onOpenCalculator={(employeeCode) => {
            setCalcInitialEmpCode(employeeCode);
            setCalcModalOpen(true);
          }}
        />
      )}

      {/* Manual Adjustment Modal */}
      <OTManualModal
        open={Boolean(manualModalRow)}
        onClose={() => setManualModalRow(null)}
        row={manualModalRow}
        isPeriodLocked={isPeriodLocked}
        editorName={displayUserName}
        onSave={handleSaveManualAdjustment}
        onRevert={handleRevertManualAdjustment}
      />

      {/* Quick OT Verification Calculator Modal */}
      <OTQuickCalculatorModal
        open={calcModalOpen}
        onClose={() => setCalcModalOpen(false)}
        employeeSummaries={ledger.employeeSummaries}
        initialEmployeeCode={calcInitialEmpCode}
        formulaSettings={otFormulaSettings}
        activeShiftBasis={activeShiftBasis}
      />

      {/* Pre-Lock Period Validation Modal */}
      <Modal
        open={lockModalOpen}
        onClose={() => setLockModalOpen(false)}
        kicker="Period Closing Check"
        title={`ยืนยันปิดรอบ OT ประจำเดือน ${formatMonthThai(selectedMonth)}`}
        subtitle="ระบบตรวจสอบความสมบูรณ์ก่อนปิดล็อกรอบบัญชี เพื่อป้องกันการแก้ไขย้อนหลัง"
        maxWidthClass="max-w-lg"
      >
        <div className="px-6 py-5 flex flex-col gap-3 text-xs">
          <div
            className={`p-3 rounded-lg border flex items-start gap-2 ${
              criticalAnomaliesCount > 0
                ? 'bg-[#FEE2E2]/70 border-[#BA1A1A]/35 text-[#7F1D1D]'
                : 'bg-[#DCFCE7]/60 border-[#14532D]/30 text-[#14532D]'
            }`}
          >
            {criticalAnomaliesCount > 0 ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>
              รายการเวลาสแกนขาดข้อมูลสำคัญ / ไม่พบรหัสพนักงาน: <strong>{criticalAnomaliesCount} รายการ</strong>
              {criticalAnomaliesCount > 0 ? ' (แนะนำให้แก้ Manual ก่อนปิดรอบ)' : ' (เรียบร้อย)'}
            </span>
          </div>

          <div
            className={`p-3 rounded-lg border flex items-start gap-2 ${
              currentPeriodState?.hrFormulaConfirmed
                ? 'bg-[#DCFCE7]/60 border-[#14532D]/30 text-[#14532D]'
                : 'bg-[#FEF3C7]/70 border-[#D97706]/40 text-[#78350F]'
            }`}
          >
            {currentPeriodState?.hrFormulaConfirmed ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>
              การยืนยันตัวหารค่าแรงของฝ่าย HR:{' '}
              <strong>
                {currentPeriodState?.hrFormulaConfirmed
                  ? `ยืนยันแล้ว (${currentPeriodState.confirmedDivisorLabel})`
                  : `ยังไม่ได้กดยืนยัน (กำลังใช้ ÷${otFormulaSettings.daysPerMonth}÷${divisorH}÷60)`}
              </strong>
            </span>
          </div>

          <div className="p-3.5 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] font-mono tabular-nums flex flex-col gap-1">
            <span>พนักงานทั้งหมด: {ledger.totals.staffCount} คน (มี OT {ledger.totals.staffWithOtCount} คน)</span>
            <span>รวมชั่วโมง OT เบิกได้: {minutesToHours(ledger.totals.totalOtMinutes).toFixed(2)} ชม.</span>
            <span className="font-semibold text-[#00468B]">
              ยอดจ่ายรวมสุทธิ: ฿{formatMoney(ledger.totals.totalPay)}
            </span>
          </div>
        </div>
        <footer className="flex items-center justify-end gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
          <button
            type="button"
            onClick={() => setLockModalOpen(false)}
            className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22]"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={handleConfirmLockPeriod}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#161B22] text-white text-xs font-label font-medium hover:opacity-90"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ยืนยันปิดรอบ OT (Locked)</span>
          </button>
        </footer>
      </Modal>

      {/* Unlock Period Modal (Mandatory Reason + Audit Log) */}
      <Modal
        open={unlockModalOpen}
        onClose={() => setUnlockModalOpen(false)}
        kicker="Audit-Protected Unlock"
        title={`ปลดล็อกรอบ OT ${formatMonthThai(selectedMonth)}`}
        subtitle="การปลดล็อกรอบที่ปิดแล้วจะถูกบันทึกผู้ดำเนินการ วันเวลา และเหตุผลลงใน Audit Log"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmUnlockPeriod}>
          <div className="px-6 py-5 flex flex-col gap-3">
            <label className="block font-label text-xs font-medium text-[#161B22]">
              เหตุผลในการปลดล็อกรอบบัญชี (บังคับกรอก) *
            </label>
            <textarea
              rows={3}
              required
              value={unlockReason}
              onChange={(e) => setUnlockReason(e.target.value)}
              placeholder="เช่น หัวหน้างานส่งใบอนุมัติ OT เพิ่มเติมของฝ่ายผลิตหลังปิดรอบ"
              className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
            />
          </div>
          <footer className="flex items-center justify-end gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setUnlockModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#BA1A1A] text-white text-xs font-label font-medium hover:opacity-90"
            >
              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ยืนยันปลดล็อกรอบ</span>
            </button>
          </footer>
        </form>
      </Modal>

      {/* Delete Staff Confirm Modal */}
      <Modal
        open={Boolean(deleteStaffTarget)}
        onClose={() => setDeleteStaffTarget(null)}
        role="alertdialog"
        kicker="STAFF Directory"
        title="ยืนยันการลบพนักงานออกจากทะเบียน STAFF?"
        subtitle={
          deleteStaffTarget
            ? `${deleteStaffTarget.employeeCode} — ${
                deleteStaffTarget.employeeNameTh || deleteStaffTarget.employeeName
              }`
            : ''
        }
        maxWidthClass="max-w-md"
      >
        <div className="px-6 py-4 text-xs text-[#424B57]">
          ข้อมูลสแกนเวลาเดิมในอดีตจะยังคงอยู่ แต่จะขึ้นแจ้งเตือนว่าไม่พบรหัสพนักงานใน STAFF
        </div>
        <footer className="flex items-center justify-end gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
          <button
            type="button"
            onClick={() => setDeleteStaffTarget(null)}
            className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22]"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={confirmDeleteStaff}
            className="px-4 py-2 rounded-lg bg-[#BA1A1A] text-white text-xs font-label font-medium hover:opacity-90"
          >
            ยืนยันลบพนักงาน
          </button>
        </footer>
      </Modal>
      {/* Add Custom Year / Month Period Modal */}
      <Modal
        open={addPeriodModalOpen}
        onClose={() => setAddPeriodModalOpen(false)}
        kicker="Add Payroll Period"
        title="เพิ่มรอบเดือน / ปี พ.ศ. อื่นสำหรับคำนวณ OT"
        subtitle="ระบุปี พ.ศ. (เช่น 2570, 2571, 2572) และเดือนที่ต้องการ เพื่อสร้างรอบบัญชีใหม่ทันที"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateCustomPeriod}>
          <div className="px-6 py-5 flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  ปี (พ.ศ. หรือ ค.ศ.) *
                </label>
                <input
                  type="number"
                  required
                  min={2020}
                  max={2650}
                  value={customYearBe}
                  onChange={(e) => setCustomYearBe(e.target.value)}
                  placeholder="2570"
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22] tabular-nums"
                />
                <p className="font-mono text-[11px] text-[#424B57] mt-1">
                  {Number(customYearBe) > 2400
                    ? `ตรงกับ ค.ศ. ${Number(customYearBe) - 543}`
                    : `ตรงกับ พ.ศ. ${Number(customYearBe) + 543}`}
                </p>
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  เดือน *
                </label>
                <select
                  value={customMonthNum}
                  onChange={(e) => setCustomMonthNum(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
                >
                  {THAI_MONTH_NAMES.map((name, idx) => {
                    const mm = String(idx + 1).padStart(2, '0');
                    return (
                      <option key={mm} value={mm}>
                        {name}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
            <p className="text-xs text-[#424B57] bg-[#EFF3F8] p-3 rounded-lg border border-[#C3CBD6]">
              หมายเหตุ: หากอัปโหลดไฟล์ Excel ที่มีวันที่ของปี พ.ศ. 2570 หรือปีอื่นๆ ระบบจะสร้างและเปิดรอบเดือนนั้นให้อัตโนมัติด้วยเช่นกัน
            </p>
          </div>
          <footer className="flex items-center justify-end gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setAddPeriodModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B]"
            >
              <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>เปิดใช้งานรอบเดือนนี้</span>
            </button>
          </footer>
        </form>
      </Modal>
    </div>
  );
};
