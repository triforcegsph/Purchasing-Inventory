import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FilePen,
  Heading,
  Link2,
  Plus,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type { ItemMasterRecord, PqtoRecord, PrLineItem, PrRecord } from '../types/erp';
import { StatusBadge } from './SharedUI';
import { ItemLink } from './QuickTrackContext';
import { ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { LiveTypeAhead, type TypeAheadOption } from './workflow/LiveTypeAhead';
import { PqtoEditPrModal } from './PqtoEditPrModal';
import { PR_EDITABLE_STATUSES } from '../utils/prEdit';
import { exportRowsToExcel } from '../utils/exportCsv';
import { parseSpreadsheetFile } from '../utils/excelUpload';
import {
  PQTO_EXTRACT_HEADERS,
  applyPqtoUpload,
  buildPqtoExtractRows,
  previewPqtoUpload,
  type PqtoUploadPreview,
} from '../utils/pqtoBatch';

interface PqtoModuleProps {
  pqtos: PqtoRecord[];
  setPqtos: React.Dispatch<React.SetStateAction<PqtoRecord[]>>;
  prs?: PrRecord[];
  setPrs?: React.Dispatch<React.SetStateAction<PrRecord[]>>;
  itemMaster?: ItemMasterRecord[];
  blockExceedPqto?: boolean;
  onNavigateToPr: (pqtoNo: string) => void;
  onCreatePrFromPqto?: (pqto: PqtoRecord, selectedItems: PqtoRecord['items']) => void;
  onAddLog?: (module: string, docNo: string, action: string, comments: string) => void;
}

const PQTO_COL_DEFAULTS: Record<string, number> = {
  sel: 34,
  code: 140,
  desc: 360,
  loc: 170,
  boq: 100,
  uom: 90,
  qty: 96,
  ordered: 96,
  rem: 110,
  status: 175,
};
const PQTO_COL_KEYS = Object.keys(PQTO_COL_DEFAULTS);

export function PqtoModule({
  pqtos,
  setPqtos,
  prs = [],
  setPrs,
  itemMaster = [],
  blockExceedPqto = false,
  onNavigateToPr,
  onCreatePrFromPqto,
  onAddLog,
}: PqtoModuleProps) {
  const [selectedPqtoId, setSelectedPqtoId] = useState<string>(pqtos[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLines, setSelectedLines] = useState<string[]>([]);
  const [targetPrId, setTargetPrId] = useState('');
  const [editingPrId, setEditingPrId] = useState<string | null>(null);
  const [uploadPreview, setUploadPreview] = useState<{ fileName: string; preview: PqtoUploadPreview } | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [showAddItem, setShowAddItem] = useState(false);
  const [selectedMasterId, setSelectedMasterId] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newUom, setNewUom] = useState('PC/s');
  const [newQty, setNewQty] = useState('1');
  const [newLoc, setNewLoc] = useState('Site Central Laydown Yard');
  const [newSection, setNewSection] = useState('');
  const activeMasterItems = itemMaster.filter((i) => i.status === 'Active');
  const cols = useColumnWidths('pqto-grid', PQTO_COL_DEFAULTS);

  const activePqto = pqtos.find((p) => p.id === selectedPqtoId) || pqtos[0];
  const editablePrs = activePqto
    ? prs.filter((p) => p.pqtoNo === activePqto.pqtoNo && PR_EDITABLE_STATUSES.includes(p.status))
    : [];
  const editingPr = editingPrId ? prs.find((p) => p.id === editingPrId) : undefined;

  const notify = (kind: 'ok' | 'err', msg: string) => {
    setToast({ kind, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const handleQtyChange = (boqItemId: string, newQty: number) => {
    if (!activePqto) return;
    setPqtos((prev) =>
      prev.map((p) =>
        p.id !== activePqto.id
          ? p
          : {
              ...p,
              items: p.items.map((it) =>
                it.boqItemId === boqItemId ? { ...it, pqtoQty: Math.max(0, newQty) } : it
              ),
            }
      )
    );
  };

  const filteredItems =
    activePqto?.items.filter((it) => {
      const q = searchQuery.toLowerCase();
      return (
        it.itemCode.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.assignedLocation.toLowerCase().includes(q) ||
        (it.section || '').toLowerCase().includes(q)
      );
    }) || [];

  const allVisibleSelected = filteredItems.length > 0 && filteredItems.every((it) => selectedLines.includes(it.boqItemId));
  const selectedPqtoItems = activePqto
    ? activePqto.items.filter((it) => selectedLines.includes(it.boqItemId))
    : [];

  const getLinePrStatus = (it: PqtoRecord['items'][number]) => {
    if (!activePqto) return { kind: 'none' as const, label: 'No PR yet', badgeClass: 'bg-[#fff4e5] text-[#8a4b00] border-[#f5c27a]' };
    const matchingPrs = prs.filter(
      (p) =>
        p.pqtoNo === activePqto.pqtoNo &&
        p.items.some((l) => l.itemCode.trim().toUpperCase() === it.itemCode.trim().toUpperCase())
    );
    if (matchingPrs.length === 0) {
      return {
        kind: 'none' as const,
        label: 'Left Behind (No PR)',
        badgeClass: 'bg-[#fff4e5] text-[#8a4b00] border-[#f5c27a]',
      };
    }
    const prio: PrRecord['status'][] = ['Converted to PO', 'Approved', 'Pending Approval', 'Draft', 'Rejected'];
    const best =
      prio.map((st) => matchingPrs.find((p) => p.status === st)).find(Boolean) || matchingPrs[0];
    if (best.status === 'Converted to PO') {
      return { kind: 'done' as const, label: `Done · PO (${best.prNo})`, badgeClass: 'bg-[#e6f4ea] text-[#137333] border-[#a8dab5]' };
    }
    if (best.status === 'Approved') {
      return { kind: 'done' as const, label: `Approved (${best.prNo})`, badgeClass: 'bg-[#e6f4ea] text-[#137333] border-[#a8dab5]' };
    }
    if (best.status === 'Pending Approval') {
      return { kind: 'pending' as const, label: `Pending Appr (${best.prNo})`, badgeClass: 'bg-[#fef7e0] text-[#b06000] border-[#f6d48a]' };
    }
    if (best.status === 'Draft') {
      return { kind: 'pending' as const, label: `Draft PR (${best.prNo})`, badgeClass: 'bg-[#e7f1ff] text-[#004a99] border-[#90c2ff]' };
    }
    return { kind: 'rejected' as const, label: `Rejected (${best.prNo})`, badgeClass: 'bg-[#fce8e6] text-[#c5221f] border-[#f5c2c0]' };
  };

  const statusCounts = filteredItems.reduce(
    (acc, it) => {
      const st = getLinePrStatus(it);
      acc[st.kind] += 1;
      return acc;
    },
    { done: 0, pending: 0, rejected: 0, none: 0 }
  );
  const needsActionLines = filteredItems.filter((it) => {
    const k = getLinePrStatus(it).kind;
    return k === 'none' || k === 'rejected';
  });

  const handleAddPqtoItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePqto) return;
    const itemCode = newCode.trim().toUpperCase();
    const description = newDesc.trim();
    const qty = Math.max(0, Number(newQty) || 0);
    if (!itemCode || !description) return;
    const newLine: PqtoRecord['items'][number] = {
      boqItemId: `pqto-add-${Date.now()}`,
      itemCode,
      description,
      boqUom: newUom,
      boqQty: qty,
      pqtoUom: newUom,
      pqtoQty: qty,
      prOrderedQty: 0,
      assignedLocation: newLoc.trim() || 'Site Central Laydown Yard',
      section: newSection.trim() || undefined,
    };
    setPqtos((prev) =>
      prev.map((p) => (p.id === activePqto.id ? { ...p, items: [...p.items, newLine] } : p))
    );
    onAddLog?.(
      'PQTO',
      activePqto.pqtoNo,
      'Item Added in PQTO',
      `Added ${itemCode} (${description}) · ${qty} ${newUom}`
    );
    setSelectedMasterId('');
    setNewCode('');
    setNewDesc('');
    setNewQty('1');
    setShowAddItem(false);
    notify('ok', `Added ${itemCode} to ${activePqto.pqtoNo}.`);
  };
  const toggleLine = (id: string) =>
    setSelectedLines((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleAllVisible = () =>
    setSelectedLines((prev) =>
      allVisibleSelected
        ? prev.filter((id) => !filteredItems.some((it) => it.boqItemId === id))
        : Array.from(new Set([...prev, ...filteredItems.map((it) => it.boqItemId)]))
    );

  // ── Edit PR (add PQTO items to an existing PR) ─────────────────────────────
  const openEditPr = (prId: string) => {
    if (!prId) {
      notify('err', 'Select a PR to edit first.');
      return;
    }
    setEditingPrId(prId);
  };

  const handleSavePr = (items: PrLineItem[], addedCount: number) => {
    if (!editingPr || !setPrs) return;
    const nextStatus: PrRecord['status'] = editingPr.status === 'Rejected' ? 'Draft' : editingPr.status;
    setPrs((prev) =>
      prev.map((p) =>
        p.id === editingPr.id
          ? { ...p, items, status: nextStatus, requiresBoqApproval: items.some((i) => i.isNewItem) }
          : p
      )
    );
    onAddLog?.(
      'PR',
      editingPr.prNo,
      'Edited from PQTO',
      `${addedCount} item(s) added from ${activePqto?.pqtoNo}; ${items.length} line(s) total.${
        nextStatus !== editingPr.status ? ' Status returned to Draft.' : ''
      }`
    );
    notify('ok', `${editingPr.prNo} updated — ${addedCount} item(s) added, ${items.length} line(s) total.`);
    setEditingPrId(null);
    setSelectedLines([]);
  };

  // ── Batch extract & re-upload ─────────────────────────────────────────────
  const handleExtract = () => {
    if (!activePqto) return;
    exportRowsToExcel(
      `${activePqto.pqtoNo}_batch_extract.xlsx`,
      activePqto.pqtoNo,
      PQTO_EXTRACT_HEADERS,
      buildPqtoExtractRows(activePqto)
    );
    onAddLog?.('PQTO', activePqto.pqtoNo, 'Batch Extract', `Extracted ${activePqto.items.length} line(s) to Excel.`);
  };

  const handleReupload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePqto) return;
    try {
      const { rows } = await parseSpreadsheetFile(file);
      if (rows.length === 0) {
        notify('err', 'The file has no data rows.');
        return;
      }
      setUploadPreview({ fileName: file.name, preview: previewPqtoUpload(activePqto, rows) });
    } catch {
      notify('err', 'Could not read file. Please upload the .xlsx / .csv batch extract.');
    }
  };

  const handleApplyUpload = () => {
    if (!uploadPreview || !activePqto) return;
    const { preview, fileName } = uploadPreview;
    setPqtos((prev) => prev.map((p) => (p.id === activePqto.id ? applyPqtoUpload(p, preview) : p)));
    onAddLog?.(
      'PQTO',
      activePqto.pqtoNo,
      'Batch Re-upload',
      `${fileName}: ${preview.updated.length} updated, ${preview.added.length} added, ${preview.errors.length} skipped.`
    );
    notify('ok', `${activePqto.pqtoNo} updated — ${preview.updated.length} changed, ${preview.added.length} added.`);
    setUploadPreview(null);
  };

  const th = (key: string, label: React.ReactNode, extra = '') => (
    <th className={`relative px-2.5 py-1.5 font-semibold border-r border-[#d5dbe2] ${extra}`}>
      <div className="truncate">{label}</div>
      <ColumnResizer onMouseDown={cols.startResize(key)} />
    </th>
  );

  return (
    <div className="space-y-3">
      {toast && (
        <div
          className={`px-3 py-1.5 rounded-[2px] text-xs font-medium flex items-center gap-2 border ${
            toast.kind === 'ok'
              ? 'bg-[#e6f4ea] border-[#a8dab5] text-[#137333]'
              : 'bg-[#fce8e6] border-[#f6aea9] text-[#c5221f]'
          }`}
        >
          {toast.kind === 'ok' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
          {toast.msg}
        </div>
      )}

      <div className="bg-white border border-[#cfd5dc] rounded-[2px]">
        <div className="px-3 py-2 bg-[#f4f6f8] border-b border-[#cfd5dc] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#1f2328]">
              PQTO — Project Quantity Take-Off
            </span>
            {activePqto && <StatusBadge status={activePqto.status} />}
          </div>
          {activePqto && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAddItem((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#e7f1ff] hover:bg-[#d0e6ff] text-[#004a99] text-xs font-semibold rounded-[2px] border border-[#90c2ff] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
              <button
                onClick={handleExtract}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] text-xs font-semibold rounded-[2px] border border-[#b9c0c8] cursor-pointer"
                title="Download all PQTO lines to Excel for batch editing"
              >
                <Download className="w-3.5 h-3.5 text-[#137333]" /> Batch Extract (Excel)
              </button>
              <label
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] text-xs font-semibold rounded-[2px] border border-[#b9c0c8] cursor-pointer"
                title="Upload the edited batch extract — you will see a preview before anything changes"
              >
                <Upload className="w-3.5 h-3.5 text-[#137333]" /> Re-upload Edited
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleReupload} className="hidden" />
              </label>
              <button
                onClick={() => onNavigateToPr(activePqto.pqtoNo)}
                className="inline-flex items-center gap-1 px-3 py-1 bg-[#0072ed] hover:bg-[#005ec4] text-white text-xs font-semibold rounded-[2px] cursor-pointer"
              >
                Create PR ({activePqto.pqtoNo}) <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Filter / Lookup Header */}
        <div className="px-3 py-2 bg-[#fafbfd] border-b border-[#cfd5dc] flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#495057]">PQTO Doc:</span>
            <select
              value={activePqto?.id || ''}
              onChange={(e) => {
                setSelectedPqtoId(e.target.value);
                setSelectedLines([]);
                setTargetPrId('');
              }}
              className="h-7 text-xs border border-[#b9c0c8] rounded-[2px] px-2 bg-white font-medium"
            >
              {pqtos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.pqtoNo} — {p.jobNo} ({p.items.length})
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Lookup Item Code, Description, Location, Section..."
              className="w-full h-7 pl-7 pr-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white focus:outline-none focus:border-[#0072ed]"
            />
          </div>

          <button
            onClick={cols.resetWidths}
            className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] text-[#1f2328] rounded-[2px] text-[11px] font-medium cursor-pointer"
            title="Columns are adjustable — drag a column edge in the header. Click to restore default widths."
          >
            <RotateCcw className="w-3 h-3" /> Reset Columns
          </button>

          <div className="ml-auto flex items-center gap-1 text-[11px] text-[#005ec4] font-semibold">
            <Link2 className="w-3.5 h-3.5" />
            <span>PR Lookup Active</span>
          </div>
        </div>

        {/* Add Item to PQTO Form */}
        {showAddItem && activePqto && (
          <form
            onSubmit={handleAddPqtoItem}
            className="px-3 py-2.5 bg-[#f4f8ff] border-b border-[#cfd5dc] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2"
          >
            <div className="lg:col-span-2">
              <LiveTypeAhead
                value={selectedMasterId}
                onChange={(val) => {
                  setSelectedMasterId(val);
                  const found = activeMasterItems.find(
                    (m) => m.id === val || m.itemCode.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (found) {
                    setNewCode(found.itemCode);
                    setNewDesc(found.description);
                    setNewUom(found.uom || 'PC/s');
                  } else if (val.trim()) {
                    setNewCode(val.trim().toUpperCase());
                  }
                }}
                onSelectOption={(opt) => {
                  const found = activeMasterItems.find((m) => m.id === opt.value);
                  if (found) {
                    setSelectedMasterId(`${found.itemCode} — ${found.description}`);
                    setNewCode(found.itemCode);
                    setNewDesc(found.description);
                    setNewUom(found.uom || 'PC/s');
                  }
                }}
                allowManual
                placeholder="Type item code or description..."
                emptyMessage="No Item Master match — enter description to add custom"
                options={activeMasterItems.map(
                  (m): TypeAheadOption => ({
                    value: m.id,
                    label: `${m.itemCode} — ${m.description}`,
                    sublabel: `UOM: ${m.uom}${m.category ? ` · ${m.category}` : ''}`,
                    category: m.category || 'Item Master',
                    keywords: [m.itemCode, m.description, m.uom, m.brand || ''],
                  })
                )}
                inputClassName="h-7 text-xs bg-white"
              />
            </div>
            <input
              required
              placeholder="Description (auto-filled or custom)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
            />
            <input
              type="number"
              min={0}
              placeholder="PQTO Qty"
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white text-right"
            />
            <input
              placeholder="Location"
              value={newLoc}
              onChange={(e) => setNewLoc(e.target.value)}
              className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
            />
            <div className="flex gap-1.5 lg:col-span-2">
              <input
                placeholder="Section (opt)"
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
                className="flex-1 min-w-0 h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <button
                type="submit"
                className="px-2.5 h-7 bg-[#137333] text-white text-xs font-semibold rounded-[2px] cursor-pointer"
              >
                Add
              </button>
            </div>
          </form>
        )}

        {/* Edit PR bar */}
        {setPrs && activePqto && (
          <div className="px-3 py-2 bg-[#f4f8ff] border-b border-[#cfd5dc] flex flex-wrap items-center gap-2 text-[11px]">
            <FilePen className="w-3.5 h-3.5 text-[#004a99]" />
            <span className="font-semibold text-[#004a99]">Edit PR / add items:</span>
            <select
              value={targetPrId}
              onChange={(e) => setTargetPrId(e.target.value)}
              className="h-7 text-xs border border-[#b9c0c8] rounded-[2px] px-2 bg-white font-medium min-w-[220px]"
            >
              <option value="">
                {editablePrs.length
                  ? 'Select PR (Draft / Pending / Rejected)…'
                  : `No Draft/Pending/Rejected PR on ${activePqto.pqtoNo} yet — create a PR first`}
              </option>
              {editablePrs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.prNo} — {p.status} ({p.items.length} lines)
                </option>
              ))}
            </select>
            <button
              disabled={!targetPrId}
              onClick={() => openEditPr(targetPrId)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0072ed] hover:bg-[#005ec4] disabled:bg-[#9fb7d6] text-white font-semibold rounded-[2px] cursor-pointer disabled:cursor-not-allowed"
            >
              {selectedLines.length > 0 ? `Add ${selectedLines.length} Selected to PR` : 'Edit PR'}
            </button>
            {onCreatePrFromPqto && (
              <button
                type="button"
                disabled={selectedPqtoItems.length === 0}
                onClick={() => {
                  onCreatePrFromPqto(activePqto, selectedPqtoItems);
                  setSelectedLines([]);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#137333] hover:bg-[#0f5c29] disabled:bg-[#a3c2ad] text-white font-semibold rounded-[2px] cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-3 h-3" /> New PR from Selected ({selectedPqtoItems.length})
              </button>
            )}
            <span className="text-[#5c646d]">
              Tick lines below, choose a PR, then add — or open the PR to edit lines directly.
            </span>
          </div>
        )}

        {/* Per-item Process Status Summary Strip */}
        {activePqto && filteredItems.length > 0 && (
          <div className="px-3 py-1.5 bg-[#fafbfd] border-b border-[#cfd5dc] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#1f2328]">Item Status:</span>
              <span className="px-1.5 py-0.5 rounded-[2px] border bg-[#e6f4ea] text-[#137333] border-[#a8dab5] font-semibold">
                {statusCounts.done} Approved / Done
              </span>
              <span className="px-1.5 py-0.5 rounded-[2px] border bg-[#e7f1ff] text-[#004a99] border-[#90c2ff] font-semibold">
                {statusCounts.pending} In PR (Draft/Pending)
              </span>
              {statusCounts.rejected > 0 && (
                <span className="px-1.5 py-0.5 rounded-[2px] border bg-[#fce8e6] text-[#c5221f] border-[#f5c2c0] font-semibold">
                  {statusCounts.rejected} Not Approved (Rejected)
                </span>
              )}
              {statusCounts.none > 0 && (
                <span className="px-1.5 py-0.5 rounded-[2px] border bg-[#fff4e5] text-[#8a4b00] border-[#f5c27a] font-semibold">
                  {statusCounts.none} Left Behind (No PR)
                </span>
              )}
            </div>
            {needsActionLines.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedLines(needsActionLines.map((it) => it.boqItemId))}
                className="px-2 py-0.5 bg-[#fff4e5] hover:bg-[#ffe8c7] text-[#8a4b00] border border-[#f5c27a] rounded-[2px] font-semibold cursor-pointer"
              >
                Select Left-Behind / Rejected ({needsActionLines.length})
              </button>
            )}
          </div>
        )}

        {/* Data Grid */}
        <div className="overflow-x-auto">
          <table
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: cols.totalWidth(PQTO_COL_KEYS) }}
          >
            <colgroup>{cols.colEls(PQTO_COL_KEYS)}</colgroup>
            <thead>
              <tr className="bg-[#eef2f6] border-b border-[#cfd5dc] text-[#2d3339]">
                <th className="px-2 py-1.5 border-r border-[#d5dbe2] text-center">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    className="accent-[#0072ed]"
                    title="Select all visible lines"
                  />
                </th>
                {th('code', 'Item Code')}
                {th('desc', 'Description')}
                {th('loc', 'Assigned Location')}
                {th('boq', 'BOQ Qty')}
                {th('uom', 'PQTO UOM', 'bg-[#e7f1ff] text-[#004a99]')}
                {th('qty', 'PQTO Qty', 'bg-[#e7f1ff] text-[#004a99] text-right')}
                {th('ordered', 'PR Ordered', 'text-right')}
                {th('rem', 'Remaining', 'text-right')}
                <th className="px-2.5 py-1.5 font-semibold">PR / Process Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d5dbe2]">
              {filteredItems.map((it, idx) => {
                const remaining = Math.max(0, it.pqtoQty - it.prOrderedQty);
                const showSection = Boolean(it.section) && it.section !== filteredItems[idx - 1]?.section;
                const checked = selectedLines.includes(it.boqItemId);
                return (
                  <React.Fragment key={it.boqItemId}>
                    {showSection && (
                      <tr className="bg-[#fff4e5] border-t-2 border-[#f5c27a]">
                        <td colSpan={PQTO_COL_KEYS.length} className="px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide text-[#8a4b00]">
                          <span className="inline-flex items-center gap-1.5">
                            <Heading className="w-3.5 h-3.5 text-[#b26a00]" /> {it.section}
                          </span>
                        </td>
                      </tr>
                    )}
                    <tr className={checked ? 'bg-[#e7f1ff]' : idx % 2 === 1 ? 'bg-[#fafbfd]' : 'bg-white'}>
                      <td className="px-2 py-1.5 border-r border-[#e5e8ec] text-center align-top">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLine(it.boqItemId)}
                          className="accent-[#0072ed]"
                        />
                      </td>
                      <td className="px-2.5 py-1.5 font-mono border-r border-[#e5e8ec] align-top truncate">
                        <ItemLink code={it.itemCode} className="font-semibold" />
                      </td>
                      <td className="px-2.5 py-1.5 border-r border-[#e5e8ec] align-top whitespace-normal break-words">
                        {it.description}
                      </td>
                      <td className="px-2.5 py-1.5 text-[#495057] border-r border-[#e5e8ec] align-top whitespace-normal break-words">
                        {it.assignedLocation}
                      </td>
                      <td className="px-2.5 py-1.5 text-[#5c646d] border-r border-[#e5e8ec] align-top">
                        {it.boqQty} {it.boqUom}
                      </td>
                      <td className="px-2.5 py-1.5 bg-[#f4f8ff] font-medium text-[#004a99] border-r border-[#e5e8ec] align-top">
                        {it.pqtoUom}
                      </td>
                      <td className="p-0 excel-cell bg-[#f4f8ff] text-right border-r border-[#e5e8ec] align-top">
                        <input
                          type="number"
                          value={it.pqtoQty}
                          onChange={(e) => handleQtyChange(it.boqItemId, Number(e.target.value))}
                          className="w-full block text-right bg-transparent px-2.5 py-1.5 font-semibold text-[#004a99] focus:outline-none"
                        />
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-[#495057] border-r border-[#e5e8ec] align-top">
                        {it.prOrderedQty}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-bold border-r border-[#e5e8ec] align-top">
                        <span className={remaining > 0 ? 'text-[#137333]' : 'text-[#9aa0a6]'}>
                          {remaining} {it.pqtoUom}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 align-top">
                        {(() => {
                          const st = getLinePrStatus(it);
                          return (
                            <span className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded-[2px] border whitespace-nowrap ${st.badgeClass}`}>
                              {st.label}
                            </span>
                          );
                        })()}
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editingPr && activePqto && (
        <PqtoEditPrModal
          pr={editingPr}
          pqto={activePqto}
          preselected={activePqto.items.filter((it) => selectedLines.includes(it.boqItemId))}
          itemMaster={itemMaster}
          blockExceedPqto={blockExceedPqto}
          onSave={handleSavePr}
          onClose={() => setEditingPrId(null)}
        />
      )}

      {uploadPreview && activePqto && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white border border-[#8d96a0] rounded-[2px] shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 bg-[#23262b] text-white flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide">
                Re-upload preview — {activePqto.pqtoNo} ({uploadPreview.fileName})
              </span>
              <button onClick={() => setUploadPreview(null)} className="p-1 text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: 'Lines updated', value: uploadPreview.preview.updated.length, cls: 'text-[#005ec4]' },
                  { label: 'New lines', value: uploadPreview.preview.added.length, cls: 'text-[#137333]' },
                  { label: 'Unchanged', value: uploadPreview.preview.unchangedCount, cls: 'text-[#495057]' },
                  { label: 'Skipped / errors', value: uploadPreview.preview.errors.length, cls: 'text-[#c5221f]' },
                ].map((c) => (
                  <div key={c.label} className="border border-[#cfd5dc] rounded-[2px] p-2 bg-[#fafbfd]">
                    <div className="text-[10px] uppercase font-semibold text-[#6b7280]">{c.label}</div>
                    <div className={`text-lg font-bold ${c.cls}`}>{c.value}</div>
                  </div>
                ))}
              </div>
              {uploadPreview.preview.missingCount > 0 && (
                <div className="text-[11px] text-[#5c646d]">
                  {uploadPreview.preview.missingCount} PQTO line(s) were not in the file and will be kept unchanged (re-upload never deletes lines).
                </div>
              )}
              {uploadPreview.preview.errors.length > 0 && (
                <div className="border border-[#f5c2c0] bg-[#fce8e6] rounded-[2px] p-2 space-y-0.5 text-[11px] text-[#c5221f]">
                  {uploadPreview.preview.errors.map((er) => (
                    <div key={er}>• {er}</div>
                  ))}
                </div>
              )}
              {(uploadPreview.preview.updated.length > 0 || uploadPreview.preview.added.length > 0) && (
                <table className="w-full text-left border-collapse border border-[#cfd5dc]">
                  <thead>
                    <tr className="bg-[#eef2f6]">
                      <th className="px-2 py-1 font-semibold border-r border-[#d5dbe2]">Item Code</th>
                      <th className="px-2 py-1 font-semibold border-r border-[#d5dbe2]">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e8ec]">
                    {uploadPreview.preview.updated.map((u) => (
                      <tr key={u.line.boqItemId}>
                        <td className="px-2 py-1 font-mono font-semibold border-r border-[#e5e8ec] align-top">{u.line.itemCode}</td>
                        <td className="px-2 py-1">
                          {u.changes.map((c) => (
                            <div key={c.field}>
                              <span className="text-[#6b7280]">{c.field}:</span>{' '}
                              <span className="line-through text-[#9aa0a6]">{String(c.from) || '—'}</span>{' '}
                              → <span className="font-semibold text-[#005ec4]">{String(c.to)}</span>
                            </div>
                          ))}
                        </td>
                      </tr>
                    ))}
                    {uploadPreview.preview.added.map((a) => (
                      <tr key={a.boqItemId} className="bg-[#e6f4ea]">
                        <td className="px-2 py-1 font-mono font-semibold border-r border-[#e5e8ec]">{a.itemCode}</td>
                        <td className="px-2 py-1 text-[#137333]">
                          New line — {a.description} • {a.pqtoQty} {a.pqtoUom} • {a.assignedLocation}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="px-4 py-2.5 border-t border-[#cfd5dc] bg-[#f4f6f8] flex justify-end gap-2">
              <button
                onClick={() => setUploadPreview(null)}
                className="px-3 py-1.5 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] rounded-[2px] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={uploadPreview.preview.updated.length === 0 && uploadPreview.preview.added.length === 0}
                onClick={handleApplyUpload}
                className="px-3 py-1.5 bg-[#0072ed] hover:bg-[#005ec4] disabled:bg-[#9fb7d6] text-white rounded-[2px] text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
              >
                Apply Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
