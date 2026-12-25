'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  draftDeadline,
  readDraft,
  removeDraft,
  writeDraft,
  type EditableDraft,
  type EditableDraftStage,
} from '../lib/editable-draft';
import { checkDemoAvailability, type DemoAvailability } from '../lib/demo-availability';
import { DemoApiError, enterWorkspace } from '../lib/demo-api';
import { Button } from './ui/button';
import { Notice } from './ui/notice';
import { Panel } from './ui/panel';
import { StatusBadge } from './ui/status-badge';
import {
  DRAFT_CLEAR_FAILED,
  DRAFT_EXPIRED_CLEANUP_FAILED,
  DRAFT_STORAGE_UNAVAILABLE,
  invalidNotice,
} from './editable-draft-flow';

type EntryRoute = Extract<EditableDraftStage, 'login' | 'signup'>;

type EntryStatus =
  | 'checking'
  | 'ready'
  | 'no-draft'
  | 'unusable'
  | 'marker-error'
  | 'marker-unavailable'
  | 'storage-error';

type LossReason = 'expired' | 'invalid' | 'mismatch';

const RETURN_WRITE_FAILED =
  'The demo session changed, but the draft could not be kept in this tab. Allow site storage for this site, then try again.';
const RETURN_STORAGE_LOST =
  'The demo session changed, but draft storage became unavailable. Allow site storage for this site, then reload the page to restart.';

function lossNotice(reason: LossReason) {
  if (reason === 'mismatch') {
    return {
      tone: 'error' as const,
      title: 'Editable draft was for a different step',
      body: 'The saved draft does not match this page and was removed. Start again from the generator to enter the address.',
    };
  }
  return invalidNotice(reason);
}

function entryErrorMessage(caught: unknown): string {
  if (caught instanceof DemoApiError && caught.code === 'INVALID_RESPONSE') {
    return 'The demo server returned an unexpected response. Your draft is still in this tab, so you can try again.';
  }
  return 'Could not enter the demo workspace. Your draft is still in this tab, so you can try again.';
}

function tracksExpiry(status: EntryStatus): boolean {
  return (
    status === 'checking' ||
    status === 'ready' ||
    status === 'marker-error' ||
    status === 'marker-unavailable'
  );
}

function markerStatus(result: DemoAvailability): 'ready' | 'marker-error' | 'marker-unavailable' {
  if (result === 'available') return 'ready';
  return result === 'error' ? 'marker-error' : 'marker-unavailable';
}

export function DemoEntryView({ mode }: { mode: EntryRoute }) {
  const [status, setStatus] = useState<EntryStatus>('checking');
  const [draft, setDraft] = useState<EditableDraft | null>(null);
  const [marker, setMarker] = useState<DemoAvailability | null>(null);
  const [lossReason, setLossReason] = useState<LossReason | null>(null);
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const operation = useRef(0);
  const statusRef = useRef<EntryStatus>('checking');
  const pendingReturn = useRef<EditableDraft | null>(null);
  const enterButtonRef = useRef<HTMLButtonElement>(null);
  const restoreEnterFocus = useRef(false);
  const restoreLoadFocus = useRef(false);
  const markerRetryRef = useRef<HTMLButtonElement>(null);
  const storageRetryRef = useRef<HTMLButtonElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const startAgainRef = useRef<HTMLAnchorElement>(null);
  const noDraftGeneratorRef = useRef<HTMLAnchorElement>(null);
  statusRef.current = status;

  function showLoss(reason: LossReason, cleared: boolean): void {
    setDraft(null);
    if (!cleared) {
      setStorageError(reason === 'expired' ? DRAFT_EXPIRED_CLEANUP_FAILED : DRAFT_CLEAR_FAILED);
      setStatus('storage-error');
      return;
    }
    setLossReason(reason);
    setStatus('unusable');
  }

  async function loadEntry(forceMarker: boolean) {
    const op = ++operation.current;
    setErrorMessage(null);
    setStorageError(null);
    setPending(false);
    setLossReason(null);
    setStatus('checking');
    const read = readDraft();
    if (read.status === 'unavailable') {
      setDraft(null);
      setStorageError(DRAFT_STORAGE_UNAVAILABLE);
      setStatus('storage-error');
      return;
    }
    let loss: LossReason | null = null;
    let lossCleared = true;
    if (read.status === 'invalid') {
      loss = read.reason;
      lossCleared = removeDraft();
    } else if (read.status === 'valid' && read.draft.stage !== mode) {
      loss = 'mismatch';
      lossCleared = removeDraft();
    }
    setDraft(read.status === 'valid' && read.draft.stage === mode ? read.draft : null);
    const markerResult = await checkDemoAvailability(forceMarker);
    if (op !== operation.current) return;
    setMarker(markerResult);
    if (loss) {
      showLoss(loss, lossCleared);
      return;
    }
    if (read.status === 'missing') {
      setDraft(null);
      setStatus('no-draft');
      return;
    }
    const latest = readDraft();
    if (latest.status === 'unavailable') {
      setDraft(null);
      setStorageError(DRAFT_STORAGE_UNAVAILABLE);
      setStatus('storage-error');
      return;
    }
    if (latest.status === 'missing') {
      setDraft(null);
      setStatus('no-draft');
      return;
    }
    if (latest.status === 'invalid' || latest.draft.stage !== mode) {
      const reason: LossReason = latest.status === 'invalid' ? latest.reason : 'mismatch';
      showLoss(reason, removeDraft());
      return;
    }
    setDraft(latest.draft);
    setStatus(markerStatus(markerResult));
  }

  // The route is fixed for a page instance; remount covers a route change.
  useEffect(() => {
    void loadEntry(false);
    return () => {
      operation.current += 1;
    };
  }, [mode]);

  useEffect(() => {
    if (!draft) return;
    if (!tracksExpiry(status)) return;
    const expire = () => {
      if (!tracksExpiry(statusRef.current)) return;
      operation.current += 1;
      setPending(false);
      setErrorMessage(null);
      showLoss('expired', removeDraft());
    };
    const remaining = draftDeadline(draft) - Date.now();
    if (remaining <= 0) {
      expire();
      return;
    }
    const timer = window.setTimeout(expire, remaining);
    return () => window.clearTimeout(timer);
  }, [draft, status]);

  useEffect(() => {
    const revalidate = () => {
      const current = statusRef.current;
      if (current !== 'ready' && current !== 'marker-error' && current !== 'marker-unavailable') {
        return;
      }
      const read = readDraft();
      if (read.status === 'unavailable') {
        operation.current += 1;
        setPending(false);
        setDraft(null);
        setStorageError(DRAFT_STORAGE_UNAVAILABLE);
        setStatus('storage-error');
        return;
      }
      if (read.status === 'valid' && read.draft.stage === mode) {
        setDraft(read.draft);
        if (current === 'marker-error' || current === 'marker-unavailable') {
          const op = ++operation.current;
          void checkDemoAvailability(true).then(result => {
            if (op !== operation.current) return;
            setMarker(result);
            setStatus(markerStatus(result));
          });
        }
        return;
      }
      operation.current += 1;
      setPending(false);
      setErrorMessage(null);
      if (read.status === 'missing') {
        setDraft(null);
        setStatus('no-draft');
        return;
      }
      const reason: LossReason = read.status === 'invalid' ? read.reason : 'mismatch';
      showLoss(reason, removeDraft());
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') revalidate();
    };
    window.addEventListener('focus', revalidate);
    window.addEventListener('pageshow', revalidate);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', revalidate);
      window.removeEventListener('pageshow', revalidate);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mode]);

  function leave(withDiscard: boolean, target: '/' | '/demo/'): boolean {
    operation.current += 1;
    setPending(false);
    if (withDiscard && !removeDraft()) {
      setStorageError(DRAFT_CLEAR_FAILED);
      return false;
    }
    window.location.replace(target);
    return true;
  }

  function completeReturning(returning: EditableDraft): void {
    if (Date.now() >= draftDeadline(returning)) {
      pendingReturn.current = null;
      setPending(false);
      showLoss('expired', removeDraft());
      return;
    }
    if (writeDraft(returning)) {
      pendingReturn.current = null;
      window.location.replace('/');
      return;
    }
    pendingReturn.current = returning;
    setPending(false);
    setStorageError(RETURN_WRITE_FAILED);
  }

  async function handleEnter() {
    if (pending || status !== 'ready' || !draft) return;
    if (pendingReturn.current) {
      completeReturning(pendingReturn.current);
      return;
    }
    const current = readDraft();
    if (current.status === 'unavailable') {
      setStorageError(DRAFT_STORAGE_UNAVAILABLE);
      setStatus('storage-error');
      return;
    }
    if (current.status === 'missing') {
      setDraft(null);
      setStatus('no-draft');
      return;
    }
    if (current.status === 'invalid' || current.draft.stage !== mode) {
      const reason: LossReason = current.status === 'invalid' ? current.reason : 'mismatch';
      showLoss(reason, removeDraft());
      return;
    }
    const op = ++operation.current;
    setPending(true);
    setErrorMessage(null);
    setStorageError(null);
    try {
      const result = await enterWorkspace('personal');
      if (op !== operation.current) return;
      if (result.workspace !== 'personal') {
        throw new DemoApiError(
          200,
          'INVALID_RESPONSE',
          'The demo server returned an unexpected response. Try again.',
        );
      }
      const latest = readDraft();
      if (latest.status === 'unavailable') {
        setPending(false);
        setStorageError(RETURN_STORAGE_LOST);
        return;
      }
      if (latest.status === 'missing') {
        setPending(false);
        setDraft(null);
        setStatus('no-draft');
        return;
      }
      if (latest.status === 'invalid' || latest.draft.stage !== mode) {
        setPending(false);
        const reason: LossReason = latest.status === 'invalid' ? latest.reason : 'mismatch';
        showLoss(reason, removeDraft());
        return;
      }
      completeReturning({ ...latest.draft, stage: 'returning' });
    } catch (caught) {
      if (op !== operation.current) return;
      setPending(false);
      const latest = readDraft();
      if (latest.status === 'unavailable') {
        setStorageError(DRAFT_STORAGE_UNAVAILABLE);
        setStatus('storage-error');
        return;
      }
      if (latest.status === 'invalid') {
        showLoss(latest.reason, removeDraft());
        return;
      }
      if (latest.status === 'missing') {
        setDraft(null);
        setStatus('no-draft');
        return;
      }
      if (latest.draft.stage !== mode) {
        showLoss('mismatch', removeDraft());
        return;
      }
      setErrorMessage(entryErrorMessage(caught));
      restoreEnterFocus.current = true;
    }
  }

  function recoverStorage() {
    restoreLoadFocus.current = true;
    if (pendingReturn.current) {
      completeReturning(pendingReturn.current);
      return;
    }
    void loadEntry(false);
  }

  function retryEntry() {
    restoreLoadFocus.current = true;
    void loadEntry(true);
  }

  useEffect(() => {
    if (pending || !errorMessage || !restoreEnterFocus.current) return;
    restoreEnterFocus.current = false;
    enterButtonRef.current?.focus();
  }, [pending, errorMessage]);

  useEffect(() => {
    if (!restoreLoadFocus.current || status === 'checking') return;
    restoreLoadFocus.current = false;
    if (status === 'ready') enterButtonRef.current?.focus();
    else if (status === 'marker-error') markerRetryRef.current?.focus();
    else if (status === 'storage-error') storageRetryRef.current?.focus();
    else if (status === 'marker-unavailable') cancelButtonRef.current?.focus();
    else if (status === 'unusable') startAgainRef.current?.focus();
    else if (status === 'no-draft') {
      if (marker === 'error') markerRetryRef.current?.focus();
      else noDraftGeneratorRef.current?.focus();
    }
  }, [status, marker]);

  const markerAvailable = marker === 'available';
  const heading =
    mode === 'login' ? 'Log in to your editable draft' : 'Sign up for your editable draft';
  const storageNotice = storageError ? (
    <Notice tone="error" title="Draft storage unavailable">
      <p className="demo-copy">{storageError}</p>
      <div className="entry-actions">
        <Button ref={storageRetryRef} type="button" variant="secondary" onClick={recoverStorage}>
          Try again
        </Button>
      </div>
    </Notice>
  ) : null;

  let content: ReactNode;
  if (status === 'checking') {
    content = (
      <p className="workspace-loading" role="status">
        <span className="spinner" aria-hidden="true" />
        Checking demo entry…
      </p>
    );
  } else if (status === 'storage-error') {
    content = storageNotice;
  } else if (status === 'no-draft') {
    if (markerAvailable) {
      content = (
        <>
          <Notice tone="info" title="No editable draft is waiting">
            Start at the generator, enter a website address, and choose Log in or Sign up in
            Editable mode.
          </Notice>
          <div className="entry-actions">
            <a
              ref={noDraftGeneratorRef}
              className="button button--primary"
              href="/"
              onClick={event => {
                event.preventDefault();
                leave(false, '/');
              }}
            >
              Go to the generator
            </a>
            <a
              className="button button--secondary"
              href="/demo/"
              onClick={event => {
                event.preventDefault();
                leave(false, '/demo/');
              }}
            >
              Choose a demo workspace
            </a>
          </div>
        </>
      );
    } else if (marker === 'error') {
      content = (
        <>
          <Notice tone="error" title="Could not check demo access">
            The local demo server did not answer. Check that it is running, then try again.
          </Notice>
          <div className="entry-actions">
            <Button ref={markerRetryRef} type="button" variant="primary" onClick={retryEntry}>
              Try again
            </Button>
            <a
              className="button button--secondary"
              href="/"
              onClick={event => {
                event.preventDefault();
                leave(false, '/');
              }}
            >
              Go to the generator
            </a>
          </div>
        </>
      );
    } else {
      content = (
        <>
          <Notice tone="info" title="Demo entry is not available">
            Demo access is not enabled on this server. Static QR generation still works in the
            browser.
          </Notice>
          <div className="entry-actions">
            <a
              ref={noDraftGeneratorRef}
              className="button button--primary"
              href="/"
              onClick={event => {
                event.preventDefault();
                leave(false, '/');
              }}
            >
              Go to the generator
            </a>
          </div>
        </>
      );
    }
  } else if (status === 'unusable') {
    const notice = lossNotice(lossReason ?? 'invalid');
    content = (
      <>
        <Notice tone={notice.tone} title={notice.title}>
          {notice.body}
        </Notice>
        {storageError && storageNotice}
        <div className="entry-actions">
          <a
            ref={startAgainRef}
            className="button button--primary"
            href="/"
            onClick={event => {
              event.preventDefault();
              leave(true, '/');
            }}
          >
            Start again
          </a>
          {markerAvailable && (
            <a
              className="button button--secondary"
              href="/demo/"
              onClick={event => {
                event.preventDefault();
                leave(true, '/demo/');
              }}
            >
              Choose a demo workspace
            </a>
          )}
        </div>
      </>
    );
  } else if (status === 'marker-error') {
    content = (
      <>
        <Notice tone="error" title="Could not check demo access">
          The saved draft is still in this tab. Check that the local demo server is running, then
          try again.
        </Notice>
        {storageError && storageNotice}
        <div className="entry-actions">
          <Button ref={markerRetryRef} type="button" variant="primary" onClick={retryEntry}>
            Try again
          </Button>
          <Button type="button" variant="secondary" onClick={() => leave(true, '/')}>
            Cancel
          </Button>
        </div>
      </>
    );
  } else if (status === 'marker-unavailable') {
    content = (
      <>
        <Notice tone="warning" title="Demo entry is not available">
          Demo access is not enabled on this server. Cancel to discard the saved draft and return to
          an empty generator.
        </Notice>
        {storageError && storageNotice}
        <div className="entry-actions">
          <Button
            ref={cancelButtonRef}
            type="button"
            variant="secondary"
            onClick={() => leave(true, '/')}
          >
            Cancel
          </Button>
        </div>
      </>
    );
  } else {
    content = (
      <>
        {storageError && storageNotice}
        {errorMessage && (
          <Notice tone="error" title="Could not enter the demo workspace">
            {errorMessage}
          </Notice>
        )}
        <Panel title="Personal workspace" description="Free plan · local demo records are shared">
          <div className="demo-choice__body">
            <p className="demo-copy">
              Entering takes you to the empty personal workspace on the Free plan, then returns you
              to the generator to review your editable draft. Anyone with access to this local
              server shares these local demo records, and entering replaces the current demo
              session.
            </p>
            <ul className="demo-list">
              <li>No password is needed in this local demo</li>
              <li>Entering replaces the current demo session</li>
              <li>No QR code is created until you confirm later</li>
            </ul>
            {pending && (
              <p className="demo-copy" role="status">
                Entering the personal workspace…
              </p>
            )}
            <div className="entry-actions">
              <Button
                ref={enterButtonRef}
                type="button"
                variant="primary"
                loading={pending}
                onClick={() => void handleEnter()}
              >
                Enter demo workspace
              </Button>
              <Button type="button" variant="secondary" onClick={() => leave(true, '/')}>
                Cancel
              </Button>
            </div>
          </div>
        </Panel>
      </>
    );
  }

  return (
    <main id="main-content" className="page">
      <div className="page__intro">
        <div className="demo-row">
          <StatusBadge tone="info">Demo only</StatusBadge>
          {markerAvailable && <span className="demo-copy">Personal workspace · Free plan</span>}
        </div>
        <h1 className="page__title">{heading}</h1>
        <p className="page__lead">
          Keep the website address you entered in this tab for up to 15 minutes while you enter the
          local demo workspace. Review it before confirming.
        </p>
      </div>
      {content}
    </main>
  );
}
