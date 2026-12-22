import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { OTEmployee, OTHoliday, OTRawAttendanceRecord, OTApprovedRequestRecord, OTManualAdjustmentRecord } from '../../types';
import {
  KantanaWorkbookParseResult,
  downloadKantana8SheetTemplateExcel,
  parseKantanaMultiSheetWorkbook,
} from '../../utils/excelUtils';

interface OTImportPanelProps {
  selectedMonth: string;
  staff: OTEmployee[];
  isPeriodLocked: boolean;
  onCommitWorkbook: (payload: {
    result: KantanaWorkbookParseResult;
    strategy: 'replace_month' | 'append';
    autoAddMissingStaff: boolean;
    targetMonth: string;
  }) => void;
  onResetOctoberDemo: () => void;
  onNavigateNext: () => void;
}

export const OTImportPanel: React.FC<OTImportPanelProps> = ({
  selectedMonth,
  staff,
  isPeriodLocked,
  onCommitWorkbook,
  onResetOctoberDemo,
  onNavigateNext,
}) => {
  const [parseResult, setParseResult] = useState<KantanaWorkbookParseResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [strategy, setStrategy] = useState<'replace_month' | 'append'>('replace_month');
  const [autoAddMissingStaff, setAutoAddMissingStaff] = useState<boolean>(true);
  const [committedBanner, setCommittedBanner] = useState<string | null>(null);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setParseError(null);
    setCommittedBanner(null);
    try {
      const parsed = await parseKantanaMultiSheetWorkbook(file, staff);
      if (parsed.sheetNames.length === 0) {
        setParseError('ไม่พบชีทข้อมูลในไฟล์ Excel กรุณาตรวจสอบไฟล์อีกครั้ง');
        return;
      }
      setParseResult(parsed);
    } catch {
      setParseError(
        'ไม่สามารถอ่านไฟล์ Excel ได้ กรุณาอัปโหลดไฟล์ .xlsx ที่ถูกต้อง (เช่น OT - ตุลาคม 2569_ 8 ชั่วโมง.xlsx)'
      );
    }
  };

  const detectedCount = parseResult
    ? Object.values(parseResult.detectedSheets).filter(Boolean).length
    : 0;

  const inferTargetMonth = (): string => {
    if (!parseResult) return selectedMonth === 'ALL' ? '2026-10' : selectedMonth;
    const firstDate =
      parseResult.attendance[0]?.workDate ||
      parseResult.approvedRequests[0]?.workDate ||
      parseResult.manualAdjustments[0]?.workDate;
    if (firstDate && /^\d{4}-\d{2}/.test(firstDate)) return firstDate.slice(0, 7);
    return selectedMonth === 'ALL' ? '2026-10' : selectedMonth;
  };

  const handleConfirmSave = () => {
    if (!parseResult) return;
    const targetMonth = inferTargetMonth();
    onCommitWorkbook({
      result: parseResult,
      strategy,
      autoAddMissingStaff,
      targetMonth,
    });
    setCommittedBanner(
      `นำเข้าข้อมูลสำเร็จ: สแกนเวลา ${parseResult.attendance.length} รายการ · OT อนุมัติ ${parseResult.approvedRequests.length} รายการ · พนักงานใหม่ ${parseResult.staff.length} คน · วันหยุด ${parseResult.holidays.length} วัน`
    );
  };

  return (
    <section aria-label="ส่วนที่ 1 นำเข้าข้อมูล Excel" className="flex flex-col gap-5">
      <div className="bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col gap-5">
        <header className="pb-4 border-b border-[#C3CBD6] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-medium text-[#00468B]">
              ส่วนที่ 1 · Import & Validate Multi-Sheet Excel (.xlsx)
            </p>
            <h2 className="font-title font-semibold text-lg text-[#161B22] mt-0.5">
              นำเข้าไฟล์ข้อมูล OT มาตรฐาน 8 ชีท (INPUT TIME · OT อนุมัติ · Manual · HOLIDAY · STAFF)
            </h2>
            <p className="font-body text-xs text-[#424B57] mt-0.5">
              รองรับไฟล์จากฝ่าย HR โดยตรง เช่น{' '}
              <span className="font-mono text-[#161B22]">
                OT - ตุลาคม 2569_ 8 ชั่วโมง_ (ล่าสุด) เทสระบบ.xlsx
              </span>{' '}
              พร้อมตรวจจับรายการซ้ำและพนักงานที่ไม่มีในทะเบียนก่อนบันทึก
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadKantana8SheetTemplateExcel()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#C3CBD6] text-xs font-label font-medium text-[#161B22] hover:bg-[#EFF3F8] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#00468B]" aria-hidden="true" />
              <span>ดาวน์โหลดเทมเพลต 8 ชีท (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={onResetOctoberDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] text-xs font-label font-medium text-[#00468B] hover:bg-[#DCE7F7] whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>โหลดข้อมูลทดสอบ ต.ค. 2569</span>
            </button>
          </div>
        </header>

        {/* Dropzone */}
        <div className="p-5 rounded-xl bg-[#F7F9FC] border border-dashed border-[#00468B]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#E0EEFF] text-[#00468B] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-title font-semibold text-sm text-[#161B22]">
                {parseResult
                  ? `อ่านไฟล์แล้ว: ${parseResult.fileName} (พบ ${detectedCount}/8 โครงสร้างชีท)`
                  : 'อัปโหลดไฟล์ Excel (.xlsx) เพื่ออ่านและตรวจสอบข้อมูลทุกชีทก่อนบันทึก'}
              </p>
              <p className="font-body text-xs text-[#424B57] mt-0.5">
                รองรับทั้งการอัปโหลดทั้งสมุดงาน 8 ชีท หรือไฟล์เฉพาะชีท INPUT TIME / INPUT OT อนุมัติ / STAFF / INPUT HOLIDAY / Manual
              </p>
            </div>
          </div>

          <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#00468B] text-white font-label text-xs font-medium hover:bg-[#00356B] cursor-pointer shrink-0 whitespace-nowrap">
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>เลือกไฟล์ .xlsx</span>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => {
                handleFileChange(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>

        {/* 8-Sheet Architecture Checklist */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { key: 'inputTime', name: '1. INPUT TIME', desc: 'สแกนเวลาเข้า–ออก', count: parseResult?.attendance.length },
            { key: 'inputOtApproved', name: '2. INPUT OT อนุมัติ', desc: 'คำขอ OT + Sale Order', count: parseResult?.approvedRequests.length },
            { key: 'manual', name: '3. Manual', desc: 'แก้ไขกรณีพิเศษ', count: parseResult?.manualAdjustments.length },
            { key: 'dataTime', name: '4. คำนวณโอที DATA TIME', desc: 'โครงสร้างสูตร K2/AB', count: undefined },
            { key: 'holidays', name: '5. 2. INPUT HOLIDAY', desc: 'วันหยุดประจำปี', count: parseResult?.holidays.length },
            { key: 'staff', name: '6. STAFF', desc: 'รหัส ชื่อ ตำแหน่ง แผนก', count: parseResult?.staff.length },
            { key: 'summaryPerson', name: '7. สรุปโอทีรายคนรายเดือน', desc: 'ชั่วโมง & ยอดเงินรายคน', count: undefined },
            { key: 'summaryDept', name: '8. Summary OT', desc: 'ยอดรวมแยกตามแผนก', count: undefined },
          ].map((item) => {
            const matchedSheet =
              parseResult?.detectedSheets[
                item.key as keyof KantanaWorkbookParseResult['detectedSheets']
              ];
            return (
              <div
                key={item.key}
                className={`p-3 rounded-lg border text-xs flex flex-col gap-0.5 ${
                  matchedSheet
                    ? 'bg-[#DCFCE7]/45 border-[#14532D]/30'
                    : 'bg-white border-[#C3CBD6]'
                }`}
              >
                <span className="font-title font-semibold text-[#161B22]">{item.name}</span>
                <span className="font-body text-[11px] text-[#424B57]">
                  {matchedSheet
                    ? `พบชีท "${matchedSheet}"${
                        item.count !== undefined ? ` (${item.count} แถว)` : ''
                      }`
                    : item.desc}
                </span>
              </div>
            );
          })}
        </div>

        {parseError && (
          <div className="p-3.5 rounded-lg bg-[#FEE2E2] border border-[#BA1A1A]/30 flex items-center gap-2 text-xs text-[#7F1D1D]">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{parseError}</span>
          </div>
        )}

        {committedBanner && (
          <div className="p-3.5 rounded-lg bg-[#DCFCE7] border border-[#14532D]/30 flex flex-wrap items-center justify-between gap-2 text-xs text-[#14532D]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-medium">{committedBanner}</span>
            </div>
            <button
              type="button"
              onClick={onNavigateNext}
              className="px-3 py-1.5 rounded bg-[#14532D] text-white font-label text-xs font-medium hover:opacity-90 whitespace-nowrap"
            >
              ไปส่วนที่ 2: ตรวจสอบข้อมูลเวลา →
            </button>
          </div>
        )}

        {parseResult && (
          <div className="flex flex-col gap-4 pt-2 border-t border-[#C3CBD6]">
            {/* Validation Findings */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div
                className={`p-3.5 rounded-lg border text-xs ${
                  parseResult.validationIssues.duplicateScans.length > 0 ||
                  parseResult.validationIssues.duplicateApproved.length > 0
                    ? 'bg-[#FEF3C7]/60 border-[#D97706]/40 text-[#78350F]'
                    : 'bg-[#F7F9FC] border-[#C3CBD6] text-[#424B57]'
                }`}
              >
                <p className="font-title font-semibold text-[#161B22]">
                  1. ตรวจสอบรหัสพนักงาน & วันที่ซ้ำ
                </p>
                <p className="mt-1 tabular-nums">
                  สแกนซ้ำวันเดียวกัน: {parseResult.validationIssues.duplicateScans.length} คู่ · คำขอ OT ซ้ำวัน:{' '}
                  {parseResult.validationIssues.duplicateApproved.length} คู่
                </p>
                {parseResult.validationIssues.duplicateScans.slice(0, 3).map((d) => (
                  <p key={`${d.employeeCode}-${d.workDate}`} className="font-mono text-[11px] mt-0.5">
                    {d.employeeCode} · {d.workDate} ({d.count} แถว)
                  </p>
                ))}
              </div>

              <div
                className={`p-3.5 rounded-lg border text-xs ${
                  parseResult.validationIssues.unknownEmployeeCodes.length > 0
                    ? 'bg-[#FEE2E2]/55 border-[#BA1A1A]/35 text-[#7F1D1D]'
                    : 'bg-[#F7F9FC] border-[#C3CBD6] text-[#424B57]'
                }`}
              >
                <p className="font-title font-semibold text-[#161B22]">
                  2. ตรวจสอบรหัสพนักงานกับฐาน STAFF
                </p>
                <p className="mt-1 tabular-nums">
                  รหัสที่ยังไม่พบใน STAFF:{' '}
                  {parseResult.validationIssues.unknownEmployeeCodes.length} รายการ
                </p>
                {parseResult.validationIssues.unknownEmployeeCodes.length > 0 && (
                  <p className="font-mono text-[11px] mt-0.5">
                    {parseResult.validationIssues.unknownEmployeeCodes.slice(0, 5).join(', ')}
                  </p>
                )}
              </div>

              <div
                className={`p-3.5 rounded-lg border text-xs ${
                  parseResult.validationIssues.missingCheckOuts.length > 0
                    ? 'bg-[#FEF3C7]/60 border-[#D97706]/40 text-[#78350F]'
                    : 'bg-[#F7F9FC] border-[#C3CBD6] text-[#424B57]'
                }`}
              >
                <p className="font-title font-semibold text-[#161B22]">
                  3. รายการเวลาสแกนไม่ครบ (ขาดเวลาออก)
                </p>
                <p className="mt-1 tabular-nums">
                  ไม่พบเวลา Check-out: {parseResult.validationIssues.missingCheckOuts.length} รายการ
                </p>
                {parseResult.validationIssues.missingCheckOuts.slice(0, 3).map((m) => (
                  <p key={`${m.employeeCode}-${m.workDate}`} className="font-mono text-[11px] mt-0.5">
                    {m.employeeCode} · {m.workDate}
                  </p>
                ))}
              </div>
            </div>

            {/* Excel Formulas extracted from file (if present) */}
            {parseResult.formulaSamples.length > 0 && (
              <div className="p-4 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-[#00468B]" aria-hidden="true" />
                  <span className="font-title font-semibold text-xs text-[#161B22]">
                    ตัวอย่างสูตร Excel ที่อ่านได้จากไฟล์ที่อัปโหลด (เพื่อตรวจสอบก่อนใช้งาน)
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                  {parseResult.formulaSamples.slice(0, 8).map((f) => (
                    <div
                      key={`${f.sheet}-${f.cell}`}
                      className="px-2.5 py-1.5 rounded bg-white border border-[#C3CBD6] font-mono text-[11px] text-[#161B22] truncate"
                      title={`${f.sheet}!${f.cell}: ${f.formula}`}
                    >
                      <span className="text-[#00468B] font-semibold">
                        {f.sheet}!{f.cell}:
                      </span>{' '}
                      {f.formula}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Commit options & Save button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#EFF3F8] border border-[#C3CBD6]">
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#161B22]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="ot-import-strategy"
                    checked={strategy === 'replace_month'}
                    onChange={() => setStrategy('replace_month')}
                    className="text-[#00468B]"
                  />
                  <span>แทนที่ข้อมูลของรอบเดือน {inferTargetMonth()}</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="ot-import-strategy"
                    checked={strategy === 'append'}
                    onChange={() => setStrategy('append')}
                    className="text-[#00468B]"
                  />
                  <span>เพิ่มต่อจากข้อมูลเดิมที่มีอยู่</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAddMissingStaff}
                    onChange={(e) => setAutoAddMissingStaff(e.target.checked)}
                    className="rounded text-[#00468B]"
                  />
                  <span>เพิ่มพนักงานใหม่เข้า STAFF อัตโนมัติหากไม่พบรหัส</span>
                </label>
              </div>

              <button
                type="button"
                disabled={isPeriodLocked}
                onClick={handleConfirmSave}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#00468B] text-white font-label text-xs font-medium hover:bg-[#00356B] disabled:opacity-45 shrink-0 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  ยืนยันนำเข้าข้อมูลเข้าระบบ (บันทึก Audit Log)
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
