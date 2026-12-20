'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { WorkspaceKind } from '@switchqr/shared';
import { Button } from '../../components/ui/button';
import { Notice } from '../../components/ui/notice';
import { Panel } from '../../components/ui/panel';
import { StatusBadge } from '../../components/ui/status-badge';
import { DemoApiError, enterWorkspace } from '../../lib/demo-api';

export default function DemoPage() {
  const router = useRouter();
  const [pending, setPending] = useState<WorkspaceKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function enter(workspace: WorkspaceKind) {
    if (pending) return;
    setPending(workspace);
    setError(null);
    try {
      await enterWorkspace(workspace);
      router.push('/workspace/');
    } catch (caught) {
      setPending(null);
      setError(
        caught instanceof DemoApiError
          ? caught.message
          : 'Could not enter the demo workspace. Try again.',
      );
    }
  }

  return (
    <main id="main-content" className="page">
      <div className="page__intro">
        <div className="demo-row">
          <StatusBadge tone="info">Demo only</StatusBadge>
          <span className="demo-copy">Local demo · no account or password needed</span>
        </div>
        <h1 className="page__title">Choose a demo workspace</h1>
        <p className="page__lead">
          Enter an empty personal workspace or inspect a separate sample workspace. These local demo
          records are synthetic and do not use a real account.
        </p>
      </div>

      {error && (
        <Notice tone="error" title="Could not enter the workspace">
          {error}
        </Notice>
      )}

      <div className="demo-choice-grid">
        <Panel
          title="Personal workspace"
          description="Start empty with Free limits. Your display name and any future codes live in this local database."
        >
          <div className="demo-choice__body">
            <ul className="demo-list">
              <li>Starts with no editable codes</li>
              <li>Free plan with three editable codes</li>
              <li>Stays separate from the sample workspace</li>
            </ul>
            <Button
              variant="primary"
              loading={pending === 'personal'}
              disabled={pending !== null && pending !== 'personal'}
              onClick={() => void enter('personal')}
            >
              Enter personal workspace
            </Button>
          </div>
        </Panel>

        <Panel
          title="Sample workspace"
          description="Inspect a separate populated workspace with three example codes and synthetic scan history."
        >
          <div className="demo-choice__body">
            <ul className="demo-list">
              <li>Includes Table menu and Packaging guide</li>
              <li>Includes a paused Conference schedule code</li>
              <li>All scan counts and history are synthetic</li>
            </ul>
            <Button
              variant="secondary"
              loading={pending === 'sample'}
              disabled={pending !== null && pending !== 'sample'}
              onClick={() => void enter('sample')}
            >
              Enter sample workspace
            </Button>
          </div>
        </Panel>
      </div>

      <p className="demo-copy">
        Demo mode is a shared local demonstration. Anyone with access to this local server can enter
        either workspace.
      </p>
    </main>
  );
}
