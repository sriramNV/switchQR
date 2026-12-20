import type { Failure, Limits, Plan, Selection, Term } from '../domain/rules.js';

// Only trusted server adapters construct identity, owner and support contexts.
// Dates are UTC epoch milliseconds. Counts are bigint to retain 64 bit precision.
// All failures reject with StorageError. Never expose raw storage errors to a caller.
export type Identity = { subject: string; email: string; displayName: string };
export type Profile = Identity & { id: string; createdAt: number };
export type Options = {
  publicOrigin: string;
  limits?: Limits;
  /** Local and test clock. Hosted entitlement decisions use PostgreSQL time. */
  now?: () => number;
  /** A synchronous check of an already authorized immutable object reference. */
  authorizeLogo?: (owner: string, key: string) => boolean;
  diagnostic?: (operation: string, code: Failure, durationMs: number) => void;
};
export type Changes = {
  name?: string;
  destination?: string;
  foreground?: string;
  logoKey?: string | null;
  folderId?: string | null;
};
export type Creation = Changes & {
  createKey: string;
  name: string;
  contentType: 'website';
  destination: string;
};
export type Save = Changes | { command: 'pause' | 'resume' };
export type Issued = { id: string; slug: string; address: string };
export type State = {
  plan: Plan;
  subscriptionVersion: number;
  usage: number;
  limit: number;
  selection: Selection;
  canCreate: boolean;
};
export type Cursor = { updatedAt: number; id: string };
export type Totals = { lifetime: bigint; lastRequestAt: number | null };
export type Owned = Issued &
  Cursor &
  Totals & {
    ownerId: string;
    createdAt: number;
    version: number;
    name: string;
    contentType: 'website' | 'social' | 'whatsapp';
    destination: string;
    hostname: string;
    designVersion: number;
    foreground: string;
    logoKey: string | null;
    folderId: string | null;
    paused: boolean;
    restricted: boolean;
    freeSlot: number | null;
    actions: {
      edit: boolean;
      folders: boolean;
      logo: boolean;
      download: boolean;
      pause: boolean;
      resume: boolean;
    };
  };
export type Report = {
  id: string;
  slug: string;
  category: 'phishing' | 'malware' | 'spam' | 'other';
  description?: string;
};
export type Resolution = { active: true; id: string; destination: string } | { active: false };

export interface Storage {
  openAccount(identity: Identity): Promise<Profile>;
  getProfile(owner: string): Promise<Profile>;
  updateProfile(owner: string, displayName: string): Promise<Profile>;
  getOwned(owner: string, id: string): Promise<State & { code: Owned }>;
  listOwned(
    owner: string,
    cursor?: Cursor,
  ): Promise<State & { codes: Owned[]; next: Cursor | null }>;
  createCode(owner: string, input: Creation): Promise<Issued>;
  saveCode(owner: string, id: string, expected: number, changes: Save): Promise<number>;
  selectFree(owner: string, expected: number, ids: string[]): Promise<string[]>;
  createFolder(owner: string, id: string, name: string): Promise<{ id: string; name: string }>;
  /** Lookup is independent of billing and analytics. Only submit an increment for an active GET. */
  resolve(slug: string): Promise<Resolution>;
  incrementDay(id: string, instant: number): Promise<void>;
  readCounts(
    owner: string,
    id: string,
    start?: string,
    end?: string,
  ): Promise<Totals & { sum: bigint; daily: { day: string; count: bigint }[] }>;
  recordReport(report: Report): Promise<{ id: string }>;
  setRestriction(
    id: string,
    expected: number,
    restricted: boolean,
    supportSubject: string,
  ): Promise<number>;
  close(): Promise<void>;
}
export interface DemoStorage extends Storage {
  applyPlan(owner: string, expected: number, term: Term): Promise<State>;
}
