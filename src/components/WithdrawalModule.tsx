import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileBarChart2,
  PackageMinus,
  Paperclip,
  Printer,
  Search,
  X,
} from 'lucide-react';
import type {
  FileAttachment,
  RequiredFieldConfig,
  UserRole,
  WarehouseStock,
  WithdrawalRecord,
} from '../types/erp';
import { AttachmentCellButton, AttachmentUploader, AttachmentViewerModal, DetailDrawer, FloatingToast, RowActionMenu, StatusBadge, SummaryReportModal } from './SharedUI';
import { ItemLink, TxnLink } from './QuickTrackContext';
import { WithdrawalPrintModal } from './WithdrawalPrintModal';
import { ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { nextDocNo } from '../utils/docNumbers';

const WD_STK_DEFAULTS: Record<string, number> = {
  sel: 42,
  sys: 120,
  code: 135,
  desc: 310,
  loc: 170,
  avail: 95,
  status: 130,
};
const WD_STK_KEYS = Object.keys(WD_STK_DEFAULTS);

const WD_REG_DEFAULTS: Record<string, number> = {
  wdNo: 125,
  sys: 120,
  item: 260,
  qty: 80,
  by: 145,
  status: 135,
  action: 195,
};
const WD_REG_KEYS = Object.keys(WD_REG_DEFAULTS);

interface WithdrawalModuleProps {
  stock: WarehouseStock[];
  withdrawals: WithdrawalRecord[];
  /** Every existing number of this document type (unfiltered), for sequential numbering. */
  existingDocNos?: string[];
  config: RequiredFieldConfig;
  activeRole?: UserRole;
  requesterName?: string;
  onPostWithdrawal: (wd: WithdrawalRecord) => void;
  onApproveWithdrawal?: (wdId: string) => void;
  onRejectWithdrawal?: (wdId: string) => void;
}

export function WithdrawalModule({
  stock,
  withdrawals,
  existingDocNos,
  config,
  activeRole,
  requesterName,
  onPostWithdrawal,
  onApproveWithdrawal,
  onRejectWithdrawal,
}: WithdrawalModuleProps) {
  const [systemFilter, setSystemFilter] = useState('ALL');
  const [itemSearch, setItemSearch] = useState('');
  const [selectedStockId, setSelectedStockId] = useState(stock[0]?.id || '');
  const [requestQty, setRequestQty] = useState(2);
  const [requestedBy, setRequestedBy] = useState(requesterName || 'Foreman J. Doe');
  const [jobNo, setJobNo] = useState('JOB-2026-884');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showEntry, setShowEntry] = useState(false);
  const stkCols = useColumnWidths('wd-stock', WD_STK_DEFAULTS);
  const regCols = useColumnWidths('wd-register', WD_REG_DEFAULTS);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastPostedWd, setLastPostedWd] = useState<WithdrawalRecord | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [printingWd, setPrintingWd] = useState<WithdrawalRecord | null>(null);
  const [detailWdId, setDetailWdId] = useState<string | null>(null);
  const [viewingAttachments, setViewingAttachments] = useState<{ docNo: string; attachments: FileAttachment[] } | null>(null);
  const detailWd = detailWdId ? withdrawals.find((w) => w.id === detailWdId) || null : null;

  const systems = Array.from(new Set(stock.map((s) => s.systemTag)));

  const filteredStock = stock.filter((s) => {
    const matchesSystem = systemFilter === 'ALL' || s.systemTag === systemFilter;
    const matchesQuery =
      s.itemCode.toLowerCase().includes(itemSearch.toLowerCase()) ||
      s.description.toLowerCase().includes(itemSearch.toLowerCase()) ||
      s.assignedLocation.toLowerCase().includes(itemSearch.toLowerCase());
    return matchesSystem && matchesQuery;
  });

  const activeStock = stock.find((s) => s.id === selectedStockId) || filteredStock[0];

  const handleWithdraw = () => {
    setErrorMsg(null);
    if (!activeStock) {
      setErrorMsg('Select an item from stock.');
      return;
    }
    if (requestQty <= 0) {
      setErrorMsg('Quantity must be greater than 0.');
      return;
    }
    if (config.attachments && attachments.length === 0) {
      setErrorMsg('At least 1 attachment (Issuance Slip PDF/JPG) is required.');
      return;
    }

    const hasStock = activeStock.availableStock >= requestQty;
    const isRequestor = activeRole === 'Applicant/Requestor';
    const wdNo = nextDocNo('WD', existingDocNos ?? withdrawals.map((w) => w.wdNo));
    const newWd: WithdrawalRecord = {
      id: `wd-${Date.now()}`,
      wdNo,
      systemTag: activeStock.systemTag,
      jobNo,
      requestedBy,
      spName: 'SP-MECH-ALPHA',
      performedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      status: isRequestor ? 'Pending Approval' : hasStock ? 'With Stock' : 'Without Stock',
      attachments,
      items: [
        {
          itemCode: activeStock.itemCode,
          description: activeStock.description,
          uom: activeStock.uom,
          availableAtRequest: activeStock.availableStock,
          requestedQty: requestQty,
          assignedLocation: activeStock.assignedLocation,
        },
      ],
    };

    onPostWithdrawal(newWd);
    setLastPostedWd(newWd);
    setPrintingWd(newWd);
    setAttachments([]);
    setShowEntry(false);
    setSuccessMsg(
      isRequestor
        ? `${wdNo} submitted for approval (Pending Warehouse / Approver review).`
        : hasStock
        ? `${wdNo} issued (With Stock).`
        : `${wdNo} logged as "Without Stock" (${activeStock.availableStock} avail vs ${requestQty} req).`
    );
  };

  const handlePrintDraftSlip = () => {
    setErrorMsg(null);
    if (!activeStock) {
      setErrorMsg('Select an item from stock first to print a withdrawal slip.');
      return;
    }
    const draftWd: WithdrawalRecord = {
      id: 'wd-draft-preview',
      wdNo: 'WD-DRAFT',
      systemTag: activeStock.systemTag,
      jobNo,
      requestedBy,
      spName: 'SP-MECH-ALPHA',
      performedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      status: 'Pending Approval',
      attachments: [],
      items: [
        {
          itemCode: activeStock.itemCode,
          description: activeStock.description,
          uom: activeStock.uom,
          availableAtRequest: activeStock.availableStock,
          requestedQty: Math.max(1, requestQty),
          assignedLocation: activeStock.assignedLocation,
        },
      ],
    };
    setPrintingWd(draftWd);
  };

  return (
    <div className="space-y-3">
      {errorMsg && (
        <FloatingToast kind="err" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}
      {successMsg && (
        <div className="bg-success-soft border border-success-line text-success px-3 py-1.5 rounded-md text-xs font-medium flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {successMsg}
          </span>
          <div className="flex items-center gap-2">
            {lastPostedWd && (
              <button
                type="button"
                onClick={() => setPrintingWd(lastPostedWd)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-white hover:bg-line-soft text-ink border border-success-line rounded-md text-2xs font-semibold cursor-pointer"
              >
                <Printer className="w-3 h-3 text-brand" /> Print Issuance Receipt ({lastPostedWd.wdNo})
              </button>
            )}
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="p-0.5 text-success hover:text-[#0b4f21] cursor-pointer"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Page actions: register first, entry form on demand */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          onClick={() => setShowSummary(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-surface-sunken text-ink border border-line text-xs font-medium rounded-md cursor-pointer"
        >
          <FileBarChart2 className="w-3.5 h-3.5 text-ink-muted" /> Summary report
        </button>
        {!showEntry && (
          <button
            onClick={() => setShowEntry(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            <PackageMinus className="w-3.5 h-3.5" /> New withdrawal
          </button>
        )}
      </div>

      {showEntry && (
      <div className="bg-white border border-line rounded-lg">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">
            New withdrawal
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowEntry(false);
                setErrorMsg(null);
              }}
              className="px-2.5 py-1 bg-white hover:bg-surface-sunken text-ink border border-line text-xs font-medium rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handlePrintDraftSlip}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-surface-sunken text-ink border border-line text-xs font-medium rounded-md cursor-pointer"
              title="Print a Withdrawal Slip before submitting so it can be signed"
            >
              <Printer className="w-3.5 h-3.5 text-ink-muted" /> Print withdrawal slip
            </button>
            <button
              onClick={handleWithdraw}
              className="inline-flex items-center gap-1 px-3 py-1 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer"
            >
              <PackageMinus className="w-3.5 h-3.5" />{' '}
              {activeRole === 'Applicant/Requestor' ? 'Submit for approval' : 'Issue materials'}
            </button>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="px-3 py-2 bg-surface-subtle border-b border-line flex flex-wrap items-center gap-2">
          <select
            value={systemFilter}
            onChange={(e) => setSystemFilter(e.target.value)}
            className="h-7 text-xs border border-line rounded-md px-2 bg-white font-medium"
          >
            <option value="ALL">All Systems</option>
            {systems.map((sys) => (
              <option key={sys} value={sys}>
                {sys}
              </option>
            ))}
          </select>

          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Search item code, description, location..."
              className="w-full h-7 pl-7 pr-2 text-xs border border-line rounded-md bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto border-b border-line">
          <table
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: stkCols.totalWidth(WD_STK_KEYS) }}
          >
            <colgroup>{stkCols.colEls(WD_STK_KEYS)}</colgroup>
            <thead>
              <tr className="bg-surface-sunken border-b border-line text-ink">
                {[
                  ['sel', 'Sel', ''],
                  ['sys', 'System', ''],
                  ['code', 'Item Code', ''],
                  ['desc', 'Description', ''],
                  ['loc', 'Location', ''],
                  ['avail', 'Available', 'text-right'],
                ].map(([k, lbl, extra]) => (
                  <th key={k} className={`relative px-2.5 py-1.5 border-r border-line ${extra}`}>
                    <div className="truncate">{lbl}</div>
                    <ColumnResizer onMouseDown={stkCols.startResize(k)} />
                  </th>
                ))}
                <th className="px-2.5 py-1.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredStock.map((s, idx) => (
                <tr
                  key={s.id}
                  onClick={() => setSelectedStockId(s.id)}
                  className={`cursor-pointer ${
                    activeStock?.id === s.id
                      ? 'bg-brand-soft'
                      : idx % 2 === 1
                      ? 'bg-surface-subtle'
                      : 'bg-white'
                  }`}
                >
                  <td className="px-2.5 py-1.5 border-r border-line-soft text-center">
                    <input
                      type="radio"
                      name="stockSelect"
                      checked={activeStock?.id === s.id}
                      onChange={() => setSelectedStockId(s.id)}
                    />
                  </td>
                  <td className="px-2.5 py-1.5 text-ink-muted border-r border-line-soft">{s.systemTag}</td>
                  <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">{s.itemCode}</td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">{s.description}</td>
                  <td className="px-2.5 py-1.5 text-ink-muted border-r border-line-soft">{s.assignedLocation}</td>
                  <td className="px-2.5 py-1.5 text-right font-bold border-r border-line-soft">
                    {s.availableStock} {s.uom}
                  </td>
                  <td className="px-2.5 py-1.5">
                    <StatusBadge status={s.availableStock > 0 ? 'With Stock' : 'Without Stock'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-3 bg-surface-subtle border-b border-line grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Requested By</label>
            <input
              value={requestedBy}
              onChange={(e) => setRequestedBy(e.target.value)}
              readOnly={activeRole === 'Applicant/Requestor'}
              className={`w-full h-7 text-xs border border-line rounded-md px-2 ${
                activeRole === 'Applicant/Requestor' ? 'bg-surface-sunken text-ink-muted cursor-not-allowed' : 'bg-white'
              }`}
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Job No.</label>
            <input
              value={jobNo}
              onChange={(e) => setJobNo(e.target.value)}
              className="w-full h-7 text-xs border border-line rounded-md px-2 bg-white"
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">
              Qty to Withdraw ({activeStock?.uom || 'PC/s'})
            </label>
            <input
              type="number"
              min={1}
              value={requestQty}
              onChange={(e) => setRequestQty(Number(e.target.value))}
              className="w-full h-7 text-xs border border-line rounded-md px-2 bg-white font-semibold"
            />
          </div>
        </div>

        <div className="p-3">
          <AttachmentUploader
            attachments={attachments}
            required={config.attachments}
            label="Issuance / Withdrawal Slip (PDF, JPG, etc.)"
            onAdd={(f) => setAttachments((prev) => [...prev, f])}
            onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
          />
        </div>
      </div>
      )}

      {/* Withdrawal Register */}
      <div className="bg-white border border-line rounded-lg">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line text-sm font-semibold text-ink">
          Withdrawal Register
        </div>
        <div className="overflow-x-auto">
          <table data-sticky-actions
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: regCols.totalWidth(WD_REG_KEYS) }}
          >
            <colgroup>{regCols.colEls(WD_REG_KEYS)}</colgroup>
            <thead>
              <tr className="bg-surface-sunken border-b border-line text-ink">
                {[
                  ['wdNo', 'WD No.', ''],
                  ['sys', 'System', ''],
                  ['item', 'Item', ''],
                  ['qty', 'Qty', 'text-right'],
                  ['by', 'Requested By', ''],
                  ['status', 'Status', ''],
                ].map(([k, lbl, extra]) => (
                  <th key={k} className={`relative px-2.5 py-1.5 font-semibold border-r border-line ${extra}`}>
                    <div className="truncate">{lbl}</div>
                    <ColumnResizer onMouseDown={regCols.startResize(k)} />
                  </th>
                ))}
                <th className="px-2.5 py-1.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {withdrawals.map((w, idx) => (
                <tr key={w.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                  <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">
                    <TxnLink docNo={w.wdNo} className="font-semibold" />
                  </td>
                  <td className="px-2.5 py-1.5 text-ink-muted border-r border-line-soft">{w.systemTag}</td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">
                    {w.items[0]?.itemCode && <ItemLink code={w.items[0].itemCode} className="font-semibold" />}
                    {w.items[0]?.description ? ` — ${w.items[0].description}` : ''}
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-semibold border-r border-line-soft">
                    {w.items[0]?.requestedQty} {w.items[0]?.uom}
                  </td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">{w.requestedBy}</td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">
                    <StatusBadge status={w.status} />
                  </td>
                  <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      {w.status === 'Pending Approval' &&
                        (activeRole === 'Warehouse Manager' ||
                          activeRole === 'REQ Approver' ||
                          activeRole === 'Admin') && (
                          <>
                            {onApproveWithdrawal && (
                              <button
                                type="button"
                                onClick={() => {
                                  onApproveWithdrawal(w.id);
                                  setPrintingWd({ ...w, status: 'With Stock' });
                                }}
                                className="px-2 py-0.5 bg-success hover:bg-success text-white rounded-md text-2xs font-semibold cursor-pointer"
                              >
                                Approve &amp; Issue
                              </button>
                            )}
                            {onRejectWithdrawal && (
                              <button
                                type="button"
                                onClick={() => onRejectWithdrawal(w.id)}
                                className="px-2 py-0.5 bg-danger hover:bg-[#b00023] text-white rounded-md text-2xs font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                          </>
                        )}
                      <button
                        type="button"
                        onClick={() => setDetailWdId(w.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-surface-sunken text-ink border border-line rounded-md text-2xs font-semibold cursor-pointer"
                        title="Inspect withdrawal slip details"
                      >
                        <Eye className="w-3 h-3 text-brand" /> Details
                      </button>
                      <RowActionMenu
                        actions={[
                          {
                            label: 'View details',
                            icon: <Eye className="w-3.5 h-3.5" />,
                            onClick: () => setDetailWdId(w.id),
                          },
                          {
                            label: 'Print slip',
                            icon: <Printer className="w-3.5 h-3.5" />,
                            onClick: () => setPrintingWd(w),
                          },
                          {
                            label: `View attachments (${w.attachments?.length || 0})`,
                            icon: <Paperclip className="w-3.5 h-3.5" />,
                            onClick: () =>
                              setViewingAttachments({
                                docNo: w.wdNo,
                                attachments: w.attachments || [],
                              }),
                          },
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {detailWd && (
        <DetailDrawer
          title={detailWd.wdNo}
          subtitle={`${detailWd.systemTag} · ${detailWd.jobNo} · Requested by ${detailWd.requestedBy}`}
          badge={<StatusBadge status={detailWd.status} />}
          onClose={() => setDetailWdId(null)}
          headerActions={
            <div className="flex items-center gap-1.5">
              {detailWd.status === 'Pending Approval' &&
                (activeRole === 'Warehouse Manager' ||
                  activeRole === 'REQ Approver' ||
                  activeRole === 'Admin') && (
                  <>
                    {onApproveWithdrawal && (
                      <button
                        type="button"
                        onClick={() => {
                          onApproveWithdrawal(detailWd.id);
                          setDetailWdId(null);
                          setPrintingWd({ ...detailWd, status: 'With Stock' });
                        }}
                        className="px-2.5 py-1 bg-success text-white rounded-md text-xs font-medium cursor-pointer"
                      >
                        Approve &amp; Issue
                      </button>
                    )}
                    {onRejectWithdrawal && (
                      <button
                        type="button"
                        onClick={() => {
                          onRejectWithdrawal(detailWd.id);
                          setDetailWdId(null);
                        }}
                        className="px-2.5 py-1 bg-danger text-white rounded-md text-xs font-medium cursor-pointer"
                      >
                        Reject
                      </button>
                    )}
                  </>
                )}
              <button
                type="button"
                onClick={() => setPrintingWd(detailWd)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-surface-sunken text-ink border border-line rounded-md text-xs font-medium cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-brand" /> Print slip
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-surface-subtle border border-line rounded-lg text-xs">
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">Job No.</div>
                <div className="font-mono font-semibold text-ink mt-0.5">{detailWd.jobNo}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">System</div>
                <div className="font-medium text-ink mt-0.5">{detailWd.systemTag}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">Requested By</div>
                <div className="font-medium text-ink mt-0.5">{detailWd.requestedBy}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">Performed At</div>
                <div className="font-mono text-ink mt-0.5">{detailWd.performedAt}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">Attachments</div>
                <div className="mt-0.5">
                  <AttachmentCellButton
                    attachments={detailWd.attachments || []}
                    onOpen={() =>
                      setViewingAttachments({
                        docNo: detailWd.wdNo,
                        attachments: detailWd.attachments || [],
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-ink mb-2">
                Withdrawn Items ({detailWd.items.length})
              </h4>
              <div className="border border-line rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-sunken border-b border-line text-ink-muted text-2xs uppercase">
                      <th className="px-2.5 py-2 font-semibold">Item Code</th>
                      <th className="px-2.5 py-2 font-semibold">Description</th>
                      <th className="px-2.5 py-2 font-semibold">Location</th>
                      <th className="px-2.5 py-2 font-semibold text-center">UOM</th>
                      <th className="px-2.5 py-2 font-semibold text-right">Avail at Req</th>
                      <th className="px-2.5 py-2 font-semibold text-right">Requested Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {detailWd.items.map((it, idx) => (
                      <tr key={`${it.itemCode}-${idx}`} className="bg-white">
                        <td className="px-2.5 py-2 font-mono font-semibold text-ink">{it.itemCode}</td>
                        <td className="px-2.5 py-2 text-ink">{it.description}</td>
                        <td className="px-2.5 py-2 text-ink-muted">{it.assignedLocation}</td>
                        <td className="px-2.5 py-2 text-center text-ink-muted">{it.uom}</td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-ink-muted">
                          {it.availableAtRequest}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-brand-strong">
                          {it.requestedQty}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </DetailDrawer>
      )}

      {viewingAttachments && (
        <AttachmentViewerModal
          docNo={viewingAttachments.docNo}
          attachments={viewingAttachments.attachments}
          onClose={() => setViewingAttachments(null)}
        />
      )}

      {showSummary && (
        <SummaryReportModal
          title="Withdrawal"
          headers={['WD No.', 'System', 'Item Code', 'Qty', 'Requested By', 'Performed At', 'Status']}
          rows={withdrawals.map((w) => [
            w.wdNo,
            w.systemTag,
            w.items[0]?.itemCode || '',
            `${w.items[0]?.requestedQty || 0} ${w.items[0]?.uom || ''}`,
            w.requestedBy,
            w.performedAt,
            w.status,
          ])}
          onClose={() => setShowSummary(false)}
        />
      )}

      {printingWd && (
        <WithdrawalPrintModal
          withdrawal={printingWd}
          onClose={() => setPrintingWd(null)}
        />
      )}
    </div>
  );
}
