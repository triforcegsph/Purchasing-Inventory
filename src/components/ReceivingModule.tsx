import { useEffect, useState } from 'react';
import {
  Clock,
  Eye,
  FileBarChart2,
  PackageCheck,
  Paperclip,
  Printer,
  Search,
} from 'lucide-react';
import type {
  FileAttachment,
  PoRecord,
  ReceivingRecord,
  RequiredFieldConfig,
  WarehouseStock,
} from '../types/erp';
import { AttachmentCellButton, AttachmentUploader, AttachmentViewerModal, DetailDrawer, FloatingToast, RowActionMenu, StatusBadge, SummaryReportModal } from './SharedUI';
import { PoPrintModal } from './PoPrintModal';
import { TxnLink } from './QuickTrackContext';
import { ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { nextDocNo } from '../utils/docNumbers';
import { formatLocalTimestamp } from '../utils/audit';

const RCV_LINE_DEFAULTS: Record<string, number> = {
  code: 130,
  desc: 220,
  poQty: 75,
  prev: 85,
  out: 95,
  act: 125,
  uom: 65,
  cur: 100,
  proj: 110,
  status: 165,
};
const RCV_LINE_KEYS = Object.keys(RCV_LINE_DEFAULTS);

const RCV_HIST_DEFAULTS: Record<string, number> = {
  grn: 125,
  po: 115,
  ref: 165,
  dr: 160,
  at: 135,
  status: 125,
  action: 160,
};
const RCV_HIST_KEYS = Object.keys(RCV_HIST_DEFAULTS);

interface ReceivingModuleProps {
  pos: PoRecord[];
  receivings: ReceivingRecord[];
  stock?: WarehouseStock[];
  config: RequiredFieldConfig;
  initialPoNo?: string;
  onPostReceiving: (rec: ReceivingRecord) => void;
}

export function ReceivingModule({
  pos,
  receivings,
  stock = [],
  config,
  initialPoNo,
  onPostReceiving,
}: ReceivingModuleProps) {
  const openPos = pos.filter((p) => p.status === 'Approved' || p.status === 'Partially Received');
  const [selectedPoNo, setSelectedPoNo] = useState(initialPoNo || openPos[0]?.poNo || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [drNo, setDrNo] = useState('DR-55210');
  const [drDate, setDrDate] = useState(new Date().toISOString().slice(0, 10));
  const [liveTime, setLiveTime] = useState(() => formatLocalTimestamp());
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [actualQtys, setActualQtys] = useState<Record<string, number>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showEntry, setShowEntry] = useState(Boolean(initialPoNo));
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const lineCols = useColumnWidths('rcv-lines', RCV_LINE_DEFAULTS);
  const histCols = useColumnWidths('rcv-history', RCV_HIST_DEFAULTS);
  const [printPo, setPrintPo] = useState<PoRecord | null>(null);
  const [viewingAttachments, setViewingAttachments] = useState<{ docNo: string; attachments: FileAttachment[] } | null>(null);
  const [detailRecId, setDetailRecId] = useState<string | null>(null);
  const detailRec = detailRecId ? receivings.find((r) => r.id === detailRecId) || null : null;

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTime(formatLocalTimestamp());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const activePo = openPos.find((p) => p.poNo === selectedPoNo) || openPos[0];

  const handleSelectPo = (poNo: string) => {
    setSelectedPoNo(poNo);
    setActualQtys({});
  };

  const handlePost = () => {
    setErrorMsg(null);
    if (!activePo) {
      setErrorMsg('No open PO selected.');
      return;
    }
    if (!drNo.trim()) {
      setErrorMsg('DR Reference Number is required.');
      return;
    }
    if (config.drDate && !drDate) {
      setErrorMsg('Date Refer to DR is required.');
      return;
    }
    if (config.attachments && attachments.length === 0) {
      setErrorMsg('At least 1 attachment (Signed DR PDF/JPG) is required.');
      return;
    }

    const lineItems = activePo.items.map((it) => {
      const outstanding = Math.max(0, it.poQty - it.receivedQty);
      const actual = actualQtys[it.id] ?? outstanding;
      return {
        id: `grn-li-${Date.now()}-${it.id}`,
        itemCode: it.itemCode,
        description: it.description,
        uom: it.uom,
        orderedQty: it.poQty,
        previouslyReceivedQty: it.receivedQty,
        toReceiveQty: outstanding,
        actualReceivedQty: Math.min(outstanding, Math.max(0, actual)),
      };
    });

    const totalActual = lineItems.reduce((acc, i) => acc + i.actualReceivedQty, 0);
    if (totalActual <= 0) {
      setErrorMsg('Actual Quantity Received must be greater than 0.');
      return;
    }

    const stillHasOutstanding = lineItems.some((i) => i.actualReceivedQty < i.toReceiveQty);

    const grnNo = nextDocNo('GRN', receivings.map((r) => r.grnNo));
    const newRec: ReceivingRecord = {
      id: `grn-${Date.now()}`,
      grnNo,
      poNo: activePo.poNo,
      refDocNo: activePo.refDocNo,
      iaas2RefNo: activePo.iaas2RefNo,
      drNo,
      drDate,
      performedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      spName: activePo.spName,
      status: stillHasOutstanding ? 'Partially Received' : 'Completed',
      attachments,
      items: lineItems,
    };

    onPostReceiving(newRec);
    setAttachments([]);
    setActualQtys({});
    setSuccessMsg(`${grnNo} posted (${newRec.status}).`);
    setShowEntry(false);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const filteredReceivings = receivings.filter(
    (r) =>
      r.grnNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.poNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.refDocNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.iaas2RefNo.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
        {!showEntry && (
          <button
            onClick={() => setShowEntry(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            <PackageCheck className="w-3.5 h-3.5" /> Receive delivery
          </button>
        )}
      </div>

      {showEntry && (
      <div className="bg-white border border-line rounded-lg">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">
            Receive delivery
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
              onClick={handlePost}
              disabled={!activePo}
              className="px-3 py-1 bg-brand hover:bg-brand-strong disabled:bg-slate-300 text-white text-xs font-semibold rounded-md cursor-pointer"
            >
              Post receipt
            </button>
          </div>
        </div>

        <div className="p-3 bg-surface-subtle border-b border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Open PO</label>
            <select
              value={activePo?.poNo || ''}
              onChange={(e) => handleSelectPo(e.target.value)}
              className="w-full h-7 text-xs border border-line rounded-md px-2 bg-white"
            >
              {openPos.length === 0 ? (
                <option value="">No open POs</option>
              ) : (
                openPos.map((po) => (
                  <option key={po.id} value={po.poNo}>
                    {po.poNo} — {po.status}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Ref Doc / IAAS2</label>
            <input
              readOnly
              value={activePo ? `${activePo.refDocNo} / ${activePo.iaas2RefNo}` : '—'}
              className="w-full h-7 text-xs border border-line rounded-md px-2 bg-line-soft text-ink-muted font-mono"
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">
              DR Reference <span className="text-danger">*</span>
            </label>
            <input
              value={drNo}
              onChange={(e) => setDrNo(e.target.value)}
              className="w-full h-7 text-xs border border-line rounded-md px-2 bg-white"
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5">
              Date Refer to DR {config.drDate && <span className="text-danger">*</span>}
            </label>
            <input
              type="date"
              value={drDate}
              onChange={(e) => setDrDate(e.target.value)}
              className="w-full h-7 text-xs border border-line rounded-md px-2 bg-white"
            />
          </div>
          <div>
            <label className="block text-2xs font-semibold text-ink-muted mb-0.5 flex items-center gap-1">
              <Clock className="w-3 h-3 text-brand" /> Date Performed (Live)
            </label>
            <input
              readOnly
              value={liveTime}
              className="w-full h-7 text-xs border border-brand-line rounded-md px-2 bg-brand-soft text-brand-strong font-mono"
            />
          </div>
        </div>

        {activePo && (
          <div className="overflow-x-auto border-b border-line">
            <div className="px-3 py-1.5 bg-[#f0f4f9] border-b border-line flex flex-wrap items-center justify-between text-2xs text-ink">
              <span className="font-semibold">
                Delivery Inventory Inspection &amp; Stock Impact Verification
              </span>
              <span className="text-ink-muted">
                Verifying incoming items against Central Warehouse stock
              </span>
            </div>
            <table
              className="text-left border-collapse text-xs min-w-full"
              style={{ tableLayout: 'fixed', width: lineCols.totalWidth(RCV_LINE_KEYS) }}
            >
              <colgroup>{lineCols.colEls(RCV_LINE_KEYS)}</colgroup>
              <thead>
                <tr className="bg-surface-sunken border-b border-line text-ink">
                  {[
                    ['code', 'Item Code', ''],
                    ['desc', 'Description', ''],
                    ['poQty', 'PO Qty', 'text-right'],
                    ['prev', 'Prev. Recv', 'text-right'],
                    ['out', 'Outstanding', 'text-right bg-[#fff8e1] text-warning'],
                    ['act', 'Actual DR Received', 'text-right bg-success-soft text-success'],
                    ['uom', 'UOM', 'text-center'],
                    ['cur', 'Current Stock', 'text-right'],
                    ['proj', 'Projected Stock', 'text-right text-brand-strong'],
                  ].map(([k, lbl, extra]) => (
                    <th key={k} className={`relative px-2.5 py-1.5 font-semibold border-r border-line ${extra}`}>
                      <div className="truncate">{lbl}</div>
                      <ColumnResizer onMouseDown={lineCols.startResize(k)} />
                    </th>
                  ))}
                  <th className="px-2.5 py-1.5 font-semibold">Delivery Check Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {activePo.items.map((it, idx) => {
                  const outstanding = Math.max(0, it.poQty - it.receivedQty);
                  const val = actualQtys[it.id] ?? outstanding;
                  const itemStock = stock.find((s) => s.itemCode === it.itemCode);
                  const currentStock = itemStock ? itemStock.availableStock : 0;
                  const projectedStock = currentStock + val;

                  let checkStatus = 'Exact Match (100%)';
                  let statusColor = 'bg-success-soft text-success border-success-line';
                  if (outstanding === 0) {
                    checkStatus = 'Fully Received';
                    statusColor = 'bg-surface-sunken text-ink-muted border-[#ced4da]';
                  } else if (val === 0) {
                    checkStatus = 'Zero Received (Pending)';
                    statusColor = 'bg-danger-soft text-danger border-danger-line';
                  } else if (val < outstanding) {
                    checkStatus = `Partial (${outstanding - val} Backordered)`;
                    statusColor = 'bg-[#fff8e1] text-warning border-[#ffe082]';
                  }

                  return (
                    <tr key={it.id} className={outstanding === 0 ? 'bg-[#f8f9fa] text-[#9aa0a6]' : idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                      <td className="px-2.5 py-1.5 font-mono border-r border-line-soft">{it.itemCode}</td>
                      <td className="px-2.5 py-1.5 border-r border-line-soft">{it.description}</td>
                      <td className="px-2.5 py-1.5 text-right border-r border-line-soft">{it.poQty}</td>
                      <td className="px-2.5 py-1.5 text-right border-r border-line-soft">{it.receivedQty}</td>
                      <td className="px-2.5 py-1.5 text-right font-bold bg-[#fffdf5] text-warning border-r border-line-soft">
                        {outstanding}
                      </td>
                      <td className="p-0 excel-cell text-right bg-[#f4fbf6] border-r border-line-soft">
                        <input
                          type="number"
                          min={0}
                          max={outstanding}
                          disabled={outstanding === 0}
                          value={val}
                          onChange={(e) =>
                            setActualQtys((prev) => ({
                              ...prev,
                              [it.id]: Number(e.target.value),
                            }))
                          }
                          className="w-20 ml-auto block text-right bg-transparent px-2.5 py-1.5 font-semibold text-success focus:outline-none disabled:text-[#9aa0a6]"
                        />
                      </td>
                      <td className="px-2.5 py-1.5 text-center text-ink-muted border-r border-line-soft">{it.uom}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono text-ink-muted border-r border-line-soft">{currentStock}</td>
                      <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-brand-strong border-r border-line-soft">{projectedStock}</td>
                      <td className="px-2.5 py-1.5 whitespace-nowrap">
                        <span className={`inline-block px-1.5 py-0.5 rounded-md text-2xs font-semibold border ${statusColor}`}>
                          {checkStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="p-3 space-y-2.5">
          {activePo && activePo.attachments.length > 0 && (
            <div className="bg-brand-soft border border-brand-line rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-brand-strong font-medium">
                PO / Requestor Files attached to {activePo.poNo} ({activePo.attachments.length} file(s)):
              </span>
              <AttachmentCellButton
                attachments={activePo.attachments}
                onOpen={() =>
                  setViewingAttachments({
                    docNo: `${activePo.poNo} (PO & Requestor Attachments)`,
                    attachments: activePo.attachments,
                  })
                }
              />
            </div>
          )}
          <AttachmentUploader
            attachments={attachments}
            required={config.attachments}
            label="Delivery Receipt (DR) Attachments (PDF, JPG, etc.)"
            onAdd={(f) => setAttachments((prev) => [...prev, f])}
            onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
          />
        </div>
      </div>
      )}

      {/* Receiving Register */}
      <div className="bg-white border border-line rounded-lg">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">
            Receiving Register
          </span>
          <div className="relative w-full sm:w-64">
            <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search RCV, PO, Ref Doc, IAAS2..."
              className="w-full h-7 pl-7 pr-2 text-xs border border-line rounded-md bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table data-sticky-actions
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: histCols.totalWidth(RCV_HIST_KEYS) }}
          >
            <colgroup>{histCols.colEls(RCV_HIST_KEYS)}</colgroup>
            <thead>
              <tr className="bg-surface-sunken border-b border-line text-ink">
                {[
                  ['grn', 'Receiving No.'],
                  ['po', 'PO No.'],
                  ['ref', 'Ref Doc / IAAS2'],
                  ['dr', 'DR No. & Date'],
                  ['at', 'Performed At'],
                  ['status', 'Status'],
                ].map(([k, lbl]) => (
                  <th key={k} className="relative px-2.5 py-1.5 font-semibold border-r border-line">
                    <div className="truncate">{lbl}</div>
                    <ColumnResizer onMouseDown={histCols.startResize(k)} />
                  </th>
                ))}
                <th className="px-2.5 py-1.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredReceivings.map((r, idx) => (
                <tr key={r.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                  <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">
                    <TxnLink docNo={r.grnNo} className="font-semibold" />
                  </td>
                  <td className="px-2.5 py-1.5 font-mono text-brand-strong border-r border-line-soft">
                    <TxnLink docNo={r.poNo} />
                  </td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">
                    <div>{r.refDocNo}</div>
                    <div className="text-2xs text-ink-muted font-mono">{r.iaas2RefNo}</div>
                  </td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">
                    {r.drNo} ({r.drDate})
                  </td>
                  <td className="px-2.5 py-1.5 font-mono text-ink-muted border-r border-line-soft">{r.performedAt}</td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setDetailRecId(r.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-surface-sunken text-ink border border-line rounded-md text-2xs font-semibold cursor-pointer"
                        title="Inspect GRN details"
                      >
                        <Eye className="w-3 h-3 text-brand" /> Details
                      </button>
                      <RowActionMenu
                        actions={[
                          {
                            label: 'View details',
                            icon: <Eye className="w-3.5 h-3.5" />,
                            onClick: () => setDetailRecId(r.id),
                          },
                          {
                            label: 'Print receipt',
                            icon: <Printer className="w-3.5 h-3.5" />,
                            onClick: () => {
                              const matchPo = pos.find((p) => p.poNo === r.poNo) || pos[0];
                              if (matchPo) setPrintPo(matchPo);
                            },
                          },
                          {
                            label: `View attachments (${r.attachments?.length || 0})`,
                            icon: <Paperclip className="w-3.5 h-3.5" />,
                            onClick: () =>
                              setViewingAttachments({
                                docNo: r.grnNo,
                                attachments: r.attachments || [],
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

      {detailRec && (
        <DetailDrawer
          title={detailRec.grnNo}
          subtitle={`${detailRec.poNo} · DR ${detailRec.drNo} (${detailRec.drDate})`}
          badge={<StatusBadge status={detailRec.status} />}
          onClose={() => setDetailRecId(null)}
          headerActions={
            <button
              type="button"
              onClick={() => {
                const matchPo = pos.find((p) => p.poNo === detailRec.poNo) || pos[0];
                if (matchPo) setPrintPo(matchPo);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-surface-sunken text-ink border border-line rounded-md text-xs font-medium cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-brand" /> Print receipt
            </button>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-surface-subtle border border-line rounded-lg text-xs">
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">PO Number</div>
                <div className="font-mono font-semibold text-brand-strong mt-0.5">{detailRec.poNo}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">Ref Doc / IAAS2</div>
                <div className="font-medium text-ink mt-0.5">{detailRec.refDocNo}</div>
                <div className="text-2xs font-mono text-ink-muted">{detailRec.iaas2RefNo}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">DR No. &amp; Date</div>
                <div className="font-medium text-ink mt-0.5">{detailRec.drNo} ({detailRec.drDate})</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">Performed At</div>
                <div className="font-mono text-ink mt-0.5">{detailRec.performedAt}</div>
              </div>
              <div>
                <div className="text-2xs text-ink-muted uppercase font-semibold">Attachments</div>
                <div className="mt-0.5">
                  <AttachmentCellButton
                    attachments={detailRec.attachments || []}
                    onOpen={() =>
                      setViewingAttachments({
                        docNo: detailRec.grnNo,
                        attachments: detailRec.attachments || [],
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-ink mb-2">
                Received Line Items ({detailRec.items.length})
              </h4>
              <div className="border border-line rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-sunken border-b border-line text-ink-muted text-2xs uppercase">
                      <th className="px-2.5 py-2 font-semibold">Item Code</th>
                      <th className="px-2.5 py-2 font-semibold">Description</th>
                      <th className="px-2.5 py-2 font-semibold text-center">UOM</th>
                      <th className="px-2.5 py-2 font-semibold text-right">PO Qty</th>
                      <th className="px-2.5 py-2 font-semibold text-right">Prev Recv</th>
                      <th className="px-2.5 py-2 font-semibold text-right">Actual Recv</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {detailRec.items.map((it) => (
                      <tr key={it.id} className="bg-white">
                        <td className="px-2.5 py-2 font-mono font-semibold text-ink">{it.itemCode}</td>
                        <td className="px-2.5 py-2 text-ink">{it.description}</td>
                        <td className="px-2.5 py-2 text-center text-ink-muted">{it.uom}</td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums">{it.orderedQty}</td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-ink-muted">
                          {it.previouslyReceivedQty}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-brand-strong">
                          {it.actualReceivedQty}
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

      {showSummary && (
        <SummaryReportModal
          title="Receiving (RCV)"
          headers={['Receiving No.', 'PO No.', 'Ref Doc No.', 'IAAS2 Ref', 'DR No.', 'DR Date', 'Performed At', 'Status']}
          rows={receivings.map((r) => [
            r.grnNo,
            r.poNo,
            r.refDocNo,
            r.iaas2RefNo,
            r.drNo,
            r.drDate,
            r.performedAt,
            r.status,
          ])}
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

      {printPo && (
        <PoPrintModal
          po={printPo}
          allPos={pos}
          onSelectPo={(newPo) => setPrintPo(newPo)}
          onClose={() => setPrintPo(null)}
          initialTemplate="receipt"
        />
      )}
    </div>
  );
}
