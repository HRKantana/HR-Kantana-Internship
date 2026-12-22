import {
  Applicant,
  ApplicantShareSnapshot,
  InternshipPosition,
  Lang,
  SharePortalSnapshot,
  SupervisorShareSnapshot,
} from '../types';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): string {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function diffDaysBetween(fromIso: string, toIso: string): number {
  const a = new Date(fromIso + 'T00:00:00');
  const b = new Date(toIso + 'T00:00:00');
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatTrainingDuration(
  startDate: string,
  endDate: string,
  lang: Lang
): string {
  if (!startDate || !endDate) {
    return lang === 'th' ? 'ไม่มีผู้ฝึกงานอยู่' : 'No active trainee';
  }
  const days = diffDaysBetween(startDate, endDate);
  if (days <= 0) return '—';
  const months = Math.round((days / 30) * 10) / 10;
  if (lang === 'th') {
    return months >= 1 ? `${months} เดือน (${days} วัน)` : `${days} วัน`;
  }
  return months >= 1 ? `${months} mos (${days} days)` : `${days} days`;
}

export type AvailabilityCategory = 'vacant-now' | 'opening-soon' | 'occupied';

export function getPositionAvailabilityInfo(
  pos: InternshipPosition,
  todayIso = getTodayIso()
): {
  category: AvailabilityCategory;
  daysUntilVacant: number;
  progressPct: number;
} {
  const hasTrainee = Boolean((pos.currentTraineeTh || pos.currentTrainee).trim());
  const availableFrom = pos.availableFrom || todayIso;
  const daysUntilVacant = diffDaysBetween(todayIso, availableFrom);

  let progressPct = 0;
  if (hasTrainee && pos.startDate && pos.endDate) {
    const total = Math.max(1, diffDaysBetween(pos.startDate, pos.endDate));
    const elapsed = diffDaysBetween(pos.startDate, todayIso);
    progressPct = Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)));
  }

  if (!hasTrainee || daysUntilVacant <= 0 || pos.openSlots >= pos.totalSlots) {
    return { category: 'vacant-now', daysUntilVacant: Math.max(0, daysUntilVacant), progressPct };
  }
  if (daysUntilVacant <= 30 || pos.openSlots > 0) {
    return { category: 'opening-soon', daysUntilVacant, progressPct };
  }
  return { category: 'occupied', daysUntilVacant, progressPct };
}

export function buildApplicantShareSnapshot(applicant: Applicant): ApplicantShareSnapshot {
  return {
    kind: 'applicant',
    applicant: {
      id: applicant.id,
      fullName: applicant.fullName,
      fullNameTh: applicant.fullNameTh,
      nickname: applicant.nickname,
      nicknameTh: applicant.nicknameTh,
      position: applicant.position,
      positionTh: applicant.positionTh,
      status: applicant.status,
      notes: applicant.notes,
      notesTh: applicant.notesTh,
      appliedDate: applicant.appliedDate,
      lastUpdated: applicant.lastUpdated,
    },
    generatedAt: new Date().toISOString().slice(0, 10),
  };
}

export function buildSupervisorShareSnapshot(params: {
  applicants: Applicant[];
  positions: InternshipPosition[];
  positionFilter: string;
  scopeLabel: string;
}): SupervisorShareSnapshot {
  const filterNorm = params.positionFilter.trim().toLowerCase();
  const filteredApplicants =
    params.positionFilter === 'ALL'
      ? params.applicants
      : params.applicants.filter(
          (a) =>
            a.position.toLowerCase().includes(filterNorm) ||
            (a.positionTh || '').toLowerCase().includes(filterNorm)
        );

  const filteredPositions =
    params.positionFilter === 'ALL'
      ? params.positions
      : params.positions.filter(
          (p) =>
            p.position.toLowerCase().includes(filterNorm) ||
            (p.positionTh || '').toLowerCase().includes(filterNorm) ||
            p.department.toLowerCase().includes(filterNorm) ||
            (p.departmentTh || '').toLowerCase().includes(filterNorm)
        );

  return {
    kind: 'supervisor',
    scopeLabel: params.scopeLabel,
    positionFilter: params.positionFilter,
    applicants: filteredApplicants.map((a) => ({
      id: a.id,
      fullName: a.fullName,
      fullNameTh: a.fullNameTh,
      nickname: a.nickname,
      nicknameTh: a.nicknameTh,
      position: a.position,
      positionTh: a.positionTh,
      status: a.status,
      notes: a.notes,
      notesTh: a.notesTh,
      appliedDate: a.appliedDate,
      lastUpdated: a.lastUpdated,
    })),
    positions: filteredPositions,
    generatedAt: new Date().toISOString().slice(0, 10),
  };
}

export function createSharePortalUrl(snapshot: SharePortalSnapshot): string {
  const encoded = toBase64Url(JSON.stringify(snapshot));
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const params = new URLSearchParams();
  params.set('portal', snapshot.kind);
  if (snapshot.kind === 'applicant') {
    params.set('id', String(snapshot.applicant.id));
  } else {
    params.set('scope', snapshot.positionFilter);
  }
  params.set('d', encoded);
  return `${origin}${pathname}?${params.toString()}`;
}

export function parseSharePortalFromUrl(): SharePortalSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const portal = params.get('portal');
    const data = params.get('d');
    if (!portal || !data) return null;
    const decoded = JSON.parse(fromBase64Url(data)) as SharePortalSnapshot;
    if (decoded && (decoded.kind === 'applicant' || decoded.kind === 'supervisor')) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

export interface LiveShareUrlTarget {
  kind: 'applicant' | 'supervisor';
  token: string;
}

export function createLiveSharePortalUrl(
  kind: 'applicant' | 'supervisor',
  token: string
): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const params = new URLSearchParams();
  params.set('live', kind);
  params.set('t', token);
  return `${origin}${pathname}?${params.toString()}`;
}

export function parseLiveShareFromUrl(): LiveShareUrlTarget | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const liveKind = params.get('live');
    const token = (params.get('t') || '').trim();
    if (
      (liveKind === 'applicant' || liveKind === 'supervisor') &&
      /^[a-zA-Z0-9_-]{16,64}$/.test(token)
    ) {
      return { kind: liveKind, token };
    }
    return null;
  } catch {
    return null;
  }
}

