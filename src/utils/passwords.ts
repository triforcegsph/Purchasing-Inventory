import type { UserAccount } from '../types/erp';

/**
 * Interim password handling while sign-in is still client-side (roadmap Phase 2 moves it to the server).
 * Stores a salted SHA-256 digest instead of plaintext, so the bundle and browser storage no longer
 * contain readable passwords. This is not a substitute for server-side authentication.
 */
export async function hashPassword(username: string, password: string): Promise<string> {
  const data = new TextEncoder().encode(`pis:v1:${username.trim().toLowerCase()}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPassword(account: UserAccount, password: string): Promise<boolean> {
  if (account.passwordHash) {
    return (await hashPassword(account.username, password)) === account.passwordHash;
  }
  return account.password !== undefined && account.password === password;
}

/** Replaces any legacy plaintext password with its hash. */
export async function migrateAccountPasswords(accounts: UserAccount[]): Promise<UserAccount[]> {
  return Promise.all(
    accounts.map(async (acc) => {
      if (acc.password === undefined) return acc;
      const { password, ...rest } = acc;
      return { ...rest, passwordHash: acc.passwordHash || (await hashPassword(acc.username, password)) };
    })
  );
}

const TEMP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** Random 12-character temporary password without look-alike characters (0/O, 1/l/I). */
export function generateTempPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => TEMP_ALPHABET[b % TEMP_ALPHABET.length]).join('');
}

/** Copy of an account without password data, for state that is cached in browser storage. */
export function withoutSecrets(account: UserAccount): UserAccount {
  const { password: _password, passwordHash: _passwordHash, ...rest } = account;
  return rest;
}
