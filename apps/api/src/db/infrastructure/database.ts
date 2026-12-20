export type Parameter = string | number | boolean | Date | null;
// SQL is static application text. Only values cross the driver boundary.
export interface Session {
  query<T extends object = Record<string, unknown>>(
    sql: string,
    ...parameters: Parameter[]
  ): Promise<T[]>;
  lock: string;
  /** Database wall clock in epoch milliseconds, when available. */
  clock?: string;
  /** One account ID, after the caller locked the account and detected elapsed Pro. */
  expireSubscription: string;
}
export interface Database {
  transaction<T>(write: boolean, work: (session: Session) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export function milliseconds(value: number | string): number {
  return typeof value === 'number' ? value : Date.parse(value);
}
