import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Clock,
  FilePlus2,
  Package,
  ShoppingCart,
  Wallet,
} from 'lucide-react';
import type {
  ModuleKey,
  PoRecord,
  PrRecord,
  StockAdjustmentRecord,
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
  adjustments?: StockAdjustmentRecord[];
  logs: TransactionLog[];
  recentDocs?: string[];
  allowedModules: ModuleKey[];
  onNavigate: (mod: ModuleKey) => void;
  onOpenNewRequest: () => void;
  onSendSummaryEmail?: () => Promise<{ ok: boolean; error?: string }>;
  onBulkApprovePrs?: (ids: string[]) => void;
  onBulkApprovePos?: (ids: string[]) => void;
  onBulkApproveWds?: (ids: string[]) => void;
  onCreateDraftPrFromReorder?: (item: WarehouseStock, suggestedQty: number) => void;
}

export function DashboardModule({
  activeRole,
  businessUnit,
  prs,
  pos,
  stock,
  withdrawals,
  adjustments = [],
  logs,
  recentDocs = [],
  allowedModules,
  onNavigate,
  onSendSummaryEmail,
  onBulkApprovePrs,
  onBulkApprovePos,
  onBulkApproveWds,
  onCreateDraftPrFromReorder,
}: DashboardModuleProps) {
  const [approvalFilter, setApprovalFilter] = useState<'ALL' | 'PR' | 'PO' | 'WD'>('ALL');
  const [approvalStatusTab, setApprovalStatusTab] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [acknowledgedKeys, setAcknowledgedKeys] = useState<string[]>([]);
  const [digestStatus, setDigestStatus] = useState<string | null>(null);

  const pendingPrs = prs.filter((p) => p.status === 'Pending Approval');
  const pendingPos = pos.filter((p) => p.status === 'Pending Approval');
  const pendingWds = withdrawals.filter((w) => w.status === 'Pending Approval');

  const outOfStockItems = stock.filter((s) => s.availableStock === 0);
  const lowStockItems = stock.filter((s) => s.availableStock > 0 && s.availableStock < (s.reorderPoint ?? 10));
  const overStockItems = stock.filter((s) => s.availableStock > 100);
  const discrepancyAdjustments = adjustments.filter((a) => a.qtyDelta !== 0);

  const totalPoValue = pos.reduce(
    (sum, po) => sum + po.items.reduce((s, it) => s + it.poQty * it.unitPrice, 0),
    0
  );
  const totalOrderedUnits = pos.reduce(
    (sum, po) => sum + po.items.reduce((s, it) => s + it.poQty, 0),
    0
  );
  const totalReceivedUnits = pos.reduce(
    (sum, po) => sum + po.items.reduce((s, it) => s + it.receivedQty, 0),
    0
  );
  const fulfillmentPct =
    totalOrderedUnits > 0 ? Math.round((totalReceivedUnits / totalOrderedUnits) * 100) : 0;

  const canGo = (mod: ModuleKey) => allowedModules.includes(mod);
  const canApprovePr = activeRole === 'REQ Approver';
  const canApprovePo = activeRole === 'PO Approver';
  const canApproveWd =
    activeRole === 'Warehouse Manager' || activeRole === 'REQ Approver' || activeRole === 'Admin';
  const canGenerateDraftPr =
    activeRole === 'Purchaser' ||
    activeRole === 'REQ Approver' ||
    activeRole === 'Admin' ||
    activeRole === 'Applicant/Requestor';
  const isWarehouse = activeRole === 'Warehouse Manager';

  type ApprovalRow = {
    uid: string;
    id: string;
    kind: 'PR' | 'PO' | 'WD';
    docNo: string;
    subtitle: string;
    status: string;
    canApprove: boolean;
    targetMod: ModuleKey;
  };

  const matchStatusTab = (status: string) => {
    if (approvalStatusTab === 'pending') return status === 'Pending Approval';
    if (approvalStatusTab === 'approved') {
      return (
        status === 'Approved' ||
        status === 'Converted to PO' ||
        status === 'Completed' ||
        status === 'With Stock' ||
        status === 'Issued'
      );
    }
    return status === 'Rejected' || status === 'Returned to Applicant';
  };

  const approvalRows: ApprovalRow[] = [
    ...prs
      .filter((pr) => matchStatusTab(pr.status))
      .map((pr) => ({
        uid: `PR:${pr.id}`,
        id: pr.id,
        kind: 'PR' as const,
        docNo: pr.prNo,
        subtitle: `${pr.applicant} • ${pr.items.length} line(s) • ${pr.createdAt}`,
        status: pr.status,
        canApprove: approvalStatusTab === 'pending' && canApprovePr,
        targetMod: 'pr' as ModuleKey,
      })),
    ...pos
      .filter((po) => matchStatusTab(po.status))
      .map((po) => ({
        uid: `PO:${po.id}`,
        id: po.id,
        kind: 'PO' as const,
        docNo: po.poNo,
        subtitle: `${po.vendor} • PR: ${po.prNo}`,
        status: po.status,
        canApprove: approvalStatusTab === 'pending' && canApprovePo,
        targetMod: 'po' as ModuleKey,
      })),
    ...withdrawals
      .filter((wd) => matchStatusTab(wd.status))
      .map((wd) => ({
        uid: `WD:${wd.id}`,
        id: wd.id,
        kind: 'WD' as const,
        docNo: wd.wdNo,
        subtitle: `${wd.requestedBy} • ${wd.items[0]?.itemCode || ''}`,
        status: wd.status,
        canApprove: approvalStatusTab === 'pending' && canApproveWd,
        targetMod: 'withdrawal' as ModuleKey,
      })),
  ].filter((r) => approvalFilter === 'ALL' || r.kind === approvalFilter);

  const toggleSelect = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
    );
  };

  const handleBulkApprove = () => {
    const prIds = selectedIds.filter((s) => s.startsWith('PR:')).map((s) => s.slice(3));
    const poIds = selectedIds.filter((s) => s.startsWith('PO:')).map((s) => s.slice(3));
    const wdIds = selectedIds.filter((s) => s.startsWith('WD:')).map((s) => s.slice(3));
    if (prIds.length > 0 && onBulkApprovePrs) onBulkApprovePrs(prIds);
    if (poIds.length > 0 && onBulkApprovePos) onBulkApprovePos(poIds);
    if (wdIds.length > 0 && onBulkApproveWds) onBulkApproveWds(wdIds);
    setSelectedIds([]);
  };

  // Supplier Performance Intelligence (strictly computed from actual PO & Receiving data)
  const supplierStats = Array.from(
    pos.reduce((map, po) => {
      const existing = map.get(po.vendor) || {
        vendor: po.vendor,
        poCount: 0,
        completedCount: 0,
        totalValue: 0,
        orderedQty: 0,
        receivedQty: 0,
      };
      existing.poCount += 1;
      if (po.status === 'Completed') existing.completedCount += 1;
      existing.totalValue += po.items.reduce((s, i) => s + i.poQty * i.unitPrice, 0);
      existing.orderedQty += po.items.reduce((s, i) => s + i.poQty, 0);
      existing.receivedQty += po.items.reduce((s, i) => s + i.receivedQty, 0);
      map.set(po.vendor, existing);
      return map;
    }, new Map<string, { vendor: string; poCount: number; completedCount: number; totalValue: number; orderedQty: number; receivedQty: number }>()).values()
  );

  return (
    <div className="space-y-4">
      {/* Role-Personalized Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-[#1e293b]">
            Operations Dashboard — {businessUnit}
          </h1>
          <p className="text-xs text-[#64748b]">
            Role: <span className="font-semibold text-[#334155]">{activeRole}</span> • PO Fulfillment:{' '}
            <span className="font-semibold text-[#15803d]">{fulfillmentPct}%</span> • Press{' '}
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white border border-[#cbd5e1] rounded">
              ⌘K
            </kbd>{' '}
            to search
          </p>
        </div>
        {onSendSummaryEmail && (
          <div className="flex items-center gap-2">
            {digestStatus && <span className="text-[11px] font-medium text-[#15803d]">{digestStatus}</span>}
            <button
              type="button"
              onClick={async () => {
                setDigestStatus('Sending...');
                const res = await onSendSummaryEmail();
                setDigestStatus(res.ok ? 'Summary emailed!' : res.error || 'Failed to send.');
                window.setTimeout(() => setDigestStatus(null), 4000);
              }}
              className="px-3 py-1.5 bg-white hover:bg-[#f8fafc] border border-[#cbd5e1] text-[#1e293b] rounded text-xs font-semibold cursor-pointer"
            >
              Email Summary
            </button>
          </div>
        )}
      </div>

      {/* Recently Viewed Strip */}
      {recentDocs.length > 0 && (
        <div className="bg-white border border-[#e2e8f0] rounded-lg px-3.5 py-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748b]">
            <Clock className="w-3.5 h-3.5" /> Recently Viewed:
          </span>
          {recentDocs.slice(0, 6).map((doc) => (
            <span
              key={doc}
              className="px-2 py-0.5 bg-[#f8fafc] border border-[#e2e8f0] rounded text-[11px]"
            >
              <TxnLink docNo={doc} />
            </span>
          ))}
        </div>
      )}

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
            <span>Inventory Alerts</span>
            <AlertTriangle className={`w-4 h-4 ${lowStockItems.length + outOfStockItems.length > 0 ? 'text-[#d97706]' : 'text-[#16a34a]'}`} />
          </div>
          <div className={`mt-1.5 text-2xl font-bold font-mono ${lowStockItems.length + outOfStockItems.length > 0 ? 'text-[#b45309]' : 'text-[#15803d]'}`}>
            {lowStockItems.length + outOfStockItems.length}
          </div>
          <div className="mt-1 text-[11px] text-[#64748b]">
            {outOfStockItems.length} out of stock • {overStockItems.length} overstock
          </div>
        </button>

        {!isWarehouse ? (
          <div className="bg-white border border-[#e2e8f0] rounded-lg p-3.5 text-left shadow-2xs">
            <div className="flex items-center justify-between text-[#64748b] text-[11px] font-semibold uppercase tracking-wide">
              <span>Committed PO Value</span>
              <Wallet className="w-4 h-4 text-[#16a34a]" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-[#1e293b] font-mono">
              ₱{totalPoValue.toLocaleString()}
            </div>
            <div className="mt-1 text-[11px] text-[#64748b]">
              {totalReceivedUnits}/{totalOrderedUnits} units received ({fulfillmentPct}%)
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => canGo('receiving') && onNavigate('receiving')}
            className="bg-white border border-[#e2e8f0] rounded-lg p-3.5 text-left hover:border-[#93c5fd] transition-colors shadow-2xs cursor-pointer"
          >
            <div className="flex items-center justify-between text-[#64748b] text-[11px] font-semibold uppercase tracking-wide">
              <span>Pending Receiving / Discrepancies</span>
              <Package className="w-4 h-4 text-[#16a34a]" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-[#1e293b] font-mono">
              {pos.filter((p) => p.status === 'Approved' || p.status === 'Partially Received').length}
            </div>
            <div className="mt-1 text-[11px] text-[#64748b]">
              {discrepancyAdjustments.length} stock adjustment discrepancies
            </div>
          </button>
        )}
      </div>

      {/* Row 2: Unified Approval Center (with Status Tabs & Bulk Actions) + Intelligent Inventory Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#e2e8f0] rounded-lg overflow-hidden shadow-2xs">
          <div className="px-4 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-[#1e293b]">
                Unified Approval Center
              </span>
              <div className="flex items-center gap-1">
                {(['pending', 'approved', 'rejected'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setApprovalStatusTab(tab);
                      setSelectedIds([]);
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize cursor-pointer ${
                      approvalStatusTab === tab
                        ? 'bg-[#eff6ff] text-[#1d4ed8] border border-[#bfdbfe]'
                        : 'text-[#64748b] hover:text-[#1e293b]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {(['ALL', 'PR', 'PO', 'WD'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setApprovalFilter(f)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                    approvalFilter === f
                      ? 'bg-[#2c3e96] text-white'
                      : 'bg-white text-[#64748b] border border-[#e2e8f0]'
                  }`}
                >
                  {f}
                </button>
              ))}
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBulkApprove}
                  className="ml-1 inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#137333] hover:bg-[#0f5c29] text-white rounded text-[10px] font-semibold cursor-pointer"
                >
                  <CheckSquare className="w-3 h-3" /> Approve ({selectedIds.length})
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#f1f5f9]">
            {approvalRows.length === 0 ? (
              <EmptyState
                title={`No ${approvalStatusTab} documents`}
                description="Switch tabs or filters above to inspect other approval statuses."
              />
            ) : (
              approvalRows.slice(0, 6).map((row) => (
                <div key={row.uid} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {row.canApprove && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.uid)}
                        onChange={() => toggleSelect(row.uid)}
                        className="rounded border-[#cbd5e1] cursor-pointer"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <TxnLink docNo={row.docNo} className="font-semibold" />
                        <StatusBadge status={row.status} />
                      </div>
                      <div className="text-[11px] text-[#64748b] truncate">{row.subtitle}</div>
                    </div>
                  </div>
                  {canGo(row.targetMod) && (
                    <button
                      type="button"
                      onClick={() => onNavigate(row.targetMod)}
                      className="px-2.5 py-1 bg-[#f8fafc] hover:bg-[#eef2f6] border border-[#cbd5e1] rounded-md text-[11px] font-semibold text-[#1e293b] cursor-pointer shrink-0"
                    >
                      Review
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Intelligent Inventory Alerts & Smart Reorder Recommendations */}
        <div className="bg-white border border-[#e2e8f0] rounded-lg overflow-hidden shadow-2xs">
          <div className="px-4 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[#1e293b] flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-[#2c3e96]" /> Inventory Intelligence &amp; Reorder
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
            {stock.slice(0, 5).map((s) => {
              const reorderAt = s.reorderPoint ?? 10;
              const isAlert = s.availableStock < reorderAt;
              const alertType = s.availableStock === 0 ? 'OUT_OF_STOCK' : isAlert ? 'LOW_STOCK' : 'OK';
              const suggestedQty = Math.max(1, reorderAt * 2 - s.availableStock);
              const alertKey = `${s.itemCode}:${alertType}`;
              const isAck = acknowledgedKeys.includes(alertKey);

              return (
                <div key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <ItemLink code={s.itemCode} className="font-semibold" />
                      <span className="text-[11px] text-[#64748b] truncate">{s.assignedLocation}</span>
                      {isAck && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-[#15803d] font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Ack
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#475569] truncate">
                      {s.description}
                      {isAlert && (
                        <span className="ml-1.5 text-[#b45309] font-semibold">
                          • Threshold {reorderAt} → Suggest +{suggestedQty} {s.uom}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isAlert && canGenerateDraftPr && onCreateDraftPrFromReorder && (
                      <button
                        type="button"
                        onClick={() => onCreateDraftPrFromReorder(s, suggestedQty)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#eff6ff] hover:bg-[#dbeafe] text-[#1d4ed8] border border-[#bfdbfe] rounded text-[10px] font-semibold cursor-pointer"
                        title="Generate Draft PR (follows standard approval workflow)"
                      >
                        <FilePlus2 className="w-3 h-3" /> Draft PR
                      </button>
                    )}
                    {isAlert && !isAck && (
                      <button
                        type="button"
                        onClick={() => setAcknowledgedKeys((prev) => [...prev, alertKey])}
                        className="px-1.5 py-0.5 bg-white hover:bg-[#f1f5f9] border border-[#cbd5e1] rounded text-[10px] font-semibold text-[#475569] cursor-pointer"
                        title="Acknowledge alert"
                      >
                        Ack
                      </button>
                    )}
                    <span
                      className={`font-mono font-bold text-xs px-2 py-0.5 rounded border ${
                        s.availableStock === 0
                          ? 'bg-[#fce8e6] text-[#c5221f] border-[#f5c2c0]'
                          : isAlert
                          ? 'bg-[#fff8e1] text-[#8d6e00] border-[#ffe082]'
                          : 'bg-[#e6f4ea] text-[#137333] border-[#a8dab5]'
                      }`}
                    >
                      {s.availableStock} {s.uom}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Supplier Performance Intelligence (Actual Data) & Recent Transactions */}
      {!isWarehouse && supplierStats.length > 0 && (
        <div className="bg-white border border-[#e2e8f0] rounded-lg overflow-hidden shadow-2xs">
          <div className="px-4 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[#1e293b] flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#2c3e96]" /> Supplier Performance Intelligence (Actual PO &amp; Receiving Data)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#e2e8f0] text-[#475569]">
                  <th className="px-3 py-2 font-semibold">Supplier</th>
                  <th className="px-3 py-2 font-semibold text-right">Total POs</th>
                  <th className="px-3 py-2 font-semibold text-right">Completed</th>
                  <th className="px-3 py-2 font-semibold text-right">Delivery Completion</th>
                  <th className="px-3 py-2 font-semibold text-right">Total PO Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9]">
                {supplierStats.map((sp) => {
                  const rate = sp.orderedQty > 0 ? Math.round((sp.receivedQty / sp.orderedQty) * 100) : 0;
                  return (
                    <tr key={sp.vendor}>
                      <td className="px-3 py-2 font-semibold text-[#1e293b]">{sp.vendor}</td>
                      <td className="px-3 py-2 text-right font-mono">{sp.poCount}</td>
                      <td className="px-3 py-2 text-right font-mono">{sp.completedCount}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-[#15803d]">
                        {sp.receivedQty}/{sp.orderedQty} ({rate}%)
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold">
                        ₱{sp.totalValue.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
