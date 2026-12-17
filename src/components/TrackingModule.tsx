import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileBarChart2,
  Route,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import type {
  FileAttachment,
  ModuleKey,
  PoRecord,
  PqtoRecord,
  PrRecord,
  ReceivingRecord,
  TransactionLog,
  UserRole,
  WithdrawalRecord,
} from '../types/erp';
import {
  AttachmentCellButton,
  AttachmentViewerModal,
  DetailDrawer,
  StatusBadge,
  SummaryReportModal,
} from './SharedUI';
import { TxnLink } from './QuickTrackContext';
import { exportRowsToExcel } from '../utils/exportCsv';

interface TrackingModuleProps {
  activeRole: UserRole;
  pqtos: PqtoRecord[];
  prs: PrRecord[];
  pos: PoRecord[];
  receivings: ReceivingRecord[];
  withdrawals: WithdrawalRecord[];
  logs: TransactionLog[];
  initialQuery?: string;
  allowedModules?: ModuleKey[];
  onNavigate: (module: ModuleKey) => void;
}

type StepState = 'done' | 'active' | 'rejected' | 'pending';

interface PipelineStep {
  label: string;
  docNo: string;
  subDocNo?: string;
  fullDocNo?: string;
  detail: string;
  state: StepState;
}

export function TrackingModule({
  activeRole: _activeRole,
  pqtos,
  prs,
  pos,
  receivings,
  withdrawals,
  logs,
  initialQuery = '',
  allowedModules,
  onNavigate,
}: TrackingModuleProps) {
  const [stageFilter, setStageFilter] = useState<'ALL' | 'PR' | 'PO' | 'DELIVERY' | 'DONE'>('ALL');
  const [query, setQuery] = useState(initialQuery);
  const [showSummary, setShowSummary] = useState(false);
  const [detailPrId, setDetailPrId] = useState<string | null>(null);
  const [viewingAttachments, setViewingAttachments] = useState<{
    docNo: string;
    attachments: FileAttachment[];
  } | null>(null);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      setStageFilter('ALL');
    }
  }, [initialQuery]);

  const q = query.trim().toLowerCase();

  // Build end-to-end tracking chains anchored on every PR
  const chains = prs.map((pr) => {
    const pqto = pqtos.find((p) => p.pqtoNo === pr.pqtoNo);
    const linkedPos = pos.filter((p) => p.prNo === pr.prNo);
    const primaryPo = linkedPos[0];
    const linkedReceivings = linkedPos.flatMap((po) =>
      receivings.filter((r) => r.poNo === po.poNo)
    );
    const prItemCodes = new Set(pr.items.map((i) => i.itemCode));
    const linkedWithdrawals = withdrawals.filter((w) =>
      w.items.some((wi) => prItemCodes.has(wi.itemCode))
    );

    const totalOrderedQty = linkedPos.reduce(
      (sum, po) => sum + po.items.reduce((s, it) => s + it.poQty, 0),
      0
    );
    const totalReceivedQty = linkedPos.reduce(
      (sum, po) => sum + po.items.reduce((s, it) => s + it.receivedQty, 0),
      0
    );

    const totalPqtoItems = pqto?.items.length ?? pr.items.length;
    const prsOnPqto = pqto ? prs.filter((p) => p.pqtoNo === pqto.pqtoNo) : [pr];
    const lineMatchesPqto = (pi: NonNullable<typeof pqto>['items'][number], li: PrRecord['items'][number]) => {
      const piCode = pi.itemCode.trim().toUpperCase();
      const liCode = li.itemCode.trim().toUpperCase();
      const piDesc = pi.description.trim().toLowerCase();
      const liDesc = li.description.trim().toLowerCase();
      return (piCode !== '' && liCode === piCode) || (piDesc !== '' && liDesc === piDesc);
    };
    const inPrItemsOnPqto = pqto
      ? pqto.items.filter((pi) => prsOnPqto.some((p) => p.items.some((li) => lineMatchesPqto(pi, li)))).length
      : pr.items.length;
    const approvedItemsOnPqto = pqto
      ? pqto.items.filter((pi) =>
          prsOnPqto.some(
            (p) =>
              (p.status === 'Approved' || p.status === 'Converted to PO') &&
              p.items.some((li) => lineMatchesPqto(pi, li))
          )
        ).length
      : pr.status === 'Approved' || pr.status === 'Converted to PO'
      ? pr.items.length
      : 0;
    const boqRef = pr.boqNo || pqto?.boqNo;

    // Step 1: BOQ / PQTO
    const step1: PipelineStep = {
      label: '1. BOQ & PQTO',
      docNo: pr.pqtoNo || 'PQTO-2026-001',
      subDocNo: boqRef,
      fullDocNo: boqRef ? `${boqRef} → ${pr.pqtoNo || 'PQTO'}` : pr.pqtoNo || 'PQTO-2026-001',
      detail: `${approvedItemsOnPqto}/${totalPqtoItems} approved to PR (${inPrItemsOnPqto}/${totalPqtoItems} in PR)`,
      state: totalPqtoItems > 0 && approvedItemsOnPqto === totalPqtoItems ? 'done' : 'active',
    };

    // Step 2: PR Submitted
    const step2: PipelineStep = {
      label: '2. PR Request',
      docNo: pr.prNo,
      detail: `${pr.applicant} (${pr.items.length} items)`,
      state: pr.status === 'Draft' ? 'active' : 'done',
    };

    // Step 3: REQ Approver
    let step3State: StepState = 'pending';
    let step3Detail = 'Waiting for REQ Approver';
    if (pr.status === 'Draft') {
      step3State = 'pending';
      step3Detail = 'Submit PR first';
    } else if (pr.status === 'Pending Approval') {
      step3State = 'active';
      step3Detail = 'Pending REQ Approver';
    } else if (pr.status === 'Rejected') {
      step3State = 'rejected';
      step3Detail = 'Rejected by REQ Approver';
    } else {
      step3State = 'done';
      step3Detail = 'Approved by REQ Approver';
    }
    const step3: PipelineStep = {
      label: '3. REQ Approval',
      docNo: pr.prNo,
      detail: step3Detail,
      state: step3State,
    };

    // Step 4: PO Created & PO Approver
    let step4State: StepState = 'pending';
    let step4Doc = 'Pending PO';
    let step4FullDoc = 'Pending PO';
    let step4Detail = 'Awaiting PO creation';
    if (primaryPo) {
      step4FullDoc = linkedPos.map((p) => p.poNo).join(', ');
      step4Doc =
        linkedPos.length > 1
          ? `${linkedPos[0].poNo} +${linkedPos.length - 1} more`
          : linkedPos[0].poNo;
      if (primaryPo.status === 'Pending Approval') {
        step4State = 'active';
        step4Detail = 'Pending PO Approver';
      } else if (primaryPo.status === 'Returned to Applicant') {
        step4State = 'rejected';
        step4Detail = primaryPo.rejectionComments || 'Returned by PO Approver';
      } else {
        step4State = 'done';
        step4Detail = `Approved (${primaryPo.vendor.split(' ')[0]})`;
      }
    } else if (pr.status === 'Approved') {
      step4State = 'active';
      step4Detail = 'Ready to Generate PO';
    }
    const step4: PipelineStep = {
      label: '4. PO & Approval',
      docNo: step4Doc,
      fullDocNo: step4FullDoc,
      detail: step4Detail,
      state: step4State,
    };

    // Step 5: GRN Delivery / Warehouse Receiving
    let step5State: StepState = 'pending';
    let step5Doc = 'Awaiting Delivery';
    let step5Detail = 'Not yet dispatched to Receiver';
    if (primaryPo) {
      if (primaryPo.status === 'Approved') {
        step5State = 'active';
        step5Doc = 'In Transit';
        step5Detail = `Sent to Receiver (0 / ${totalOrderedQty} recv)`;
      } else if (primaryPo.status === 'Partially Received') {
        step5State = 'active';
        step5Doc = linkedReceivings.map((r) => r.grnNo).join(', ') || 'Partial Receiving';
        step5Detail = `On Delivery (${totalReceivedQty} / ${totalOrderedQty} recv)`;
      } else if (primaryPo.status === 'Completed') {
        step5State = 'done';
        step5Doc = linkedReceivings.map((r) => r.grnNo).join(', ') || 'Completed';
        step5Detail = `Delivered in Full (${totalReceivedQty} / ${totalOrderedQty})`;
      }
    }
    const step5: PipelineStep = {
      label: '5. Receiving (RCV)',
      docNo: step5Doc,
      detail: step5Detail,
      state: step5State,
    };

    // Step 6: Site Issuance (ISS)
    let step6State: StepState = 'pending';
    let step6Doc = 'Pending Issuance';
    let step6Detail = 'Awaiting site withdrawal';
    if (linkedWithdrawals.length > 0) {
      const issuedQty = linkedWithdrawals.reduce(
        (sum, w) => sum + w.items.reduce((s, it) => s + it.requestedQty, 0),
        0
      );
      step6State = primaryPo?.status === 'Completed' ? 'done' : 'active';
      step6Doc = linkedWithdrawals.map((w) => w.wdNo).join(', ');
      step6Detail = `${issuedQty} units withdrawn to site`;
    }
    const step6: PipelineStep = {
      label: '6. Site Issuance',
      docNo: step6Doc,
      detail: step6Detail,
      state: step6State,
    };

    // Determine overall category for filtering
    let category: 'PR' | 'PO' | 'DELIVERY' | 'DONE' = 'PR';
    if (primaryPo?.status === 'Completed') {
      category = 'DONE';
    } else if (
      primaryPo?.status === 'Approved' ||
      primaryPo?.status === 'Partially Received'
    ) {
      category = 'DELIVERY';
    } else if (primaryPo || pr.status === 'Approved') {
      category = 'PO';
    } else {
      category = 'PR';
    }

    const allFiles: FileAttachment[] = [
      ...pr.attachments,
      ...linkedPos.flatMap((p) => p.attachments),
      ...linkedReceivings.flatMap((r) => r.attachments),
    ];

    const relatedLogs = logs.filter(
      (l) =>
        l.docNo === pr.prNo ||
        linkedPos.some((p) => p.poNo === l.docNo) ||
        linkedReceivings.some((r) => r.grnNo === l.docNo)
    );

    return {
      pr,
      linkedPos,
      primaryPo,
      linkedReceivings,
      linkedWithdrawals,
      totalOrderedQty,
      totalReceivedQty,
      approvedItemsOnPqto,
      totalPqtoItems,
      steps: [step1, step2, step3, step4, step5, step6],
      category,
      allFiles,
      relatedLogs,
      lastLog: relatedLogs[0],
    };
  });

  const filteredChains = chains.filter((c) => {
    const matchesStage = stageFilter === 'ALL' || c.category === stageFilter;
    const matchesQuery =
      !q ||
      c.pr.prNo.toLowerCase().includes(q) ||
      c.pr.pqtoNo.toLowerCase().includes(q) ||
      c.pr.refDocNo.toLowerCase().includes(q) ||
      c.pr.applicant.toLowerCase().includes(q) ||
      c.linkedPos.some(
        (p) =>
          p.poNo.toLowerCase().includes(q) ||
          p.vendor.toLowerCase().includes(q) ||
          p.iaas2RefNo.toLowerCase().includes(q)
      ) ||
      c.linkedReceivings.some(
        (r) => r.grnNo.toLowerCase().includes(q) || r.drNo.toLowerCase().includes(q)
      ) ||
      c.pr.items.some((i) => i.itemCode.toLowerCase().includes(q));
    return matchesStage && matchesQuery;
  });

  const countByCategory = {
    ALL: chains.length,
    PR: chains.filter((c) => c.category === 'PR').length,
    PO: chains.filter((c) => c.category === 'PO').length,
    DELIVERY: chains.filter((c) => c.category === 'DELIVERY').length,
    DONE: chains.filter((c) => c.category === 'DONE').length,
  };

  const trackingHeaders = [
    'PR No.',
    'Ref Doc No.',
    'Requester',
    'PO No.(s)',
    'GRN No.(s)',
    'Items',
    'Ordered Qty',
    'Received Qty',
    'Status',
  ];

  const trackingRows = filteredChains.map((c) => [
    c.pr.prNo,
    c.pr.refDocNo,
    c.pr.applicant,
    c.linkedPos.map((p) => p.poNo).join(', ') || '—',
    c.linkedReceivings.map((r) => r.grnNo).join(', ') || '—',
    c.pr.items.map((i) => `${i.itemCode} (${i.requestedQty})`).join('; '),
    c.totalOrderedQty,
    c.totalReceivedQty,
    c.primaryPo ? c.primaryPo.status : c.pr.status,
  ]);

  return (
    <div className="space-y-3">
      {/* Header & Summary Strip */}
      <div className="bg-white border border-line rounded-lg p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-2">
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-brand" />
            <span className="text-sm font-semibold text-ink">
              Requests and their progress
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                exportRowsToExcel(
                  'order-tracking-report.xlsx',
                  'Order Tracking',
                  trackingHeaders,
                  trackingRows
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-surface-sunken text-ink border border-line text-2xs font-medium rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-success" /> Export Excel
            </button>
            <button
              type="button"
              onClick={() => setShowSummary(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-surface-sunken text-ink border border-line text-2xs font-medium rounded-md cursor-pointer"
            >
              <FileBarChart2 className="w-3.5 h-3.5 text-brand" /> Summary / PDF
            </button>
          </div>
        </div>

        {/* Filter Pills + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'ALL', label: `All Requests (${countByCategory.ALL})` },
              { key: 'PR', label: `1. REQ Approval (${countByCategory.PR})` },
              { key: 'PO', label: `2. PO Approval (${countByCategory.PO})` },
              { key: 'DELIVERY', label: `3. On Delivery / RCV (${countByCategory.DELIVERY})` },
              { key: 'DONE', label: `4. Completed (${countByCategory.DONE})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStageFilter(tab.key as typeof stageFilter)}
                className={`px-2.5 py-1 rounded-md text-2xs font-semibold border cursor-pointer ${
                  stageFilter === tab.key
                    ? 'bg-brand text-white border-brand'
                    : 'bg-white text-ink border-line hover:bg-line-soft'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Track by PR, PO, RCV, DR, Item, Vendor..."
              className="w-full h-7 pl-8 pr-2 text-xs border border-line rounded-md bg-white"
            />
          </div>
        </div>
      </div>

      {/* Tracked Request Chains */}
      <div className="space-y-3">
        {filteredChains.length === 0 ? (
          <div className="bg-white border border-line rounded-lg p-8 text-center text-xs text-ink-muted">
            No tracked orders match your filter.
          </div>
        ) : (
          filteredChains.map((chain) => (
            <div
              key={chain.pr.id}
              className="bg-white border border-line rounded-lg overflow-hidden"
            >
              {/* Card Header */}
              <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <TxnLink docNo={chain.pr.prNo} className="font-bold" />
                  {chain.linkedPos.length > 0 && (
                    <>
                      <ArrowRight className="w-3 h-3 text-ink-muted" />
                      <span className="inline-flex flex-wrap items-center gap-1">
                        {chain.linkedPos.map((p, i) => (
                          <span key={p.id} className="inline-flex items-center gap-1">
                            {i > 0 && <span className="text-ink-muted">,</span>}
                            <TxnLink docNo={p.poNo} className="font-bold" />
                          </span>
                        ))}
                      </span>
                    </>
                  )}
                  {chain.linkedReceivings.length > 0 && (
                    <>
                      <ArrowRight className="w-3 h-3 text-ink-muted" />
                      <span className="inline-flex flex-wrap items-center gap-1">
                        {chain.linkedReceivings.map((r, i) => (
                          <span key={r.id} className="inline-flex items-center gap-1">
                            {i > 0 && <span className="text-ink-muted">,</span>}
                            <TxnLink docNo={r.grnNo} className="font-bold text-success" />
                          </span>
                        ))}
                      </span>
                    </>
                  )}
                  <span className="text-ink-muted">•</span>
                  <span className="text-ink-muted">
                    Requester: <strong>{chain.pr.applicant}</strong>
                  </span>
                  <span className="text-ink-muted">•</span>
                  <StatusBadge status={chain.primaryPo ? chain.primaryPo.status : chain.pr.status} />
                  {chain.totalPqtoItems > 0 && chain.approvedItemsOnPqto < chain.totalPqtoItems && (
                    <span className="px-2 py-0.5 text-2xs font-semibold rounded-md border bg-[#fff4e5] text-[#8a4b00] border-[#f5c27a]">
                      {chain.approvedItemsOnPqto}/{chain.totalPqtoItems} BOQ/PQTO Approved
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <AttachmentCellButton
                    attachments={chain.allFiles}
                    onOpen={() =>
                      setViewingAttachments({
                        docNo: `${chain.pr.prNo}${chain.primaryPo ? ` / ${chain.primaryPo.poNo}` : ''}`,
                        attachments: chain.allFiles,
                      })
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setDetailPrId(chain.pr.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-surface-sunken border border-line rounded-md text-2xs font-medium text-ink cursor-pointer"
                  >
                    <Eye className="w-3 h-3 text-brand" /> View Details
                  </button>
                  {chain.category === 'PR' && (!allowedModules || allowedModules.includes('pr')) && (
                    <button
                      type="button"
                      onClick={() => onNavigate('pr')}
                      className="px-2 py-0.5 bg-white hover:bg-line-soft border border-line rounded-md text-2xs font-semibold text-brand-strong cursor-pointer"
                    >
                      Open PR
                    </button>
                  )}
                  {chain.category === 'PO' && (!allowedModules || allowedModules.includes('po')) && (
                    <button
                      type="button"
                      onClick={() => onNavigate('po')}
                      className="px-2 py-0.5 bg-white hover:bg-line-soft border border-line rounded-md text-2xs font-semibold text-brand-strong cursor-pointer"
                    >
                      Open PO
                    </button>
                  )}
                  {chain.category === 'DELIVERY' && (!allowedModules || allowedModules.includes('receiving')) && (
                    <button
                      type="button"
                      onClick={() => onNavigate('receiving')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-brand hover:bg-brand-strong text-white rounded-md text-2xs font-semibold cursor-pointer"
                    >
                      <Truck className="w-3 h-3" /> Track and receive
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile Vertical Timeline (< md) */}
              <div className="md:hidden px-3 py-3 bg-surface-subtle space-y-2">
                {chain.steps.map((step, idx) => {
                  const dotBg =
                    step.state === 'done'
                      ? 'bg-success border-success text-white'
                      : step.state === 'active'
                      ? 'bg-brand border-brand text-white'
                      : step.state === 'rejected'
                      ? 'bg-danger border-danger text-white'
                      : 'bg-white border-line text-[#9aa0a6]';
                  return (
                    <div key={`mob-${idx}`} className="flex items-start gap-2.5">
                      <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${dotBg}`}>
                        {step.state === 'done' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                        ) : step.state === 'active' ? (
                          <Clock className="w-3 h-3 text-white" />
                        ) : step.state === 'rejected' ? (
                          <XCircle className="w-3.5 h-3.5 text-white" />
                        ) : (
                          <span className="text-2xs font-bold">{idx + 1}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 border-b border-line-soft pb-1.5 last:border-b-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-2xs font-bold text-ink">{step.label}</span>
                          <span className="font-mono text-2xs font-semibold text-ink">{step.docNo}</span>
                        </div>
                        <div className="text-2xs text-ink-muted">{step.detail}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop 6-Stage Connected Dot-Line Stepper (md+) */}
              <div className="hidden md:block px-4 py-4 bg-surface-subtle overflow-x-auto">
                <div className="min-w-[680px] grid grid-cols-6 relative">
                  {chain.steps.map((step, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === chain.steps.length - 1;
                    const prevState = !isFirst ? chain.steps[idx - 1].state : 'pending';
                    const leftLineColor =
                      prevState === 'done'
                        ? 'bg-success'
                        : prevState === 'active'
                        ? 'bg-brand'
                        : prevState === 'rejected'
                        ? 'bg-danger'
                        : 'bg-line';

                    const rightLineColor =
                      step.state === 'done'
                        ? 'bg-success'
                        : step.state === 'active'
                        ? 'bg-[#84b8ff]'
                        : step.state === 'rejected'
                        ? 'bg-danger-line'
                        : 'bg-line';

                    const dotBg =
                      step.state === 'done'
                        ? 'bg-success border-success text-white'
                        : step.state === 'active'
                        ? 'bg-brand border-brand text-white ring-4 ring-brand/20'
                        : step.state === 'rejected'
                        ? 'bg-danger border-danger text-white'
                        : 'bg-white border-line text-[#9aa0a6]';

                    return (
                      <div key={idx} className="flex flex-col items-center text-center px-1.5 relative">
                        {/* Dot + Connecting Lines Row */}
                        <div className="w-full flex items-center justify-center relative mb-2">
                          {/* Left connector */}
                          <div className={`h-[3px] flex-1 ${isFirst ? 'bg-transparent' : leftLineColor}`} />
                          {/* Step Dot */}
                          <div
                            className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 z-10 ${dotBg}`}
                          >
                            {step.state === 'done' ? (
                              <CheckCircle2 className="w-4 h-4 text-white" />
                            ) : step.state === 'active' ? (
                              <Clock className="w-3.5 h-3.5 text-white" />
                            ) : step.state === 'rejected' ? (
                              <XCircle className="w-4 h-4 text-white" />
                            ) : (
                              <span className="text-2xs font-bold">{idx + 1}</span>
                            )}
                          </div>
                          {/* Right connector */}
                          <div className={`h-[3px] flex-1 ${isLast ? 'bg-transparent' : rightLineColor}`} />
                        </div>

                        {/* Step Labels */}
                        <div className="text-2xs font-bold text-ink">
                          {step.label}
                        </div>
                        <div
                          className="font-mono text-2xs font-semibold text-ink mt-0.5 leading-tight break-words"
                          title={step.fullDocNo || step.docNo}
                        >
                          {step.subDocNo && (
                            <span className="block text-[10px] font-normal text-ink-muted">
                              {step.subDocNo}
                            </span>
                          )}
                          {step.docNo}
                        </div>
                        <div className="text-2xs text-ink-muted leading-tight mt-0.5">
                          {step.detail}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Latest Audit Event */}
              {chain.lastLog && (
                <div className="px-3 py-1.5 bg-white border-t border-line-soft text-2xs text-ink-muted flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Latest Update: <strong className="text-ink">{chain.lastLog.action}</strong> — {chain.lastLog.comments}
                  </span>
                  <span className="font-mono">{chain.lastLog.timestamp}</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {showSummary && (
        <SummaryReportModal
          title="Order Tracking"
          headers={trackingHeaders}
          rows={trackingRows}
          onClose={() => setShowSummary(false)}
        />
      )}

      {viewingAttachments && (
        <AttachmentViewerModal
          docNo={viewingAttachments.docNo}
          attachments={viewingAttachments.attachments}
          onClose={() => setViewingAttachments(null)}
        />
      )}

      {(() => {
        const detailChain = detailPrId ? chains.find((c) => c.pr.id === detailPrId) : undefined;
        if (!detailChain) return null;
        return (
          <DetailDrawer
            title={detailChain.pr.prNo}
            subtitle={`Requester: ${detailChain.pr.applicant} • PQTO: ${detailChain.pr.pqtoNo} • Ref: ${detailChain.pr.refDocNo}`}
            badge={
              <StatusBadge
                status={detailChain.primaryPo ? detailChain.primaryPo.status : detailChain.pr.status}
              />
            }
            onClose={() => setDetailPrId(null)}
          >
            {/* Item-by-Item Delivery & Issuance Breakdown */}
            <div className="bg-white border border-line rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-surface-subtle border-b border-line text-xs font-semibold text-ink">
                Item-by-Item Progress ({detailChain.pr.items.length} items)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-line text-ink-muted">
                      <th className="px-3 py-2 font-medium">Item</th>
                      <th className="px-3 py-2 font-medium text-right">PR Qty</th>
                      <th className="px-3 py-2 font-medium text-right">PO Qty</th>
                      <th className="px-3 py-2 font-medium text-right">Received</th>
                      <th className="px-3 py-2 font-medium text-right">Withdrawn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {detailChain.pr.items.map((it) => {
                      const code = it.itemCode.trim().toUpperCase();
                      const poQty = detailChain.linkedPos.reduce(
                        (s, po) =>
                          s +
                          po.items
                            .filter((pi) => pi.itemCode.trim().toUpperCase() === code)
                            .reduce((a, b) => a + b.poQty, 0),
                        0
                      );
                      const recQty = detailChain.linkedPos.reduce(
                        (s, po) =>
                          s +
                          po.items
                            .filter((pi) => pi.itemCode.trim().toUpperCase() === code)
                            .reduce((a, b) => a + b.receivedQty, 0),
                        0
                      );
                      const wdQty = detailChain.linkedWithdrawals.reduce(
                        (s, wd) =>
                          s +
                          wd.items
                            .filter((wi) => wi.itemCode.trim().toUpperCase() === code)
                            .reduce((a, b) => a + b.requestedQty, 0),
                        0
                      );
                      return (
                        <tr key={it.id} className="hover:bg-surface-subtle">
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-semibold text-ink">{it.itemCode}</div>
                            <div className="text-2xs text-ink-muted">{it.description}</div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {it.requestedQty} {it.uom}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {poQty > 0 ? poQty : '—'}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${
                              poQty > 0 && recQty >= poQty
                                ? 'text-success'
                                : recQty > 0
                                ? 'text-warning'
                                : 'text-ink-muted'
                            }`}
                          >
                            {poQty > 0 ? `${recQty} / ${poQty}` : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                            {wdQty > 0 ? wdQty : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Linked Purchase Orders & Receivings */}
            {(detailChain.linkedPos.length > 0 || detailChain.linkedReceivings.length > 0) && (
              <div className="bg-white border border-line rounded-lg p-4 space-y-3 text-xs">
                {detailChain.linkedPos.length > 0 && (
                  <div>
                    <div className="text-2xs font-semibold text-ink-muted uppercase tracking-wider mb-1.5">
                      Linked Purchase Orders
                    </div>
                    <div className="space-y-1.5">
                      {detailChain.linkedPos.map((po) => (
                        <div key={po.id} className="flex items-center justify-between gap-2">
                          <div>
                            <TxnLink docNo={po.poNo} className="font-mono font-semibold" />{' '}
                            <span className="text-ink-muted">• {po.vendor}</span>
                          </div>
                          <StatusBadge status={po.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {detailChain.linkedReceivings.length > 0 && (
                  <div className="pt-2 border-t border-line-soft">
                    <div className="text-2xs font-semibold text-ink-muted uppercase tracking-wider mb-1.5">
                      Delivery Receipts (GRN)
                    </div>
                    <div className="space-y-1.5">
                      {detailChain.linkedReceivings.map((r) => (
                        <div key={r.id} className="flex items-center justify-between gap-2">
                          <div>
                            <TxnLink docNo={r.grnNo} className="font-mono font-semibold text-success" />{' '}
                            <span className="text-ink-muted">• DR: {r.drNo} ({r.drDate})</span>
                          </div>
                          <StatusBadge status={r.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Audit History */}
            {detailChain.relatedLogs.length > 0 && (
              <div className="bg-white border border-line rounded-lg p-4 space-y-2 text-xs">
                <div className="text-2xs font-semibold text-ink-muted uppercase tracking-wider">
                  Activity History
                </div>
                {detailChain.relatedLogs.slice(0, 8).map((l) => (
                  <div key={l.id} className="flex items-start justify-between gap-2 text-2xs border-b border-line-soft pb-1.5 last:border-b-0 last:pb-0">
                    <div>
                      <span className="font-semibold text-ink">{l.action}</span>{' '}
                      <span className="text-ink-muted">— {l.comments}</span>
                    </div>
                    <span className="font-mono text-ink-subtle shrink-0">{l.timestamp}</span>
                  </div>
                ))}
              </div>
            )}
          </DetailDrawer>
        );
      })()}
    </div>
  );
}
