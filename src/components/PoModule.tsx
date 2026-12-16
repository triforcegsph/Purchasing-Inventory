import { useState } from 'react';
import {
  Eye,
  FileBarChart2,
  Plus,
  Printer,
  Search,
  XCircle,
} from 'lucide-react';
import type {
  FileAttachment,
  FuturePriceRule,
  ItemMasterRecord,
  PoRecord,
  PrRecord,
  RequiredFieldConfig,
  UserRole,
  VendorRecord,
} from '../types/erp';
import {
  AttachmentCellButton,
  AttachmentUploader,
  AttachmentViewerModal,
  DetailDrawer,
  FloatingToast,
  RowActionMenu,
  StatusBadge,
  SummaryReportModal,
  getPoStageLabel,
} from './SharedUI';
import { PoPrintModal } from './PoPrintModal';
import { LiveTypeAhead } from './workflow/LiveTypeAhead';
import { TxnLink } from './QuickTrackContext';
import { ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { nextDocNo } from '../utils/docNumbers';
import { getRemainingPoLines, prStatusAfterPo, resolvePoUnitPrice } from '../utils/procurement';

const PO_LINE_DEFAULTS: Record<string, number> = {
  code: 135,
  desc: 300,
  loc: 155,
  qty: 75,
  uom: 65,
  price: 115,
  total: 115,
};
const PO_LINE_KEYS = Object.keys(PO_LINE_DEFAULTS);

const PO_REG_DEFAULTS: Record<string, number> = {
  poNo: 120,
  prNo: 125,
  ref: 150,
  vendor: 155,
  files: 75,
  status: 150,
  comments: 95,
  action: 230,
};
const PO_REG_KEYS = Object.keys(PO_REG_DEFAULTS);

interface PoModuleProps {
  prs: PrRecord[];
  pos: PoRecord[];
  /** Every existing number of this document type (unfiltered), for sequential numbering. */
  existingDocNos?: string[];
  setPos: React.Dispatch<React.SetStateAction<PoRecord[]>>;
  itemMaster?: ItemMasterRecord[];
  futurePrices?: FuturePriceRule[];
  vendors?: VendorRecord[];
  config: RequiredFieldConfig;
  activeRole: UserRole;
  initialPrNo?: string;
  canNavigateToReceiving?: boolean;
  onRejectPo: (poId: string, comments: string) => void;
  onApprovePo: (poId: string) => void;
  onNavigateToReceiving: (poNo: string) => void;
  onAddLog: (module: string, docNo: string, action: string, comments: string) => void;
  /** Called after a PO is created so the PR can move to "Converted to PO" once fully ordered. */
  onPrStatusChange?: (prNo: string, status: PrRecord['status']) => void;
}

export function PoModule({
  prs,
  pos,
  existingDocNos,
  setPos,
  itemMaster = [],
  futurePrices = [],
  vendors = [],
  config,
  activeRole,
  initialPrNo,
  canNavigateToReceiving = true,
  onRejectPo,
  onApprovePo,
  onNavigateToReceiving,
  onAddLog,
  onPrStatusChange,
}: PoModuleProps) {
  const approvedPrs = prs.filter((p) => p.status === 'Approved' || p.status === 'Converted to PO');
  const [selectedPrNo, setSelectedPrNo] = useState(initialPrNo || approvedPrs[0]?.prNo || '');
  const [prSearch, setPrSearch] = useState('');
  const refDocNo = (() => {
    const maxNum = pos.reduce((max, p) => {
      const m = /^REF-PO-(\d+)$/i.exec(p.refDocNo.trim());
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    return `REF-PO-${String(maxNum + 1).padStart(3, '0')}`;
  })();
  const [iaas2RefNo, setIaas2RefNo] = useState('IAAS2-99210');
  const [vendor, setVendor] = useState('SteelCore Industrial Supply Corp.');
  const [spName, setSpName] = useState('SP-MECH-ALPHA');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showEntry, setShowEntry] = useState(Boolean(initialPrNo));
  const [detailPoId, setDetailPoId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [rejectTargetPo, setRejectTargetPo] = useState<PoRecord | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [unitPrices, setUnitPrices] = useState<Record<string, number>>({});
  const [orderDate] = useState(() => new Date().toISOString().slice(0, 10));
  const lineCols = useColumnWidths('po-lines', PO_LINE_DEFAULTS);
  const regCols = useColumnWidths('po-register', PO_REG_DEFAULTS);

  const resolvePriceInfo = (it: PrRecord['items'][number]) =>
    resolvePoUnitPrice({
      itemCode: it.itemCode,
      vendor,
      orderDate,
      futurePrices,
      itemMaster,
      override: unitPrices[it.id],
    });

  const [printPo, setPrintPo] = useState<PoRecord | null>(null);
  const [viewingAttachments, setViewingAttachments] = useState<{ docNo: string; attachments: FileAttachment[] } | null>(null);

  const selectedPr = prs.find((p) => p.prNo === selectedPrNo) || approvedPrs[0];
  // Only quantities not already on a PO can be ordered (prevents duplicate POs for the same PR line).
  const openLines = selectedPr ? getRemainingPoLines(selectedPr, pos).filter((l) => l.remainingQty > 0) : [];

  const searchablePos = pos.filter(
    (p) =>
      p.poNo.toLowerCase().includes(prSearch.toLowerCase()) ||
      p.prNo.toLowerCase().includes(prSearch.toLowerCase()) ||
      p.refDocNo.toLowerCase().includes(prSearch.toLowerCase()) ||
      p.iaas2RefNo.toLowerCase().includes(prSearch.toLowerCase())
  );

  const handleCreatePo = () => {
    setErrorMsg(null);
    if (!selectedPr) {
      setErrorMsg('Select an Approved PR first.');
      return;
    }
    if (config.refDocNo && !refDocNo.trim()) {
      setErrorMsg('Reference Document Number is required.');
      return;
    }
    if (config.iaas2RefNo && !iaas2RefNo.trim()) {
      setErrorMsg('IAAS2 Reference Number is required.');
      return;
    }
    if (openLines.length === 0) {
      setErrorMsg(`${selectedPr.prNo} is already fully on PO. Nothing left to order.`);
      return;
    }
    const unpriced = openLines.filter((l) => {
      const price = resolvePriceInfo(l.prItem).price;
      return price === null || price <= 0;
    });
    if (unpriced.length > 0) {
      setErrorMsg(`Enter a unit price for: ${unpriced.map((l) => l.prItem.itemCode).join(', ')}.`);
      return;
    }

    const carriedAttachments = [
      ...selectedPr.attachments,
      ...attachments.filter((a) => !selectedPr.attachments.some((pa) => pa.id === a.id)),
    ];

    const poNo = nextDocNo('PO', existingDocNos ?? pos.map((p) => p.poNo));
    const newPo: PoRecord = {
      id: `po-${Date.now()}`,
      poNo,
      prNo: selectedPr.prNo,
      refDocNo,
      iaas2RefNo,
      vendor,
      applicant: selectedPr.applicant,
      approver: 'Dir. Jane Doe',
      spName,
      status: 'Pending Approval',
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      attachments: carriedAttachments,
      items: openLines.map(({ prItem: it, remainingQty }, idx) => ({
        id: `po-it-${Date.now()}-${idx}`,
        itemCode: it.itemCode,
        description: it.description,
        uom: it.uom,
        prQty: it.requestedQty,
        poQty: remainingQty,
        receivedQty: 0,
        unitPrice: resolvePriceInfo(it).price ?? 0,
        assignedLocation: it.assignedLocation,
      })),
    };

    setPos((prev) => [newPo, ...prev]);
    const nextPrStatus = prStatusAfterPo(selectedPr, [newPo, ...pos]);
    if (nextPrStatus !== selectedPr.status) onPrStatusChange?.(selectedPr.prNo, nextPrStatus);
    onAddLog('PO', poNo, 'Created PO from PR', `Linked ${selectedPr.prNo} | Ref: ${refDocNo} | IAAS2: ${iaas2RefNo}`);
    setSuccessMsg(`${poNo} created and routed for Approval.`);
    setShowEntry(false);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const confirmReject = () => {
    if (!rejectComment.trim()) {
      setRejectError('Comments required before proceeding.');
      return;
    }
    if (rejectTargetPo) {
      onRejectPo(rejectTargetPo.id, rejectComment.trim());
      setRejectTargetPo(null);
      setRejectComment('');
      setRejectError(null);
    }
  };

  return (
    <div className="space-y-3">
      {errorMsg && (
        <FloatingToast kind="err" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}
      {successMsg && (
        <FloatingToast kind="ok" message={successMsg} onDismiss={() => setSuccessMsg(null)} />
      )}

      {/* Page actions: register first, entry form on demand */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          onClick={() => setShowSummary(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-surface-sunken text-ink border border-line text-xs font-medium rounded-md cursor-pointer"
        >
          <FileBarChart2 className="w-3.5 h-3.5 text-ink-muted" /> Summary report
        </button>
        <button
          onClick={() => setPrintPo(searchablePos[0] || pos[0] || null)}
          disabled={pos.length === 0}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-surface-sunken text-ink border border-line text-xs font-medium rounded-md cursor-pointer disabled:opacity-50"
          title="Print Official PO PDF Report"
        >
          <Printer className="w-3.5 h-3.5 text-ink-muted" /> Print PO
        </button>
        {!showEntry && (
          <button
            onClick={() => setShowEntry(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New purchase order
          </button>
        )}
      </div>

      {showEntry && (
      <div className="bg-white border border-line rounded-lg">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">
            New purchase order
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setShowEntry(false);
                setErrorMsg(null);
              }}
              className="px-2.5 py-1 bg-white hover:bg-surface-sunken text-ink border border-line text-xs font-medium rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleCreatePo}
              className="px-3 py-1 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer"
            >
              Create purchase order
            </button>
          </div>
        </div>

        <div className="p-3 bg-surface-subtle border-b border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Approved PR</label>
            <select
              value={selectedPrNo}
              onChange={(e) => setSelectedPrNo(e.target.value)}
              className="w-full h-7 text-xs border border-line rounded-md px-2 bg-white"
            >
              {approvedPrs.map((pr) => (
                <option key={pr.id} value={pr.prNo}>
                  {pr.prNo} ({pr.refDocNo})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">
              Reference Doc No. {config.refDocNo && <span className="text-danger">*</span>}
            </label>
            <input
              value={refDocNo}
              readOnly
              className="w-full h-7 text-xs border border-line rounded-md px-2 bg-surface-sunken text-ink-muted font-mono cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">
              IAAS2 Reference No. {config.iaas2RefNo && <span className="text-danger">*</span>}
            </label>
            <input
              value={iaas2RefNo}
              onChange={(e) => setIaas2RefNo(e.target.value)}
              className="w-full h-7 text-xs border border-line rounded-md px-2 bg-white"
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Vendor</label>
            <LiveTypeAhead
              value={vendor}
              onChange={setVendor}
              placeholder="Type vendor name..."
              options={Array.from(
                new Set([
                  ...vendors.filter((v) => v.status === 'Active').map((v) => v.name),
                  'SteelCore Industrial Supply Corp.',
                  'Metro Valve & Fittings Inc.',
                  'Apex MEPF Hardware Trading',
                  ...pos.map((p) => p.vendor).filter(Boolean),
                ])
              ).map((v) => ({ value: v, label: v, category: 'Approved Suppliers' }))}
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">SP Name (Addtl Header)</label>
            <LiveTypeAhead
              value={spName}
              onChange={setSpName}
              placeholder="Type SP / Cost Code..."
              options={Array.from(
                new Set([
                  'SP-MECH-ALPHA',
                  'SP-CIV-FOUNDATION',
                  'SP-ELEC-RISER',
                  ...prs.map((p) => p.spName).filter((s): s is string => Boolean(s)),
                  ...pos.map((p) => p.spName).filter((s): s is string => Boolean(s)),
                ])
              ).map((s) => ({ value: s, label: s, category: 'Cost Codes / SP Names' }))}
            />
          </div>
        </div>

        {selectedPr && (
          <div className="overflow-x-auto border-b border-line">
            <table
              className="text-left border-collapse text-xs min-w-full"
              style={{ tableLayout: 'fixed', width: lineCols.totalWidth(PO_LINE_KEYS) }}
            >
              <colgroup>{lineCols.colEls(PO_LINE_KEYS)}</colgroup>
              <thead>
                <tr className="bg-surface-sunken border-b border-line text-ink">
                  {[
                    ['code', 'Item Code', ''],
                    ['desc', 'Description', ''],
                    ['loc', 'Location', ''],
                    ['qty', 'Qty to Order', 'text-right'],
                    ['uom', 'UOM', ''],
                    ['price', 'Unit Price (₱)', 'text-right bg-brand-soft text-brand-strong'],
                  ].map(([k, lbl, extra]) => (
                    <th key={k} className={`relative px-2.5 py-1.5 font-semibold border-r border-line ${extra}`}>
                      <div className="truncate">{lbl}</div>
                      <ColumnResizer onMouseDown={lineCols.startResize(k)} />
                    </th>
                  ))}
                  <th className="px-2.5 py-1.5 font-semibold text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {openLines.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-2.5 py-3 text-center text-ink-muted">
                      Every line of {selectedPr.prNo} is already on a PO. Nothing left to order.
                    </td>
                  </tr>
                )}
                {openLines.map(({ prItem: it, remainingQty, orderedQty }, idx) => {
                  const { price: uPrice, activeRule, nextFutureRule } = resolvePriceInfo(it);
                  const missingPrice = uPrice === null || uPrice <= 0;
                  const lineTotal = (uPrice ?? 0) * remainingQty;
                  return (
                    <tr key={it.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                      <td className="px-2.5 py-1.5 font-mono border-r border-line-soft">{it.itemCode}</td>
                      <td className="px-2.5 py-1.5 border-r border-line-soft">{it.description}</td>
                      <td className="px-2.5 py-1.5 text-ink-muted border-r border-line-soft">{it.assignedLocation}</td>
                      <td className="px-2.5 py-1.5 text-right font-semibold border-r border-line-soft">
                        {remainingQty}
                        {orderedQty > 0 && (
                          <div className="text-2xs font-normal text-ink-muted">of {it.requestedQty} ({orderedQty} on PO)</div>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 border-r border-line-soft">{it.uom}</td>
                      <td className="p-0 excel-cell border-r border-line-soft bg-brand-soft">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={uPrice ?? ''}
                          placeholder="Enter price"
                          aria-label={`Unit price for ${it.itemCode}`}
                          aria-invalid={missingPrice}
                          onChange={(e) =>
                            setUnitPrices((prev) => ({
                              ...prev,
                              [it.id]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className={`w-full px-2 py-1 text-right font-mono text-xs font-semibold text-brand-strong bg-transparent focus:outline-none ${
                            missingPrice ? 'ring-1 ring-inset ring-danger' : ''
                          }`}
                        />
                        {missingPrice && (
                          <div className="px-2 pb-1 text-2xs text-danger text-right">Price required</div>
                        )}
                        {activeRule && (
                          <div className="px-2 pb-1 text-2xs text-success text-right truncate">
                            Eff. {activeRule.effectiveDate}
                          </div>
                        )}
                        {nextFutureRule && (
                          <div className="px-2 pb-1 text-2xs text-brand-strong text-right truncate">
                            Next: ₱{nextFutureRule.unitPrice.toLocaleString()} ({nextFutureRule.effectiveDate})
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-ink">
                        ₱{lineTotal.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="p-3 space-y-2.5">
          {selectedPr && selectedPr.attachments.length > 0 && (
            <div className="bg-brand-soft border border-brand-line rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-brand-strong font-medium">
                Requestor ({selectedPr.applicant}) attached <strong>{selectedPr.attachments.length}</strong> file(s) on {selectedPr.prNo}.
              </span>
              <AttachmentCellButton
                attachments={selectedPr.attachments}
                onOpen={() =>
                  setViewingAttachments({
                    docNo: `${selectedPr.prNo} (Requestor Attachments)`,
                    attachments: selectedPr.attachments,
                  })
                }
              />
            </div>
          )}
          <AttachmentUploader
            attachments={attachments}
            required={false}
            label="Additional PO Attachments (PDF, JPG, PNG, XLSX) — Optional"
            onAdd={(f) => setAttachments((prev) => [...prev, f])}
            onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
          />
        </div>
      </div>
      )}

      {/* PO Register */}
      <div className="bg-white border border-line rounded-lg">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">
            PO Register
          </span>
          <div className="relative w-full sm:w-64">
            <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={prSearch}
              onChange={(e) => setPrSearch(e.target.value)}
              placeholder="Search PO, PR, Ref Doc, IAAS2..."
              className="w-full h-7 pl-7 pr-2 text-xs border border-line rounded-md bg-white"
            />
          </div>
        </div>

        {/* Mobile PO Card List */}
        <div className="md:hidden divide-y divide-line/70">
          {searchablePos.map((po) => {
            const poTotal = po.items.reduce((s, i) => s + i.poQty * i.unitPrice, 0);
            return (
              <div key={po.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-sm font-semibold text-brand">
                      <TxnLink docNo={po.poNo} />
                    </div>
                    <div className="text-2xs text-ink-muted mt-0.5">
                      PR: <TxnLink docNo={po.prNo} className="font-mono" /> • {po.refDocNo}
                    </div>
                  </div>
                  <StatusBadge status={po.status} />
                </div>

                <div className="bg-surface-sunken rounded-lg p-2.5 space-y-1 text-2xs">
                  <div className="font-semibold text-ink">{po.vendor}</div>
                  <div className="flex items-center justify-between text-ink-muted">
                    <span>{po.items.length} item(s) • {po.iaas2RefNo}</span>
                    <span className="font-mono font-semibold text-ink">₱{poTotal.toLocaleString()}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setPrintPo(po)}
                    className="flex-1 min-w-[100px] h-9 inline-flex items-center justify-center gap-1.5 bg-white hover:bg-surface-sunken text-ink border border-line rounded-lg text-xs font-medium cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-brand" /> Print
                  </button>
                  {po.status === 'Pending Approval' && activeRole === 'PO Approver' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onApprovePo(po.id)}
                        className="h-9 px-3 bg-success text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectTargetPo(po);
                          setRejectComment('');
                          setRejectError(null);
                        }}
                        className="h-9 px-3 bg-danger text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {(po.status === 'Approved' || po.status === 'Partially Received') && canNavigateToReceiving && (
                    <button
                      type="button"
                      onClick={() => onNavigateToReceiving(po.poNo)}
                      className="h-9 px-3 inline-flex items-center justify-center gap-1 bg-brand text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Receive
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop PO Table */}
        <div className="hidden md:block overflow-x-auto">
          <table data-sticky-actions
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: regCols.totalWidth(PO_REG_KEYS) }}
          >
            <colgroup>{regCols.colEls(PO_REG_KEYS)}</colgroup>
            <thead>
              <tr className="bg-surface-sunken border-b border-line text-ink">
                {[
                  ['poNo', 'PO No.'],
                  ['prNo', 'PR No.'],
                  ['ref', 'Ref Doc / IAAS2'],
                  ['vendor', 'Vendor'],
                  ['files', 'Files'],
                  ['status', 'Status'],
                  ['comments', 'Comments'],
                ].map(([k, lbl]) => (
                  <th key={k} className="relative px-2.5 py-1.5 font-semibold border-r border-line">
                    <div className="truncate">{lbl}</div>
                    <ColumnResizer onMouseDown={regCols.startResize(k)} />
                  </th>
                ))}
                <th className="px-2.5 py-1.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {searchablePos.map((po, idx) => (
                <tr key={po.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                  <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">
                    <TxnLink docNo={po.poNo} className="font-semibold" />
                  </td>
                  <td className="px-2.5 py-1.5 font-mono text-brand-strong border-r border-line-soft">
                    <TxnLink docNo={po.prNo} />
                  </td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">
                    <div>{po.refDocNo}</div>
                    <div className="text-2xs text-ink-muted font-mono">{po.iaas2RefNo}</div>
                  </td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">{po.vendor}</td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">
                    {(() => {
                      const linkedPr = prs.find((p) => p.prNo === po.prNo);
                      const prFiles = linkedPr?.attachments || [];
                      const merged = [
                        ...po.attachments,
                        ...prFiles.filter((pf) => !po.attachments.some((a) => a.id === pf.id)),
                      ];
                      return (
                        <AttachmentCellButton
                          attachments={merged}
                          onOpen={() =>
                            setViewingAttachments({
                              docNo: `${po.poNo} / ${po.prNo} Files`,
                              attachments: merged,
                            })
                          }
                        />
                      );
                    })()}
                  </td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft space-y-0.5">
                    <StatusBadge status={po.status} />
                    <div className={`text-2xs font-medium ${getPoStageLabel(po.status).colorClass}`}>
                      {getPoStageLabel(po.status).label}
                    </div>
                  </td>
                  <td className="px-2.5 py-1.5 text-danger max-w-[180px] truncate border-r border-line-soft" title={po.rejectionComments}>
                    {po.rejectionComments || '—'}
                  </td>
                  <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {po.status === 'Pending Approval' && activeRole === 'PO Approver' ? (
                        <button
                          type="button"
                          onClick={() => onApprovePo(po.id)}
                          className="px-2.5 py-1 bg-success text-white rounded-md text-2xs font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                      ) : (po.status === 'Approved' || po.status === 'Partially Received') && canNavigateToReceiving ? (
                        <button
                          type="button"
                          onClick={() => onNavigateToReceiving(po.poNo)}
                          className="px-2.5 py-1 bg-brand hover:bg-brand-strong text-white rounded-md text-2xs font-semibold cursor-pointer"
                        >
                          Receive
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDetailPoId(po.id)}
                          className="px-2.5 py-1 bg-white hover:bg-surface-sunken text-ink border border-line rounded-md text-2xs font-medium cursor-pointer"
                        >
                          Details
                        </button>
                      )}
                      <RowActionMenu
                        actions={[
                          {
                            label: 'View details',
                            icon: <Eye className="w-3.5 h-3.5 text-brand" />,
                            onClick: () => setDetailPoId(po.id),
                          },
                          {
                            label: 'Print / PDF',
                            icon: <Printer className="w-3.5 h-3.5 text-ink-muted" />,
                            onClick: () => setPrintPo(po),
                          },
                          ...(po.status === 'Pending Approval' && activeRole === 'PO Approver'
                            ? [
                                {
                                  label: 'Reject PO',
                                  icon: <XCircle className="w-3.5 h-3.5" />,
                                  danger: true,
                                  onClick: () => {
                                    setRejectTargetPo(po);
                                    setRejectComment('');
                                    setRejectError(null);
                                  },
                                },
                              ]
                            : []),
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

      {rejectTargetPo && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl border border-ink-subtle w-full max-w-md overflow-hidden">
            <div className="px-4 py-2.5 bg-ink text-white text-xs font-bold">
              REJECT {rejectTargetPo.poNo} — Return to Applicant ({rejectTargetPo.applicant})
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Rejection Comments <span className="text-danger">* Required</span>
                </label>
                <textarea
                  rows={3}
                  value={rejectComment}
                  onChange={(e) => setRejectComment(e.target.value)}
                  className="w-full text-xs border border-line rounded-md p-2 focus:outline-none focus:border-danger"
                />
                {rejectError && <p className="text-xs text-danger mt-1 font-medium">{rejectError}</p>}
              </div>
              <div className="flex justify-end gap-1.5">
                <button
                  onClick={() => setRejectTargetPo(null)}
                  className="px-3 py-1 text-xs font-semibold text-ink bg-white border border-line hover:bg-line-soft rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmReject}
                  className="px-3 py-1 text-xs font-semibold text-white bg-danger hover:bg-[#b00023] rounded-md cursor-pointer"
                >
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showSummary && (
        <SummaryReportModal
          title="Purchase Order (PO)"
          headers={['PO No.', 'PR No.', 'Ref Doc No.', 'IAAS2 Ref', 'Vendor', 'Applicant', 'Status']}
          rows={pos.map((p) => [p.poNo, p.prNo, p.refDocNo, p.iaas2RefNo, p.vendor, p.applicant, p.status])}
          onClose={() => setShowSummary(false)}
        />
      )}

      {printPo && (
        <PoPrintModal
          po={printPo}
          allPos={pos}
          onSelectPo={(newPo) => setPrintPo(newPo)}
          onClose={() => setPrintPo(null)}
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
        const detailPo = detailPoId ? pos.find((p) => p.id === detailPoId) : undefined;
        if (!detailPo) return null;
        const poTotal = detailPo.items.reduce((s, i) => s + i.poQty * i.unitPrice, 0);
        return (
          <DetailDrawer
            title={detailPo.poNo}
            subtitle={`Vendor: ${detailPo.vendor} • PR: ${detailPo.prNo} • ${detailPo.createdAt}`}
            badge={<StatusBadge status={detailPo.status} />}
            onClose={() => setDetailPoId(null)}
            headerActions={
              <button
                type="button"
                onClick={() => setPrintPo(detailPo)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-md text-xs font-medium cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print / PDF
              </button>
            }
          >
            <div className="bg-white border border-line rounded-lg p-4 grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="text-2xs text-ink-muted">Ref Doc No.</div>
                <div className="font-mono font-semibold text-ink mt-0.5">{detailPo.refDocNo}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted">IAAS2 Ref No.</div>
                <div className="font-mono font-semibold text-ink mt-0.5">{detailPo.iaas2RefNo}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted">Total Order Value</div>
                <div className="font-mono font-semibold text-success mt-0.5">
                  ₱{poTotal.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted">Applicant</div>
                <div className="font-medium text-ink mt-0.5">{detailPo.applicant}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted">Approver</div>
                <div className="font-medium text-ink mt-0.5">{detailPo.approver}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted">Stage</div>
                <div className={`font-medium mt-0.5 ${getPoStageLabel(detailPo.status).colorClass}`}>
                  {getPoStageLabel(detailPo.status).label}
                </div>
              </div>
            </div>

            {detailPo.rejectionComments && (
              <div className="bg-danger-soft border border-danger-line rounded-lg p-3 text-xs text-danger">
                <strong>Rejection Remarks:</strong> {detailPo.rejectionComments}
              </div>
            )}

            <div className="bg-white border border-line rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-surface-subtle border-b border-line text-xs font-semibold text-ink">
                Order Line Items ({detailPo.items.length})
              </div>
              <div className="divide-y divide-line-soft">
                {detailPo.items.map((it) => (
                  <div key={it.id} className="px-4 py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-ink">{it.itemCode}</div>
                      <div className="text-ink-muted mt-0.5">{it.description}</div>
                      <div className="text-2xs text-ink-subtle mt-0.5">
                        {it.assignedLocation} • Received: {it.receivedQty} / {it.poQty} {it.uom}
                      </div>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <div className="font-semibold text-ink">
                        ₱{(it.poQty * it.unitPrice).toLocaleString()}
                      </div>
                      <div className="text-2xs text-ink-muted">
                        {it.poQty} × ₱{it.unitPrice.toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {((detailPo.status === 'Pending Approval' && activeRole === 'PO Approver') ||
              ((detailPo.status === 'Approved' || detailPo.status === 'Partially Received') &&
                canNavigateToReceiving)) && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                {detailPo.status === 'Pending Approval' && activeRole === 'PO Approver' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectTargetPo(detailPo);
                        setRejectComment('');
                        setRejectError(null);
                      }}
                      className="px-3.5 py-2 bg-danger text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Reject PO
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onApprovePo(detailPo.id);
                        setDetailPoId(null);
                      }}
                      className="px-3.5 py-2 bg-success text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Approve PO
                    </button>
                  </>
                )}
                {(detailPo.status === 'Approved' || detailPo.status === 'Partially Received') &&
                  canNavigateToReceiving && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailPoId(null);
                        onNavigateToReceiving(detailPo.poNo);
                      }}
                      className="px-4 py-2 bg-brand hover:bg-brand-strong text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Proceed to Receiving
                    </button>
                  )}
              </div>
            )}
          </DetailDrawer>
        );
      })()}
    </div>
  );
}
