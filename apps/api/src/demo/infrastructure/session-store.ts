import { randomBytes } from 'node:crypto';
import type { WorkspaceKind } from '@switchqr/shared';

export interface DemoSession {
  accountId: string;
  workspace: WorkspaceKind;
}

interface StoredSession extends DemoSession {
  expiresAt: number;
}

export class DemoSessionStore {
  private readonly sessions = new Map<string, StoredSession>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly ttlMs = 8 * 60 * 60 * 1000,
    private readonly capacity = 1000,
  ) {}

  create(accountId: string, workspace: WorkspaceKind): string {
    this.prune();
    while (this.sessions.size >= Math.max(1, this.capacity)) {
      const oldest = this.sessions.keys().next().value;
      if (oldest === undefined) break;
      this.sessions.delete(oldest);
    }
    const token = randomBytes(32).toString('base64url');
    this.sessions.set(token, { accountId, workspace, expiresAt: this.now() + this.ttlMs });
    return token;
  }

  /** Replace an existing token without evicting another visitor at capacity. */
  rotate(previous: string | undefined, accountId: string, workspace: WorkspaceKind): string {
    this.revoke(previous);
    return this.create(accountId, workspace);
  }

  read(token: string | undefined): DemoSession | undefined {
    if (!token) return undefined;
    this.prune();
    const session = this.sessions.get(token);
    return session && { accountId: session.accountId, workspace: session.workspace };
  }

  revoke(token: string | undefined): void {
    if (token) this.sessions.delete(token);
  }

  private prune(): void {
    const now = this.now();
    for (const [token, session] of this.sessions) {
      if (session.expiresAt <= now) this.sessions.delete(token);
    }
  }
}
