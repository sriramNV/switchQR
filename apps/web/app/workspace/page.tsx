'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { DemoProfile, WorkspaceResponse } from '@switchqr/shared';
import { Button } from '../../components/ui/button';
import { Notice } from '../../components/ui/notice';
import { Panel } from '../../components/ui/panel';
import { StatusBadge } from '../../components/ui/status-badge';
import { TextField } from '../../components/ui/text-field';
import { DemoApiError, leaveWorkspace, loadWorkspace, saveDisplayName } from '../../lib/demo-api';

type ViewState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: WorkspaceResponse };

export default function WorkspacePage() {
  const [view, setView] = useState<ViewState>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setView({ kind: 'loading' });
    loadWorkspace()
      .then(data => {
        if (!cancelled) setView({ kind: 'ready', data });
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        if (caught instanceof DemoApiError && caught.status === 401) {
          setView({ kind: 'signed-out' });
        } else {
          setView({
            kind: 'error',
            message:
              caught instanceof DemoApiError
                ? caught.message
                : 'Could not load the workspace. Try again.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  function retry() {
    setReloadKey(key => key + 1);
  }

  function handleSaved(profile: DemoProfile) {
    setView(previous =>
      previous.kind === 'ready' ? { kind: 'ready', data: { ...previous.data, profile } } : previous,
    );
  }

  async function leave() {
    if (leaving) return;
    setLeaving(true);
    setLeaveError(null);
    try {
      await leaveWorkspace();
      window.location.assign('/demo/');
    } catch (caught) {
      setLeaving(false);
      setLeaveError(
        caught instanceof DemoApiError
          ? caught.message
          : 'Could not leave the demo workspace. Try again.',
      );
    }
  }

  return (
    <main id="main-content" className="page">
      <div className="page__intro">
        <div className="demo-row">
          <StatusBadge tone="info">Demo only</StatusBadge>
          <span className="demo-copy">Local workspace · stored on this device</span>
        </div>
        <h1 className="page__title">Workspace</h1>
        <p className="page__lead">
          Manage the display name, plan and editable codes stored in this local demo workspace.
        </p>
      </div>

      {view.kind === 'loading' && (
        <Panel title="Loading workspace" description="Fetching the demo profile and codes.">
          <p className="workspace-loading" role="status">
            <span className="spinner" aria-hidden="true" />
            Loading workspace…
          </p>
        </Panel>
      )}

      {view.kind === 'signed-out' && (
        <>
          <Notice tone="info" title="Demo session needed">
            Enter a workspace from the demo entry page before loading its profile and codes.
          </Notice>
          <div className="demo-row">
            <a className="button button--primary" href="/demo/">
              Choose a demo workspace
            </a>
          </div>
        </>
      )}

      {view.kind === 'error' && (
        <>
          <Notice tone="error" title="Workspace unavailable">
            {view.message}
          </Notice>
          <div className="demo-row">
            <Button variant="primary" onClick={retry}>
              Try again
            </Button>
          </div>
        </>
      )}

      {view.kind === 'ready' && (
        <>
          <WorkspaceView
            data={view.data}
            savingLeave={leaving}
            onSaved={handleSaved}
            onExpired={retry}
            onLeave={() => void leave()}
          />
          {leaveError && (
            <Notice tone="error" title="Could not leave the workspace">
              {leaveError}
            </Notice>
          )}
        </>
      )}
    </main>
  );
}

function WorkspaceView({
  data,
  savingLeave,
  onSaved,
  onExpired,
  onLeave,
}: {
  data: WorkspaceResponse;
  savingLeave: boolean;
  onSaved: (profile: DemoProfile) => void;
  onExpired: () => void;
  onLeave: () => void;
}) {
  const isSample = data.workspace === 'sample';
  const [displayName, setDisplayName] = useState(data.profile.displayName);
  const [saving, setSaving] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const reloadRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (conflict) reloadRef.current?.focus();
  }, [conflict]);

  useEffect(() => {
    setDisplayName(data.profile.displayName);
  }, [data.profile.displayName]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaved(false);
    setFormError(null);
    const normalized = displayName.normalize('NFC').trim();
    if (!normalized || [...normalized].length > 80 || /[\p{Cc}]/u.test(displayName)) {
      setFieldError('Enter a display name from 1 to 80 characters without control characters.');
      return;
    }
    setFieldError(null);
    setSaving(true);
    try {
      const profile = await saveDisplayName(data.profile.id, displayName);
      onSaved(profile);
      setSaved(true);
    } catch (caught) {
      if (caught instanceof DemoApiError) {
        if (caught.status === 401) {
          onExpired();
          return;
        }
        if (caught.status === 409) {
          setConflict(true);
          setFormError(caught.message);
        } else if (caught.status === 400) setFieldError(caught.message);
        else setFormError(caught.message);
      } else {
        setFormError('Could not save the display name. Try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="workspace-layout">
        <div className="demo-stack">
          <Panel
            title="Workspace profile"
            description="The saved profile and plan for this demo workspace."
          >
            <dl className="workspace-summary">
              <div>
                <dt>Saved name</dt>
                <dd>{data.profile.displayName}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{data.profile.email}</dd>
              </div>
              <div>
                <dt>Workspace</dt>
                <dd>{isSample ? 'Sample workspace' : 'Personal workspace'}</dd>
              </div>
              <div>
                <dt>Plan</dt>
                <dd>
                  <StatusBadge tone={data.plan === 'pro' ? 'success' : 'neutral'}>
                    {data.plan === 'pro' ? 'Pro' : 'Free'}
                  </StatusBadge>
                </dd>
              </div>
              <div>
                <dt>Editable codes</dt>
                <dd>
                  {data.usage} of {data.limit} used
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel
            title="Display name"
            description="Edit the name shown for this workspace. Only this profile changes."
          >
            <form className="workspace-form" onSubmit={submit} noValidate>
              <TextField
                label="Display name"
                name="displayName"
                value={displayName}
                onChange={event => {
                  setDisplayName(event.target.value);
                  setFieldError(null);
                  setFormError(null);
                  setConflict(false);
                  setSaved(false);
                }}
                hint="Stored in this local demo database. Enter 1 to 80 characters."
                error={fieldError ?? undefined}
                disabled={saving || conflict}
                required
              />
              {conflict && (
                <div role="alert">
                  <Notice tone="warning" title="Workspace changed">
                    {formError} The name was not saved.{' '}
                    <Button ref={reloadRef} variant="quiet" onClick={onExpired}>
                      Reload workspace
                    </Button>
                  </Notice>
                </div>
              )}
              {formError && !conflict && (
                <Notice tone="error" title="Display name not saved">
                  {formError} Your last saved name, {data.profile.displayName}, is still in use.
                </Notice>
              )}
              {saved && (
                <div role="status">
                  <Notice tone="success" title="Display name saved">
                    Your new name is stored for this workspace.
                  </Notice>
                </div>
              )}
              <div className="workspace-form__actions">
                <Button type="submit" variant="primary" loading={saving} disabled={conflict}>
                  Save display name
                </Button>
              </div>
            </form>
          </Panel>
        </div>

        <div className="demo-stack">
          {isSample && (
            <Notice tone="warning" title="Synthetic sample history">
              This workspace is separate from the personal workspace. The example codes and all scan
              counts here are synthetic.
            </Notice>
          )}

          <Panel
            title={isSample ? 'Sample codes' : 'Editable codes'}
            description={
              isSample
                ? 'Example records with synthetic scan counts.'
                : 'Codes saved for this workspace appear here.'
            }
          >
            {data.codes.length === 0 ? (
              <div className="workspace-empty">
                <p className="workspace-empty__title">No editable codes yet</p>
                <p className="workspace-empty__copy">
                  This workspace is empty. QR creation and saving arrive in a later feature.
                </p>
              </div>
            ) : (
              <ul className="code-list">
                {data.codes.map(code => (
                  <li key={code.id} className="code-card">
                    <div className="code-card__header">
                      <h3 className="code-card__title">{code.name}</h3>
                      <div className="code-card__badges">
                        {code.paused ? (
                          <StatusBadge tone="warning">Paused</StatusBadge>
                        ) : code.restricted ? (
                          <StatusBadge tone="error">Restricted</StatusBadge>
                        ) : (
                          <StatusBadge tone="success">Active</StatusBadge>
                        )}
                      </div>
                    </div>
                    <dl className="code-card__details">
                      <div>
                        <dt>Destination</dt>
                        <dd>{code.destination}</dd>
                      </div>
                      <div>
                        <dt>Short link</dt>
                        <dd>
                          <code>{code.address}</code>
                        </dd>
                      </div>
                      <div>
                        <dt>Scans</dt>
                        <dd>
                          {code.lifetimeScans} {isSample ? 'synthetic scans' : 'lifetime scans'}
                        </dd>
                      </div>
                    </dl>
                    {code.paused && (
                      <p className="code-card__note">
                        Paused codes keep their address but do not forward visitors.
                      </p>
                    )}
                    {code.restricted && (
                      <p className="code-card__note">
                        Restricted codes do not forward while a report is reviewed.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <div className="workspace-actions">
        <a className="button button--secondary" href="/demo/">
          Switch workspace
        </a>
        <Button variant="quiet" loading={savingLeave} onClick={onLeave}>
          Leave demo workspace
        </Button>
      </div>
    </>
  );
}
