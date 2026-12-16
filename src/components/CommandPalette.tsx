import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Command,
  FilePlus2,
  Package,
  Search,
  Star,
  X,
} from 'lucide-react';
import type {
  ModuleKey,
  PoRecord,
  PrRecord,
  ReceivingRecord,
  WarehouseStock,
  WithdrawalRecord,
} from '../types/erp';
import { useQuickTrack } from './QuickTrackContext';

export interface NavItemOption {
  key: ModuleKey;
  code: string;
  label: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  navItems: NavItemOption[];
  favorites: ModuleKey[];
  recentDocs: string[];
  prs: PrRecord[];
  pos: PoRecord[];
  receivings: ReceivingRecord[];
  withdrawals: WithdrawalRecord[];
  stock: WarehouseStock[];
  onNavigate: (mod: ModuleKey) => void;
  onOpenNewRequest: () => void;
  onTrackDoc: (docNo: string) => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  navItems,
  favorites,
  recentDocs,
  prs,
  pos,
  receivings,
  withdrawals,
  stock,
  onNavigate,
  onOpenNewRequest,
  onTrackDoc,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { openItem, openTxn } = useQuickTrack();

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const q = query.trim().toLowerCase();

  const matchedModules = useMemo(() => {
    if (!q) {
      const favSet = new Set(favorites);
      return [
        ...navItems.filter((n) => favSet.has(n.key)),
        ...navItems.filter((n) => !favSet.has(n.key)),
      ].slice(0, 6);
    }
    return navItems
      .filter(
        (n) =>
          n.code.toLowerCase().includes(q) ||
          n.label.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [navItems, favorites, q]);

  const matchedDocs = useMemo(() => {
    const allDocs: { docNo: string; subtitle: string; kind: 'txn' }[] = [
      ...prs.map((p) => ({
        docNo: p.prNo,
        subtitle: `PR • ${p.applicant} • ${p.status}`,
        kind: 'txn' as const,
      })),
      ...pos.map((p) => ({
        docNo: p.poNo,
        subtitle: `PO • ${p.vendor} • ${p.status}`,
        kind: 'txn' as const,
      })),
      ...receivings.map((r) => ({
        docNo: r.grnNo,
        subtitle: `GRN • DR ${r.drNo} • ${r.status}`,
        kind: 'txn' as const,
      })),
      ...withdrawals.map((w) => ({
        docNo: w.wdNo,
        subtitle: `WD • ${w.requestedBy} • ${w.status}`,
        kind: 'txn' as const,
      })),
    ];
    if (!q) {
      const recentSet = new Set(recentDocs);
      const recents = allDocs.filter((d) => recentSet.has(d.docNo));
      return (recents.length > 0 ? recents : allDocs).slice(0, 5);
    }
    return allDocs
      .filter(
        (d) =>
          d.docNo.toLowerCase().includes(q) ||
          d.subtitle.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [prs, pos, receivings, withdrawals, recentDocs, q]);

  const matchedItems = useMemo(() => {
    if (!q) return stock.slice(0, 3);
    return stock
      .filter(
        (s) =>
          s.itemCode.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [stock, q]);

  if (!isOpen) return null;

  const flatActions: (() => void)[] = [
    () => {
      onClose();
      onOpenNewRequest();
    },
    ...matchedModules.map((m) => () => {
      onNavigate(m.key);
      onClose();
    }),
    ...matchedDocs.map((d) => () => {
      onTrackDoc(d.docNo);
      onClose();
    }),
    ...matchedItems.map((s) => () => {
      onClose();
      openItem(s.itemCode);
    }),
  ];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (flatActions.length > 0 ? (prev + 1) % flatActions.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        flatActions.length > 0 ? (prev - 1 + flatActions.length) % flatActions.length : 0
      );
    } else if (e.key === 'Enter' && flatActions[selectedIndex]) {
      e.preventDefault();
      flatActions[selectedIndex]();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-start justify-center pt-16 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-line rounded-xl shadow-2xl w-full max-w-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3.5 py-2.5 border-b border-line flex items-center gap-2.5 bg-surface-subtle">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a module, PR, PO, GRN, WD, or item code... (↑↓ + Enter)"
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-[#94a3b8] focus:outline-none"
          />
          <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-2xs font-mono text-ink-muted bg-white border border-line rounded">
            ESC
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ink-muted hover:text-ink cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-2 space-y-3 text-xs">
          {/* Quick Action */}
          <div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNewRequest();
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#eff6ff] hover:bg-[#dbeafe] text-[#1d4ed8] font-semibold flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <FilePlus2 className="w-4 h-4" /> Create New Request (PR / Withdrawal)
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Modules */}
          {matchedModules.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-2xs font-bold uppercase tracking-wider text-[#94a3b8] flex items-center gap-1">
                <Command className="w-3 h-3" /> Modules
              </div>
              <div className="space-y-0.5">
                {matchedModules.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      onNavigate(m.key);
                      onClose();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-md hover:bg-surface-sunken flex items-center justify-between text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-2xs px-1.5 py-0.5 bg-surface-sunken border border-line rounded font-semibold text-[#334155]">
                        {m.code}
                      </span>
                      <span className="font-medium text-ink">{m.label}</span>
                    </span>
                    {favorites.includes(m.key) && (
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Documents / Recent */}
          {matchedDocs.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-2xs font-bold uppercase tracking-wider text-[#94a3b8] flex items-center gap-1">
                <Clock className="w-3 h-3" /> {q ? 'Matching Transactions' : 'Recent & Active Documents'}
              </div>
              <div className="space-y-0.5">
                {matchedDocs.map((d) => (
                  <button
                    key={d.docNo}
                    type="button"
                    onClick={() => {
                      onTrackDoc(d.docNo);
                      onClose();
                    }}
                    onDoubleClick={() => {
                      onClose();
                      openTxn(d.docNo);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-md hover:bg-surface-sunken flex items-center justify-between text-left cursor-pointer"
                  >
                    <span className="font-mono font-semibold text-brand-strong">{d.docNo}</span>
                    <span className="text-2xs text-ink-muted truncate ml-2">{d.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Catalog / Stock Items */}
          {matchedItems.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-2xs font-bold uppercase tracking-wider text-[#94a3b8] flex items-center gap-1">
                <Package className="w-3 h-3" /> Stock Items
              </div>
              <div className="space-y-0.5">
                {matchedItems.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      openItem(s.itemCode);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-md hover:bg-surface-sunken flex items-center justify-between text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold text-brand-strong">{s.itemCode}</span>
                      <span className="text-ink-muted truncate">{s.description}</span>
                    </span>
                    <span className="font-mono text-2xs text-success font-semibold shrink-0 ml-2">
                      {s.availableStock} {s.uom}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

