import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  HelpCircle,
  Link2,
  Link2Off,
  Loader2,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { APPLICANT_STATUS_ORDER } from '../data/seedData';
import {
  APPLICANT_STATUS_LABELS,
  formatDateDisplay,
  pickLocalized,
} from '../i18n';
import {
  Applicant,
  ApplicantStatus,
  InternshipPosition,
  SharePortalSnapshot,
} from '../types';
import {
  ParsedWorkbook,
  downloadApplicantsTemplateExcel,
  exportApplicantsToExcel,
  exportTrainingAvailabilityToExcel,
  findMatchingColumn,
  matchApplicantStatus,
  normalizeCellText,
  readExcelWorkbook,
} from '../utils/excelUtils';
import {
  addDaysIso,
  buildApplicantShareSnapshot,
  buildSupervisorShareSnapshot,
  createLiveSharePortalUrl,
  createSharePortalUrl,
  formatTrainingDuration,
  getPositionAvailabilityInfo,
  getTodayIso,
} from '../utils/sharePortal';
import {
  signInWithGoogle,
  signOutFirebase,
  subscribeAuthState,
} from '../firebase';
import {
  LiveApplicantShareDoc,
  LiveSupervisorShareDoc,
  createApplicantLiveShare,
  createSupervisorLiveShare,
  listOwnerApplicantShares,
  listOwnerSupervisorShares,
  setApplicantLiveShareActive,
  syncApplicantLiveShare,
  syncSupervisorLiveShare,
} from '../utils/liveShareService';

type RecruitmentTab = 'applicants' | 'availability';
type AvailabilityFilter = 'ALL' | 'vacant-now' | 'opening-soon' | 'occupied';
type AvailabilitySort = 'vacant-asc' | 'position-asc';

type SortMode = 'updated-desc' | 'updated-asc' | 'applied-desc' | 'applied-asc';

function getStatusClasses(status: ApplicantStatus): string {
  const map: Record<ApplicantStatus, string> = {
    'Application Received': 'bg-[#F3F4F6] text-[#374151]',
    'Under Review': 'bg-[#F3E8FF] text-[#581C87]',
    Shortlisted: 'bg-[#CCFBF1] text-[#134E4A]',
    'Interview Scheduled': 'bg-[#E0EEFF] text-[#00468B]',
    'Awaiting Job Confirmation': 'bg-[#FEF3C7] text-[#78350F]',
    'Confirmed Employment': 'bg-[#DCFCE7] text-[#14532D]',
    'Not Selected': 'bg-[#FEE2E2] text-[#7F1D1D]',
    Withdrawn: 'bg-[#F3F4F6] text-[#374151]',
  };
  return map[status];
}

export const RecruitmentStatusPage: React.FC = () => {
  const {
    lang,
    t,
    applicants,
    setApplicants,
    internshipPositions,
    setInternshipPositions,
    openPortalPreview,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<RecruitmentTab>('applicants');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ApplicantStatus>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('updated-desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [position, setPosition] = useState('');
  const [status, setStatus] = useState<ApplicantStatus>('Application Received');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Applicant | null>(null);

  // Shareable Link state (Applicant & Supervisor)
  const [shareModalSnapshot, setShareModalSnapshot] = useState<SharePortalSnapshot | null>(null);
  const [supervisorScope, setSupervisorScope] = useState<string>('ALL');
  const [copiedLink, setCopiedLink] = useState(false);

  // Firebase Auth & Real-Time Firestore Live Share State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [liveSyncBusy, setLiveSyncBusy] = useState(false);
  const [applicantShares, setApplicantShares] = useState<Record<number, LiveApplicantShareDoc>>({});
  const [supervisorShares, setSupervisorShares] = useState<Record<string, LiveSupervisorShareDoc>>({});
  const [guideOpen, setGuideOpen] = useState(false);
  const [syncingApplicantIds, setSyncingApplicantIds] = useState<Record<number, boolean>>({});
  const [inlineNoteId, setInlineNoteId] = useState<number | null>(null);
  const [inlineNoteDraft, setInlineNoteDraft] = useState('');

  React.useEffect(() => {
    return subscribeAuthState((user, ready) => {
      setFirebaseUser(user);
      setFirebaseAuthReady(ready);
    });
  }, []);

  React.useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser) {
      setApplicantShares({});
      setSupervisorShares({});
      return;
    }
    let cancelled = false;
    const loadShares = async () => {
      try {
        const [appList, supList] = await Promise.all([
          listOwnerApplicantShares(firebaseUser.uid),
          listOwnerSupervisorShares(firebaseUser.uid),
        ]);
        if (cancelled) return;
        const appMap: Record<number, LiveApplicantShareDoc> = {};
        appList.forEach((item) => {
          const existing = appMap[item.applicantId];
          if (!existing || (item.active && !existing.active) || item.updatedAtIso > existing.updatedAtIso) {
            appMap[item.applicantId] = item;
          }
        });
        const supMap: Record<string, LiveSupervisorShareDoc> = {};
        supList.forEach((item) => {
          const existing = supMap[item.positionFilter];
          if (!existing || (item.active && !existing.active) || item.updatedAtIso > existing.updatedAtIso) {
            supMap[item.positionFilter] = item;
          }
        });
        setApplicantShares(appMap);
        setSupervisorShares(supMap);
      } catch {
        // Keep UI usable even if share listing fails momentarily
      }
    };
    void loadShares();
    return () => {
      cancelled = true;
    };
  }, [firebaseAuthReady, firebaseUser]);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      showToast(
        lang === 'th'
          ? 'เชื่อมต่อบัญชี Google สำเร็จ พร้อมสร้างและอัปเดตลิงก์เรียลไทม์แล้ว'
          : 'Connected Google account for real-time share links.'
      );
    } catch {
      showToast(
        lang === 'th'
          ? 'ไม่สามารถเข้าสู่ระบบ Google ได้ในขณะนี้'
          : 'Unable to sign in with Google right now.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      await signOutFirebase();
      showToast(lang === 'th' ? 'ออกจากระบบ Google แล้ว' : 'Signed out.');
    } catch {
      // ignore
    }
  };

  const syncAllActiveSupervisorShares = async (
    nextApplicants: Applicant[],
    nextPositions: InternshipPosition[]
  ) => {
    if (!firebaseUser) return;
    const activeEntries = Object.values(supervisorShares).filter((s) => s.active);
    if (activeEntries.length === 0) return;
    await Promise.allSettled(
      activeEntries.map((entry) =>
        syncSupervisorLiveShare(entry.token, {
          applicants: nextApplicants,
          positions: nextPositions,
          positionFilter: entry.positionFilter,
          scopeLabel: entry.scopeLabel,
        })
      )
    );
  };

  const handleInlineStatusChange = async (applicant: Applicant, nextStatus: ApplicantStatus) => {
    if (applicant.status === nextStatus) return;
    const today = getTodayIso();
    const updatedRecord: Applicant = {
      ...applicant,
      status: nextStatus,
      lastUpdated: today,
    };
    const nextList = applicants.map((a) => (a.id === applicant.id ? updatedRecord : a));
    setApplicants(nextList);

    const statusLabel = APPLICANT_STATUS_LABELS[nextStatus][lang];
    const nameLabel = pickLocalized(lang, applicant.fullName, applicant.fullNameTh);
    const linkedShare = applicantShares[applicant.id];
    const hasActiveApplicantShare = Boolean(firebaseUser && linkedShare && linkedShare.active);
    const hasActiveSupervisorShare = Boolean(
      firebaseUser && Object.values(supervisorShares).some((s) => s.active)
    );

    if (hasActiveApplicantShare || hasActiveSupervisorShare) {
      setSyncingApplicantIds((prev) => ({ ...prev, [applicant.id]: true }));
      try {
        const tasks: Promise<unknown>[] = [];
        if (hasActiveApplicantShare && linkedShare) {
          tasks.push(syncApplicantLiveShare(linkedShare.token, updatedRecord, true));
        }
        if (hasActiveSupervisorShare) {
          tasks.push(syncAllActiveSupervisorShares(nextList, internshipPositions));
        }
        const results = await Promise.allSettled(tasks);
        const applicantSyncFailed = hasActiveApplicantShare && results[0]?.status === 'rejected';
        if (applicantSyncFailed) {
          showToast(
            lang === 'th'
              ? `เปลี่ยนสถานะ ${nameLabel} เป็น "${statusLabel}" แล้ว แต่ซิงก์ลิงก์เรียลไทม์ไม่สำเร็จ`
              : `Updated ${nameLabel} to "${statusLabel}", but live sync failed.`
          );
        } else {
          showToast(
            lang === 'th'
              ? `เปลี่ยนสถานะ ${nameLabel} เป็น "${statusLabel}" และอัปเดตลิงก์เรียลไทม์แล้ว`
              : `Updated ${nameLabel} to "${statusLabel}" and synced live links.`
          );
        }
      } finally {
        setSyncingApplicantIds((prev) => {
          const next = { ...prev };
          delete next[applicant.id];
          return next;
        });
      }
    } else {
      showToast(
        lang === 'th'
          ? `เปลี่ยนสถานะ ${nameLabel} เป็น "${statusLabel}" เรียบร้อยแล้ว`
          : `Updated ${nameLabel} to "${statusLabel}".`
      );
    }
  };

  const startInlineNoteEdit = (applicant: Applicant) => {
    setInlineNoteId(applicant.id);
    setInlineNoteDraft(pickLocalized(lang, applicant.notes, applicant.notesTh, ''));
  };

  const cancelInlineNoteEdit = () => {
    setInlineNoteId(null);
    setInlineNoteDraft('');
  };

  const handleSaveInlineNote = async (applicant: Applicant) => {
    const trimmed = inlineNoteDraft.trim();
    const current = pickLocalized(lang, applicant.notes, applicant.notesTh, '');
    setInlineNoteId(null);
    setInlineNoteDraft('');
    if (trimmed === current) return;

    const today = getTodayIso();
    const updatedRecord: Applicant = {
      ...applicant,
      notes: lang === 'en' ? trimmed : applicant.notes || trimmed,
      notesTh: lang === 'th' ? trimmed : applicant.notesTh || trimmed,
      lastUpdated: today,
    };
    const nextList = applicants.map((a) => (a.id === applicant.id ? updatedRecord : a));
    setApplicants(nextList);

    const linkedShare = applicantShares[applicant.id];
    const hasActiveApplicantShare = Boolean(firebaseUser && linkedShare && linkedShare.active);
    const hasActiveSupervisorShare = Boolean(
      firebaseUser && Object.values(supervisorShares).some((s) => s.active)
    );

    if (hasActiveApplicantShare || hasActiveSupervisorShare) {
      setSyncingApplicantIds((prev) => ({ ...prev, [applicant.id]: true }));
      try {
        if (hasActiveApplicantShare && linkedShare) {
          await syncApplicantLiveShare(linkedShare.token, updatedRecord, true);
        }
        if (hasActiveSupervisorShare) {
          await syncAllActiveSupervisorShares(nextList, internshipPositions);
        }
        showToast(
          lang === 'th'
            ? 'บันทึกหมายเหตุและอัปเดตลิงก์เรียลไทม์แล้ว'
            : 'Saved note and synced live links.'
        );
      } catch {
        showToast(
          lang === 'th'
            ? 'บันทึกหมายเหตุในเครื่องแล้ว แต่ซิงก์ลิงก์ไม่สำเร็จ'
            : 'Saved note locally, but live sync failed.'
        );
      } finally {
        setSyncingApplicantIds((prev) => {
          const next = { ...prev };
          delete next[applicant.id];
          return next;
        });
      }
    } else {
      showToast(lang === 'th' ? 'บันทึกหมายเหตุเรียบร้อยแล้ว' : 'Note saved.');
    }
  };

  // Internship / Training Period Availability state
  const [availSearch, setAvailSearch] = useState('');
  const [availFilter, setAvailFilter] = useState<AvailabilityFilter>('ALL');
  const [availSort, setAvailSort] = useState<AvailabilitySort>('vacant-asc');
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [editingPosId, setEditingPosId] = useState<number | null>(null);
  const [posName, setPosName] = useState('');
  const [posDept, setPosDept] = useState('');
  const [posSupervisor, setPosSupervisor] = useState('');
  const [posTrainee, setPosTrainee] = useState('');
  const [posStartDate, setPosStartDate] = useState('');
  const [posEndDate, setPosEndDate] = useState('');
  const [posAvailableFrom, setPosAvailableFrom] = useState('');
  const [posTotalSlots, setPosTotalSlots] = useState('1');
  const [posOpenSlots, setPosOpenSlots] = useState('1');
  const [posNotes, setPosNotes] = useState('');
  const [deletePosTarget, setDeletePosTarget] = useState<InternshipPosition | null>(null);

  // Excel raw import state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [parsedWorkbook, setParsedWorkbook] = useState<ParsedWorkbook | null>(null);
  const [importSheet, setImportSheet] = useState('');
  const [importStrategy, setImportStrategy] = useState<'append' | 'replace'>('append');
  const [importError, setImportError] = useState<string | null>(null);
  const [colMap, setColMap] = useState({
    fullName: '',
    nickname: '',
    position: '',
    status: '',
    phone: '',
    email: '',
    notes: '',
    appliedDate: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = applicants.filter((a) => {
      const nameEn = a.fullName.toLowerCase();
      const nameTh = (a.fullNameTh || '').toLowerCase();
      const nickEn = a.nickname.toLowerCase();
      const nickTh = (a.nicknameTh || '').toLowerCase();
      const posEn = a.position.toLowerCase();
      const posTh = (a.positionTh || '').toLowerCase();

      const matchQ =
        !q ||
        nameEn.includes(q) ||
        nameTh.includes(q) ||
        nickEn.includes(q) ||
        nickTh.includes(q) ||
        posEn.includes(q) ||
        posTh.includes(q);
      const matchS = statusFilter === 'ALL' || a.status === statusFilter;
      return matchQ && matchS;
    });

    list.sort((a, b) => {
      if (sortMode === 'updated-desc') return b.lastUpdated.localeCompare(a.lastUpdated);
      if (sortMode === 'updated-asc') return a.lastUpdated.localeCompare(b.lastUpdated);
      if (sortMode === 'applied-desc') return b.appliedDate.localeCompare(a.appliedDate);
      return a.appliedDate.localeCompare(b.appliedDate);
    });
    return list;
  }, [applicants, search, sortMode, statusFilter]);

  const openModal = (applicant?: Applicant) => {
    if (applicant) {
      setEditingId(applicant.id);
      setFullName(pickLocalized(lang, applicant.fullName, applicant.fullNameTh));
      setNickname(pickLocalized(lang, applicant.nickname, applicant.nicknameTh));
      setPosition(pickLocalized(lang, applicant.position, applicant.positionTh));
      setStatus(applicant.status);
      setPhone(applicant.phone);
      setEmail(applicant.email);
      setNotes(pickLocalized(lang, applicant.notes, applicant.notesTh, ''));
    } else {
      setEditingId(null);
      setFullName('');
      setNickname('');
      setPosition('');
      setStatus('Application Received');
      setPhone('');
      setEmail('');
      setNotes('');
    }
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);

    if (editingId !== null) {
      let updatedRecord: Applicant | null = null;
      const nextList = applicants.map((a) => {
        if (a.id !== editingId) return a;
        updatedRecord = {
          ...a,
          fullName: lang === 'en' ? fullName.trim() : a.fullName || fullName.trim(),
          fullNameTh: lang === 'th' ? fullName.trim() : a.fullNameTh || fullName.trim(),
          nickname: lang === 'en' ? nickname.trim() : a.nickname || nickname.trim(),
          nicknameTh: lang === 'th' ? nickname.trim() : a.nicknameTh || nickname.trim(),
          position: lang === 'en' ? position.trim() : a.position || position.trim(),
          positionTh: lang === 'th' ? position.trim() : a.positionTh || position.trim(),
          status,
          phone: phone.trim(),
          email: email.trim(),
          notes: lang === 'en' ? notes.trim() : a.notes || notes.trim(),
          notesTh: lang === 'th' ? notes.trim() : a.notesTh || notes.trim(),
          lastUpdated: today,
        };
        return updatedRecord;
      });
      setApplicants(nextList);

      const linkedShare = applicantShares[editingId];
      if (firebaseUser && linkedShare && linkedShare.active && updatedRecord) {
        void syncApplicantLiveShare(linkedShare.token, updatedRecord, true)
          .then(() => {
            showToast(
              lang === 'th'
                ? 'อัปเดตข้อมูลและซิงก์ลิงก์เรียลไทม์เรียบร้อยแล้ว'
                : 'Updated applicant and synced live share link.'
            );
          })
          .catch(() => {
            showToast(
              lang === 'th'
                ? 'บันทึกในเครื่องแล้ว แต่ซิงก์ลิงก์เรียลไทม์ไม่สำเร็จ'
                : 'Saved locally, but live link sync failed.'
            );
          });
      } else {
        showToast(
          lang === 'th' ? 'อัปเดตข้อมูลผู้สมัครเรียบร้อยแล้ว' : 'Applicant record updated.'
        );
      }
      if (firebaseUser) {
        void syncAllActiveSupervisorShares(nextList, internshipPositions);
      }
    } else {
      const nextId = applicants.length ? Math.max(...applicants.map((x) => x.id)) + 1 : 1;
      const created: Applicant = {
        id: nextId,
        fullName: fullName.trim(),
        fullNameTh: fullName.trim(),
        nickname: nickname.trim(),
        nicknameTh: nickname.trim(),
        position: position.trim(),
        positionTh: position.trim(),
        status,
        phone: phone.trim(),
        email: email.trim(),
        notes: notes.trim(),
        notesTh: notes.trim(),
        appliedDate: today,
        lastUpdated: today,
      };
      const nextList = [created, ...applicants];
      setApplicants(nextList);
      if (firebaseUser) {
        void syncAllActiveSupervisorShares(nextList, internshipPositions);
      }
      showToast(lang === 'th' ? 'เพิ่มผู้สมัครใหม่เรียบร้อยแล้ว' : 'New applicant added.');
    }
    setModalOpen(false);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const removed = deleteTarget;
    const nextList = applicants.filter((a) => a.id !== removed.id);
    setApplicants(nextList);
    const linkedShare = applicantShares[removed.id];
    if (firebaseUser && linkedShare && linkedShare.active) {
      void setApplicantLiveShareActive(linkedShare.token, removed, false).then(() => {
        setApplicantShares((prev) => ({
          ...prev,
          [removed.id]: { ...linkedShare, active: false },
        }));
      }).catch(() => {});
    }
    if (firebaseUser) {
      void syncAllActiveSupervisorShares(nextList, internshipPositions);
    }
    showToast(lang === 'th' ? 'ลบข้อมูลผู้สมัครแล้ว' : 'Applicant record deleted.');
    setDeleteTarget(null);
  };

  const todayIso = getTodayIso();

  const availabilityStats = useMemo(() => {
    let vacantNow = 0;
    let openingSoon = 0;
    let occupied = 0;
    internshipPositions.forEach((p) => {
      const cat = getPositionAvailabilityInfo(p, todayIso).category;
      if (cat === 'vacant-now') vacantNow += 1;
      else if (cat === 'opening-soon') openingSoon += 1;
      else occupied += 1;
    });
    return {
      vacantNow,
      openingSoon,
      occupied,
      total: internshipPositions.length,
    };
  }, [internshipPositions, todayIso]);

  const filteredPositions = useMemo(() => {
    const q = availSearch.trim().toLowerCase();
    const list = internshipPositions.filter((p) => {
      const matchQ =
        !q ||
        p.position.toLowerCase().includes(q) ||
        (p.positionTh || '').toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        (p.departmentTh || '').toLowerCase().includes(q) ||
        p.currentTrainee.toLowerCase().includes(q) ||
        (p.currentTraineeTh || '').toLowerCase().includes(q);
      const cat = getPositionAvailabilityInfo(p, todayIso).category;
      const matchF = availFilter === 'ALL' || cat === availFilter;
      return matchQ && matchF;
    });

    list.sort((a, b) => {
      if (availSort === 'vacant-asc') {
        return a.availableFrom.localeCompare(b.availableFrom);
      }
      const nameA = pickLocalized(lang, a.position, a.positionTh);
      const nameB = pickLocalized(lang, b.position, b.positionTh);
      return nameA.localeCompare(nameB);
    });
    return list;
  }, [availFilter, availSearch, availSort, internshipPositions, lang, todayIso]);

  const supervisorScopeOptions = useMemo(() => {
    const set = new Set<string>();
    internshipPositions.forEach((p) => set.add(pickLocalized(lang, p.position, p.positionTh)));
    applicants.forEach((a) => set.add(pickLocalized(lang, a.position, a.positionTh)));
    return Array.from(set).filter(Boolean);
  }, [applicants, internshipPositions, lang]);

  const activeShareSnapshot = useMemo<SharePortalSnapshot | null>(() => {
    if (!shareModalSnapshot) return null;
    if (shareModalSnapshot.kind === 'applicant') return shareModalSnapshot;
    const scopeLabel =
      supervisorScope === 'ALL'
        ? lang === 'th'
          ? 'ทุกตำแหน่ง / ทุกแผนก'
          : 'All Positions & Departments'
        : supervisorScope;
    return buildSupervisorShareSnapshot({
      applicants,
      positions: internshipPositions,
      positionFilter: supervisorScope,
      scopeLabel,
    });
  }, [applicants, internshipPositions, lang, shareModalSnapshot, supervisorScope]);

  const activeApplicantLiveDoc = useMemo(() => {
    if (!activeShareSnapshot || activeShareSnapshot.kind !== 'applicant') return null;
    return applicantShares[activeShareSnapshot.applicant.id] || null;
  }, [activeShareSnapshot, applicantShares]);

  const activeSupervisorLiveDoc = useMemo(() => {
    if (!activeShareSnapshot || activeShareSnapshot.kind !== 'supervisor') return null;
    return supervisorShares[supervisorScope] || null;
  }, [activeShareSnapshot, supervisorScope, supervisorShares]);

  const activeLiveDoc =
    activeShareSnapshot?.kind === 'applicant'
      ? activeApplicantLiveDoc
      : activeSupervisorLiveDoc;

  const activeShareUrl = useMemo(() => {
    if (!activeShareSnapshot) return '';
    if (activeLiveDoc && activeLiveDoc.active) {
      return createLiveSharePortalUrl(activeShareSnapshot.kind, activeLiveDoc.token);
    }
    return createSharePortalUrl(activeShareSnapshot);
  }, [activeLiveDoc, activeShareSnapshot]);

  const handleOpenApplicantShare = (applicant: Applicant) => {
    setCopiedLink(false);
    setShareModalSnapshot(buildApplicantShareSnapshot(applicant));
  };

  const handleOpenSupervisorShare = (scope = 'ALL') => {
    setCopiedLink(false);
    setSupervisorScope(scope);
    const scopeLabel =
      scope === 'ALL'
        ? lang === 'th'
          ? 'ทุกตำแหน่ง / ทุกแผนก'
          : 'All Positions & Departments'
        : scope;
    setShareModalSnapshot(
      buildSupervisorShareSnapshot({
        applicants,
        positions: internshipPositions,
        positionFilter: scope,
        scopeLabel,
      })
    );
  };

  const handlePublishOrSyncLiveShare = async () => {
    if (!firebaseUser || !activeShareSnapshot) return;
    setLiveSyncBusy(true);
    try {
      if (activeShareSnapshot.kind === 'applicant') {
        const fullApp = applicants.find((a) => a.id === activeShareSnapshot.applicant.id);
        if (!fullApp) return;
        const existing = applicantShares[fullApp.id];
        let token = existing?.token || '';
        if (existing) {
          await syncApplicantLiveShare(existing.token, fullApp, true);
        } else {
          token = await createApplicantLiveShare(firebaseUser.uid, fullApp);
        }
        setApplicantShares((prev) => ({
          ...prev,
          [fullApp.id]: {
            token,
            ownerUid: firebaseUser.uid,
            applicantId: fullApp.id,
            active: true,
            fullName: fullApp.fullName,
            fullNameTh: fullApp.fullNameTh || fullApp.fullName,
            nickname: fullApp.nickname,
            nicknameTh: fullApp.nicknameTh || fullApp.nickname,
            position: fullApp.position,
            positionTh: fullApp.positionTh || fullApp.position,
            status: fullApp.status,
            notes: fullApp.notes,
            notesTh: fullApp.notesTh || fullApp.notes,
            appliedDate: fullApp.appliedDate,
            lastUpdated: fullApp.lastUpdated,
            updatedAtIso: new Date().toISOString(),
          },
        }));
        showToast(
          existing
            ? lang === 'th'
              ? 'ซิงก์และเปิดใช้งานลิงก์เรียลไทม์เรียบร้อยแล้ว'
              : 'Real-time link synced and active.'
            : lang === 'th'
            ? 'สร้างลิงก์เรียลไทม์เรียบร้อยแล้ว ใช้ลิงก์เดียวได้ตลอด'
            : 'Real-time live link created.'
        );
      } else {
        const scopeLabel =
          supervisorScope === 'ALL'
            ? lang === 'th'
              ? 'ทุกตำแหน่ง / ทุกแผนก'
              : 'All Positions & Departments'
            : supervisorScope;
        const existing = supervisorShares[supervisorScope];
        let token = existing?.token || '';
        const params = {
          applicants,
          positions: internshipPositions,
          positionFilter: supervisorScope,
          scopeLabel,
        };
        if (existing) {
          await syncSupervisorLiveShare(existing.token, params, true);
        } else {
          token = await createSupervisorLiveShare(firebaseUser.uid, params);
        }
        setSupervisorShares((prev) => ({
          ...prev,
          [supervisorScope]: {
            token,
            ownerUid: firebaseUser.uid,
            scopeLabel,
            positionFilter: supervisorScope,
            applicants: activeShareSnapshot.applicants,
            positions: activeShareSnapshot.positions,
            active: true,
            updatedAtIso: new Date().toISOString(),
          },
        }));
        showToast(
          existing
            ? lang === 'th'
              ? 'ซิงก์ลิงก์หัวหน้างานเรียลไทม์เรียบร้อยแล้ว'
              : 'Supervisor live link synced.'
            : lang === 'th'
            ? 'สร้างลิงก์หัวหน้างานแบบเรียลไทม์แล้ว'
            : 'Supervisor real-time link created.'
        );
      }
    } catch {
      showToast(
        lang === 'th'
          ? 'ไม่สามารถบันทึกลิงก์ลงฐานข้อมูลได้ กรุณาลองอีกครั้ง'
          : 'Could not save live link to database.'
      );
    } finally {
      setLiveSyncBusy(false);
    }
  };

  const handleToggleDeactivateLiveShare = async () => {
    if (!firebaseUser || !activeShareSnapshot || !activeLiveDoc) return;
    setLiveSyncBusy(true);
    const nextActive = !activeLiveDoc.active;
    try {
      if (activeShareSnapshot.kind === 'applicant') {
        const currentApplicantDoc = activeLiveDoc as LiveApplicantShareDoc;
        const fullApp = applicants.find((a) => a.id === activeShareSnapshot.applicant.id);
        if (!fullApp) return;
        await setApplicantLiveShareActive(currentApplicantDoc.token, fullApp, nextActive);
        setApplicantShares((prev) => ({
          ...prev,
          [fullApp.id]: {
            ...currentApplicantDoc,
            active: nextActive,
            updatedAtIso: new Date().toISOString(),
          },
        }));
      } else {
        const currentSupervisorDoc = activeLiveDoc as LiveSupervisorShareDoc;
        await syncSupervisorLiveShare(
          currentSupervisorDoc.token,
          {
            applicants,
            positions: internshipPositions,
            positionFilter: supervisorScope,
            scopeLabel: currentSupervisorDoc.scopeLabel,
          },
          nextActive
        );
        setSupervisorShares((prev) => ({
          ...prev,
          [supervisorScope]: {
            ...currentSupervisorDoc,
            active: nextActive,
            updatedAtIso: new Date().toISOString(),
          },
        }));
      }
      showToast(
        nextActive
          ? lang === 'th'
            ? 'เปิดใช้งานลิงก์เรียลไทม์อีกครั้งแล้ว'
            : 'Live link reactivated.'
          : lang === 'th'
          ? 'ปิดการใช้งานลิงก์เรียลไทม์ชั่วคราวแล้ว'
          : 'Live link deactivated.'
      );
    } catch {
      showToast(
        lang === 'th' ? 'ไม่สามารถเปลี่ยนสถานะลิงก์ได้' : 'Could not update link status.'
      );
    } finally {
      setLiveSyncBusy(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!activeShareUrl) return;
    try {
      await navigator.clipboard.writeText(activeShareUrl);
      setCopiedLink(true);
      showToast(
        lang === 'th' ? 'คัดลอกลิงก์สำหรับแชร์เรียบร้อยแล้ว' : 'Shareable link copied to clipboard.'
      );
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      showToast(
        lang === 'th' ? 'กรุณาคัดลอกลิงก์จากช่องข้อความด้านบน' : 'Copy the link from the box above.'
      );
    }
  };

  const openPosModal = (item?: InternshipPosition) => {
    if (item) {
      setEditingPosId(item.id);
      setPosName(pickLocalized(lang, item.position, item.positionTh));
      setPosDept(pickLocalized(lang, item.department, item.departmentTh));
      setPosSupervisor(pickLocalized(lang, item.supervisor, item.supervisorTh));
      setPosTrainee(pickLocalized(lang, item.currentTrainee, item.currentTraineeTh, ''));
      setPosStartDate(item.startDate);
      setPosEndDate(item.endDate);
      setPosAvailableFrom(item.availableFrom);
      setPosTotalSlots(String(item.totalSlots));
      setPosOpenSlots(String(item.openSlots));
      setPosNotes(pickLocalized(lang, item.notes, item.notesTh, ''));
    } else {
      setEditingPosId(null);
      setPosName('');
      setPosDept('');
      setPosSupervisor('');
      setPosTrainee('');
      setPosStartDate('');
      setPosEndDate('');
      setPosAvailableFrom(todayIso);
      setPosTotalSlots('1');
      setPosOpenSlots('1');
      setPosNotes('');
    }
    setPosModalOpen(true);
  };

  const handleSavePosition = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Math.max(1, Number(posTotalSlots) || 1);
    const open = Math.max(0, Math.min(total, Number(posOpenSlots) || 0));
    const avail = posAvailableFrom || (posEndDate ? addDaysIso(posEndDate, 1) : todayIso);

    if (editingPosId !== null) {
      const nextPositions = internshipPositions.map((p) => {
        if (p.id !== editingPosId) return p;
        return {
          ...p,
          position: lang === 'en' ? posName.trim() : p.position || posName.trim(),
          positionTh: lang === 'th' ? posName.trim() : p.positionTh || posName.trim(),
          department: lang === 'en' ? posDept.trim() : p.department || posDept.trim(),
          departmentTh: lang === 'th' ? posDept.trim() : p.departmentTh || posDept.trim(),
          supervisor:
            lang === 'en' ? posSupervisor.trim() : p.supervisor || posSupervisor.trim(),
          supervisorTh:
            lang === 'th' ? posSupervisor.trim() : p.supervisorTh || posSupervisor.trim(),
          currentTrainee:
            lang === 'en' ? posTrainee.trim() : posTrainee.trim() ? p.currentTrainee || posTrainee.trim() : '',
          currentTraineeTh:
            lang === 'th' ? posTrainee.trim() : posTrainee.trim() ? p.currentTraineeTh || posTrainee.trim() : '',
          startDate: posStartDate,
          endDate: posEndDate,
          availableFrom: avail,
          totalSlots: total,
          openSlots: open,
          notes: lang === 'en' ? posNotes.trim() : p.notes || posNotes.trim(),
          notesTh: lang === 'th' ? posNotes.trim() : p.notesTh || posNotes.trim(),
          updatedAt: todayIso,
        };
      });
      setInternshipPositions(nextPositions);
      if (firebaseUser) void syncAllActiveSupervisorShares(applicants, nextPositions);
      showToast(
        lang === 'th'
          ? 'อัปเดตระยะเวลาฝึกและวันที่ตำแหน่งว่างแล้ว'
          : 'Training period and vacancy schedule updated.'
      );
    } else {
      const nextId = internshipPositions.length
        ? Math.max(...internshipPositions.map((x) => x.id)) + 1
        : 1;
      const created: InternshipPosition = {
        id: nextId,
        position: posName.trim(),
        positionTh: posName.trim(),
        department: posDept.trim() || 'Human Resources',
        departmentTh: posDept.trim() || 'ฝ่ายทรัพยากรบุคคล',
        supervisor: posSupervisor.trim() || 'HR Supervisor',
        supervisorTh: posSupervisor.trim() || 'หัวหน้างาน',
        currentTrainee: posTrainee.trim(),
        currentTraineeTh: posTrainee.trim(),
        startDate: posStartDate,
        endDate: posEndDate,
        availableFrom: avail,
        totalSlots: total,
        openSlots: open,
        notes: posNotes.trim(),
        notesTh: posNotes.trim(),
        updatedAt: todayIso,
      };
      const nextPositions = [created, ...internshipPositions];
      setInternshipPositions(nextPositions);
      if (firebaseUser) void syncAllActiveSupervisorShares(applicants, nextPositions);
      showToast(
        lang === 'th' ? 'เพิ่มตำแหน่งและระยะเวลาฝึกงานใหม่แล้ว' : 'Training position added.'
      );
    }
    setPosModalOpen(false);
  };

  const handleMarkVacantNow = (item: InternshipPosition) => {
    const nextPositions = internshipPositions.map((p) =>
      p.id === item.id
        ? {
            ...p,
            currentTrainee: '',
            currentTraineeTh: '',
            startDate: '',
            endDate: '',
            availableFrom: todayIso,
            openSlots: p.totalSlots,
            updatedAt: todayIso,
          }
        : p
    );
    setInternshipPositions(nextPositions);
    if (firebaseUser) void syncAllActiveSupervisorShares(applicants, nextPositions);
    showToast(
      lang === 'th'
        ? `อัปเดต "${pickLocalized(lang, item.position, item.positionTh)}" เป็นตำแหน่งว่างวันนี้แล้ว`
        : `Marked "${item.position}" vacant immediately.`
    );
  };

  const confirmDeletePos = () => {
    if (!deletePosTarget) return;
    const nextPositions = internshipPositions.filter((p) => p.id !== deletePosTarget.id);
    setInternshipPositions(nextPositions);
    if (firebaseUser) void syncAllActiveSupervisorShares(applicants, nextPositions);
    showToast(lang === 'th' ? 'ลบรายการตำแหน่งฝึกงานแล้ว' : 'Training position removed.');
    setDeletePosTarget(null);
  };

  const applyAutoColumnMap = (headers: string[]) => {
    setColMap({
      fullName: findMatchingColumn(headers, [
        'ชื่อ-นามสกุลผู้สมัคร',
        'ชื่อ-นามสกุล',
        'ชื่อผู้สมัคร',
        'full name',
        'fullname',
        'name',
        'ชื่อ',
      ]),
      nickname: findMatchingColumn(headers, ['ชื่อเล่น', 'nickname', 'nick']),
      position: findMatchingColumn(headers, [
        'ตำแหน่งที่สมัคร',
        'ตำแหน่ง',
        'position',
        'role',
        'job',
      ]),
      status: findMatchingColumn(headers, ['สถานะการสมัคร', 'สถานะ', 'status', 'stage']),
      phone: findMatchingColumn(headers, [
        'เบอร์โทรศัพท์',
        'เบอร์โทร',
        'โทร',
        'phone',
        'tel',
        'mobile',
      ]),
      email: findMatchingColumn(headers, ['อีเมล', 'email', 'e-mail', 'mail']),
      notes: findMatchingColumn(headers, ['หมายเหตุเพิ่มเติม', 'หมายเหตุ', 'notes', 'note', 'remark']),
      appliedDate: findMatchingColumn(headers, [
        'วันที่สมัคร',
        'applied date',
        'date',
        'วันที่',
      ]),
    });
  };

  const handleExcelFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    try {
      const wb = await readExcelWorkbook(file);
      if (wb.sheetNames.length === 0) {
        setImportError(
          lang === 'th'
            ? 'ไม่พบชีทข้อมูลในไฟล์ Excel ที่เลือก'
            : 'No worksheets found in the selected Excel file.'
        );
        return;
      }
      const firstSheet =
        wb.sheetNames.find((name) => (wb.sheets[name]?.rows.length || 0) > 0) ||
        wb.sheetNames[0];
      setParsedWorkbook(wb);
      setImportSheet(firstSheet);
      const sheetObj = wb.sheets[firstSheet];
      if (sheetObj) {
        applyAutoColumnMap(sheetObj.headers);
      }
    } catch {
      setImportError(
        lang === 'th'
          ? 'ไม่สามารถอ่านไฟล์ได้ กรุณาตรวจสอบว่าเป็นไฟล์ .xlsx, .xls หรือ .csv ที่ถูกต้อง'
          : 'Could not read this file. Please upload a valid .xlsx, .xls, or .csv workbook.'
      );
    }
  };

  const handleSheetChange = (sheetName: string) => {
    setImportSheet(sheetName);
    const sheetObj = parsedWorkbook?.sheets[sheetName];
    if (sheetObj) {
      applyAutoColumnMap(sheetObj.headers);
    }
  };

  const activeSheetData = useMemo(() => {
    if (!parsedWorkbook || !importSheet) {
      return { headers: [] as string[], rows: [] as Record<string, unknown>[] };
    }
    return (
      parsedWorkbook.sheets[importSheet] || {
        headers: [] as string[],
        rows: [] as Record<string, unknown>[],
      }
    );
  }, [parsedWorkbook, importSheet]);

  const importedPreviewApplicants = useMemo<Applicant[]>(() => {
    if (!parsedWorkbook || !colMap.fullName || activeSheetData.rows.length === 0) {
      return [];
    }
    const today = new Date().toISOString().slice(0, 10);
    const baseId = Date.now();
    const list: Applicant[] = [];

    activeSheetData.rows.forEach((row, idx) => {
      const nameVal = normalizeCellText(row[colMap.fullName]);
      if (!nameVal) return;

      const nickVal = colMap.nickname ? normalizeCellText(row[colMap.nickname]) : '';
      const posVal = colMap.position ? normalizeCellText(row[colMap.position]) : '';
      const statusRaw = colMap.status ? normalizeCellText(row[colMap.status]) : '';
      const phoneVal = colMap.phone ? normalizeCellText(row[colMap.phone]) : '';
      const emailVal = colMap.email ? normalizeCellText(row[colMap.email]) : '';
      const notesVal = colMap.notes ? normalizeCellText(row[colMap.notes]) : '';
      const dateRaw = colMap.appliedDate ? normalizeCellText(row[colMap.appliedDate]) : '';
      const applied = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : today;

      list.push({
        id: baseId + idx,
        fullName: nameVal,
        fullNameTh: nameVal,
        nickname: nickVal || '—',
        nicknameTh: nickVal || '—',
        position: posVal || (lang === 'th' ? 'ไม่ระบุตำแหน่ง' : 'Unspecified Role'),
        positionTh: posVal || 'ไม่ระบุตำแหน่ง',
        status: matchApplicantStatus(statusRaw),
        phone: phoneVal || '—',
        email: emailVal || '—',
        notes: notesVal,
        notesTh: notesVal,
        appliedDate: applied,
        lastUpdated: today,
      });
    });

    return list;
  }, [parsedWorkbook, colMap, activeSheetData, lang]);

  const handleConfirmImport = () => {
    if (importedPreviewApplicants.length === 0) return;
    const nextList =
      importStrategy === 'replace'
        ? importedPreviewApplicants
        : [...importedPreviewApplicants, ...applicants];
    setApplicants(nextList);
    if (firebaseUser) void syncAllActiveSupervisorShares(nextList, internshipPositions);
    setImportModalOpen(false);
    showToast(
      lang === 'th'
        ? `นำเข้าผู้สมัครจาก Excel จำนวน ${importedPreviewApplicants.length} รายการเรียบร้อยแล้ว`
        : `Imported ${importedPreviewApplicants.length} applicants from Excel.`
    );
  };

  const handleExportExcel = () => {
    exportApplicantsToExcel(filtered, lang);
    showToast(
      lang === 'th'
        ? `ส่งออกไฟล์ Excel (.xlsx) จำนวน ${filtered.length} รายการเรียบร้อยแล้ว`
        : `Exported ${filtered.length} applicants to Excel (.xlsx).`
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#C3CBD6]">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[13px] font-medium text-[#9E005D] uppercase tracking-wider">
            {t.recKicker}
          </p>
          <h1 className="font-headline text-[28px] md:text-[36px] leading-[1.2] text-[#161B22]">
            {t.recTitle}
          </h1>
          <p className="font-body text-sm text-[#424B57]">{t.recSub}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleOpenSupervisorShare('ALL')}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] text-[#00468B] font-label text-sm font-medium hover:bg-[#DCE7F7] transition-colors duration-150 whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'th' ? 'ลิงก์หัวหน้างาน' : 'Supervisor Link'}</span>
          </button>

          {activeTab === 'applicants' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  setImportModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-white border border-[#C3CBD6] text-[#00468B] font-label text-sm font-medium hover:bg-[#EFF3F8] transition-colors duration-150 whitespace-nowrap"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>{t.otImportExcel}</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-white border border-[#C3CBD6] text-[#161B22] font-label text-sm font-medium hover:bg-[#EFF3F8] transition-colors duration-150 whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-[#00468B]" aria-hidden="true" />
                <span>{t.otExportCsv}</span>
              </button>
              <button
                type="button"
                onClick={() => openModal()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B] transition-colors duration-150 whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>{t.recAddBtn}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  exportTrainingAvailabilityToExcel(filteredPositions, lang);
                  showToast(
                    lang === 'th'
                      ? `ส่งออกตารางระยะเวลาฝึก (.xlsx) จำนวน ${filteredPositions.length} ตำแหน่งแล้ว`
                      : `Exported ${filteredPositions.length} training slots to Excel (.xlsx).`
                  );
                }}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-white border border-[#C3CBD6] text-[#161B22] font-label text-sm font-medium hover:bg-[#EFF3F8] transition-colors duration-150 whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-[#00468B]" aria-hidden="true" />
                <span>{t.otExportCsv}</span>
              </button>
              <button
                type="button"
                onClick={() => openPosModal()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B] transition-colors duration-150 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'th' ? 'เพิ่มตำแหน่งฝึกงาน' : 'Add Training Slot'}</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Segmented Navigation Tabs */}
      <div
        role="tablist"
        aria-label={lang === 'th' ? 'มุมมองการติดตามการสรรหา' : 'Recruitment view tabs'}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFF3F8] border border-[#C3CBD6]">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'applicants'}
            onClick={() => setActiveTab('applicants')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-label text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'applicants'
                ? 'bg-[#00468B] text-white'
                : 'text-[#424B57] hover:text-[#161B22]'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {lang === 'th'
                ? `สถานะผู้สมัครงาน & ลิงก์แชร์ (${applicants.length})`
                : `Applicants & Share Links (${applicants.length})`}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'availability'}
            onClick={() => setActiveTab('availability')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-label text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'availability'
                ? 'bg-[#00468B] text-white'
                : 'text-[#424B57] hover:text-[#161B22]'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {lang === 'th'
                ? `ระยะเวลาฝึก & ตำแหน่งว่าง (${availabilityStats.vacantNow} ว่างตอนนี้)`
                : `Training Period & Vacancy (${availabilityStats.vacantNow} Vacant)`}
            </span>
          </button>
        </div>

        <p className="font-body text-xs text-[#424B57]">
          {lang === 'th'
            ? `ว่างรับทันที ${availabilityStats.vacantNow} ตำแหน่ง · กำลังจะว่างใน 30 วัน ${availabilityStats.openingSoon} ตำแหน่ง`
            : `${availabilityStats.vacantNow} vacant now · ${availabilityStats.openingSoon} opening within 30 days`}
        </p>
      </div>

      {activeTab === 'applicants' ? (
        <>
          {/* Privacy & Live Share Sync Notice + Quick Handover Guide */}
          <div
            role="note"
            className="flex flex-col rounded-xl bg-[#EFF3F8] border border-[#C3CBD6] overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldAlert className="w-4 h-4 text-[#00468B] shrink-0" aria-hidden="true" />
                <p className="font-body text-xs text-[#424B57]">
                  {lang === 'th'
                    ? 'เปลี่ยนสถานะหรือแก้ไขหมายเหตุได้ตรงในตารางด้านล่างทันที · ระบบจะอัปเดตลิงก์เรียลไทม์ที่เปิดใช้งานอยู่อัตโนมัติ'
                    : 'Change status or edit notes directly in the table below · Active real-time links update automatically.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setGuideOpen((prev) => !prev)}
                  aria-expanded={guideOpen}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#C3CBD6] text-[#00468B] hover:bg-[#E0EEFF] text-xs font-label font-medium whitespace-nowrap transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{lang === 'th' ? (guideOpen ? 'ซ่อนวิธีใช้' : 'คู่มือย่อ 3 ขั้นตอน') : guideOpen ? 'Hide guide' : 'Quick 3-step guide'}</span>
                </button>
                {firebaseUser ? (
                  <div className="inline-flex items-center gap-2 text-xs">
                    <span className="font-body text-[#14532D] font-medium whitespace-nowrap">
                      {lang === 'th'
                        ? `ซิงก์พร้อมใช้ (${firebaseUser.email || 'HR'})`
                        : `Sync ready (${firebaseUser.email || 'HR'})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleGoogleSignOut()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#C3CBD6] text-[11px] font-label font-medium text-[#424B57] hover:text-[#161B22] whitespace-nowrap"
                    >
                      <LogOut className="w-3 h-3" aria-hidden="true" />
                      <span>{lang === 'th' ? 'ออก' : 'Sign out'}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleGoogleSignIn()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#00468B] text-[#00468B] hover:bg-[#E0EEFF] text-xs font-label font-medium whitespace-nowrap disabled:opacity-60"
                  >
                    {authBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {lang === 'th'
                        ? 'เชื่อมต่อ Google เพื่อซิงก์สด'
                        : 'Sign in with Google for live sync'}
                    </span>
                  </button>
                )}
                <span className="font-mono text-xs text-[#424B57] tabular-nums whitespace-nowrap pl-1">
                  {lang === 'th'
                    ? `${filtered.length} / ${applicants.length}`
                    : `${filtered.length} / ${applicants.length}`}
                </span>
              </div>
            </div>

            {guideOpen && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 px-4 py-3.5 bg-white border-t border-[#C3CBD6]">
                <div className="flex flex-col gap-1">
                  <p className="font-label text-xs font-semibold text-[#00468B]">
                    {lang === 'th' ? '01. เชื่อมต่อบัญชี Google (ทำครั้งเดียว)' : '01. Connect Google (once)'}
                  </p>
                  <p className="font-body text-xs text-[#424B57] leading-relaxed">
                    {lang === 'th'
                      ? 'กดปุ่ม "เชื่อมต่อ Google เพื่อซิงก์สด" มุมขวา เพื่อให้ระบบบันทึกและอัปเดตลิงก์กลางได้อัตโนมัติ'
                      : 'Click "Sign in with Google" on the right so live links can sync to the shared database.'}
                  </p>
                </div>
                <div className="flex flex-col gap-1">
                  <p className="font-label text-xs font-semibold text-[#00468B]">
                    {lang === 'th' ? '02. สร้างลิงก์ส่งให้ผู้สมัครหรือหัวหน้างาน' : '02. Create & share the link'}
                  </p>
                  <p className="font-body text-xs text-[#424B57] leading-relaxed">
                    {lang === 'th'
                      ? 'กดปุ่ม "แชร์ลิงก์" ในแถวของผู้สมัคร หรือปุ่ม "ลิงก์หัวหน้างาน" ด้านบนขวา แล้วคัดลอกลิงก์ส่งให้ผู้รับ (เมื่อเปิดใช้แล้วปุ่มจะเป็นสีเขียว "ลิงก์สด")'
                      : 'Click "Share Link" on a row or "Supervisor Link" at top right, then copy and send it (turns green when active).'}
                  </p>
                </div>
                <div className="flex flex-col gap-1">
                  <p className="font-label text-xs font-semibold text-[#00468B]">
                    {lang === 'th' ? '03. เปลี่ยนสถานะหรือโน้ตตรงในตาราง' : '03. Update right in the table'}
                  </p>
                  <p className="font-body text-xs text-[#424B57] leading-relaxed">
                    {lang === 'th'
                      ? 'คลิกเลือกสถานะใหม่ในช่อง "สถานะ" หรือคลิกช่อง "หมายเหตุ" เพื่อพิมพ์ข้อความแจ้งนัดหมาย ลิงก์เดิมจะอัปเดตทันทีโดยไม่ต้องส่งลิงก์ใหม่'
                      : 'Pick a new status in the Status column or click Notes to post a quick update. Existing links update instantly.'}
                  </p>
                </div>
              </div>
            )}
          </div>

      {/* Search, Filter & Sort Toolbar */}
      <section
        aria-label={lang === 'th' ? 'ค้นหาและกรองผู้สมัคร' : 'Filter and search applicants'}
        className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-white border border-[#C3CBD6] rounded-xl p-4"
      >
        <div className="md:col-span-5 relative">
          <label htmlFor="search-input" className="sr-only">
            {t.recSearchPlaceholder}
          </label>
          <Search
            className="w-4 h-4 text-[#424B57] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="search-input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.recSearchPlaceholder}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22] focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
          />
        </div>
        <div className="md:col-span-4">
          <label htmlFor="status-filter" className="sr-only">
            {t.recAllStatuses}
          </label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ApplicantStatus)}
            className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22] focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
          >
            <option value="ALL">{t.recAllStatuses}</option>
            {APPLICANT_STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {APPLICANT_STATUS_LABELS[st][lang]}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <label htmlFor="sort-select" className="sr-only">
            Sort records
          </label>
          <select
            id="sort-select"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22] focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
          >
            <option value="updated-desc">{t.recSortUpdatedDesc}</option>
            <option value="updated-asc">{t.recSortUpdatedAsc}</option>
            <option value="applied-desc">{t.recSortAppliedDesc}</option>
            <option value="applied-asc">{t.recSortAppliedAsc}</option>
          </select>
        </div>
      </section>

      {/* Recruitment Table */}
      <section
        aria-label={lang === 'th' ? 'ตารางสถานะผู้สมัครงาน' : 'Applicants table'}
        className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden"
      >
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center flex flex-col items-center gap-3">
            <p className="font-title font-semibold text-base text-[#161B22]">
              {t.recEmptyTitle}
            </p>
            <p className="font-body text-xs text-[#424B57]">{t.recEmptySub}</p>
            {(search || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                }}
                className="px-4 py-2 rounded-lg border border-[#C3CBD6] bg-[#EFF3F8] font-label text-xs font-medium text-[#00468B] hover:bg-[#E8EDF4]"
              >
                {t.libReset}
              </button>
            )}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1180px]">
              <thead className="bg-[#EFF3F8] border-b border-[#C3CBD6]">
                <tr>
                  <th scope="col" className="px-4 py-3 text-[#424B57] w-12">
                    <span className="font-label text-xs font-medium">{t.recColNo}</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.recColName}</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.recColNick}</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.recColPos}</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.recColStatus}</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.recColPhone}</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.recColEmail}</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.recColNotes}</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.recColUpdated}</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-right text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.recColActions}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3CBD6]">
                {filtered.map((a, idx) => {
                  const isSyncingRow = Boolean(syncingApplicantIds[a.id]);
                  const isEditingNote = inlineNoteId === a.id;
                  const noteText = pickLocalized(lang, a.notes, a.notesTh, '');
                  const hasLiveShare = Boolean(applicantShares[a.id]?.active);
                  const rowName = pickLocalized(lang, a.fullName, a.fullNameTh);

                  return (
                    <tr
                      key={a.id}
                      className="hover:bg-[#F7F9FC] transition-colors duration-150"
                    >
                      <td className="px-4 py-3 tabular-nums">
                        <span className="font-mono text-[13px] text-[#424B57]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-body text-sm font-medium text-[#161B22]">
                          {rowName}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-body text-sm text-[#424B57]">
                          {pickLocalized(lang, a.nickname, a.nicknameTh)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-body text-sm text-[#161B22]">
                          {pickLocalized(lang, a.position, a.positionTh)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="relative inline-flex items-center">
                          <select
                            aria-label={`${
                              lang === 'th' ? 'เปลี่ยนสถานะของ' : 'Change status for'
                            } ${rowName}`}
                            value={a.status}
                            disabled={isSyncingRow}
                            onChange={(e) =>
                              void handleInlineStatusChange(a, e.target.value as ApplicantStatus)
                            }
                            title={
                              lang === 'th'
                                ? 'คลิกเพื่อเปลี่ยนสถานะทันที'
                                : 'Click to change status'
                            }
                            className={`appearance-none pl-3 pr-7 py-1.5 rounded-lg font-label text-xs font-medium cursor-pointer border border-black/10 hover:border-[#00468B]/40 focus:outline-none focus:ring-2 focus:ring-[#00468B]/40 transition-colors whitespace-nowrap disabled:opacity-70 ${getStatusClasses(
                              a.status
                            )}`}
                          >
                            {APPLICANT_STATUS_ORDER.map((st) => (
                              <option
                                key={st}
                                value={st}
                                className="bg-white text-[#161B22] font-normal"
                              >
                                {APPLICANT_STATUS_LABELS[st][lang]}
                              </option>
                            ))}
                          </select>
                          {isSyncingRow ? (
                            <Loader2
                              className="w-3.5 h-3.5 absolute right-2 pointer-events-none animate-spin text-[#00468B]"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              className="w-3.5 h-3.5 absolute right-2 pointer-events-none opacity-70"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <span className="font-mono text-[13px] text-[#424B57] whitespace-nowrap">
                          {a.phone}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-body text-xs text-[#424B57]">{a.email}</span>
                      </td>
                      <td className="px-4 py-3 min-w-[180px] max-w-[240px]">
                        {isEditingNote ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              autoFocus
                              value={inlineNoteDraft}
                              onChange={(e) => setInlineNoteDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSaveInlineNote(a);
                                } else if (e.key === 'Escape') {
                                  cancelInlineNoteEdit();
                                }
                              }}
                              placeholder={
                                lang === 'th' ? 'พิมพ์ข้อความแจ้งเตือน...' : 'Add quick note...'
                              }
                              aria-label={`${lang === 'th' ? 'หมายเหตุสำหรับ' : 'Note for'} ${rowName}`}
                              className="w-full min-w-0 px-2 py-1 rounded-md border border-[#00468B] bg-white text-xs text-[#161B22] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveInlineNote(a)}
                              title={lang === 'th' ? 'บันทึก' : 'Save'}
                              aria-label={lang === 'th' ? 'บันทึกหมายเหตุ' : 'Save note'}
                              className="inline-flex items-center justify-center w-6 h-6 rounded bg-[#00468B] text-white hover:bg-[#00356B] shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelInlineNoteEdit}
                              title={lang === 'th' ? 'ยกเลิก' : 'Cancel'}
                              aria-label={lang === 'th' ? 'ยกเลิก' : 'Cancel'}
                              className="inline-flex items-center justify-center w-6 h-6 rounded border border-[#C3CBD6] text-[#424B57] hover:bg-[#EFF3F8] shrink-0"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startInlineNoteEdit(a)}
                            title={
                              lang === 'th'
                                ? 'คลิกเพื่อเพิ่มหรือแก้ไขหมายเหตุ'
                                : 'Click to edit note'
                            }
                            className="group inline-flex items-start gap-1.5 text-left w-full rounded px-1.5 py-1 -mx-1.5 hover:bg-[#E8EDF4] transition-colors"
                          >
                            <span
                              className={`font-body text-xs flex-1 ${
                                noteText ? 'text-[#424B57]' : 'text-[#8492A6]'
                              }`}
                            >
                              {noteText || (lang === 'th' ? 'คลิกเพิ่มหมายเหตุ...' : 'Add note...')}
                            </span>
                            <Pencil
                              className="w-3 h-3 text-[#00468B] opacity-0 group-hover:opacity-100 shrink-0 mt-0.5 transition-opacity"
                              aria-hidden="true"
                            />
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <span className="font-mono text-[13px] text-[#424B57] whitespace-nowrap">
                          {formatDateDisplay(a.lastUpdated, lang)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenApplicantShare(a)}
                            title={
                              hasLiveShare
                                ? lang === 'th'
                                  ? 'ลิงก์เรียลไทม์เปิดใช้งานอยู่ คลิกเพื่อคัดลอกหรือจัดการ'
                                  : 'Live link active — click to copy or manage'
                                : lang === 'th'
                                ? 'สร้างลิงก์ติดตามสถานะสำหรับผู้สมัคร'
                                : 'Generate applicant status link'
                            }
                            aria-label={`${
                              lang === 'th' ? 'แชร์ลิงก์สำหรับ' : 'Share link for'
                            } ${rowName}`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-label text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                              hasLiveShare
                                ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D] hover:bg-[#BBF7D0]'
                                : 'bg-white border-[#C3CBD6] text-[#00468B] hover:bg-[#E0EEFF]'
                            }`}
                          >
                            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {hasLiveShare
                                ? lang === 'th'
                                  ? 'ลิงก์สด'
                                  : 'Live'
                                : lang === 'th'
                                ? 'แชร์ลิงก์'
                                : 'Share'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal(a)}
                            title={
                              lang === 'th'
                                ? 'แก้ไขชื่อ ตำแหน่ง เบอร์โทร และอีเมล'
                                : 'Edit full applicant details'
                            }
                            aria-label={`${t.edit} ${rowName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#C3CBD6] bg-white font-label text-xs font-medium text-[#161B22] hover:bg-[#EFF3F8] transition-colors whitespace-nowrap shrink-0"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#00468B]" aria-hidden="true" />
                            <span>{t.edit}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(a)}
                            title={t.delete}
                            aria-label={`${t.delete} ${rowName}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#BA1A1A] hover:bg-[#FFDAD6] transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      ) : (
        <>
          {/* Tab 2: Training Period & Position Vacancy Schedule */}
          <section
            aria-label={
              lang === 'th'
                ? 'สรุปสถานะตำแหน่งฝึกงานว่าง'
                : 'Training position availability summary'
            }
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
          >
            <article className="bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-xs font-medium text-[#424B57]">
                  {lang === 'th' ? 'ตำแหน่งว่างพร้อมรับทันที' : 'Vacant Now'}
                </span>
                <CheckCircle2 className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
              </div>
              <p className="font-headline text-[30px] leading-9 text-[#14532D] tabular-nums">
                {availabilityStats.vacantNow}{' '}
                <span className="font-body text-sm text-[#424B57]">
                  {lang === 'th' ? 'ตำแหน่ง' : 'roles'}
                </span>
              </p>
            </article>

            <article className="bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-xs font-medium text-[#424B57]">
                  {lang === 'th' ? 'กำลังจะว่างภายใน 30 วัน' : 'Opening Within 30 Days'}
                </span>
                <Clock className="w-4 h-4 text-[#78350F]" aria-hidden="true" />
              </div>
              <p className="font-headline text-[30px] leading-9 text-[#78350F] tabular-nums">
                {availabilityStats.openingSoon}{' '}
                <span className="font-body text-sm text-[#424B57]">
                  {lang === 'th' ? 'ตำแหน่ง' : 'roles'}
                </span>
              </p>
            </article>

            <article className="bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-xs font-medium text-[#424B57]">
                  {lang === 'th' ? 'กำลังฝึกงานอยู่' : 'Currently Training'}
                </span>
                <Users className="w-4 h-4 text-[#00468B]" aria-hidden="true" />
              </div>
              <p className="font-headline text-[30px] leading-9 text-[#00468B] tabular-nums">
                {availabilityStats.occupied}{' '}
                <span className="font-body text-sm text-[#424B57]">
                  {lang === 'th' ? 'ตำแหน่ง' : 'roles'}
                </span>
              </p>
            </article>

            <article className="bg-white border border-[#C3CBD6] rounded-xl p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-xs font-medium text-[#424B57]">
                  {lang === 'th' ? 'ตำแหน่งที่ติดตามทั้งหมด' : 'Tracked Positions'}
                </span>
                <CalendarClock className="w-4 h-4 text-[#424B57]" aria-hidden="true" />
              </div>
              <p className="font-headline text-[30px] leading-9 text-[#161B22] tabular-nums">
                {availabilityStats.total}{' '}
                <span className="font-body text-sm text-[#424B57]">
                  {lang === 'th' ? 'ตำแหน่ง' : 'roles'}
                </span>
              </p>
            </article>
          </section>

          {/* Filter Toolbar */}
          <section className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-white border border-[#C3CBD6] rounded-xl p-4">
            <div className="md:col-span-5 relative">
              <Search
                className="w-4 h-4 text-[#424B57] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={availSearch}
                onChange={(e) => setAvailSearch(e.target.value)}
                placeholder={
                  lang === 'th'
                    ? 'ค้นหาตำแหน่ง, แผนก หรือชื่อผู้ฝึกงาน...'
                    : 'Search position, department, or trainee...'
                }
                aria-label={lang === 'th' ? 'ค้นหาตำแหน่งฝึกงาน' : 'Search training positions'}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22] focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={availFilter}
                onChange={(e) => setAvailFilter(e.target.value as AvailabilityFilter)}
                aria-label={lang === 'th' ? 'กรองสถานะความว่าง' : 'Filter availability'}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
              >
                <option value="ALL">
                  {lang === 'th' ? 'ทุกสถานะความว่าง' : 'All Availability Statuses'}
                </option>
                <option value="vacant-now">
                  {lang === 'th' ? 'ว่างพร้อมรับทันที' : 'Vacant Now'}
                </option>
                <option value="opening-soon">
                  {lang === 'th' ? 'กำลังจะว่าง (ภายใน 30 วัน)' : 'Opening Within 30 Days'}
                </option>
                <option value="occupied">
                  {lang === 'th' ? 'กำลังฝึกงานอยู่ (ยังไม่ว่าง)' : 'Currently Occupied'}
                </option>
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={availSort}
                onChange={(e) => setAvailSort(e.target.value as AvailabilitySort)}
                aria-label={lang === 'th' ? 'เรียงลำดับตำแหน่ง' : 'Sort positions'}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
              >
                <option value="vacant-asc">
                  {lang === 'th' ? 'เรียง: ว่างเร็วที่สุดก่อน' : 'Sort: Earliest Vacant First'}
                </option>
                <option value="position-asc">
                  {lang === 'th' ? 'เรียง: ตามชื่อตำแหน่ง' : 'Sort: Position Name'}
                </option>
              </select>
            </div>
          </section>

          {/* Training Period & Vacancy Table */}
          <section
            aria-label={
              lang === 'th'
                ? 'ตารางสถานะระยะเวลาฝึกและวันที่ตำแหน่งว่าง'
                : 'Training Period & Vacancy Schedule'
            }
            className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden"
          >
            {filteredPositions.length === 0 ? (
              <div className="py-12 px-6 text-center flex flex-col items-center gap-3">
                <p className="font-title font-semibold text-base text-[#161B22]">
                  {lang === 'th'
                    ? 'ไม่พบตำแหน่งฝึกงานที่ตรงกับตัวกรอง'
                    : 'No training positions match your filter'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAvailSearch('');
                    setAvailFilter('ALL');
                  }}
                  className="px-4 py-2 rounded-lg border border-[#C3CBD6] bg-[#EFF3F8] font-label text-xs font-medium text-[#00468B]"
                >
                  {t.libReset}
                </button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[1040px]">
                  <thead className="bg-[#EFF3F8] border-b border-[#C3CBD6]">
                    <tr>
                      <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                        {lang === 'th' ? 'ตำแหน่ง / แผนก' : 'Position / Department'}
                      </th>
                      <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                        {lang === 'th' ? 'ผู้ฝึกงานปัจจุบัน' : 'Current Trainee'}
                      </th>
                      <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57] w-60">
                        {lang === 'th' ? 'ระยะเวลาฝึกงาน & ความคืบหน้า' : 'Training Period & Progress'}
                      </th>
                      <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                        {lang === 'th' ? 'ว่างตั้งแต่วันไหน' : 'Vacant From'}
                      </th>
                      <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                        {lang === 'th' ? 'สถานะ & อัตราว่าง' : 'Status & Seats'}
                      </th>
                      <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57] text-right">
                        {t.recColActions}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#C3CBD6]">
                    {filteredPositions.map((pos) => {
                      const info = getPositionAvailabilityInfo(pos, todayIso);
                      const posTitle = pickLocalized(lang, pos.position, pos.positionTh);
                      const traineeName = pickLocalized(
                        lang,
                        pos.currentTrainee,
                        pos.currentTraineeTh,
                        ''
                      );
                      return (
                        <tr key={pos.id} className="hover:bg-[#EFF3F8] transition-colors">
                          <td className="px-4 py-3.5">
                            <p className="font-body text-sm font-medium text-[#161B22]">
                              {posTitle}
                            </p>
                            <p className="font-body text-xs text-[#424B57]">
                              {pickLocalized(lang, pos.department, pos.departmentTh)} ·{' '}
                              {lang === 'th' ? 'หัวหน้างาน: ' : 'Sup: '}
                              {pickLocalized(lang, pos.supervisor, pos.supervisorTh)}
                            </p>
                          </td>

                          <td className="px-4 py-3.5">
                            {traineeName ? (
                              <span className="font-body text-sm text-[#161B22]">
                                {traineeName}
                              </span>
                            ) : (
                              <span className="font-body text-xs font-medium text-[#14532D]">
                                {lang === 'th' ? '— ยังไม่มีผู้ฝึกงาน —' : '— Open Slot —'}
                              </span>
                            )}
                            {(pos.notes || pos.notesTh) && (
                              <p className="font-body text-[11px] text-[#424B57] max-w-[220px] truncate">
                                {pickLocalized(lang, pos.notes, pos.notesTh, '')}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            {pos.startDate && pos.endDate ? (
                              <div className="flex flex-col gap-1.5">
                                <span className="font-mono text-xs text-[#161B22] tabular-nums whitespace-nowrap">
                                  {formatDateDisplay(pos.startDate, lang)} –{' '}
                                  {formatDateDisplay(pos.endDate, lang)}
                                </span>
                                <div className="w-full h-1.5 rounded-full bg-[#E8EDF4] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      info.category === 'opening-soon'
                                        ? 'bg-[#D97706]'
                                        : 'bg-[#00468B]'
                                    }`}
                                    style={{ width: `${info.progressPct}%` }}
                                  />
                                </div>
                                <span className="font-body text-[11px] text-[#424B57]">
                                  {formatTrainingDuration(pos.startDate, pos.endDate, lang)} ·{' '}
                                  {info.progressPct}%
                                </span>
                              </div>
                            ) : (
                              <span className="font-body text-xs text-[#14532D]">
                                {lang === 'th'
                                  ? 'พร้อมเริ่มฝึกงานได้ทันที'
                                  : 'Ready for immediate start'}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 tabular-nums">
                            <p
                              className={`font-mono text-sm font-semibold whitespace-nowrap ${
                                info.category === 'vacant-now'
                                  ? 'text-[#14532D]'
                                  : info.category === 'opening-soon'
                                  ? 'text-[#78350F]'
                                  : 'text-[#00468B]'
                              }`}
                            >
                              {formatDateDisplay(pos.availableFrom, lang)}
                            </p>
                            <p className="font-body text-[11px] text-[#424B57]">
                              {info.daysUntilVacant === 0
                                ? lang === 'th'
                                  ? 'ว่างแล้ววันนี้'
                                  : 'Vacant today'
                                : lang === 'th'
                                ? `ว่างในอีก ${info.daysUntilVacant} วัน`
                                : `Opens in ${info.daysUntilVacant} days`}
                            </p>
                          </td>

                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-label text-[11px] font-medium whitespace-nowrap ${
                                info.category === 'vacant-now'
                                  ? 'bg-[#DCFCE7] text-[#14532D]'
                                  : info.category === 'opening-soon'
                                  ? 'bg-[#FEF3C7] text-[#78350F]'
                                  : 'bg-[#E0EEFF] text-[#00468B]'
                              }`}
                            >
                              {info.category === 'vacant-now'
                                ? lang === 'th'
                                  ? `ว่างพร้อมรับ (${pos.openSlots}/${pos.totalSlots})`
                                  : `Vacant Now (${pos.openSlots}/${pos.totalSlots})`
                                : info.category === 'opening-soon'
                                ? lang === 'th'
                                  ? `ใกล้ครบกำหนด (${pos.openSlots}/${pos.totalSlots})`
                                  : `Opening Soon (${pos.openSlots}/${pos.totalSlots})`
                                : lang === 'th'
                                ? `กำลังฝึกอยู่ (${pos.openSlots}/${pos.totalSlots})`
                                : `Occupied (${pos.openSlots}/${pos.totalSlots})`}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            {traineeName && (
                              <button
                                type="button"
                                onClick={() => handleMarkVacantNow(pos)}
                                title={
                                  lang === 'th'
                                    ? 'ปรับสถานะเป็นว่างวันนี้'
                                    : 'Mark vacant immediately'
                                }
                                aria-label={`${
                                  lang === 'th' ? 'ปรับเป็นว่างวันนี้' : 'Mark vacant'
                                } ${posTitle}`}
                                className="inline-flex items-center justify-center w-8 h-8 rounded text-[#14532D] hover:bg-[#DCFCE7] transition-colors"
                              >
                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenSupervisorShare(posTitle)}
                              title={
                                lang === 'th'
                                  ? 'สร้างลิงก์ตำแหน่งนี้ให้หัวหน้างาน'
                                  : 'Share supervisor link for this role'
                              }
                              aria-label={`${
                                lang === 'th' ? 'แชร์ลิงก์ตำแหน่ง' : 'Share link for'
                              } ${posTitle}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded text-[#00468B] hover:bg-[#E0EEFF] transition-colors"
                            >
                              <Link2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openPosModal(pos)}
                              aria-label={`${t.edit} ${posTitle}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded text-[#00468B] hover:bg-[#E8EDF4] transition-colors"
                            >
                              <Pencil className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletePosTarget(pos)}
                              aria-label={`${t.delete} ${posTitle}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded text-[#BA1A1A] hover:bg-[#FFDAD6] transition-colors"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Add / Edit Applicant Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId !== null ? t.recModalEdit : t.recModalAdd}
        subtitle={t.recModalHint}
      >
        <form onSubmit={handleSave}>
          <div className="px-6 py-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="field-fullname"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {t.recColName} *
              </label>
              <input
                id="field-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={lang === 'th' ? 'เช่น นาย ณัฐวัฒน์ ชัยพร' : 'e.g. Nattawat Chaiyaporn'}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
              />
            </div>

            <div>
              <label
                htmlFor="field-nickname"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {t.recColNick} *
              </label>
              <input
                id="field-nickname"
                type="text"
                required
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder={lang === 'th' ? 'เช่น อเล็กซ์' : 'e.g. Alex'}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
              />
            </div>

            <div>
              <label
                htmlFor="field-position"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {t.recColPos} *
              </label>
              <input
                id="field-position"
                type="text"
                required
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder={lang === 'th' ? 'เช่น นักวิเคราะห์การเงิน' : 'e.g. Finance Analyst'}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
              />
            </div>

            <div>
              <label
                htmlFor="field-status"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {t.recColStatus} *
              </label>
              <select
                id="field-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicantStatus)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
              >
                {APPLICANT_STATUS_ORDER.map((st) => (
                  <option key={st} value={st}>
                    {APPLICANT_STATUS_LABELS[st][lang]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="field-phone"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {t.recColPhone} *
              </label>
              <input
                id="field-phone"
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="081-234-5678"
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="field-email"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {t.recColEmail} *
              </label>
              <input
                id="field-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="applicant@example.org"
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="field-notes"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {t.recColNotes}
              </label>
              <textarea
                id="field-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  lang === 'th'
                    ? 'บันทึกการนัดหมายหรือข้อมูลที่ต้องติดตาม...'
                    : 'Coordination notes, interview availability, or follow-up reminders...'
                }
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm focus:border-[#00468B] focus:outline-none focus:ring-1 focus:ring-[#00468B]"
              />
            </div>
          </div>

          <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-sm font-label font-medium text-[#161B22] hover:bg-[#E8EDF4]"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#00468B] text-white text-sm font-label font-medium hover:bg-[#00356B]"
            >
              {t.recSaveBtn}
            </button>
          </footer>
        </form>
      </Modal>

      {/* Excel Raw Data Import Modal */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        kicker={lang === 'th' ? 'นำเข้าข้อมูลดิบจาก Excel' : 'Excel Raw Data Import'}
        title={
          lang === 'th'
            ? 'นำเข้ารายชื่อผู้สมัครงานจากไฟล์ Excel (.xlsx / .xls / .csv)'
            : 'Import Applicants from Excel (.xlsx / .xls / .csv)'
        }
        subtitle={
          lang === 'th'
            ? 'อัปโหลดไฟล์รายชื่อผู้สมัคร จับคู่คอลัมน์ และตรวจสอบตัวอย่างก่อนบันทึกลงตารางติดตามสถานะ'
            : 'Upload a spreadsheet of candidates, map columns, and preview rows before importing into the tracker.'
        }
        maxWidthClass="max-w-4xl"
      >
        <div className="px-6 py-5 flex flex-col gap-5">
          {/* Upload + Template Download Row */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#EFF3F8] border border-dashed border-[#00468B]/40">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#DCFCE7] text-[#14532D] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-title font-semibold text-sm text-[#161B22]">
                  {parsedWorkbook
                    ? `${parsedWorkbook.fileName} (${activeSheetData.rows.length} ${
                        lang === 'th' ? 'แถวข้อมูล' : 'rows'
                      })`
                    : lang === 'th'
                    ? 'เลือกไฟล์ Excel รายชื่อผู้สมัครที่ต้องการนำเข้า'
                    : 'Choose an Excel file of candidates to import'}
                </p>
                <p className="font-body text-xs text-[#424B57]">
                  {lang === 'th'
                    ? 'รองรับไฟล์ .xlsx, .xls และ .csv (หรือดาวน์โหลดไฟล์ตัวอย่างเพื่อดูรูปแบบคอลัมน์)'
                    : 'Supports .xlsx, .xls, and .csv (or download the sample template below)'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  downloadApplicantsTemplateExcel(lang);
                  showToast(
                    lang === 'th'
                      ? 'ดาวน์โหลดไฟล์เทมเพลตผู้สมัคร (.xlsx) เรียบร้อยแล้ว'
                      : 'Downloaded applicant Excel template.'
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#C3CBD6] text-[#161B22] font-label text-xs font-medium hover:bg-[#E8EDF4] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#00468B]" aria-hidden="true" />
                <span>
                  {lang === 'th' ? 'ดาวน์โหลดไฟล์ตัวอย่าง (.xlsx)' : 'Download Template (.xlsx)'}
                </span>
              </button>

              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00468B] text-white font-label text-xs font-medium hover:bg-[#00356B] cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'th' ? 'เลือกไฟล์ Excel' : 'Choose File'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    void handleExcelFileSelected(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {importError && (
            <div className="p-3 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] font-body text-xs">
              {importError}
            </div>
          )}

          {parsedWorkbook && (
            <>
              {/* Worksheet & Strategy */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                    {lang === 'th' ? 'เลือกชีท (Sheet)' : 'Worksheet'}
                  </label>
                  <select
                    value={importSheet}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                  >
                    {parsedWorkbook.sheetNames.map((s) => (
                      <option key={s} value={s}>
                        {s} ({parsedWorkbook.sheets[s]?.rows.length || 0})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-label text-xs font-medium text-[#161B22] mb-1">
                    {lang === 'th' ? 'รูปแบบการนำเข้า' : 'Import Mode'}
                  </label>
                  <select
                    value={importStrategy}
                    onChange={(e) => setImportStrategy(e.target.value as 'append' | 'replace')}
                    className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                  >
                    <option value="append">
                      {lang === 'th'
                        ? 'เพิ่มต่อจากรายชื่อผู้สมัครเดิม'
                        : 'Append to existing applicants'}
                    </option>
                    <option value="replace">
                      {lang === 'th'
                        ? 'แทนที่รายชื่อทั้งหมดในตารางปัจจุบัน'
                        : 'Replace all current applicants'}
                    </option>
                  </select>
                </div>
              </div>

              {/* Column Mapping Grid */}
              <div className="border border-[#C3CBD6] rounded-xl p-4 flex flex-col gap-3">
                <p className="font-title font-semibold text-xs text-[#161B22]">
                  {lang === 'th'
                    ? 'จับคู่คอลัมน์จากไฟล์ Excel (ระบบจับคู่ให้อัตโนมัติ สามารถปรับแก้ได้)'
                    : 'Map Excel Columns (Auto-detected — adjust if needed)'}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      {t.recColName} *
                    </label>
                    <select
                      value={colMap.fullName}
                      onChange={(e) => setColMap((p) => ({ ...p, fullName: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                    >
                      <option value="">{lang === 'th' ? '— เลือก —' : '— Select —'}</option>
                      {activeSheetData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      {t.recColNick}
                    </label>
                    <select
                      value={colMap.nickname}
                      onChange={(e) => setColMap((p) => ({ ...p, nickname: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                    >
                      <option value="">{lang === 'th' ? '— ไม่ระบุ —' : '— Optional —'}</option>
                      {activeSheetData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      {t.recColPos}
                    </label>
                    <select
                      value={colMap.position}
                      onChange={(e) => setColMap((p) => ({ ...p, position: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                    >
                      <option value="">{lang === 'th' ? '— ไม่ระบุ —' : '— Optional —'}</option>
                      {activeSheetData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      {t.recColStatus}
                    </label>
                    <select
                      value={colMap.status}
                      onChange={(e) => setColMap((p) => ({ ...p, status: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                    >
                      <option value="">
                        {lang === 'th' ? '— ได้รับใบสมัคร —' : '— Default Received —'}
                      </option>
                      {activeSheetData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      {t.recColPhone}
                    </label>
                    <select
                      value={colMap.phone}
                      onChange={(e) => setColMap((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                    >
                      <option value="">{lang === 'th' ? '— ไม่ระบุ —' : '— Optional —'}</option>
                      {activeSheetData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      {t.recColEmail}
                    </label>
                    <select
                      value={colMap.email}
                      onChange={(e) => setColMap((p) => ({ ...p, email: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                    >
                      <option value="">{lang === 'th' ? '— ไม่ระบุ —' : '— Optional —'}</option>
                      {activeSheetData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      {t.recColNotes}
                    </label>
                    <select
                      value={colMap.notes}
                      onChange={(e) => setColMap((p) => ({ ...p, notes: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                    >
                      <option value="">{lang === 'th' ? '— ไม่ระบุ —' : '— Optional —'}</option>
                      {activeSheetData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-[11px] text-[#424B57] mb-1">
                      {lang === 'th' ? 'วันที่สมัคร' : 'Applied Date'}
                    </label>
                    <select
                      value={colMap.appliedDate}
                      onChange={(e) => setColMap((p) => ({ ...p, appliedDate: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                    >
                      <option value="">{lang === 'th' ? '— ใช้วันนี้ —' : '— Today —'}</option>
                      {activeSheetData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Preview Table */}
              <div className="flex flex-col gap-2">
                <p className="font-title font-semibold text-xs text-[#161B22]">
                  {lang === 'th'
                    ? `ตัวอย่างข้อมูลผู้สมัครก่อนนำเข้า (${importedPreviewApplicants.length} รายการ)`
                    : `Import Preview (${importedPreviewApplicants.length} candidates)`}
                </p>

                <div className="border border-[#C3CBD6] rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                  {importedPreviewApplicants.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#424B57]">
                      {lang === 'th'
                        ? 'กรุณาเลือกคอลัมน์ "ชื่อ-นามสกุลผู้สมัคร" เพื่อดูตัวอย่างข้อมูล'
                        : 'Select the Full Name column to preview imported candidates.'}
                    </p>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-[#EFF3F8] border-b border-[#C3CBD6] sticky top-0">
                        <tr>
                          <th className="px-3 py-2 font-label text-[11px] text-[#424B57]">
                            {t.recColName}
                          </th>
                          <th className="px-3 py-2 font-label text-[11px] text-[#424B57]">
                            {t.recColNick}
                          </th>
                          <th className="px-3 py-2 font-label text-[11px] text-[#424B57]">
                            {t.recColPos}
                          </th>
                          <th className="px-3 py-2 font-label text-[11px] text-[#424B57]">
                            {t.recColStatus}
                          </th>
                          <th className="px-3 py-2 font-label text-[11px] text-[#424B57]">
                            {t.recColPhone}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#C3CBD6] text-xs">
                        {importedPreviewApplicants.slice(0, 20).map((cand) => (
                          <tr key={cand.id}>
                            <td className="px-3 py-2 font-medium text-[#161B22]">
                              {cand.fullName}
                            </td>
                            <td className="px-3 py-2 text-[#424B57]">{cand.nickname}</td>
                            <td className="px-3 py-2 text-[#161B22]">{cand.position}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[10px] font-medium ${getStatusClasses(
                                  cand.status
                                )}`}
                              >
                                {APPLICANT_STATUS_LABELS[cand.status][lang]}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono text-[#424B57]">{cand.phone}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
          <button
            type="button"
            onClick={() => setImportModalOpen(false)}
            className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] font-label text-sm font-medium text-[#161B22]"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={importedPreviewApplicants.length === 0}
            onClick={handleConfirmImport}
            className="px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-sm font-medium hover:bg-[#00356B] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {lang === 'th'
              ? `ยืนยันนำเข้า ${importedPreviewApplicants.length} รายการ`
              : `Import ${importedPreviewApplicants.length} Candidates`}
          </button>
        </footer>
      </Modal>

      {/* Shareable Portal Link Modal (Applicant or Supervisor) */}
      <Modal
        open={activeShareSnapshot !== null}
        onClose={() => setShareModalSnapshot(null)}
        kicker={
          activeShareSnapshot?.kind === 'applicant'
            ? lang === 'th'
              ? 'ลิงก์ติดตามผลสำหรับผู้สมัคร'
              : 'Shareable Applicant Link'
            : lang === 'th'
            ? 'ลิงก์ติดตามผลสำหรับหัวหน้างาน'
            : 'Shareable Supervisor Link'
        }
        title={
          activeShareSnapshot?.kind === 'applicant'
            ? lang === 'th'
              ? `ลิงก์ดูสถานะของ "${pickLocalized(
                  lang,
                  activeShareSnapshot.applicant.fullName,
                  activeShareSnapshot.applicant.fullNameTh
                )}"`
              : `Status Link for "${activeShareSnapshot.applicant.fullName}"`
            : lang === 'th'
            ? 'สร้างลิงก์ดูสถานะผู้สมัครและตำแหน่งว่างสำหรับหัวหน้างาน'
            : 'Supervisor Status & Training Vacancy Link'
        }
        subtitle={
          activeShareSnapshot?.kind === 'applicant'
            ? lang === 'th'
              ? 'ผู้สมัครสามารถเปิดลิงก์นี้เพื่อดูขั้นตอนความคืบหน้าและรายละเอียดนัดหมายของตนเองได้ทันที (ไม่เห็นข้อมูลผู้สมัครคนอื่น)'
              : 'Candidates can open this read-only link to check their personal pipeline progress without seeing other applicants.'
            : lang === 'th'
            ? 'หัวหน้างานสามารถเปิดลิงก์เพื่อดูสถานะผู้สมัครในความดูแล และตรวจสอบว่าตำแหน่งไหนจะว่างตั้งแต่วันไหน'
            : 'Supervisors can check candidate progress and inspect when each internship seat becomes vacant.'
        }
        maxWidthClass="max-w-xl"
      >
        <div className="px-6 py-5 flex flex-col gap-4">
          {activeShareSnapshot?.kind === 'supervisor' && (
            <div>
              <label
                htmlFor="share-supervisor-scope"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {lang === 'th'
                  ? 'เลือกขอบเขตตำแหน่งที่ต้องการแสดงในลิงก์'
                  : 'Position / Scope Filter'}
              </label>
              <select
                id="share-supervisor-scope"
                value={supervisorScope}
                onChange={(e) => setSupervisorScope(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm text-[#161B22]"
              >
                <option value="ALL">
                  {lang === 'th'
                    ? 'ทุกตำแหน่งและทุกแผนก (ภาพรวมทั้งหมด)'
                    : 'All Positions & Departments'}
                </option>
                {supervisorScopeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Real-Time Cloud Sync Control */}
          {!firebaseUser ? (
            <div className="p-4 rounded-xl bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-2.5">
              <p className="font-title font-semibold text-xs text-[#161B22]">
                {lang === 'th'
                  ? 'เปิดใช้งานลิงก์เรียลไทม์ (อัปเดตอัตโนมัติในลิงก์เดียว)'
                  : 'Enable Real-Time Live Link'}
              </p>
              <p className="font-body text-xs text-[#424B57] leading-relaxed">
                {lang === 'th'
                  ? 'เข้าสู่ระบบด้วยบัญชี Google ของฝ่าย HR เพื่อบันทึกลิงก์ลงฐานข้อมูลกลาง หลังจากนั้นเมื่อเปลี่ยนสถานะผู้สมัคร หน้าลิงก์ที่เปิดจากมือถือหรือเครื่องอื่นจะอัปเดตทันทีโดยไม่ต้องส่งใหม่'
                  : 'Sign in with Google to publish this link to the live database so recipients always see the latest status without needing a new link.'}
              </p>
              <div>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00468B] text-white hover:bg-[#00356B] text-xs font-label font-medium disabled:opacity-60"
                >
                  {authBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {lang === 'th'
                      ? 'เข้าสู่ระบบ Google (HR) เพื่อสร้างลิงก์เรียลไทม์'
                      : 'Sign in with Google to Create Live Link'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#C3CBD6] flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-label font-semibold text-[#161B22]">
                    {activeLiveDoc?.active
                      ? lang === 'th'
                        ? 'ลิงก์เรียลไทม์เปิดใช้งานอยู่'
                        : 'Real-Time Live Link Active'
                      : activeLiveDoc
                      ? lang === 'th'
                        ? 'ลิงก์เรียลไทม์ถูกปิดใช้งานชั่วคราว'
                        : 'Live Link Deactivated'
                      : lang === 'th'
                      ? 'ยังไม่ได้สร้างลิงก์เรียลไทม์สำหรับรายการนี้'
                      : 'Live link not published yet'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={liveSyncBusy}
                    onClick={() => void handlePublishOrSyncLiveShare()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00468B] text-white hover:bg-[#00356B] text-xs font-label font-medium disabled:opacity-60 whitespace-nowrap"
                  >
                    {liveSyncBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {activeLiveDoc?.active
                        ? lang === 'th'
                          ? 'ซิงก์สถานะล่าสุด'
                          : 'Sync Latest'
                        : lang === 'th'
                        ? 'สร้างลิงก์เรียลไทม์'
                        : 'Create Live Link'}
                    </span>
                  </button>
                  {activeLiveDoc && (
                    <button
                      type="button"
                      disabled={liveSyncBusy}
                      onClick={() => void handleToggleDeactivateLiveShare()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#C3CBD6] text-[#424B57] hover:bg-[#EFF3F8] text-xs font-label font-medium disabled:opacity-60 whitespace-nowrap"
                    >
                      <Link2Off className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {activeLiveDoc.active
                          ? lang === 'th'
                            ? 'ปิดลิงก์'
                            : 'Deactivate'
                          : lang === 'th'
                          ? 'เปิดใช้ใหม่'
                          : 'Reactivate'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
              <p className="font-body text-[11px] text-[#424B57]">
                {lang === 'th'
                  ? 'ลิงก์นี้ไม่เก็บเบอร์โทรศัพท์หรืออีเมลของผู้สมัคร (ตามมาตรฐาน PDPA) และเมื่อ HR แก้ไขสถานะในตาราง ลิงก์เดิมจะอัปเดตอัตโนมัติทันที'
                  : 'No phone or email is stored in the public share link (PDPA safe). Edits in the table auto-sync immediately.'}
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="generated-share-url"
              className="block font-label text-xs font-medium text-[#161B22] mb-1"
            >
              {activeLiveDoc?.active
                ? lang === 'th'
                  ? 'ลิงก์เรียลไทม์พร้อมแชร์ (URL สั้นถาวร)'
                  : 'Live Real-Time Link (Permanent URL)'
                : lang === 'th'
                ? 'ลิงก์สำรองแบบ Snapshot (เฉพาะสถานะ ณ ปัจจุบัน)'
                : 'Snapshot Link (Static Fallback)'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="generated-share-url"
                type="text"
                readOnly
                value={activeShareUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] font-mono text-xs text-[#161B22]"
              />
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#00468B] text-white font-label text-xs font-medium hover:bg-[#00356B] whitespace-nowrap shrink-0"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {copiedLink
                    ? lang === 'th'
                      ? 'คัดลอกแล้ว'
                      : 'Copied'
                    : lang === 'th'
                    ? 'คัดลอกลิงก์'
                    : 'Copy Link'}
                </span>
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#EFF3F8] border border-[#C3CBD6] text-xs text-[#424B57] flex flex-col gap-1">
            {activeShareSnapshot?.kind === 'applicant' ? (
              <p>
                {lang === 'th'
                  ? `สถานะปัจจุบันในลิงก์: ${
                      APPLICANT_STATUS_LABELS[activeShareSnapshot.applicant.status].th
                    }`
                  : `Current status in link: ${
                      APPLICANT_STATUS_LABELS[activeShareSnapshot.applicant.status].en
                    }`}
              </p>
            ) : (
              <p>
                {lang === 'th'
                  ? `ข้อมูลในลิงก์: ผู้สมัคร ${activeShareSnapshot?.applicants.length || 0} คน · ตำแหน่งฝึกงาน ${activeShareSnapshot?.positions.length || 0} ตำแหน่ง`
                  : `Included in link: ${activeShareSnapshot?.applicants.length || 0} candidates · ${activeShareSnapshot?.positions.length || 0} positions`}
              </p>
            )}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
          <button
            type="button"
            onClick={() => {
              if (!activeShareSnapshot) return;
              const snap = activeShareSnapshot;
              setShareModalSnapshot(null);
              openPortalPreview(snap);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-[#00468B] text-[#00468B] font-label text-xs font-medium hover:bg-[#E0EEFF] whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {lang === 'th' ? 'ดูตัวอย่างหน้าลิงก์นี้' : 'Preview Link View'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShareModalSnapshot(null)}
            className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] font-label text-sm font-medium text-[#161B22] hover:bg-[#E8EDF4]"
          >
            {t.close}
          </button>
        </footer>
      </Modal>

      {/* Add / Edit Training Period Position Modal */}
      <Modal
        open={posModalOpen}
        onClose={() => setPosModalOpen(false)}
        kicker={lang === 'th' ? 'ระยะเวลาฝึก & ตำแหน่งว่าง' : 'Training Period & Vacancy'}
        title={
          editingPosId !== null
            ? lang === 'th'
              ? 'แก้ไขระยะเวลาฝึกและวันที่ตำแหน่งว่าง'
              : 'Edit Training Period & Vacancy'
            : lang === 'th'
            ? 'เพิ่มตำแหน่งฝึกงานและกำหนดระยะเวลาฝึก'
            : 'Add Training Position & Schedule'
        }
        subtitle={
          lang === 'th'
            ? 'ระบุวันที่สิ้นสุดการฝึกของรุ่นปัจจุบัน ระบบจะคำนวณวันถัดไปเป็นวันที่ตำแหน่งว่างให้อัตโนมัติ'
            : 'Set current trainee end date to auto-calculate when the position becomes vacant.'
        }
      >
        <form onSubmit={handleSavePosition}>
          <div className="px-6 py-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="pos-name"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {lang === 'th' ? 'ชื่อตำแหน่งฝึกงาน *' : 'Position Title *'}
              </label>
              <input
                id="pos-name"
                type="text"
                required
                value={posName}
                onChange={(e) => setPosName(e.target.value)}
                placeholder={
                  lang === 'th'
                    ? 'เช่น นักศึกษาฝึกงาน HR (สรรหาบุคลากร)'
                    : 'e.g. Talent Acquisition Intern'
                }
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="pos-dept"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {lang === 'th' ? 'แผนก *' : 'Department *'}
              </label>
              <input
                id="pos-dept"
                type="text"
                required
                value={posDept}
                onChange={(e) => setPosDept(e.target.value)}
                placeholder={lang === 'th' ? 'เช่น ฝ่ายทรัพยากรบุคคล' : 'e.g. Human Resources'}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="pos-sup"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {lang === 'th' ? 'หัวหน้างานผู้ดูแล' : 'Supervisor'}
              </label>
              <input
                id="pos-sup"
                type="text"
                value={posSupervisor}
                onChange={(e) => setPosSupervisor(e.target.value)}
                placeholder={lang === 'th' ? 'เช่น คุณกัญญา ร.' : 'e.g. Khun Kanya R.'}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="pos-trainee"
                  className="font-label text-xs font-medium text-[#161B22]"
                >
                  {lang === 'th'
                    ? 'ผู้ฝึกงานปัจจุบัน (เว้นว่างหากไม่มีผู้ฝึกอยู่)'
                    : 'Current Trainee (leave blank if vacant)'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPosTrainee('');
                    setPosStartDate('');
                    setPosEndDate('');
                    setPosAvailableFrom(todayIso);
                    setPosOpenSlots(posTotalSlots || '1');
                  }}
                  className="font-label text-[11px] font-medium text-[#14532D] hover:underline"
                >
                  {lang === 'th' ? 'ตั้งเป็นว่างวันนี้เลย' : 'Set Vacant Today'}
                </button>
              </div>
              <input
                id="pos-trainee"
                type="text"
                value={posTrainee}
                onChange={(e) => setPosTrainee(e.target.value)}
                placeholder={
                  lang === 'th'
                    ? 'เช่น นางสาว พิมพ์พลอย ส. (หรือเว้นว่างถ้าตำแหน่งว่าง)'
                    : 'e.g. Pimploy S. (or leave blank)'
                }
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="pos-start"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {lang === 'th' ? 'วันที่เริ่มฝึก' : 'Training Start Date'}
              </label>
              <input
                id="pos-start"
                type="date"
                value={posStartDate}
                onChange={(e) => setPosStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="pos-end"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {lang === 'th' ? 'วันที่สิ้นสุดการฝึก' : 'Training End Date'}
              </label>
              <input
                id="pos-end"
                type="date"
                value={posEndDate}
                onChange={(e) => {
                  const nextEnd = e.target.value;
                  setPosEndDate(nextEnd);
                  if (nextEnd) {
                    setPosAvailableFrom(addDaysIso(nextEnd, 1));
                  }
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="pos-avail"
                className="block font-label text-xs font-medium text-[#00468B] mb-1"
              >
                {lang === 'th' ? 'ตำแหน่งว่างตั้งแต่วันที่ *' : 'Vacant From Date *'}
              </label>
              <input
                id="pos-avail"
                type="date"
                required
                value={posAvailableFrom}
                onChange={(e) => setPosAvailableFrom(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#00468B]/50 bg-[#F7F9FC] text-sm font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="pos-open"
                  className="block font-label text-xs font-medium text-[#161B22] mb-1"
                >
                  {lang === 'th' ? 'จำนวนที่ว่าง' : 'Open Seats'}
                </label>
                <input
                  id="pos-open"
                  type="number"
                  min="0"
                  value={posOpenSlots}
                  onChange={(e) => setPosOpenSlots(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="pos-total"
                  className="block font-label text-xs font-medium text-[#161B22] mb-1"
                >
                  {lang === 'th' ? 'อัตราทั้งหมด' : 'Total Seats'}
                </label>
                <input
                  id="pos-total"
                  type="number"
                  min="1"
                  value={posTotalSlots}
                  onChange={(e) => setPosTotalSlots(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="pos-notes"
                className="block font-label text-xs font-medium text-[#161B22] mb-1"
              >
                {lang === 'th' ? 'หมายเหตุเพิ่มเติม' : 'Notes'}
              </label>
              <textarea
                id="pos-notes"
                rows={2}
                value={posNotes}
                onChange={(e) => setPosNotes(e.target.value)}
                placeholder={
                  lang === 'th'
                    ? 'เช่น เปิดรับนักศึกษาสหกิจศึกษา 4 เดือน เริ่มฝึกปลายเดือน ธ.ค.'
                    : 'e.g. Seeking 4-month cooperative education trainee...'
                }
                className="w-full px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-sm"
              />
            </div>
          </div>

          <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
            <button
              type="button"
              onClick={() => setPosModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-sm font-label font-medium text-[#161B22]"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#00468B] text-white text-sm font-label font-medium hover:bg-[#00356B]"
            >
              {t.save}
            </button>
          </footer>
        </form>
      </Modal>

      {/* Delete Applicant Confirmation Alert Dialog */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t.recDeleteTitle}
        maxWidthClass="max-w-md"
        role="alertdialog"
      >
        <div className="px-6 py-5">
          <p className="font-body text-sm text-[#424B57]">
            {deleteTarget
              ? lang === 'th'
                ? `คุณแน่ใจหรือไม่ว่าต้องการลบรายชื่อ "${pickLocalized(
                    lang,
                    deleteTarget.fullName,
                    deleteTarget.fullNameTh
                  )}" ออกจากตารางติดตามผู้สมัคร?`
                : `Are you sure you want to permanently remove "${deleteTarget.fullName}" from the recruitment tracker?`
              : ''}
          </p>
        </div>
        <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-sm font-label font-medium text-[#161B22] hover:bg-[#E8EDF4]"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            className="px-4 py-2 rounded-lg bg-[#BA1A1A] text-white text-sm font-label font-medium hover:opacity-90"
          >
            {t.recDeleteConfirm}
          </button>
        </footer>
      </Modal>

      {/* Delete Training Position Confirmation */}
      <Modal
        open={deletePosTarget !== null}
        onClose={() => setDeletePosTarget(null)}
        title={lang === 'th' ? 'ยืนยันการลบตำแหน่งฝึกงาน?' : 'Remove training position?'}
        maxWidthClass="max-w-md"
        role="alertdialog"
      >
        <div className="px-6 py-5">
          <p className="font-body text-sm text-[#424B57]">
            {deletePosTarget
              ? lang === 'th'
                ? `ต้องการลบตำแหน่ง "${pickLocalized(
                    lang,
                    deletePosTarget.position,
                    deletePosTarget.positionTh
                  )}" ออกจากตารางระยะเวลาฝึกหรือไม่?`
                : `Remove "${deletePosTarget.position}" from the training availability schedule?`
              : ''}
          </p>
        </div>
        <footer className="flex items-center justify-end gap-3 px-6 py-4 bg-[#EFF3F8] border-t border-[#C3CBD6]">
          <button
            type="button"
            onClick={() => setDeletePosTarget(null)}
            className="px-4 py-2 rounded-lg bg-white border border-[#C3CBD6] text-sm font-label font-medium text-[#161B22]"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={confirmDeletePos}
            className="px-4 py-2 rounded-lg bg-[#BA1A1A] text-white text-sm font-label font-medium"
          >
            {t.delete}
          </button>
        </footer>
      </Modal>
    </div>
  );
};
