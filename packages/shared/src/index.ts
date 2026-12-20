/** Same origin readiness endpoint. Its response is independent of stored records. */
export const healthPath = '/health';

export interface HealthResponse {
  status: 'ok';
}

/** Demo entry and workspace contracts. Private responses use Cache-Control: no-store. */
export const demoSessionPath = '/api/demo/session';
export const workspacePath = '/api/workspace';
export const workspaceProfilePath = '/api/workspace/profile';

export type WorkspaceKind = 'personal' | 'sample';
export type WorkspacePlan = 'free' | 'pro';

export interface DemoProfile {
  id: string;
  email: string;
  displayName: string;
  createdAt: number;
}

export interface DemoSessionRequest {
  workspace: WorkspaceKind;
}

export interface DemoSessionResponse {
  profile: DemoProfile;
  workspace: WorkspaceKind;
}

export interface ProfileUpdateRequest {
  profileId: string;
  displayName: string;
}

export interface WorkspaceCode {
  id: string;
  slug: string;
  address: string;
  name: string;
  destination: string;
  hostname: string;
  paused: boolean;
  restricted: boolean;
  createdAt: number;
  updatedAt: number;
  lifetimeScans: number;
}

export interface WorkspaceResponse {
  profile: DemoProfile;
  workspace: WorkspaceKind;
  plan: WorkspacePlan;
  usage: number;
  limit: number;
  codes: WorkspaceCode[];
}

export interface ApiError {
  code: string;
  message: string;
}
