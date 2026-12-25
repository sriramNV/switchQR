'use client';

import type { RefObject } from 'react';
import type { DemoAvailability } from '../lib/demo-availability';
import { formatRemaining, type DraftFlow } from './editable-draft-flow';
import { Button } from './ui/button';
import { Notice } from './ui/notice';
import { StatusBadge } from './ui/status-badge';

interface DraftPanelProps {
  flow: DraftFlow;
  destination: string | null;
  reviewRemaining: number;
  reviewHeadingRef: RefObject<HTMLHeadingElement | null>;
  confirmedHeadingRef: RefObject<HTMLHeadingElement | null>;
  reviewRetryRef: RefObject<HTMLButtonElement | null>;
  noticeHeadingRef: RefObject<HTMLParagraphElement | null>;
  onRetryStorage: () => void;
  onLogInAgain: () => void;
  onDiscard: () => void;
  onTryReturn: () => void;
  onRetryReviewCheck: () => void;
  onConfirm: () => void;
}

export function DraftPanel({
  flow,
  destination,
  reviewRemaining,
  reviewHeadingRef,
  confirmedHeadingRef,
  reviewRetryRef,
  noticeHeadingRef,
  onRetryStorage,
  onLogInAgain,
  onDiscard,
  onTryReturn,
  onRetryReviewCheck,
  onConfirm,
}: DraftPanelProps) {
  switch (flow.status) {
    case 'idle':
      return null;
    case 'confirmed':
      return (
        <Notice tone="success" title="Destination confirmed">
          <h3 ref={confirmedHeadingRef} tabIndex={-1} className="draft-review__title">
            Destination confirmed. No QR code has been created.
          </h3>
          <p className="demo-copy">
            Review is complete for this draft. You can keep editing the address or switch modes.
          </p>
        </Notice>
      );
    case 'checking':
      return (
        <p className="workspace-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          Checking your editable draft…
        </p>
      );
    case 'storage-error':
      return (
        <Notice tone="error" title="Draft storage unavailable">
          <p className="demo-copy">{flow.message}</p>
          <div className="entry-actions">
            <Button type="button" variant="secondary" onClick={onRetryStorage}>
              Try again
            </Button>
          </div>
        </Notice>
      );
    case 'notice':
      return (
        <Notice tone={flow.tone} title={flow.title} titleRef={noticeHeadingRef}>
          <p className="demo-copy">{flow.body}</p>
        </Notice>
      );
    case 'unauthorized':
      return (
        <Notice tone="warning" title="Demo session needed">
          <p className="demo-copy">
            The personal demo session is missing or has changed. Log in again to continue with the
            saved draft, or discard it.
          </p>
          <div className="entry-actions">
            <Button type="button" variant="primary" onClick={onLogInAgain}>
              Log in again
            </Button>
            <Button type="button" variant="secondary" onClick={onDiscard}>
              Discard draft
            </Button>
          </div>
        </Notice>
      );
    case 'temp-error':
      return (
        <Notice
          tone="error"
          title={
            flow.source === 'return'
              ? 'Could not verify the demo workspace'
              : 'Could not check the demo session'
          }
        >
          <p className="demo-copy">
            {flow.source === 'return'
              ? 'Check that the local demo server is running, then try again. The saved draft stays hidden in this tab.'
              : 'Check that the local demo server is running, then try again. Your destination stays hidden in this tab.'}
          </p>
          <div className="entry-actions">
            <Button
              ref={reviewRetryRef}
              type="button"
              variant="primary"
              onClick={() => {
                if (flow.source === 'return') onTryReturn();
                else onRetryReviewCheck();
              }}
            >
              Try again
            </Button>
            <Button type="button" variant="secondary" onClick={onDiscard}>
              Discard draft
            </Button>
          </div>
        </Notice>
      );
    case 'review-checking':
      return (
        <p className="workspace-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          Checking your demo session…
        </p>
      );
    case 'review':
      return (
        <section className="draft-review" aria-label="Editable destination review">
          <div className="demo-row">
            <StatusBadge tone="info">Demo only</StatusBadge>
            <StatusBadge tone="success">Personal workspace</StatusBadge>
          </div>
          <h3 ref={reviewHeadingRef} tabIndex={-1} className="draft-review__title">
            Use this destination for your editable QR?
          </h3>
          {destination && (
            <p className="demo-copy">
              Website host: <span className="draft-review__host">{destination}</span>
            </p>
          )}
          <p className="demo-copy">
            Time remaining: {formatRemaining(reviewRemaining)}. Edits stay in this tab until you
            confirm, discard or the time runs out. Refreshing starts fresh.
          </p>
          <div className="entry-actions">
            <Button type="button" variant="primary" onClick={onConfirm}>
              Confirm destination
            </Button>
            <Button type="button" variant="secondary" onClick={onDiscard}>
              Discard draft
            </Button>
          </div>
        </section>
      );
  }
}

interface EntryPanelProps {
  freshEntryAllowed: boolean;
  demoAvailability: DemoAvailability | 'loading';
  startingRoute: 'login' | 'signup' | null;
  startError: string | null;
  entryStartRef: RefObject<HTMLButtonElement | null>;
  availabilityRetryRef: RefObject<HTMLButtonElement | null>;
  onRetryAvailability: () => void;
  onStartDraft: (route: 'login' | 'signup') => void;
}

export function EntryPanel({
  freshEntryAllowed,
  demoAvailability,
  startingRoute,
  startError,
  entryStartRef,
  availabilityRetryRef,
  onRetryAvailability,
  onStartDraft,
}: EntryPanelProps) {
  return (
    <>
      {freshEntryAllowed && demoAvailability === 'available' && (
        <div className="draft-entry">
          <div className="demo-row">
            <StatusBadge tone="info">Demo only</StatusBadge>
            <span className="demo-copy">Editable draft · personal Free workspace</span>
          </div>
          <p className="demo-copy">
            Continuing keeps this website address in this tab for up to 15 minutes. Avoid private
            links on a shared device. Enter the local demo workspace to review the address before
            confirming it.
          </p>
          {startError && (
            <Notice tone="error" title="Could not save the editable draft">
              <p className="demo-copy">{startError}</p>
            </Notice>
          )}
          <div className="entry-actions">
            <Button
              ref={entryStartRef}
              type="button"
              variant="primary"
              loading={startingRoute === 'signup'}
              disabled={startingRoute !== null}
              onClick={() => onStartDraft('signup')}
            >
              Sign up
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={startingRoute === 'login'}
              disabled={startingRoute !== null}
              onClick={() => onStartDraft('login')}
            >
              Log in
            </Button>
          </div>
        </div>
      )}
      {freshEntryAllowed && demoAvailability === 'error' && (
        <Notice tone="error" title="Could not check demo access">
          <p className="demo-copy">Check that the local demo server is running, then try again.</p>
          <div className="entry-actions">
            <Button
              ref={availabilityRetryRef}
              type="button"
              variant="secondary"
              onClick={onRetryAvailability}
            >
              Try again
            </Button>
          </div>
        </Notice>
      )}
    </>
  );
}
