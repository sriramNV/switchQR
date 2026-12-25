import { DemoApiError, loadWorkspace } from '../lib/demo-api';
import { draftDeadline, readDraft, removeDraft, type EditableDraft } from '../lib/editable-draft';
import type { Tone } from './ui/status-badge';

export type Mode = 'static' | 'editable';

export type LossReason = 'expired' | 'invalid';

export type StorageRetry = 'restore' | 'cleanup-return' | 'confirm-cleanup' | 'discard' | 'relogin';

export type DraftFlow =
  | { status: 'idle' }
  | { status: 'checking'; draft: EditableDraft }
  | { status: 'unauthorized'; draft: EditableDraft }
  | { status: 'temp-error'; source: 'return' | 'review'; draft: EditableDraft }
  | {
      status: 'storage-error';
      message: string;
      retry: StorageRetry;
      draft?: EditableDraft;
    }
  | { status: 'notice'; tone: Exclude<Tone, 'neutral' | 'success'>; title: string; body: string }
  | { status: 'review'; draft: EditableDraft }
  | { status: 'review-checking'; draft: EditableDraft; confirming: boolean }
  | { status: 'confirmed' };

/** True while the draft address must stay out of the visible field. */
export function hidesDraftAddress(flow: DraftFlow): boolean {
  return (
    (flow.status === 'review-checking' && !flow.confirming) ||
    (flow.status === 'temp-error' && flow.source === 'review')
  );
}

export const DRAFT_STORAGE_UNAVAILABLE =
  'Draft storage is unavailable in this browser. Allow site storage for this site, then reload the page to restart.';
export const DRAFT_CLEAR_FAILED =
  'Could not clear the saved draft from this tab. Allow site storage for this site, then try again.';
export const DRAFT_RETURN_CLEANUP_FAILED =
  'The saved draft was verified, but it could not be removed from this tab. Allow site storage for this site, then try again.';
export const DRAFT_CONFIRM_CLEANUP_FAILED =
  'The destination was checked, but the saved draft could not be cleared from this tab. Allow site storage for this site, then try again to confirm.';
export const DRAFT_EXPIRED_CLEANUP_FAILED =
  'The draft expired, but it could not be removed from this tab. Allow site storage for this site, then try again.';
export const DRAFT_LOGIN_STORAGE_FAILED =
  'Could not prepare the draft for log in. Allow site storage for this site, then try again.';
export const DRAFT_START_FAILED =
  'Could not keep this website address in this tab. Allow site storage for this site, then try again.';

export function expiredNotice() {
  return {
    tone: 'error' as const,
    title: 'Editable draft expired',
    body: 'The saved draft is more than 15 minutes old and was cleared. Start again with a fresh draft.',
  };
}

export function invalidNotice(reason: LossReason) {
  return reason === 'expired'
    ? expiredNotice()
    : {
        tone: 'error' as const,
        title: 'Editable draft could not be restored',
        body: 'The saved draft was not valid and was cleared. Start again with a fresh draft.',
      };
}

export function formatRemaining(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function destinationHost(value: string): string | null {
  try {
    return new URL(value).host;
  } catch {
    return null;
  }
}

/**
 * A workspace response issued before a change in another tab can arrive after it.
 * Accept a personal result only once a second, fresh read agrees.
 */
export async function loadCurrentWorkspace() {
  const first = await loadWorkspace();
  if (first.workspace !== 'personal') return first;
  const second = await loadWorkspace();
  return second;
}

export const REVIEW_SESSION_ENDED = {
  title: 'Demo session ended',
  body: 'The personal demo session is no longer active, so the editable draft was cleared. Enter the address again to start a fresh draft.',
};
export const REVIEW_SESSION_CHANGED = {
  title: 'Demo session changed',
  body: 'The current demo workspace is not the personal Free workspace, so the editable draft was cleared. Enter the address again to start a fresh draft.',
};

export function reviewSessionLoss(caught: unknown): { title: string; body: string } | null {
  if (!(caught instanceof DemoApiError)) return null;
  if (caught.status === 401) return REVIEW_SESSION_ENDED;
  if (caught.status === 403 || (caught.status === 200 && caught.code === 'INVALID_RESPONSE')) {
    return REVIEW_SESSION_CHANGED;
  }
  return null;
}

export type ReturnInspection =
  | { result: 'ok'; draft: EditableDraft }
  | {
      result: 'unavailable' | 'missing' | 'cleanup-failed' | 'stage' | 'expired' | 'invalid';
      reason?: LossReason;
    };

export function inspectReturnDraft(): ReturnInspection {
  const read = readDraft();
  if (read.status === 'unavailable') return { result: 'unavailable' };
  if (read.status === 'missing') return { result: 'missing' };
  if (read.status === 'invalid') {
    if (!removeDraft()) return { result: 'cleanup-failed' };
    return { result: 'invalid', reason: read.reason };
  }
  if (read.draft.stage !== 'returning') {
    if (!removeDraft()) return { result: 'cleanup-failed' };
    return { result: 'stage' };
  }
  if (Date.now() >= draftDeadline(read.draft)) {
    if (!removeDraft()) return { result: 'cleanup-failed' };
    return { result: 'expired' };
  }
  return { result: 'ok', draft: read.draft };
}
