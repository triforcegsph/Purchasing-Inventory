import type { TransactionLog, UserRole } from '../types/erp';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local wall-clock time as YYYY-MM-DD HH:mm:ss (matches how the app displays dates). */
export function formatLocalTimestamp(d: Date = new Date()): string {
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

/** Who performed an action: the person, then their role. */
export function formatLogActor(user: { fullName: string; role: UserRole }): string {
  return `${user.fullName} (${user.role})`;
}

export function sortLogsNewestFirst(logs: TransactionLog[]): TransactionLog[] {
  return [...logs].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

/** Wiping all data is restricted to administrators. */
export function canResetData(role: UserRole): boolean {
  return role === 'Admin';
}
