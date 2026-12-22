import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { KANTANA_LOGO_URL } from '../data/seedData';
import {
  APPLICANT_STATUS_LABELS,
  formatDateDisplay,
  pickLocalized,
} from '../i18n';
import {
  Applicant,
  ApplicantStatus,
  InternshipPosition,
  Lang,
  SharePortalSnapshot,
} from '../types';
import {
  formatTrainingDuration,
  getPositionAvailabilityInfo,
  getTodayIso,
} from '../utils/sharePortal';

interface SharedPortalViewProps {
  snapshot: SharePortalSnapshot;
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  liveApplicants?: Applicant[];
  livePositions?: InternshipPosition[];
  isPreview?: boolean;
  onExitPreview?: () => void;
  isLive?: boolean;
  liveUpdatedAtIso?: string | null;
}

const PIPELINE_STEPS: ApplicantStatus[] = [
  'Application Received',
  'Under Review',
  'Shortlisted',
  'Interview Scheduled',
  'Awaiting Job Confirmation',
  'Confirmed Employment',
];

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

export const SharedPortalView: React.FC<SharedPortalViewProps> = ({
  snapshot,
  lang,
  onChangeLang,
  liveApplicants = [],
  livePositions = [],
  isPreview = false,
  onExitPreview,
  isLive = false,
  liveUpdatedAtIso = null,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ApplicantStatus>('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState<
    'ALL' | 'vacant-now' | 'opening-soon' | 'occupied'
  >('ALL');

  const todayIso = getTodayIso();

  // Merge live workspace records if opened on same browser so status stays up to date
  const resolvedApplicant = useMemo(() => {
    if (snapshot.kind !== 'applicant') return null;
    const liveMatch = liveApplicants.find((a) => a.id === snapshot.applicant.id);
    return liveMatch || snapshot.applicant;
  }, [liveApplicants, snapshot]);

  const resolvedSupervisorData = useMemo(() => {
    if (snapshot.kind !== 'supervisor') return null;
    const filterNorm = snapshot.positionFilter.trim().toLowerCase();

    const useLiveApp = liveApplicants.length > 0;
    const sourceApps = useLiveApp ? liveApplicants : snapshot.applicants;
    const scopedApps =
      snapshot.positionFilter === 'ALL'
        ? sourceApps
        : sourceApps.filter(
            (a) =>
              a.position.toLowerCase().includes(filterNorm) ||
              (a.positionTh || '').toLowerCase().includes(filterNorm)
          );

    const useLivePos = livePositions.length > 0;
    const sourcePos = useLivePos ? livePositions : snapshot.positions;
    const scopedPos =
      snapshot.positionFilter === 'ALL'
        ? sourcePos
        : sourcePos.filter(
            (p) =>
              p.position.toLowerCase().includes(filterNorm) ||
              (p.positionTh || '').toLowerCase().includes(filterNorm) ||
              p.department.toLowerCase().includes(filterNorm) ||
              (p.departmentTh || '').toLowerCase().includes(filterNorm)
          );

    return {
      applicants: scopedApps,
      positions: scopedPos,
    };
  }, [liveApplicants, livePositions, snapshot]);

  const filteredSupervisorApps = useMemo(() => {
    if (!resolvedSupervisorData) return [];
    const q = search.trim().toLowerCase();
    return resolvedSupervisorData.applicants.filter((a) => {
      const matchQ =
        !q ||
        a.fullName.toLowerCase().includes(q) ||
        (a.fullNameTh || '').toLowerCase().includes(q) ||
        a.nickname.toLowerCase().includes(q) ||
        (a.nicknameTh || '').toLowerCase().includes(q) ||
        a.position.toLowerCase().includes(q) ||
        (a.positionTh || '').toLowerCase().includes(q);
      const matchS = statusFilter === 'ALL' || a.status === statusFilter;
      return matchQ && matchS;
    });
  }, [resolvedSupervisorData, search, statusFilter]);

  const filteredSupervisorPositions = useMemo(() => {
    if (!resolvedSupervisorData) return [];
    const list = resolvedSupervisorData.positions.filter((p) => {
      if (availabilityFilter === 'ALL') return true;
      return getPositionAvailabilityInfo(p, todayIso).category === availabilityFilter;
    });
    return [...list].sort((a, b) => a.availableFrom.localeCompare(b.availableFrom));
  }, [availabilityFilter, resolvedSupervisorData, todayIso]);

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#161B22] flex flex-col">
      {/* Clean 3-zone Top Portal Header */}
      <header className="bg-white border-b border-[#C3CBD6] sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 md:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={KANTANA_LOGO_URL}
              alt="Kantana Holdings Co.,Ltd."
              className="h-9 w-auto object-contain rounded-sm bg-white shrink-0"
            />
            <div className="min-w-0">
              <p className="font-title font-semibold text-sm text-[#161B22] truncate">
                {snapshot.kind === 'applicant'
                  ? lang === 'th'
                    ? 'ระบบติดตามสถานะผู้สมัครงาน · Kantana Holdings'
                    : 'Applicant Status Portal · Kantana Holdings'
                  : lang === 'th'
                  ? 'มุมมองหัวหน้างาน · ติดตามผู้สมัคร & ตารางตำแหน่งว่าง'
                  : 'Supervisor Portal · Recruitment & Vacancy Schedule'}
              </p>
              <p className="font-body text-xs text-[#424B57] truncate">
                {isLive
                  ? lang === 'th'
                    ? `อัปเดตอัตโนมัติแบบเรียลไทม์${
                        liveUpdatedAtIso
                          ? ` · ซิงก์ล่าสุด ${new Date(liveUpdatedAtIso).toLocaleTimeString('th-TH', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })} น.`
                          : ''
                      }`
                    : `Real-time live updates${
                        liveUpdatedAtIso
                          ? ` · Synced ${new Date(liveUpdatedAtIso).toLocaleTimeString('en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : ''
                      }`
                  : lang === 'th'
                  ? 'ลิงก์ดูข้อมูลแบบอ่านอย่างเดียว (Read-Only)'
                  : 'Read-only shared status link'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              role="group"
              aria-label={lang === 'th' ? 'สลับภาษา' : 'Language switcher'}
              className="grid grid-cols-2 gap-1 p-1 rounded bg-[#EFF3F8] border border-[#C3CBD6]"
            >
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`px-2.5 py-1 rounded font-label text-xs font-medium transition-colors ${
                  lang === 'en'
                    ? 'bg-[#00468B] text-white'
                    : 'text-[#424B57] hover:text-[#161B22]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('th')}
                className={`px-2.5 py-1 rounded font-label text-xs font-medium transition-colors ${
                  lang === 'th'
                    ? 'bg-[#00468B] text-white'
                    : 'text-[#424B57] hover:text-[#161B22]'
                }`}
              >
                ไทย
              </button>
            </div>

            {isPreview && onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00468B] text-white font-label text-xs font-medium hover:bg-[#00356B] whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'th' ? 'กลับหน้า HR' : 'Back to HR'}</span>
              </button>
            )}
          </div>
        </div>
        <div
          className="h-0.5 w-full bg-gradient-to-r from-[#FCE300] via-[#00AEEF] to-[#EC008C]"
          aria-hidden="true"
        />
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 md:px-8 py-8 flex flex-col gap-6">
        {snapshot.kind === 'applicant' && resolvedApplicant && (
          <>
            {/* Applicant Header Card */}
            <section className="bg-white border border-[#C3CBD6] rounded-xl p-6 md:p-8 flex flex-col gap-6">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 border-b border-[#C3CBD6]">
                <div className="flex flex-col gap-1.5">
                  <p className="font-mono text-xs font-medium text-[#9E005D] uppercase tracking-wider">
                    {lang === 'th' ? 'สถานะการสมัครงานของคุณ' : 'Your Application Progress'}
                  </p>
                  <h1 className="font-headline text-[26px] md:text-[32px] leading-tight text-[#161B22]">
                    {pickLocalized(lang, resolvedApplicant.fullName, resolvedApplicant.fullNameTh)}{' '}
                    <span className="text-[#424B57] font-body text-lg font-normal">
                      ({pickLocalized(lang, resolvedApplicant.nickname, resolvedApplicant.nicknameTh)})
                    </span>
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-[#424B57]">
                    <span className="font-medium text-[#00468B]">
                      {pickLocalized(lang, resolvedApplicant.position, resolvedApplicant.positionTh)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {lang === 'th' ? 'วันที่สมัคร: ' : 'Applied: '}
                      {formatDateDisplay(resolvedApplicant.appliedDate, lang)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {lang === 'th' ? 'อัปเดตล่าสุด: ' : 'Updated: '}
                      {formatDateDisplay(resolvedApplicant.lastUpdated, lang)}
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  <span
                    className={`inline-flex items-center px-3.5 py-1.5 rounded-lg font-label text-xs font-semibold whitespace-nowrap ${getStatusClasses(
                      resolvedApplicant.status
                    )}`}
                  >
                    {APPLICANT_STATUS_LABELS[resolvedApplicant.status][lang]}
                  </span>
                </div>
              </div>

              {/* 6-Step Progress Pipeline */}
              {resolvedApplicant.status === 'Not Selected' ||
              resolvedApplicant.status === 'Withdrawn' ? (
                <div className="p-4 rounded-xl bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-1">
                  <p className="font-title font-semibold text-sm text-[#161B22]">
                    {APPLICANT_STATUS_LABELS[resolvedApplicant.status][lang]}
                  </p>
                  <p className="font-body text-xs text-[#424B57]">
                    {resolvedApplicant.status === 'Not Selected'
                      ? lang === 'th'
                        ? 'ขอขอบคุณที่ให้ความสนใจร่วมงานกับ Kantana Holdings ข้อมูลของคุณจะถูกพิจารณาเพิ่มเติมหากมีตำแหน่งที่เหมาะสมในอนาคต'
                        : 'Thank you for applying with Kantana Holdings. We will keep your profile on file for future opportunities.'
                      : lang === 'th'
                      ? 'บันทึกการสละสิทธิ์เรียบร้อยแล้ว หากต้องการสมัครใหม่ในอนาคตสามารถติดต่อฝ่าย HR ได้ตลอดเวลา'
                      : 'Your application withdrawal has been recorded.'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <h2 className="font-title font-semibold text-sm text-[#161B22]">
                    {lang === 'th'
                      ? 'ขั้นตอนการพิจารณาคัดเลือก (6 ขั้นตอน)'
                      : 'Selection Pipeline Stages'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {PIPELINE_STEPS.map((step, idx) => {
                      const activeIdx = PIPELINE_STEPS.indexOf(resolvedApplicant.status);
                      const isDone = idx < activeIdx;
                      const isCurrent = idx === activeIdx;
                      return (
                        <div
                          key={step}
                          className={`p-3.5 rounded-lg border flex items-start gap-3 ${
                            isCurrent
                              ? 'bg-[#E0EEFF]/55 border-[#00468B]'
                              : isDone
                              ? 'bg-[#DCFCE7]/40 border-[#14532D]/30'
                              : 'bg-[#F7F9FC] border-[#C3CBD6]'
                          }`}
                        >
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-semibold shrink-0 ${
                              isCurrent
                                ? 'bg-[#00468B] text-white'
                                : isDone
                                ? 'bg-[#14532D] text-white'
                                : 'bg-[#E8EDF4] text-[#424B57]'
                            }`}
                          >
                            {isDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : idx + 1}
                          </div>
                          <div className="min-w-0">
                            <p
                              className={`font-label text-xs font-semibold ${
                                isCurrent
                                  ? 'text-[#00468B]'
                                  : isDone
                                  ? 'text-[#14532D]'
                                  : 'text-[#424B57]'
                              }`}
                            >
                              {APPLICANT_STATUS_LABELS[step][lang]}
                            </p>
                            <p className="font-body text-[11px] text-[#424B57] mt-0.5">
                              {isCurrent
                                ? lang === 'th'
                                  ? 'ขั้นตอนปัจจุบัน'
                                  : 'Current stage'
                                : isDone
                                ? lang === 'th'
                                  ? 'ดำเนินการแล้ว'
                                  : 'Completed'
                                : lang === 'th'
                                ? 'รอดำเนินการ'
                                : 'Upcoming'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Candidate Message / Next Steps */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-xl bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 text-[#00468B]">
                    <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <h3 className="font-title font-semibold text-sm text-[#161B22]">
                      {lang === 'th'
                        ? 'รายละเอียดการนัดหมายและบันทึกจากฝ่าย HR'
                        : 'Schedule & HR Updates'}
                    </h3>
                  </div>
                  <p className="font-body text-sm text-[#424B57] leading-relaxed">
                    {pickLocalized(
                      lang,
                      resolvedApplicant.notes,
                      resolvedApplicant.notesTh,
                      lang === 'th'
                        ? 'อยู่ระหว่างการดำเนินการ หากมีการนัดหมายเพิ่มเติมฝ่าย HR จะติดต่อกลับโดยตรง'
                        : 'In progress. HR will reach out directly for next steps.'
                    )}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#EFF3F8] border border-[#C3CBD6] flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 text-[#00468B]">
                    <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <h3 className="font-title font-semibold text-sm text-[#161B22]">
                      {lang === 'th' ? 'ติดต่อฝ่ายทรัพยากรบุคคล (HR)' : 'Contact HR Team'}
                    </h3>
                  </div>
                  <p className="font-body text-xs text-[#424B57] leading-relaxed">
                    Kantana Holdings Co., Ltd. · hr@kantanadigital.com
                  </p>
                  <p className="font-body text-xs text-[#424B57] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {lang === 'th'
                        ? 'สำนักงานใหญ่ รัชดา ชั้น 4 · จันทร์–ศุกร์ 09:00–18:00 น.'
                        : 'Ratchada HQ Floor 4 · Mon–Fri 09:00–18:00'}
                    </span>
                  </p>
                </div>
              </div>
            </section>
          </>
        )}

        {snapshot.kind === 'supervisor' && resolvedSupervisorData && (
          <>
            {/* Supervisor Hero Summary */}
            <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#C3CBD6]">
              <div>
                <p className="font-mono text-xs font-medium text-[#9E005D] uppercase tracking-wider">
                  {lang === 'th'
                    ? `ขอบเขตข้อมูล: ${snapshot.scopeLabel}`
                    : `Scope: ${snapshot.scopeLabel}`}
                </p>
                <h1 className="font-headline text-[26px] md:text-[32px] leading-tight text-[#161B22] mt-1">
                  {lang === 'th'
                    ? 'สถานะการสรรหาผู้สมัคร & ตารางตำแหน่งฝึกงานว่าง'
                    : 'Supervisor Recruitment & Internship Availability View'}
                </h1>
                <p className="font-body text-sm text-[#424B57] mt-1">
                  {lang === 'th'
                    ? 'ติดตามความคืบหน้าผู้สมัครในความดูแล พร้อมตรวจสอบระยะเวลาฝึกงานและวันที่ตำแหน่งจะว่าง'
                    : 'Review candidate progress alongside active training periods and upcoming vacant dates.'}
                </p>
              </div>
              <span className="font-mono text-xs text-[#424B57] tabular-nums shrink-0">
                {lang === 'th' ? 'ข้อมูล ณ วันที่ ' : 'As of '}
                {formatDateDisplay(todayIso, lang)}
              </span>
            </header>

            {/* 4 KPI Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
              <article className="bg-white border border-[#C3CBD6] rounded-xl p-4 flex flex-col justify-between gap-2">
                <span className="font-label text-xs font-medium text-[#424B57]">
                  {lang === 'th' ? 'ผู้สมัครในขอบเขต' : 'Candidates Tracked'}
                </span>
                <p className="font-headline text-[28px] leading-none text-[#161B22] tabular-nums">
                  {resolvedSupervisorData.applicants.length}
                </p>
              </article>

              <article className="bg-white border border-[#C3CBD6] rounded-xl p-4 flex flex-col justify-between gap-2">
                <span className="font-label text-xs font-medium text-[#424B57]">
                  {lang === 'th' ? 'นัดสัมภาษณ์ / รอยืนยัน' : 'Interview / Pending'}
                </span>
                <p className="font-headline text-[28px] leading-none text-[#00468B] tabular-nums">
                  {
                    resolvedSupervisorData.applicants.filter(
                      (a) =>
                        a.status === 'Interview Scheduled' ||
                        a.status === 'Awaiting Job Confirmation'
                    ).length
                  }
                </p>
              </article>

              <article className="bg-white border border-[#C3CBD6] rounded-xl p-4 flex flex-col justify-between gap-2">
                <span className="font-label text-xs font-medium text-[#424B57]">
                  {lang === 'th' ? 'ตำแหน่งว่างพร้อมรับทันที' : 'Vacant Now'}
                </span>
                <p className="font-headline text-[28px] leading-none text-[#14532D] tabular-nums">
                  {
                    resolvedSupervisorData.positions.filter(
                      (p) => getPositionAvailabilityInfo(p, todayIso).category === 'vacant-now'
                    ).length
                  }
                </p>
              </article>

              <article className="bg-white border border-[#C3CBD6] rounded-xl p-4 flex flex-col justify-between gap-2">
                <span className="font-label text-xs font-medium text-[#424B57]">
                  {lang === 'th' ? 'กำลังจะว่างภายใน 30 วัน' : 'Opening in 30 Days'}
                </span>
                <p className="font-headline text-[28px] leading-none text-[#78350F] tabular-nums">
                  {
                    resolvedSupervisorData.positions.filter(
                      (p) => getPositionAvailabilityInfo(p, todayIso).category === 'opening-soon'
                    ).length
                  }
                </p>
              </article>
            </section>

            {/* Section 1: Internship Period & Position Vacancy Availability */}
            <section className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden flex flex-col">
              <header className="px-6 py-4 border-b border-[#C3CBD6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-title font-semibold text-base text-[#161B22] flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#00468B]" aria-hidden="true" />
                    <span>
                      {lang === 'th'
                        ? 'สถานะระยะเวลาฝึก & กำหนดตำแหน่งว่าง'
                        : 'Training Period & Position Vacancy Schedule'}
                    </span>
                  </h2>
                  <p className="font-body text-xs text-[#424B57]">
                    {lang === 'th'
                      ? 'เรียงลำดับตามตำแหน่งที่ว่างเร็วที่สุดเพื่อให้หัวหน้างานวางแผนรับนักศึกษาฝึกงานได้ล่วงหน้า'
                      : 'Sorted by earliest vacant date so supervisors can plan upcoming intakes.'}
                  </p>
                </div>

                <select
                  value={availabilityFilter}
                  onChange={(e) =>
                    setAvailabilityFilter(
                      e.target.value as 'ALL' | 'vacant-now' | 'opening-soon' | 'occupied'
                    )
                  }
                  aria-label={lang === 'th' ? 'กรองสถานะความว่าง' : 'Filter availability'}
                  className="px-3 py-2 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs text-[#161B22]"
                >
                  <option value="ALL">{lang === 'th' ? 'ทุกสถานะความว่าง' : 'All Availability'}</option>
                  <option value="vacant-now">
                    {lang === 'th' ? 'ว่างพร้อมรับทันที' : 'Vacant Now'}
                  </option>
                  <option value="opening-soon">
                    {lang === 'th' ? 'กำลังจะว่าง (ภายใน 30 วัน)' : 'Opening Within 30 Days'}
                  </option>
                  <option value="occupied">
                    {lang === 'th' ? 'กำลังฝึกงานอยู่' : 'Currently Occupied'}
                  </option>
                </select>
              </header>

              {filteredSupervisorPositions.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#424B57]">
                  {lang === 'th'
                    ? 'ไม่มีข้อมูลตำแหน่งฝึกงานในขอบเขตที่เลือก'
                    : 'No internship positions match this filter.'}
                </p>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead className="bg-[#EFF3F8] border-b border-[#C3CBD6]">
                      <tr>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                          {lang === 'th' ? 'ตำแหน่ง / แผนก' : 'Position / Department'}
                        </th>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                          {lang === 'th' ? 'ผู้ฝึกงานปัจจุบัน' : 'Current Trainee'}
                        </th>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                          {lang === 'th' ? 'ระยะเวลาฝึกงาน' : 'Training Period'}
                        </th>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                          {lang === 'th' ? 'ว่างตั้งแต่วันไหน' : 'Vacant From'}
                        </th>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                          {lang === 'th' ? 'สถานะความว่าง' : 'Availability'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C3CBD6] text-sm">
                      {filteredSupervisorPositions.map((pos) => {
                        const info = getPositionAvailabilityInfo(pos, todayIso);
                        const currentTraineeName = pickLocalized(
                          lang,
                          pos.currentTrainee,
                          pos.currentTraineeTh,
                          ''
                        );
                        return (
                          <tr key={pos.id} className="hover:bg-[#EFF3F8]">
                            <td className="px-4 py-3.5">
                              <p className="font-medium text-[#161B22]">
                                {pickLocalized(lang, pos.position, pos.positionTh)}
                              </p>
                              <p className="text-xs text-[#424B57]">
                                {pickLocalized(lang, pos.department, pos.departmentTh)} ·{' '}
                                {lang === 'th' ? 'หัวหน้างาน: ' : 'Supervisor: '}
                                {pickLocalized(lang, pos.supervisor, pos.supervisorTh)}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-[#424B57]">
                              {currentTraineeName ? (
                                <span className="font-medium text-[#161B22]">
                                  {currentTraineeName}
                                </span>
                              ) : (
                                <span className="text-[#14532D] font-medium">
                                  {lang === 'th' ? '— ยังไม่มีผู้ฝึกงาน —' : '— Open Seat —'}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-xs">
                              {pos.startDate && pos.endDate ? (
                                <>
                                  <p className="font-mono tabular-nums text-[#161B22]">
                                    {formatDateDisplay(pos.startDate, lang)} –{' '}
                                    {formatDateDisplay(pos.endDate, lang)}
                                  </p>
                                  <p className="text-[11px] text-[#424B57]">
                                    {formatTrainingDuration(pos.startDate, pos.endDate, lang)}
                                  </p>
                                </>
                              ) : (
                                <span className="text-[#424B57]">
                                  {lang === 'th' ? 'พร้อมกำหนดวันเริ่มฝึกทันที' : 'Ready to start'}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 tabular-nums">
                              <span
                                className={`font-mono text-sm font-semibold ${
                                  info.category === 'vacant-now'
                                    ? 'text-[#14532D]'
                                    : info.category === 'opening-soon'
                                    ? 'text-[#78350F]'
                                    : 'text-[#00468B]'
                                }`}
                              >
                                {formatDateDisplay(pos.availableFrom, lang)}
                              </span>
                              <p className="font-body text-[11px] text-[#424B57]">
                                {info.daysUntilVacant === 0
                                  ? lang === 'th'
                                    ? 'ว่างแล้ววันนี้'
                                    : 'Available today'
                                  : lang === 'th'
                                  ? `อีก ${info.daysUntilVacant} วัน`
                                  : `In ${info.daysUntilVacant} days`}
                              </p>
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-label text-xs font-medium whitespace-nowrap ${
                                  info.category === 'vacant-now'
                                    ? 'bg-[#DCFCE7] text-[#14532D]'
                                    : info.category === 'opening-soon'
                                    ? 'bg-[#FEF3C7] text-[#78350F]'
                                    : 'bg-[#E0EEFF] text-[#00468B]'
                                }`}
                              >
                                {info.category === 'vacant-now' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>
                                  {info.category === 'vacant-now'
                                    ? lang === 'th'
                                      ? `ว่างรับทันที (${pos.openSlots}/${pos.totalSlots})`
                                      : `Vacant Now (${pos.openSlots}/${pos.totalSlots})`
                                    : info.category === 'opening-soon'
                                    ? lang === 'th'
                                      ? 'กำลังจะว่าง / เปิดรับล่วงหน้า'
                                      : 'Opening Soon'
                                    : lang === 'th'
                                    ? 'กำลังฝึกงานอยู่'
                                    : 'Occupied'}
                                </span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Section 2: Candidate Application Status */}
            <section className="bg-white border border-[#C3CBD6] rounded-xl overflow-hidden flex flex-col">
              <header className="px-6 py-4 border-b border-[#C3CBD6] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="font-title font-semibold text-base text-[#161B22] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#00468B]" aria-hidden="true" />
                    <span>
                      {lang === 'th'
                        ? 'สถานะการดำเนินการผู้สมัครงาน'
                        : 'Candidate Pipeline Status'}
                    </span>
                  </h2>
                  <p className="font-body text-xs text-[#424B57]">
                    {lang === 'th'
                      ? 'ข้อมูลสรุปสถานะและวันนัดหมายสำหรับหัวหน้างาน (สงวนสิทธิ์ข้อมูลติดต่อส่วนบุคคลตาม PDPA)'
                      : 'Progress overview for hiring supervisors (direct phone/email hidden per PDPA)'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 text-[#424B57] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={lang === 'th' ? 'ค้นหาชื่อ / ตำแหน่ง...' : 'Search candidate...'}
                      className="pl-8 pr-3 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ApplicantStatus)}
                    aria-label={lang === 'th' ? 'กรองสถานะผู้สมัคร' : 'Filter candidate status'}
                    className="px-2.5 py-1.5 rounded-lg border border-[#C3CBD6] bg-[#F7F9FC] text-xs"
                  >
                    <option value="ALL">
                      {lang === 'th' ? 'ทุกสถานะการสมัคร' : 'All Statuses'}
                    </option>
                    {(Object.keys(APPLICANT_STATUS_LABELS) as ApplicantStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {APPLICANT_STATUS_LABELS[st][lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </header>

              {filteredSupervisorApps.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#424B57]">
                  {lang === 'th'
                    ? 'ไม่พบรายชื่อผู้สมัครที่ตรงกับเงื่อนไข'
                    : 'No matching candidates found.'}
                </p>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[740px]">
                    <thead className="bg-[#EFF3F8] border-b border-[#C3CBD6]">
                      <tr>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                          {lang === 'th' ? 'ชื่อผู้สมัคร' : 'Candidate'}
                        </th>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                          {lang === 'th' ? 'ตำแหน่งที่สมัคร' : 'Position'}
                        </th>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                          {lang === 'th' ? 'สถานะการดำเนินการ' : 'Current Stage'}
                        </th>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57]">
                          {lang === 'th' ? 'รายละเอียด / นัดหมาย' : 'Notes & Schedule'}
                        </th>
                        <th className="px-4 py-3 font-label text-xs font-medium text-[#424B57] text-right">
                          {lang === 'th' ? 'อัปเดตล่าสุด' : 'Last Updated'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#C3CBD6] text-sm">
                      {filteredSupervisorApps.map((a) => (
                        <tr key={a.id} className="hover:bg-[#EFF3F8]">
                          <td className="px-4 py-3.5">
                            <span className="font-medium text-[#161B22]">
                              {pickLocalized(lang, a.fullName, a.fullNameTh)}
                            </span>{' '}
                            <span className="text-xs text-[#424B57]">
                              ({pickLocalized(lang, a.nickname, a.nicknameTh)})
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-[#161B22]">
                            {pickLocalized(lang, a.position, a.positionTh)}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-label text-xs font-medium whitespace-nowrap ${getStatusClasses(
                                a.status
                              )}`}
                            >
                              <UserCheck className="w-3 h-3" aria-hidden="true" />
                              <span>{APPLICANT_STATUS_LABELS[a.status][lang]}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#424B57] max-w-[260px]">
                            {pickLocalized(lang, a.notes, a.notesTh, '—')}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs text-[#424B57] tabular-nums whitespace-nowrap">
                            {formatDateDisplay(a.lastUpdated, lang)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
};
