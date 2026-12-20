import type {
  DemoProfile,
  DemoSessionResponse,
  WorkspaceCode,
  WorkspaceKind,
  WorkspaceResponse,
} from '@switchqr/shared';
import type { DemoStorage, Owned, Profile } from '../../db/application/contracts.js';
import { WorkspaceConflictError } from '../domain/errors.js';
import { demoIdentities } from '../domain/identities.js';

export interface SampleFixtures {
  initializeSample(): Promise<void>;
}

export class WorkspaceService {
  constructor(
    private readonly storage: DemoStorage,
    private readonly fixtures: SampleFixtures,
  ) {}

  async enter(workspace: WorkspaceKind): Promise<DemoSessionResponse> {
    if (workspace === 'sample') await this.fixtures.initializeSample();
    const profile = await this.storage.openAccount(demoIdentities[workspace]);
    return { profile: toProfile(profile), workspace };
  }

  async read(accountId: string, workspace: WorkspaceKind): Promise<WorkspaceResponse> {
    const [profile, list] = await Promise.all([
      this.storage.getProfile(accountId),
      this.storage.listOwned(accountId),
    ]);
    return {
      profile: toProfile(profile),
      workspace,
      plan: list.plan,
      usage: list.usage,
      limit: list.limit,
      codes: list.codes.map(toWorkspaceCode),
    };
  }

  async updateProfile(
    accountId: string,
    profileId: string,
    displayName: string,
  ): Promise<DemoProfile> {
    if (profileId !== accountId) throw new WorkspaceConflictError();
    return toProfile(await this.storage.updateProfile(accountId, displayName));
  }
}

function toProfile(profile: Profile): DemoProfile {
  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.displayName,
    createdAt: profile.createdAt,
  };
}

function toWorkspaceCode(code: Owned): WorkspaceCode {
  return {
    id: code.id,
    slug: code.slug,
    address: code.address,
    name: code.name,
    destination: code.destination,
    hostname: code.hostname,
    paused: code.paused,
    restricted: code.restricted,
    createdAt: code.createdAt,
    updatedAt: code.updatedAt,
    lifetimeScans: Number(code.lifetime),
  };
}
