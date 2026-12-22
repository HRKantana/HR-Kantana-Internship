import React, { useMemo } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Calculator,
  Calendar,
  CheckSquare,
  FolderOutput,
  Hourglass,
  UserSearch,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  APPLICANT_STATUS_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  formatDateDisplay,
  pickLocalized,
} from '../i18n';
import { ApplicantStatus, TaskStatus } from '../types';

function getApplicantBadgeClass(status: ApplicantStatus): string {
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

function getTaskBadgeClass(status: TaskStatus): string {
  const map: Record<TaskStatus, string> = {
    Completed: 'bg-[#DCFCE7] text-[#14532D]',
    'In Progress': 'bg-[#E0EEFF] text-[#00468B]',
    Pending: 'bg-[#FEF3C7] text-[#78350F]',
    Overdue: 'bg-[#FEE2E2] text-[#7F1D1D]',
    'Not Started': 'bg-[#F3F4F6] text-[#374151]',
  };
  return map[status];
}

export const DashboardPage: React.FC = () => {
  const { lang, t, setPage, displayUserName, applicants, todos, handovers, references } = useApp();
  const greetingFirstName = displayUserName.trim().split(/\s+/)[0] || displayUserName;
  const welcomeTitle =
    lang === 'th' ? `ยินดีต้อนรับ, ${greetingFirstName}` : `Welcome back, ${greetingFirstName}`;

  const stats = useMemo(() => {
    const activeTotal = applicants.filter(
      (a) => a.status !== 'Not Selected' && a.status !== 'Withdrawn'
    ).length;
    const interview = applicants.filter((a) => a.status === 'Interview Scheduled').length;
    const awaiting = applicants.filter(
      (a) => a.status === 'Awaiting Job Confirmation'
    ).length;
    const confirmed = applicants.filter((a) => a.status === 'Confirmed Employment').length;
    const uniqueOpenRoles = new Set(
      applicants
        .filter((a) => a.status !== 'Not Selected' && a.status !== 'Withdrawn')
        .map((a) => a.position)
    ).size;

    return { activeTotal, interview, awaiting, confirmed, uniqueOpenRoles };
  }, [applicants]);

  const unreturnedFolders = useMemo(() => {
    const todayNow = new Date();
    const todayISO = `${todayNow.getFullYear()}-${String(todayNow.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(todayNow.getDate()).padStart(2, '0')}`;

    const list: {
      id: string;
      title: string;
      location: string;
      sentDate?: string;
      pickupDueDate?: string;
      isUrgent: boolean;
      isOverdue: boolean;
    }[] = [];

    todos.forEach((item) => {
      if (item.folder?.hasSentFolder && !item.folder.returned) {
        const due = item.folder.pickupDueDate || '';
        const isOverdue = Boolean(due && due < todayISO);
        const isUrgent = Boolean(due && due <= todayISO);
        list.push({
          id: `todo-${item.id}`,
          title: pickLocalized(lang, item.title, item.titleTh),
          location:
            pickLocalized(lang, item.folder.location || '', item.folder.locationTh) ||
            (lang === 'th' ? 'ไม่ระบุสถานที่' : 'Unspecified location'),
          sentDate: item.folder.sentDate,
          pickupDueDate: item.folder.pickupDueDate,
          isUrgent,
          isOverdue,
        });
      }
    });

    handovers.forEach((item) => {
      if (item.folder?.hasSentFolder && !item.folder.returned) {
        const due = item.folder.pickupDueDate || '';
        const isOverdue = Boolean(due && due < todayISO);
        const isUrgent = Boolean(due && due <= todayISO);
        list.push({
          id: `ho-${item.id}`,
          title: pickLocalized(lang, item.name, item.nameTh),
          location:
            pickLocalized(lang, item.folder.location || '', item.folder.locationTh) ||
            (lang === 'th' ? 'ไม่ระบุสถานที่' : 'Unspecified location'),
          sentDate: item.folder.sentDate,
          pickupDueDate: item.folder.pickupDueDate,
          isUrgent,
          isOverdue,
        });
      }
    });

    list.sort((a, b) => (a.pickupDueDate || '9999-99-99').localeCompare(b.pickupDueDate || '9999-99-99'));
    return list;
  }, [handovers, lang, todos]);

  const urgentItems = useMemo(() => {
    const items = todos
      .filter((item) => item.status !== 'Completed')
      .map((item) => {
        const hasPendingFolder = Boolean(item.folder?.hasSentFolder && !item.folder.returned);
        const folderLoc = hasPendingFolder
          ? pickLocalized(lang, item.folder?.location || '', item.folder?.locationTh)
          : '';
        const folderPickup =
          hasPendingFolder && item.folder?.pickupDueDate
            ? formatDateDisplay(item.folder.pickupDueDate, lang)
            : '';
        const baseMeta =
          lang === 'th'
            ? `ผู้รับผิดชอบ: ${pickLocalized(lang, item.owner, item.ownerTh)} · กำหนด ${formatDateDisplay(item.deadline, lang)}`
            : `Assigned to ${pickLocalized(lang, item.owner, item.ownerTh)} · Due ${formatDateDisplay(item.deadline, lang)}`;
        const folderMeta = hasPendingFolder
          ? lang === 'th'
            ? ` · แฟ้ม: ${folderLoc || 'ส่งออกแล้ว'}${folderPickup ? ` (รับออก ${folderPickup})` : ''}`
            : ` · Folder: ${folderLoc || 'Sent out'}${folderPickup ? ` (Pickup ${folderPickup})` : ''}`
          : '';

        return {
          id: `todo-${item.id}`,
          title: pickLocalized(lang, item.title, item.titleTh),
          meta: `${baseMeta}${folderMeta}`,
          badgeLabel:
            item.status === 'Overdue'
              ? TASK_STATUS_LABELS.Overdue[lang]
              : item.priority === 'High'
              ? TASK_PRIORITY_LABELS.High[lang]
              : TASK_STATUS_LABELS[item.status][lang],
          badgeClass:
            item.status === 'Overdue'
              ? 'bg-[#FEE2E2] text-[#7F1D1D]'
              : item.priority === 'High'
              ? 'bg-[#FEF3C7] text-[#78350F]'
              : getTaskBadgeClass(item.status),
          priorityRank:
            item.status === 'Overdue' ? 0 : item.priority === 'High' ? 1 : 2,
        };
      });
    items.sort((a, b) => a.priorityRank - b.priorityRank);
    return items.slice(0, 4);
  }, [lang, todos]);

  const recentRecords = useMemo(() => {
    const recApplicant = applicants.slice(0, 2).map((a) => ({
      id: `app-${a.id}`,
      name: `${pickLocalized(lang, a.fullName, a.fullNameTh)} (${pickLocalized(lang, a.nickname, a.nicknameTh)})`,
      module: t.modRecruitment,
      statusLabel: APPLICANT_STATUS_LABELS[a.status][lang],
      statusClass: getApplicantBadgeClass(a.status),
      updated: formatDateDisplay(a.lastUpdated, lang),
      targetPage: 'recruitment' as const,
    }));

    const recDoc = references[0]
      ? [
          {
            id: `doc-${references[0].id}`,
            name: pickLocalized(lang, references[0].name, references[0].nameTh),
            module: t.modDocuments,
            statusLabel: lang === 'th' ? 'เสร็จสมบูรณ์' : 'Completed',
            statusClass: 'bg-[#DCFCE7] text-[#14532D]',
            updated: pickLocalized(lang, references[0].updated, references[0].updatedTh),
            targetPage: 'documents' as const,
          },
        ]
      : [];

    const activeHo = handovers.find((h) => h.status !== 'Completed') || handovers[0];
    const recHo = activeHo
      ? [
          {
            id: `ho-${activeHo.id}`,
            name: pickLocalized(lang, activeHo.name, activeHo.nameTh),
            module: t.modHandover,
            statusLabel: TASK_STATUS_LABELS[activeHo.status][lang],
            statusClass:
              activeHo.status === 'Overdue'
                ? 'bg-[#FEE2E2] text-[#7F1D1D]'
                : activeHo.status === 'In Progress'
                ? 'bg-[#F3E8FF] text-[#581C87]'
                : getTaskBadgeClass(activeHo.status),
            updated: formatDateDisplay(activeHo.handoverDate, lang),
            targetPage: 'handover' as const,
          },
        ]
      : [];

    return [...recApplicant, ...recDoc, ...recHo];
  }, [applicants, handovers, lang, references, t.modDocuments, t.modHandover, t.modRecruitment]);

  return (
    <div className="flex flex-col gap-8">
      {/* Welcome Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#C3CBD6]">
        <div className="flex flex-col gap-2 max-w-2xl">
          <p className="font-mono text-[13px] font-medium text-[#9E005D] uppercase tracking-wider">
            {t.dashKicker}
          </p>
          <h1 className="font-headline text-[28px] md:text-[36px] leading-[1.2] tracking-[-0.02em] text-[#161B22] text-balance">
            {welcomeTitle}
          </h1>
          <p className="font-body text-base text-[#424B57] text-pretty">{t.dashSub}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-[13px] font-medium text-[#424B57] px-3 py-1.5 rounded bg-[#EFF3F8] border border-[#C3CBD6] tabular-nums">
            {t.todayDate}
          </span>
        </div>
      </header>

      {/* Recruitment Overview */}
      <section aria-labelledby="stats-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="stats-heading" className="font-headline text-[22px] text-[#161B22]">
            {t.dashStatsHeading}
          </h2>
          <button
            type="button"
            onClick={() => setPage('recruitment')}
            className="inline-flex items-center gap-1.5 font-label text-sm font-medium text-[#00468B] hover:underline whitespace-nowrap shrink-0"
          >
            <span>{t.dashOpenTable}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
          <article className="h-full bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-3">
              <h3 className="font-title font-semibold text-sm text-[#424B57]">
                {t.dashStatTotal}
              </h3>
              <Users className="w-5 h-5 text-[#00468B]" aria-hidden="true" />
            </header>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-headline text-[36px] leading-none text-[#161B22] tabular-nums">
                {stats.activeTotal}
              </p>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E0EEFF] text-[#00468B] font-label text-[11px] font-medium whitespace-nowrap">
                {lang === 'th'
                  ? `${stats.uniqueOpenRoles} ตำแหน่งว่าง`
                  : `${stats.uniqueOpenRoles} Open Roles`}
              </span>
            </div>
          </article>

          <article className="h-full bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-3">
              <h3 className="font-title font-semibold text-sm text-[#424B57]">
                {t.dashStatInterview}
              </h3>
              <Calendar className="w-5 h-5 text-[#00468B]" aria-hidden="true" />
            </header>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-headline text-[36px] leading-none text-[#161B22] tabular-nums">
                {stats.interview}
              </p>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E0EEFF] text-[#00468B] font-label text-[11px] font-medium whitespace-nowrap">
                {t.dashStatThisWeek}
              </span>
            </div>
          </article>

          <article className="h-full bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-3">
              <h3 className="font-title font-semibold text-sm text-[#424B57]">
                {t.dashStatAwaiting}
              </h3>
              <Hourglass className="w-5 h-5 text-[#78350F]" aria-hidden="true" />
            </header>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-headline text-[36px] leading-none text-[#161B22] tabular-nums">
                {stats.awaiting}
              </p>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#78350F] font-label text-[11px] font-medium whitespace-nowrap">
                {t.dashStatFollowUp}
              </span>
            </div>
          </article>

          <article className="h-full bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-3">
              <h3 className="font-title font-semibold text-sm text-[#424B57]">
                {t.dashStatConfirmed}
              </h3>
              <BadgeCheck className="w-5 h-5 text-[#14532D]" aria-hidden="true" />
            </header>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-headline text-[36px] leading-none text-[#161B22] tabular-nums">
                {stats.confirmed}
              </p>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#14532D] font-label text-[11px] font-medium whitespace-nowrap">
                {t.dashStatOnboardingReady}
              </span>
            </div>
          </article>
        </div>
      </section>

      {/* Quick-Access Modules */}
      <section aria-labelledby="modules-heading" className="flex flex-col gap-4">
        <h2 id="modules-heading" className="font-headline text-[22px] text-[#161B22]">
          {t.dashModulesHeading}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5 items-stretch">
          <button
            type="button"
            onClick={() => setPage('handbook')}
            className="h-full text-left bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-4 hover:border-[#00468B] hover:bg-[#EFF3F8] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="w-10 h-10 rounded-lg bg-[#DCE7F7] text-[#0E223D] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </div>
              <ArrowRight className="w-5 h-5 text-[#424B57]" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="font-title font-semibold text-base text-[#161B22]">
                {t.dashMod1Title}
              </h3>
              <p className="font-body text-xs text-[#424B57] leading-relaxed">
                {t.dashMod1Desc}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPage('recruitment')}
            className="h-full text-left bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-4 hover:border-[#00468B] hover:bg-[#EFF3F8] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="w-10 h-10 rounded-lg bg-[#E0EEFF] text-[#00468B] flex items-center justify-center shrink-0">
                <UserSearch className="w-5 h-5" aria-hidden="true" />
              </div>
              <ArrowRight className="w-5 h-5 text-[#424B57]" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="font-title font-semibold text-base text-[#161B22]">
                {t.dashMod2Title}
              </h3>
              <p className="font-body text-xs text-[#424B57] leading-relaxed">
                {t.dashMod2Desc}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPage('documents')}
            className="h-full text-left bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-4 hover:border-[#00468B] hover:bg-[#EFF3F8] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="w-10 h-10 rounded-lg bg-[#DCFCE7] text-[#14532D] flex items-center justify-center shrink-0">
                <CheckSquare className="w-5 h-5" aria-hidden="true" />
              </div>
              <ArrowRight className="w-5 h-5 text-[#424B57]" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="font-title font-semibold text-base text-[#161B22]">
                {t.dashMod3Title}
              </h3>
              <p className="font-body text-xs text-[#424B57] leading-relaxed">
                {t.dashMod3Desc}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPage('handover')}
            className="h-full text-left bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-4 hover:border-[#00468B] hover:bg-[#EFF3F8] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="w-10 h-10 rounded-lg bg-[#FFE6F2] text-[#4D002B] flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-5 h-5" aria-hidden="true" />
              </div>
              <ArrowRight className="w-5 h-5 text-[#424B57]" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="font-title font-semibold text-base text-[#161B22]">
                {t.dashMod4Title}
              </h3>
              <p className="font-body text-xs text-[#424B57] leading-relaxed">
                {t.dashMod4Desc}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPage('ot')}
            className="h-full text-left bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col justify-between gap-4 hover:border-[#00468B] hover:bg-[#EFF3F8] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00468B]"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="w-10 h-10 rounded-lg bg-[#FEF3C7] text-[#78350F] flex items-center justify-center shrink-0">
                <Calculator className="w-5 h-5" aria-hidden="true" />
              </div>
              <ArrowRight className="w-5 h-5 text-[#424B57]" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="font-title font-semibold text-base text-[#161B22]">
                {t.dashMod5Title}
              </h3>
              <p className="font-body text-xs text-[#424B57] leading-relaxed">
                {t.dashMod5Desc}
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Split Grid: Pending Tasks & Recently Updated Records */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-labelledby="pending-tasks-heading"
          className="lg:col-span-5 bg-white border border-[#C3CBD6] rounded-xl p-6 flex flex-col gap-4"
        >
          <header className="flex items-center justify-between gap-2 pb-3 border-b border-[#C3CBD6]">
            <div>
              <h2
                id="pending-tasks-heading"
                className="font-title font-semibold text-lg text-[#161B22]"
              >
                {t.dashPendingTitle}
              </h2>
              <p className="font-body text-xs text-[#424B57]">{t.dashPendingSub}</p>
            </div>
            <button
              type="button"
              onClick={() => setPage('handover')}
              className="font-label text-xs font-medium text-[#00468B] hover:underline whitespace-nowrap shrink-0"
            >
              {t.dashViewAll}
            </button>
          </header>

          {unreturnedFolders.length > 0 && (
            <button
              type="button"
              onClick={() => setPage('handover')}
              className="w-full text-left rounded-lg border border-[#9E005D]/35 bg-[#FFE6F2]/45 p-3 flex items-start gap-2.5 hover:bg-[#FFE6F2]/70 transition-colors"
            >
              <FolderOutput className="w-4 h-4 text-[#9E005D] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-title font-semibold text-xs text-[#4D002B]">
                    {lang === 'th'
                      ? `เตือนแฟ้มเอกสารค้างรับกลับ ${unreturnedFolders.length} แฟ้ม`
                      : `${unreturnedFolders.length} physical folder(s) pending pickup`}
                  </span>
                  {unreturnedFolders.some((f) => f.isUrgent) && (
                    <span className="font-mono text-[11px] font-medium text-[#BA1A1A] whitespace-nowrap shrink-0 tabular-nums">
                      {lang === 'th'
                        ? `เร่งด่วน ${unreturnedFolders.filter((f) => f.isUrgent).length}`
                        : `${unreturnedFolders.filter((f) => f.isUrgent).length} urgent`}
                    </span>
                  )}
                </div>
                <span className="font-body text-xs text-[#4D002B]/90 tabular-nums truncate">
                  {lang === 'th'
                    ? `ส่งไว้ที่: ${unreturnedFolders[0].location}${
                        unreturnedFolders[0].pickupDueDate
                          ? ` · รับออก ${formatDateDisplay(unreturnedFolders[0].pickupDueDate, lang)}`
                          : ''
                      }`
                    : `At: ${unreturnedFolders[0].location}${
                        unreturnedFolders[0].pickupDueDate
                          ? ` · Pickup ${formatDateDisplay(unreturnedFolders[0].pickupDueDate, lang)}`
                          : ''
                      }`}
                </span>
              </div>
            </button>
          )}

          {urgentItems.length === 0 ? (
            <p className="py-6 text-center font-body text-sm text-[#424B57]">
              {lang === 'th'
                ? 'ไม่มีงานค้างที่ต้องติดตามเร่งด่วน'
                : 'No pending tasks requiring attention.'}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-[#C3CBD6]">
              {urgentItems.map((item) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setPage('handover')}
                    className="w-full text-left flex items-start justify-between gap-3 hover:opacity-85 transition-opacity"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-title font-semibold text-sm text-[#161B22]">
                        {item.title}
                      </span>
                      <span className="font-body text-xs text-[#424B57] tabular-nums">
                        {item.meta}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-[11px] font-medium shrink-0 whitespace-nowrap ${item.badgeClass}`}
                    >
                      {item.badgeLabel}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="recent-records-heading"
          className="lg:col-span-7 bg-white border border-[#C3CBD6] rounded-xl overflow-hidden flex flex-col"
        >
          <header className="flex items-center justify-between gap-2 px-6 py-4 border-b border-[#C3CBD6]">
            <div>
              <h2
                id="recent-records-heading"
                className="font-title font-semibold text-lg text-[#161B22]"
              >
                {t.dashRecentTitle}
              </h2>
              <p className="font-body text-xs text-[#424B57]">{t.dashRecentSub}</p>
            </div>
          </header>

          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#EFF3F8] border-b border-[#C3CBD6]">
                <tr>
                  <th scope="col" className="px-5 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.dashColRecord}</span>
                  </th>
                  <th scope="col" className="px-5 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.dashColModule}</span>
                  </th>
                  <th scope="col" className="px-5 py-3 text-[#424B57]">
                    <span className="font-label text-xs font-medium">{t.dashColStatus}</span>
                  </th>
                  <th scope="col" className="px-5 py-3 text-[#424B57] text-right">
                    <span className="font-label text-xs font-medium">{t.dashColUpdated}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C3CBD6]">
                {recentRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => setPage(rec.targetPage)}
                    className="hover:bg-[#EFF3F8] transition-colors duration-150 cursor-pointer"
                  >
                    <td className="px-5 py-3.5">
                      <span className="font-body text-sm font-medium text-[#161B22]">
                        {rec.name}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="font-body text-xs text-[#424B57]">{rec.module}</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-[11px] font-medium whitespace-nowrap ${rec.statusClass}`}
                      >
                        {rec.statusLabel}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums">
                      <span className="font-mono text-[13px] text-[#424B57] whitespace-nowrap">
                        {rec.updated}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
