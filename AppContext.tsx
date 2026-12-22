import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  Applicant,
  ChecklistItem,
  HandoverRecord,
  InternshipPosition,
  Lang,
  OTApprovedRequestRecord,
  OTAuditLogEntry,
  OTEmployee,
  OTFormulaSettings,
  OTHoliday,
  OTManualAdjustmentRecord,
  OTPeriodState,
  OTRawAttendanceRecord,
  OTRecord,
  PageId,
  ReferenceDocument,
  SharePortalSnapshot,
  TodoTask,
  WorkflowKey,
  WorkflowStep,
} from '../types';
import {
  DEFAULT_OT_FORMULA_SETTINGS,
  INITIAL_APPLICANTS,
  INITIAL_CHECKLIST_CATEGORIES,
  INITIAL_CHECKLIST_ITEMS,
  INITIAL_HANDOVERS,
  INITIAL_INTERNSHIP_POSITIONS,
  INITIAL_OT_EMPLOYEES,
  INITIAL_OT_HOLIDAYS,
  INITIAL_OT_RECORDS,
  INITIAL_REFERENCES,
  INITIAL_TODOS,
  INITIAL_WORKFLOWS,
} from '../data/seedData';
import {
  INITIAL_OT_APPROVED_REQUESTS,
  INITIAL_OT_AUDIT_LOGS,
  INITIAL_OT_MANUAL_ADJUSTMENTS,
  INITIAL_OT_PERIOD_STATES,
  INITIAL_OT_RAW_ATTENDANCE,
} from '../data/otSeedData';
import { UI_TEXT } from '../i18n';

const STORAGE_PREFIX = 'kantana_hr_workspace_v1_';

function loadState<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveState<T>(key: string, value: T): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'HR';
  const parts = trimmed.split(/\s+/).filter(Boolean);
  const pickBaseChar = (word: string): string => {
    const cleaned = word.replace(/^[\u0E40-\u0E44]/, '');
    const source = cleaned || word;
    const match = source.match(/[A-Za-z0-9\u0E01-\u0E2E]/);
    return (match ? match[0] : source[0] || '').toUpperCase();
  };
  if (parts.length >= 2) {
    return `${pickBaseChar(parts[0])}${pickBaseChar(parts[1])}`;
  }
  const single = parts[0];
  const latinMatches = single.match(/[A-Za-z0-9]/g);
  if (latinMatches && latinMatches.length >= 2) {
    return `${latinMatches[0]}${latinMatches[1]}`.toUpperCase();
  }
  return pickBaseChar(single) || 'HR';
}

interface UserProfileState {
  name: string;
  role: string;
}

interface AppContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (typeof UI_TEXT)['en'] | (typeof UI_TEXT)['th'];
  page: PageId;
  setPage: (page: PageId) => void;
  toast: string | null;
  showToast: (msg: string) => void;

  // User profile
  userProfile: UserProfileState;
  displayUserName: string;
  displayUserInitials: string;
  displayUserRole: string;
  hasCustomUserProfile: boolean;
  updateUserProfile: (name: string, role: string) => void;
  resetUserProfile: () => void;

  // Data state
  applicants: Applicant[];
  setApplicants: React.Dispatch<React.SetStateAction<Applicant[]>>;
  categories: string[];
  setCategories: React.Dispatch<React.SetStateAction<string[]>>;
  checklistItems: ChecklistItem[];
  setChecklistItems: React.Dispatch<React.SetStateAction<ChecklistItem[]>>;
  references: ReferenceDocument[];
  setReferences: React.Dispatch<React.SetStateAction<ReferenceDocument[]>>;
  workflows: Record<WorkflowKey, WorkflowStep[]>;
  setWorkflows: React.Dispatch<React.SetStateAction<Record<WorkflowKey, WorkflowStep[]>>>;
  todos: TodoTask[];
  setTodos: React.Dispatch<React.SetStateAction<TodoTask[]>>;
  handovers: HandoverRecord[];
  setHandovers: React.Dispatch<React.SetStateAction<HandoverRecord[]>>;
  otRecords: OTRecord[];
  setOtRecords: React.Dispatch<React.SetStateAction<OTRecord[]>>;
  otEmployees: OTEmployee[];
  setOtEmployees: React.Dispatch<React.SetStateAction<OTEmployee[]>>;
  otFormulaSettings: OTFormulaSettings;
  setOtFormulaSettings: React.Dispatch<React.SetStateAction<OTFormulaSettings>>;
  otHolidays: OTHoliday[];
  setOtHolidays: React.Dispatch<React.SetStateAction<OTHoliday[]>>;
  otAttendanceRecords: OTRawAttendanceRecord[];
  setOtAttendanceRecords: React.Dispatch<React.SetStateAction<OTRawAttendanceRecord[]>>;
  otApprovedRequests: OTApprovedRequestRecord[];
  setOtApprovedRequests: React.Dispatch<React.SetStateAction<OTApprovedRequestRecord[]>>;
  otManualAdjustments: OTManualAdjustmentRecord[];
  setOtManualAdjustments: React.Dispatch<React.SetStateAction<OTManualAdjustmentRecord[]>>;
  otAuditLogs: OTAuditLogEntry[];
  setOtAuditLogs: React.Dispatch<React.SetStateAction<OTAuditLogEntry[]>>;
  otPeriodStates: OTPeriodState[];
  setOtPeriodStates: React.Dispatch<React.SetStateAction<OTPeriodState[]>>;
  appendOtAuditLog: (entry: Omit<OTAuditLogEntry, 'id' | 'timestamp'>) => void;
  internshipPositions: InternshipPosition[];
  setInternshipPositions: React.Dispatch<React.SetStateAction<InternshipPosition[]>>;
  orientationDone: number[];
  toggleOrientationStep: (step: number) => void;

  // Real file download helper
  downloadSampleFile: (filename: string, content: string) => void;

  // Shared portal preview
  previewPortalSnapshot: SharePortalSnapshot | null;
  openPortalPreview: (snapshot: SharePortalSnapshot) => void;
  closePortalPreview: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('kantana_hr_lang');
      return saved === 'en' ? 'en' : 'th';
    } catch {
      return 'th';
    }
  });

  const [page, setPage] = useState<PageId>('dashboard');
  const [toast, setToast] = useState<string | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfileState>(() =>
    loadState<UserProfileState>('user_profile', { name: '', role: '' })
  );

  const [applicants, setApplicants] = useState<Applicant[]>(() =>
    loadState('applicants', INITIAL_APPLICANTS)
  );
  const [categories, setCategories] = useState<string[]>(() =>
    loadState('categories', INITIAL_CHECKLIST_CATEGORIES)
  );
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>(() =>
    loadState('checklist', INITIAL_CHECKLIST_ITEMS)
  );
  const [references, setReferences] = useState<ReferenceDocument[]>(() =>
    loadState('references', INITIAL_REFERENCES)
  );
  const [workflows, setWorkflows] = useState<Record<WorkflowKey, WorkflowStep[]>>(() =>
    loadState('workflows', INITIAL_WORKFLOWS)
  );
  const [todos, setTodos] = useState<TodoTask[]>(() => {
    const loaded = loadState('todos', INITIAL_TODOS);
    try {
      if (!localStorage.getItem(STORAGE_PREFIX + 'folder_seed_v1')) {
        return loaded.map((item) => {
          if (item.folder !== undefined) return item;
          const seedMatch = INITIAL_TODOS.find((s) => s.id === item.id);
          return seedMatch?.folder ? { ...item, folder: seedMatch.folder } : item;
        });
      }
    } catch {
      // ignore
    }
    return loaded;
  });
  const [handovers, setHandovers] = useState<HandoverRecord[]>(() => {
    const loaded = loadState('handovers', INITIAL_HANDOVERS);
    try {
      if (!localStorage.getItem(STORAGE_PREFIX + 'folder_seed_v1')) {
        localStorage.setItem(STORAGE_PREFIX + 'folder_seed_v1', '1');
        return loaded.map((item) => {
          if (item.folder !== undefined) return item;
          const seedMatch = INITIAL_HANDOVERS.find((s) => s.id === item.id);
          return seedMatch?.folder ? { ...item, folder: seedMatch.folder } : item;
        });
      }
    } catch {
      // ignore
    }
    return loaded;
  });
  const [otRecords, setOtRecords] = useState<OTRecord[]>(() =>
    loadState('ot_records', INITIAL_OT_RECORDS)
  );
  const [otEmployees, setOtEmployees] = useState<OTEmployee[]>(() =>
    loadState('ot_employees', INITIAL_OT_EMPLOYEES)
  );
  const [otFormulaSettings, setOtFormulaSettings] = useState<OTFormulaSettings>(() => ({
    ...DEFAULT_OT_FORMULA_SETTINGS,
    ...loadState('ot_formula_settings', DEFAULT_OT_FORMULA_SETTINGS),
  }));
  const [otHolidays, setOtHolidays] = useState<OTHoliday[]>(() =>
    loadState('ot_holidays', INITIAL_OT_HOLIDAYS)
  );
  const [otAttendanceRecords, setOtAttendanceRecords] = useState<OTRawAttendanceRecord[]>(() =>
    loadState('ot_attendance_records', INITIAL_OT_RAW_ATTENDANCE)
  );
  const [otApprovedRequests, setOtApprovedRequests] = useState<OTApprovedRequestRecord[]>(() =>
    loadState('ot_approved_requests', INITIAL_OT_APPROVED_REQUESTS)
  );
  const [otManualAdjustments, setOtManualAdjustments] = useState<OTManualAdjustmentRecord[]>(() =>
    loadState('ot_manual_adjustments', INITIAL_OT_MANUAL_ADJUSTMENTS)
  );
  const [otAuditLogs, setOtAuditLogs] = useState<OTAuditLogEntry[]>(() =>
    loadState('ot_audit_logs', INITIAL_OT_AUDIT_LOGS)
  );
  const [otPeriodStates, setOtPeriodStates] = useState<OTPeriodState[]>(() =>
    loadState('ot_period_states', INITIAL_OT_PERIOD_STATES)
  );
  const [internshipPositions, setInternshipPositions] = useState<InternshipPosition[]>(() =>
    loadState('internship_positions', INITIAL_INTERNSHIP_POSITIONS)
  );
  const [orientationDone, setOrientationDone] = useState<number[]>(() =>
    loadState('orientation', [])
  );
  const [previewPortalSnapshot, setPreviewPortalSnapshot] =
    useState<SharePortalSnapshot | null>(null);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem('kantana_hr_lang', next);
      document.documentElement.lang = next;
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => saveState('user_profile', userProfile), [userProfile]);
  useEffect(() => saveState('applicants', applicants), [applicants]);
  useEffect(() => saveState('categories', categories), [categories]);
  useEffect(() => saveState('checklist', checklistItems), [checklistItems]);
  useEffect(() => saveState('references', references), [references]);
  useEffect(() => saveState('workflows', workflows), [workflows]);
  useEffect(() => saveState('todos', todos), [todos]);
  useEffect(() => saveState('handovers', handovers), [handovers]);
  useEffect(() => saveState('ot_records', otRecords), [otRecords]);
  useEffect(() => saveState('ot_employees', otEmployees), [otEmployees]);
  useEffect(() => saveState('ot_formula_settings', otFormulaSettings), [otFormulaSettings]);
  useEffect(() => saveState('ot_holidays', otHolidays), [otHolidays]);
  useEffect(() => saveState('ot_attendance_records', otAttendanceRecords), [otAttendanceRecords]);
  useEffect(() => saveState('ot_approved_requests', otApprovedRequests), [otApprovedRequests]);
  useEffect(() => saveState('ot_manual_adjustments', otManualAdjustments), [otManualAdjustments]);
  useEffect(() => saveState('ot_audit_logs', otAuditLogs), [otAuditLogs]);
  useEffect(() => saveState('ot_period_states', otPeriodStates), [otPeriodStates]);
  useEffect(() => saveState('internship_positions', internshipPositions), [internshipPositions]);
  useEffect(() => saveState('orientation', orientationDone), [orientationDone]);

  const appendOtAuditLog = useCallback(
    (entry: Omit<OTAuditLogEntry, 'id' | 'timestamp'>) => {
      const nowIso = new Date().toISOString();
      setOtAuditLogs((prev) => {
        const nextId = prev.length ? Math.max(...prev.map((x) => x.id)) + 1 : 1;
        return [{ ...entry, id: nextId, timestamp: nowIso }, ...prev];
      });
    },
    []
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const toggleOrientationStep = useCallback((step: number) => {
    setOrientationDone((prev) =>
      prev.includes(step) ? prev.filter((s) => s !== step) : [...prev, step]
    );
  }, []);

  const updateUserProfile = useCallback(
    (name: string, role: string) => {
      const nextName = name.trim();
      const nextRole = role.trim();
      setUserProfile({ name: nextName, role: nextRole });
      showToast(
        lang === 'th'
          ? 'บันทึกการตั้งค่าชื่อผู้ใช้งานเรียบร้อยแล้ว'
          : 'User profile settings saved.'
      );
    },
    [lang, showToast]
  );

  const resetUserProfile = useCallback(() => {
    setUserProfile({ name: '', role: '' });
    showToast(
      lang === 'th' ? 'คืนค่าชื่อผู้ใช้งานเริ่มต้นแล้ว' : 'Reset user profile to default.'
    );
  }, [lang, showToast]);

  const downloadSampleFile = useCallback(
    (filename: string, content: string) => {
      try {
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename.replace(/\.(pdf|docx|xlsx)$/i, '.txt');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showToast(
          lang === 'th'
            ? `ดาวน์โหลดตัวอย่าง "${filename}" เรียบร้อยแล้ว`
            : `Downloaded sample "${filename}".`
        );
      } catch {
        showToast(
          lang === 'th' ? `เตรียมไฟล์ ${filename} เรียบร้อยแล้ว` : `Prepared ${filename}.`
        );
      }
    },
    [lang, showToast]
  );

  const t = UI_TEXT[lang];
  const displayUserName = userProfile.name.trim() || t.userName;
  const displayUserInitials = userProfile.name.trim()
    ? getInitials(userProfile.name)
    : t.userInitials;
  const displayUserRole = userProfile.role.trim() || t.userRole;
  const hasCustomUserProfile = Boolean(userProfile.name.trim() || userProfile.role.trim());

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t,
        page,
        setPage,
        toast,
        showToast,
        userProfile,
        displayUserName,
        displayUserInitials,
        displayUserRole,
        hasCustomUserProfile,
        updateUserProfile,
        resetUserProfile,
        applicants,
        setApplicants,
        categories,
        setCategories,
        checklistItems,
        setChecklistItems,
        references,
        setReferences,
        workflows,
        setWorkflows,
        todos,
        setTodos,
        handovers,
        setHandovers,
        otRecords,
        setOtRecords,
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
        setOtAuditLogs,
        otPeriodStates,
        setOtPeriodStates,
        appendOtAuditLog,
        internshipPositions,
        setInternshipPositions,
        orientationDone,
        toggleOrientationStep,
        downloadSampleFile,
        previewPortalSnapshot,
        openPortalPreview: setPreviewPortalSnapshot,
        closePortalPreview: () => setPreviewPortalSnapshot(null),
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
