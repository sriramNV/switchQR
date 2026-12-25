import {
  demoSessionPath,
  workspacePath,
  workspaceProfilePath,
  type DemoProfile,
  type DemoSessionResponse,
  type WorkspaceKind,
  type WorkspaceResponse,
} from '@switchqr/shared';

export class DemoApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'DemoApiError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

const REQUEST_TIMEOUT_MS = 10_000;

function networkError(): DemoApiError {
  return new DemoApiError(
    0,
    'NETWORK_ERROR',
    'Could not reach the local demo server. Check that it is running and try again.',
  );
}

async function demoRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const init: RequestInit = {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    signal,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw networkError();
  }

  if (response.status === 204) return undefined as T;
  let data: unknown;
  try {
    data = await response.json();
  } catch (caught) {
    if (
      signal.aborted ||
      (caught instanceof DOMException &&
        (caught.name === 'TimeoutError' || caught.name === 'AbortError'))
    ) {
      throw networkError();
    }
    data = null;
  }
  if (!response.ok) {
    const body =
      typeof data === 'object' && data !== null && !Array.isArray(data)
        ? (data as { code?: unknown; message?: unknown })
        : undefined;
    throw new DemoApiError(
      response.status,
      typeof body?.code === 'string' ? body.code : 'REQUEST_FAILED',
      typeof body?.message === 'string' && body.message.trim()
        ? body.message
        : 'The demo request could not be completed. Try again.',
    );
  }
  if (data === null) {
    throw new DemoApiError(
      response.status,
      'INVALID_RESPONSE',
      'The demo server returned an unexpected response. Try again.',
    );
  }
  return data as T;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isDemoProfile(value: unknown): value is DemoProfile {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.email === 'string' &&
    typeof value.displayName === 'string' &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt)
  );
}

export function isDemoSessionResponse(value: unknown): value is DemoSessionResponse {
  return (
    isRecord(value) &&
    (value.workspace === 'personal' || value.workspace === 'sample') &&
    isDemoProfile(value.profile)
  );
}

function isPlanNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isWorkspaceCode(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.slug === 'string' &&
    typeof value.address === 'string' &&
    typeof value.name === 'string' &&
    typeof value.destination === 'string' &&
    typeof value.hostname === 'string' &&
    typeof value.paused === 'boolean' &&
    typeof value.restricted === 'boolean' &&
    typeof value.createdAt === 'number' &&
    typeof value.updatedAt === 'number' &&
    typeof value.lifetimeScans === 'number'
  );
}

export function isWorkspaceResponse(value: unknown): value is WorkspaceResponse {
  return (
    isRecord(value) &&
    isDemoProfile(value.profile) &&
    (value.workspace === 'personal' || value.workspace === 'sample') &&
    (value.plan === 'free' || value.plan === 'pro') &&
    isPlanNumber(value.usage) &&
    isPlanNumber(value.limit) &&
    Array.isArray(value.codes) &&
    value.codes.every(isWorkspaceCode)
  );
}

function invalidResponse(status: number): DemoApiError {
  return new DemoApiError(
    status,
    'INVALID_RESPONSE',
    'The demo server returned an unexpected response. Try again.',
  );
}

export async function enterWorkspace(workspace: WorkspaceKind): Promise<DemoSessionResponse> {
  const data = await demoRequest<unknown>(demoSessionPath, {
    method: 'POST',
    body: { workspace },
  });
  if (!isDemoSessionResponse(data)) throw invalidResponse(200);
  return data;
}

export async function loadWorkspace(): Promise<WorkspaceResponse> {
  const data = await demoRequest<unknown>(workspacePath);
  if (!isWorkspaceResponse(data)) throw invalidResponse(200);
  return data;
}

export async function saveDisplayName(
  profileId: string,
  displayName: string,
): Promise<DemoProfile> {
  const data = await demoRequest<unknown>(workspaceProfilePath, {
    method: 'PATCH',
    body: { profileId, displayName },
  });
  if (!isDemoProfile(data)) throw invalidResponse(200);
  return data;
}

export function leaveWorkspace(): Promise<void> {
  return demoRequest<void>(demoSessionPath, { method: 'DELETE' });
}
