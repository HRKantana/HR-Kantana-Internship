import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  FlaskConical,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sliders,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { Modal } from '../Modal';
import {
  OTAuditLogEntry,
  OTDailyCalculationRow,
  OTEmployee,
  OTEmployeeType,
  OTFormulaSettings,
  OTHoliday,
  OTPeriodState,
  OTRoundingMode,
} from '../../types';
import {
  OTTestCaseResult,
  minutesToHours,
  runOTBuiltInTestCases,
} from '../../utils/otEngine';

interface OTCalculationPanelProps {
  selectedMonth: string;
  activeShiftBasis: '8h' | '9h';
  dailyRows: OTDailyCalculationRow[];
  formulaSettings: OTFormulaSettings;
  holidays: OTHoliday[];
  staff: OTEmployee[];
  auditLogs: OTAuditLogEntry[];
  periodState?: OTPeriodState;
  isPeriodLocked: boolean;
  onOpenManualModal: (row: OTDailyCalculationRow) => void;
  onSaveFormulaSettings: (next: OTFormulaSettings, confirmHr: boolean) => void;
  onResetFormulaDefaults: () => void;
  onSaveHoliday: (payload: { id: number | null; date: string; name: string }) => void;
  onDeleteHoliday: (id: number) => void;
  onResetHolidays: () => void;
  onSaveStaff: (payload: {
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
  }) => void;
  onDeleteStaff: (emp: OTEmployee) => void;
  onBulkDeleteStaff?: (ids: number[]) => void;
  onClearAllStaff?: () => void;
}

type Part4SubView = 'data_time' | 'settings_staff' | 'test_cases' | 'audit_log';

function formatMoney(v: number): string {
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const OTCalculationPanel: React.FC<OTCalculationPanelProps> = ({
  selectedMonth,
  activeShiftBasis,
  dailyRows,
  formulaSettings,
  holidays,
  staff,
  auditLogs,
  periodState,
  isPeriodLocked,
  onOpenManualModal,
  onSaveFormulaSettings,
  onResetFormulaDefaults,
  onSaveHoliday,
  onDeleteHoliday,
  onResetHolidays,
  onSaveStaff,
  onDeleteStaff,
  onBulkDeleteStaff,
  onClearAllStaff,
}) => {
  const [subView, setSubView] = useState<Part4SubView>('data_time');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyOtRows, setOnlyOtRows] = useState<boolean>(false);

  // Formula settings local draft
  const [draft, setDraft] = useState<OTFormulaSettings>(formulaSettings);

  // Holiday form state
  const [editingHolidayId, setEditingHolidayId] = useState<number | null>(null);
  const [holidayDate, setHolidayDate] = useState<string>('2026-10-23');
  const [holidayName, setHolidayName] = useState<string>('');

  // Staff modal & bulk delete state
  const [staffModalOpen, setStaffModalOpen] = useState<boolean>(false);
  const [editingStaffId, setEditingStaffId] = useState<number | null>(null);
  const [sOldCode, setSOldCode] = useState<string>('');
  const [sCode, setSCode] = useState<string>('');
  const [sName, setSName] = useState<string>('');
  const [sPosition, setSPosition] = useState<string>('');
  const [sDept, setSDept] = useState<string>('');
  const [sType, setSType] = useState<OTEmployeeType>('monthly');
  const [sSalary, setSSalary] = useState<string>('25000');
  const [sCompany, setSCompany] = useState<string>('KPOST');
  const [sShift, setSShift] = useState<'8h' | '9h'>('8h');
  const [syncRename, setSyncRename] = useState<boolean>(true);
  const [staffSearch, setStaffSearch] = useState<string>('');
  const [selectedStaffIds, setSelectedStaffIds] = useState<number[]>([]);
  const [staffDeleteConfirm, setStaffDeleteConfirm] = useState<
    { mode: 'selected'; ids: number[] } | { mode: 'all'; ids: number[] } | null
  >(null);

  // Keep draft synchronized if settings reset externally
  React.useEffect(() => {
    setDraft(formulaSettings);
  }, [formulaSettings]);

  const filteredDailyRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dailyRows.filter((r) => {
      if (onlyOtRows && r.scanOtMinutes === 0 && r.claimableOtMinutes === 0) return false;
      if (!q) return true;
      return (
        r.employeeCode.toLowerCase().includes(q) ||
        r.employeeName.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.workDate.includes(q)
      );
    });
  }, [dailyRows, onlyOtRows, searchQuery]);

  const sortedHolidays = useMemo(
    () => [...holidays].sort((a, b) => a.date.localeCompare(b.date)),
    [holidays]
  );

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (s) =>
        s.employeeCode.toLowerCase().includes(q) ||
        (s.employeeNameTh || s.employeeName).toLowerCase().includes(q) ||
        (s.departmentTh || s.department).toLowerCase().includes(q) ||
        (s.positionTh || s.position || '').toLowerCase().includes(q)
    );
  }, [staff, staffSearch]);

  const monthAuditLogs = useMemo(() => {
    return auditLogs.filter(
      (log) =>
        selectedMonth === 'ALL' || log.month === selectedMonth || log.month === 'GLOBAL'
    );
  }, [auditLogs, selectedMonth]);

  const testCaseResults = useMemo<OTTestCaseResult[]>(
    () => runOTBuiltInTestCases(formulaSettings),
    [formulaSettings]
  );
  const passedCasesCount = testCaseResults.filter((c) => c.passed).length;

  const activeDivisorHours = formulaSettings.wageDivisorHours ?? 7;
  const activeK2Hours =
    activeShiftBasis === '9h' ? formulaSettings.shiftHours9 : formulaSettings.shiftHours8;

  const openAddStaff = () => {
    setEditingStaffId(null);
    setSOldCode('');
    setSCode(`KTN-${101 + staff.length}`);
    setSName('');
    setSPosition('');
    setSDept('');
    setSType('monthly');
    setSSalary('25000');
    setSCompany(activeShiftBasis === '9h' ? 'KHO' : 'KPOST');
    setSShift(activeShiftBasis);
    setSyncRename(true);
    setStaffModalOpen(true);
  };

  const openEditStaff = (emp: OTEmployee) => {
    setEditingStaffId(emp.id);
    setSOldCode(emp.employeeCode);
    setSCode(emp.employeeCode);
    setSName(emp.employeeNameTh || emp.employeeName);
    setSPosition(emp.positionTh || emp.position || '');
    setSDept(emp.departmentTh || emp.department);
    setSType(emp.employeeType);
    setSSalary(String(emp.baseSalary));
    setSCompany(emp.affiliateCompany || (emp.defaultShiftMode === '9h' ? 'KHO' : 'KPOST'));
    setSShift(emp.defaultShiftMode);
    setSyncRename(true);
    setStaffModalOpen(true);
  };

  const handleStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sCode.trim() || !sName.trim()) return;
    onSaveStaff({
      id: editingStaffId,
      oldEmployeeCode: sOldCode || undefined,
      employeeCode: sCode.trim(),
      employeeName: sName.trim(),
      position: sPosition.trim() || 'พนักงาน',
      department: sDept.trim() || 'ฝ่ายปฏิบัติการ',
      affiliateCompany: sCompany,
      employeeType: sType,
      baseSalary: Math.max(0, Number(sSalary) || 0),
      defaultShiftMode: sShift,
      syncRename,
    });
    setStaffModalOpen(false);
  };

  const handleHolidaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayDate || !holidayName.trim()) return;
    onSaveHoliday({ id: editingHolidayId, date: holidayDate, name: holidayName.trim() });
    setEditingHolidayId(null);
    setHolidayName('');
  };

  return (
    <section aria-label="ส่วนที่ 4 คำนวณ OT และตั้งค่าสูตร" className="flex flex-col gap-4">
      {/* Sub-navigation bar inside Part 4 */}
      <div className="bg-white border border-[#C3CBD6] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-medium text-[#00468B]">
            ส่วนที่ 4 · คำนวณโอที DATA TIME · ตั้งค่าสูตร & ตัวหาร HR · ชุดทดสอบ 12 กรณี
          </p>
          <p className="font-body text-xs text-[#424B57] mt-0.5">
            บริษัทในเครือ: {activeShiftBasis === '9h' ? 'KHO' : 'KPOST'} · ปกติ K2 = {activeK2Hours} ชม./วัน · คอลัมน์ AB = MIN(OT สแกน, OT อนุมัติ) · ตัวหารอัตรา/นาที = เงินเดือน ÷{' '}
            {formulaSettings.daysPerMonth} ÷ {activeDivisorHours} ÷ 60
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              {
                id: 'data_time',
                label: `ตารางคำนวณ DATA TIME (${dailyRows.length})`,
                icon: Sliders,
              },
              {
                id: 'settings_staff',
                label: 'ตั้งค่าสูตร · วันหยุด · STAFF',
                icon: Settings2,
              },
              {
                id: 'test_cases',
                label: `ชุดทดสอบ 12 กรณี (${passedCasesCount}/12)`,
                icon: FlaskConical,
              },
              {
                id: 'audit_log',
                label: `Audit Log (${monthAuditLogs.length})`,
                icon: History,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-label font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#00468B] text-white'
                    : 'bg-[#EFF3F8] text-[#161B22] hover:bg-[#DCE7F7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* HR Confirmation Alert Banner if not yet confirmed for this month */}
      {!periodState?.hrFormulaConfirmed && (
        <div className="p-4 rounded-xl bg-[#FEF3C7]/70 border border-[#D97706]/45 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs text-[#78350F]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-title font-semibold text-sm text-[#78350F]">
                ข้อสังเกตจากสูตรไฟล์ Excel ที่ต้องให้ฝ่าย HR ยืนยันก่อนปิดรอบเดือน
              </p>
              <p className="mt-0.5 leading-relaxed">
                ในไฟล์ Excel ต้นฉบับ พบว่าชั่วโมงทำงานปกติ (K2) กำหนดเป็น <strong>8 ชั่วโมง</strong>{' '}
                แต่สูตรคำนวณค่าแรงต่อนาทีใช้อัตรา <strong>เงินเดือน ÷ 30 ÷ 7 ÷ 60</strong> (ตัวหาร 7 ชม. แทนที่จะเป็น 8 ชม.)
                และวันทำงานปกติให้หักพัก 60 นาที (08:30/09:00–18:00) — กรุณาตรวจสอบในแท็บ “ตั้งค่าสูตร” และกดยืนยันตัวหารก่อนปิดล็อกรอบเดือน
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubView('settings_staff')}
            className="px-3.5 py-2 rounded-lg bg-[#78350F] text-white font-label text-xs font-medium hover:opacity-90 shrink-0 whitespace-nowrap"
          >
            ตรวจสอบ & ยืนยันสูตร HR →
          </button>
        </div>
      )}

      {/* SUBVIEW A: DATA TIME STEP-BY-STEP TABLE */}
      {subView === 'data_time' && (
        <div className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#C3CBD6] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-[#424B57] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหารหัส / ชื่อ / วันที่..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs text-[#161B22] w-52"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#161B22] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyOtRows}
                  onChange={(e) => setOnlyOtRows(e.target.checked)}
                  className="rounded text-[#00468B]"
                />
                <span>แสดงเฉพาะวันที่มี OT สแกนหรือเบิกได้</span>
              </label>
            </div>
            <p className="font-mono text-[11px] text-[#424B57] tabular-nums">
              AF–AH (OT สแกน) → AB = MIN(สแกน, อนุมัติ) → AK–AM (แยก 1x / 1.5x / 3x)
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#EFF3F8] border-b border-[#C3CBD6] font-label text-[11px] font-semibold text-[#424B57]">
                  <th className="py-3 px-3 whitespace-nowrap">วันที่ / ประเภท</th>
                  <th className="py-3 px-3">พนักงาน</th>
                  <th className="py-3 px-3 whitespace-nowrap">เวลา (จริง)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">จริง / ปกติ K2</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">OT สแกน</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">OT อนุมัติ</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap bg-[#E0EEFF]/45 text-[#00468B]">
                    เบิกได้ (AB)
                  </th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">1x (ชม.)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">1.5x (ชม.)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">3x (ชม.)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">บาท/นาที</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">เป็นเงิน (บาท)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Manual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3CBD6]/70 text-xs">
                {filteredDailyRows.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="py-10 text-center text-sm text-[#424B57]">
                      ไม่พบข้อมูลคำนวณรายวันในรอบเดือนที่เลือก
                    </td>
                  </tr>
                ) : (
                  filteredDailyRows.map((r) => (
                    <tr key={r.rowKey} className="hover:bg-[#F7F9FC] transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-mono text-[#161B22] tabular-nums">{r.workDate}</span>
                        <p className="text-[10px] text-[#424B57]">
                          {r.dayType === 'Holiday'
                            ? 'วันหยุด'
                            : r.dayType === 'Sunday'
                            ? 'วันอาทิตย์'
                            : 'วันปกติ'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 min-w-[165px]">
                        <span className="font-mono font-semibold text-[#00468B]">
                          {r.employeeCode}
                        </span>
                        <p className="font-medium text-[#161B22] truncate max-w-[190px]">
                          {r.employeeName}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 font-mono whitespace-nowrap tabular-nums">
                        <span>
                          {r.effectiveCheckIn || '—'}–{r.effectiveCheckOut || 'ว่าง'}
                        </span>
                        <p className="text-[10px] text-[#424B57]">
                          สุทธิ {minutesToHours(r.actualMinutes).toFixed(2)} ชม.
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums">
                        {minutesToHours(r.actualMinutes).toFixed(2)} /{' '}
                        {minutesToHours(r.normalWorkMinutes).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums">
                        {minutesToHours(r.scanOtMinutes).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums">
                        <span>{minutesToHours(r.approvedOtMinutes).toFixed(2)}</span>
                        {r.hasApprovedOverlap && (
                          <p className="text-[10px] text-[#78350F]">ตัดซ้อนทับแล้ว</p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#00468B] bg-[#E0EEFF]/25 whitespace-nowrap tabular-nums">
                        {minutesToHours(r.claimableOtMinutes).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums">
                        {r.ot1xMinutes > 0 ? minutesToHours(r.ot1xMinutes).toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums">
                        {r.ot15xMinutes > 0 ? minutesToHours(r.ot15xMinutes).toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums">
                        {r.ot3xMinutes > 0 ? minutesToHours(r.ot3xMinutes).toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#424B57] whitespace-nowrap tabular-nums">
                        {r.ratePerMinute.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#161B22] whitespace-nowrap tabular-nums">
                        ฿{formatMoney(r.totalPay)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenManualModal(r)}
                          className={`px-2.5 py-1 rounded text-[11px] font-label font-medium whitespace-nowrap ${
                            r.hasManualAdjustment
                              ? 'bg-[#E0EEFF] text-[#00468B]'
                              : 'bg-[#EFF3F8] text-[#161B22] hover:bg-[#DCE7F7]'
                          }`}
                        >
                          {r.hasManualAdjustment ? 'Manual' : 'แก้ไข'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW B: FORMULA SETTINGS, HOLIDAYS, STAFF & HR CONFIRMATION */}
      {subView === 'settings_staff' && (
        <div className="flex flex-col gap-5">
          {/* 1. Formula Settings + HR Confirmation */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveFormulaSettings(draft, true);
            }}
            className="bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#C3CBD6]">
              <div>
                <h3 className="font-title font-semibold text-base text-[#161B22]">
                  ตั้งค่าสูตรคำนวณค่า OT และจุดยืนยันสูตรสำหรับฝ่าย HR
                </h3>
                <p className="font-body text-xs text-[#424B57]">
                  ปรับเกณฑ์ชั่วโมงปกติ K2 (8/9 ชม.) · ตัวหารรายวัน (30) · ตัวหารชั่วโมงคิดเงิน (7 ตาม Excel หรือ 8 ตาม พ.ร.บ.) · กติกาหักพักและปัดเศษ
                </p>
              </div>
              <button
                type="button"
                disabled={isPeriodLocked}
                onClick={onResetFormulaDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFF3F8] text-xs font-label font-medium text-[#161B22] hover:bg-[#DCE7F7] disabled:opacity-45 shrink-0 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>คืนค่าเริ่มต้น Excel (30 / 7 / 60)</span>
              </button>
            </div>

            {/* HR Wage Divisor Decision Box */}
            <div className="p-4 rounded-xl bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-title font-semibold text-sm text-[#161B22]">
                  1) เลือกตัวหารฐานค่าแรงต่อนาที (จุดที่พบในสูตร Excel ต้นฉบับ)
                </span>
                {periodState?.hrFormulaConfirmed ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#DCFCE7] text-[#14532D] text-xs font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    HR ยืนยันแล้ว ({periodState.confirmedDivisorLabel})
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded bg-[#FEF3C7] text-[#78350F] text-xs font-medium">
                    รอ HR กดยืนยันสูตรด้านล่าง
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <label
                  className={`p-3.5 rounded-lg border cursor-pointer flex items-start gap-2.5 ${
                    (draft.wageDivisorHours ?? 7) === 7
                      ? 'bg-white border-[#00468B] ring-1 ring-[#00468B]'
                      : 'bg-white/60 border-[#C3CBD6]'
                  }`}
                >
                  <input
                    type="radio"
                    name="wage-divisor"
                    disabled={isPeriodLocked}
                    checked={(draft.wageDivisorHours ?? 7) === 7}
                    onChange={() => setDraft({ ...draft, wageDivisorHours: 7 })}
                    className="mt-0.5 text-[#00468B]"
                  />
                  <div>
                    <p className="font-semibold text-[#161B22]">
                      ตัวหาร 7 ชั่วโมง (ตามสูตรในไฟล์ Excel Kantana)
                    </p>
                    <p className="font-mono text-[11px] text-[#00468B] mt-0.5">
                      เงินเดือน ÷ 30 ÷ 7 ÷ 60 (ฐาน 21,000 = 1.6667 บ./นาที)
                    </p>
                    <p className="text-[11px] text-[#424B57] mt-0.5">
                      ตรงกับตัวเลขในชีท “สรุปโอทีรายคนรายเดือน” ของไฟล์แนบ 100%
                    </p>
                  </div>
                </label>

                <label
                  className={`p-3.5 rounded-lg border cursor-pointer flex items-start gap-2.5 ${
                    draft.wageDivisorHours === 8
                      ? 'bg-white border-[#00468B] ring-1 ring-[#00468B]'
                      : 'bg-white/60 border-[#C3CBD6]'
                  }`}
                >
                  <input
                    type="radio"
                    name="wage-divisor"
                    disabled={isPeriodLocked}
                    checked={draft.wageDivisorHours === 8}
                    onChange={() => setDraft({ ...draft, wageDivisorHours: 8 })}
                    className="mt-0.5 text-[#00468B]"
                  />
                  <div>
                    <p className="font-semibold text-[#161B22]">
                      ตัวหาร 8 ชั่วโมง (ตรงตามค่า K2 และ พ.ร.บ. แรงงาน)
                    </p>
                    <p className="font-mono text-[11px] text-[#9E005D] mt-0.5">
                      เงินเดือน ÷ 30 ÷ 8 ÷ 60 (ฐาน 21,000 = 1.4583 บ./นาที)
                    </p>
                    <p className="text-[11px] text-[#424B57] mt-0.5">
                      ใช้กรณีฝ่าย HR ต้องการปรับฐานคิดเงินให้เท่าชั่วโมงทำงานปกติ K2 = 8 ชม.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* Numeric Formula Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-label font-medium text-[#161B22] mb-1">
                  จำนวนวันต่อเดือน
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  disabled={isPeriodLocked}
                  value={draft.daysPerMonth}
                  onChange={(e) => setDraft({ ...draft, daysPerMonth: Number(e.target.value) || 30 })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-label font-medium text-[#161B22] mb-1">
                  ชั่วโมงปกติ K2 · KPOST (8 ชม.)
                </label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  step={0.5}
                  disabled={isPeriodLocked}
                  value={draft.shiftHours8}
                  onChange={(e) => setDraft({ ...draft, shiftHours8: Number(e.target.value) || 8 })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-label font-medium text-[#161B22] mb-1">
                  ชั่วโมงปกติ K2 · KHO (9 ชม.)
                </label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  step={0.5}
                  disabled={isPeriodLocked}
                  value={draft.shiftHours9}
                  onChange={(e) => setDraft({ ...draft, shiftHours9: Number(e.target.value) || 9 })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-label font-medium text-[#161B22] mb-1">
                  หักเวลาพักกลางวัน (นาที)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  step={15}
                  disabled={isPeriodLocked}
                  value={draft.breakMinutes ?? 60}
                  onChange={(e) => setDraft({ ...draft, breakMinutes: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block font-label font-medium text-[#161B22] mb-1">
                  ตัวคูณวันทำงานปกติ (x)
                </label>
                <input
                  type="number"
                  step={0.1}
                  disabled={isPeriodLocked}
                  value={draft.weekdayMultiplier}
                  onChange={(e) =>
                    setDraft({ ...draft, weekdayMultiplier: Number(e.target.value) || 1.5 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-label font-medium text-[#161B22] mb-1">
                  ตัวคูณวันหยุดในกะ (1x)
                </label>
                <input
                  type="number"
                  step={0.1}
                  disabled={isPeriodLocked}
                  value={draft.holidayMonthlyMultiplier}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      holidayMonthlyMultiplier: Number(e.target.value) || 1.0,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-label font-medium text-[#161B22] mb-1">
                  ตัวคูณ OT วันหยุดเกินกะ (3x)
                </label>
                <input
                  type="number"
                  step={0.1}
                  disabled={isPeriodLocked}
                  value={draft.holidayOtMultiplier}
                  onChange={(e) =>
                    setDraft({ ...draft, holidayOtMultiplier: Number(e.target.value) || 3.0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-label font-medium text-[#161B22] mb-1">
                  การปัดเศษเวลา OT
                </label>
                <select
                  disabled={isPeriodLocked}
                  value={draft.roundingMode || 'none'}
                  onChange={(e) =>
                    setDraft({ ...draft, roundingMode: e.target.value as OTRoundingMode })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC]"
                >
                  <option value="none">ไม่ปัดเศษ (คิดตรงตามนาที)</option>
                  <option value="floor_15m">ปัดลงทุก 15 นาที</option>
                  <option value="floor_30m">ปัดลงทุก 30 นาที</option>
                  <option value="round_hour">ปัดเป็นชั่วโมงเต็ม</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#C3CBD6]">
              <div className="flex flex-wrap items-center gap-5 text-xs text-[#161B22]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isPeriodLocked}
                    checked={draft.sundayIsHoliday}
                    onChange={(e) => setDraft({ ...draft, sundayIsHoliday: e.target.checked })}
                    className="rounded text-[#00468B]"
                  />
                  <span>กำหนดวันอาทิตย์เป็นวันหยุด (ชั่วโมงปกติ = 0)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isPeriodLocked}
                    checked={draft.saturdayIsHoliday}
                    onChange={(e) => setDraft({ ...draft, saturdayIsHoliday: e.target.checked })}
                    className="rounded text-[#00468B]"
                  />
                  <span>กำหนดวันเสาร์เป็นวันหยุดด้วย</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isPeriodLocked}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B] disabled:opacity-45 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>บันทึกสูตร & ยืนยันเกณฑ์ HR ประจำรอบเดือน</span>
              </button>
            </div>
          </form>

          {/* 2. Two-column bottom: Holidays CRUD + STAFF Directory CRUD */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* 2. INPUT HOLIDAY */}
            <div className="lg:col-span-5 bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#C3CBD6]">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-[#9E005D]" aria-hidden="true" />
                  <h3 className="font-title font-semibold text-sm text-[#161B22]">
                    2. INPUT HOLIDAY ({sortedHolidays.length} วัน)
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={isPeriodLocked}
                  onClick={onResetHolidays}
                  className="text-xs font-label text-[#00468B] hover:underline disabled:opacity-45"
                >
                  คืนค่าเริ่มต้น
                </button>
              </div>

              <form onSubmit={handleHolidaySubmit} className="grid grid-cols-12 gap-2">
                <input
                  type="date"
                  required
                  disabled={isPeriodLocked}
                  value={holidayDate}
                  onChange={(e) => setHolidayDate(e.target.value)}
                  className="col-span-5 px-2.5 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-xs"
                />
                <input
                  type="text"
                  required
                  disabled={isPeriodLocked}
                  value={holidayName}
                  onChange={(e) => setHolidayName(e.target.value)}
                  placeholder="ชื่อวันหยุด..."
                  className="col-span-5 px-2.5 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                />
                <button
                  type="submit"
                  disabled={isPeriodLocked}
                  className="col-span-2 px-2 py-1.5 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B] disabled:opacity-45"
                >
                  {editingHolidayId ? 'บันทึก' : 'เพิ่ม'}
                </button>
              </form>

              <div className="max-h-72 overflow-y-auto divide-y divide-[#C3CBD6]/70 border border-[#C3CBD6] rounded-lg">
                {sortedHolidays.map((h) => (
                  <div
                    key={h.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#F7F9FC]"
                  >
                    <div>
                      <span className="font-mono font-medium text-[#9E005D] tabular-nums">
                        {h.date}
                      </span>
                      <span className="ml-2 text-[#161B22]">{h.nameTh || h.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isPeriodLocked}
                        onClick={() => {
                          setEditingHolidayId(h.id);
                          setHolidayDate(h.date);
                          setHolidayName(h.nameTh || h.name);
                        }}
                        aria-label="แก้ไขวันหยุด"
                        className="p-1 text-[#424B57] hover:text-[#00468B] disabled:opacity-40"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={isPeriodLocked}
                        onClick={() => onDeleteHoliday(h.id)}
                        aria-label="ลบวันหยุด"
                        className="p-1 text-[#424B57] hover:text-[#BA1A1A] disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* STAFF Directory */}
            <div className="lg:col-span-7 bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C3CBD6]">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#00468B]" aria-hidden="true" />
                  <h3 className="font-title font-semibold text-sm text-[#161B22]">
                    STAFF — ทะเบียนพนักงาน & รหัสพนักงาน ({staff.length} คน)
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    placeholder="ค้นหารหัส/ชื่อ..."
                    className="px-2.5 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs w-36"
                  />
                  {!isPeriodLocked && onBulkDeleteStaff && selectedStaffIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setStaffDeleteConfirm({ mode: 'selected', ids: selectedStaffIds })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] text-xs font-label font-medium hover:opacity-90 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>ลบที่เลือก ({selectedStaffIds.length})</span>
                    </button>
                  )}
                  {!isPeriodLocked && onClearAllStaff && staff.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setStaffDeleteConfirm({ mode: 'all', ids: staff.map((s) => s.id) })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#BA1A1A]/40 bg-white hover:bg-[#FEE2E2]/50 text-[#BA1A1A] text-xs font-label font-medium whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>ลบทั้งหมด</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isPeriodLocked}
                    onClick={openAddStaff}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B] disabled:opacity-45 whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>เพิ่มพนักงาน</span>
                  </button>
                </div>
              </div>

              <div className="max-h-80 overflow-auto border border-[#C3CBD6] rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#EFF3F8] border-b border-[#C3CBD6] text-[11px] text-[#424B57]">
                      {!isPeriodLocked && onBulkDeleteStaff && (
                        <th className="py-2 px-2.5 w-8 text-center">
                          <input
                            type="checkbox"
                            aria-label="เลือกพนักงานทั้งหมดใน STAFF"
                            checked={
                              filteredStaff.length > 0 &&
                              filteredStaff.every((s) => selectedStaffIds.includes(s.id))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedStaffIds(filteredStaff.map((s) => s.id));
                              } else {
                                setSelectedStaffIds([]);
                              }
                            }}
                            className="rounded text-[#00468B]"
                          />
                        </th>
                      )}
                      <th className="py-2 px-3">รหัส</th>
                      <th className="py-2 px-3">ชื่อ–สกุล / ตำแหน่ง</th>
                      <th className="py-2 px-3">แผนก</th>
                      <th className="py-2 px-3 text-right">เงินเดือน</th>
                      <th className="py-2 px-3 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#C3CBD6]/70">
                    {filteredStaff.length === 0 ? (
                      <tr>
                        <td
                          colSpan={!isPeriodLocked && onBulkDeleteStaff ? 6 : 5}
                          className="py-6 text-center text-xs text-[#424B57]"
                        >
                          ยังไม่มีข้อมูลพนักงานในทะเบียน STAFF
                        </td>
                      </tr>
                    ) : (
                      filteredStaff.map((emp) => {
                        const isChecked = selectedStaffIds.includes(emp.id);
                        return (
                          <tr
                            key={emp.id}
                            className={`hover:bg-[#F7F9FC] ${isChecked ? 'bg-[#E0EEFF]/35' : ''}`}
                          >
                            {!isPeriodLocked && onBulkDeleteStaff && (
                              <td className="py-2 px-2.5 text-center">
                                <input
                                  type="checkbox"
                                  aria-label={`เลือก ${emp.employeeCode}`}
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedStaffIds((prev) =>
                                        prev.includes(emp.id) ? prev : [...prev, emp.id]
                                      );
                                    } else {
                                      setSelectedStaffIds((prev) =>
                                        prev.filter((id) => id !== emp.id)
                                      );
                                    }
                                  }}
                                  className="rounded text-[#00468B]"
                                />
                              </td>
                            )}
                            <td className="py-2 px-3 font-mono font-semibold text-[#00468B] whitespace-nowrap">
                              {emp.employeeCode}
                            </td>
                            <td className="py-2 px-3">
                              <p className="font-medium text-[#161B22]">
                                {emp.employeeNameTh || emp.employeeName}
                              </p>
                              <p className="text-[11px] text-[#424B57]">
                                {emp.positionTh || emp.position || 'พนักงาน'}
                              </p>
                            </td>
                            <td className="py-2 px-3 text-[#424B57]">
                              <p>{emp.departmentTh || emp.department}</p>
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-[#EFF3F8] font-mono text-[10px] font-semibold text-[#00468B]">
                                {emp.affiliateCompany || (emp.defaultShiftMode === '9h' ? 'KHO' : 'KPOST')} ·{' '}
                                {emp.defaultShiftMode === '9h' ? '9 ชม.' : '8 ชม.'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              ฿{formatMoney(emp.baseSalary)}
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                disabled={isPeriodLocked}
                                onClick={() => openEditStaff(emp)}
                                aria-label="แก้ไขพนักงาน"
                                className="p-1 text-[#424B57] hover:text-[#00468B] disabled:opacity-40"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={isPeriodLocked}
                                onClick={() => onDeleteStaff(emp)}
                                aria-label="ลบพนักงาน"
                                className="p-1 text-[#424B57] hover:text-[#BA1A1A] disabled:opacity-40 ml-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW C: 12 BUILT-IN TEST CASES + EXCEL COMPARISON */}
      {subView === 'test_cases' && (
        <div className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden">
          <div className="p-5 border-b border-[#C3CBD6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-title font-semibold text-base text-[#161B22]">
                ชุดทดสอบระบบอัตโนมัติ 12 กรณี & เปรียบเทียบผลต่างกับสูตร Excel (÷30÷7÷60)
              </h3>
              <p className="font-body text-xs text-[#424B57] mt-0.5">
                ตรวจสอบครบทุกเงื่อนไข: วันปกติ, วันอาทิตย์, วันหยุด, ไม่ครบ 8 ชม., เกิน 8 ชม., อนุมัติน้อย/มากกว่าสแกน (AB MIN), ขาดเวลาออก, ข้ามวัน, Manual, ซ้อนทับวันเดียวกัน และเปรียบเทียบตัวหาร
              </p>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-[#DCFCE7] text-[#14532D] font-mono text-xs font-semibold shrink-0 whitespace-nowrap tabular-nums">
              ผ่านเกณฑ์ {passedCasesCount} / {testCaseResults.length} กรณี
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFF3F8] border-b border-[#C3CBD6] text-[11px] text-[#424B57]">
                  <th className="py-3 px-3.5">กรณีทดสอบ (Test Case)</th>
                  <th className="py-3 px-3.5">ข้อมูลจำลอง (Input)</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">คาดหวัง (1x / 1.5x / 3x)</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">ระบบคำนวณได้</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">เงิน Excel (÷7)</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">
                    เงินเว็บ (÷{activeDivisorHours})
                  </th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap">ผลต่าง (บาท)</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3CBD6]/70">
                {testCaseResults.map((tc) => (
                  <tr key={tc.id} className="hover:bg-[#F7F9FC]">
                    <td className="py-3 px-3.5 min-w-[230px]">
                      <p className="font-semibold text-[#161B22]">{tc.title}</p>
                      <p className="text-[11px] text-[#424B57] mt-0.5">{tc.notes}</p>
                    </td>
                    <td className="py-3 px-3.5 font-mono text-[11px] text-[#424B57] min-w-[210px]">
                      {tc.inputSummary}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap tabular-nums">
                      {tc.expectedHours1x} / {tc.expectedHours15x} / {tc.expectedHours3x}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono font-semibold text-[#00468B] whitespace-nowrap tabular-nums">
                      {tc.actualHours1x} / {tc.actualHours15x} / {tc.actualHours3x}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap tabular-nums">
                      ฿{formatMoney(tc.excelMoneyDiv7)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono font-medium whitespace-nowrap tabular-nums">
                      ฿{formatMoney(tc.webMoneyActiveDivisor)}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap tabular-nums">
                      {tc.moneyDiff === 0 ? (
                        <span className="text-[#14532D]">0.00</span>
                      ) : (
                        <span className="text-[#9E005D] font-semibold">
                          {tc.moneyDiff > 0 ? '+' : ''}
                          {formatMoney(tc.moneyDiff)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      {tc.passed ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#DCFCE7] text-[#14532D] text-[11px] font-medium">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          PASS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEE2E2] text-[#7F1D1D] text-[11px] font-medium">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          CHECK
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW D: AUDIT LOG */}
      {subView === 'audit_log' && (
        <div className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden">
          <div className="p-5 border-b border-[#C3CBD6]">
            <h3 className="font-title font-semibold text-base text-[#161B22]">
              บันทึกประวัติการแก้ไขและการเปลี่ยนสถานะ (OT Audit Log)
            </h3>
            <p className="font-body text-xs text-[#424B57] mt-0.5">
              บันทึกครบทุกเหตุการณ์: นำเข้า Excel · ปรับแก้ Manual · แก้ไขสูตร HR · เปลี่ยนสถานะงวด · ปลดล็อกรอบ
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFF3F8] border-b border-[#C3CBD6] text-[11px] text-[#424B57]">
                  <th className="py-3 px-3.5 whitespace-nowrap">วัน-เวลา</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">ผู้ดำเนินการ</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">ประเภท</th>
                  <th className="py-3 px-3.5">รายการอ้างอิง</th>
                  <th className="py-3 px-3.5">ค่าเดิม → ค่าใหม่</th>
                  <th className="py-3 px-3.5">เหตุผล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3CBD6]/70">
                {monthAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#424B57]">
                      ยังไม่มีประวัติการเปลี่ยนแปลงในรอบเดือนนี้
                    </td>
                  </tr>
                ) : (
                  monthAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F7F9FC]">
                      <td className="py-2.5 px-3.5 font-mono text-[11px] text-[#424B57] whitespace-nowrap tabular-nums">
                        {log.timestamp.replace('T', ' ').slice(0, 16)}
                      </td>
                      <td className="py-2.5 px-3.5 font-medium text-[#161B22] whitespace-nowrap">
                        {log.actor}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-[#EFF3F8] font-mono text-[10px] text-[#00468B]">
                          {log.actionType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 font-mono text-[#161B22]">{log.targetRef}</td>
                      <td className="py-2.5 px-3.5 text-[11px] min-w-[220px]">
                        <span className="text-[#424B57]">{log.previousValue}</span>
                        <span className="mx-1 text-[#00468B]">→</span>
                        <span className="font-medium text-[#161B22]">{log.newValue}</span>
                      </td>
                      <td className="py-2.5 px-3.5 text-[#161B22] min-w-[200px]">{log.reason}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STAFF Add/Edit Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        kicker="STAFF Directory"
        title={editingStaffId ? 'แก้ไขข้อมูลพนักงาน' : 'เพิ่มพนักงานใหม่เข้าทะเบียน STAFF'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleStaffSubmit}>
          <div className="px-6 py-5 flex flex-col gap-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  รหัสพนักงาน *
                </label>
                <input
                  type="text"
                  required
                  value={sCode}
                  onChange={(e) => setSCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  เงินเดือนฐาน (บาท) *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={sSalary}
                  onChange={(e) => setSSalary(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                ชื่อ–สกุลพนักงาน *
              </label>
              <input
                type="text"
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  ตำแหน่ง
                </label>
                <input
                  type="text"
                  value={sPosition}
                  onChange={(e) => setSPosition(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  แผนก
                </label>
                <input
                  type="text"
                  value={sDept}
                  onChange={(e) => setSDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  บริษัทในเครือ
                </label>
                <select
                  value={sCompany}
                  onChange={(e) => {
                    const comp = e.target.value;
                    setSCompany(comp);
                    if (comp === 'KPOST') setSShift('8h');
                    else if (comp === 'KHO') setSShift('9h');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
                >
                  <option value="KPOST">KPOST (OT 8 ชม.)</option>
                  <option value="KHO">KHO (OT 9 ชม.)</option>
                </select>
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  ประเภทการจ้าง
                </label>
                <select
                  value={sType}
                  onChange={(e) => setSType(e.target.value as OTEmployeeType)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
                >
                  <option value="monthly">รายเดือน (Monthly)</option>
                  <option value="daily">รายวัน (Daily)</option>
                </select>
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  เกณฑ์กะมาตรฐาน
                </label>
                <select
                  value={sShift}
                  onChange={(e) => {
                    const nextShift = e.target.value as '8h' | '9h';
                    setSShift(nextShift);
                    setSCompany(nextShift === '9h' ? 'KHO' : 'KPOST');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
                >
                  <option value="8h">กะ 8 ชม. (KPOST)</option>
                  <option value="9h">กะ 9 ชม. (KHO)</option>
                </select>
              </div>
            </div>
            {editingStaffId !== null && (
              <label className="inline-flex items-center gap-2 text-xs text-[#161B22] cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncRename}
                  onChange={(e) => setSyncRename(e.target.checked)}
                  className="rounded text-[#00468B]"
                />
                <span>อัปเดตรหัส/ชื่อไปยังข้อมูลสแกนเวลาและรายการ OT เดิมด้วย</span>
              </label>
            )}
          </div>
          <footer className="flex items-center justify-end gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setStaffModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B]"
            >
              บันทึกข้อมูลพนักงาน
            </button>
          </footer>
        </form>
      </Modal>

      {/* Bulk / Clear All STAFF Confirm Modal */}
      <Modal
        open={Boolean(staffDeleteConfirm)}
        onClose={() => setStaffDeleteConfirm(null)}
        role="alertdialog"
        kicker="STAFF Directory"
        title={
          staffDeleteConfirm?.mode === 'all'
            ? `ยืนยันการลบพนักงานทั้งหมด (${staff.length} คน) ออกจาก STAFF?`
            : `ยืนยันการลบพนักงานที่เลือก (${staffDeleteConfirm?.ids.length || 0} คน)?`
        }
        maxWidthClass="max-w-md"
      >
        <div className="px-6 py-4 text-xs text-[#424B57]">
          ข้อมูลสแกนเวลาเดิมในอดีตจะยังคงอยู่จนกว่าจะถูกลบ แต่จะขึ้นแจ้งเตือนว่าไม่พบรหัสพนักงานใน STAFF
        </div>
        <footer className="flex items-center justify-end gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
          <button
            type="button"
            onClick={() => setStaffDeleteConfirm(null)}
            className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22]"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={() => {
              if (!staffDeleteConfirm) return;
              if (staffDeleteConfirm.mode === 'all' && onClearAllStaff) {
                onClearAllStaff();
                setSelectedStaffIds([]);
              } else if (onBulkDeleteStaff) {
                onBulkDeleteStaff(staffDeleteConfirm.ids);
                const removedSet = new Set(staffDeleteConfirm.ids);
                setSelectedStaffIds((prev) => prev.filter((id) => !removedSet.has(id)));
              }
              setStaffDeleteConfirm(null);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#BA1A1A] text-white text-xs font-label font-medium hover:opacity-90"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ยืนยันการลบ</span>
          </button>
        </footer>
      </Modal>
    </section>
  );
};

// Re-export Plus to avoid unused warnings if referenced cleanly
export { Plus };
