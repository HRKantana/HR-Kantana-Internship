import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  Moon,
  Pencil,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Modal } from '../Modal';
import { OTApprovedRequestRecord, OTEmployee } from '../../types';
import {
  calcIntervalMinutes,
  formatHoursMinsThai,
  minutesToHours,
  parseClockMinutes,
  resolveApprovedIntervalsForDay,
} from '../../utils/otEngine';

interface OTApprovedReviewPanelProps {
  selectedMonth: string;
  approvedRequests: OTApprovedRequestRecord[];
  staff: OTEmployee[];
  isPeriodLocked: boolean;
  onAddApprovedRequest: (req: Omit<OTApprovedRequestRecord, 'id' | 'importedAt'>) => void;
  onUpdateApprovedRequest?: (req: OTApprovedRequestRecord) => void;
  onUpdateApprovalStatus: (
    id: number,
    nextStatus: OTApprovedRequestRecord['approvalStatus']
  ) => void;
  onDeleteApprovedRequest: (id: number) => void;
  onBulkDeleteApprovedRequests?: (ids: number[]) => void;
  onClearAllApprovedRequests?: () => void;
}

type ApprovedFilter = 'all' | 'Approved' | 'Pending' | 'Rejected' | 'overlap';

export const OTApprovedReviewPanel: React.FC<OTApprovedReviewPanelProps> = ({
  selectedMonth,
  approvedRequests,
  staff,
  isPeriodLocked,
  onAddApprovedRequest,
  onUpdateApprovedRequest,
  onUpdateApprovalStatus,
  onDeleteApprovedRequest,
  onBulkDeleteApprovedRequests,
  onClearAllApprovedRequests,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<ApprovedFilter>('all');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { mode: 'selected'; ids: number[]; label: string }
    | { mode: 'all'; ids: number[]; label: string }
    | null
  >(null);

  // Add / Edit Approved OT Request modal
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [editingRequest, setEditingRequest] = useState<OTApprovedRequestRecord | null>(null);
  const [formEmpCode, setFormEmpCode] = useState<string>(staff[0]?.employeeCode || 'KTN-101');
  const [formDate, setFormDate] = useState<string>(
    /^\d{4}-\d{2}$/.test(selectedMonth) ? `${selectedMonth}-15` : '2026-10-15'
  );
  const [formProject, setFormProject] = useState<string>('');
  const [formSaleOrder, setFormSaleOrder] = useState<string>('SO-2610-0100');
  const [formStart, setFormStart] = useState<string>('18:00');
  const [formEnd, setFormEnd] = useState<string>('21:00');
  const [formStatus, setFormStatus] =
    useState<OTApprovedRequestRecord['approvalStatus']>('Approved');
  const [formNotes, setFormNotes] = useState<string>('');

  const staffMap = useMemo(() => {
    const map = new Map<string, OTEmployee>();
    staff.forEach((s) => map.set(s.employeeCode.toLowerCase(), s));
    return map;
  }, [staff]);

  const monthRequests = useMemo(() => {
    return approvedRequests.filter(
      (r) => selectedMonth === 'ALL' || r.workDate.startsWith(selectedMonth)
    );
  }, [approvedRequests, selectedMonth]);

  // Detect same-day overlaps per employee + workDate
  const overlapByDayKey = useMemo(() => {
    const grouped = new Map<string, OTApprovedRequestRecord[]>();
    monthRequests.forEach((r) => {
      const k = `${r.employeeCode.toLowerCase()}__${r.workDate}`;
      const list = grouped.get(k) || [];
      list.push(r);
      grouped.set(k, list);
    });
    const result = new Map<
      string,
      { hasOverlap: boolean; overlapMinutes: number; dedupedMinutes: number; count: number }
    >();
    grouped.forEach((reqs, key) => {
      const info = resolveApprovedIntervalsForDay(reqs);
      result.set(key, {
        hasOverlap: info.hasOverlap,
        overlapMinutes: info.overlapMinutes,
        dedupedMinutes: info.dedupedMinutes,
        count: reqs.length,
      });
    });
    return result;
  }, [monthRequests]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    monthRequests.forEach((r) => {
      const emp = staffMap.get(r.employeeCode.toLowerCase());
      const dept = (emp ? emp.departmentTh || emp.department : '') || r.departmentRaw;
      if (dept) set.add(dept);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [monthRequests, staffMap]);

  const counts = useMemo(() => {
    let overlapRows = 0;
    monthRequests.forEach((r) => {
      const ov = overlapByDayKey.get(`${r.employeeCode.toLowerCase()}__${r.workDate}`);
      if (ov?.hasOverlap) overlapRows += 1;
    });
    return {
      all: monthRequests.length,
      Approved: monthRequests.filter((r) => r.approvalStatus === 'Approved').length,
      Pending: monthRequests.filter((r) => r.approvalStatus === 'Pending').length,
      Rejected: monthRequests.filter((r) => r.approvalStatus === 'Rejected').length,
      overlap: overlapRows,
    };
  }, [monthRequests, overlapByDayKey]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...monthRequests]
      .filter((r) => {
        const emp = staffMap.get(r.employeeCode.toLowerCase());
        const dept = (emp ? emp.departmentTh || emp.department : '') || r.departmentRaw || 'ไม่ระบุแผนก';
        const name = (emp ? emp.employeeNameTh || emp.employeeName : '') || r.employeeNameRaw;
        const ov = overlapByDayKey.get(`${r.employeeCode.toLowerCase()}__${r.workDate}`);

        if (deptFilter !== 'ALL' && dept !== deptFilter) return false;
        if (filterMode === 'Approved' && r.approvalStatus !== 'Approved') return false;
        if (filterMode === 'Pending' && r.approvalStatus !== 'Pending') return false;
        if (filterMode === 'Rejected' && r.approvalStatus !== 'Rejected') return false;
        if (filterMode === 'overlap' && !ov?.hasOverlap) return false;

        if (!q) return true;
        return (
          r.employeeCode.toLowerCase().includes(q) ||
          name.toLowerCase().includes(q) ||
          r.projectTitle.toLowerCase().includes(q) ||
          r.saleOrder.toLowerCase().includes(q) ||
          r.workDate.includes(q)
        );
      })
      .sort(
        (a, b) =>
          a.workDate.localeCompare(b.workDate) || a.employeeCode.localeCompare(b.employeeCode)
      );
  }, [deptFilter, filterMode, monthRequests, overlapByDayKey, searchQuery, staffMap]);

  const overlapDaySummaryList = useMemo(() => {
    const list: Array<{ key: string; employeeCode: string; workDate: string; overlapMinutes: number; dedupedMinutes: number }> = [];
    overlapByDayKey.forEach((val, key) => {
      if (val.hasOverlap) {
        const [employeeCode, workDate] = key.split('__');
        list.push({
          key,
          employeeCode: employeeCode.toUpperCase(),
          workDate,
          overlapMinutes: val.overlapMinutes,
          dedupedMinutes: val.dedupedMinutes,
        });
      }
    });
    return list;
  }, [overlapByDayKey]);

  const computedFormMinutes = useMemo(() => {
    const sMin = parseClockMinutes(formStart);
    const eMin = parseClockMinutes(formEnd);
    if (sMin === null || eMin === null) return { durationMinutes: 0, isOvernight: false };
    return calcIntervalMinutes(sMin, eMin);
  }, [formEnd, formStart]);

  const handleSubmitNewRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPeriodLocked) return;
    const emp = staffMap.get(formEmpCode.toLowerCase());
    if (editingRequest && onUpdateApprovedRequest) {
      onUpdateApprovedRequest({
        ...editingRequest,
        workDate: formDate,
        employeeCode: formEmpCode,
        employeeNameRaw: emp ? emp.employeeNameTh || emp.employeeName : formEmpCode,
        departmentRaw: emp
          ? emp.departmentTh || emp.department
          : editingRequest.departmentRaw || 'ไม่ระบุแผนก',
        projectTitle: formProject.trim() || 'งาน OT ตามคำขอหัวหน้างาน',
        saleOrder: formSaleOrder.trim() || '—',
        startTime: formStart,
        endTime: formEnd,
        approvedMinutes: computedFormMinutes.durationMinutes,
        approvalStatus: formStatus,
        notes: formNotes.trim() || undefined,
      });
    } else {
      onAddApprovedRequest({
        workDate: formDate,
        employeeCode: formEmpCode,
        employeeNameRaw: emp ? emp.employeeNameTh || emp.employeeName : formEmpCode,
        departmentRaw: emp ? emp.departmentTh || emp.department : 'ไม่ระบุแผนก',
        projectTitle: formProject.trim() || 'งาน OT ตามคำขอหัวหน้างาน',
        saleOrder: formSaleOrder.trim() || '—',
        startTime: formStart,
        endTime: formEnd,
        approvedMinutes: computedFormMinutes.durationMinutes,
        approvalStatus: formStatus,
        notes: formNotes.trim() || undefined,
      });
    }
    setEditingRequest(null);
    setFormProject('');
    setFormNotes('');
    setAddModalOpen(false);
  };

  return (
    <section aria-label="ส่วนที่ 3 ตรวจสอบ OT ที่ได้รับอนุมัติ" className="flex flex-col gap-4">
      {overlapDaySummaryList.length > 0 && (
        <div className="p-4 rounded-xl bg-[#FEF3C7]/75 border border-[#D97706]/40 flex flex-col gap-1.5 text-xs text-[#78350F]">
          <div className="flex items-center gap-2 font-title font-semibold text-sm text-[#78350F]">
            <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              พบคำขอ OT อนุมัติซ้อนทับเวลาในวันเดียวกัน ({overlapDaySummaryList.length} วัน) — ระบบตัดช่วงเวลาที่ทับซ้อนออกให้อัตโนมัติเพื่อป้องกันการจ่ายซ้ำ
            </span>
          </div>
          <div className="flex flex-wrap gap-3 font-mono text-[11px] mt-0.5">
            {overlapDaySummaryList.map((ov) => (
              <span key={ov.key} className="px-2 py-1 rounded bg-white/80 border border-[#D97706]/30">
                {ov.employeeCode} · {ov.workDate}: หักเวลาทับซ้อนออก {formatHoursMinsThai(ov.overlapMinutes)} (คงเหลืออนุมัติสุทธิ{' '}
                {minutesToHours(ov.dedupedMinutes).toFixed(2)} ชม.)
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden">
        <div className="p-5 border-b border-[#C3CBD6] flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-medium text-[#00468B]">
                ส่วนที่ 3 · Approved OT Review (INPUT OT อนุมัติ & Overlap Detection)
              </p>
              <h2 className="font-title font-semibold text-lg text-[#161B22] mt-0.5">
                ตรวจสอบรายการคำขอ OT ที่ได้รับอนุมัติ (โปรเจกต์ · Sale Order · ช่วงเวลา)
              </h2>
              <p className="font-body text-xs text-[#424B57] mt-0.5">
                นำชั่วโมง OT ที่อนุมัติไปเทียบกับ OT จากการสแกนบัตรด้วยเกณฑ์ MIN(OT สแกน, OT อนุมัติ) ในส่วนคำนวณ OT
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isPeriodLocked && onBulkDeleteApprovedRequests && selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setDeleteConfirm({
                      mode: 'selected',
                      ids: selectedIds,
                      label: `คำขอ OT อนุมัติที่เลือก ${selectedIds.length} รายการ`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] hover:opacity-90 text-xs font-label font-medium whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ลบที่เลือก ({selectedIds.length})</span>
                </button>
              )}
              {!isPeriodLocked && onClearAllApprovedRequests && monthRequests.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setDeleteConfirm({
                      mode: 'all',
                      ids: monthRequests.map((r) => r.id),
                      label: `คำขอ OT อนุมัติทั้งหมดในรอบนี้ (${monthRequests.length} รายการ)`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#BA1A1A]/40 bg-white hover:bg-[#FEE2E2]/50 text-[#BA1A1A] text-xs font-label font-medium whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ลบคำขอ OT ทั้งหมด</span>
                </button>
              )}
              <button
                type="button"
                disabled={isPeriodLocked}
                onClick={() => {
                  setEditingRequest(null);
                  setFormEmpCode(staff[0]?.employeeCode || 'KTN-101');
                  setFormDate(
                    /^\d{4}-\d{2}$/.test(selectedMonth) ? `${selectedMonth}-15` : '2026-10-15'
                  );
                  setFormProject('');
                  setFormSaleOrder('SO-2610-0100');
                  setFormStart('18:00');
                  setFormEnd('21:00');
                  setFormStatus('Approved');
                  setFormNotes('');
                  setAddModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B] disabled:opacity-45 shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>เพิ่มคำขอ OT อนุมัติ</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `ทั้งหมด (${counts.all})` },
                  { id: 'Approved', label: `อนุมัติแล้ว (${counts.Approved})` },
                  { id: 'Pending', label: `รออนุมัติ (${counts.Pending})` },
                  { id: 'Rejected', label: `ไม่อนุมัติ (${counts.Rejected})` },
                  { id: 'overlap', label: `เวลาซ้อนทับ (${counts.overlap})` },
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
                  placeholder="ค้นหารหัส / ชื่อ / โปรเจกต์ / SO..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs text-[#161B22] w-56"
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
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#EFF3F8] border-b border-[#C3CBD6] font-label text-[11px] font-semibold text-[#424B57]">
                {!isPeriodLocked && onBulkDeleteApprovedRequests && (
                  <th className="py-3 px-3 w-9 text-center">
                    <input
                      type="checkbox"
                      aria-label="เลือกคำขอ OT ทั้งหมด"
                      checked={
                        filteredRequests.length > 0 &&
                        filteredRequests.every((r) => selectedIds.includes(r.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(filteredRequests.map((r) => r.id));
                        } else {
                          setSelectedIds([]);
                        }
                      }}
                      className="rounded text-[#00468B]"
                    />
                  </th>
                )}
                <th className="py-3 px-3.5 whitespace-nowrap">วันที่ทำ OT</th>
                <th className="py-3 px-3.5">รหัส & ชื่อพนักงาน</th>
                <th className="py-3 px-3.5">แผนก</th>
                <th className="py-3 px-3.5">ชื่องาน / โปรเจกต์</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Sale Order</th>
                <th className="py-3 px-3.5 whitespace-nowrap">เวลาเริ่ม – สิ้นสุด</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">OT ที่อนุมัติ</th>
                <th className="py-3 px-3.5">สถานะอนุมัติ</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C3CBD6]/70 text-xs">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td
                    colSpan={!isPeriodLocked && onBulkDeleteApprovedRequests ? 10 : 9}
                    className="py-10 text-center text-sm text-[#424B57]"
                  >
                    ไม่พบรายการคำขอ OT ที่ได้รับอนุมัติตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => {
                  const emp = staffMap.get(req.employeeCode.toLowerCase());
                  const name = (emp ? emp.employeeNameTh || emp.employeeName : '') || req.employeeNameRaw;
                  const dept = (emp ? emp.departmentTh || emp.department : '') || req.departmentRaw || 'ไม่ระบุแผนก';
                  const ov = overlapByDayKey.get(`${req.employeeCode.toLowerCase()}__${req.workDate}`);
                  const sMin = parseClockMinutes(req.startTime);
                  const eMin = parseClockMinutes(req.endTime);
                  const isOvernight =
                    sMin !== null && eMin !== null ? calcIntervalMinutes(sMin, eMin).isOvernight : false;
                  const isChecked = selectedIds.includes(req.id);

                  return (
                    <tr
                      key={req.id}
                      className={`hover:bg-[#F7F9FC] transition-colors ${
                        isChecked ? 'bg-[#E0EEFF]/35' : ov?.hasOverlap ? 'bg-[#FEF3C7]/25' : ''
                      }`}
                    >
                      {!isPeriodLocked && onBulkDeleteApprovedRequests && (
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`เลือกคำขอ ${req.employeeCode} ${req.workDate}`}
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedIds((prev) =>
                                  prev.includes(req.id) ? prev : [...prev, req.id]
                                );
                              } else {
                                setSelectedIds((prev) => prev.filter((x) => x !== req.id));
                              }
                            }}
                            className="rounded text-[#00468B]"
                          />
                        </td>
                      )}
                      <td className="py-3 px-3.5 font-mono text-[#161B22] whitespace-nowrap tabular-nums">
                        {req.workDate}
                      </td>
                      <td className="py-3 px-3.5 min-w-[175px]">
                        <p className="font-mono font-semibold text-[#00468B]">{req.employeeCode}</p>
                        <p className="font-medium text-[#161B22]">{name}</p>
                      </td>
                      <td className="py-3 px-3.5 text-[#424B57] min-w-[130px]">{dept}</td>
                      <td className="py-3 px-3.5 min-w-[200px]">
                        <p className="font-medium text-[#161B22]">{req.projectTitle}</p>
                        {req.notes && (
                          <p className="text-[11px] text-[#424B57] mt-0.5">{req.notes}</p>
                        )}
                        {ov?.hasOverlap && (
                          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded bg-[#FEF3C7] text-[#78350F] text-[10px] font-medium">
                            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                            ซ้อนทับในวันเดียวกัน (รวมสุทธิ {minutesToHours(ov.dedupedMinutes).toFixed(2)} ชม.)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 font-mono text-[#161B22] whitespace-nowrap">
                        {req.saleOrder || '—'}
                      </td>
                      <td className="py-3 px-3.5 font-mono whitespace-nowrap tabular-nums">
                        <span>
                          {req.startTime} – {req.endTime}
                        </span>
                        {isOvernight && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#E0EEFF] text-[#00468B] text-[10px] font-sans">
                            <Moon className="w-2.5 h-2.5" aria-hidden="true" />
                            ข้ามวัน
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono whitespace-nowrap tabular-nums">
                        <span className="font-semibold text-[#161B22]">
                          {minutesToHours(req.approvedMinutes).toFixed(2)} ชม.
                        </span>
                        <p className="text-[10px] text-[#424B57]">
                          ({req.approvedMinutes} นาที)
                        </p>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                              req.approvalStatus === 'Approved'
                                ? 'bg-[#DCFCE7] text-[#14532D]'
                                : req.approvalStatus === 'Pending'
                                ? 'bg-[#FEF3C7] text-[#78350F]'
                                : 'bg-[#FEE2E2] text-[#7F1D1D]'
                            }`}
                          >
                            {req.approvalStatus === 'Approved' && (
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            )}
                            {req.approvalStatus === 'Pending' && (
                              <Clock className="w-3 h-3" aria-hidden="true" />
                            )}
                            {req.approvalStatus === 'Rejected' && (
                              <XCircle className="w-3 h-3" aria-hidden="true" />
                            )}
                            {req.approvalStatus === 'Approved'
                              ? 'อนุมัติแล้ว'
                              : req.approvalStatus === 'Pending'
                              ? 'รออนุมัติ'
                              : 'ไม่อนุมัติ'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {req.approvalStatus !== 'Approved' && (
                            <button
                              type="button"
                              disabled={isPeriodLocked}
                              onClick={() => onUpdateApprovalStatus(req.id, 'Approved')}
                              className="px-2 py-1 rounded bg-[#DCFCE7] text-[#14532D] hover:opacity-85 text-[11px] font-label font-medium disabled:opacity-40"
                            >
                              อนุมัติ
                            </button>
                          )}
                          {req.approvalStatus === 'Approved' && (
                            <button
                              type="button"
                              disabled={isPeriodLocked}
                              onClick={() => onUpdateApprovalStatus(req.id, 'Rejected')}
                              className="px-2 py-1 rounded bg-[#EFF3F8] text-[#424B57] hover:bg-[#FEE2E2] hover:text-[#7F1D1D] text-[11px] font-label font-medium disabled:opacity-40"
                            >
                              ยกเลิก
                            </button>
                          )}
                          {onUpdateApprovedRequest && (
                            <button
                              type="button"
                              disabled={isPeriodLocked}
                              title="แก้ไขคำขอ OT"
                              aria-label="แก้ไขคำขอ OT"
                              onClick={() => {
                                setEditingRequest(req);
                                setFormEmpCode(req.employeeCode);
                                setFormDate(req.workDate);
                                setFormProject(req.projectTitle);
                                setFormSaleOrder(req.saleOrder || '');
                                setFormStart(req.startTime);
                                setFormEnd(req.endTime);
                                setFormStatus(req.approvalStatus);
                                setFormNotes(req.notes || '');
                                setAddModalOpen(true);
                              }}
                              className="p-1.5 rounded text-[#424B57] hover:bg-[#EFF3F8] hover:text-[#00468B] disabled:opacity-40"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isPeriodLocked}
                            aria-label="ลบคำขอ OT"
                            onClick={() => onDeleteApprovedRequest(req.id)}
                            className="p-1.5 rounded text-[#424B57] hover:bg-[#FEE2E2] hover:text-[#BA1A1A] disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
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

      {/* Add / Edit Approved OT Request Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => {
          setEditingRequest(null);
          setAddModalOpen(false);
        }}
        kicker="INPUT OT อนุมัติ"
        title={
          editingRequest
            ? `แก้ไขคำขอ OT · ${editingRequest.employeeCode}`
            : 'เพิ่มรายการคำขอ OT ที่ได้รับอนุมัติ'
        }
        subtitle="บันทึกคำขอ OT ตามโปรเจกต์/Sale Order เพื่อใช้เปรียบเทียบกับเวลาสแกนบัตร"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmitNewRequest}>
          <div className="px-6 py-5 flex flex-col gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  พนักงาน *
                </label>
                <select
                  value={formEmpCode}
                  onChange={(e) => setFormEmpCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
                >
                  {staff.map((emp) => (
                    <option key={emp.id} value={emp.employeeCode}>
                      {emp.employeeCode} — {emp.employeeNameTh || emp.employeeName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  วันที่ทำ OT *
                </label>
                <input
                  type="date"
                  required
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  ชื่องาน / โปรเจกต์ *
                </label>
                <input
                  type="text"
                  required
                  value={formProject}
                  onChange={(e) => setFormProject(e.target.value)}
                  placeholder="เช่น ตัดต่อเทปพิเศษ หรือ อัปเกรดเซิร์ฟเวอร์"
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  Sale Order
                </label>
                <input
                  type="text"
                  value={formSaleOrder}
                  onChange={(e) => setFormSaleOrder(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  เวลาเริ่ม *
                </label>
                <input
                  type="time"
                  required
                  value={formStart}
                  onChange={(e) => setFormStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22]"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  เวลาสิ้นสุด *
                </label>
                <input
                  type="time"
                  required
                  value={formEnd}
                  onChange={(e) => setFormEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22]"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                  สถานะอนุมัติ
                </label>
                <select
                  value={formStatus}
                  onChange={(e) =>
                    setFormStatus(e.target.value as OTApprovedRequestRecord['approvalStatus'])
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
                >
                  <option value="Approved">อนุมัติแล้ว</option>
                  <option value="Pending">รออนุมัติ</option>
                  <option value="Rejected">ไม่อนุมัติ</option>
                </select>
              </div>
            </div>

            <p className="font-mono text-xs text-[#00468B] bg-[#EFF3F8] px-3 py-2 rounded-lg tabular-nums">
              ระยะเวลาตามคำขอ: {formatHoursMinsThai(computedFormMinutes.durationMinutes)} (
              {minutesToHours(computedFormMinutes.durationMinutes).toFixed(2)} ชม.)
              {computedFormMinutes.isOvernight ? ' · ทำงานข้ามวัน' : ''}
            </p>

            <div>
              <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                หมายเหตุเพิ่มเติม
              </label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="เช่น หัวหน้างานอนุมัติล่วงหน้าทางระบบ"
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
              บันทึกคำขอ OT อนุมัติ
            </button>
          </footer>
        </form>
      </Modal>
      {/* Bulk / Clear All Approved OT Confirm Modal */}
      <Modal
        open={Boolean(deleteConfirm)}
        onClose={() => setDeleteConfirm(null)}
        role="alertdialog"
        kicker="INPUT OT อนุมัติ"
        title={
          deleteConfirm?.mode === 'all'
            ? 'ยืนยันการลบคำขอ OT ทั้งหมดในรอบนี้?'
            : `ยืนยันการลบคำขอ OT ที่เลือก (${deleteConfirm?.ids.length || 0} รายการ)?`
        }
        subtitle={deleteConfirm?.label || ''}
        maxWidthClass="max-w-md"
      >
        <div className="px-6 py-4 text-xs text-[#424B57]">
          ระบบจะลบรายการคำขอ OT ที่อนุมัติออกจากรอบนี้และบันทึกลง Audit Log (ยอดชั่วโมงเบิกได้ AB จะคำนวณใหม่ทันที)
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
              if (deleteConfirm.mode === 'all' && onClearAllApprovedRequests) {
                onClearAllApprovedRequests();
                setSelectedIds([]);
              } else if (onBulkDeleteApprovedRequests) {
                onBulkDeleteApprovedRequests(deleteConfirm.ids);
                const removedSet = new Set(deleteConfirm.ids);
                setSelectedIds((prev) => prev.filter((id) => !removedSet.has(id)));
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
