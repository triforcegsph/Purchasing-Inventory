import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Package,
  ShoppingCart,
  Wallet,
} from 'lucide-react';
import type {
  ModuleKey,
  PoRecord,
  PrRecord,
  TransactionLog,
  UserRole,
  WarehouseStock,
  WithdrawalRecord,
} from '../types/erp';
import { EmptyState, StatusBadge } from './SharedUI';
import { ItemLink, TxnLink } from './QuickTrackContext';

interface DashboardModuleProps {
  activeRole: UserRole;
  businessUnit: string;
  prs: PrRecord[];
  pos: PoRecord[];
  stock: WarehouseStock[];
  withdrawals: WithdrawalRecord[];
  logs: TransactionLog[];
  allowedModules: ModuleKey[];
  onNavigate: (mod: ModuleKey) => void;
  onOpenNewRequest: () => void;
}

export function DashboardModule({
  activeRole,
  businessUnit,
  prs,
  pos,
  stock,
  withdrawals,
  logs,
  allowedModules,
  onNavigate,
  onOpenNewRequest,
}: DashboardModuleProps) {
  const pendingPrs = prs.filter((p) => p.status === 'Pending Approval');
  const pendingPos = pos.filter((p) => p.status === 'Pending Approval');
  const lowStockItems = stock.filter((s) => s.availableStock < (s.reorderPoint ?? 10));
  const pendingWds = withdrawals.filter((w) => w.status === 'Pending Approval');

  const totalPoValue = pos.reduce(
    (sum, po) => sum + po.items.reduce((s, it) => s + it.poQty * it.unitPrice, 0),
    0
  );

  const canGo = (mod: ModuleKey) => allowedModules.includes(mod);

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-[#1e293b]">
            Operations Dashboard — {businessUnit}
          </h1>
          <p className="text-xs text-[#64748b]">
            Role: <span className="font-semibold text-[#334155]">{activeRole}</span> • Real-time purchasing, approvals, and stock overview
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewRequest}
          className="px-3.5 py-1.5 bg-[#2c3e96] hover:bg-[#23327a] text-white text-xs font-semibold rounded-lg shadow-xs cursor-pointer"
        >
          + New Request
        </button>
      </div>

      {/* Row 1: 4 Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => canGo('pr') && onNavigate('pr')}
          className="bg-white border border-[#e2e8f0] rounded-lg p-3.5 text-left hover:border-[#93c5fd] transition-colors shadow-2xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#64748b] text-[11px] font-semibold uppercase tracking-wide">
            <span>Pending Requisitions</span>
            <ClipboardList className="w-4 h-4 text-[#1976d2]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#1e293b] font-mono">
            {pendingPrs.length}
          </div>
          <div className="mt-1 text-[11px] text-[#64748b]">
            {prs.length} total PRs recorded
          </div>
        </button>

        <button
          type="button"
          onClick={() => canGo('po') && onNavigate('po')}
          className="bg-white border border-[#e2e8f0] rounded-lg p-3.5 text-left hover:border-[#93c5fd] transition-colors shadow-2xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#64748b] text-[11px] font-semibold uppercase tracking-wide">
            <span>Pending Purchase Orders</span>
            <ShoppingCart className="w-4 h-4 text-[#2c3e96]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#1e293b] font-mono">
            {pendingPos.length}
          </div>
          <div className="mt-1 text-[11px] text-[#64748b]">
            {pos.length} total POs • {pendingWds.length} WD pending
          </div>
        </button>

        <button
          type="button"
          onClick={() => canGo('transfers') && onNavigate('transfers')}
          className="bg-white border border-[#e2e8f0] rounded-lg p-3.5 text-left hover:border-[#fcd34d] transition-colors shadow-2xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#64748b] text-[11px] font-semibold uppercase tracking-wide">
            <span>Items Below Reorder</span>
            <AlertTriangle className={`w-4 h-4 ${lowStockItems.length > 0 ? 'text-[#d97706]' : 'text-[#16a34a]'}`} />
          </div>
          <div className={`mt-1.5 text-2xl font-bold font-mono ${lowStockItems.length > 0 ? 'text-[#b45309]' : 'text-[#15803d]'}`}>
            {lowStockItems.length}
          </div>
          <div className="mt-1 text-[11px] text-[#64748b]">
            Out of {stock.length} tracked stock items
          </div>
        </button>

        <div className="bg-white border border-[#e2e8f0] rounded-lg p-3.5 text-left shadow-2xs">
          <div className="flex items-center justify-between text-[#64748b] text-[11px] font-semibold uppercase tracking-wide">
            <span>Committed PO Value</span>
            <Wallet className="w-4 h-4 text-[#16a34a]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#1e293b] font-mono">
            ₱{totalPoValue.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-[#64748b]">
            Across {pos.length} purchase order(s)
          </div>
        </div>
      </div>

      {/* Row 2: Pending Approvals & Low-Stock Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pending Approvals */}
        <div className="bg-white border border-[#e2e8f0] rounded-lg overflow-hidden shadow-2xs">
          <div className="px-4 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[#1e293b]">
              Pending Approvals Queue
            </span>
            {canGo('tracking') && (
              <button
                type="button"
                onClick={() => onNavigate('tracking')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1976d2] hover:underline cursor-pointer"
              >
                End-to-End Tracking <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="divide-y divide-[#f1f5f9]">
            {pendingPrs.length === 0 && pendingPos.length === 0 && pendingWds.length === 0 ? (
              <EmptyState
                title="All caught up"
                description="No Purchase Requisitions, Purchase Orders, or Withdrawals are currently awaiting approval."
              />
            ) : (
              <>
                {pendingPrs.slice(0, 4).map((pr) => (
                  <div key={pr.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <TxnLink docNo={pr.prNo} className="font-semibold" />
                        <StatusBadge status={pr.status} />
                      </div>
                      <div className="text-[11px] text-[#64748b] truncate">
                        {pr.applicant} • {pr.items.length} line(s) • {pr.createdAt}
                      </div>
                    </div>
                    {canGo('pr') && (
                      <button
                        type="button"
                        onClick={() => onNavigate('pr')}
                        className="px-2.5 py-1 bg-[#f8fafc] hover:bg-[#eef2f6] border border-[#cbd5e1] rounded-md text-[11px] font-semibold text-[#1e293b] cursor-pointer shrink-0"
                      >
                        Review PR
                      </button>
                    )}
                  </div>
                ))}
                {pendingPos.slice(0, 4).map((po) => (
                  <div key={po.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <TxnLink docNo={po.poNo} className="font-semibold" />
                        <StatusBadge status={po.status} />
                      </div>
                      <div className="text-[11px] text-[#64748b] truncate">
                        {po.vendor} • PR: {po.prNo}
                      </div>
                    </div>
                    {canGo('po') && (
                      <button
                        type="button"
                        onClick={() => onNavigate('po')}
                        className="px-2.5 py-1 bg-[#f8fafc] hover:bg-[#eef2f6] border border-[#cbd5e1] rounded-md text-[11px] font-semibold text-[#1e293b] cursor-pointer shrink-0"
                      >
                        Review PO
                      </button>
                    )}
                  </div>
                ))}
                {pendingWds.slice(0, 3).map((wd) => (
                  <div key={wd.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <TxnLink docNo={wd.wdNo} className="font-semibold" />
                        <StatusBadge status={wd.status} />
                      </div>
                      <div className="text-[11px] text-[#64748b] truncate">
                        {wd.requestedBy} • {wd.items[0]?.itemCode}
                      </div>
                    </div>
                    {canGo('withdrawal') && (
                      <button
                        type="button"
                        onClick={() => onNavigate('withdrawal')}
                        className="px-2.5 py-1 bg-[#f8fafc] hover:bg-[#eef2f6] border border-[#cbd5e1] rounded-md text-[11px] font-semibold text-[#1e293b] cursor-pointer shrink-0"
                      >
                        Review WD
                      </button>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Inventory Stock Summary */}
        <div className="bg-white border border-[#e2e8f0] rounded-lg overflow-hidden shadow-2xs">
          <div className="px-4 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[#1e293b] flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[#2c3e96]" /> Inventory Stock Alerts
            </span>
            {canGo('transfers') && (
              <button
                type="button"
                onClick={() => onNavigate('transfers')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1976d2] hover:underline cursor-pointer"
              >
                Open Inventory <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="divide-y divide-[#f1f5f9]">
            {stock.slice(0, 5).map((s) => (
              <div key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ItemLink code={s.itemCode} className="font-semibold" />
                    <span className="text-[11px] text-[#64748b] truncate">{s.assignedLocation}</span>
                  </div>
                  <div className="text-[11px] text-[#475569] truncate">{s.description}</div>
                </div>
                <span
                  className={`font-mono font-bold text-xs shrink-0 px-2 py-0.5 rounded border ${
                    s.availableStock === 0
                      ? 'bg-[#fce8e6] text-[#c5221f] border-[#f5c2c0]'
                      : s.availableStock < (s.reorderPoint ?? 10)
                      ? 'bg-[#fff8e1] text-[#8d6e00] border-[#ffe082]'
                      : 'bg-[#e6f4ea] text-[#137333] border-[#a8dab5]'
                  }`}
                >
                  {s.availableStock} {s.uom}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Recent Transactions */}
      <div className="bg-white border border-[#e2e8f0] rounded-lg overflow-hidden shadow-2xs">
        <div className="px-4 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wide text-[#1e293b]">
            Recent Transactions
          </span>
          {canGo('logs') && (
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1976d2] hover:underline cursor-pointer"
            >
              View Audit Logs <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#e2e8f0] text-[#475569]">
                <th className="px-3 py-2 font-semibold">Timestamp</th>
                <th className="px-3 py-2 font-semibold">Module</th>
                <th className="px-3 py-2 font-semibold">Doc No.</th>
                <th className="px-3 py-2 font-semibold">Action</th>
                <th className="px-3 py-2 font-semibold">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {logs.slice(0, 6).map((l) => (
                <tr key={l.id} className="hover:bg-[#f8fafc]">
                  <td className="px-3 py-2 font-mono text-[#64748b] whitespace-nowrap">{l.timestamp}</td>
                  <td className="px-3 py-2 font-semibold">{l.module}</td>
                  <td className="px-3 py-2 font-mono"><TxnLink docNo={l.docNo} /></td>
                  <td className="px-3 py-2">{l.action}</td>
                  <td className="px-3 py-2 text-[#475569]">{l.adminOrUser}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

