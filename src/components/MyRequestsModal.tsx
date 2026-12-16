
import { useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  FileBarChart2,
  PackageMinus,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import type {
  FileAttachment,
  ModuleKey,
  PoRecord,
  PrRecord,
  UserRole,
  WithdrawalRecord,
} from '../types/erp';
import {
  AttachmentCellButton,
  AttachmentViewerModal,
  StatusBadge,
  SummaryReportModal,
  getPoStageLabel,
  getPrStageLabel,
  getWithdrawalStageLabel,
} from './SharedUI';

interface MyRequestsModalProps {
  activeRole: UserRole;
  prs: PrRecord[];
  pos: PoRecord[];
  withdrawals: WithdrawalRecord[];
  onNavigate: (module: ModuleKey) => void;
  onOpenNewRequest: () => void;
  onClose: () => void;
}

export function MyRequestsModal({
  activeRole,
  prs,
  pos,
  withdrawals,
  onNavigate,
  onOpenNewRequest,
  onClose,
}: MyRequestsModalProps) {
  const [filterType, setFilterType] = useState<'ALL' | 'PR' | 'ISS' | 'PO'>('ALL');
  const [query, setQuery] = useState('');
  const [viewingAttachments, setViewingAttachments] = useState<{
    docNo: string;
    attachments: FileAttachment[];
  } | null>(null);
  const [showSummary, setShowSummary] = useState(false);

  const q = query.trim().toLowerCase();

  const filteredPrs =
    filterType === 'ALL' || filterType === 'PR'
      ? prs.filter(
          (p) =>
            p.prNo.toLowerCase().includes(q) ||
            p.refDocNo.toLowerCase().includes(q) ||
            p.applicant.toLowerCase().includes(q) ||
            p.status.toLowerCase().includes(q)
        )
      : [];

  const filteredWithdrawals =
    filterType === 'ALL' || filterType === 'ISS'
      ? withdrawals.filter(
          (w) =>
            w.wdNo.toLowerCase().includes(q) ||
            w.requestedBy.toLowerCase().includes(q) ||
            w.jobNo.toLowerCase().includes(q) ||
            w.status.toLowerCase().includes(q) ||
            w.items.some((it) => it.itemCode.toLowerCase().includes(q))
        )
      : [];

  const filteredPos =
    filterType === 'ALL' || filterType === 'PO'
      ? pos.filter(
          (p) =>
            p.poNo.toLowerCase().includes(q) ||
            p.prNo.toLowerCase().includes(q) ||
            p.vendor.toLowerCase().includes(q) ||
            p.status.toLowerCase().includes(q)
        )
      : [];

  const totalCount = prs.length + withdrawals.length + pos.length;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-md shadow-2xl border border-ink-subtle w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-ink text-white shrink-0">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#4da3ff]" />
            <span className="text-xs font-bold uppercase tracking-wide">
              All Requests Overview — {activeRole} ({totalCount} Total)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSummary(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#32363e] hover:bg-[#3f444e] text-white border border-[#454b56] text-2xs font-semibold rounded-md cursor-pointer"
            >
              <FileBarChart2 className="w-3.5 h-3.5" /> Summary Report
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNewRequest();
              }}
              className="px-2.5 py-1 bg-brand hover:bg-brand-strong text-white text-2xs font-semibold rounded-md cursor-pointer"
            >
              + New Request
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-300 hover:text-white cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="px-4 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-1 flex-wrap">
            {[
              { key: 'ALL', label: `All (${totalCount})` },
              { key: 'PR', label: `Purchase Requisitions (${prs.length})` },
              { key: 'ISS', label: `Material Withdrawals (${withdrawals.length})` },
              { key: 'PO', label: `Purchase Orders (${pos.length})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterType(tab.key as typeof filterType)}
                className={`px-2.5 py-1 rounded-md text-2xs font-semibold border cursor-pointer ${
                  filterType === tab.key
                    ? 'bg-brand text-white border-brand'
                    : 'bg-white text-ink border-line hover:bg-line-soft'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search doc no., user, status..."
              className="w-full h-7 pl-7 pr-2 text-xs border border-line rounded-md bg-white"
            />
          </div>
        </div>

        {/* Requests List */}
        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Purchase Requisitions */}
          {filteredPrs.length > 0 && (
            <div className="border border-line rounded-md overflow-hidden">
              <div className="px-3 py-1.5 bg-brand-soft border-b border-line flex items-center justify-between">
                <span className="font-bold text-brand-strong flex items-center gap-1.5 uppercase text-2xs">
                  <ClipboardList className="w-3.5 h-3.5" /> Purchase Requisitions (PR)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('pr');
                    onClose();
                  }}
                  className="text-2xs font-semibold text-brand-strong hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Open PR Module <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-sunken border-b border-line text-ink">
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">PR No.</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">PO No.</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Requester</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Ref Doc / PQTO</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Items</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Files</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Created</th>
                      <th className="px-2.5 py-1.5 font-semibold">Status &amp; Delivery Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredPrs.map((pr, idx) => {
                      const linkedPos = pos.filter((p) => p.prNo === pr.prNo);
                      const primaryPo = linkedPos[0];
                      const stage = getPrStageLabel(pr.status, primaryPo);
                      return (
                        <tr key={pr.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                          <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">{pr.prNo}</td>
                          <td className="px-2.5 py-1.5 font-mono text-brand-strong font-semibold border-r border-line-soft">
                            {linkedPos.length > 0 ? linkedPos.map((p) => p.poNo).join(', ') : '—'}
                          </td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">{pr.applicant}</td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">
                            <span className="font-mono">{pr.refDocNo}</span>
                            <span className="text-ink-muted ml-1.5 text-2xs">({pr.pqtoNo})</span>
                          </td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">{pr.items.length} line(s)</td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">
                            <AttachmentCellButton
                              attachments={pr.attachments}
                              onOpen={() => setViewingAttachments({ docNo: pr.prNo, attachments: pr.attachments })}
                            />
                          </td>
                          <td className="px-2.5 py-1.5 font-mono text-ink-muted border-r border-line-soft">{pr.createdAt}</td>
                          <td className="px-2.5 py-1.5 space-y-0.5">
                            <StatusBadge status={pr.status} />
                            <div className={`text-2xs font-medium ${stage.colorClass}`}>
                              {stage.label}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Material Withdrawals */}
          {filteredWithdrawals.length > 0 && (
            <div className="border border-line rounded-md overflow-hidden">
              <div className="px-3 py-1.5 bg-[#f4fbf6] border-b border-line flex items-center justify-between">
                <span className="font-bold text-success flex items-center gap-1.5 uppercase text-2xs">
                  <PackageMinus className="w-3.5 h-3.5" /> Material Withdrawals (WD)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('withdrawal');
                    onClose();
                  }}
                  className="text-2xs font-semibold text-success hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Open WD Module <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-sunken border-b border-line text-ink">
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Slip No.</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Requester</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Item</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line text-right">Qty</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Files</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Date</th>
                      <th className="px-2.5 py-1.5 font-semibold">Status &amp; Issuance Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredWithdrawals.map((w, idx) => {
                      const stage = getWithdrawalStageLabel(w.status);
                      return (
                        <tr key={w.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                          <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">{w.wdNo}</td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">{w.requestedBy}</td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">
                            <span className="font-mono font-semibold">{w.items[0]?.itemCode}</span>
                            {w.items[0]?.description && (
                              <span className="text-ink-muted ml-1.5 text-2xs">{w.items[0].description}</span>
                            )}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-semibold border-r border-line-soft">
                            {w.items[0]?.requestedQty} {w.items[0]?.uom}
                          </td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">
                            <AttachmentCellButton
                              attachments={w.attachments}
                              onOpen={() => setViewingAttachments({ docNo: w.wdNo, attachments: w.attachments })}
                            />
                          </td>
                          <td className="px-2.5 py-1.5 font-mono text-ink-muted border-r border-line-soft">{w.performedAt}</td>
                          <td className="px-2.5 py-1.5 space-y-0.5">
                            <StatusBadge status={w.status} />
                            <div className={`text-2xs font-medium ${stage.colorClass}`}>
                              {stage.label}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Purchase Orders */}
          {filteredPos.length > 0 && (
            <div className="border border-line rounded-md overflow-hidden">
              <div className="px-3 py-1.5 bg-surface-sunken border-b border-line flex items-center justify-between">
                <span className="font-bold text-ink flex items-center gap-1.5 uppercase text-2xs">
                  <ShoppingCart className="w-3.5 h-3.5" /> Purchase Orders (PO)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('po');
                    onClose();
                  }}
                  className="text-2xs font-semibold text-brand-strong hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Open PO Module <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-sunken border-b border-line text-ink">
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">PO No.</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">PR No.</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Applicant</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Vendor</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Files</th>
                      <th className="px-2.5 py-1.5 font-semibold border-r border-line">Comments</th>
                      <th className="px-2.5 py-1.5 font-semibold">Status &amp; Delivery Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredPos.map((po, idx) => {
                      const stage = getPoStageLabel(po.status);
                      return (
                        <tr key={po.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                          <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">{po.poNo}</td>
                          <td className="px-2.5 py-1.5 font-mono text-brand-strong border-r border-line-soft">{po.prNo}</td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">{po.applicant}</td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">{po.vendor}</td>
                          <td className="px-2.5 py-1.5 border-r border-line-soft">
                            <AttachmentCellButton
                              attachments={po.attachments}
                              onOpen={() => setViewingAttachments({ docNo: po.poNo, attachments: po.attachments })}
                            />
                          </td>
                          <td className="px-2.5 py-1.5 text-danger border-r border-line-soft">
                            {po.rejectionComments || '—'}
                          </td>
                          <td className="px-2.5 py-1.5 space-y-0.5">
                            <StatusBadge status={po.status} />
                            <div className={`text-2xs font-medium ${stage.colorClass}`}>
                              {stage.label}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {filteredPrs.length === 0 && filteredWithdrawals.length === 0 && filteredPos.length === 0 && (
            <div className="text-center py-8 text-ink-muted">
              No requests match your search filter.
            </div>
          )}
        </div>
      </div>

      {viewingAttachments && (
        <AttachmentViewerModal
          docNo={viewingAttachments.docNo}
          attachments={viewingAttachments.attachments}
          onClose={() => setViewingAttachments(null)}
        />
      )}

      {showSummary && (
        <SummaryReportModal
          title={`Requests Summary (${activeRole})`}
          headers={['Type', 'Document No.', 'Requester / Applicant', 'Reference', 'Date', 'Status']}
          rows={[
            ...filteredPrs.map((p) => ['PR', p.prNo, p.applicant, p.refDocNo, p.createdAt, p.status]),
            ...filteredWithdrawals.map((w) => ['WD', w.wdNo, w.requestedBy, w.jobNo, w.performedAt, w.status]),
            ...filteredPos.map((po) => ['PO', po.poNo, po.applicant, po.vendor, po.createdAt, po.status]),
          ]}
          onClose={() => setShowSummary(false)}
        />
      )}
    </div>
  );
}

