import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Clock,
  Delete,
  History,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
} from 'lucide-react';
import { Modal } from '../Modal';
import {
  OTEmployeeType,
  OTFormulaSettings,
  OTMonthlyEmployeeSummary,
} from '../../types';
import { minutesToHours } from '../../utils/otEngine';

interface OTQuickCalculatorModalProps {
  open: boolean;
  onClose: () => void;
  employeeSummaries: OTMonthlyEmployeeSummary[];
  initialEmployeeCode?: string | null;
  formulaSettings: OTFormulaSettings;
  activeShiftBasis: '8h' | '9h';
}

type CalcTab = 'ot_check' | 'time_range' | 'keypad';
type KeypadOp = '+' | '-' | '*' | '/' | null;
type Meridiem = 'AM' | 'PM';

interface TimeValue {
  hour12: number; // 1..12
  minute: number; // 0..59
  meridiem: Meridiem;
}

interface SavedTimeSegment {
  id: number;
  label: string;
  startLabel12: string;
  endLabel12: string;
  startLabel24: string;
  endLabel24: string;
  rawMinutes: number;
  breakMinutes: number;
  netMinutes: number;
  isOvernight: boolean;
}

function toTotalMinutes(tv: TimeValue): number {
  const h = Math.min(12, Math.max(1, Math.floor(tv.hour12 || 12)));
  const m = Math.min(59, Math.max(0, Math.floor(tv.minute || 0)));
  let h24 = h % 12;
  if (tv.meridiem === 'PM') h24 += 12;
  return h24 * 60 + m;
}

function fromTotalMinutes(total: number): TimeValue & {
  hour24: number;
  label12: string;
  label24: string;
} {
  const normalized = ((Math.floor(total) % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const meridiem: Meridiem = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const mm = String(minute).padStart(2, '0');
  const hh24 = String(hour24).padStart(2, '0');
  return {
    hour12,
    minute,
    meridiem,
    hour24,
    label12: `${hour12}:${mm} ${meridiem}`,
    label24: `${hh24}:${mm}`,
  };
}

function formatDurationThai(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h} ชม. ${m} นาที`;
}

function parseTimeToken(raw: string): TimeValue | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/น\.?$/g, '')
    .replace(/\s+/g, ' ');
  if (!cleaned) return null;

  const match = cleaned.match(/^(\d{1,2})(?:[:.](\d{1,2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/i);
  if (!match) return null;

  const hRaw = Number(match[1]);
  const mRaw = match[2] !== undefined ? Number(match[2]) : 0;
  const suffix = match[3] ? match[3].replace(/\./g, '').toUpperCase() : '';

  if (Number.isNaN(hRaw) || Number.isNaN(mRaw) || mRaw < 0 || mRaw > 59) return null;

  if (suffix === 'AM' || suffix === 'PM') {
    if (hRaw < 1 || hRaw > 12) return null;
    return { hour12: hRaw, minute: mRaw, meridiem: suffix as Meridiem };
  }

  // 24-hour fallback
  if (hRaw < 0 || hRaw > 23) return null;
  const conv = fromTotalMinutes(hRaw * 60 + mRaw);
  return { hour12: conv.hour12, minute: conv.minute, meridiem: conv.meridiem };
}

function parseTimeRangeText(text: string): { start: TimeValue; end: TimeValue } | null {
  const normalized = text
    .trim()
    .replace(/–|—|ถึง|\bto\b/gi, '-')
    .replace(/\s*-\s*/g, '-');
  const parts = normalized.split('-').map((s) => s.trim()).filter(Boolean);
  if (parts.length !== 2) return null;
  const start = parseTimeToken(parts[0]);
  const end = parseTimeToken(parts[1]);
  if (!start || !end) return null;
  return { start, end };
}

function formatMoney(v: number): string {
  return v.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatNum(v: number, digits = 4): string {
  if (!Number.isFinite(v)) return '0';
  return Number(v.toFixed(digits)).toLocaleString('en-US', {
    maximumFractionDigits: digits,
  });
}

function applyOp(a: number, b: number, op: Exclude<KeypadOp, null>): number {
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '*') return a * b;
  if (op === '/') return b === 0 ? NaN : a / b;
  return b;
}

export const OTQuickCalculatorModal: React.FC<OTQuickCalculatorModalProps> = ({
  open,
  onClose,
  employeeSummaries,
  initialEmployeeCode = null,
  formulaSettings,
  activeShiftBasis,
}) => {
  const [tab, setTab] = useState<CalcTab>('ot_check');

  // --- Tab 1: Per-Employee OT Check State ---
  const [pickedCode, setPickedCode] = useState<string>('');
  const [empType, setEmpType] = useState<OTEmployeeType>('monthly');
  const [salary, setSalary] = useState<string>('25000');
  const [daysPerMonth, setDaysPerMonth] = useState<string>(
    String(formulaSettings.daysPerMonth || 30)
  );
  const [divisorHours, setDivisorHours] = useState<string>(
    String(formulaSettings.wageDivisorHours ?? 7)
  );
  const [unitMode, setUnitMode] = useState<'hours' | 'minutes'>('hours');
  const [ot1xInput, setOt1xInput] = useState<string>('0');
  const [ot15xInput, setOt15xInput] = useState<string>('0');
  const [ot3xInput, setOt3xInput] = useState<string>('0');
  const [mult1x, setMult1x] = useState<string>(
    String(formulaSettings.holidayMonthlyMultiplier ?? 1)
  );
  const [mult15x, setMult15x] = useState<string>(
    String(formulaSettings.weekdayMultiplier ?? 1.5)
  );
  const [mult3x, setMult3x] = useState<string>(
    String(formulaSettings.holidayOtMultiplier ?? 3)
  );
  const [extraAllowance, setExtraAllowance] = useState<string>('0');

  // --- Tab 2: AM/PM Time Interval Calculator State ---
  const [timeDisplayFormat, setTimeDisplayFormat] = useState<'12h' | '24h'>('12h');
  const [startTime, setStartTime] = useState<TimeValue>({
    hour12: 7,
    minute: 5,
    meridiem: 'PM',
  });
  const [endTime, setEndTime] = useState<TimeValue>({
    hour12: 9,
    minute: 5,
    meridiem: 'PM',
  });
  const [breakDeductionMin, setBreakDeductionMin] = useState<string>('0');
  const [quickPasteText, setQuickPasteText] = useState<string>('7:05 pm - 9:05 pm');
  const [parseFeedback, setParseFeedback] = useState<string>('');
  const [claimedValue, setClaimedValue] = useState<string>('');
  const [claimedUnit, setClaimedUnit] = useState<'hours' | 'minutes'>('hours');
  const [savedSegments, setSavedSegments] = useState<SavedTimeSegment[]>([]);
  const [sendTargetBucket, setSendTargetBucket] = useState<'1x' | '15x' | '3x'>('15x');

  // --- Tab 3: Standard Keypad Calculator State ---
  const [display, setDisplay] = useState<string>('0');
  const [accValue, setAccValue] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<KeypadOp>(null);
  const [waitingNext, setWaitingNext] = useState<boolean>(false);
  const [expressionPreview, setExpressionPreview] = useState<string>('');
  const [calcHistory, setCalcHistory] = useState<string[]>([]);

  const loadEmployeeIntoForm = (emp: OTMonthlyEmployeeSummary | undefined) => {
    setDaysPerMonth(String(formulaSettings.daysPerMonth || 30));
    setDivisorHours(String(formulaSettings.wageDivisorHours ?? 7));
    setMult15x(String(formulaSettings.weekdayMultiplier ?? 1.5));
    setMult3x(String(formulaSettings.holidayOtMultiplier ?? 3));
    setExtraAllowance('0');

    if (!emp) {
      setPickedCode('');
      setEmpType('monthly');
      setMult1x(String(formulaSettings.holidayMonthlyMultiplier ?? 1));
      setSalary('25000');
      setOt1xInput('0');
      setOt15xInput('0');
      setOt3xInput('0');
      return;
    }

    setPickedCode(emp.employeeCode);
    setEmpType(emp.employeeType);
    setMult1x(
      String(
        emp.employeeType === 'monthly'
          ? formulaSettings.holidayMonthlyMultiplier ?? 1
          : formulaSettings.holidayDailyMultiplier ?? 2
      )
    );
    setSalary(String(emp.baseSalary));
    if (unitMode === 'minutes') {
      setOt1xInput(String(emp.ot1xMinutes));
      setOt15xInput(String(emp.ot15xMinutes));
      setOt3xInput(String(emp.ot3xMinutes));
    } else {
      setOt1xInput(minutesToHours(emp.ot1xMinutes).toFixed(2));
      setOt15xInput(minutesToHours(emp.ot15xMinutes).toFixed(2));
      setOt3xInput(minutesToHours(emp.ot3xMinutes).toFixed(2));
    }
  };

  useEffect(() => {
    if (!open) return;
    setTab('ot_check');
    if (initialEmployeeCode) {
      const target = employeeSummaries.find(
        (e) => e.employeeCode.toLowerCase() === initialEmployeeCode.toLowerCase()
      );
      loadEmployeeIntoForm(target);
    } else if (employeeSummaries.length > 0 && !pickedCode) {
      loadEmployeeIntoForm(employeeSummaries[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialEmployeeCode]);

  const selectedEmployee = useMemo(
    () =>
      pickedCode
        ? employeeSummaries.find((e) => e.employeeCode === pickedCode) || null
        : null,
    [employeeSummaries, pickedCode]
  );

  const handleUnitToggle = (nextUnit: 'hours' | 'minutes') => {
    if (nextUnit === unitMode) return;
    const convert = (val: string) => {
      const n = Number(val) || 0;
      if (nextUnit === 'minutes') return String(Math.round(n * 60));
      return (n / 60).toFixed(2);
    };
    setOt1xInput(convert(ot1xInput));
    setOt15xInput(convert(ot15xInput));
    setOt3xInput(convert(ot3xInput));
    setUnitMode(nextUnit);
  };

  const result = useMemo(() => {
    const base = Math.max(0, Number(salary) || 0);
    const days = Math.max(1, Number(daysPerMonth) || 30);
    const divH = Math.max(0.5, Number(divisorHours) || 7);

    const dailyRate = empType === 'monthly' ? base / days : base;
    const hourlyRate = dailyRate / divH;
    const minuteRate = hourlyRate / 60;

    const raw1x = Math.max(0, Number(ot1xInput) || 0);
    const raw15x = Math.max(0, Number(ot15xInput) || 0);
    const raw3x = Math.max(0, Number(ot3xInput) || 0);

    const h1x = unitMode === 'minutes' ? raw1x / 60 : raw1x;
    const h15x = unitMode === 'minutes' ? raw15x / 60 : raw15x;
    const h3x = unitMode === 'minutes' ? raw3x / 60 : raw3x;

    const m1 = Math.max(0, Number(mult1x) || 0);
    const m15 = Math.max(0, Number(mult15x) || 0);
    const m3 = Math.max(0, Number(mult3x) || 0);
    const extra = Math.max(0, Number(extraAllowance) || 0);

    const pay1x = h1x * hourlyRate * m1;
    const pay15x = h15x * hourlyRate * m15;
    const pay3x = h3x * hourlyRate * m3;
    const totalPay = pay1x + pay15x + pay3x + extra;

    const diffVsSystem = selectedEmployee ? totalPay - selectedEmployee.totalPay : 0;

    return {
      dailyRate,
      hourlyRate,
      minuteRate,
      h1x,
      h15x,
      h3x,
      totalHours: h1x + h15x + h3x,
      pay1x,
      pay15x,
      pay3x,
      extra,
      totalPay,
      diffVsSystem,
      isExactMatch: selectedEmployee ? Math.abs(diffVsSystem) < 0.01 : false,
    };
  }, [
    daysPerMonth,
    divisorHours,
    empType,
    extraAllowance,
    mult15x,
    mult1x,
    mult3x,
    ot15xInput,
    ot1xInput,
    ot3xInput,
    salary,
    selectedEmployee,
    unitMode,
  ]);

  // --- Time Interval Calculation (Tab 2) ---
  const timeCalc = useMemo(() => {
    const startMin = toTotalMinutes(startTime);
    const endMin = toTotalMinutes(endTime);
    const isOvernight = endMin < startMin;
    const rawMinutes = isOvernight ? endMin + 1440 - startMin : endMin - startMin;
    const breakMin = Math.max(0, Math.round(Number(breakDeductionMin) || 0));
    const netMinutes = Math.max(0, rawMinutes - breakMin);
    const netHours = netMinutes / 60;

    const startFmt = fromTotalMinutes(startMin);
    const endFmt = fromTotalMinutes(endMin);

    const hasClaim = claimedValue.trim() !== '' && !Number.isNaN(Number(claimedValue));
    const claimedMinutes = hasClaim
      ? Math.round(
          claimedUnit === 'hours'
            ? Number(claimedValue) * 60
            : Number(claimedValue)
        )
      : null;
    const claimDiffMin = claimedMinutes !== null ? claimedMinutes - netMinutes : null;

    return {
      startMin,
      endMin,
      startFmt,
      endFmt,
      isOvernight,
      rawMinutes,
      breakMin,
      netMinutes,
      netHours,
      hasClaim,
      claimedMinutes,
      claimDiffMin,
    };
  }, [breakDeductionMin, claimedUnit, claimedValue, endTime, startTime]);

  const totalSavedMinutes = useMemo(
    () => savedSegments.reduce((acc, s) => acc + s.netMinutes, 0),
    [savedSegments]
  );

  const handleParseQuickText = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = parseTimeRangeText(quickPasteText);
    if (!parsed) {
      setParseFeedback('รูปแบบไม่ถูกต้อง ลองพิมพ์เช่น 7:05 pm - 9:05 pm หรือ 19:05 - 21:05');
      return;
    }
    setStartTime(parsed.start);
    setEndTime(parsed.end);
    setParseFeedback('');
  };

  const handleAddTimeSegment = () => {
    if (timeCalc.netMinutes <= 0) return;
    setSavedSegments((prev) => [
      ...prev,
      {
        id: Date.now() + Math.floor(Math.random() * 1000),
        label: `ช่วงที่ ${prev.length + 1}`,
        startLabel12: timeCalc.startFmt.label12,
        endLabel12: timeCalc.endFmt.label12,
        startLabel24: timeCalc.startFmt.label24,
        endLabel24: timeCalc.endFmt.label24,
        rawMinutes: timeCalc.rawMinutes,
        breakMinutes: timeCalc.breakMin,
        netMinutes: timeCalc.netMinutes,
        isOvernight: timeCalc.isOvernight,
      },
    ]);
  };

  const handleSendMinutesToOtCheck = (minutesToSend: number) => {
    const valStr =
      unitMode === 'minutes'
        ? String(Math.round(minutesToSend))
        : (minutesToSend / 60).toFixed(2);
    if (sendTargetBucket === '1x') setOt1xInput(valStr);
    else if (sendTargetBucket === '15x') setOt15xInput(valStr);
    else setOt3xInput(valStr);
    setTab('ot_check');
  };

  const updateStart24 = (timeStr: string) => {
    const parsed = parseTimeToken(timeStr);
    if (parsed) setStartTime(parsed);
  };

  const updateEnd24 = (timeStr: string) => {
    const parsed = parseTimeToken(timeStr);
    if (parsed) setEndTime(parsed);
  };

  // --- Standard Keypad Handlers ---
  const inputDigit = (digit: string) => {
    if (display === 'Error') {
      setDisplay(digit);
      setWaitingNext(false);
      return;
    }
    if (waitingNext) {
      setDisplay(digit);
      setWaitingNext(false);
    } else {
      setDisplay(display === '0' ? digit : display + digit);
    }
  };

  const inputDot = () => {
    if (display === 'Error' || waitingNext) {
      setDisplay('0.');
      setWaitingNext(false);
      return;
    }
    if (!display.includes('.')) {
      setDisplay(display + '.');
    }
  };

  const handleClear = () => {
    setDisplay('0');
    setAccValue(null);
    setPendingOp(null);
    setWaitingNext(false);
    setExpressionPreview('');
  };

  const handleBackspace = () => {
    if (display === 'Error' || waitingNext) return;
    setDisplay(display.length > 1 ? display.slice(0, -1) : '0');
  };

  const handleOperator = (nextOp: Exclude<KeypadOp, null>) => {
    const current = Number(display);
    if (Number.isNaN(current)) return;

    const opSymbol =
      nextOp === '*' ? '×' : nextOp === '/' ? '÷' : nextOp;

    if (accValue === null) {
      setAccValue(current);
      setExpressionPreview(`${formatNum(current)} ${opSymbol}`);
    } else if (pendingOp && !waitingNext) {
      const nextVal = applyOp(accValue, current, pendingOp);
      if (!Number.isFinite(nextVal)) {
        setDisplay('Error');
        setAccValue(null);
        setPendingOp(null);
        setExpressionPreview('');
        return;
      }
      setAccValue(nextVal);
      setDisplay(String(Number(nextVal.toFixed(6))));
      setExpressionPreview(`${formatNum(nextVal)} ${opSymbol}`);
    } else {
      setExpressionPreview(`${formatNum(accValue)} ${opSymbol}`);
    }
    setPendingOp(nextOp);
    setWaitingNext(true);
  };

  const handlePercent = () => {
    const current = Number(display);
    if (Number.isNaN(current)) return;
    const val = accValue !== null && pendingOp ? (accValue * current) / 100 : current / 100;
    setDisplay(String(Number(val.toFixed(6))));
  };

  const handleEquals = () => {
    if (accValue === null || pendingOp === null) return;
    const current = Number(display);
    if (Number.isNaN(current)) return;
    const opSymbol =
      pendingOp === '*' ? '×' : pendingOp === '/' ? '÷' : pendingOp;
    const res = applyOp(accValue, current, pendingOp);
    if (!Number.isFinite(res)) {
      setDisplay('Error');
      setAccValue(null);
      setPendingOp(null);
      setExpressionPreview('');
      return;
    }
    const cleanStr = String(Number(res.toFixed(6)));
    setCalcHistory((prev) => [
      `${formatNum(accValue)} ${opSymbol} ${formatNum(current)} = ${formatNum(res)}`,
      ...prev.slice(0, 7),
    ]);
    setDisplay(cleanStr);
    setAccValue(null);
    setPendingOp(null);
    setWaitingNext(true);
    setExpressionPreview('');
  };

  const sendKeypadTotalToOtCheck = () => {
    setTab('ot_check');
    if (selectedEmployee) {
      setDisplay(selectedEmployee.totalPay.toFixed(2));
    } else {
      setDisplay(result.totalPay.toFixed(2));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      kicker="OT Verification Calculator"
      title="เครื่องคิดเลขตรวจสอบค่า OT รายคน"
      subtitle="กดทวนสูตรคำนวณเทียบกับยอดในระบบ นับช่วงเวลา AM/PM หรือใช้เครื่องคิดเลขทั่วไประหว่างตรวจงาน HR"
      maxWidthClass="max-w-3xl"
    >
      {/* Mode Switch Tabs */}
      <div className="px-6 pt-4 pb-3 border-b border-[#C3CBD6] bg-[#F7F9FC] flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap rounded-lg border border-[#C3CBD6] bg-white p-0.5 gap-0.5">
          <button
            type="button"
            onClick={() => setTab('ot_check')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-label font-medium transition-colors whitespace-nowrap ${
              tab === 'ot_check'
                ? 'bg-[#00468B] text-white'
                : 'text-[#424B57] hover:text-[#161B22]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
            <span>เช็คสูตร OT รายคน</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('time_range')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-label font-medium transition-colors whitespace-nowrap ${
              tab === 'time_range'
                ? 'bg-[#00468B] text-white'
                : 'text-[#424B57] hover:text-[#161B22]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>นับช่วงเวลา (AM/PM)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('keypad')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-label font-medium transition-colors whitespace-nowrap ${
              tab === 'keypad'
                ? 'bg-[#00468B] text-white'
                : 'text-[#424B57] hover:text-[#161B22]'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
            <span>เครื่องคิดเลขกดเลข</span>
          </button>
        </div>

        <span className="font-mono text-[11px] text-[#424B57]">
          สูตรระบบปัจจุบัน: ÷{formulaSettings.daysPerMonth} ÷
          {formulaSettings.wageDivisorHours ?? 7} ÷60 ({activeShiftBasis === '9h' ? 'KHO' : 'KPOST'})
        </span>
      </div>

      {tab === 'ot_check' ? (
        <div className="p-6 flex flex-col gap-5 max-h-[75vh] overflow-y-auto">
          {/* Employee Picker & Quick Load */}
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                ดึงข้อมูลพนักงานมาตรวจสอบ (หรือพิมพ์ตัวเลขเองได้ด้านล่าง)
              </label>
              <select
                value={pickedCode}
                onChange={(e) => {
                  const code = e.target.value;
                  if (!code) {
                    loadEmployeeIntoForm(undefined);
                    return;
                  }
                  const found = employeeSummaries.find((emp) => emp.employeeCode === code);
                  loadEmployeeIntoForm(found);
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
              >
                <option value="">— กำหนดตัวเลขเองอิสระ —</option>
                {employeeSummaries.map((emp) => (
                  <option key={emp.employeeCode} value={emp.employeeCode}>
                    {emp.employeeCode} · {emp.employeeName} (ระบบ: ฿{formatMoney(emp.totalPay)})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => loadEmployeeIntoForm(selectedEmployee || undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#C3CBD6] bg-white hover:bg-[#EFF3F8] text-xs font-label font-medium text-[#161B22] shrink-0 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>รีเซ็ตตามค่าในระบบ</span>
            </button>
          </div>

          {/* Two-Column Calculator Screen */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Inputs */}
            <div className="lg:col-span-7 flex flex-col gap-3.5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-label font-medium text-[#424B57] mb-1">
                    ประเภทพนักงาน
                  </label>
                  <select
                    value={empType}
                    onChange={(e) => {
                      const next = e.target.value as OTEmployeeType;
                      setEmpType(next);
                      setMult1x(
                        String(
                          next === 'monthly'
                            ? formulaSettings.holidayMonthlyMultiplier ?? 1
                            : formulaSettings.holidayDailyMultiplier ?? 2
                        )
                      );
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#C3CBD6] bg-white text-xs text-[#161B22]"
                  >
                    <option value="monthly">รายเดือน</option>
                    <option value="daily">รายวัน</option>
                  </select>
                </div>

                <div>
                  <label className="block font-label font-medium text-[#424B57] mb-1">
                    {empType === 'monthly' ? 'เงินเดือนฐาน (บาท)' : 'ค่าจ้าง/วัน (บาท)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#C3CBD6] bg-white font-mono text-xs text-[#161B22] tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-label font-medium text-[#424B57] mb-1">
                    วัน/เดือน (ตัวหาร)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    step="any"
                    disabled={empType === 'daily'}
                    value={daysPerMonth}
                    onChange={(e) => setDaysPerMonth(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#C3CBD6] bg-white font-mono text-xs text-[#161B22] tabular-nums disabled:bg-[#EFF3F8]"
                  />
                </div>
              </div>

              {/* Quick Divisor Chips */}
              <div className="p-3 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] flex flex-wrap items-center justify-between gap-2">
                <span className="font-label font-medium text-[#161B22]">
                  ตัวหารชั่วโมง/วัน:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { val: '7', label: '÷7 ชม. (Excel)' },
                    { val: '8', label: '÷8 ชม. (KPOST)' },
                    { val: '9', label: '÷9 ชม. (KHO)' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setDivisorHours(preset.val)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono font-medium transition-colors ${
                        Number(divisorHours) === Number(preset.val)
                          ? 'bg-[#00468B] text-white'
                          : 'bg-white border border-[#C3CBD6] text-[#161B22] hover:bg-[#DCE7F7]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step={0.5}
                    aria-label="ตัวหารชั่วโมงกำหนดเอง"
                    value={divisorHours}
                    onChange={(e) => setDivisorHours(e.target.value)}
                    className="w-16 px-2 py-1 rounded border border-[#C3CBD6] bg-white font-mono text-[11px] text-center tabular-nums"
                  />
                </div>
              </div>

              {/* OT Hours/Minutes Inputs */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label font-semibold text-[#161B22]">
                    เวลา OT แยกตามอัตรา
                  </span>
                  <div className="inline-flex rounded border border-[#C3CBD6] bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleUnitToggle('hours')}
                      className={`px-2 py-0.5 rounded font-label ${
                        unitMode === 'hours' ? 'bg-[#00468B] text-white' : 'text-[#424B57]'
                      }`}
                    >
                      ชั่วโมง
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUnitToggle('minutes')}
                      className={`px-2 py-0.5 rounded font-label ${
                        unitMode === 'minutes' ? 'bg-[#00468B] text-white' : 'text-[#424B57]'
                      }`}
                    >
                      นาที
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#C3CBD6]">
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      OT วันหยุดในกะ ({unitMode === 'hours' ? 'ชม.' : 'นาที'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={ot1xInput}
                      onChange={(e) => setOt1xInput(e.target.value)}
                      className="w-full px-2 py-1.5 rounded border border-[#C3CBD6] bg-white font-mono text-sm font-semibold tabular-nums"
                    />
                    <div className="mt-1.5 flex items-center gap-1 text-[10px] text-[#424B57]">
                      <span>คูณ</span>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        aria-label="ตัวคูณ OT 1x"
                        value={mult1x}
                        onChange={(e) => setMult1x(e.target.value)}
                        className="w-12 px-1 py-0.5 rounded border border-[#C3CBD6] bg-white font-mono text-center"
                      />
                      <span>x</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#C3CBD6]">
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      OT วันปกติ ({unitMode === 'hours' ? 'ชม.' : 'นาที'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={ot15xInput}
                      onChange={(e) => setOt15xInput(e.target.value)}
                      className="w-full px-2 py-1.5 rounded border border-[#C3CBD6] bg-white font-mono text-sm font-semibold tabular-nums"
                    />
                    <div className="mt-1.5 flex items-center gap-1 text-[10px] text-[#424B57]">
                      <span>คูณ</span>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        aria-label="ตัวคูณ OT 1.5x"
                        value={mult15x}
                        onChange={(e) => setMult15x(e.target.value)}
                        className="w-12 px-1 py-0.5 rounded border border-[#C3CBD6] bg-white font-mono text-center"
                      />
                      <span>x</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#C3CBD6]">
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      OT วันหยุดเกินกะ ({unitMode === 'hours' ? 'ชม.' : 'นาที'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={ot3xInput}
                      onChange={(e) => setOt3xInput(e.target.value)}
                      className="w-full px-2 py-1.5 rounded border border-[#C3CBD6] bg-white font-mono text-sm font-semibold tabular-nums"
                    />
                    <div className="mt-1.5 flex items-center gap-1 text-[10px] text-[#424B57]">
                      <span>คูณ</span>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        aria-label="ตัวคูณ OT 3x"
                        value={mult3x}
                        onChange={(e) => setMult3x(e.target.value)}
                        className="w-12 px-1 py-0.5 rounded border border-[#C3CBD6] bg-white font-mono text-center"
                      />
                      <span>x</span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-label text-[11px] text-[#424B57] mb-1">
                    เงินเพิ่มพิเศษอื่นๆ / ค่ารถ (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={extraAllowance}
                    onChange={(e) => setExtraAllowance(e.target.value)}
                    className="w-full sm:w-44 px-2.5 py-1.5 rounded-lg border border-[#C3CBD6] bg-white font-mono text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Right: Calculator Display & Step-by-Step Formula Breakdown */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="rounded-xl bg-[#161B22] text-white p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between text-[11px] text-white/70 font-mono">
                  <span>ผลลัพธ์จากเครื่องคิดเลข</span>
                  <span>{result.totalHours.toFixed(2)} ชม.</span>
                </div>
                <p className="font-mono text-3xl font-bold text-right tabular-nums tracking-tight">
                  ฿{formatMoney(result.totalPay)}
                </p>

                <div className="border-t border-white/15 pt-2.5 flex flex-col gap-1.5 font-mono text-[11px] tabular-nums">
                  <div className="flex justify-between text-white/80">
                    <span>อัตรา/วัน</span>
                    <span>฿{formatMoney(result.dailyRate)}</span>
                  </div>
                  <div className="flex justify-between text-white/80">
                    <span>อัตรา/ชั่วโมง (÷{Number(divisorHours) || 7})</span>
                    <span>฿{result.hourlyRate.toFixed(4)}</span>
                  </div>
                  <div className="flex justify-between text-white/80">
                    <span>อัตรา/นาที (÷60)</span>
                    <span>฿{result.minuteRate.toFixed(4)}</span>
                  </div>
                </div>

                <div className="border-t border-white/15 pt-2.5 flex flex-col gap-1.5 font-mono text-[11px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-white/75">
                      1x: {result.h1x.toFixed(2)} ชม. × {mult1x}
                    </span>
                    <span>฿{formatMoney(result.pay1x)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/75">
                      1.5x: {result.h15x.toFixed(2)} ชม. × {mult15x}
                    </span>
                    <span>฿{formatMoney(result.pay15x)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/75">
                      3x: {result.h3x.toFixed(2)} ชม. × {mult3x}
                    </span>
                    <span>฿{formatMoney(result.pay3x)}</span>
                  </div>
                  {result.extra > 0 && (
                    <div className="flex justify-between text-[#FBCFE8]">
                      <span>เงินเพิ่มพิเศษ</span>
                      <span>+฿{formatMoney(result.extra)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* System Cross-Check Card */}
              {selectedEmployee && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex flex-col gap-1.5 ${
                    result.isExactMatch
                      ? 'bg-[#DCFCE7]/70 border-[#14532D]/30 text-[#14532D]'
                      : 'bg-[#FEF3C7]/75 border-[#D97706]/40 text-[#78350F]'
                  }`}
                >
                  <div className="flex items-center justify-between font-label font-semibold">
                    <span>เทียบกับยอดในระบบ ({selectedEmployee.employeeCode})</span>
                    {result.isExactMatch && (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ตรงกัน
                      </span>
                    )}
                  </div>
                  <div className="flex justify-between font-mono tabular-nums">
                    <span>ยอดในระบบ:</span>
                    <strong>฿{formatMoney(selectedEmployee.totalPay)}</strong>
                  </div>
                  <div className="flex justify-between font-mono tabular-nums">
                    <span>ผลต่าง (คิดเอง − ระบบ):</span>
                    <strong>
                      {result.diffVsSystem > 0 ? '+' : ''}฿
                      {formatMoney(result.diffVsSystem)}
                    </strong>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setDisplay(result.totalPay.toFixed(2));
                  setAccValue(null);
                  setPendingOp(null);
                  setWaitingNext(false);
                  setTab('keypad');
                }}
                className="w-full py-2 px-3 rounded-lg bg-[#EFF3F8] hover:bg-[#DCE7F7] text-xs font-label font-medium text-[#00468B]"
              >
                นำยอด ฿{formatMoney(result.totalPay)} ไปคำนวณต่อในเครื่องคิดเลข →
              </button>
            </div>
          </div>
        </div>
      ) : tab === 'time_range' ? (
        /* Tab 2: AM/PM & 24h Time Duration Calculator */
        <div className="p-6 flex flex-col gap-5 max-h-[75vh] overflow-y-auto">
          {/* Quick Paste / Text Parser Bar */}
          <form onSubmit={handleParseQuickText} className="flex flex-col gap-1.5">
            <label className="font-label text-xs font-semibold text-[#161B22]">
              วางข้อความช่วงเวลาเพื่อแยกอัตโนมัติ (รองรับทั้ง AM/PM และ 24 ชม.)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={quickPasteText}
                onChange={(e) => {
                  setQuickPasteText(e.target.value);
                  if (parseFeedback) setParseFeedback('');
                }}
                placeholder="เช่น 7:05 pm - 9:05 pm หรือ 19:05 - 21:05 หรือ 10:00 pm - 1:30 am"
                className="flex-1 px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-sm text-[#161B22] focus:outline-none focus:ring-2 focus:ring-[#00468B]/30"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#00468B] text-white hover:bg-[#00356B] text-xs font-label font-medium whitespace-nowrap shrink-0"
              >
                แยกเวลาอัตโนมัติ
              </button>
            </div>
            {parseFeedback && (
              <p className="text-[11px] text-[#BA1A1A] font-body">{parseFeedback}</p>
            )}
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Start / End Time Controls */}
            <div className="lg:col-span-7 flex flex-col gap-4 text-xs">
              {/* Format Toggle */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-label font-semibold text-[#161B22]">
                  เลือกเวลาเริ่ม – สิ้นสุด
                </span>
                <div className="inline-flex rounded-lg border border-[#C3CBD6] bg-white p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTimeDisplayFormat('12h')}
                    className={`px-2.5 py-1 rounded font-label font-medium ${
                      timeDisplayFormat === '12h'
                        ? 'bg-[#00468B] text-white'
                        : 'text-[#424B57] hover:text-[#161B22]'
                    }`}
                  >
                    12 ชม. (AM / PM)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimeDisplayFormat('24h')}
                    className={`px-2.5 py-1 rounded font-label font-medium ${
                      timeDisplayFormat === '24h'
                        ? 'bg-[#00468B] text-white'
                        : 'text-[#424B57] hover:text-[#161B22]'
                    }`}
                  >
                    24 ชม.
                  </button>
                </div>
              </div>

              {/* Start Time Box */}
              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#C3CBD6] flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label font-semibold text-[#161B22]">เวลาเริ่มต้น</span>
                  <span className="font-mono text-[11px] text-[#00468B] tabular-nums">
                    {timeCalc.startFmt.label12} ({timeCalc.startFmt.label24} น.)
                  </span>
                </div>
                {timeDisplayFormat === '12h' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="ชั่วโมงเริ่มต้น"
                      value={startTime.hour12}
                      onChange={(e) =>
                        setStartTime((prev) => ({ ...prev, hour12: Number(e.target.value) }))
                      }
                      className="px-3 py-2 rounded-lg border border-[#C3CBD6] bg-white font-mono text-sm font-semibold tabular-nums"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                    <span className="font-mono font-bold text-base text-[#424B57]">:</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      aria-label="นาทีเริ่มต้น"
                      value={String(startTime.minute).padStart(2, '0')}
                      onChange={(e) => {
                        const n = Math.min(59, Math.max(0, Number(e.target.value) || 0));
                        setStartTime((prev) => ({ ...prev, minute: n }));
                      }}
                      className="w-20 px-3 py-2 rounded-lg border border-[#C3CBD6] bg-white font-mono text-sm font-semibold text-center tabular-nums"
                    />
                    <div className="inline-flex rounded-lg border border-[#C3CBD6] bg-white p-0.5 ml-auto">
                      {(['AM', 'PM'] as const).map((mer) => (
                        <button
                          key={mer}
                          type="button"
                          onClick={() => setStartTime((prev) => ({ ...prev, meridiem: mer }))}
                          className={`px-3.5 py-1.5 rounded-md font-mono text-xs font-semibold transition-colors ${
                            startTime.meridiem === mer
                              ? 'bg-[#00468B] text-white'
                              : 'text-[#424B57] hover:bg-[#EFF3F8]'
                          }`}
                        >
                          {mer}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <input
                    type="time"
                    aria-label="เวลาเริ่มต้น 24 ชั่วโมง"
                    value={timeCalc.startFmt.label24}
                    onChange={(e) => updateStart24(e.target.value)}
                    className="w-full sm:w-44 px-3 py-2 rounded-lg border border-[#C3CBD6] bg-white font-mono text-sm font-semibold tabular-nums"
                  />
                )}
              </div>

              {/* End Time Box */}
              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#C3CBD6] flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label font-semibold text-[#161B22]">เวลาสิ้นสุด</span>
                  <span className="font-mono text-[11px] text-[#00468B] tabular-nums">
                    {timeCalc.endFmt.label12} ({timeCalc.endFmt.label24} น.)
                  </span>
                </div>
                {timeDisplayFormat === '12h' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="ชั่วโมงสิ้นสุด"
                      value={endTime.hour12}
                      onChange={(e) =>
                        setEndTime((prev) => ({ ...prev, hour12: Number(e.target.value) }))
                      }
                      className="px-3 py-2 rounded-lg border border-[#C3CBD6] bg-white font-mono text-sm font-semibold tabular-nums"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                    <span className="font-mono font-bold text-base text-[#424B57]">:</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      aria-label="นาทีสิ้นสุด"
                      value={String(endTime.minute).padStart(2, '0')}
                      onChange={(e) => {
                        const n = Math.min(59, Math.max(0, Number(e.target.value) || 0));
                        setEndTime((prev) => ({ ...prev, minute: n }));
                      }}
                      className="w-20 px-3 py-2 rounded-lg border border-[#C3CBD6] bg-white font-mono text-sm font-semibold text-center tabular-nums"
                    />
                    <div className="inline-flex rounded-lg border border-[#C3CBD6] bg-white p-0.5 ml-auto">
                      {(['AM', 'PM'] as const).map((mer) => (
                        <button
                          key={mer}
                          type="button"
                          onClick={() => setEndTime((prev) => ({ ...prev, meridiem: mer }))}
                          className={`px-3.5 py-1.5 rounded-md font-mono text-xs font-semibold transition-colors ${
                            endTime.meridiem === mer
                              ? 'bg-[#00468B] text-white'
                              : 'text-[#424B57] hover:bg-[#EFF3F8]'
                          }`}
                        >
                          {mer}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <input
                    type="time"
                    aria-label="เวลาสิ้นสุด 24 ชั่วโมง"
                    value={timeCalc.endFmt.label24}
                    onChange={(e) => updateEnd24(e.target.value)}
                    className="w-full sm:w-44 px-3 py-2 rounded-lg border border-[#C3CBD6] bg-white font-mono text-sm font-semibold tabular-nums"
                  />
                )}
              </div>

              {/* Optional Break Deduction */}
              <div className="p-3 rounded-xl bg-[#EFF3F8] border border-[#C3CBD6] flex flex-wrap items-center justify-between gap-2">
                <span className="font-label font-medium text-[#161B22]">
                  หักเวลาพัก (นาที):
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {['0', '30', '60'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setBreakDeductionMin(m)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono font-medium transition-colors ${
                        Number(breakDeductionMin) === Number(m)
                          ? 'bg-[#00468B] text-white'
                          : 'bg-white border border-[#C3CBD6] text-[#161B22] hover:bg-[#DCE7F7]'
                      }`}
                    >
                      {m === '0' ? 'ไม่หัก' : `−${m} น.`}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0}
                    max={480}
                    aria-label="นาทีที่หักพักกำหนดเอง"
                    value={breakDeductionMin}
                    onChange={(e) => setBreakDeductionMin(e.target.value)}
                    className="w-16 px-2 py-1 rounded border border-[#C3CBD6] bg-white font-mono text-[11px] text-center tabular-nums"
                  />
                </div>
              </div>

              {/* Cross-check vs Employee Claim */}
              <div className="p-3.5 rounded-xl bg-white border border-[#C3CBD6] flex flex-col gap-2">
                <label className="font-label font-semibold text-[#161B22]">
                  เทียบกับเวลาที่พนักงานแจ้งขอมา (ไม่บังคับกรอก)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={claimedValue}
                    onChange={(e) => setClaimedValue(e.target.value)}
                    placeholder={claimedUnit === 'hours' ? 'เช่น 2 หรือ 2.5' : 'เช่น 120'}
                    className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-xs tabular-nums"
                  />
                  <select
                    aria-label="หน่วยเวลาที่พนักงานแจ้ง"
                    value={claimedUnit}
                    onChange={(e) => setClaimedUnit(e.target.value as 'hours' | 'minutes')}
                    className="px-2.5 py-1.5 rounded-lg border border-[#C3CBD6] bg-white text-xs font-label"
                  >
                    <option value="hours">ชั่วโมง</option>
                    <option value="minutes">นาที</option>
                  </select>
                </div>
                {timeCalc.hasClaim && timeCalc.claimDiffMin !== null && (
                  <div
                    className={`p-2.5 rounded-lg flex items-center gap-2 text-xs font-medium ${
                      timeCalc.claimDiffMin === 0
                        ? 'bg-[#DCFCE7] text-[#14532D]'
                        : 'bg-[#FEF3C7] text-[#78350F]'
                    }`}
                  >
                    {timeCalc.claimDiffMin === 0 ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>ตรงกับช่วงเวลาจริงพอดี ({formatDurationThai(timeCalc.netMinutes)})</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          แจ้งมา {timeCalc.claimDiffMin > 0 ? 'เกิน' : 'ขาดไป'}{' '}
                          <strong className="font-mono">
                            {Math.abs(timeCalc.claimDiffMin)} นาที (
                            {(Math.abs(timeCalc.claimDiffMin) / 60).toFixed(2)} ชม.)
                          </strong>
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Big Duration Readout & Multi-Range Sum */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="rounded-xl bg-[#161B22] text-white p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-white/75">
                  <span>
                    {timeCalc.startFmt.label12} → {timeCalc.endFmt.label12}
                  </span>
                  {timeCalc.isOvernight && (
                    <span className="px-1.5 py-0.5 rounded bg-[#9E005D] text-white text-[10px]">
                      ข้ามเที่ยงคืน (+1 วัน)
                    </span>
                  )}
                </div>

                <div>
                  <p className="font-mono text-3xl font-bold tabular-nums tracking-tight">
                    {formatDurationThai(timeCalc.netMinutes)}
                  </p>
                  <p className="font-mono text-xs text-white/75 mt-1 tabular-nums">
                    เท่ากับ {timeCalc.netHours.toFixed(2)} ชม. · {timeCalc.netMinutes} นาที
                  </p>
                </div>

                <div className="border-t border-white/15 pt-2.5 flex flex-col gap-1 font-mono text-[11px] text-white/80 tabular-nums">
                  <div className="flex justify-between">
                    <span>แบบ 24 ชั่วโมง</span>
                    <span>
                      {timeCalc.startFmt.label24} – {timeCalc.endFmt.label24}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>เวลารวมก่อนหักพัก</span>
                    <span>
                      {formatDurationThai(timeCalc.rawMinutes)} ({timeCalc.rawMinutes} น.)
                    </span>
                  </div>
                  {timeCalc.breakMin > 0 && (
                    <div className="flex justify-between text-[#FBCFE8]">
                      <span>หักเวลาพัก</span>
                      <span>−{timeCalc.breakMin} นาที</span>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddTimeSegment}
                disabled={timeCalc.netMinutes <= 0}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-[#C3CBD6] bg-white hover:bg-[#EFF3F8] disabled:opacity-50 text-xs font-label font-medium text-[#161B22]"
              >
                <Plus className="w-3.5 h-3.5 text-[#00468B]" aria-hidden="true" />
                <span>บันทึกช่วงนี้ไว้รวมหลายช่วง</span>
              </button>

              {/* Saved Multi-Range Tape */}
              {savedSegments.length > 0 && (
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#C3CBD6] flex flex-col gap-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-label font-semibold text-[#161B22]">
                      รวมช่วงเวลาที่บันทึก ({savedSegments.length} ช่วง)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSavedSegments([])}
                      className="text-[11px] font-label text-[#424B57] hover:text-[#BA1A1A]"
                    >
                      ล้างทั้งหมด
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5 max-h-[140px] overflow-y-auto">
                    {savedSegments.map((seg) => (
                      <div
                        key={seg.id}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#D9E0E9] flex items-center justify-between gap-2 font-mono text-[11px]"
                      >
                        <div className="min-w-0 truncate">
                          <span className="text-[#161B22]">
                            {seg.startLabel12}–{seg.endLabel12}
                          </span>
                          {seg.breakMinutes > 0 && (
                            <span className="text-[#6B7280] ml-1">(−{seg.breakMinutes}น.)</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <strong className="text-[#00468B] tabular-nums">
                            {(seg.netMinutes / 60).toFixed(2)} ชม.
                          </strong>
                          <button
                            type="button"
                            aria-label="ลบช่วงเวลานี้"
                            onClick={() =>
                              setSavedSegments((prev) => prev.filter((item) => item.id !== seg.id))
                            }
                            className="p-0.5 text-[#6B7280] hover:text-[#BA1A1A]"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-[#D9E0E9] flex items-center justify-between font-mono text-xs font-bold text-[#00468B] tabular-nums">
                    <span>รวมทั้งหมด:</span>
                    <span>
                      {formatDurationThai(totalSavedMinutes)} ({(totalSavedMinutes / 60).toFixed(2)} ชม.)
                    </span>
                  </div>
                </div>
              )}

              {/* Send Calculated Duration to OT Checker Tab */}
              <div className="p-3 rounded-xl bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label font-medium text-[#161B22]">
                    ส่งไปคำนวณเงินในแท็บเช็คสูตร:
                  </span>
                  <select
                    aria-label="ช่องอัตรา OT ปลายทาง"
                    value={sendTargetBucket}
                    onChange={(e) =>
                      setSendTargetBucket(e.target.value as '1x' | '15x' | '3x')
                    }
                    className="px-2 py-1 rounded border border-[#C3CBD6] bg-white font-mono text-[11px]"
                  >
                    <option value="1x">OT 1x (วันหยุดในกะ)</option>
                    <option value="15x">OT 1.5x (วันปกติ)</option>
                    <option value="3x">OT 3x (วันหยุดเกินกะ)</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleSendMinutesToOtCheck(
                      savedSegments.length > 0 ? totalSavedMinutes : timeCalc.netMinutes
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#00468B] text-white hover:bg-[#00356B] text-xs font-label font-medium"
                >
                  <span>
                    ส่ง{' '}
                    {(
                      (savedSegments.length > 0 ? totalSavedMinutes : timeCalc.netMinutes) / 60
                    ).toFixed(2)}{' '}
                    ชม. ไปคำนวณเงิน OT
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Tab 3: Tactile Standard Keypad Calculator */
        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-7 flex flex-col gap-3">
            {/* Screen */}
            <div className="rounded-xl bg-[#161B22] text-white px-4 py-3.5 flex flex-col items-end justify-end min-h-[88px]">
              <span className="font-mono text-xs text-white/60 min-h-[16px]">
                {expressionPreview}
              </span>
              <span className="font-mono text-3xl font-bold tabular-nums break-all text-right">
                {display === 'Error' ? 'ไม่สามารถหาร 0' : display}
              </span>
            </div>

            {/* Keys Grid */}
            <div className="grid grid-cols-4 gap-2 font-mono text-sm font-semibold">
              <button
                type="button"
                onClick={handleClear}
                className="py-3 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] hover:opacity-90"
              >
                C
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="ลบตัวเลขล่าสุด"
                className="py-3 rounded-lg bg-[#EFF3F8] text-[#161B22] hover:bg-[#DCE7F7] flex items-center justify-center"
              >
                <Delete className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handlePercent}
                className="py-3 rounded-lg bg-[#EFF3F8] text-[#161B22] hover:bg-[#DCE7F7]"
              >
                %
              </button>
              <button
                type="button"
                onClick={() => handleOperator('/')}
                className="py-3 rounded-lg bg-[#E0EEFF] text-[#00468B] hover:bg-[#CFE2FC]"
              >
                ÷
              </button>

              {['7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => inputDigit(d)}
                  className="py-3 rounded-lg bg-white border border-[#C3CBD6] text-[#161B22] hover:bg-[#F7F9FC]"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleOperator('*')}
                className="py-3 rounded-lg bg-[#E0EEFF] text-[#00468B] hover:bg-[#CFE2FC]"
              >
                ×
              </button>

              {['4', '5', '6'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => inputDigit(d)}
                  className="py-3 rounded-lg bg-white border border-[#C3CBD6] text-[#161B22] hover:bg-[#F7F9FC]"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleOperator('-')}
                className="py-3 rounded-lg bg-[#E0EEFF] text-[#00468B] hover:bg-[#CFE2FC]"
              >
                −
              </button>

              {['1', '2', '3'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => inputDigit(d)}
                  className="py-3 rounded-lg bg-white border border-[#C3CBD6] text-[#161B22] hover:bg-[#F7F9FC]"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleOperator('+')}
                className="py-3 rounded-lg bg-[#E0EEFF] text-[#00468B] hover:bg-[#CFE2FC]"
              >
                +
              </button>

              <button
                type="button"
                onClick={() => inputDigit('0')}
                className="col-span-2 py-3 rounded-lg bg-white border border-[#C3CBD6] text-[#161B22] hover:bg-[#F7F9FC]"
              >
                0
              </button>
              <button
                type="button"
                onClick={inputDot}
                className="py-3 rounded-lg bg-white border border-[#C3CBD6] text-[#161B22] hover:bg-[#F7F9FC]"
              >
                .
              </button>
              <button
                type="button"
                onClick={handleEquals}
                className="py-3 rounded-lg bg-[#00468B] text-white hover:bg-[#00356B]"
              >
                =
              </button>
            </div>
          </div>

          {/* Right: History Tape & Quick Insert */}
          <div className="md:col-span-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-label text-xs font-semibold text-[#161B22]">
                <History className="w-3.5 h-3.5 text-[#00468B]" aria-hidden="true" />
                ประวัติการกดคำนวณ
              </span>
              {calcHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCalcHistory([])}
                  className="text-[11px] font-label text-[#424B57] hover:text-[#BA1A1A]"
                >
                  ล้างประวัติ
                </button>
              )}
            </div>

            <div className="flex-1 min-h-[180px] max-h-[260px] overflow-y-auto rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] p-3 flex flex-col gap-1.5 font-mono text-xs tabular-nums">
              {calcHistory.length === 0 ? (
                <p className="text-[#424B57] text-center my-auto font-body">
                  ยังไม่มีประวัติการคำนวณ
                </p>
              ) : (
                calcHistory.map((item, idx) => (
                  <div
                    key={idx}
                    className="px-2.5 py-1.5 rounded bg-white border border-[#C3CBD6]/70 text-right text-[#161B22]"
                  >
                    {item}
                  </div>
                ))
              )}
            </div>

            {selectedEmployee && (
              <button
                type="button"
                onClick={sendKeypadTotalToOtCheck}
                className="w-full py-2 px-3 rounded-lg border border-[#C3CBD6] bg-white hover:bg-[#EFF3F8] text-xs font-label font-medium text-[#00468B]"
              >
                ดึงยอด {selectedEmployee.employeeCode} (฿{formatMoney(selectedEmployee.totalPay)})
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
