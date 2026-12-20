export type Failure =
  | 'UNAUTHENTICATED'
  | 'INVALID_INPUT'
  | 'QUOTA_REACHED'
  | 'CONFLICT'
  | 'NOT_FOUND'
  | 'EDIT_DENIED'
  | 'RANGE_DENIED'
  | 'COUNT_FAILED'
  | 'STORAGE_UNAVAILABLE';
export class StorageError extends Error {
  readonly code: Failure;
  constructor(code: Failure) {
    super(code);
    this.code = code;
  }
}
export function requireValue(
  condition: unknown,
  code: Failure = 'INVALID_INPUT',
): asserts condition {
  if (!condition) throw new StorageError(code);
}
export function uuid(value: unknown): asserts value is string {
  requireValue(
    typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value),
  );
}
export function text(value: unknown): string {
  requireValue(typeof value === 'string' && value.trim() && !/[\p{Cc}]/u.test(value));
  return value.trim();
}
export function profileName(value: unknown): string {
  requireValue(typeof value === 'string' && !/[\p{Cc}]/u.test(value));
  const normalized = value.normalize('NFC').trim();
  requireValue(normalized.length > 0 && [...normalized].length <= 80);
  return normalized;
}
export function fields(input: object, allowed: string[]) {
  requireValue(
    input &&
      typeof input === 'object' &&
      !Array.isArray(input) &&
      Object.keys(input).every(key => allowed.includes(key)),
  );
}
export function destination(value: string, origin: string) {
  const raw = text(value);
  requireValue(
    /^https?:\/\/[^/\\?#\s]+/i.test(raw) &&
      !raw.includes('\\') &&
      !/^https?:\/\/[^/?#]*@/i.test(raw),
  );
  const url = URL.parse(raw);
  requireValue(url && !url.username && !url.password);
  if (url.origin === origin) {
    let path: string;
    try {
      path = decodeURIComponent(url.pathname).replaceAll('\\', '/');
    } catch {
      throw new StorageError('INVALID_INPUT');
    }
    const normalized = new URL('https://example.invalid' + path).pathname.replace(/\/{2,}/g, '/');
    requireValue(!/^\/r(?:\/|$)/i.test(normalized));
  }
  return url.href;
}
export function color(value: unknown) {
  requireValue(typeof value === 'string' && /^#[a-fA-F0-9]{6}$/.test(value));
  return value.toUpperCase();
}
export type Plan = 'free' | 'pro';
export type Selection = 'none' | 'pending' | 'locked';
export type Term = {
  plan: Plan;
  status: 'active' | 'expired';
  paidThrough: number | null;
  cancelAtEnd: boolean;
};
export type Limits = { free: number; pro: number };
export function validateTerm(t: Term, now: number) {
  requireValue(typeof t.cancelAtEnd === 'boolean');
  if (t.plan === 'free')
    requireValue(t.status === 'active' && t.paidThrough === null && !t.cancelAtEnd);
  else
    requireValue(
      t.plan === 'pro' &&
        t.paidThrough !== null &&
        Number.isSafeInteger(t.paidThrough) &&
        Number.isFinite(new Date(t.paidThrough).getTime()) &&
        (t.status === 'active'
          ? t.paidThrough > now
          : t.status === 'expired' && !t.cancelAtEnd && t.paidThrough <= now),
    );
}
export function selection(pro: boolean, usage: number, free: number) {
  return !pro && usage > free
    ? { state: 'pending' as const, limit: free }
    : { state: 'none' as const, limit: null };
}
export function mayEdit(state: Selection, slot: number | null) {
  return state === 'none' || (state === 'locked' && slot !== null);
}
/** Reads project an elapsed term immediately. A successful write persists it once. */
export function entitlement(
  term: Term,
  version: number | null,
  now: number,
  limits: Limits,
  saved: {
    state: Selection;
    limit: number | null;
    usage: number;
    slots: number;
    highest: number | null;
  },
) {
  const { usage, slots, highest } = saved;
  const active = term.plan === 'pro' && term.status === 'active';
  const elapsed = active && term.paidThrough !== null && term.paidThrough <= now;
  const pro = active && term.paidThrough !== null && term.paidThrough > now;
  const { free } = limits;
  const valid =
    version !== null &&
    (saved.state === 'none'
      ? slots === 0 && (active || usage <= free)
      : !active &&
        saved.limit === free &&
        usage > free &&
        (saved.state === 'locked' ? slots === free && highest === free : slots === 0));
  const plan: Plan = pro ? 'pro' : 'free';
  const limit = limits[plan];
  return {
    valid,
    elapsed,
    term: elapsed ? { ...term, status: 'expired' as const, cancelAtEnd: false } : term,
    state: {
      plan,
      subscriptionVersion: (version ?? 0) + Number(elapsed),
      usage,
      limit,
      selection: elapsed ? selection(false, usage, free).state : saved.state,
      canCreate: valid && usage < limit,
    },
  };
}
export function utcDay(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}
export function days(now: number, plan: Plan, start?: string, end?: string) {
  const day = 86400000;
  const last = Date.parse(utcDay(now));
  const first = last - (plan === 'pro' ? 89 : 6) * day;
  const from = start === undefined ? first : Date.parse(start);
  const to = end === undefined ? last : Date.parse(end);
  requireValue(
    from >= first &&
      to <= last &&
      from <= to &&
      (start === undefined || utcDay(from) === start) &&
      (end === undefined || utcDay(to) === end),
    'RANGE_DENIED',
  );
  return Array.from({ length: 1 + (to - from) / day }, (_, i) => utcDay(from + i * day));
}
