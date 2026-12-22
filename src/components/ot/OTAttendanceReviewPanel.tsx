import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Moon,
  Plus,
  Search,
  Sliders,
  Trash2,
} from 'lucide-react';
import { Modal } from '../Modal';
import { OTDailyCalculationRow, OTEmployee } from '../../types';
import {
  ANOMALY_LABELS,
  formatHoursMinsThai,
  minutesToHours,
} from '../../utils/otEngine';

interface OTAttendanceReviewPanelProps {
  dailyRows: OTDailyCalculationRow[];
  staff: OTEmployee[];
  selectedMonth: string;
  isPeriodLocked: boolean;
  onOpenManualModal: (row: OTDailyCalculationRow) => void;
  onAddRawScan?: (payload: {
    employeeCode: string;
    employeeNameRaw: string;
    departmentRaw: string;
    workDate: string;
    rawCheckIn: string;
    rawCheckOut: string;
    scanSource: string;
  }) => void;
  onDeleteAttendanceRows?: (targets: Array<{ employeeCode: string; workDate: string }>) => void;
  onClearAllAttendance?: () => void;
}

type AttendanceFilter = 'all' | 'anomalies' | 'overnight' | 'holiday_sunday' | 'manual';
type AttendanceSort = 'date_asc' | 'date_desc' | 'code_asc' | 'scan_ot_desc';

export const OTAttendanceReviewPanel: React.FC<OTAttendanceReviewPanelProps> = ({
  dailyRows,
  staff,
  selectedMonth,
  isPeriodLocked,
  onOpenManualModal,
  onAddRawScan,
  onDeleteAttendanceRows,
  onClearAllAttendance,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<AttendanceFilter>('all');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<AttendanceSort>('date_asc');
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { mode: 'single'; targets: Array<{ employeeCode: string; workDate: string }>; label: string }
    | { mode: 'selected'; targets: Array<{ employeeCode: string; workDate: string }>; label: string }
    | { mode: 'all'; targets: Array<{ employeeCode: string; workDate: string }>; label: string }
    | null
  >(null);

  // Quick Add Raw Attendance modal
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [formEmpCode, setFormEmpCode] = useState<string>(staff[0]?.employeeCode || 'KTN-101');
  const [formDate, setFormDate] = useState<string>(
    selectedMonth !== 'ALL' ? `${selectedMonth}-15` : '2026-10-15'
  );
  const [formIn, setFormIn] = useState<string>('09:00');
  const [formOut, setFormOut] = useState<string>('20:00');
  const [formSource, setFormSource] = useState<string>('บันทึกสแกนบัตรเพิ่มเติม');

  const departments = useMemo(() => {
    const set = new Set<string>();
    dailyRows.forEach((r) => {
      if (r.department) set.add(r.department);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [dailyRows]);

  const counts = useMemo(() => {
    return {
      all: dailyRows.length,
      anomalies: dailyRows.filter((r) => r.anomalies.length > 0).length,
      overnight: dailyRows.filter((r) => r.isOvernight).length,
      holiday_sunday: dailyRows.filter((r) => r.dayType !== 'Workday').length,
      manual: dailyRows.filter((r) => r.hasManualAdjustment).length,
    };
  }, [dailyRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = dailyRows.filter((r) => {
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false;
      if (filterMode === 'anomalies' && r.anomalies.length === 0) return false;
      if (filterMode === 'overnight' && !r.isOvernight) return false;
      if (filterMode === 'holiday_sunday' && r.dayType === 'Workday') return false;
      if (filterMode === 'manual' && !r.hasManualAdjustment) return false;
      if (!q) return true;
      return (
        r.employeeCode.toLowerCase().includes(q) ||
        r.employeeName.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.workDate.includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'date_desc') {
        return b.workDate.localeCompare(a.workDate) || a.employeeCode.localeCompare(b.employeeCode);
      }
      if (sortBy === 'code_asc') {
        return a.employeeCode.localeCompare(b.employeeCode) || a.workDate.localeCompare(b.workDate);
      }
      if (sortBy === 'scan_ot_desc') {
        return b.scanOtMinutes - a.scanOtMinutes || a.workDate.localeCompare(b.workDate);
      }
      return a.workDate.localeCompare(b.workDate) || a.employeeCode.localeCompare(b.employeeCode);
    });
  }, [dailyRows, deptFilter, filterMode, searchQuery, sortBy]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddRawScan || isPeriodLocked) return;
    const emp = staff.find((s) => s.employeeCode === formEmpCode);
    onAddRawScan({
      employeeCode: formEmpCode,
      employeeNameRaw: emp ? emp.employeeNameTh || emp.employeeName : formEmpCode,
      departmentRaw: emp ? emp.departmentTh || emp.department : 'ไม่ระบุแผนก',
      workDate: formDate,
      rawCheckIn: formIn,
      rawCheckOut: formOut,
      scanSource: formSource.trim() || 'HR บันทึกเพิ่มเติม',
    });
    setAddModalOpen(false);
  };

  return (
    <section aria-label="ส่วนที่ 2 ตรวจสอบข้อมูลการทำงาน" className="flex flex-col gap-4">
      <div className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden">
        {/* Header & Filter Bar */}
        <div className="p-5 border-b border-[#C3CBD6] flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-medium text-[#00468B]">
                ส่วนที่ 2 · Time Attendance Review (INPUT TIME vs K2 & Holiday Rules)
              </p>
              <h2 className="font-title font-semibold text-lg text-[#161B22] mt-0.5">
                ตรวจสอบเวลาเข้า–ออกงานรายวัน ชั่วโมงทำงานจริง และความผิดปกติจากการสแกนบัตร
              </h2>
              <p className="font-body text-xs text-[#424B57] mt-0.5">
                รองรับกะข้ามวันอัตโนมัติ (เวลาออก &lt; เวลาเข้า) · วันอาทิตย์และวันหยุดกำหนดชั่วโมงปกติ = 0 · หากขาดเวลาสแกนออกระบบจะแจ้งเตือนและไม่คำนวณ OT อัตโนมัติ
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isPeriodLocked && onDeleteAttendanceRows && selectedRowKeys.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const targets = dailyRows
                      .filter((r) => selectedRowKeys.includes(r.rowKey))
                      .map((r) => ({ employeeCode: r.employeeCode, workDate: r.workDate }));
                    setDeleteConfirm({
                      mode: 'selected',
                      targets,
                      label: `รายการสแกนเวลาที่เลือก ${targets.length} รายการ`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] hover:opacity-90 text-xs font-label font-medium whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ลบที่เลือก ({selectedRowKeys.length})</span>
                </button>
              )}
              {!isPeriodLocked && onClearAllAttendance && dailyRows.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setDeleteConfirm({
                      mode: 'all',
                      targets: [],
                      label: `ข้อมูลเวลาสแกนทั้งหมด (${dailyRows.length} รายการ)`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#BA1A1A]/40 bg-white hover:bg-[#FEE2E2]/50 text-[#BA1A1A] text-xs font-label font-medium whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ลบเวลาสแกนทั้งหมด</span>
                </button>
              )}
              {onAddRawScan && (
                <button
                  type="button"
                  disabled={isPeriodLocked}
                  onClick={() => {
                    setFormEmpCode(staff[0]?.employeeCode || 'KTN-101');
                    setFormDate(
                      /^\d{4}-\d{2}$/.test(selectedMonth) ? `${selectedMonth}-15` : '2026-10-15'
                    );
                    setAddModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B] disabled:opacity-45 shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>เพิ่มรายการสแกนเวลา</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `ทั้งหมด (${counts.all})` },
                  { id: 'anomalies', label: `ผิดปกติ (${counts.anomalies})` },
                  { id: 'overnight', label: `ทำงานข้ามวัน (${counts.overnight})` },
                  { id: 'holiday_sunday', label: `อาทิตย์ & วันหยุด (${counts.holiday_sunday})` },
                  { id: 'manual', label: `แก้ไข Manual (${counts.manual})` },
                ] as const
              ).map((chip) => {
                const active = filterMode === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilterMode(chip.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-label font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#00468B] text-white'
                        : 'bg-[#EFF3F8] text-[#161B22] hover:bg-[#DCE7F7]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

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
                  placeholder="ค้นหารหัส / ชื่อ / วันที่..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs text-[#161B22] w-48"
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
                onChange={(e) => setSortBy(e.target.value as AttendanceSort)}
                aria-label="เรียงลำดับข้อมูล"
                className="px-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs text-[#161B22]"
              >
                <option value="date_asc">เรียงตามวันที่ (เก่า → ใหม่)</option>
                <option value="date_desc">เรียงตามวันที่ (ใหม่ → เก่า)</option>
                <option value="code_asc">เรียงตามรหัสพนักงาน</option>
                <option value="scan_ot_desc">OT สแกนมากสุดก่อน</option>
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#EFF3F8] border-b border-[#C3CBD6] font-label text-[11px] font-semibold text-[#424B57]">
                {!isPeriodLocked && onDeleteAttendanceRows && (
                  <th className="py-3 px-3 w-9 text-center">
                    <input
                      type="checkbox"
                      aria-label="เลือกรายการสแกนทั้งหมด"
                      checked={
                        filteredRows.length > 0 &&
                        filteredRows.every((r) => selectedRowKeys.includes(r.rowKey))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedRowKeys(filteredRows.map((r) => r.rowKey));
                        } else {
                          setSelectedRowKeys([]);
                        }
                      }}
                      className="rounded text-[#00468B]"
                    />
                  </th>
                )}
                <th className="py-3 px-3.5 whitespace-nowrap">รหัสพนักงาน</th>
                <th className="py-3 px-3.5">ชื่อพนักงาน / แผนก</th>
                <th className="py-3 px-3.5 whitespace-nowrap">วันที่ / ประเภทวัน</th>
                <th className="py-3 px-3.5 whitespace-nowrap">เวลาเข้า</th>
                <th className="py-3 px-3.5 whitespace-nowrap">เวลาออก</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">ทำงานจริง (ชม. / น.)</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">ชม.ปกติ (K2)</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">OT จากสแกนบัตร</th>
                <th className="py-3 px-3.5">สถานะ / ความผิดปกติ</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C3CBD6]/70 text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={!isPeriodLocked && onDeleteAttendanceRows ? 11 : 10}
                    className="py-10 text-center text-sm text-[#424B57]"
                  >
                    ไม่พบรายการเวลาเข้า–ออกงานตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const hasMissingOut = row.anomalies.includes('MISSING_CHECK_OUT');
                  const hasSerious =
                    hasMissingOut ||
                    row.anomalies.includes('MISSING_CHECK_IN') ||
                    row.anomalies.includes('UNKNOWN_EMPLOYEE');
                  const isChecked = selectedRowKeys.includes(row.rowKey);

                  return (
                    <tr
                      key={row.rowKey}
                      className={`hover:bg-[#F7F9FC] transition-colors ${
                        isChecked ? 'bg-[#E0EEFF]/35' : hasSerious ? 'bg-[#FEE2E2]/25' : ''
                      }`}
                    >
                      {!isPeriodLocked && onDeleteAttendanceRows && (
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`เลือก ${row.employeeCode} วันที่ ${row.workDate}`}
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedRowKeys((prev) =>
                                  prev.includes(row.rowKey) ? prev : [...prev, row.rowKey]
                                );
                              } else {
                                setSelectedRowKeys((prev) => prev.filter((k) => k !== row.rowKey));
                              }
                            }}
                            className="rounded text-[#00468B]"
                          />
                        </td>
                      )}
                      <td className="py-3 px-3.5 font-mono font-medium text-[#161B22] whitespace-nowrap tabular-nums">
                        {row.employeeCode}
                      </td>
                      <td className="py-3 px-3.5 min-w-[180px]">
                        <p className="font-medium text-[#161B22]">{row.employeeName}</p>
                        <p className="text-[11px] text-[#424B57]">{row.department}</p>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-mono text-[#161B22] tabular-nums">
                          <span>{row.workDate}</span>
                          {row.weekdayLabel && (
                            <span className="text-[#424B57]">({row.weekdayLabel})</span>
                          )}
                        </div>
                        <span
                          className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            row.dayType === 'Holiday'
                              ? 'bg-[#FCE7F3] text-[#9E005D]'
                              : row.dayType === 'Sunday'
                              ? 'bg-[#FEF3C7] text-[#78350F]'
                              : 'bg-[#EFF3F8] text-[#424B57]'
                          }`}
                        >
                          {row.dayType === 'Holiday'
                            ? `วันหยุด: ${row.holidayName || 'ประจำปี'}`
                            : row.dayType === 'Sunday'
                            ? 'วันอาทิตย์ (ปกติ 0)'
                            : 'วันทำงานปกติ'}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 font-mono whitespace-nowrap tabular-nums">
                        <span className={row.effectiveCheckIn ? 'text-[#161B22]' : 'text-[#BA1A1A] font-semibold'}>
                          {row.effectiveCheckIn || 'ว่าง'}
                        </span>
                        {row.hasManualAdjustment &&
                          row.manualAdjustment?.adjustedCheckIn &&
                          row.manualAdjustment.adjustedCheckIn !== row.rawCheckIn && (
                            <p className="text-[10px] text-[#424B57]">
                              เดิม: {row.rawCheckIn || 'ว่าง'}
                            </p>
                          )}
                      </td>
                      <td className="py-3 px-3.5 font-mono whitespace-nowrap tabular-nums">
                        <div className="flex items-center gap-1">
                          <span
                            className={
                              row.effectiveCheckOut ? 'text-[#161B22]' : 'text-[#BA1A1A] font-semibold'
                            }
                          >
                            {row.effectiveCheckOut || 'ไม่พบเวลาออก'}
                          </span>
                          {row.isOvernight && (
                            <span
                              title="เวลาออกน้อยกว่าเวลาเข้า — คำนวณทำงานข้ามวัน"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#E0EEFF] text-[#00468B] text-[10px] font-sans font-medium"
                            >
                              <Moon className="w-2.5 h-2.5" aria-hidden="true" />
                              ข้ามวัน
                            </span>
                          )}
                        </div>
                        {row.hasManualAdjustment &&
                          row.manualAdjustment?.adjustedCheckOut &&
                          row.manualAdjustment.adjustedCheckOut !== row.rawCheckOut && (
                            <p className="text-[10px] text-[#424B57]">
                              เดิม: {row.rawCheckOut || 'ว่าง'}
                            </p>
                          )}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap tabular-nums">
                        {row.actualMinutes > 0 ? (
                          <div>
                            <span className="font-medium text-[#161B22]">
                              {minutesToHours(row.actualMinutes).toFixed(2)} ชม.
                            </span>
                            <p className="text-[10px] text-[#424B57]">
                              ({row.actualMinutes} น.{row.breakDeductedMinutes > 0 ? ` · หักพัก ${row.breakDeductedMinutes}น.` : ''})
                            </p>
                          </div>
                        ) : (
                          <span className="text-[#424B57]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap tabular-nums">
                        <span className="text-[#161B22]">
                          {minutesToHours(row.normalWorkMinutes).toFixed(2)} ชม.
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap tabular-nums">
                        {hasMissingOut ? (
                          <span className="text-[#BA1A1A] font-medium">งดคำนวณ (0.00)</span>
                        ) : (
                          <div>
                            <span
                              className={`font-semibold ${
                                row.scanOtMinutes > 0 ? 'text-[#00468B]' : 'text-[#424B57]'
                              }`}
                            >
                              {minutesToHours(row.scanOtMinutes).toFixed(2)} ชม.
                            </span>
                            {row.scanOtMinutes > 0 && (
                              <p className="text-[10px] text-[#424B57]">
                                ({formatHoursMinsThai(row.scanOtMinutes)})
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3.5 min-w-[210px]">
                        <div className="flex flex-col gap-1">
                          {row.hasManualAdjustment && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E0EEFF] text-[#00468B] text-[10px] font-medium w-fit">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              แก้ไข Manual แล้ว
                            </span>
                          )}
                          {row.anomalies.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#14532D]">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              ข้อมูลเวลาปกติ
                            </span>
                          ) : (
                            row.anomalies.map((code) => (
                              <span
                                key={code}
                                className={`inline-flex items-start gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${
                                  code === 'MISSING_CHECK_OUT' ||
                                  code === 'MISSING_CHECK_IN' ||
                                  code === 'UNKNOWN_EMPLOYEE'
                                    ? 'bg-[#FEE2E2] text-[#7F1D1D]'
                                    : 'bg-[#FEF3C7] text-[#78350F]'
                                }`}
                              >
                                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{ANOMALY_LABELS[code]}</span>
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenManualModal(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#C3CBD6] bg-white hover:bg-[#EFF3F8] text-[11px] font-label font-medium text-[#161B22] whitespace-nowrap"
                          >
                            <Sliders className="w-3 h-3 text-[#00468B]" aria-hidden="true" />
                            <span>{row.hasManualAdjustment ? 'ดู/แก้ Manual' : 'แก้ไข Manual'}</span>
                          </button>
                          {!isPeriodLocked && onDeleteAttendanceRows && (
                            <button
                              type="button"
                              title="ลบรายการสแกนเวลานี้"
                              aria-label={`ลบเวลาสแกน ${row.employeeCode} วันที่ ${row.workDate}`}
                              onClick={() =>
                                setDeleteConfirm({
                                  mode: 'single',
                                  targets: [{ employeeCode: row.employeeCode, workDate: row.workDate }],
                                  label: `${row.employeeCode} (${row.employeeName}) · วันที่ ${row.workDate}`,
                                })
                              }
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
          </table>
        </div>
      </div>

      {/* Quick Add Raw Scan Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        kicker="INPUT TIME"
        title="เพิ่มข้อมูลสแกนเวลาเข้า–ออกงานรายวัน"
        subtitle="บันทึกเวลาสแกนเพิ่มเติมเข้ารอบเดือนเพื่อนำมาตรวจสอบและคำนวณ OT"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleAddSubmit}>
          <div className="px-6 py-5 flex flex-col gap-4">
            <div>
              <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                พนักงาน (STAFF) *
              </label>
              <select
                value={formEmpCode}
                onChange={(e) => setFormEmpCode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
              >
                {staff.map((emp) => (
                  <option key={emp.id} value={emp.employeeCode}>
                    {emp.employeeCode} — {emp.employeeNameTh || emp.employeeName} (
                    {emp.departmentTh || emp.department})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                วันที่ทำงาน *
              </label>
              <input
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  เวลาเข้า (HH:mm)
                </label>
                <input
                  type="time"
                  value={formIn}
                  onChange={(e) => setFormIn(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22]"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  เวลาออก (HH:mm หรือว่าง)
                </label>
                <input
                  type="time"
                  value={formOut}
                  onChange={(e) => setFormOut(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22]"
                />
              </div>
            </div>
            <div>
              <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                เครื่องสแกน / แหล่งข้อมูล
              </label>
              <input
                type="text"
                value={formSource}
                onChange={(e) => setFormSource(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
              />
            </div>
          </div>
          <footer className="flex items-center justify-end gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B]"
            >
              บันทึกรายการสแกน
            </button>
          </footer>
        </form>
      </Modal>
      {/* Delete Attendance Confirmation Modal */}
      <Modal
        open={Boolean(deleteConfirm)}
        onClose={() => setDeleteConfirm(null)}
        role="alertdialog"
        kicker="INPUT TIME"
        title={
          deleteConfirm?.mode === 'all'
            ? 'ยืนยันการลบข้อมูลเวลาสแกนทั้งหมด?'
            : deleteConfirm?.mode === 'selected'
            ? `ยืนยันการลบรายการสแกนที่เลือก (${deleteConfirm.targets.length} รายการ)?`
            : 'ยืนยันการลบรายการสแกนเวลา?'
        }
        subtitle={deleteConfirm?.label || ''}
        maxWidthClass="max-w-md"
      >
        <div className="px-6 py-4 text-xs text-[#424B57]">
          ระบบจะลบข้อมูลเวลาสแกนเข้า–ออกงาน (และค่าปรับแก้ Manual ของรายการนั้น) ออกจากรอบนี้พร้อมบันทึก Audit Log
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
              if (deleteConfirm.mode === 'all' && onClearAllAttendance) {
                onClearAllAttendance();
                setSelectedRowKeys([]);
              } else if (onDeleteAttendanceRows) {
                onDeleteAttendanceRows(deleteConfirm.targets);
                const removedSet = new Set(
                  deleteConfirm.targets.map(
                    (t) => `${t.employeeCode.toLowerCase()}__${t.workDate}`
                  )
                );
                setSelectedRowKeys((prev) =>
                  prev.filter((k) => !removedSet.has(k.toLowerCase()))
                );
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
