import type { UserAccount } from '../types/erp';

/**
 * Sites (project codes) a user is grouped under.
 * Returns null when the user may access every site.
 * `siteAccess` wins; the older single `businessUnitAccess` value is honoured as a fallback.
 */
export function getUserSites(user: Pick<UserAccount, 'siteAccess' | 'businessUnitAccess'>): string[] | null {
  if (user.siteAccess && user.siteAccess.length > 0) return user.siteAccess;
  if (user.businessUnitAccess && user.businessUnitAccess !== 'ALL') return [user.businessUnitAccess];
  return null;
}

export function canAccessSite(user: Pick<UserAccount, 'siteAccess' | 'businessUnitAccess'>, siteCode: string): boolean {
  const sites = getUserSites(user);
  return sites === null || sites.includes(siteCode);
}

/** Adds or removes one site for a user, keeping the legacy field in step. */
export function toggleUserSite(user: UserAccount, siteCode: string, allSiteCodes: string[]): UserAccount {
  const current = getUserSites(user) ?? [...allSiteCodes];
  const next = current.includes(siteCode) ? current.filter((s) => s !== siteCode) : [...current, siteCode];
  if (next.length === 0) return user; // a user must stay grouped under at least one site
  const coversAll = allSiteCodes.every((c) => next.includes(c));
  return {
    ...user,
    siteAccess: coversAll ? [] : next,
    businessUnitAccess: 'ALL',
  };
}
