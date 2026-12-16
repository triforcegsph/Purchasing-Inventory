import { useState } from 'react';
import {
  Route,
  Building2,
  CheckCircle2,
  CheckSquare,
  Clock,
  FilePlus2,
  MapPin,
  Package,
  ShoppingCart,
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
import { sortLogsNewestFirst } from '../utils/audit';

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
  businessUnit: _businessUnit,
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
  const recentLogs = sortLogsNewestFirst(logs).slice(0, 6);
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

  const matchStatus = (status: string, tab: 'pending' | 'approved' | 'rejected') => {
    if (tab === 'pending') return status === 'Pending Approval';
    if (tab === 'approved') {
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

  const matchStatusTab = (status: string) => matchStatus(status, approvalStatusTab);

  const countForTab = (tab: 'pending' | 'approved' | 'rejected') =>
    prs.filter((p) => (approvalFilter === 'ALL' || approvalFilter === 'PR') && matchStatus(p.status, tab)).length +
    pos.filter((p) => (approvalFilter === 'ALL' || approvalFilter === 'PO') && matchStatus(p.status, tab)).length +
    withdrawals.filter((w) => (approvalFilter === 'ALL' || approvalFilter === 'WD') && matchStatus(w.status, tab)).length;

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
    <div className="space-y-5">
      {/* Role-Personalized Header */}
      <div className="flex flex-wrap items-center justify-end gap-3">

        {/* Client-Friendly Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {canGo('pr') && (
            <button
              type="button"
              onClick={() => onNavigate('pr')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-brand hover:bg-brand-strong text-white rounded-lg text-xs font-semibold cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" /> New requisition
            </button>
          )}
          {canGo('po') && (
            <button
              type="button"
              onClick={() => onNavigate('po')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-surface-sunken text-ink border border-line rounded-lg text-xs font-medium cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-brand" /> Purchase orders
            </button>
          )}
          {canGo('tracking') && (
            <button
              type="button"
              onClick={() => onNavigate('tracking')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-surface-sunken text-ink border border-line rounded-lg text-xs font-medium cursor-pointer"
            >
              <Route className="w-3.5 h-3.5 text-brand" /> Track orders
            </button>
          )}
        </div>
        {onSendSummaryEmail && (
          <div className="flex items-center gap-2">
            {digestStatus && <span className="text-2xs font-medium text-[#15803d]">{digestStatus}</span>}
            <button
              type="button"
              onClick={async () => {
                setDigestStatus('Sending...');
                const res = await onSendSummaryEmail();
                setDigestStatus(res.ok ? 'Summary emailed!' : res.error || 'Failed to send.');
                window.setTimeout(() => setDigestStatus(null), 4000);
              }}
              className="px-3 py-1.5 bg-white hover:bg-surface-subtle border border-line text-ink rounded text-xs font-semibold cursor-pointer"
            >
              Email summary
            </button>
          </div>
        )}
      </div>

      {/* Recently Viewed Strip */}
      {recentDocs.length > 0 && (
        <div className="bg-white border border-line/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs shadow-2xs">
          <span className="inline-flex items-center gap-1.5 text-2xs font-medium text-ink-muted">
            <Clock className="w-3.5 h-3.5 text-ink-subtle" /> Recently Viewed
          </span>
          <div className="h-3.5 w-px bg-line-soft hidden sm:block" />
          {recentDocs.slice(0, 6).map((doc) => (
            <span
              key={doc}
              className="inline-flex items-center px-2.5 py-0.5 bg-surface-subtle hover:bg-surface-sunken border border-line/80 rounded-md text-2xs transition-colors"
            >
              <TxnLink docNo={doc} />
            </span>
          ))}
        </div>
      )}

      {/* Today at a glance: one panel. Counters that need action on the left; committed spend, the
          figure management watches, gets the room on the right. */}
      <section aria-label="Today at a glance" className="bg-white border border-line-soft rounded-lg grid grid-cols-1 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line-soft">
          {[
            {
              key: 'pr',
              label: 'Requisitions to approve',
              value: pendingPrs.length,
              note: `${prs.length} ${prs.length === 1 ? 'requisition' : 'requisitions'} in total`,
              tone: pendingPrs.length > 0 ? 'text-warning' : 'text-ink-subtle',
              go: canGo('pr') ? () => onNavigate('pr') : undefined,
            },
            isWarehouse
              ? {
                  key: 'receiving',
                  label: 'Deliveries to receive',
                  value: pos.filter((p) => p.status === 'Approved' || p.status === 'Partially Received').length,
                  note: `${discrepancyAdjustments.length} stock count discrepancies`,
                  tone: 'text-ink',
                  go: canGo('receiving') ? () => onNavigate('receiving') : undefined,
                }
              : {
                  key: 'po',
                  label: 'Purchase orders to approve',
                  value: pendingPos.length,
                  note: `${pos.length} ${pos.length === 1 ? 'purchase order' : 'purchase orders'}, ${pendingWds.length} ${pendingWds.length === 1 ? 'withdrawal' : 'withdrawals'} waiting`,
                  tone: pendingPos.length > 0 ? 'text-warning' : 'text-ink-subtle',
                  go: canGo('po') ? () => onNavigate('po') : undefined,
                },
            {
              key: 'stock',
              label: 'Items low or out of stock',
              value: lowStockItems.length + outOfStockItems.length,
              note: `${outOfStockItems.length} out of stock, ${overStockItems.length} overstocked`,
              tone: lowStockItems.length + outOfStockItems.length > 0 ? 'text-danger' : 'text-ink-subtle',
              go: canGo('transfers') ? () => onNavigate('transfers') : undefined,
            },
          ].map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={c.go}
              disabled={!c.go}
              className="text-left px-5 py-4 hover:bg-surface-subtle disabled:hover:bg-transparent cursor-pointer disabled:cursor-default"
            >
              <span className="block text-xs text-ink-muted">{c.label}</span>
              <span className={`block mt-1 text-[30px] leading-9 font-semibold ${c.tone}`}>{c.value}</span>
              <span className="block mt-0.5 text-2xs text-ink-subtle">{c.note}</span>
            </button>
          ))}
        </div>
        {!isWarehouse && (
          <div className="px-6 py-4 border-t xl:border-t-0 xl:border-l border-line-soft bg-brand-soft/60 flex flex-col justify-center">
            <span className="text-xs text-ink-muted">Committed on purchase orders</span>
            <span className="mt-1 text-[34px] leading-10 font-semibold text-brand-strong">₱{totalPoValue.toLocaleString()}</span>
            <div className="mt-2.5 h-1.5 w-full bg-white rounded-full overflow-hidden" role="img" aria-label={`${fulfillmentPct}% of ordered units received`}>
              <div className="h-full bg-brand rounded-full" style={{ width: `${Math.min(100, fulfillmentPct)}%` }} />
            </div>
            <span className="mt-1.5 text-2xs text-ink-muted">
              {totalReceivedUnits} of {totalOrderedUnits} units received ({fulfillmentPct}%)
            </span>
          </div>
        )}
      </section>

      {/* Row 2: Unified Approval Center (with Status Tabs & Bulk Actions) + Intelligent Inventory Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <div className="bg-white border border-line-soft rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-line-soft flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-sm font-semibold text-ink">
                Approvals
              </span>
              <div className="inline-flex items-center bg-line-soft/60 p-0.5 rounded-lg">
                {(['pending', 'approved', 'rejected'] as const).map((tab) => {
                  const tabCount = countForTab(tab);
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setApprovalStatusTab(tab);
                        setSelectedIds([]);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-2xs font-medium capitalize transition-all cursor-pointer ${
                        approvalStatusTab === tab
                          ? 'bg-white text-ink shadow-2xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <span>{tab}</span>
                      <span
                        className={`text-2xs font-mono tabular-nums px-1 rounded ${
                          approvalStatusTab === tab
                            ? 'bg-surface-sunken text-ink'
                            : 'text-ink-subtle'
                        }`}
                      >
                        {tabCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {(['ALL', 'PR', 'PO', 'WD'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setApprovalFilter(f)}
                  className={`px-2 py-0.5 rounded-md text-2xs font-semibold transition-colors cursor-pointer ${
                    approvalFilter === f
                      ? 'bg-brand text-white'
                      : 'bg-white text-ink-muted border border-line hover:bg-surface-sunken'
                  }`}
                >
                  {f}
                </button>
              ))}
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBulkApprove}
                  className="ml-1 inline-flex items-center gap-1 px-2.5 py-0.5 bg-success hover:bg-[#116948] text-white rounded-md text-2xs font-semibold transition-colors cursor-pointer"
                >
                  <CheckSquare className="w-3 h-3" /> Approve ({selectedIds.length})
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-line-soft">
            {approvalRows.length === 0 ? (
              <div className="py-6 px-4">
                <EmptyState
                  icon={<CheckCircle2 className="w-5 h-5 text-success" />}
                  title={`No ${approvalStatusTab} documents`}
                  description="Switch tabs or document filters above to inspect other approval statuses."
                />
              </div>
            ) : (
              approvalRows.slice(0, 6).map((row) => (
                <div
                  key={row.uid}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-surface-subtle/70 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {row.canApprove && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.uid)}
                        onChange={() => toggleSelect(row.uid)}
                        className="rounded border-line text-brand focus:ring-brand cursor-pointer"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-2xs font-mono font-semibold bg-surface-sunken text-ink-muted border border-line/80">
                          {row.kind}
                        </span>
                        <TxnLink docNo={row.docNo} className="font-mono font-semibold text-ink" />
                        <StatusBadge status={row.status} />
                      </div>
                      <div className="text-2xs text-ink-muted truncate mt-1">{row.subtitle}</div>
                    </div>
                  </div>
                  {canGo(row.targetMod) && (
                    <button
                      type="button"
                      onClick={() => onNavigate(row.targetMod)}
                      className="px-2.5 py-1 bg-white hover:bg-surface-subtle border border-line rounded-md text-2xs font-medium text-ink transition-colors cursor-pointer shrink-0 shadow-2xs"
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
        <div className="bg-white border border-line-soft rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-line-soft flex items-center justify-between">
            <span className="text-base font-semibold text-ink flex items-center gap-2">
              <Package className="w-4 h-4 text-brand" /> Stock levels
            </span>
            {canGo('transfers') && (
              <button
                type="button"
                onClick={() => onNavigate('transfers')}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand-strong hover:underline cursor-pointer"
              >
                Open stock
              </button>
            )}
          </div>
          <div className="divide-y divide-line/70">
            {stock.slice(0, 4).map((s) => {
              const reorderAt = s.reorderPoint ?? 10;
              const isAlert = s.availableStock < reorderAt;
              const alertType = s.availableStock === 0 ? 'OUT_OF_STOCK' : isAlert ? 'LOW_STOCK' : 'OK';
              const suggestedQty = Math.max(1, reorderAt * 2 - s.availableStock);
              const alertKey = `${s.itemCode}:${alertType}`;
              const isAck = acknowledgedKeys.includes(alertKey);

              return (
                <div
                  key={s.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs hover:bg-surface-subtle transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          s.availableStock === 0
                            ? 'bg-danger'
                            : isAlert
                            ? 'bg-warning'
                            : 'bg-success'
                        }`}
                      />
                      <ItemLink code={s.itemCode} className="font-mono font-semibold text-ink" />
                      <span className="text-xs text-ink-muted flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-ink-muted shrink-0" />
                        {s.assignedLocation}
                      </span>
                      {isAck && (
                        <span className="inline-flex items-center gap-0.5 text-2xs text-success font-medium">
                          <CheckCircle2 className="w-3 h-3" /> Ack
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink leading-snug pl-4">
                      {s.description}
                    </p>
                    {isAlert && (
                      <div className="text-xs text-[#9A681B] font-medium pl-4">
                        Threshold {reorderAt} {s.uom} → Suggest +{suggestedQty} {s.uom}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-end gap-1.5 shrink-0 pl-4 sm:pl-0">
                    {isAlert && canGenerateDraftPr && onCreateDraftPrFromReorder && (
                      <button
                        type="button"
                        onClick={() => onCreateDraftPrFromReorder(s, suggestedQty)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand-soft hover:bg-brand-soft text-brand border border-brand-line rounded-md text-2xs font-medium transition-colors cursor-pointer"
                        title="Generate Draft PR (follows standard approval workflow)"
                      >
                        <FilePlus2 className="w-3 h-3" /> Draft PR
                      </button>
                    )}
                    {isAlert && !isAck && (
                      <button
                        type="button"
                        onClick={() => setAcknowledgedKeys((prev) => [...prev, alertKey])}
                        className="px-2.5 py-1 bg-white hover:bg-surface-subtle border border-line rounded-md text-2xs font-medium text-ink-muted transition-colors cursor-pointer"
                        title="Acknowledge alert"
                      >
                        Ack
                      </button>
                    )}
                    <span
                      className={`font-mono font-semibold text-xs px-2.5 py-1 rounded-full border tabular-nums ${
                        s.availableStock === 0
                          ? 'bg-danger-soft text-danger border-danger-line'
                          : isAlert
                          ? 'bg-warning-soft text-warning border-warning-line'
                          : 'bg-success-soft text-success border-success-line'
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
        <div className="bg-white border border-line/80 rounded-xl overflow-hidden shadow-2xs">
          <div className="px-4 py-3 bg-surface-subtle/70 border-b border-line/80 flex items-center justify-between">
            <span className="text-base font-semibold text-ink flex items-center gap-2">
              <Building2 className="w-4 h-4 text-brand" /> Suppliers
            </span>
            <span className="text-2xs text-ink-muted">Actual PO &amp; Receiving Data</span>
          </div>
          {/* Mobile Supplier Cards */}
          <div className="md:hidden divide-y divide-line/70">
            {supplierStats.map((sp) => {
              const rate = sp.orderedQty > 0 ? Math.round((sp.receivedQty / sp.orderedQty) * 100) : 0;
              return (
                <div key={sp.vendor} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-ink">{sp.vendor}</span>
                    <span className="font-mono font-semibold text-ink tabular-nums shrink-0">
                      ₱{sp.totalValue.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-2xs text-ink-muted">
                    <span>{sp.poCount} POs ({sp.completedCount} completed)</span>
                    <span className={`font-mono font-semibold ${rate >= 90 ? 'text-success' : rate >= 50 ? 'text-warning' : 'text-danger'}`}>
                      {sp.receivedQty}/{sp.orderedQty} ({rate}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-surface-sunken rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${rate >= 90 ? 'bg-success' : rate >= 50 ? 'bg-warning' : 'bg-danger'}`}
                      style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {/* Desktop Supplier Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-subtle/50 border-b border-line text-ink-muted">
                  <th className="px-4 py-2.5 font-medium">Supplier</th>
                  <th className="px-4 py-2.5 font-medium text-right">Total POs</th>
                  <th className="px-4 py-2.5 font-medium text-right">Completed</th>
                  <th className="px-4 py-2.5 font-medium text-right">Delivery Completion</th>
                  <th className="px-4 py-2.5 font-medium text-right">Total PO Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {supplierStats.map((sp) => {
                  const rate = sp.orderedQty > 0 ? Math.round((sp.receivedQty / sp.orderedQty) * 100) : 0;
                  return (
                    <tr key={sp.vendor} className="hover:bg-surface-subtle/70 transition-colors">
                      <td className="px-4 py-2.5 font-medium text-ink">{sp.vendor}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">{sp.poCount}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">{sp.completedCount}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2.5 justify-end">
                          <div className="w-24 h-1.5 bg-surface-sunken rounded-full overflow-hidden hidden sm:block">
                            <div
                              className={`h-full rounded-full transition-all ${rate >= 90 ? 'bg-success' : rate >= 50 ? 'bg-warning' : 'bg-danger'}`}
                              style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
                            />
                          </div>
                          <span className={`font-mono font-semibold tabular-nums ${rate >= 90 ? 'text-success' : rate >= 50 ? 'text-warning' : 'text-danger'}`}>
                            {sp.receivedQty}/{sp.orderedQty} ({rate}%)
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-ink tabular-nums">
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

      <div className="bg-white border border-line/80 rounded-xl overflow-hidden shadow-2xs">
        <div className="px-4 py-3 bg-surface-subtle/70 border-b border-line/80 flex items-center justify-between">
          <span className="text-sm font-semibold text-ink">
            Recent activity
          </span>
          {canGo('logs') && (
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="inline-flex items-center gap-1 text-2xs font-medium text-brand hover:text-brand-strong hover:underline cursor-pointer"
            >
              View audit log
            </button>
          )}
        </div>
        {/* Mobile Recent Activity Cards */}
        <div className="md:hidden divide-y divide-line/70">
          {recentLogs.map((l) => (
            <div key={l.id} className="p-3.5 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-2xs font-semibold bg-surface-sunken text-ink border border-line">
                    {l.module}
                  </span>
                  <span className="font-mono font-medium truncate"><TxnLink docNo={l.docNo} /></span>
                </div>
                <span className="font-mono text-2xs text-ink-muted shrink-0">{l.timestamp}</span>
              </div>
              <div className="text-ink">{l.action}</div>
              <div className="text-2xs text-ink-muted">{l.adminOrUser}</div>
            </div>
          ))}
        </div>
        {/* Desktop Recent Transactions Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-subtle/50 border-b border-line text-ink-muted">
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Module</th>
                <th className="px-4 py-2.5 font-medium">Doc No.</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {recentLogs.map((l) => (
                <tr key={l.id} className="hover:bg-surface-subtle/70 transition-colors">
                  <td className="px-4 py-2.5 font-mono text-ink-muted whitespace-nowrap tabular-nums">{l.timestamp}</td>
                  <td className="px-4 py-2.5 font-medium text-ink">
                    {l.module}
                  </td>
                  <td className="px-4 py-2.5 font-mono"><TxnLink docNo={l.docNo} /></td>
                  <td className="px-4 py-2.5 text-ink">{l.action}</td>
                  <td className="px-4 py-2.5 text-ink-muted">{l.adminOrUser}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
