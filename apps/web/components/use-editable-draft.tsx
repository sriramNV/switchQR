'use client';

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react';
import { DemoApiError } from '../lib/demo-api';
import { checkDemoAvailability } from '../lib/demo-availability';
import {
  EDITABLE_DRAFT_ENTRY_PATHS,
  draftDeadline,
  readDraft,
  removeDraft,
  writeDraft,
  type EditableDraft,
} from '../lib/editable-draft';
import { INVALID_ADDRESS_MESSAGE, validateAddress } from '../lib/qr-encoder';
import {
  DRAFT_CLEAR_FAILED,
  DRAFT_EXPIRED_CLEANUP_FAILED,
  DRAFT_LOGIN_STORAGE_FAILED,
  DRAFT_RETURN_CLEANUP_FAILED,
  DRAFT_START_FAILED,
  DRAFT_STORAGE_UNAVAILABLE,
  destinationHost,
  expiredNotice,
  hidesDraftAddress,
  inspectReturnDraft,
  invalidNotice,
  loadCurrentWorkspace,
  type DraftFlow,
  type Mode,
  type ReturnInspection,
} from './editable-draft-flow';
import { DraftPanel, EntryPanel } from './editable-draft-panels';
import { useDemoAvailability } from './use-demo-availability';
import { useDraftClock } from './use-draft-clock';
import { useDraftReview } from './use-draft-review';

export interface UseEditableDraftOptions {
  address: string;
  mode: Mode;
  formRef: RefObject<HTMLDivElement | null>;
  setAddress: Dispatch<SetStateAction<string>>;
  setMode: Dispatch<SetStateAction<Mode>>;
  resetQrOptions: () => void;
  clearPreview: () => void;
  invalidateExport: () => void;
  cancelPendingExport: () => void;
}

export interface EditableDraftController {
  addressHidden: boolean;
  entryError: string | null;
  draftPanel: ReactNode;
  entryPanel: ReactNode;
  onAddressChange: (next: string) => void;
  onModeChange: (next: string) => void;
}

export function useEditableDraft({
  address,
  mode,
  formRef,
  setAddress,
  setMode,
  resetQrOptions,
  clearPreview,
  invalidateExport,
  cancelPendingExport,
}: UseEditableDraftOptions): EditableDraftController {
  const [draftFlow, setDraftFlow] = useState<DraftFlow>({ status: 'idle' });
  const [entryError, setEntryError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [startingRoute, setStartingRoute] = useState<'login' | 'signup' | null>(null);
  const { demoAvailability, availabilitySeq, setAvailability, retryDemoAvailability } =
    useDemoAvailability();
  const draftFlowRef = useRef(draftFlow);
  const draftOp = useRef(0);
  const startingRef = useRef(false);
  const addressRef = useRef(address);
  addressRef.current = address;
  const startAttemptRef = useRef<{
    route: 'login' | 'signup';
    destination: string;
    startedAt: number;
  } | null>(null);
  const focusReviewRef = useRef(false);
  const reviewHeadingRef = useRef<HTMLHeadingElement>(null);
  const confirmedHeadingRef = useRef<HTMLHeadingElement>(null);
  const reviewRetryRef = useRef<HTMLButtonElement>(null);
  const noticeHeadingRef = useRef<HTMLParagraphElement>(null);
  const entryStartRef = useRef<HTMLButtonElement>(null);
  const availabilityRetryRef = useRef<HTMLButtonElement>(null);
  const restoreAvailabilityFocusRef = useRef(false);
  draftFlowRef.current = draftFlow;

  const setFlow = (next: DraftFlow) => {
    draftFlowRef.current = next;
    setDraftFlow(next);
  };

  const {
    resetReviewTracking,
    clearRetryConfirm,
    restoreReviewRetryFocus,
    expireReviewIfDue,
    recheckReviewSession,
    confirmDestination,
    retryReviewCheck,
  } = useDraftReview({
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
  });

  const revealReview = (draft: EditableDraft) => {
    resetReviewTracking();
    clearRetryConfirm();
    invalidateExport();
    setAddress(draft.destination);
    setMode('editable');
    resetQrOptions();
    clearPreview();
    setEntryError(null);
    setStartError(null);
    focusReviewRef.current = true;
    setFlow({ status: 'review', draft });
  };

  const handleReturnLoss = (inspection: Exclude<ReturnInspection, { result: 'ok' }>): void => {
    if (inspection.result === 'unavailable' || inspection.result === 'cleanup-failed') {
      setFlow({
        status: 'storage-error',
        message:
          inspection.result === 'unavailable' ? DRAFT_STORAGE_UNAVAILABLE : DRAFT_CLEAR_FAILED,
        retry: 'restore',
      });
      return;
    }
    if (inspection.result === 'missing') {
      setFlow({ status: 'idle' });
      return;
    }
    if (inspection.result === 'expired') {
      setFlow({ status: 'notice', ...expiredNotice() });
      return;
    }
    if (inspection.result === 'invalid') {
      setFlow({ status: 'notice', ...invalidNotice(inspection.reason ?? 'invalid') });
      return;
    }
    setFlow({
      status: 'notice',
      tone: 'error',
      title: 'Editable draft could not be restored',
      body: 'The saved draft was for an entry step and was cleared. Enter the address again to start a fresh draft.',
    });
  };

  const runReturn = async () => {
    const op = ++draftOp.current;
    resetReviewTracking();
    setStartingRoute(null);
    startingRef.current = false;

    const started = inspectReturnDraft();
    if (started.result !== 'ok') {
      handleReturnLoss(started);
      return;
    }
    setMode('editable');
    setFlow({ status: 'checking', draft: started.draft });
    const availabilitySeqAt = ++availabilitySeq.current;
    const availability = await checkDemoAvailability(true);
    if (op !== draftOp.current) return;
    if (availabilitySeqAt === availabilitySeq.current) setAvailability(availability);
    if (availability === 'error') {
      setFlow({ status: 'temp-error', source: 'return', draft: started.draft });
      return;
    }
    if (availability !== 'available') {
      if (!removeDraft()) {
        setFlow({
          status: 'storage-error',
          message: DRAFT_CLEAR_FAILED,
          retry: 'restore',
        });
        return;
      }
      setFlow({
        status: 'notice',
        tone: 'warning',
        title: 'Demo entry is not available',
        body: 'Demo access is not enabled on this server. The saved draft was cleared. Enter the address again to start a fresh draft.',
      });
      return;
    }
    const beforeRequest = inspectReturnDraft();
    if (beforeRequest.result !== 'ok') {
      handleReturnLoss(beforeRequest);
      return;
    }
    let workspace;
    try {
      workspace = await loadCurrentWorkspace();
    } catch (caught) {
      if (op !== draftOp.current) return;
      const afterError = inspectReturnDraft();
      if (afterError.result !== 'ok') {
        handleReturnLoss(afterError);
        return;
      }
      if (caught instanceof DemoApiError && caught.status === 401) {
        setFlow({ status: 'unauthorized', draft: afterError.draft });
        return;
      }
      if (
        (caught instanceof DemoApiError &&
          caught.status === 200 &&
          caught.code === 'INVALID_RESPONSE') ||
        (caught instanceof DemoApiError && caught.status === 403)
      ) {
        if (!removeDraft()) {
          setFlow({
            status: 'storage-error',
            message: DRAFT_CLEAR_FAILED,
            retry: 'restore',
          });
          return;
        }
        setFlow({
          status: 'notice',
          tone: 'warning',
          title: 'Draft not restored',
          body:
            caught.status === 403
              ? 'The demo server rejected this page, so the editable draft was cleared. Enter the address again to start a fresh draft.'
              : 'The demo server returned an unexpected workspace, so the editable draft was cleared. Enter the address again to start a fresh draft.',
        });
        return;
      }
      setFlow({ status: 'temp-error', source: 'return', draft: afterError.draft });
      return;
    }
    if (op !== draftOp.current) return;
    const afterWorkspace = inspectReturnDraft();
    if (afterWorkspace.result !== 'ok') {
      handleReturnLoss(afterWorkspace);
      return;
    }
    if (workspace.workspace !== 'personal') {
      if (!removeDraft()) {
        setFlow({
          status: 'storage-error',
          message: DRAFT_CLEAR_FAILED,
          retry: 'restore',
        });
        return;
      }
      setFlow({
        status: 'notice',
        tone: 'warning',
        title: 'Draft not restored',
        body: 'The current demo workspace is not the personal Free workspace, so the editable draft was cleared. Enter the address again to start a fresh draft.',
      });
      return;
    }
    if (!removeDraft()) {
      setFlow({
        status: 'storage-error',
        message: DRAFT_RETURN_CLEANUP_FAILED,
        retry: 'cleanup-return',
        draft: afterWorkspace.draft,
      });
      return;
    }
    revealReview(afterWorkspace.draft);
  };

  const initializeFromStorage = () => {
    resetReviewTracking();
    const read = readDraft();
    if (read.status === 'unavailable') {
      setFlow({
        status: 'storage-error',
        message: DRAFT_STORAGE_UNAVAILABLE,
        retry: 'restore',
      });
      return;
    }
    if (read.status === 'missing') {
      setFlow({ status: 'idle' });
      return;
    }
    if (read.status === 'invalid') {
      if (!removeDraft()) {
        setFlow({
          status: 'storage-error',
          message: DRAFT_CLEAR_FAILED,
          retry: 'restore',
        });
        return;
      }
      setFlow({ status: 'notice', ...invalidNotice(read.reason) });
      return;
    }
    if (read.draft.stage === 'returning') {
      void runReturn();
      return;
    }
    if (!removeDraft()) {
      setFlow({
        status: 'storage-error',
        message: DRAFT_CLEAR_FAILED,
        retry: 'restore',
      });
      return;
    }
    setFlow({
      status: 'notice',
      tone: 'error',
      title: 'Editable draft could not be restored',
      body: 'The saved draft was for an entry step and was cleared. Enter the address again to start a fresh draft.',
    });
  };

  const logInAgain = () => {
    const flow = draftFlowRef.current;
    if (flow.status !== 'unauthorized') return;
    if (Date.now() >= draftDeadline(flow.draft)) {
      if (!removeDraft()) {
        setFlow({
          status: 'storage-error',
          message: DRAFT_CLEAR_FAILED,
          retry: 'restore',
        });
        return;
      }
      setFlow({ status: 'notice', ...expiredNotice() });
      return;
    }
    const nextDraft: EditableDraft = { ...flow.draft, stage: 'login' };
    if (writeDraft(nextDraft)) {
      window.location.replace(EDITABLE_DRAFT_ENTRY_PATHS.login);
      return;
    }
    setFlow({
      status: 'storage-error',
      message: DRAFT_LOGIN_STORAGE_FAILED,
      retry: 'relogin',
      draft: flow.draft,
    });
  };

  const discardActiveDraft = () => {
    const flow = draftFlowRef.current;
    startAttemptRef.current = null;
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
        draft:
          flow.status === 'temp-error' || flow.status === 'unauthorized' ? flow.draft : undefined,
      });
      return;
    }
    setFlow({ status: 'idle' });
    formRef.current?.querySelector<HTMLInputElement>('input[name="destination"]')?.focus();
  };

  const retryStorage = () => {
    const flow = draftFlowRef.current;
    if (flow.status !== 'storage-error') return;
    if (flow.retry === 'confirm-cleanup' && flow.draft) {
      if (Date.now() >= draftDeadline(flow.draft)) {
        draftOp.current += 1;
        resetReviewTracking();
        invalidateExport();
        setAddress('');
        setEntryError(null);
        setStartError(null);
        clearPreview();
        if (removeDraft()) setFlow({ status: 'notice', ...expiredNotice() });
        else {
          setFlow({
            status: 'storage-error',
            message: DRAFT_EXPIRED_CLEANUP_FAILED,
            retry: 'restore',
          });
        }
        return;
      }
      setFlow({
        status: 'review',
        draft: { ...flow.draft, destination: addressRef.current },
      });
      void confirmDestination();
      return;
    }
    if (flow.retry === 'cleanup-return' && flow.draft) {
      if (Date.now() >= draftDeadline(flow.draft)) {
        if (removeDraft()) setFlow({ status: 'notice', ...expiredNotice() });
        else {
          setFlow({
            status: 'storage-error',
            message: DRAFT_EXPIRED_CLEANUP_FAILED,
            retry: 'restore',
          });
        }
        return;
      }
      // Re-read and re-check the session; cleanup alone must not reveal the draft.
      void runReturn();
      return;
    }
    if (flow.retry === 'relogin' && flow.draft) {
      if (Date.now() >= draftDeadline(flow.draft)) {
        if (removeDraft()) setFlow({ status: 'notice', ...expiredNotice() });
        else {
          setFlow({
            status: 'storage-error',
            message: DRAFT_EXPIRED_CLEANUP_FAILED,
            retry: 'restore',
          });
        }
        return;
      }
      const nextDraft: EditableDraft = { ...flow.draft, stage: 'login' };
      if (writeDraft(nextDraft)) {
        window.location.replace(EDITABLE_DRAFT_ENTRY_PATHS.login);
        return;
      }
      setFlow({
        status: 'storage-error',
        message: DRAFT_LOGIN_STORAGE_FAILED,
        retry: 'relogin',
        draft: flow.draft,
      });
      return;
    }
    if (flow.retry === 'discard') {
      if (removeDraft()) setFlow({ status: 'idle' });
      return;
    }
    initializeFromStorage();
  };

  const startDraft = (route: 'login' | 'signup') => {
    if (startingRef.current || mode !== 'editable' || demoAvailability !== 'available') return;
    const currentStatus = draftFlowRef.current.status;
    if (currentStatus !== 'idle' && currentStatus !== 'notice') return;
    const validation = validateAddress(address);
    if (validation.status !== 'valid') {
      setEntryError(INVALID_ADDRESS_MESSAGE);
      formRef.current?.querySelector<HTMLInputElement>('input[name="destination"]')?.focus();
      return;
    }
    setEntryError(null);
    setStartError(null);
    const savedAttempt = startAttemptRef.current;
    const attempt =
      savedAttempt && savedAttempt.route === route && savedAttempt.destination === validation.value
        ? savedAttempt
        : { route, destination: validation.value, startedAt: Date.now() };
    startAttemptRef.current = attempt;
    if (
      !writeDraft({
        destination: validation.value,
        startedAt: attempt.startedAt,
        stage: route,
      })
    ) {
      setStartError(DRAFT_START_FAILED);
      return;
    }
    startAttemptRef.current = null;
    startingRef.current = true;
    setStartingRoute(route);
    window.location.replace(EDITABLE_DRAFT_ENTRY_PATHS[route]);
  };

  const expireTrackedDraft = () => {
    const flow = draftFlowRef.current;
    if (
      flow.status === 'review' ||
      flow.status === 'review-checking' ||
      (flow.status === 'temp-error' && flow.source === 'review')
    ) {
      expireReviewIfDue();
      return;
    }
    if (
      flow.status === 'checking' ||
      flow.status === 'unauthorized' ||
      (flow.status === 'temp-error' && flow.source === 'return')
    ) {
      if (Date.now() < draftDeadline(flow.draft)) return;
      draftOp.current += 1;
      resetReviewTracking();
      invalidateExport();
      if (!removeDraft()) {
        setFlow({
          status: 'storage-error',
          message: DRAFT_EXPIRED_CLEANUP_FAILED,
          retry: 'restore',
        });
        return;
      }
      setFlow({ status: 'notice', ...expiredNotice() });
      return;
    }
    if (flow.status === 'storage-error' && flow.draft) {
      if (Date.now() < draftDeadline(flow.draft)) return;
      draftOp.current += 1;
      resetReviewTracking();
      invalidateExport();
      setAddress('');
      setEntryError(null);
      setStartError(null);
      clearPreview();
      if (!removeDraft()) {
        setFlow({
          status: 'storage-error',
          message: DRAFT_EXPIRED_CLEANUP_FAILED,
          retry: 'restore',
        });
        return;
      }
      setFlow({ status: 'notice', ...expiredNotice() });
    }
  };

  const reviewDraft =
    draftFlow.status === 'review' ||
    draftFlow.status === 'review-checking' ||
    (draftFlow.status === 'temp-error' && draftFlow.source === 'review')
      ? draftFlow.draft
      : null;
  const trackedDraft =
    reviewDraft ??
    (draftFlow.status === 'checking' ||
    draftFlow.status === 'unauthorized' ||
    draftFlow.status === 'temp-error' ||
    (draftFlow.status === 'storage-error' && draftFlow.draft)
      ? draftFlow.draft
      : null);
  const trackedStartedAt = trackedDraft?.startedAt ?? null;
  const clock = useDraftClock(trackedStartedAt, expireTrackedDraft);

  useEffect(() => {
    initializeFromStorage();
    return () => {
      draftOp.current += 1;
      resetReviewTracking();
      cancelPendingExport();
    };
    // Startup restore runs once for this page instance.
  }, []);

  useEffect(() => {
    if (!reviewDraft) return;
    if (draftFlow.status === 'review' && focusReviewRef.current) {
      focusReviewRef.current = false;
      reviewHeadingRef.current?.focus();
    }
  }, [draftFlow.status, reviewDraft]);

  useEffect(() => {
    if (draftFlow.status === 'confirmed') confirmedHeadingRef.current?.focus();
  }, [draftFlow.status]);

  useEffect(() => {
    if (draftFlow.status === 'notice') noticeHeadingRef.current?.focus();
  }, [draftFlow]);

  useEffect(() => {
    if (draftFlow.status !== 'temp-error' || draftFlow.source !== 'review') return;
    if (!restoreReviewRetryFocus.current) return;
    restoreReviewRetryFocus.current = false;
    reviewRetryRef.current?.focus();
  }, [draftFlow, restoreReviewRetryFocus]);

  useEffect(() => {
    if (!restoreAvailabilityFocusRef.current || demoAvailability === 'loading') return;
    restoreAvailabilityFocusRef.current = false;
    if (mode !== 'editable' || (draftFlow.status !== 'idle' && draftFlow.status !== 'notice')) {
      return;
    }
    if (demoAvailability === 'error') availabilityRetryRef.current?.focus();
    else if (demoAvailability === 'available') entryStartRef.current?.focus();
    else formRef.current?.querySelector<HTMLInputElement>('input[name="destination"]')?.focus();
  }, [demoAvailability, draftFlow.status, mode]);

  useEffect(() => {
    const onResume = () => {
      if (document.visibilityState === 'hidden') return;
      if (expireReviewIfDue()) return;
      expireTrackedDraft();
      const flow = draftFlowRef.current;
      if (flow.status === 'review') {
        void recheckReviewSession();
        return;
      }
      if (
        flow.status === 'checking' ||
        flow.status === 'unauthorized' ||
        (flow.status === 'temp-error' && flow.source === 'return')
      ) {
        const read = readDraft();
        if (read.status === 'unavailable') {
          draftOp.current += 1;
          setFlow({
            status: 'storage-error',
            message: DRAFT_STORAGE_UNAVAILABLE,
            retry: 'restore',
          });
          return;
        }
        if (read.status === 'missing') {
          draftOp.current += 1;
          setFlow({ status: 'idle' });
          return;
        }
        if (read.status === 'invalid') {
          draftOp.current += 1;
          if (!removeDraft()) {
            setFlow({
              status: 'storage-error',
              message: DRAFT_CLEAR_FAILED,
              retry: 'restore',
            });
            return;
          }
          setFlow({ status: 'notice', ...invalidNotice(read.reason) });
          return;
        }
        if (read.draft.stage !== 'returning') {
          draftOp.current += 1;
          if (!removeDraft()) {
            setFlow({
              status: 'storage-error',
              message: DRAFT_CLEAR_FAILED,
              retry: 'restore',
            });
            return;
          }
          setFlow({
            status: 'notice',
            tone: 'error',
            title: 'Editable draft could not be restored',
            body: 'The saved draft was for an entry step and was cleared. Enter the address again to start a fresh draft.',
          });
          return;
        }
        if (Date.now() >= draftDeadline(read.draft)) {
          draftOp.current += 1;
          if (!removeDraft()) {
            setFlow({
              status: 'storage-error',
              message: DRAFT_EXPIRED_CLEANUP_FAILED,
              retry: 'restore',
            });
            return;
          }
          setFlow({ status: 'notice', ...expiredNotice() });
        }
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onResume();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) {
        onResume();
        return;
      }
      draftOp.current += 1;
      resetReviewTracking();
      invalidateExport();
      setStartingRoute(null);
      startingRef.current = false;
      startAttemptRef.current = null;
      setAddress('');
      setEntryError(null);
      setStartError(null);
      setMode('static');
      resetQrOptions();
      clearPreview();
      initializeFromStorage();
    };
    const onPageHide = () => {
      draftOp.current += 1;
      resetReviewTracking();
      cancelPendingExport();
      setAddress('');
      setEntryError(null);
      clearPreview();
      setFlow({ status: 'idle' });
    };
    window.addEventListener('focus', onResume);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onResume);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // Handlers read current state through refs.
  }, []);

  const cancelDraftForInput = () => {
    draftOp.current += 1;
    resetReviewTracking();
    if (!removeDraft()) {
      setFlow({
        status: 'storage-error',
        message: DRAFT_CLEAR_FAILED,
        retry: 'discard',
      });
      return;
    }
    setFlow({ status: 'idle' });
  };

  const retryEntryAvailability = () => {
    restoreAvailabilityFocusRef.current = true;
    retryDemoAvailability();
  };

  const onAddressChange = (next: string) => {
    setAddress(next);
    setEntryError(null);
    setStartError(null);
    startAttemptRef.current = null;
    const flow = draftFlowRef.current;
    clearRetryConfirm();
    if (
      flow.status === 'checking' ||
      flow.status === 'unauthorized' ||
      flow.status === 'temp-error' ||
      flow.status === 'storage-error'
    ) {
      cancelDraftForInput();
    } else if (flow.status === 'review-checking' && flow.confirming) {
      resetReviewTracking();
      setFlow({ status: 'review', draft: { ...flow.draft, destination: next } });
    } else if (flow.status === 'review') {
      setFlow({ status: 'review', draft: { ...flow.draft, destination: next } });
    } else if (flow.status === 'confirmed') {
      setFlow({ status: 'idle' });
    }
    invalidateExport();
  };

  const onModeChange = (next: string) => {
    if (next !== 'static' && next !== 'editable') return;
    setEntryError(null);
    setStartError(null);
    startAttemptRef.current = null;
    const flow = draftFlowRef.current;
    if (next !== 'editable' && flow.status !== 'idle') {
      resetReviewTracking();
      draftOp.current += 1;
      if (!removeDraft()) {
        setFlow({
          status: 'storage-error',
          message: DRAFT_CLEAR_FAILED,
          retry: 'discard',
        });
      } else {
        setFlow({ status: 'idle' });
      }
    } else if (next === 'editable' && flow.status === 'notice') {
      setFlow({ status: 'idle' });
    }
    if (next !== 'editable' && hidesDraftAddress(flow)) setAddress('');
    setMode(next);
    invalidateExport();
  };

  const reviewRemaining = reviewDraft ? Math.max(0, draftDeadline(reviewDraft) - clock) : 0;
  const addressHidden = hidesDraftAddress(draftFlow);
  const shownAddress = addressHidden ? '' : address;
  const validation = validateAddress(shownAddress);
  const destination = validation.status === 'valid' ? destinationHost(validation.value) : null;
  const freshEntryAllowed =
    mode === 'editable' && (draftFlow.status === 'idle' || draftFlow.status === 'notice');

  const draftPanel = (
    <DraftPanel
      flow={draftFlow}
      destination={destination}
      reviewRemaining={reviewRemaining}
      reviewHeadingRef={reviewHeadingRef}
      confirmedHeadingRef={confirmedHeadingRef}
      reviewRetryRef={reviewRetryRef}
      noticeHeadingRef={noticeHeadingRef}
      onRetryStorage={retryStorage}
      onLogInAgain={logInAgain}
      onDiscard={discardActiveDraft}
      onTryReturn={() => void runReturn()}
      onRetryReviewCheck={retryReviewCheck}
      onConfirm={() => void confirmDestination()}
    />
  );

  const entryPanel = (
    <EntryPanel
      freshEntryAllowed={freshEntryAllowed}
      demoAvailability={demoAvailability}
      startingRoute={startingRoute}
      startError={startError}
      entryStartRef={entryStartRef}
      availabilityRetryRef={availabilityRetryRef}
      onRetryAvailability={retryEntryAvailability}
      onStartDraft={startDraft}
    />
  );

  return {
    addressHidden,
    entryError,
    draftPanel,
    entryPanel,
    onAddressChange,
    onModeChange,
  };
}
