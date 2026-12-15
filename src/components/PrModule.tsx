import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  FileBarChart2,
  FilePlus2,
  Plus,
  Search,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  FileAttachment,
  ItemMasterRecord,
  PqtoRecord,
  PrLineItem,
  PrRecord,
  RequiredFieldConfig,
  UserRole,
} from '../types/erp';
import { AttachmentCellButton, AttachmentUploader, AttachmentViewerModal, StatusBadge, SummaryReportModal } from './SharedUI';
import { LiveTypeAhead } from './workflow/LiveTypeAhead';
import { TxnLink } from './QuickTrackContext';
import { AutoGrowTextarea, ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { exportRowsToExcel } from '../utils/exportCsv';
import { parseSpreadsheetFile, pickCell } from '../utils/excelUpload';
import { PqtoEditPrModal } from './PqtoEditPrModal';
import { PR_EDITABLE_STATUSES } from '../utils/prEdit';

const PR_COL_DEFAULTS: Record<string, number> = {
  code: 150,
  desc: 380,
  loc: 170,
  rem: 120,
  qty: 110,
  uom: 70,
  val: 170,
  action: 60,
};
const PR_COL_KEYS = Object.keys(PR_COL_DEFAULTS);

const PR_REG_COL_DEFAULTS: Record<string, number> = {
  prNo: 130,
  boqRef: 115,
  pqto: 125,
  refDoc: 130,
  lines: 65,
  files: 75,
  status: 140,
  action: 210,
};
const PR_REG_COL_KEYS = Object.keys(PR_REG_COL_DEFAULTS);

interface PrModuleProps {
  pqtos: PqtoRecord[];
  prs: PrRecord[];
  setPrs: React.Dispatch<React.SetStateAction<PrRecord[]>>;
  itemMaster?: ItemMasterRecord[];
  config: RequiredFieldConfig;
  activeRole: UserRole;
  requesterName?: string;
  pendingRequestCount?: number;
  maxPendingRequests?: number;
  initialPqtoNo?: string;
  allRefDocNos?: string[];
  canNavigateToPo?: boolean;
  onApprovePr: (prId: string) => void;
  onRejectPr?: (prId: string, comments: string) => void;
  onNavigateToPo: (prNo: string) => void;
  onAddLog: (module: string, docNo: string, action: string, comments: string) => void;
}

export function PrModule({
  pqtos,
  prs,
  setPrs,
  itemMaster = [],
  config,
  activeRole,
  requesterName = 'Engr. John Doe',
  pendingRequestCount = 0,
  maxPendingRequests = 3,
  initialPqtoNo,
  allRefDocNos,
  canNavigateToPo = true,
  onApprovePr,
  onRejectPr,
  onNavigateToPo,
  onAddLog,
}: PrModuleProps) {
  const [selectedPqtoNo, setSelectedPqtoNo] = useState(initialPqtoNo || pqtos[0]?.pqtoNo || '');
  const [pqtoSearch, setPqtoSearch] = useState('');
  const refDocNo = (() => {
    const refs = allRefDocNos && allRefDocNos.length > 0 ? allRefDocNos : prs.map((p) => p.refDocNo);
    const maxNum = refs.reduce((max, r) => {
      const m = /^REF-REQ-(\d+)$/i.exec(r.trim());
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    return `REF-REQ-${String(maxNum + 1).padStart(3, '0')}`;
  })();
  const [jobNo, setJobNo] = useState('JOB-2026-884');
  const [spName, setSpName] = useState('SP-MECH-ALPHA');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [draftItems, setDraftItems] = useState<PrLineItem[]>(() => {
    const pq = pqtos.find((p) => p.pqtoNo === (initialPqtoNo || pqtos[0]?.pqtoNo));
    if (!pq) return [];
    return pq.items.slice(0, 2).map((it, idx) => ({
      id: `draft-pr-${idx}`,
      itemCode: it.itemCode,
      description: it.description,
      uom: it.pqtoUom,
      pqtoQty: Math.max(0, it.pqtoQty - it.prOrderedQty),
      requestedQty: Math.min(4, Math.max(1, it.pqtoQty - it.prOrderedQty)),
      assignedLocation: it.assignedLocation,
    }));
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [viewingAttachments, setViewingAttachments] = useState<{ docNo: string; attachments: FileAttachment[] } | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [editingPrId, setEditingPrId] = useState<string | null>(null);
  const editingPr = editingPrId ? prs.find((p) => p.id === editingPrId) : undefined;
  const editingPrPqto = editingPr
    ? pqtos.find((pq) => pq.pqtoNo === editingPr.pqtoNo) || pqtos[0]
    : undefined;
  const [rejectTargetPr, setRejectTargetPr] = useState<PrRecord | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const activePqto = pqtos.find((p) => p.pqtoNo === selectedPqtoNo) || pqtos[0];
  const cols = useColumnWidths('pr-lines', PR_COL_DEFAULTS);
  const regCols = useColumnWidths('pr-register', PR_REG_COL_DEFAULTS);
  const th = (key: string, label: string, extra = '') => (
    <th className={`relative px-2.5 py-1.5 font-semibold border-r border-[#d5dbe2] ${extra}`}>
      <div className="truncate">{label}</div>
      <ColumnResizer onMouseDown={cols.startResize(key)} />
    </th>
  );

  const filteredPqtoLookup =
    activePqto?.items.filter(
      (it) =>
        it.itemCode.toLowerCase().includes(pqtoSearch.toLowerCase()) ||
        it.description.toLowerCase().includes(pqtoSearch.toLowerCase())
    ) || [];

  const copyFromPqtoItem = (it: PqtoRecord['items'][number]) => {
    const remaining = Math.max(0, it.pqtoQty - it.prOrderedQty);
    setDraftItems((prev) => [
      ...prev,
      {
        id: `pr-line-${Date.now()}-${Math.random()}`,
        itemCode: it.itemCode,
        description: it.description,
        uom: it.pqtoUom,
        pqtoQty: remaining,
        requestedQty: remaining > 0 ? Math.min(2, remaining) : 1,
        assignedLocation: it.assignedLocation,
      },
    ]);
  };

  const addNewItemNotInBoq = () => {
    const sysCode = `SYS-NEW-${Math.floor(Math.random() * 900 + 100)}`;
    setDraftItems((prev) => [
      ...prev,
      {
        id: `pr-new-${Date.now()}`,
        itemCode: sysCode,
        description: 'Gasket Ring, EPDM Full-Face - 100mm (New Item)',
        uom: 'PC/s',
        pqtoQty: 0,
        requestedQty: 10,
        assignedLocation: 'Zone D - Rooftop',
        isNewItem: true,
        systemAssignedCode: sysCode,
      },
    ]);
    setSuccessMsg(`Added ${sysCode}. Requires approval before permanent BOQ/PQTO posting.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleExtractPrExcel = (targetPr?: PrRecord) => {
    const prNo = targetPr?.prNo || '';
    const ref = targetPr?.refDocNo || refDocNo;
    const pqto = targetPr?.pqtoNo || activePqto?.pqtoNo || '';
    const sourceItems = targetPr ? targetPr.items : draftItems;
    if (sourceItems.length === 0) {
      setErrorMsg('No line items to extract to Excel.');
      return;
    }
    const headers = [
      'PR No.',
      'Ref Doc No.',
      'PQTO No.',
      'Item Code',
      'Description',
      'UOM',
      'PQTO Qty',
      'Requested Qty',
      'Assigned Location',
    ];
    const rows = sourceItems.map((it) => [
      prNo,
      ref,
      pqto,
      it.itemCode,
      it.description,
      it.uom,
      it.pqtoQty,
      it.requestedQty,
      it.assignedLocation,
    ]);
    const filename = prNo ? `${prNo}-extract.xlsx` : `PR-draft-${ref || 'extract'}.xlsx`;
    exportRowsToExcel(filename, 'PR Items', headers, rows);
    setSuccessMsg(`Extracted ${rows.length} line item(s) to ${filename}.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleActivityUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const { rows } = await parseSpreadsheetFile(file);
      if (rows.length === 0) {
        setErrorMsg('Uploaded spreadsheet has no data rows.');
        return;
      }

      const firstPrNo = rows.map((r) => pickCell(r, ['prno', 'pr'])).find(Boolean) || '';
      const firstRef = rows.map((r) => pickCell(r, ['refdocno', 'refdoc', 'reference', 'prref'])).find(Boolean) || '';
      const parsed: PrLineItem[] = [];
      rows.forEach((r, idx) => {
        const itemCode = pickCell(r, ['itemcode', 'code', 'item']).toUpperCase();
        const description = pickCell(r, ['description', 'desc', 'itemdescription']);
        if (!itemCode || !description) return;
        const uom = pickCell(r, ['uom', 'pqtouom', 'boquom']) || 'PC/s';
        const pqtoQtyRaw = Number(pickCell(r, ['pqtoqty', 'boqqty']) || 0);
        const reqQtyRaw = Number(pickCell(r, ['requestedqty', 'qty']) || pqtoQtyRaw || 1);
        const requestedQty = Number.isFinite(reqQtyRaw) && reqQtyRaw > 0 ? reqQtyRaw : 1;
        const pqtoQty = Number.isFinite(pqtoQtyRaw) && pqtoQtyRaw >= 0 ? pqtoQtyRaw : requestedQty;
        const assignedLocation = pickCell(r, ['assignedlocation', 'location']) || 'Site Central Laydown Yard';
        parsed.push({
          id: `pr-upl-${Date.now()}-${idx}`,
          itemCode,
          description,
          uom,
          pqtoQty,
          requestedQty,
          assignedLocation,
        });
      });

      if (parsed.length === 0) {
        setErrorMsg('No valid rows found (requires Item Code and Description columns).');
        return;
      }

      const matchedEditablePr = prs.find(
        (p) =>
          (p.status === 'Draft' || p.status === 'Pending Approval' || p.status === 'Rejected') &&
          ((firstPrNo && p.prNo.toLowerCase() === firstPrNo.toLowerCase()) ||
            (firstRef && p.refDocNo.toLowerCase() === firstRef.toLowerCase()))
      );

      if (matchedEditablePr) {
        setPrs((prev) =>
          prev.map((p) => {
            if (p.id !== matchedEditablePr.id) return p;
            const merged = [...p.items];
            parsed.forEach((ni) => {
              const existingIdx = merged.findIndex(
                (ex) =>
                  ex.itemCode.toLowerCase() === ni.itemCode.toLowerCase() &&
                  ex.assignedLocation.toLowerCase() === ni.assignedLocation.toLowerCase()
              );
              if (existingIdx >= 0) {
                merged[existingIdx] = {
                  ...merged[existingIdx],
                  description: ni.description,
                  uom: ni.uom,
                  requestedQty: ni.requestedQty,
                };
              } else {
                merged.push(ni);
              }
            });
            return { ...p, items: merged };
          })
        );
        onAddLog(
          'PR',
          matchedEditablePr.prNo,
          'Re-uploaded PR Excel',
          `Updated/added ${parsed.length} item(s) under ${matchedEditablePr.prNo} (${matchedEditablePr.refDocNo}) from ${file.name}.`
        );
        setSuccessMsg(`Updated ${matchedEditablePr.prNo} (${matchedEditablePr.refDocNo}) with ${parsed.length} item(s) from "${file.name}".`);
      } else {
        setDraftItems(parsed);
        setSuccessMsg(`Loaded ${parsed.length} item(s) into Draft PR from "${file.name}".`);
      }
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse Excel/CSV file.');
    }
  };

  const handleCreatePr = (asDraft: boolean, autoApprove = false) => {
    setErrorMsg(null);
    if (!asDraft) {
      if (pendingRequestCount >= maxPendingRequests) {
        setErrorMsg(
          `Limit reached: You already have ${pendingRequestCount} Pending Approval requests (maximum ${maxPendingRequests} allowed). Wait for approval or save as Draft.`
        );
        return;
      }
      if (config.refDocNo && !refDocNo.trim()) {
        setErrorMsg('Reference Document Number is required.');
        return;
      }
    }
    const normalizedRef = refDocNo.trim().toLowerCase();
    const knownRefs = allRefDocNos ?? prs.map((p) => p.refDocNo.trim().toLowerCase());
    if (normalizedRef && knownRefs.includes(normalizedRef)) {
      setErrorMsg(
        `Duplicate Reference Document No. "${refDocNo.trim()}" already exists on another PR. Please enter a unique Reference Document No.`
      );
      return;
    }
    if (!asDraft) {
      if (config.attachments && attachments.length === 0) {
        setErrorMsg('At least 1 attachment (PDF, JPG, etc.) is required.');
        return;
      }
      if (draftItems.length === 0) {
        setErrorMsg('Please add at least one line item.');
        return;
      }
      const exceeded = draftItems.find((it) => !it.isNewItem && it.requestedQty > it.pqtoQty);
      if (exceeded && config.blockExceedPqto) {
        setErrorMsg(
          `Blocked: Requested qty (${exceeded.requestedQty}) for ${exceeded.itemCode} exceeds PQTO remaining (${exceeded.pqtoQty}).`
        );
        return;
      }
    }

    const hasNewItem = draftItems.some((i) => i.isNewItem);
    const prNo = `PR-2026-${Math.floor(Math.random() * 800 + 200)}`;
    const newPr: PrRecord = {
      id: `pr-${Date.now()}`,
      prNo,
      pqtoNo: activePqto?.pqtoNo || selectedPqtoNo,
      boqNo: activePqto?.boqNo,
      refDocNo,
      jobNo,
      applicant: requesterName,
      spName,
      status: asDraft ? 'Draft' : autoApprove ? 'Approved' : 'Pending Approval',
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      attachments,
      items: draftItems,
      requiresBoqApproval: hasNewItem,
    };

    setPrs((prev) => [newPr, ...prev]);
    onAddLog(
      'PR',
      prNo,
      asDraft ? 'Saved as Draft' : 'Submitted for Approval',
      `Ref: ${refDocNo}${hasNewItem ? ' | New Item Requires Approval' : ''}`
    );
    setSuccessMsg(`${prNo} ${asDraft ? 'saved as Draft' : 'submitted for Approval'}.`);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  return (
    <div className="space-y-3">
      {errorMsg && (
        <div className="bg-[#fce8e6] border border-[#f6aea9] text-[#c5221f] px-3 py-1.5 rounded-[2px] text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="bg-[#e6f4ea] border border-[#a8dab5] text-[#137333] px-3 py-1.5 rounded-[2px] text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {successMsg}
        </div>
      )}

      <div className="bg-white border border-[#cfd5dc] rounded-[2px]">
        <div className="px-3 py-2 bg-[#f4f6f8] border-b border-[#cfd5dc] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#1f2328]">
              PR — Purchase Requisition Entry
            </span>
            {activePqto?.boqNo && (
              <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-[2px] border bg-[#f4f6f8] text-[#1f2328] border-[#cfd5dc]">
                BOQ: {activePqto.boqNo}
              </span>
            )}
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-[2px] border ${
                pendingRequestCount >= maxPendingRequests
                  ? 'bg-[#fce8e6] text-[#c5221f] border-[#f5c2c0]'
                  : 'bg-[#e7f1ff] text-[#005ec4] border-[#b6d4fe]'
              }`}
            >
              Pending: {pendingRequestCount} / {maxPendingRequests}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSummary(true)}
              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] border border-[#b9c0c8] rounded-[2px] text-[11px] font-semibold cursor-pointer"
            >
              <FileBarChart2 className="w-3 h-3" /> Summary Report
            </button>
            <button
              type="button"
              onClick={() => handleExtractPrExcel()}
              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] text-[#137333] border border-[#b9c0c8] rounded-[2px] text-[11px] font-semibold cursor-pointer"
              title="Extract current PR draft to Excel for editing & re-upload"
            >
              <Download className="w-3 h-3" /> Extract PR Excel
            </button>
            <label
              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] rounded-[2px] text-[11px] font-medium cursor-pointer"
              title="Upload edited PR Excel (.xlsx/.csv) — matches by PR No. or Ref Doc No."
            >
              <Upload className="w-3 h-3 text-[#137333]" /> Upload PR Excel
              <input type="file" accept=".csv,.xlsx,.xls" onChange={handleActivityUpload} className="hidden" />
            </label>
            <button
              onClick={addNewItemNotInBoq}
              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] text-[#005ec4] border border-[#b9c0c8] rounded-[2px] text-[11px] font-semibold cursor-pointer"
            >
              <FilePlus2 className="w-3 h-3" /> + New Item (Non-BOQ)
            </button>
            <button
              onClick={() => handleCreatePr(true)}
              className="px-2.5 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] border border-[#b9c0c8] rounded-[2px] text-xs font-semibold cursor-pointer"
            >
              Save Draft
            </button>
            <button
              onClick={() => handleCreatePr(false)}
              className="inline-flex items-center gap-1 px-3 py-1 bg-[#0072ed] hover:bg-[#005ec4] text-white rounded-[2px] text-xs font-semibold cursor-pointer"
            >
              <Copy className="w-3 h-3" /> Submit PR
            </button>
            {activeRole === 'REQ Approver' && (
              <button
                onClick={() => handleCreatePr(false, true)}
                className="inline-flex items-center gap-1 px-3 py-1 bg-[#137333] hover:bg-[#0f5c29] text-white rounded-[2px] text-xs font-semibold cursor-pointer"
                title="Create and immediately approve this Purchase Requisition"
              >
                <CheckCircle2 className="w-3 h-3" /> Submit &amp; Approve PR
              </button>
            )}
          </div>
        </div>

        {/* Header Fields */}
        <div className="p-3 bg-[#fafbfd] border-b border-[#cfd5dc] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#495057] mb-0.5">
              Linked PQTO
            </label>
            <select
              value={selectedPqtoNo}
              onChange={(e) => setSelectedPqtoNo(e.target.value)}
              className="w-full h-7 text-xs border border-[#b9c0c8] rounded-[2px] px-2 bg-white"
            >
              {pqtos.map((p) => (
                <option key={p.id} value={p.pqtoNo}>
                  {p.pqtoNo} ({p.jobNo})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#495057] mb-0.5">
              Reference Document No. {config.refDocNo && <span className="text-[#d5002b]">*</span>}
            </label>
            <input
              value={refDocNo}
              readOnly
              className="w-full h-7 text-xs border border-[#b9c0c8] rounded-[2px] px-2 bg-[#f1f3f5] text-[#495057] font-mono cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#495057] mb-0.5">
              Job / Project No. <span className="text-[#d5002b]">*</span>
            </label>
            <LiveTypeAhead
              value={jobNo}
              onChange={setJobNo}
              placeholder="Type Job / Project No..."
              options={Array.from(
                new Set([
                  'JOB-2026-884',
                  'JOB-CIV-2026-01',
                  ...pqtos.map((p) => p.jobNo).filter(Boolean),
                  ...prs.map((p) => p.jobNo).filter(Boolean),
                ])
              ).map((j) => ({ value: j, label: j, category: 'Active Jobs / Projects' }))}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#495057] mb-0.5">
              SP Name (Addtl Header)
            </label>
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
                ])
              ).map((s) => ({ value: s, label: s, category: 'Cost Codes / SP Names' }))}
            />
          </div>
        </div>

        {/* PQTO Lookup Picker */}
        <div className="px-3 py-2 bg-[#f4f8ff] border-b border-[#cfd5dc]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-semibold text-[#004a99]">
              PQTO Lookup ({selectedPqtoNo}):
            </span>
            <div className="relative w-full sm:w-64">
              <Search className="w-3 h-3 text-[#6b7280] absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                value={pqtoSearch}
                onChange={(e) => setPqtoSearch(e.target.value)}
                placeholder="Search item code..."
                className="w-full h-6 pl-6 pr-2 text-[11px] border border-[#b9c0c8] rounded-[2px] bg-white"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {filteredPqtoLookup.map((it) => {
              const rem = Math.max(0, it.pqtoQty - it.prOrderedQty);
              const fullyOrdered = rem === 0;
              return (
                <button
                  key={it.boqItemId}
                  type="button"
                  onClick={() => copyFromPqtoItem(it)}
                  title={fullyOrdered ? 'All planned units already ordered. Go to Withdrawal (WD) to issue from warehouse stock.' : `${rem} ${it.pqtoUom} remaining in project budget`}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 border rounded-[2px] text-[11px] cursor-pointer ${
                    fullyOrdered
                      ? 'bg-[#f4f6f8] border-[#d5dbe2] text-[#9aa0a6] hover:bg-[#eef0f3]'
                      : 'bg-white hover:bg-[#e7f1ff] border-[#b9c0c8] text-[#1f2328]'
                  }`}
                >
                  <Plus className={`w-3 h-3 ${fullyOrdered ? 'text-[#9aa0a6]' : 'text-[#0072ed]'}`} />
                  <span className="font-mono font-semibold">{it.itemCode}</span>
                  {fullyOrdered ? (
                    <span className="text-[#9aa0a6]">(Fully Ordered — use WD)</span>
                  ) : (
                    <span className="text-[#5c646d]">({rem} {it.pqtoUom})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Line Grid */}
        <div className="overflow-x-auto">
          <table
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: cols.totalWidth(PR_COL_KEYS) }}
          >
            <colgroup>{cols.colEls(PR_COL_KEYS)}</colgroup>
            <thead>
              <tr className="bg-[#eef2f6] border-b border-[#cfd5dc] text-[#2d3339]">
                {th('code', 'Item Code')}
                {th('desc', 'Description')}
                {th('loc', 'Assigned Location')}
                {th('rem', 'PQTO Rem. (Budget)', 'text-right')}
                {th('qty', 'Requested Qty', 'text-right')}
                {th('uom', 'UOM')}
                {th('val', 'Validation')}
                <th className="px-2 py-1.5 font-semibold text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d5dbe2]">
              {draftItems.map((it, idx) => {
                const exceeds = !it.isNewItem && it.requestedQty > it.pqtoQty;
                return (
                  <tr key={it.id} className={exceeds ? 'bg-[#fce8e6]' : idx % 2 === 1 ? 'bg-[#fafbfd]' : 'bg-white'}>
                    <td className="px-2.5 py-1.5 font-mono border-r border-[#e5e8ec] align-top truncate">{it.itemCode}</td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec] align-top">
                      <AutoGrowTextarea
                        minRows={2}
                        value={it.description}
                        readOnly={!it.isNewItem}
                        onChange={(v) =>
                          setDraftItems((prev) => prev.map((row) => (row.id === it.id ? { ...row, description: v } : row)))
                        }
                        className="px-2.5 py-1.5 bg-transparent text-xs focus:outline-none whitespace-pre-wrap break-words"
                      />
                    </td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec]">
                      <input
                        value={it.assignedLocation}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((row) =>
                              row.id === it.id ? { ...row, assignedLocation: e.target.value } : row
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 bg-transparent text-xs focus:outline-none"
                      />
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-[#5c646d] border-r border-[#e5e8ec]">
                      {it.isNewItem ? '—' : it.pqtoQty}
                    </td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec]">
                      <input
                        type="number"
                        value={it.requestedQty}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((row) =>
                              row.id === it.id ? { ...row, requestedQty: Number(e.target.value) } : row
                            )
                          )
                        }
                        className="w-full block px-2.5 py-1.5 bg-transparent text-right font-semibold text-xs focus:outline-none"
                      />
                    </td>
                    <td className="px-2.5 py-1.5 border-r border-[#e5e8ec]">{it.uom}</td>
                    <td className="px-2.5 py-1.5 text-[11px] border-r border-[#e5e8ec]">
                      {it.isNewItem ? (
                        <span className="font-semibold text-[#005ec4]">New Item (Approval Req)</span>
                      ) : exceeds ? (
                        <span className="font-semibold text-[#c5221f]">
                          {it.pqtoQty === 0
                            ? `Budget exhausted — withdraw from WD${config.blockExceedPqto ? ' (Blocked)' : ' (Warn)'}`
                            : `Exceeds budget (${config.blockExceedPqto ? 'Blocked' : 'Warn'})`}
                        </span>
                      ) : (
                        <span className="text-[#137333] font-medium">OK</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <button
                        onClick={() => setDraftItems((prev) => prev.filter((r) => r.id !== it.id))}
                        className="text-[#6b7280] hover:text-[#d5002b] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="p-3 border-t border-[#cfd5dc]">
          <AttachmentUploader
            attachments={attachments}
            required={config.attachments}
            onAdd={(file) => setAttachments((prev) => [...prev, file])}
            onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
          />
        </div>
      </div>

      {/* PR Register */}
      <div className="bg-white border border-[#cfd5dc] rounded-[2px]">
        <div className="px-3 py-2 bg-[#f4f6f8] border-b border-[#cfd5dc] flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-[#1f2328]">
            PR Register &amp; Approval Queue
          </span>
          <button
            type="button"
            onClick={regCols.resetWidths}
            className="text-[11px] font-medium text-[#5c646d] hover:text-[#1f2328] cursor-pointer"
          >
            Reset Columns
          </button>
        </div>
        <div className="overflow-x-auto">
          <table
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: regCols.totalWidth(PR_REG_COL_KEYS) }}
          >
            <colgroup>{regCols.colEls(PR_REG_COL_KEYS)}</colgroup>
            <thead>
              <tr className="bg-[#eef2f6] border-b border-[#cfd5dc] text-[#2d3339]">
                {[
                  ['prNo', 'PR No.'],
                  ['boqRef', 'BOQ Ref'],
                  ['pqto', 'PQTO'],
                  ['refDoc', 'Ref Doc No.'],
                  ['lines', 'Lines'],
                  ['files', 'Files'],
                  ['status', 'Status'],
                ].map(([k, lbl]) => (
                  <th key={k} className="relative px-2.5 py-1.5 font-semibold border-r border-[#d5dbe2]">
                    <div className="truncate">{lbl}</div>
                    <ColumnResizer onMouseDown={regCols.startResize(k)} />
                  </th>
                ))}
                <th className="px-2.5 py-1.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d5dbe2]">
              {prs.map((pr, idx) => (
                <tr key={pr.id} className={idx % 2 === 1 ? 'bg-[#fafbfd]' : 'bg-white'}>
                  <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-[#e5e8ec]">
                    <TxnLink docNo={pr.prNo} className="font-semibold" />
                  </td>
                  <td className="px-2.5 py-1.5 font-mono text-[11px] text-[#495057] border-r border-[#e5e8ec]">
                    {pr.boqNo || pqtos.find((pq) => pq.pqtoNo === pr.pqtoNo)?.boqNo || '—'}
                  </td>
                  <td className="px-2.5 py-1.5 text-[#005ec4] font-mono border-r border-[#e5e8ec]">
                    <TxnLink docNo={pr.pqtoNo} />
                  </td>
                  <td className="px-2.5 py-1.5 border-r border-[#e5e8ec]">{pr.refDocNo}</td>
                  <td className="px-2.5 py-1.5 border-r border-[#e5e8ec]">{pr.items.length}</td>
                  <td className="px-2.5 py-1.5 border-r border-[#e5e8ec]">
                    <AttachmentCellButton
                      attachments={pr.attachments}
                      onOpen={() => setViewingAttachments({ docNo: pr.prNo, attachments: pr.attachments })}
                    />
                  </td>
                  <td className="px-2.5 py-1.5 border-r border-[#e5e8ec]">
                    <StatusBadge status={pr.status} />
                  </td>
                  <td className="px-2.5 py-1.5 text-right space-x-1">
                    {PR_EDITABLE_STATUSES.includes(pr.status) && (
                      <button
                        type="button"
                        onClick={() => setEditingPrId(pr.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#e7f1ff] hover:bg-[#d0e6ff] text-[#004a99] border border-[#90c2ff] rounded-[2px] text-[11px] font-semibold cursor-pointer"
                        title="Edit or add items to this PR"
                      >
                        <Plus className="w-3 h-3" /> Edit / Add Items
                      </button>
                    )}
                    {pr.status === 'Pending Approval' && (
                      activeRole === 'REQ Approver' ? (
                        <>
                          <button
                            onClick={() => onApprovePr(pr.id)}
                            className="px-2 py-0.5 bg-[#137333] hover:bg-[#0f5c29] text-white rounded-[2px] text-[11px] font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => {
                              setRejectTargetPr(pr);
                              setRejectComment('');
                              setRejectError(null);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#d5002b] hover:bg-[#b00023] text-white rounded-[2px] text-[11px] font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" /> Reject
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-[#6b7280] font-medium">
                          Pending REQ Approver
                        </span>
                      )
                    )}
                    {pr.status === 'Approved' && (
                      canNavigateToPo ? (
                        <button
                          onClick={() => onNavigateToPo(pr.prNo)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0072ed] hover:bg-[#005ec4] text-white rounded-[2px] text-[11px] font-semibold cursor-pointer"
                        >
                          To PO <ArrowRight className="w-3 h-3" />
                        </button>
                      ) : (
                        <span className="text-[10px] text-[#137333] font-medium">
                          Approved — Ready for PO
                        </span>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
          title="Purchase Requisitions (PR)"
          headers={['PR No.', 'BOQ Ref', 'PQTO No.', 'Ref Doc No.', 'Job No.', 'Applicant', 'Created At', 'Items', 'Status']}
          rows={prs.map((pr) => [
            pr.prNo,
            pr.boqNo || pqtos.find((pq) => pq.pqtoNo === pr.pqtoNo)?.boqNo || '—',
            pr.pqtoNo,
            pr.refDocNo,
            pr.jobNo,
            pr.applicant,
            pr.createdAt,
            String(pr.items.length),
            pr.status,
          ])}
          onClose={() => setShowSummary(false)}
        />
      )}

      {editingPr && editingPrPqto && (
        <PqtoEditPrModal
          pr={editingPr}
          pqto={editingPrPqto}
          preselected={[]}
          itemMaster={itemMaster}
          blockExceedPqto={config.blockExceedPqto}
          onSave={(items, addedCount) => {
            const nextStatus: PrRecord['status'] = editingPr.status === 'Rejected' ? 'Draft' : editingPr.status;
            setPrs((prev) =>
              prev.map((p) =>
                p.id === editingPr.id
                  ? { ...p, items, status: nextStatus, requiresBoqApproval: items.some((i) => i.isNewItem) }
                  : p
              )
            );
            onAddLog(
              'PR',
              editingPr.prNo,
              'PR Lines Updated',
              `Updated ${editingPr.prNo} (+${addedCount} added, ${items.length} total lines).`
            );
            setSuccessMsg(`Updated ${editingPr.prNo} (${items.length} line item(s)).`);
            setTimeout(() => setSuccessMsg(null), 3500);
            setEditingPrId(null);
          }}
          onClose={() => setEditingPrId(null)}
        />
      )}

      {rejectTargetPr && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#8d96a0] rounded-[2px] shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-4 py-2.5 bg-[#23262b] text-white text-xs font-bold uppercase tracking-wide flex items-center justify-between">
              <span>Reject PR — {rejectTargetPr.prNo}</span>
            </div>
            <div className="p-4 space-y-3 text-xs">
              {rejectError && (
                <div className="px-2.5 py-1.5 bg-[#fce8e6] border border-[#f5c2c0] text-[#c5221f] rounded-[2px] font-medium">
                  {rejectError}
                </div>
              )}
              <p className="text-[#495057]">
                Provide a reason for rejecting <strong>{rejectTargetPr.prNo}</strong> (requested by{' '}
                <strong>{rejectTargetPr.applicant}</strong>):
              </p>
              <textarea
                rows={3}
                value={rejectComment}
                onChange={(e) => setRejectComment(e.target.value)}
                placeholder="Enter rejection reason (required)..."
                className="w-full p-2 border border-[#b9c0c8] rounded-[2px] text-xs"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-[#e5e8ec]">
                <button
                  type="button"
                  onClick={() => setRejectTargetPr(null)}
                  className="px-3 py-1.5 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] rounded-[2px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!rejectComment.trim()) {
                      setRejectError('Rejection reason is required.');
                      return;
                    }
                    if (onRejectPr) {
                      onRejectPr(rejectTargetPr.id, rejectComment.trim());
                    } else {
                      setPrs((prev) =>
                        prev.map((p) =>
                          p.id === rejectTargetPr.id ? { ...p, status: 'Rejected' } : p
                        )
                      );
                      onAddLog('PR', rejectTargetPr.prNo, 'REJECTED', rejectComment.trim());
                    }
                    setRejectTargetPr(null);
                  }}
                  className="px-3 py-1.5 bg-[#d5002b] hover:bg-[#b00023] text-white rounded-[2px] font-semibold cursor-pointer"
                >
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
