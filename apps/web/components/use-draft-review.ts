'use client';

import { useRef, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { draftDeadline, removeDraft } from '../lib/editable-draft';
import { INVALID_ADDRESS_MESSAGE, validateAddress } from '../lib/qr-encoder';
import {
  DRAFT_CLEAR_FAILED,
  DRAFT_CONFIRM_CLEANUP_FAILED,
  DRAFT_EXPIRED_CLEANUP_FAILED,
  REVIEW_SESSION_CHANGED,
  expiredNotice,
  loadCurrentWorkspace,
  reviewSessionLoss,
  type DraftFlow,
} from './editable-draft-flow';

interface UseDraftReviewOptions {
  draftFlowRef: RefObject<DraftFlow>;
  draftOp: RefObject<number>;
  addressRef: RefObject<string>;
  focusReviewRef: RefObject<boolean>;
  formRef: RefObject<HTMLDivElement | null>;
  setFlow: (next: DraftFlow) => void;
  setAddress: Dispatch<SetStateAction<string>>;
  setEntryError: Dispatch<SetStateAction<string | null>>;
  clearPreview: () => void;
  invalidateExport: () => void;
}

export function useDraftReview({
  draftFlowRef,
  draftOp,
  addressRef,
  focusReviewRef,
  formRef,
  setFlow,
  setAddress,
  setEntryError,
  clearPreview,
  invalidateExport,
}: UseDraftReviewOptions) {
  const reviewToken = useRef(0);
  const reviewInFlight = useRef(false);
  const reviewRetryConfirm = useRef(false);
  const restoreReviewRetryFocus = useRef(false);

  const resetReviewTracking = () => {
    reviewToken.current += 1;
    reviewInFlight.current = false;
  };

  const clearRetryConfirm = () => {
    reviewRetryConfirm.current = false;
  };

  const endReviewForSession = (title: string, body: string) => {
    resetReviewTracking();
    draftOp.current += 1;
    invalidateExport();
    setAddress('');
    setEntryError(null);
    clearPreview();
    if (!removeDraft()) {
      setFlow({
        status: 'storage-error',
        message: DRAFT_CLEAR_FAILED,
        retry: 'discard',
      });
      return;
    }
    setFlow({ status: 'notice', tone: 'warning', title, body });
  };

  const expireReviewIfDue = (): boolean => {
    const flow = draftFlowRef.current;
    if (
      flow.status === 'review' ||
      flow.status === 'review-checking' ||
      (flow.status === 'temp-error' && flow.source === 'review')
    ) {
      if (Date.now() < draftDeadline(flow.draft)) return false;
      resetReviewTracking();
      draftOp.current += 1;
      invalidateExport();
      setAddress('');
      setEntryError(null);
      clearPreview();
      if (!removeDraft()) {
        setFlow({
          status: 'storage-error',
          message: DRAFT_EXPIRED_CLEANUP_FAILED,
          retry: 'restore',
        });
        return true;
      }
      setFlow({ status: 'notice', ...expiredNotice() });
      return true;
    }
    return false;
  };

  const recheckReviewSession = async () => {
    const flow = draftFlowRef.current;
    if (flow.status !== 'review' || reviewInFlight.current) return;
    if (expireReviewIfDue()) return;
    reviewInFlight.current = true;
    reviewRetryConfirm.current = false;
    const token = ++reviewToken.current;
    setFlow({ status: 'review-checking', draft: flow.draft, confirming: false });
    try {
      const workspace = await loadCurrentWorkspace();
      if (token !== reviewToken.current) return;
      if (draftFlowRef.current.status !== 'review-checking') return;
      if (Date.now() >= draftDeadline(flow.draft)) {
        expireReviewIfDue();
        return;
      }
      if (workspace.workspace !== 'personal') {
        endReviewForSession(REVIEW_SESSION_CHANGED.title, REVIEW_SESSION_CHANGED.body);
        return;
      }
      reviewInFlight.current = false;
      focusReviewRef.current = true;
      setFlow({
        status: 'review',
        draft: { ...flow.draft, destination: addressRef.current },
      });
    } catch (caught) {
      if (token !== reviewToken.current) return;
      if (draftFlowRef.current.status !== 'review-checking') return;
      reviewInFlight.current = false;
      const loss = reviewSessionLoss(caught);
      if (loss) {
        endReviewForSession(loss.title, loss.body);
        return;
      }
      setFlow({ status: 'temp-error', source: 'review', draft: flow.draft });
    }
  };

  const confirmDestination = async () => {
    const flow = draftFlowRef.current;
    if (flow.status !== 'review' || reviewInFlight.current) return;
    if (expireReviewIfDue()) return;
    const validation = validateAddress(addressRef.current);
    if (validation.status !== 'valid') {
      setEntryError(INVALID_ADDRESS_MESSAGE);
      formRef.current?.querySelector<HTMLInputElement>('input[name="destination"]')?.focus();
      return;
    }
    setEntryError(null);
    reviewInFlight.current = true;
    reviewRetryConfirm.current = true;
    const token = ++reviewToken.current;
    const destination = validation.value;
    setFlow({ status: 'review-checking', draft: flow.draft, confirming: true });
    try {
      const workspace = await loadCurrentWorkspace();
      if (token !== reviewToken.current) return;
      if (draftFlowRef.current.status !== 'review-checking') return;
      if (Date.now() >= draftDeadline(flow.draft)) {
        expireReviewIfDue();
        return;
      }
      if (workspace.workspace !== 'personal') {
        endReviewForSession(REVIEW_SESSION_CHANGED.title, REVIEW_SESSION_CHANGED.body);
        return;
      }
      const latest = validateAddress(addressRef.current);
      if (latest.status !== 'valid' || latest.value !== destination) {
        reviewInFlight.current = false;
        setFlow({
          status: 'review',
          draft: { ...flow.draft, destination: addressRef.current },
        });
        return;
      }
      reviewInFlight.current = false;
      if (!removeDraft()) {
        reviewRetryConfirm.current = false;
        setFlow({
          status: 'storage-error',
          message: DRAFT_CONFIRM_CLEANUP_FAILED,
          retry: 'confirm-cleanup',
          draft: flow.draft,
        });
        return;
      }
      setFlow({ status: 'confirmed' });
    } catch (caught) {
      if (token !== reviewToken.current) return;
      if (draftFlowRef.current.status !== 'review-checking') return;
      reviewInFlight.current = false;
      const loss = reviewSessionLoss(caught);
      if (loss) {
        endReviewForSession(loss.title, loss.body);
        return;
      }
      restoreReviewRetryFocus.current = true;
      setFlow({ status: 'temp-error', source: 'review', draft: flow.draft });
    }
  };

  const retryReviewCheck = () => {
    const flow = draftFlowRef.current;
    if (flow.status !== 'temp-error' || flow.source !== 'review') return;
    if (expireReviewIfDue()) return;
    reviewInFlight.current = false;
    setFlow({ status: 'review', draft: { ...flow.draft, destination: addressRef.current } });
    void (reviewRetryConfirm.current ? confirmDestination() : recheckReviewSession());
  };

  return {
    resetReviewTracking,
    clearRetryConfirm,
    restoreReviewRetryFocus,
    expireReviewIfDue,
    recheckReviewSession,
    confirmDestination,
    retryReviewCheck,
  };
}
