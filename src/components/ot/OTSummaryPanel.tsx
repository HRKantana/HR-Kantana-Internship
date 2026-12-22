import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calculator,
  Download,
  Eye,
  HelpCircle,
  Pencil,
  Search,
  Sliders,
  Trash2,
  Users,
} from 'lucide-react';
import { Modal } from '../Modal';
import {
  OTDailyCalculationRow,
  OTDepartmentSummary,
  OTEmployee,
  OTEmployeeType,
  OTFormulaSettings,
  OTMonthlyEmployeeSummary,
  OTPeriodWorkflowStatus,
} from '../../types';
import {
  WORKFLOW_STATUS_META,
  formatHoursMinsThai,
  minutesToHours,
} from '../../utils/otEngine';

interface OTSummaryPanelProps {
  selectedMonth: string;
  employeeSummaries: OTMonthlyEmployeeSummary[];
  departmentSummaries: OTDepartmentSummary[];
  staff: OTEmployee[];
  formulaSettings: OTFormulaSettings;
  isPeriodLocked?: boolean;
  onExportFullExcel: () => void;
  onOpenManualModal: (row: OTDailyCalculationRow) => void;
  onChangeEmployeeStatus?: (
    employeeCode: string,
    nextStatus: OTPeriodWorkflowStatus | 'AUTO',
    prevStatus: OTPeriodWorkflowStatus
  ) => void;
  onJumpToAttendance?: () => void;
  onSaveEmployee?: (payload: {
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
  onDeleteEmployeesInPeriod?: (payload: {
    employeeCodes: string[];
    alsoRemoveFromStaff: boolean;
  }) => void;
  onClearAllPeriodData?: (alsoRemoveFromStaff: boolean) => void;
  onOpenCalculator?: (employeeCode: string) => void;
}

type EmpSortKey = 'code_asc' | 'name_asc' | 'pay_desc' | 'hours_desc';

function formatMoney(v: number): string {
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const OTSummaryPanel: React.FC<OTSummaryPanelProps> = ({
  selectedMonth,
  employeeSummaries,
  departmentSummaries,
  staff,
  formulaSettings,
  isPeriodLocked = false,
  onExportFullExcel,
  onOpenManualModal,
  onChangeEmployeeStatus,
  onJumpToAttendance,
  onSaveEmployee,
  onDeleteEmployeesInPeriod,
  onClearAllPeriodData,
  onOpenCalculator,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<EmpSortKey>('code_asc');
  const [onlyWithOt, setOnlyWithOt] = useState<boolean>(false);
  const [showStatusLegend, setShowStatusLegend] = useState<boolean>(false);

  // Selection & Delete Confirmation state
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { mode: 'single'; codes: string[]; label: string }
    | { mode: 'selected'; codes: string[]; label: string }
    | { mode: 'all'; codes: string[]; label: string }
    | null
  >(null);
  const [alsoRemoveFromStaff, setAlsoRemoveFromStaff] = useState<boolean>(false);

  // Inline Employee Edit Modal state
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [editEmpId, setEditEmpId] = useState<number | null>(null);
  const [editOldCode, setEditOldCode] = useState<string>('');
  const [editCode, setEditCode] = useState<string>('');
  const [editName, setEditName] = useState<string>('');
  const [editPos, setEditPos] = useState<string>('');
  const [editDept, setEditDept] = useState<string>('');
  const [editCompany, setEditCompany] = useState<string>('KPOST');
  const [editType, setEditType] = useState<OTEmployeeType>('monthly');
  const [editSalary, setEditSalary] = useState<string>('25000');
  const [editShift, setEditShift] = useState<'8h' | '9h'>('8h');
  const [editSyncRename, setEditSyncRename] = useState<boolean>(true);

  // "ดูรายวัน" modal state (keep synced by employeeCode)
  const [detailEmpCode, setDetailEmpCode] = useState<string | null>(null);
  const detailEmp = useMemo(
    () =>
      detailEmpCode
        ? employeeSummaries.find((e) => e.employeeCode === detailEmpCode) || null
        : null,
    [detailEmpCode, employeeSummaries]
  );

  const departments = useMemo(() => {
    const set = new Set<string>();
    employeeSummaries.forEach((e) => {
      if (e.department) set.add(e.department);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [employeeSummaries]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = employeeSummaries.filter((e) => {
      if (deptFilter !== 'ALL' && e.department !== deptFilter) return false;
      if (onlyWithOt && e.totalOtMinutes === 0 && e.totalPay === 0) return false;
      if (!q) return true;
      return (
        e.employeeCode.toLowerCase().includes(q) ||
        e.employeeName.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q) ||
        e.position.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') return a.employeeName.localeCompare(b.employeeName);
      if (sortBy === 'pay_desc') return b.totalPay - a.totalPay;
      if (sortBy === 'hours_desc') return b.totalOtMinutes - a.totalOtMinutes;
      return a.employeeCode.localeCompare(b.employeeCode);
    });
  }, [deptFilter, employeeSummaries, onlyWithOt, searchQuery, sortBy]);

  const empTotals = useMemo(() => {
    return filteredEmployees.reduce(
      (acc, e) => ({
        ot1xMin: acc.ot1xMin + e.ot1xMinutes,
        pay1x: acc.pay1x + e.pay1x,
        ot15xMin: acc.ot15xMin + e.ot15xMinutes,
        pay15x: acc.pay15x + e.pay15x,
        ot3xMin: acc.ot3xMin + e.ot3xMinutes,
        pay3x: acc.pay3x + e.pay3x,
        totalPay: acc.totalPay + e.totalPay,
      }),
      { ot1xMin: 0, pay1x: 0, ot15xMin: 0, pay15x: 0, ot3xMin: 0, pay3x: 0, totalPay: 0 }
    );
  }, [filteredEmployees]);

  const filteredDepts = useMemo(() => {
    if (deptFilter === 'ALL') return departmentSummaries;
    return departmentSummaries.filter((d) => d.department === deptFilter);
  }, [departmentSummaries, deptFilter]);

  const deptTotals = useMemo(() => {
    return filteredDepts.reduce(
      (acc, d) => ({
        staffWithOt: acc.staffWithOt + d.staffWithOtCount,
        totalStaff: acc.totalStaff + d.totalStaffCount,
        ot1xMin: acc.ot1xMin + d.ot1xMinutes,
        ot15xMin: acc.ot15xMin + d.ot15xMinutes,
        ot3xMin: acc.ot3xMin + d.ot3xMinutes,
        totalMin: acc.totalMin + d.totalOtMinutes,
        totalPay: acc.totalPay + d.totalPay,
      }),
      { staffWithOt: 0, totalStaff: 0, ot1xMin: 0, ot15xMin: 0, ot3xMin: 0, totalMin: 0, totalPay: 0 }
    );
  }, [filteredDepts]);

  const divisorHours = formulaSettings.wageDivisorHours ?? 7;

  return (
    <section aria-label="ส่วนที่ 5 สรุป OT รายเดือน" className="flex flex-col gap-5">
      {/* Table 1: สรุปโอทีรายคนรายเดือน */}
      <div className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden">
        <div className="p-5 border-b border-[#C3CBD6] flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#E0EEFF] text-[#00468B] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <p className="font-mono text-xs font-medium text-[#00468B]">
                  ส่วนที่ 5.1 · สรุปโอทีรายคนรายเดือน ({selectedMonth})
                </p>
                <h2 className="font-title font-semibold text-lg text-[#161B22]">
                  ตารางสรุปชั่วโมง OT และยอดเงินรายบุคคล
                </h2>
                <p className="font-body text-xs text-[#424B57]">
                  คำนวณจากยอดเบิกได้จริง AB = MIN(OT สแกน, OT อนุมัติ) · อัตรา/นาที = เงินเดือน ÷{' '}
                  {formulaSettings.daysPerMonth} ÷ {divisorHours} ÷ 60
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isPeriodLocked && onDeleteEmployeesInPeriod && selectedCodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAlsoRemoveFromStaff(false);
                    setDeleteConfirm({
                      mode: 'selected',
                      codes: selectedCodes,
                      label: `พนักงานที่เลือก ${selectedCodes.length} คน`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] hover:opacity-90 text-xs font-label font-medium whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ลบที่เลือก ({selectedCodes.length})</span>
                </button>
              )}

              {!isPeriodLocked && onClearAllPeriodData && employeeSummaries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAlsoRemoveFromStaff(false);
                    setDeleteConfirm({
                      mode: 'all',
                      codes: employeeSummaries.map((e) => e.employeeCode),
                      label: `ข้อมูล OT ทั้งหมดในรอบ ${selectedMonth}`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#BA1A1A]/40 bg-white hover:bg-[#FEE2E2]/50 text-[#BA1A1A] text-xs font-label font-medium whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ลบข้อมูลทั้งรอบนี้</span>
                </button>
              )}

              <button
                type="button"
                onClick={onExportFullExcel}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B] shrink-0 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export Excel รายงานครบทุกชีท (.xlsx)</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-[#424B57] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหารหัส / ชื่อ / แผนก..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs text-[#161B22] w-52"
                />
              </div>

              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                aria-label="กรองตามแผนก"
                className="px-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs text-[#161B22]"
              >
                <option value="ALL">ทุกแผนก</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as EmpSortKey)}
                aria-label="เรียงลำดับ"
                className="px-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs text-[#161B22]"
              >
                <option value="code_asc">เรียงตามรหัสพนักงาน</option>
                <option value="name_asc">เรียงตามชื่อพนักงาน</option>
                <option value="pay_desc">ยอดเงิน OT สูงสุดก่อน</option>
                <option value="hours_desc">ชั่วโมง OT มากสุดก่อน</option>
              </select>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#161B22] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithOt}
                onChange={(e) => setOnlyWithOt(e.target.checked)}
                className="rounded text-[#00468B]"
              />
              <span>แสดงเฉพาะพนักงานที่มียอด OT</span>
            </label>
          </div>

          {/* Inline Status Transition Guide */}
          <div className="p-3 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#161B22]">
                <HelpCircle className="w-4 h-4 text-[#00468B] shrink-0" aria-hidden="true" />
                <span>
                  <strong>การเปลี่ยนสถานะรายคน:</strong> พนักงานที่ขึ้น{' '}
                  <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#78350F] font-medium">
                    รอตรวจสอบ
                  </span>{' '}
                  สามารถกด <strong>“ดูรายวัน”</strong> เพื่อตรวจแล้วเลือกเปลี่ยนเป็น{' '}
                  <strong>“คำนวณแล้ว”</strong> หรือ <strong>“อนุมัติแล้ว”</strong> ในช่องสถานะได้ทันที
                  {!/^\d{4}-\d{2}$/.test(selectedMonth) && ' (กรุณาเลือกเดือนเฉพาะด้านบนเพื่อเปลี่ยนสถานะรายคน)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowStatusLegend((v) => !v)}
                className="text-[#00468B] font-label font-medium hover:underline whitespace-nowrap shrink-0"
              >
                {showStatusLegend ? 'ซ่อนคำอธิบายสถานะ ▲' : 'ดูความหมายทุกสถานะ ▼'}
              </button>
            </div>

            {showStatusLegend && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 pt-2 border-t border-[#C3CBD6]">
                {(
                  [
                    'Pending Review',
                    'Needs Correction',
                    'Calculated',
                    'Pending Approval',
                    'Approved',
                    'Locked',
                  ] as OTPeriodWorkflowStatus[]
                ).map((st) => {
                  const m = WORKFLOW_STATUS_META[st];
                  return (
                    <div
                      key={st}
                      className="p-2.5 rounded-lg bg-white border border-[#C3CBD6] flex flex-col gap-1"
                    >
                      <span
                        className={`inline-block w-fit px-2 py-0.5 rounded text-[11px] font-semibold ${m.badgeClass}`}
                      >
                        {m.labelTh}
                      </span>
                      <p className="text-[11px] text-[#161B22]">{m.descriptionTh}</p>
                      <p className="text-[11px] text-[#00468B]">
                        <ArrowRight className="w-3 h-3 inline mr-1" aria-hidden="true" />
                        {m.nextActionTh}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#EFF3F8] border-b border-[#C3CBD6] font-label text-[11px] font-semibold text-[#424B57]">
                {!isPeriodLocked && onDeleteEmployeesInPeriod && (
                  <th className="py-3 px-3 w-9 text-center">
                    <input
                      type="checkbox"
                      aria-label="เลือกพนักงานทั้งหมดในตาราง"
                      checked={
                        filteredEmployees.length > 0 &&
                        filteredEmployees.every((e) => selectedCodes.includes(e.employeeCode))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedCodes(filteredEmployees.map((x) => x.employeeCode));
                        } else {
                          setSelectedCodes([]);
                        }
                      }}
                      className="rounded text-[#00468B]"
                    />
                  </th>
                )}
                <th className="py-3 px-3.5 whitespace-nowrap">รหัสพนักงาน</th>
                <th className="py-3 px-3.5">ชื่อพนักงาน</th>
                <th className="py-3 px-3.5">แผนก</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">เงินเดือน</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">OT 1x (ชม. / บาท)</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">OT 1.5x (ชม. / บาท)</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">OT 3x (ชม. / บาท)</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">รวมเงิน OT (บาท)</th>
                <th className="py-3 px-3.5 text-center whitespace-nowrap">วัน OT</th>
                <th className="py-3 px-3.5 whitespace-nowrap">สถานะ</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C3CBD6]/70">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td
                    colSpan={!isPeriodLocked && onDeleteEmployeesInPeriod ? 12 : 11}
                    className="py-10 text-center text-sm text-[#424B57]"
                  >
                    ไม่พบข้อมูลสรุปพนักงานตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => {
                  const meta = WORKFLOW_STATUS_META[emp.status];
                  const isChecked = selectedCodes.includes(emp.employeeCode);
                  return (
                    <tr
                      key={emp.employeeCode}
                      className={`hover:bg-[#F7F9FC] transition-colors ${
                        isChecked ? 'bg-[#E0EEFF]/35' : ''
                      }`}
                    >
                      {!isPeriodLocked && onDeleteEmployeesInPeriod && (
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`เลือก ${emp.employeeCode}`}
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedCodes((prev) =>
                                  prev.includes(emp.employeeCode) ? prev : [...prev, emp.employeeCode]
                                );
                              } else {
                                setSelectedCodes((prev) =>
                                  prev.filter((c) => c !== emp.employeeCode)
                                );
                              }
                            }}
                            className="rounded text-[#00468B]"
                          />
                        </td>
                      )}
                      <td className="py-3 px-3.5 font-mono font-semibold text-[#00468B] whitespace-nowrap">
                        {emp.employeeCode}
                      </td>
                      <td className="py-3 px-3.5 min-w-[180px]">
                        <p className="font-medium text-[#161B22]">{emp.employeeName}</p>
                        <p className="text-[11px] text-[#424B57]">{emp.position}</p>
                      </td>
                      <td className="py-3 px-3.5 text-[#424B57] min-w-[130px]">{emp.department}</td>
                      <td className="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        ฿{formatMoney(emp.baseSalary)}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="font-medium text-[#161B22]">
                          {minutesToHours(emp.ot1xMinutes).toFixed(2)} ชม.
                        </p>
                        <p className="text-[11px] text-[#424B57]">฿{formatMoney(emp.pay1x)}</p>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="font-medium text-[#161B22]">
                          {minutesToHours(emp.ot15xMinutes).toFixed(2)} ชม.
                        </p>
                        <p className="text-[11px] text-[#424B57]">฿{formatMoney(emp.pay15x)}</p>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="font-medium text-[#161B22]">
                          {minutesToHours(emp.ot3xMinutes).toFixed(2)} ชม.
                        </p>
                        <p className="text-[11px] text-[#424B57]">฿{formatMoney(emp.pay3x)}</p>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-bold text-[#00468B] tabular-nums whitespace-nowrap">
                        ฿{formatMoney(emp.totalPay)}
                      </td>
                      <td className="py-3 px-3.5 text-center font-mono tabular-nums whitespace-nowrap">
                        {emp.otDaysCount} วัน
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            title={`${meta.descriptionTh} | วิธีไปต่อ: ${meta.nextActionTh}`}
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${meta.badgeClass}`}
                          >
                            {meta.labelTh}
                          </span>
                          {emp.status === 'Needs Correction' && onJumpToAttendance && (
                            <button
                              type="button"
                              onClick={onJumpToAttendance}
                              className="text-[11px] font-label font-medium text-[#BA1A1A] hover:underline"
                            >
                              ไปแก้เวลาขาด/ผิดปกติ →
                            </button>
                          )}
                          {emp.status !== 'Needs Correction' &&
                            emp.status !== 'Locked' &&
                            !isPeriodLocked &&
                            onChangeEmployeeStatus && (
                              <select
                                aria-label={`โอนย้ายสถานะของ ${emp.employeeName}`}
                                value={emp.status}
                                onChange={(e) => {
                                  const nextVal = e.target.value as OTPeriodWorkflowStatus | 'AUTO';
                                  if (nextVal !== emp.status) {
                                    onChangeEmployeeStatus(emp.employeeCode, nextVal, emp.status);
                                  }
                                }}
                                className="px-1.5 py-0.5 rounded border border-[#C3CBD6] bg-[#F7F9FC] text-[11px] font-label text-[#161B22] hover:border-[#00468B]"
                              >
                                <option value="Pending Review">โอนย้าย: รอตรวจสอบ</option>
                                <option value="Calculated">โอนย้าย: คำนวณแล้ว</option>
                                <option value="Pending Approval">โอนย้าย: รอ HR อนุมัติ</option>
                                <option value="Approved">โอนย้าย: อนุมัติผลการคำนวณแล้ว</option>
                                <option value="AUTO">คืนค่าตามสถานะรอบเดือน</option>
                              </select>
                            )}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailEmpCode(emp.employeeCode)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF3F8] hover:bg-[#DCE7F7] text-[11px] font-label font-medium text-[#00468B] whitespace-nowrap"
                          >
                            <Eye className="w-3 h-3" aria-hidden="true" />
                            <span>ดูรายวัน ({emp.dailyRows.length})</span>
                          </button>
                          {onOpenCalculator && (
                            <button
                              type="button"
                              title="เปิดเครื่องคิดเลขเช็คยอด OT ของพนักงานคนนี้"
                              aria-label={`เครื่องคิดเลขเช็ค OT ของ ${emp.employeeName}`}
                              onClick={() => onOpenCalculator(emp.employeeCode)}
                              className="p-1.5 rounded-lg border border-[#C3CBD6] bg-white hover:bg-[#EFF3F8] text-[#00468B]"
                            >
                              <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {!isPeriodLocked && onSaveEmployee && (
                            <button
                              type="button"
                              title="แก้ไขข้อมูลพนักงาน / เงินเดือน / บริษัท"
                              aria-label={`แก้ไขข้อมูล ${emp.employeeName}`}
                              onClick={() => {
                                const master = staff.find(
                                  (s) => s.employeeCode.toLowerCase() === emp.employeeCode.toLowerCase()
                                );
                                setEditEmpId(master?.id ?? null);
                                setEditOldCode(emp.employeeCode);
                                setEditCode(master?.employeeCode || emp.employeeCode);
                                setEditName(
                                  master
                                    ? master.employeeNameTh || master.employeeName
                                    : emp.employeeName
                                );
                                setEditPos(
                                  master
                                    ? master.positionTh || master.position || 'พนักงาน'
                                    : emp.position
                                );
                                setEditDept(
                                  master
                                    ? master.departmentTh || master.department
                                    : emp.department
                                );
                                const shiftVal = master?.defaultShiftMode || '8h';
                                setEditShift(shiftVal);
                                setEditCompany(
                                  master?.affiliateCompany || (shiftVal === '9h' ? 'KHO' : 'KPOST')
                                );
                                setEditType(master?.employeeType || emp.employeeType);
                                setEditSalary(String(master?.baseSalary ?? emp.baseSalary));
                                setEditSyncRename(true);
                                setEditModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg border border-[#C3CBD6] bg-white hover:bg-[#EFF3F8] text-[#424B57] hover:text-[#00468B]"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {!isPeriodLocked && onDeleteEmployeesInPeriod && (
                            <button
                              type="button"
                              title="ลบข้อมูล OT ของพนักงานคนนี้"
                              aria-label={`ลบข้อมูล OT ของ ${emp.employeeName}`}
                              onClick={() => {
                                setAlsoRemoveFromStaff(false);
                                setDeleteConfirm({
                                  mode: 'single',
                                  codes: [emp.employeeCode],
                                  label: `${emp.employeeCode} — ${emp.employeeName}`,
                                });
                              }}
                              className="p-1.5 rounded-lg border border-[#C3CBD6] bg-white hover:bg-[#FEE2E2] text-[#424B57] hover:text-[#BA1A1A]"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filteredEmployees.length > 0 && (
              <tfoot>
                <tr className="bg-[#EFF3F8] border-t-2 border-[#C3CBD6] font-mono font-semibold text-xs text-[#161B22] tabular-nums">
                  <td
                    colSpan={!isPeriodLocked && onDeleteEmployeesInPeriod ? 5 : 4}
                    className="py-3 px-3.5 font-title"
                  >
                    รวมทั้งหมด ({filteredEmployees.length} คน)
                  </td>
                  <td className="py-3 px-3.5 text-right whitespace-nowrap">
                    <p>{minutesToHours(empTotals.ot1xMin).toFixed(2)} ชม.</p>
                    <p className="text-[11px] text-[#424B57]">฿{formatMoney(empTotals.pay1x)}</p>
                  </td>
                  <td className="py-3 px-3.5 text-right whitespace-nowrap">
                    <p>{minutesToHours(empTotals.ot15xMin).toFixed(2)} ชม.</p>
                    <p className="text-[11px] text-[#424B57]">฿{formatMoney(empTotals.pay15x)}</p>
                  </td>
                  <td className="py-3 px-3.5 text-right whitespace-nowrap">
                    <p>{minutesToHours(empTotals.ot3xMin).toFixed(2)} ชม.</p>
                    <p className="text-[11px] text-[#424B57]">฿{formatMoney(empTotals.pay3x)}</p>
                  </td>
                  <td className="py-3 px-3.5 text-right text-[#00468B] whitespace-nowrap">
                    ฿{formatMoney(empTotals.totalPay)}
                  </td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Table 2: Summary OT แยกตามแผนก */}
      <div className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden">
        <div className="p-5 border-b border-[#C3CBD6] flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#FCE7F3] text-[#9E005D] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-xs font-medium text-[#9E005D]">
              ส่วนที่ 5.2 · Summary OT แยกตามแผนก
            </p>
            <h3 className="font-title font-semibold text-base text-[#161B22]">
              สรุปชั่วโมงและยอดค่า OT รวมของแต่ละแผนก
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#EFF3F8] border-b border-[#C3CBD6] font-label text-[11px] font-semibold text-[#424B57]">
                <th className="py-3 px-4">ชื่อแผนก</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">พนักงานที่มี OT / ทั้งหมด</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">OT 1x (ชม.)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">OT 1.5x (ชม.)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">OT 3x (ชม.)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">รวมชั่วโมง OT</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จำนวนเงิน OT รวม (บาท)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C3CBD6]/70">
              {filteredDepts.map((dept) => (
                <tr key={dept.department} className="hover:bg-[#F7F9FC]">
                  <td className="py-3 px-4 font-medium text-[#161B22]">{dept.department}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {dept.staffWithOtCount} / {dept.totalStaffCount} คน
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {minutesToHours(dept.ot1xMinutes).toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {minutesToHours(dept.ot15xMinutes).toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {minutesToHours(dept.ot3xMinutes).toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                    {minutesToHours(dept.totalOtMinutes).toFixed(2)} ชม.
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-[#9E005D] tabular-nums whitespace-nowrap">
                    ฿{formatMoney(dept.totalPay)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#EFF3F8] border-t-2 border-[#C3CBD6] font-mono font-semibold text-xs text-[#161B22] tabular-nums">
                <td className="py-3 px-4 font-title">รวมทุกแผนก ({filteredDepts.length} แผนก)</td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  {deptTotals.staffWithOt} / {deptTotals.totalStaff} คน
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  {minutesToHours(deptTotals.ot1xMin).toFixed(2)}
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  {minutesToHours(deptTotals.ot15xMin).toFixed(2)}
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  {minutesToHours(deptTotals.ot3xMin).toFixed(2)}
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  {minutesToHours(deptTotals.totalMin).toFixed(2)} ชม.
                </td>
                <td className="py-3 px-4 text-right text-[#9E005D] whitespace-nowrap">
                  ฿{formatMoney(deptTotals.totalPay)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Modal "ดูรายวัน" per employee */}
      <Modal
        open={Boolean(detailEmp)}
        onClose={() => setDetailEmpCode(null)}
        kicker="Daily OT Breakdown"
        title={
          detailEmp
            ? `รายละเอียดค่า OT รายวัน · ${detailEmp.employeeCode} ${detailEmp.employeeName}`
            : ''
        }
        subtitle={
          detailEmp
            ? `${detailEmp.department} · เงินเดือน ฿${formatMoney(detailEmp.baseSalary)} · อัตรา/นาที ฿${detailEmp.ratePerMinute.toFixed(4)} · รวมสุทธิ ฿${formatMoney(detailEmp.totalPay)}`
            : ''
        }
        maxWidthClass="max-w-5xl"
      >
        {detailEmp && (
          <div className="p-6 flex flex-col gap-4 max-h-[75vh] overflow-y-auto">
            {/* Employee Status & Quick Transition Bar inside Modal */}
            <div className="p-3.5 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="font-label font-semibold text-[#424B57]">สถานะปัจจุบัน:</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      WORKFLOW_STATUS_META[detailEmp.status].badgeClass
                    }`}
                  >
                    {WORKFLOW_STATUS_META[detailEmp.status].labelTh}
                  </span>
                </div>
                <p className="text-[11px] text-[#424B57]">
                  {WORKFLOW_STATUS_META[detailEmp.status].descriptionTh} ·{' '}
                  <span className="text-[#00468B]">
                    {WORKFLOW_STATUS_META[detailEmp.status].nextActionTh}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {onOpenCalculator && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = detailEmp.employeeCode;
                      setDetailEmpCode(null);
                      onOpenCalculator(code);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-white hover:bg-[#EFF3F8] text-xs font-label font-medium text-[#00468B] whitespace-nowrap"
                  >
                    <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>เครื่องคิดเลขเช็คยอด</span>
                  </button>
                )}
                {detailEmp.status === 'Needs Correction' && onJumpToAttendance ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailEmpCode(null);
                      onJumpToAttendance();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] text-xs font-label font-medium hover:opacity-90 whitespace-nowrap"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>ไปแก้ไขเวลาที่ขาด →</span>
                  </button>
                ) : (
                  !isPeriodLocked &&
                  onChangeEmployeeStatus &&
                  detailEmp.status !== 'Locked' && (
                    <>
                      {detailEmp.status !== 'Calculated' && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeEmployeeStatus(
                              detailEmp.employeeCode,
                              'Calculated',
                              detailEmp.status
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#E0EEFF] text-[#00468B] hover:opacity-90 text-xs font-label font-medium whitespace-nowrap"
                        >
                          โอนย้าย → คำนวณแล้ว
                        </button>
                      )}
                      {detailEmp.status !== 'Approved' && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeEmployeeStatus(
                              detailEmp.employeeCode,
                              'Approved',
                              detailEmp.status
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#DCFCE7] text-[#14532D] hover:opacity-90 text-xs font-label font-medium whitespace-nowrap"
                        >
                          โอนย้าย → อนุมัติแล้ว
                        </button>
                      )}
                    </>
                  )
                )}
              </div>
            </div>

            {detailEmp.dailyRows.length === 0 ? (
              <p className="text-sm text-[#424B57] text-center py-8">
                ยังไม่มีบันทึกสแกนเวลาหรือคำขอ OT ในรอบเดือนนี้
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#C3CBD6] rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#EFF3F8] border-b border-[#C3CBD6] text-[11px] text-[#424B57]">
                      <th className="py-2.5 px-3">วันที่</th>
                      <th className="py-2.5 px-3">ประเภทวัน</th>
                      <th className="py-2.5 px-3">เวลาเข้า–ออก</th>
                      <th className="py-2.5 px-3 text-right">สแกน OT</th>
                      <th className="py-2.5 px-3 text-right">อนุมัติ OT</th>
                      <th className="py-2.5 px-3 text-right">เบิกได้ (AB)</th>
                      <th className="py-2.5 px-3 text-right">1x / 1.5x / 3x</th>
                      <th className="py-2.5 px-3 text-right">เป็นเงิน (บาท)</th>
                      <th className="py-2.5 px-3 text-right">Manual</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#C3CBD6]/70">
                    {detailEmp.dailyRows.map((row) => (
                      <tr key={row.rowKey} className="hover:bg-[#F7F9FC]">
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap tabular-nums">
                          {row.workDate} ({row.weekdayLabel})
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {row.dayType === 'Holiday'
                            ? `วันหยุด (${row.holidayName || ''})`
                            : row.dayType === 'Sunday'
                            ? 'วันอาทิตย์'
                            : 'วันปกติ'}
                        </td>
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap tabular-nums">
                          <span>
                            {row.effectiveCheckIn || '—'}–{row.effectiveCheckOut || 'ว่าง'}
                          </span>
                          <p className="text-[10px] text-[#424B57]">
                            {formatHoursMinsThai(row.actualMinutes)}
                            {row.isOvernight ? ' · ข้ามวัน' : ''}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {minutesToHours(row.scanOtMinutes).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {minutesToHours(row.approvedOtMinutes).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#00468B] tabular-nums">
                          {minutesToHours(row.claimableOtMinutes).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {minutesToHours(row.ot1xMinutes).toFixed(2)} /{' '}
                          {minutesToHours(row.ot15xMinutes).toFixed(2)} /{' '}
                          {minutesToHours(row.ot3xMinutes).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                          ฿{formatMoney(row.totalPay)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailEmpCode(null);
                              onOpenManualModal(row);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#EFF3F8] hover:bg-[#DCE7F7] text-[11px] font-label text-[#00468B]"
                          >
                            <Sliders className="w-3 h-3" aria-hidden="true" />
                            <span>แก้ไข</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
      {/* Inline Edit Employee Modal from Summary */}
      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        kicker="แก้ไขข้อมูลพนักงาน"
        title={`แก้ไขข้อมูลพนักงาน · ${editOldCode}`}
        subtitle="ปรับปรุงรหัส ชื่อ แผนก เงินเดือน บริษัทในเครือ หรือกะมาตรฐานได้ทันที (คำนวณ OT ใหม่อัตโนมัติ)"
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!onSaveEmployee || !editCode.trim() || !editName.trim()) return;
            onSaveEmployee({
              id: editEmpId,
              oldEmployeeCode: editOldCode,
              employeeCode: editCode.trim(),
              employeeName: editName.trim(),
              position: editPos.trim() || 'พนักงาน',
              department: editDept.trim() || 'ฝ่ายปฏิบัติการ',
              affiliateCompany: editCompany,
              employeeType: editType,
              baseSalary: Math.max(0, Number(editSalary) || 0),
              defaultShiftMode: editShift,
              syncRename: editSyncRename,
            });
            setEditModalOpen(false);
          }}
        >
          <div className="px-6 py-5 flex flex-col gap-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  รหัสพนักงาน *
                </label>
                <input
                  type="text"
                  required
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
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
                  value={editSalary}
                  onChange={(e) => setEditSalary(e.target.value)}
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
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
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
                  value={editPos}
                  onChange={(e) => setEditPos(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  แผนก
                </label>
                <input
                  type="text"
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value)}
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
                  value={editCompany}
                  onChange={(e) => {
                    const comp = e.target.value;
                    setEditCompany(comp);
                    if (comp === 'KPOST') setEditShift('8h');
                    else if (comp === 'KHO') setEditShift('9h');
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
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as OTEmployeeType)}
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
                  value={editShift}
                  onChange={(e) => {
                    const nextShift = e.target.value as '8h' | '9h';
                    setEditShift(nextShift);
                    setEditCompany(nextShift === '9h' ? 'KHO' : 'KPOST');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
                >
                  <option value="8h">กะ 8 ชม. (KPOST)</option>
                  <option value="9h">กะ 9 ชม. (KHO)</option>
                </select>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#161B22] cursor-pointer">
              <input
                type="checkbox"
                checked={editSyncRename}
                onChange={(e) => setEditSyncRename(e.target.checked)}
                className="rounded text-[#00468B]"
              />
              <span>อัปเดตรหัส/ชื่อ/แผนกไปยังข้อมูลสแกนเวลาและรายการ OT เดิมด้วย</span>
            </label>
          </div>
          <footer className="flex items-center justify-end gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B]"
            >
              บันทึกการแก้ไข
            </button>
          </footer>
        </form>
      </Modal>

      {/* Delete Confirmation Modal (Single / Selected / Clear All Period) */}
      <Modal
        open={Boolean(deleteConfirm)}
        onClose={() => setDeleteConfirm(null)}
        role="alertdialog"
        kicker="Delete OT Data"
        title={
          deleteConfirm?.mode === 'all'
            ? 'ยืนยันการลบข้อมูล OT ทั้งรอบนี้?'
            : deleteConfirm?.mode === 'selected'
            ? `ยืนยันการลบข้อมูล OT ที่เลือก (${deleteConfirm.codes.length} คน)?`
            : 'ยืนยันการลบข้อมูล OT ของพนักงาน?'
        }
        subtitle={deleteConfirm?.label || ''}
        maxWidthClass="max-w-md"
      >
        <div className="px-6 py-5 flex flex-col gap-3 text-xs text-[#161B22]">
          <p className="text-[#424B57]">
            {deleteConfirm?.mode === 'all'
              ? `ระบบจะลบเวลาสแกนเข้า–ออกงาน (INPUT TIME), คำขอ OT อนุมัติ และค่าแก้ไข Manual ทั้งหมดในรอบ "${selectedMonth}"`
              : `ระบบจะลบเวลาสแกนเข้า–ออกงาน, คำขอ OT อนุมัติ และค่าแก้ไข Manual ของพนักงานที่เลือกในรอบ "${selectedMonth}"`}
          </p>
          <label className="flex items-start gap-2 p-3 rounded-lg bg-[#FEF3C7]/65 border border-[#D97706]/35 cursor-pointer">
            <input
              type="checkbox"
              checked={alsoRemoveFromStaff}
              onChange={(e) => setAlsoRemoveFromStaff(e.target.checked)}
              className="mt-0.5 rounded text-[#BA1A1A]"
            />
            <span>
              <strong>ลบรายชื่อพนักงานออกจากทะเบียน STAFF ด้วย</strong>
              <span className="block text-[11px] text-[#424B57] mt-0.5">
                {deleteConfirm?.mode === 'all'
                  ? 'หากติ๊กเลือก รายชื่อพนักงานทั้งหมดในทะเบียน STAFF จะถูกลบออกด้วย (เหมาะเมื่อนำเข้าไฟล์ผิดบริษัท/ผิดชุด)'
                  : 'หากติ๊กเลือก พนักงานเหล่านี้จะหายออกจากตารางสรุปทันที (หากไม่ติ๊ก จะล้างเฉพาะยอด OT รอบนี้เป็น 0)'}
              </span>
            </span>
          </label>
        </div>
        <footer className="flex items-center justify-end gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
          <button
            type="button"
            onClick={() => setDeleteConfirm(null)}
            className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22]"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={() => {
              if (!deleteConfirm) return;
              if (deleteConfirm.mode === 'all' && onClearAllPeriodData) {
                onClearAllPeriodData(alsoRemoveFromStaff);
                setSelectedCodes([]);
              } else if (onDeleteEmployeesInPeriod) {
                onDeleteEmployeesInPeriod({
                  employeeCodes: deleteConfirm.codes,
                  alsoRemoveFromStaff,
                });
                const removedSet = new Set(deleteConfirm.codes);
                setSelectedCodes((prev) => prev.filter((c) => !removedSet.has(c)));
              }
              setDeleteConfirm(null);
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
