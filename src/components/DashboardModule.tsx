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
  MapPin,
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
import { EmptyState, KpiCard, StatusBadge } from './SharedUI';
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#202B38]">
            Operations Dashboard
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Project: <span className="font-semibold text-[#202B38]">{businessUnit}</span>
            </span>
            <span className="text-[#E2E7ED]">•</span>
            <span>
              Role: <span className="font-medium text-[#202B38]">{activeRole}</span>
            </span>
            <span className="text-[#E2E7ED]">•</span>
            <span>
              Period: <span className="font-mono text-[#202B38]">2026/011</span>
            </span>
            <span className="text-[#E2E7ED]">•</span>
            <span>
              PO Fulfillment:{' '}
              <span className="font-semibold text-[#16845B] tabular-nums">{fulfillmentPct}%</span>
            </span>
          </p>
        </div>

        {/* Client-Friendly Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {canGo('pr') && (
            <button
              type="button"
              onClick={() => onNavigate('pr')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#244A73] hover:bg-[#1E354D] text-white rounded-lg text-xs font-semibold cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" /> New Requisition
            </button>
          )}
          {canGo('po') && (
            <button
              type="button"
              onClick={() => onNavigate('po')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F4F6F8] text-[#202B38] border border-[#E2E7ED] rounded-lg text-xs font-medium cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-[#244A73]" /> Purchase Orders
            </button>
          )}
          {canGo('tracking') && (
            <button
              type="button"
              onClick={() => onNavigate('tracking')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F4F6F8] text-[#202B38] border border-[#E2E7ED] rounded-lg text-xs font-medium cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5 text-[#244A73]" /> Track Orders
            </button>
          )}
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
        <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs shadow-2xs">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Clock className="w-3.5 h-3.5 text-slate-400" /> Recently Viewed
          </span>
          <div className="h-3.5 w-px bg-slate-200 hidden sm:block" />
          {recentDocs.slice(0, 6).map((doc) => (
            <span
              key={doc}
              className="inline-flex items-center px-2.5 py-0.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-md text-[11px] transition-colors"
            >
              <TxnLink docNo={doc} />
            </span>
          ))}
        </div>
      )}

      {/* Row 1: 4 Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Pending Requisitions"
          value={pendingPrs.length}
          subtext={`${prs.length} total PRs recorded`}
          icon={<ClipboardList className="w-4 h-4" />}
          accent="blue"
          onClick={canGo('pr') ? () => onNavigate('pr') : undefined}
        />

        <KpiCard
          label="Pending Purchase Orders"
          value={pendingPos.length}
          subtext={`${pos.length} total POs • ${pendingWds.length} WD pending`}
          icon={<ShoppingCart className="w-4 h-4" />}
          accent="slate"
          onClick={canGo('po') ? () => onNavigate('po') : undefined}
        />

        <KpiCard
          label="Inventory Alerts"
          value={lowStockItems.length + outOfStockItems.length}
          subtext={`${outOfStockItems.length} out of stock • ${overStockItems.length} overstock`}
          icon={<AlertTriangle className="w-4 h-4" />}
          accent={lowStockItems.length + outOfStockItems.length > 0 ? 'amber' : 'emerald'}
          onClick={canGo('transfers') ? () => onNavigate('transfers') : undefined}
        />

        {!isWarehouse ? (
          <KpiCard
            label="Committed PO Value"
            value={`₱${totalPoValue.toLocaleString()}`}
            subtext={`${totalReceivedUnits}/${totalOrderedUnits} units received (${fulfillmentPct}%)`}
            icon={<Wallet className="w-4 h-4" />}
            accent="emerald"
            progressPct={fulfillmentPct}
          />
        ) : (
          <KpiCard
            label="Pending Receiving"
            value={pos.filter((p) => p.status === 'Approved' || p.status === 'Partially Received').length}
            subtext={`${discrepancyAdjustments.length} stock adjustment discrepancies`}
            icon={<Package className="w-4 h-4" />}
            accent="emerald"
            onClick={canGo('receiving') ? () => onNavigate('receiving') : undefined}
          />
        )}
      </div>

      {/* Row 2: Unified Approval Center (with Status Tabs & Bulk Actions) + Intelligent Inventory Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="bg-white border border-[#E2E7ED] rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E7ED] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-base font-semibold text-[#202B38]">
                Unified Approval Center
              </span>
              <div className="inline-flex items-center bg-slate-200/60 p-0.5 rounded-lg">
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
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium capitalize transition-all cursor-pointer ${
                        approvalStatusTab === tab
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span>{tab}</span>
                      <span
                        className={`text-[10px] font-mono tabular-nums px-1 rounded ${
                          approvalStatusTab === tab
                            ? 'bg-slate-100 text-slate-700'
                            : 'text-slate-400'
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
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                    approvalFilter === f
                      ? 'bg-[#244A73] text-white'
                      : 'bg-white text-[#64748B] border border-[#E2E7ED] hover:bg-[#F4F6F8]'
                  }`}
                >
                  {f}
                </button>
              ))}
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBulkApprove}
                  className="ml-1 inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#16845B] hover:bg-[#116948] text-white rounded-md text-[10px] font-semibold transition-colors cursor-pointer"
                >
                  <CheckSquare className="w-3 h-3" /> Approve ({selectedIds.length})
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {approvalRows.length === 0 ? (
              <div className="py-6 px-4">
                <EmptyState
                  icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />}
                  title={`No ${approvalStatusTab} documents`}
                  description="Switch tabs or document filters above to inspect other approval statuses."
                />
              </div>
            ) : (
              approvalRows.slice(0, 6).map((row) => (
                <div
                  key={row.uid}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {row.canApprove && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.uid)}
                        onChange={() => toggleSelect(row.uid)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 text-slate-600 border border-slate-200/80">
                          {row.kind}
                        </span>
                        <TxnLink docNo={row.docNo} className="font-mono font-semibold text-slate-900" />
                        <StatusBadge status={row.status} />
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-1">{row.subtitle}</div>
                    </div>
                  </div>
                  {canGo(row.targetMod) && (
                    <button
                      type="button"
                      onClick={() => onNavigate(row.targetMod)}
                      className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-md text-[11px] font-medium text-slate-700 transition-colors cursor-pointer shrink-0 shadow-2xs"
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
        <div className="bg-white border border-[#E2E7ED] rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E7ED] flex items-center justify-between">
            <span className="text-base font-semibold text-[#202B38] flex items-center gap-2">
              <Package className="w-4 h-4 text-[#244A73]" /> Inventory Intelligence
            </span>
            {canGo('transfers') && (
              <button
                type="button"
                onClick={() => onNavigate('transfers')}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[#244A73] hover:text-[#1E354D] hover:underline cursor-pointer"
              >
                Open Inventory <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="divide-y divide-[#E2E7ED]/70">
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
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px] hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          s.availableStock === 0
                            ? 'bg-[#C34D4D]'
                            : isAlert
                            ? 'bg-[#C58A32]'
                            : 'bg-[#16845B]'
                        }`}
                      />
                      <ItemLink code={s.itemCode} className="font-mono font-semibold text-[#202B38]" />
                      <span className="text-xs text-[#64748B] flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#64748B] shrink-0" />
                        {s.assignedLocation}
                      </span>
                      {isAck && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-[#16845B] font-medium">
                          <CheckCircle2 className="w-3 h-3" /> Ack
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-[#202B38] leading-snug pl-4">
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                        title="Generate Draft PR (follows standard approval workflow)"
                      >
                        <FilePlus2 className="w-3 h-3" /> Draft PR
                      </button>
                    )}
                    {isAlert && !isAck && (
                      <button
                        type="button"
                        onClick={() => setAcknowledgedKeys((prev) => [...prev, alertKey])}
                        className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-md text-[11px] font-medium text-slate-600 transition-colors cursor-pointer"
                        title="Acknowledge alert"
                      >
                        Ack
                      </button>
                    )}
                    <span
                      className={`font-mono font-semibold text-xs px-2.5 py-1 rounded-full border tabular-nums ${
                        s.availableStock === 0
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : isAlert
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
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
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
          <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between">
            <span className="text-base font-semibold text-[#202B38] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#244A73]" /> Supplier Performance
            </span>
            <span className="text-[11px] text-slate-500">Actual PO &amp; Receiving Data</span>
          </div>
          {/* Mobile Supplier Cards */}
          <div className="md:hidden divide-y divide-[#E2E7ED]/70">
            {supplierStats.map((sp) => {
              const rate = sp.orderedQty > 0 ? Math.round((sp.receivedQty / sp.orderedQty) * 100) : 0;
              return (
                <div key={sp.vendor} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[#202B38]">{sp.vendor}</span>
                    <span className="font-mono font-semibold text-[#202B38] tabular-nums shrink-0">
                      ₱{sp.totalValue.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span>{sp.poCount} POs ({sp.completedCount} completed)</span>
                    <span className={`font-mono font-semibold ${rate >= 90 ? 'text-[#16845B]' : rate >= 50 ? 'text-[#C58A32]' : 'text-[#C34D4D]'}`}>
                      {sp.receivedQty}/{sp.orderedQty} ({rate}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#F4F6F8] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${rate >= 90 ? 'bg-[#16845B]' : rate >= 50 ? 'bg-[#C58A32]' : 'bg-[#C34D4D]'}`}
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
                <tr className="bg-slate-50/50 border-b border-slate-200 text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Supplier</th>
                  <th className="px-4 py-2.5 font-medium text-right">Total POs</th>
                  <th className="px-4 py-2.5 font-medium text-right">Completed</th>
                  <th className="px-4 py-2.5 font-medium text-right">Delivery Completion</th>
                  <th className="px-4 py-2.5 font-medium text-right">Total PO Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {supplierStats.map((sp) => {
                  const rate = sp.orderedQty > 0 ? Math.round((sp.receivedQty / sp.orderedQty) * 100) : 0;
                  return (
                    <tr key={sp.vendor} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-2.5 font-medium text-slate-900">{sp.vendor}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">{sp.poCount}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">{sp.completedCount}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2.5 justify-end">
                          <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                            <div
                              className={`h-full rounded-full transition-all ${rate >= 90 ? 'bg-emerald-500' : rate >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                              style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
                            />
                          </div>
                          <span className={`font-mono font-semibold tabular-nums ${rate >= 90 ? 'text-emerald-700' : rate >= 50 ? 'text-amber-700' : 'text-rose-700'}`}>
                            {sp.receivedQty}/{sp.orderedQty} ({rate}%)
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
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

      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
        <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between">
          <span className="text-base font-semibold text-[#202B38]">
            Recent Transactions
          </span>
          {canGo('logs') && (
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#244A73] hover:text-[#1E354D] hover:underline cursor-pointer"
            >
              View Audit Logs <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
        {/* Mobile Recent Activity Cards */}
        <div className="md:hidden divide-y divide-[#E2E7ED]/70">
          {recentLogs.map((l) => (
            <div key={l.id} className="p-3.5 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F4F6F8] text-[#202B38] border border-[#E2E7ED]">
                    {l.module}
                  </span>
                  <span className="font-mono font-medium truncate"><TxnLink docNo={l.docNo} /></span>
                </div>
                <span className="font-mono text-[10px] text-[#64748B] shrink-0">{l.timestamp}</span>
              </div>
              <div className="text-[#202B38]">{l.action}</div>
              <div className="text-[11px] text-[#64748B]">{l.adminOrUser}</div>
            </div>
          ))}
        </div>
        {/* Desktop Recent Transactions Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-200 text-slate-500">
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Module</th>
                <th className="px-4 py-2.5 font-medium">Doc No.</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentLogs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap tabular-nums">{l.timestamp}</td>
                  <td className="px-4 py-2.5 font-medium text-[#202B38]">
                    {l.module}
                  </td>
                  <td className="px-4 py-2.5 font-mono"><TxnLink docNo={l.docNo} /></td>
                  <td className="px-4 py-2.5 text-slate-700">{l.action}</td>
                  <td className="px-4 py-2.5 text-slate-500">{l.adminOrUser}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
