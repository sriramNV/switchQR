import { validateAddress } from './qr-encoder';

export const EDITABLE_DRAFT_STORAGE_KEY = 'switchqr.editable.website.v1';
export const EDITABLE_DRAFT_LIFETIME_MS = 900_000;

export const EDITABLE_DRAFT_ENTRY_PATHS = {
  login: '/login/',
  signup: '/signup/',
} as const;

/** Routes that belong to the draft flow; stale drafts clear everywhere else. */
export const EDITABLE_DRAFT_ROUTES: ReadonlySet<string> = new Set([
  '/',
  ...Object.values(EDITABLE_DRAFT_ENTRY_PATHS).flatMap(path => [path, path.slice(0, -1)]),
]);

export type EditableDraftStage = 'login' | 'signup' | 'returning';

export interface EditableDraft {
  destination: string;
  startedAt: number;
  stage: EditableDraftStage;
}

export type EditableDraftRead =
  | { status: 'missing' }
  | { status: 'valid'; draft: EditableDraft }
  | { status: 'invalid'; reason: 'expired' | 'invalid' }
  | { status: 'unavailable' };

const STAGES: readonly EditableDraftStage[] = ['login', 'signup', 'returning'];

function isStage(value: unknown): value is EditableDraftStage {
  return typeof value === 'string' && STAGES.includes(value as EditableDraftStage);
}

function parseDraft(raw: string, now: number): EditableDraftRead {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { status: 'invalid', reason: 'invalid' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { status: 'invalid', reason: 'invalid' };
  }
  const record = data as Record<string, unknown>;
  const keys = Object.keys(record);
  if (
    keys.length !== 3 ||
    !keys.every(key => key === 'destination' || key === 'startedAt' || key === 'stage')
  ) {
    return { status: 'invalid', reason: 'invalid' };
  }
  const { destination, startedAt, stage } = record;
  if (typeof destination !== 'string' || typeof startedAt !== 'number' || !isStage(stage)) {
    return { status: 'invalid', reason: 'invalid' };
  }
  const validation = validateAddress(destination);
  if (validation.status !== 'valid' || validation.value !== destination) {
    return { status: 'invalid', reason: 'invalid' };
  }
  if (!Number.isInteger(startedAt) || startedAt < 0 || startedAt > now) {
    return { status: 'invalid', reason: 'invalid' };
  }
  if (now - startedAt >= EDITABLE_DRAFT_LIFETIME_MS) {
    return { status: 'invalid', reason: 'expired' };
  }
  return { status: 'valid', draft: { destination, startedAt, stage } };
}

/** Read and validate the single browser draft without extending its lifetime. */
export function readDraft(now = Date.now()): EditableDraftRead {
  if (typeof window === 'undefined') return { status: 'unavailable' };
  let raw: string | null;
  try {
    raw = window.sessionStorage.getItem(EDITABLE_DRAFT_STORAGE_KEY);
  } catch {
    return { status: 'unavailable' };
  }
  if (raw === null) return { status: 'missing' };
  return parseDraft(raw, now);
}

export function writeDraft(draft: EditableDraft): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.sessionStorage.setItem(
      EDITABLE_DRAFT_STORAGE_KEY,
      JSON.stringify({
        destination: draft.destination,
        startedAt: draft.startedAt,
        stage: draft.stage,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Remove only the versioned draft key. */
export function removeDraft(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.sessionStorage.removeItem(EDITABLE_DRAFT_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function draftDeadline(draft: EditableDraft): number {
  return draft.startedAt + EDITABLE_DRAFT_LIFETIME_MS;
}
