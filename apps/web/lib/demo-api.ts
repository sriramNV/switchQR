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
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'DemoApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

async function demoRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const init: RequestInit = {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new DemoApiError(
      0,
      'NETWORK_ERROR',
      'Could not reach the local demo server. Check that it is running and try again.',
    );
  }

  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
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

export function enterWorkspace(workspace: WorkspaceKind): Promise<DemoSessionResponse> {
  return demoRequest<DemoSessionResponse>(demoSessionPath, {
    method: 'POST',
    body: { workspace },
  });
}

export function loadWorkspace(): Promise<WorkspaceResponse> {
  return demoRequest<WorkspaceResponse>(workspacePath);
}

export function saveDisplayName(profileId: string, displayName: string): Promise<DemoProfile> {
  return demoRequest<DemoProfile>(workspaceProfilePath, {
    method: 'PATCH',
    body: { profileId, displayName },
  });
}

export function leaveWorkspace(): Promise<void> {
  return demoRequest<void>(demoSessionPath, { method: 'DELETE' });
}
