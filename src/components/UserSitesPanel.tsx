import React, { useState } from 'react';
import { Building2, Globe2, Search, UserMinus, UserPlus } from 'lucide-react';
import type { UserAccount } from '../types/erp';
import { getUserSites, toggleUserSite } from '../utils/sites';

export interface SiteDefinition {
  code: string;
  name: string;
  jobNo?: string;
}

interface UserSitesPanelProps {
  accounts: UserAccount[];
  setAccounts: React.Dispatch<React.SetStateAction<UserAccount[]>>;
  sites: SiteDefinition[];
  onAddLog: (module: string, docNo: string, action: string, comments: string) => void;
}

/** Groups users per site (project). A user may belong to several sites, or to all of them. */
export function UserSitesPanel({ accounts, setAccounts, sites, onAddLog }: UserSitesPanelProps) {
  const [search, setSearch] = useState('');
  const [addPick, setAddPick] = useState<Record<string, string>>({});
  const allCodes = sites.map((s) => s.code);

  const applyToggle = (acc: UserAccount, siteCode: string) => {
    const next = toggleUserSite(acc, siteCode, allCodes);
    if (next === acc) return; // last remaining site — refused
    setAccounts((prev) => prev.map((a) => (a.id === acc.id ? next : a)));
    const nowIn = (getUserSites(next) ?? allCodes).includes(siteCode);
    onAddLog(
      'System',
      acc.username,
      nowIn ? 'User Added to Site' : 'User Removed from Site',
      `${acc.fullName} ${nowIn ? 'added to' : 'removed from'} ${siteCode}`
    );
  };

  const setAllSites = (acc: UserAccount) => {
    setAccounts((prev) => prev.map((a) => (a.id === acc.id ? { ...a, siteAccess: [], businessUnitAccess: 'ALL' } : a)));
    onAddLog('System', acc.username, 'User Site Access', `${acc.fullName} given access to all sites`);
  };

  const membersOf = (code: string) =>
    accounts.filter((a) => {
      const s = getUserSites(a);
      return s !== null && s.includes(code);
    });
  const allSiteUsers = accounts.filter((a) => getUserSites(a) === null);

  const q = search.toLowerCase();
  const matrixUsers = accounts.filter(
    (a) => !q || a.fullName.toLowerCase().includes(q) || a.username.toLowerCase().includes(q) || a.role.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-3">
      {/* Site cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {sites.map((site) => {
          const members = membersOf(site.code);
          const candidates = accounts.filter((a) => !members.includes(a));
          const byRole = members.reduce<Record<string, UserAccount[]>>((acc, u) => {
            (acc[u.role] ||= []).push(u);
            return acc;
          }, {});
          return (
            <div key={site.code} className="bg-white border border-line rounded-md flex flex-col">
              <div className="px-3 py-2 bg-surface-sunken border-b border-line flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-brand shrink-0" />
                  <span className="text-xs font-bold text-ink truncate">
                    {site.code} — {site.name}
                  </span>
                </div>
                <span className="text-2xs font-semibold text-ink-muted shrink-0">
                  {members.length} assigned + {allSiteUsers.length} all-site
                </span>
              </div>
              <div className="p-3 space-y-2 flex-1 text-xs">
                {members.length === 0 && (
                  <div className="text-2xs text-ink-muted italic">No users grouped under this site yet.</div>
                )}
                {Object.entries(byRole).map(([role, users]) => (
                  <div key={role}>
                    <div className="text-2xs font-bold uppercase text-ink-muted mb-0.5">{role}</div>
                    <div className="space-y-0.5">
                      {users.map((u) => (
                        <div key={u.id} className="flex items-center justify-between gap-2 px-1.5 py-1 bg-surface-subtle border border-line-soft rounded-md">
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{u.fullName}</div>
                            <div className="text-2xs font-mono text-brand-strong truncate">{u.username}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => applyToggle(u, site.code)}
                            disabled={(getUserSites(u) ?? []).length <= 1}
                            className="text-ink-muted hover:text-danger disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                            title={(getUserSites(u) ?? []).length <= 1 ? 'User must belong to at least one site' : 'Remove from site'}
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-3 py-2 border-t border-line-soft flex items-center gap-1.5">
                <select
                  value={addPick[site.code] || ''}
                  onChange={(e) => setAddPick((p) => ({ ...p, [site.code]: e.target.value }))}
                  className="flex-1 min-w-0 w-0 h-7 text-2xs border border-line rounded-md px-1.5 bg-white"
                >
                  <option value="">Add user to {site.code}…</option>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.role}){getUserSites(c) === null ? ' · all sites → this site only' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!addPick[site.code]}
                  onClick={() => {
                    const acc = accounts.find((a) => a.id === addPick[site.code]);
                    if (acc && getUserSites(acc) === null) {
                      // All-site user: group them under this site only.
                      setAccounts((prev) =>
                        prev.map((a) => (a.id === acc.id ? { ...a, siteAccess: [site.code], businessUnitAccess: 'ALL' } : a))
                      );
                      onAddLog('System', acc.username, 'User Added to Site', `${acc.fullName} grouped under ${site.code} only`);
                    } else if (acc) {
                      applyToggle(acc, site.code);
                    }
                    setAddPick((p) => ({ ...p, [site.code]: '' }));
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2 bg-brand hover:bg-brand-strong disabled:bg-[#9fb7d6] text-white text-2xs font-semibold rounded-md cursor-pointer disabled:cursor-not-allowed"
                >
                  <UserPlus className="w-3 h-3" /> Add
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {allSiteUsers.length > 0 && (
        <div className="bg-white border border-line rounded-md px-3 py-2 text-xs flex flex-wrap items-center gap-1.5">
          <Globe2 className="w-3.5 h-3.5 text-success" />
          <span className="font-semibold text-success">All sites:</span>
          {allSiteUsers.map((u) => (
            <span key={u.id} className="px-1.5 py-0.5 bg-success-soft border border-success-line rounded-md text-2xs">
              {u.fullName}
            </span>
          ))}
        </div>
      )}

      {/* Bulk matrix */}
      <div className="bg-white border border-line rounded-md">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">User × Site Matrix</span>
          <div className="relative w-full sm:w-64">
            <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter users..."
              className="w-full h-7 pl-6 pr-2 text-xs border border-line rounded-md bg-white"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-sunken border-b border-line">
                <th className="px-3 py-1.5 font-semibold border-r border-line">User</th>
                <th className="px-3 py-1.5 font-semibold border-r border-line text-center">All Sites</th>
                {sites.map((s) => (
                  <th key={s.code} className="px-3 py-1.5 font-semibold border-r border-line text-center whitespace-nowrap">
                    {s.code}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {matrixUsers.map((u, idx) => {
                const userSites = getUserSites(u);
                return (
                  <tr key={u.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                    <td className="px-3 py-1.5 border-r border-line-soft">
                      <div className="font-semibold">{u.fullName}</div>
                      <div className="text-2xs text-ink-muted">{u.role}</div>
                    </td>
                    <td className="px-3 py-1.5 border-r border-line-soft text-center">
                      <input
                        type="checkbox"
                        checked={userSites === null}
                        disabled={userSites === null}
                        onChange={() => setAllSites(u)}
                        className="accent-success"
                        title={userSites === null ? 'Untick a site column to restrict' : 'Give access to all sites'}
                      />
                    </td>
                    {sites.map((s) => (
                      <td key={s.code} className="px-3 py-1.5 border-r border-line-soft text-center">
                        <input
                          type="checkbox"
                          checked={userSites === null || userSites.includes(s.code)}
                          onChange={() => applyToggle(u, s.code)}
                          className="accent-brand"
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
