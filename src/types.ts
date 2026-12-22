export type Lang = 'en' | 'th';

export type PageId =
  | 'dashboard'
  | 'handbook'
  | 'recruitment'
  | 'documents'
  | 'library'
  | 'handover'
  | 'ot';

export type ApplicantStatus =
  | 'Application Received'
  | 'Under Review'
  | 'Shortlisted'
  | 'Interview Scheduled'
  | 'Awaiting Job Confirmation'
  | 'Confirmed Employment'
  | 'Not Selected'
  | 'Withdrawn';

export interface Applicant {
  id: number;
  fullName: string;
  fullNameTh?: string;
  nickname: string;
  nicknameTh?: string;
  position: string;
  positionTh?: string;
  status: ApplicantStatus;
  phone: string;
  email: string;
  notes: string;
  notesTh?: string;
  appliedDate: string;
  lastUpdated: string;
}

export interface ChecklistItem {
  id: number;
  category: string;
  name: string;
  nameTh?: string;
  desc: string;
  descTh?: string;
  required: string;
  requiredTh?: string;
  instructions: string;
  instructionsTh?: string;
  owner: string;
  ownerTh?: string;
  status: 'Completed' | 'Pending';
  ref: string;
  notes: string;
  notesTh?: string;
  updatedAt?: string;
}

export interface ReferenceDocument {
  id: number;
  code: string;
  name: string;
  nameTh?: string;
  category: string;
  categoryTh?: string;
  purpose: string;
  purposeTh?: string;
  owner: string;
  ownerTh?: string;
  file: string;
  format: '.pdf' | '.docx' | '.xlsx';
  guidelines: string;
  guidelinesTh?: string;
  notes: string;
  notesTh?: string;
  updated: string;
  updatedTh?: string;
  status: 'Active' | 'Draft';
}

export interface WorkflowStep {
  id: number;
  title: string;
  titleTh?: string;
  desc: string;
  descTh?: string;
  done: boolean;
}

export type WorkflowKey = 'criminal' | 'onboarding';

export type TaskStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Pending'
  | 'Completed'
  | 'Overdue';

export type TaskPriority = 'High' | 'Medium' | 'Low';

export interface FolderTracking {
  hasSentFolder: boolean;
  location?: string;
  locationTh?: string;
  sentDate?: string; // YYYY-MM-DD
  pickupDueDate?: string; // YYYY-MM-DD
  returned?: boolean;
  returnedDate?: string; // YYYY-MM-DD
}

export interface TodoTask {
  id: number;
  title: string;
  titleTh?: string;
  desc: string;
  descTh?: string;
  owner: string;
  ownerTh?: string;
  deadline: string;
  priority: TaskPriority;
  status: TaskStatus;
  notes: string;
  notesTh?: string;
  folder?: FolderTracking;
}

export interface HandoverRecord {
  id: number;
  name: string;
  nameTh?: string;
  desc: string;
  descTh?: string;
  prev: string;
  prevTh?: string;
  next: string;
  nextTh?: string;
  status: 'In Progress' | 'Pending' | 'Overdue' | 'Completed';
  done: string;
  doneTh?: string;
  pending: string;
  pendingTh?: string;
  steps: string;
  stepsTh?: string;
  deadline: string;
  docs: string;
  notes: string;
  notesTh?: string;
  handoverDate: string;
  folder?: FolderTracking;
}

export type OTEmployeeType = 'monthly' | 'daily';

export type OTShiftMode = '8h' | '9h' | 'manual';

export type OTApprovalStatus = 'Pending Review' | 'Verified' | 'Sent to Payroll';

export type OTPeriodWorkflowStatus =
  | 'Imported'
  | 'Pending Review'
  | 'Needs Correction'
  | 'Calculated'
  | 'Pending Approval'
  | 'Approved'
  | 'Locked';

export type OTAdjustmentReasonCategory =
  | 'forgot_clock_in'
  | 'forgot_clock_out'
  | 'incomplete_time'
  | 'overnight_work'
  | 'additional_work_time'
  | 'approved_ot_override'
  | 'special_other';

export type OTDayType = 'Workday' | 'Sunday' | 'Holiday';

export type OTAnomalyCode =
  | 'MISSING_CHECK_OUT'
  | 'MISSING_CHECK_IN'
  | 'UNKNOWN_EMPLOYEE'
  | 'DUPLICATE_SCAN'
  | 'APPROVED_OVERLAP'
  | 'SCAN_OT_WITHOUT_APPROVAL'
  | 'APPROVED_WITHOUT_SCAN';

export type OTRoundingMode = 'none' | 'floor_15m' | 'floor_30m' | 'round_hour';

export interface OTFormulaSettings {
  daysPerMonth: number;
  shiftHours8: number;
  shiftHours9: number;
  wageDivisorHours?: number; // Excel formula divisor (e.g. 7 vs 8 hrs/day)
  breakMinutes?: number; // Default 60 min break deduction when span > 5h
  roundingMode?: OTRoundingMode;
  weekdayMultiplier: number;
  holidayMonthlyMultiplier: number;
  holidayDailyMultiplier: number;
  holidayOtMultiplier: number;
  saturdayIsHoliday: boolean;
  sundayIsHoliday: boolean;
}

export interface OTEmployee {
  id: number;
  employeeCode: string;
  employeeName: string;
  employeeNameTh?: string;
  position?: string;
  positionTh?: string;
  department: string;
  departmentTh?: string;
  affiliateCompany?: string; // e.g., 'KPOST' (8h) | 'KHO' (9h)
  employeeType: OTEmployeeType;
  baseSalary: number;
  defaultShiftMode: '8h' | '9h';
}

export interface OTHoliday {
  id: number;
  date: string; // YYYY-MM-DD
  name: string;
  nameTh?: string;
}

export interface OTDailyLog {
  id: number;
  date: string;
  rateType: '1.5' | '1.0' | '3.0';
  hours: number;
  note: string;
  clockIn?: string;
  clockOut?: string;
  isHoliday?: boolean;
}

export interface OTRecord {
  id: number;
  employeeCode?: string;
  employeeName: string;
  employeeNameTh?: string;
  department: string;
  departmentTh?: string;
  month: string; // YYYY-MM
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
  status: OTApprovalStatus;
  notes: string;
  notesTh?: string;
  dailyLogs?: OTDailyLog[];
  updatedAt: string;
}

export interface OTRawAttendanceRecord {
  id: number;
  employeeCode: string;
  employeeNameRaw: string;
  departmentRaw?: string;
  workDate: string; // YYYY-MM-DD
  rawCheckIn: string; // HH:mm or ''
  rawCheckOut: string; // HH:mm or ''
  scanSource?: string;
  importedAt: string;
}

export interface OTApprovedRequestRecord {
  id: number;
  workDate: string; // YYYY-MM-DD
  employeeCode: string;
  employeeNameRaw: string;
  departmentRaw?: string;
  projectTitle: string;
  saleOrder: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  approvedMinutes: number;
  approvalStatus: 'Approved' | 'Pending' | 'Rejected';
  notes?: string;
  importedAt: string;
}

export interface OTManualAdjustmentRecord {
  id: number;
  employeeCode: string;
  workDate: string; // YYYY-MM-DD
  reasonCategory: OTAdjustmentReasonCategory;
  reasonText: string;
  adjustedCheckIn?: string;
  adjustedCheckOut?: string;
  overrideNormalMinutes?: number;
  overrideApprovedMinutes?: number;
  adjustedBy: string;
  adjustedAt: string;
  active: boolean;
}

export interface OTAuditLogEntry {
  id: number;
  timestamp: string;
  month: string; // YYYY-MM or 'GLOBAL'
  actor: string;
  actionType:
    | 'IMPORT'
    | 'MANUAL_ADJUST'
    | 'APPROVED_OT_EDIT'
    | 'SETTINGS_CHANGE'
    | 'STATUS_CHANGE'
    | 'UNLOCK_PERIOD'
    | 'DELETE_DATA';
  targetRef: string;
  previousValue: string;
  newValue: string;
  reason: string;
}

export interface OTPeriodState {
  month: string; // YYYY-MM
  status: OTPeriodWorkflowStatus;
  updatedAt: string;
  updatedBy: string;
  approvedBy?: string;
  approvedAt?: string;
  lockedAt?: string;
  unlockReason?: string;
  hrFormulaConfirmed: boolean;
  confirmedDivisorLabel?: string;
  employeeStatusOverrides?: Record<string, OTPeriodWorkflowStatus>;
}

export interface OTDailyCalculationRow {
  rowKey: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  position: string;
  employeeType: OTEmployeeType;
  baseSalary: number;
  workDate: string;
  weekdayLabel: string;
  dayType: OTDayType;
  holidayName?: string;
  rawCheckIn: string;
  rawCheckOut: string;
  effectiveCheckIn: string;
  effectiveCheckOut: string;
  isOvernight: boolean;
  hasManualAdjustment: boolean;
  manualAdjustment?: OTManualAdjustmentRecord;
  grossSpanMinutes: number;
  breakDeductedMinutes: number;
  actualMinutes: number;
  normalWorkMinutes: number;
  scanOtMinutes: number;
  approvedRequests: OTApprovedRequestRecord[];
  approvedOtMinutes: number;
  approvedOverlapMinutes: number;
  hasApprovedOverlap: boolean;
  claimableOtMinutes: number;
  // AF-AH (Scan OT split) vs AK-AM (Claimable OT split)
  scanOt1xMinutes: number;
  scanOt15xMinutes: number;
  scanOt3xMinutes: number;
  ot1xMinutes: number;
  ot15xMinutes: number;
  ot3xMinutes: number;
  ratePerMinute: number;
  ratePerHour: number;
  pay1x: number;
  pay15x: number;
  pay3x: number;
  totalPay: number;
  anomalies: OTAnomalyCode[];
  rowStatus: OTPeriodWorkflowStatus;
}

export interface OTMonthlyEmployeeSummary {
  employeeCode: string;
  employeeName: string;
  department: string;
  position: string;
  employeeType: OTEmployeeType;
  baseSalary: number;
  ratePerMinute: number;
  ratePerHour: number;
  ot1xMinutes: number;
  ot15xMinutes: number;
  ot3xMinutes: number;
  totalOtMinutes: number;
  pay1x: number;
  pay15x: number;
  pay3x: number;
  totalPay: number;
  otDaysCount: number;
  workDaysCount: number;
  anomalyCount: number;
  manualCount: number;
  status: OTPeriodWorkflowStatus;
  dailyRows: OTDailyCalculationRow[];
}

export interface OTDepartmentSummary {
  department: string;
  staffWithOtCount: number;
  totalStaffCount: number;
  ot1xMinutes: number;
  ot15xMinutes: number;
  ot3xMinutes: number;
  totalOtMinutes: number;
  pay1x: number;
  pay15x: number;
  pay3x: number;
  totalPay: number;
}

export interface InternshipPosition {
  id: number;
  position: string;
  positionTh?: string;
  department: string;
  departmentTh?: string;
  supervisor: string;
  supervisorTh?: string;
  currentTrainee: string;
  currentTraineeTh?: string;
  startDate: string; // YYYY-MM-DD (empty if currently vacant)
  endDate: string; // YYYY-MM-DD (empty if currently vacant)
  availableFrom: string; // YYYY-MM-DD
  totalSlots: number;
  openSlots: number;
  notes: string;
  notesTh?: string;
  updatedAt: string;
}

export interface ApplicantShareSnapshot {
  kind: 'applicant';
  applicant: Pick<
    Applicant,
    | 'id'
    | 'fullName'
    | 'fullNameTh'
    | 'nickname'
    | 'nicknameTh'
    | 'position'
    | 'positionTh'
    | 'status'
    | 'notes'
    | 'notesTh'
    | 'appliedDate'
    | 'lastUpdated'
  >;
  generatedAt: string;
}

export interface SupervisorShareSnapshot {
  kind: 'supervisor';
  scopeLabel: string;
  positionFilter: string; // 'ALL' or position name
  applicants: Array<
    Pick<
      Applicant,
      | 'id'
      | 'fullName'
      | 'fullNameTh'
      | 'nickname'
      | 'nicknameTh'
      | 'position'
      | 'positionTh'
      | 'status'
      | 'notes'
      | 'notesTh'
      | 'appliedDate'
      | 'lastUpdated'
    >
  >;
  positions: InternshipPosition[];
  generatedAt: string;
}

export type SharePortalSnapshot = ApplicantShareSnapshot | SupervisorShareSnapshot;
