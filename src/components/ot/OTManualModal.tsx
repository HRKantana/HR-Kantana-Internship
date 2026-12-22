import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Sliders } from 'lucide-react';
import { Modal } from '../Modal';
import {
  OTAdjustmentReasonCategory,
  OTDailyCalculationRow,
} from '../../types';
import { ADJUSTMENT_REASON_LABELS, formatHoursMinsThai } from '../../utils/otEngine';

interface OTManualModalProps {
  open: boolean;
  onClose: () => void;
  row: OTDailyCalculationRow | null;
  isPeriodLocked: boolean;
  editorName: string;
  onSave: (payload: {
    employeeCode: string;
    workDate: string;
    reasonCategory: OTAdjustmentReasonCategory;
    reasonText: string;
    adjustedCheckIn: string;
    adjustedCheckOut: string;
    overrideNormalMinutes?: number;
    overrideApprovedMinutes?: number;
  }) => void;
  onRevert?: (employeeCode: string, workDate: string, reasonText: string) => void;
}

export const OTManualModal: React.FC<OTManualModalProps> = ({
  open,
  onClose,
  row,
  isPeriodLocked,
  editorName,
  onSave,
  onRevert,
}) => {
  const [reasonCategory, setReasonCategory] =
    useState<OTAdjustmentReasonCategory>('forgot_clock_out');
  const [adjustedCheckIn, setAdjustedCheckIn] = useState<string>('09:00');
  const [adjustedCheckOut, setAdjustedCheckOut] = useState<string>('18:00');
  const [useNormalOverride, setUseNormalOverride] = useState<boolean>(false);
  const [normalHoursInput, setNormalHoursInput] = useState<string>('8');
  const [useApprovedOverride, setUseApprovedOverride] = useState<boolean>(false);
  const [approvedHoursInput, setApprovedHoursInput] = useState<string>('0');
  const [reasonText, setReasonText] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!row || !open) return;
    setErrorMsg('');
    if (row.manualAdjustment) {
      setReasonCategory(row.manualAdjustment.reasonCategory);
      setAdjustedCheckIn(row.manualAdjustment.adjustedCheckIn || row.rawCheckIn || '09:00');
      setAdjustedCheckOut(row.manualAdjustment.adjustedCheckOut || row.rawCheckOut || '');
      if (row.manualAdjustment.overrideNormalMinutes !== undefined) {
        setUseNormalOverride(true);
        setNormalHoursInput(
          String(Math.round((row.manualAdjustment.overrideNormalMinutes / 60) * 100) / 100)
        );
      } else {
        setUseNormalOverride(false);
        setNormalHoursInput(String(Math.round((row.normalWorkMinutes / 60) * 100) / 100));
      }
      if (row.manualAdjustment.overrideApprovedMinutes !== undefined) {
        setUseApprovedOverride(true);
        setApprovedHoursInput(
          String(Math.round((row.manualAdjustment.overrideApprovedMinutes / 60) * 100) / 100)
        );
      } else {
        setUseApprovedOverride(false);
        setApprovedHoursInput(String(Math.round((row.approvedOtMinutes / 60) * 100) / 100));
      }
      setReasonText(row.manualAdjustment.reasonText || '');
    } else {
      const defaultCat: OTAdjustmentReasonCategory = !row.rawCheckOut
        ? 'forgot_clock_out'
        : !row.rawCheckIn
        ? 'forgot_clock_in'
        : row.isOvernight
        ? 'overnight_work'
        : 'special_other';
      setReasonCategory(defaultCat);
      setAdjustedCheckIn(row.rawCheckIn || '09:00');
      setAdjustedCheckOut(row.rawCheckOut || '');
      setUseNormalOverride(false);
      setNormalHoursInput(String(Math.round((row.normalWorkMinutes / 60) * 100) / 100));
      setUseApprovedOverride(false);
      setApprovedHoursInput(String(Math.round((row.approvedOtMinutes / 60) * 100) / 100));
      setReasonText('');
    }
  }, [row, open]);

  if (!row) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPeriodLocked) {
      setErrorMsg('รอบเดือนนี้ถูกปิดล็อกแล้ว กรุณาปลดล็อกรอบก่อนบันทึกการแก้ไข');
      return;
    }
    if (!reasonText.trim()) {
      setErrorMsg('กรุณากรอกเหตุผลในการแก้ไข (บังคับบันทึก Audit Log)');
      return;
    }

    onSave({
      employeeCode: row.employeeCode,
      workDate: row.workDate,
      reasonCategory,
      reasonText: reasonText.trim(),
      adjustedCheckIn: adjustedCheckIn.trim(),
      adjustedCheckOut: adjustedCheckOut.trim(),
      overrideNormalMinutes: useNormalOverride
        ? Math.max(0, Math.round((Number(normalHoursInput) || 0) * 60))
        : undefined,
      overrideApprovedMinutes: useApprovedOverride
        ? Math.max(0, Math.round((Number(approvedHoursInput) || 0) * 60))
        : undefined,
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      kicker="Manual Adjustment & Audit Trail"
      title={`แก้ไขข้อมูลกรณีพิเศษ · ${row.employeeCode} (${row.employeeName})`}
      subtitle={`วันที่ทำงาน ${row.workDate} · ระบบคงข้อมูลสแกนต้นฉบับจาก Excel ไว้ครบถ้วนและบันทึก Audit Log ทุกครั้ง`}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit}>
        <div className="px-6 py-5 flex flex-col gap-4 max-h-[75vh] overflow-y-auto">
          {isPeriodLocked && (
            <div className="p-3 rounded-lg bg-[#FEE2E2] border border-[#BA1A1A]/30 flex items-center gap-2 text-xs text-[#7F1D1D]">
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                รอบเดือนนี้ปิดล็อกแล้ว (Locked) — ไม่สามารถแก้ไขยอดย้อนหลังได้จนกว่าจะทำการปลดล็อกรอบพร้อมเหตุผล
              </span>
            </div>
          )}

          {/* Read-only original Excel snapshot */}
          <div className="p-3.5 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-1.5">
            <span className="font-title font-semibold text-xs text-[#161B22]">
              ข้อมูลต้นฉบับจากการนำเข้า Excel (Immutable Raw Record)
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-[#424B57] tabular-nums">
              <span>เวลาเข้าดิบ: {row.rawCheckIn || 'ไม่มีข้อมูล'}</span>
              <span aria-hidden="true">·</span>
              <span>เวลาออกดิบ: {row.rawCheckOut || 'ไม่มีข้อมูล'}</span>
              <span aria-hidden="true">·</span>
              <span>OT อนุมัติเดิม: {formatHoursMinsThai(row.approvedOtMinutes)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                หมวดหมู่สาเหตุการแก้ไข *
              </label>
              <select
                value={reasonCategory}
                disabled={isPeriodLocked}
                onChange={(e) => setReasonCategory(e.target.value as OTAdjustmentReasonCategory)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
              >
                {(Object.keys(ADJUSTMENT_REASON_LABELS) as OTAdjustmentReasonCategory[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {ADJUSTMENT_REASON_LABELS[key]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                เวลาเข้า (HH:mm)
              </label>
              <input
                type="time"
                disabled={isPeriodLocked}
                value={adjustedCheckIn}
                onChange={(e) => setAdjustedCheckIn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22]"
              />
            </div>

            <div>
              <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                เวลาออก (HH:mm) — ถ้าน้อยกว่าเวลาเข้า ระบบคิดเป็นข้ามวันให้อัตโนมัติ
              </label>
              <input
                type="time"
                disabled={isPeriodLocked}
                value={adjustedCheckOut}
                onChange={(e) => setAdjustedCheckOut(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22]"
              />
            </div>
          </div>

          {/* Optional explicit overrides */}
          <div className="p-3.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#161B22] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isPeriodLocked}
                  checked={useNormalOverride}
                  onChange={(e) => setUseNormalOverride(e.target.checked)}
                  className="rounded border-[#C3CBD6] text-[#00468B]"
                />
                <span>ปรับชั่วโมงทำงานปกติเอง (ชม.)</span>
              </label>
              {useNormalOverride && (
                <input
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  disabled={isPeriodLocked}
                  value={normalHoursInput}
                  onChange={(e) => setNormalHoursInput(e.target.value)}
                  className="px-3 py-1.5 rounded border border-[#C3CBD6] bg-white font-mono text-xs tabular-nums"
                />
              )}
            </div>

            <div className="flex flex-col gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#161B22] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isPeriodLocked}
                  checked={useApprovedOverride}
                  onChange={(e) => setUseApprovedOverride(e.target.checked)}
                  className="rounded border-[#C3CBD6] text-[#9E005D]"
                />
                <span>แก้ไขชั่วโมง OT ที่อนุมัติ (ชม.)</span>
              </label>
              {useApprovedOverride && (
                <input
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  disabled={isPeriodLocked}
                  value={approvedHoursInput}
                  onChange={(e) => setApprovedHoursInput(e.target.value)}
                  className="px-3 py-1.5 rounded border border-[#C3CBD6] bg-white font-mono text-xs tabular-nums"
                />
              )}
            </div>
          </div>

          <div>
            <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
              เหตุผลในการแก้ไข (บังคับกรอกเพื่อเก็บใน Audit Log) *
            </label>
            <textarea
              rows={3}
              required
              disabled={isPeriodLocked}
              value={reasonText}
              onChange={(e) => {
                setReasonText(e.target.value);
                setErrorMsg('');
              }}
              placeholder="ระบุหลักฐานหรือสาเหตุ เช่น หัวหน้างานอนุมัติเวลาออก 20:30 น. เนื่องจากสแกนบัตรหน้างานขัดข้อง"
              className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
            />
            <p className="font-mono text-[11px] text-[#424B57] mt-1">
              ผู้บันทึก: {editorName} · ระบบจะประทับวันเวลาปัจจุบันให้อัตโนมัติ
            </p>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-[#FEE2E2] text-xs text-[#7F1D1D] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
          <div>
            {row.hasManualAdjustment && onRevert && !isPeriodLocked && (
              <button
                type="button"
                onClick={() => {
                  onRevert(
                    row.employeeCode,
                    row.workDate,
                    reasonText.trim() || 'ยกเลิกการปรับแก้ Manual เพื่อกลับไปใช้ข้อมูลสแกนต้นฉบับ'
                  );
                  onClose();
                }}
                className="px-3 py-2 rounded-lg text-xs font-label font-medium text-[#BA1A1A] hover:bg-[#FEE2E2]"
              >
                คืนค่าใช้ข้อมูลต้นฉบับ
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22] hover:bg-[#E8EDF4]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isPeriodLocked}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00468B] text-white text-xs font-label font-medium hover:bg-[#00356B] disabled:opacity-45"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>บันทึกการแก้ไข & ลง Audit Log</span>
            </button>
          </div>
        </footer>
      </form>
    </Modal>
  );
};

// Re-export icon reference marker to avoid unused lint if imported elsewhere
export { Sliders };
