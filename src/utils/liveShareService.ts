import {
  Timestamp,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  Applicant,
  ApplicantShareSnapshot,
  ApplicantStatus,
  InternshipPosition,
  SupervisorShareSnapshot,
} from '../types';

const APPLICANT_COLLECTION = 'applicant_shares';
const SUPERVISOR_COLLECTION = 'supervisor_shares';

const MAX_NAME = 200;
const MAX_NICK = 80;
const MAX_NOTES = 1000;
const MAX_ARRAY_ITEMS = 100;

const VALID_STATUSES: ApplicantStatus[] = [
  'Application Received',
  'Under Review',
  'Shortlisted',
  'Interview Scheduled',
  'Awaiting Job Confirmation',
  'Confirmed Employment',
  'Not Selected',
  'Withdrawn',
];

function clampStr(value: string | undefined, max: number, fallback = ''): string {
  const safe = (value ?? fallback).trim();
  return safe.slice(0, max);
}

function normalizeIsoDate(value: string | undefined): string {
  const v = (value ?? '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return new Date().toISOString().slice(0, 10);
}

function safeStatus(status: ApplicantStatus): ApplicantStatus {
  return VALID_STATUSES.includes(status) ? status : 'Application Received';
}

export function generateShareToken(length = 24): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function sanitizeApplicantFields(applicant: Applicant) {
  const primaryName =
    clampStr(applicant.fullName, MAX_NAME) ||
    clampStr(applicant.fullNameTh, MAX_NAME) ||
    'Applicant';
  const primaryPosition =
    clampStr(applicant.position, MAX_NAME) ||
    clampStr(applicant.positionTh, MAX_NAME) ||
    'Position';

  return {
    fullName: primaryName,
    fullNameTh: clampStr(applicant.fullNameTh, MAX_NAME, primaryName),
    nickname: clampStr(applicant.nickname, MAX_NICK),
    nicknameTh: clampStr(applicant.nicknameTh, MAX_NICK),
    position: primaryPosition,
    positionTh: clampStr(applicant.positionTh, MAX_NAME, primaryPosition),
    status: safeStatus(applicant.status),
    notes: clampStr(applicant.notes, MAX_NOTES),
    notesTh: clampStr(applicant.notesTh, MAX_NOTES),
    appliedDate: normalizeIsoDate(applicant.appliedDate),
    lastUpdated: normalizeIsoDate(applicant.lastUpdated),
  };
}

function sanitizeSupervisorPayload(params: {
  applicants: Applicant[];
  positions: InternshipPosition[];
  positionFilter: string;
  scopeLabel: string;
}) {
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

  const safeApplicants = filteredApplicants.slice(0, MAX_ARRAY_ITEMS).map((a) => ({
    id: Math.trunc(a.id),
    ...sanitizeApplicantFields(a),
  }));

  const safePositions = filteredPositions.slice(0, MAX_ARRAY_ITEMS).map((p) => ({
    id: Math.trunc(p.id),
    position: clampStr(p.position, MAX_NAME, 'Position'),
    positionTh: clampStr(p.positionTh, MAX_NAME),
    department: clampStr(p.department, MAX_NAME, 'Department'),
    departmentTh: clampStr(p.departmentTh, MAX_NAME),
    supervisor: clampStr(p.supervisor, MAX_NAME),
    supervisorTh: clampStr(p.supervisorTh, MAX_NAME),
    currentTrainee: clampStr(p.currentTrainee, MAX_NAME),
    currentTraineeTh: clampStr(p.currentTraineeTh, MAX_NAME),
    startDate: (p.startDate || '').slice(0, 10),
    endDate: (p.endDate || '').slice(0, 10),
    availableFrom: normalizeIsoDate(p.availableFrom),
    totalSlots: Math.max(1, Math.trunc(p.totalSlots || 1)),
    openSlots: Math.max(0, Math.trunc(p.openSlots || 0)),
    notes: clampStr(p.notes, MAX_NOTES),
    notesTh: clampStr(p.notesTh, MAX_NOTES),
    updatedAt: normalizeIsoDate(p.updatedAt),
  }));

  return {
    scopeLabel: clampStr(params.scopeLabel, MAX_NAME, 'All Positions'),
    positionFilter: clampStr(params.positionFilter, MAX_NAME, 'ALL'),
    applicants: safeApplicants,
    positions: safePositions,
  };
}

export interface LiveApplicantShareDoc {
  token: string;
  ownerUid: string;
  applicantId: number;
  active: boolean;
  fullName: string;
  fullNameTh: string;
  nickname: string;
  nicknameTh: string;
  position: string;
  positionTh: string;
  status: ApplicantStatus;
  notes: string;
  notesTh: string;
  appliedDate: string;
  lastUpdated: string;
  updatedAtIso: string;
}

export interface LiveSupervisorShareDoc {
  token: string;
  ownerUid: string;
  scopeLabel: string;
  positionFilter: string;
  applicants: SupervisorShareSnapshot['applicants'];
  positions: InternshipPosition[];
  active: boolean;
  updatedAtIso: string;
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function listOwnerApplicantShares(
  ownerUid: string
): Promise<LiveApplicantShareDoc[]> {
  try {
    const q = query(
      collection(db, APPLICANT_COLLECTION),
      where('ownerUid', '==', ownerUid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        token: d.id,
        ownerUid: String(data.ownerUid || ''),
        applicantId: Number(data.applicantId || 0),
        active: Boolean(data.active),
        fullName: String(data.fullName || ''),
        fullNameTh: String(data.fullNameTh || ''),
        nickname: String(data.nickname || ''),
        nicknameTh: String(data.nicknameTh || ''),
        position: String(data.position || ''),
        positionTh: String(data.positionTh || ''),
        status: safeStatus(data.status as ApplicantStatus),
        notes: String(data.notes || ''),
        notesTh: String(data.notesTh || ''),
        appliedDate: String(data.appliedDate || ''),
        lastUpdated: String(data.lastUpdated || ''),
        updatedAtIso: timestampToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, APPLICANT_COLLECTION);
  }
}

export async function listOwnerSupervisorShares(
  ownerUid: string
): Promise<LiveSupervisorShareDoc[]> {
  try {
    const q = query(
      collection(db, SUPERVISOR_COLLECTION),
      where('ownerUid', '==', ownerUid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        token: d.id,
        ownerUid: String(data.ownerUid || ''),
        scopeLabel: String(data.scopeLabel || ''),
        positionFilter: String(data.positionFilter || 'ALL'),
        applicants: Array.isArray(data.applicants) ? data.applicants : [],
        positions: Array.isArray(data.positions) ? data.positions : [],
        active: Boolean(data.active),
        updatedAtIso: timestampToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SUPERVISOR_COLLECTION);
  }
}

export async function createApplicantLiveShare(
  ownerUid: string,
  applicant: Applicant
): Promise<string> {
  const token = generateShareToken(24);
  const path = `${APPLICANT_COLLECTION}/${token}`;
  const fields = sanitizeApplicantFields(applicant);
  try {
    await setDoc(doc(db, APPLICANT_COLLECTION, token), {
      ownerUid,
      applicantId: Math.trunc(applicant.id),
      ...fields,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return token;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncApplicantLiveShare(
  token: string,
  applicant: Applicant,
  active = true
): Promise<void> {
  const path = `${APPLICANT_COLLECTION}/${token}`;
  const fields = sanitizeApplicantFields(applicant);
  try {
    await updateDoc(doc(db, APPLICANT_COLLECTION, token), {
      ...fields,
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setApplicantLiveShareActive(
  token: string,
  applicant: Applicant,
  active: boolean
): Promise<void> {
  return syncApplicantLiveShare(token, applicant, active);
}

export async function createSupervisorLiveShare(
  ownerUid: string,
  params: {
    applicants: Applicant[];
    positions: InternshipPosition[];
    positionFilter: string;
    scopeLabel: string;
  }
): Promise<string> {
  const token = generateShareToken(24);
  const path = `${SUPERVISOR_COLLECTION}/${token}`;
  const payload = sanitizeSupervisorPayload(params);
  try {
    await setDoc(doc(db, SUPERVISOR_COLLECTION, token), {
      ownerUid,
      ...payload,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return token;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncSupervisorLiveShare(
  token: string,
  params: {
    applicants: Applicant[];
    positions: InternshipPosition[];
    positionFilter: string;
    scopeLabel: string;
  },
  active = true
): Promise<void> {
  const path = `${SUPERVISOR_COLLECTION}/${token}`;
  const payload = sanitizeSupervisorPayload(params);
  try {
    await updateDoc(doc(db, SUPERVISOR_COLLECTION, token), {
      ...payload,
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeApplicantLiveShare(
  token: string,
  onUpdate: (snapshot: ApplicantShareSnapshot | null, updatedAtIso: string | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `${APPLICANT_COLLECTION}/${token}`;
  return onSnapshot(
    doc(db, APPLICANT_COLLECTION, token),
    (docSnap) => {
      if (!docSnap.exists()) {
        onUpdate(null, null);
        return;
      }
      const data = docSnap.data();
      if (data.active === false) {
        onUpdate(null, null);
        return;
      }
      const updatedIso = timestampToIso(data.updatedAt);
      const snapshot: ApplicantShareSnapshot = {
        kind: 'applicant',
        applicant: {
          id: Number(data.applicantId || 0),
          fullName: String(data.fullName || ''),
          fullNameTh: String(data.fullNameTh || ''),
          nickname: String(data.nickname || ''),
          nicknameTh: String(data.nicknameTh || ''),
          position: String(data.position || ''),
          positionTh: String(data.positionTh || ''),
          status: safeStatus(data.status as ApplicantStatus),
          notes: String(data.notes || ''),
          notesTh: String(data.notesTh || ''),
          appliedDate: String(data.appliedDate || ''),
          lastUpdated: String(data.lastUpdated || ''),
        },
        generatedAt: updatedIso.slice(0, 10),
      };
      onUpdate(snapshot, updatedIso);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeSupervisorLiveShare(
  token: string,
  onUpdate: (snapshot: SupervisorShareSnapshot | null, updatedAtIso: string | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `${SUPERVISOR_COLLECTION}/${token}`;
  return onSnapshot(
    doc(db, SUPERVISOR_COLLECTION, token),
    (docSnap) => {
      if (!docSnap.exists()) {
        onUpdate(null, null);
        return;
      }
      const data = docSnap.data();
      if (data.active === false) {
        onUpdate(null, null);
        return;
      }
      const updatedIso = timestampToIso(data.updatedAt);
      const snapshot: SupervisorShareSnapshot = {
        kind: 'supervisor',
        scopeLabel: String(data.scopeLabel || ''),
        positionFilter: String(data.positionFilter || 'ALL'),
        applicants: Array.isArray(data.applicants) ? data.applicants : [],
        positions: Array.isArray(data.positions) ? data.positions : [],
        generatedAt: updatedIso.slice(0, 10),
      };
      onUpdate(snapshot, updatedIso);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
