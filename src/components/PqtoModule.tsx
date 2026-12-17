import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  FilePen,
  Heading,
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
import { buildLocationOptions } from '../utils/locationOptions';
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
  onNavigateToBoq?: () => void;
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
  onNavigateToBoq,
}: PqtoModuleProps) {
  const [selectedPqtoId, setSelectedPqtoId] = useState<string>(pqtos[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'done' | 'pending' | 'rejected' | 'none'>('ALL');
  const [selectedLines, setSelectedLines] = useState<string[]>([]);
  const [targetPrId, setTargetPrId] = useState('');
  const [editingPrId, setEditingPrId] = useState<string | null>(null);
  const [uploadPreview, setUploadPreview] = useState<{ fileName: string; preview: PqtoUploadPreview } | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [showAddItem, setShowAddItem] = useState(false);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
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

  const searchFilteredItems =
    activePqto?.items.filter((it) => {
      const q = searchQuery.toLowerCase();
      return (
        it.itemCode.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.assignedLocation.toLowerCase().includes(q) ||
        (it.section || '').toLowerCase().includes(q)
      );
    }) || [];

  const getLinePrStatus = (it: PqtoRecord['items'][number]) => {
    if (!activePqto) return { kind: 'none' as const, label: 'No PR yet', badgeClass: 'bg-[#FDF6EA] text-[#8F6018] border-[#F0D9AE]' };
    const matchingPrs = prs.filter(
      (p) =>
        p.pqtoNo === activePqto.pqtoNo &&
        p.items.some((l) => l.itemCode.trim().toUpperCase() === it.itemCode.trim().toUpperCase())
    );
    if (matchingPrs.length === 0) {
      return {
        kind: 'none' as const,
        label: 'Left Behind (No PR)',
        badgeClass: 'bg-[#FDF6EA] text-[#8F6018] border-[#F0D9AE]',
      };
    }
    const prio: PrRecord['status'][] = ['Converted to PO', 'Approved', 'Pending Approval', 'Draft', 'Rejected'];
    const best =
      prio.map((st) => matchingPrs.find((p) => p.status === st)).find(Boolean) || matchingPrs[0];
    if (best.status === 'Converted to PO') {
      return { kind: 'done' as const, label: `Done · PO (${best.prNo})`, badgeClass: 'bg-success-soft text-success border-success-line' };
    }
    if (best.status === 'Approved') {
      return { kind: 'done' as const, label: `Approved (${best.prNo})`, badgeClass: 'bg-success-soft text-success border-success-line' };
    }
    if (best.status === 'Pending Approval') {
      return { kind: 'pending' as const, label: `Pending Appr (${best.prNo})`, badgeClass: 'bg-[#FDF6EA] text-[#8F6018] border-[#F0D9AE]' };
    }
    if (best.status === 'Draft') {
      return { kind: 'pending' as const, label: `Draft PR (${best.prNo})`, badgeClass: 'bg-brand-soft text-brand border-brand-line' };
    }
    return { kind: 'rejected' as const, label: `Rejected (${best.prNo})`, badgeClass: 'bg-danger-soft text-danger border-[#ECC8C8]' };
  };

  const statusCounts = searchFilteredItems.reduce(
    (acc, it) => {
      const st = getLinePrStatus(it);
      acc[st.kind] += 1;
      return acc;
    },
    { done: 0, pending: 0, rejected: 0, none: 0 }
  );

  const filteredItems =
    statusFilter === 'ALL'
      ? searchFilteredItems
      : searchFilteredItems.filter((it) => getLinePrStatus(it).kind === statusFilter);

  const allVisibleSelected = filteredItems.length > 0 && filteredItems.every((it) => selectedLines.includes(it.boqItemId));
  const selectedPqtoItems = activePqto
    ? activePqto.items.filter((it) => selectedLines.includes(it.boqItemId))
    : [];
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
    <th className={`relative px-2.5 py-1.5 font-semibold border-r border-line ${extra}`}>
      <div className="truncate">{label}</div>
      <ColumnResizer onMouseDown={cols.startResize(key)} />
    </th>
  );

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`px-4 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2 border ${
            toast.kind === 'ok'
              ? 'bg-success-soft border-success-line text-success'
              : 'bg-danger-soft border-[#ECC8C8] text-danger'
          }`}
        >
          {toast.kind === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* A. PAGE HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          {activePqto && (
            <>
              <span className="font-mono font-semibold text-ink">{activePqto.pqtoNo}</span>
              <StatusBadge status={activePqto.status} />
            </>
          )}
        </div>

        {activePqto && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowToolsMenu((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-surface-sunken text-ink text-xs font-medium rounded-lg border border-line cursor-pointer"
              >
                <span>Excel &amp; Tools</span>
                <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
              </button>
              {showToolsMenu && (
                <div className="absolute right-0 mt-1.5 w-48 bg-white border border-line rounded-lg shadow-lg z-30 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowToolsMenu(false);
                      handleExtract();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-surface-sunken text-ink cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-success" />
                    <span>Export to Excel</span>
                  </button>
                  <label className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-surface-sunken text-ink cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-success" />
                    <span>Import edited file</span>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => {
                        setShowToolsMenu(false);
                        handleReupload(e);
                      }}
                      className="hidden"
                    />
                  </label>
                  <div className="my-1 border-t border-line-soft" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowToolsMenu(false);
                      cols.resetWidths();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-surface-sunken text-ink-muted cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset column widths</span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowAddItem((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-surface-sunken text-ink text-xs font-medium rounded-lg border border-line cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-brand" /> Add item
            </button>
            <button
              type="button"
              onClick={() => onNavigateToPr(activePqto.pqtoNo)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Create purchase request
            </button>
          </div>
        )}
      </div>

      <div className="bg-white border border-line rounded-lg overflow-hidden">
        {/* B. DOCUMENT & FILTER BAR */}
        <div className="px-4 py-3 bg-surface-subtle border-b border-line flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <select
              value={activePqto?.id || ''}
              onChange={(e) => {
                setSelectedPqtoId(e.target.value);
                setSelectedLines([]);
                setTargetPrId('');
              }}
              aria-label="PQTO Document"
              className="h-8 text-xs border border-line rounded-lg px-2.5 bg-white font-semibold text-ink"
            >
              {pqtos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.pqtoNo} — {p.jobNo} ({p.items.length})
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item code, description, location..."
                className="w-full h-8 pl-8 pr-2.5 text-xs border border-line rounded-lg bg-white text-ink"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              aria-label="Filter by PR Status"
              className="h-8 text-xs border border-line rounded-lg px-2.5 bg-white text-ink"
            >
              <option value="ALL">All Statuses ({searchFilteredItems.length})</option>
              <option value="done">Approved / Done ({statusCounts.done})</option>
              <option value="pending">In PR ({statusCounts.pending})</option>
              {statusCounts.rejected > 0 && (
                <option value="rejected">Rejected ({statusCounts.rejected})</option>
              )}
              <option value="none">Left Behind ({statusCounts.none})</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            {needsActionLines.length > 0 && selectedLines.length === 0 && (
              <button
                type="button"
                onClick={() => setSelectedLines(needsActionLines.map((it) => it.boqItemId))}
                className="text-xs font-medium text-brand hover:underline cursor-pointer whitespace-nowrap"
              >
                Select not yet requested ({needsActionLines.length})
              </button>
            )}
          </div>
        </div>

        {/* Add Item to PQTO Form */}
        {showAddItem && activePqto && (
          <form
            onSubmit={handleAddPqtoItem}
            className="px-4 py-3 bg-brand-soft/60 border-b border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2"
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
                inputClassName="h-8 text-xs bg-white"
              />
            </div>
            <input
              required
              placeholder="Description (auto-filled or custom)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="h-8 px-2.5 text-xs border border-line rounded-lg bg-white"
            />
            <input
              type="number"
              min={0}
              placeholder="PQTO Qty"
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              className="h-8 px-2.5 text-xs border border-line rounded-lg bg-white text-right"
            />
            <LiveTypeAhead
              value={newLoc}
              onChange={setNewLoc}
              allowManual
              placeholder="Location..."
              options={buildLocationOptions(activePqto.items.map((i) => i.assignedLocation))}
              inputClassName="h-8 text-xs bg-white"
            />
            <div className="flex gap-1.5 lg:col-span-2">
              <input
                placeholder="Section (opt)"
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
                className="flex-1 min-w-0 h-8 px-2.5 text-xs border border-line rounded-lg bg-white"
              />
              <button
                type="submit"
                className="px-3 h-8 bg-success hover:bg-[#116948] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Add
              </button>
            </div>
          </form>
        )}

        {/* C. CONTEXTUAL SELECTION ACTIONS (Only visible when rows are selected) */}
        {activePqto && selectedLines.length > 0 && (
          <div className="px-4 py-2.5 bg-brand-soft border-b border-[#D7E2EE] flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-semibold text-brand">
                {selectedLines.length} item{selectedLines.length === 1 ? '' : 's'} selected
              </span>
              {onCreatePrFromPqto && (
                <button
                  type="button"
                  disabled={selectedPqtoItems.length === 0}
                  onClick={() => {
                    onCreatePrFromPqto(activePqto, selectedPqtoItems);
                    setSelectedLines([]);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-success hover:bg-[#116948] text-white font-semibold rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Create PR from Selected ({selectedPqtoItems.length})
                </button>
              )}
              {setPrs && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={targetPrId}
                    onChange={(e) => setTargetPrId(e.target.value)}
                    className="h-8 text-xs border border-brand-line rounded-lg px-2 bg-white font-medium text-ink"
                  >
                    <option value="">
                      {editablePrs.length
                        ? 'Add to existing PR…'
                        : 'No editable PR available'}
                    </option>
                    {editablePrs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.prNo} — {p.status} ({p.items.length} lines)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!targetPrId}
                    onClick={() => openEditPr(targetPrId)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-brand hover:bg-brand-strong disabled:opacity-50 text-white font-semibold rounded-lg cursor-pointer disabled:cursor-not-allowed"
                  >
                    <FilePen className="w-3.5 h-3.5" /> Edit PR
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedLines([])}
              className="text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              Clear Selection
            </button>
          </div>
        )}

        {/* Data Grid */}
        {!activePqto ? (
          <div className="p-10 text-center space-y-2.5 bg-white">
            <div className="text-sm font-semibold text-ink">No PQTOs created by your account yet</div>
            <p className="text-xs text-ink-muted max-w-md mx-auto">
              Create or post a Bill of Quantities (BOQ) to Material Take-Off (PQTO) first, then your take-off lines will appear here.
            </p>
            {onNavigateToBoq && (
              <button
                type="button"
                onClick={onNavigateToBoq}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand hover:bg-brand-strong text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Go to Bill of Quantities (BOQ)
              </button>
            )}
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: cols.totalWidth(PQTO_COL_KEYS) }}
          >
            <colgroup>{cols.colEls(PQTO_COL_KEYS)}</colgroup>
            <thead>
              <tr className="bg-surface-sunken border-b border-line text-ink">
                <th className="px-2 py-1.5 border-r border-line text-center">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    className="accent-brand"
                    title="Select all visible lines"
                  />
                </th>
                {th('code', 'Item Code')}
                {th('desc', 'Description')}
                {th('loc', 'Assigned Location')}
                {th('boq', 'BOQ Qty')}
                {th('uom', 'PQTO UOM', 'bg-brand-soft text-brand-strong')}
                {th('qty', 'PQTO Qty', 'bg-brand-soft text-brand-strong text-right')}
                {th('ordered', 'PR Ordered', 'text-right')}
                {th('rem', 'Remaining', 'text-right')}
                <th className="px-2.5 py-1.5 font-semibold">PR / Process Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredItems.map((it, idx) => {
                const remaining = Math.max(0, it.pqtoQty - it.prOrderedQty);
                const showSection = Boolean(it.section) && it.section !== filteredItems[idx - 1]?.section;
                const checked = selectedLines.includes(it.boqItemId);
                return (
                  <React.Fragment key={it.boqItemId}>
                    {showSection && (
                      <tr className="bg-[#fff4e5] border-t-2 border-[#f5c27a]">
                        <td colSpan={PQTO_COL_KEYS.length} className="px-2.5 py-1.5 text-xs font-bold text-[#8a4b00]">
                          <span className="inline-flex items-center gap-1.5">
                            <Heading className="w-3.5 h-3.5 text-[#b26a00]" /> {it.section}
                          </span>
                        </td>
                      </tr>
                    )}
                    <tr className={checked ? 'bg-brand-soft' : idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                      <td className="px-2 py-1.5 border-r border-line-soft text-center align-top">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLine(it.boqItemId)}
                          className="accent-brand"
                        />
                      </td>
                      <td className="px-2.5 py-1.5 font-mono border-r border-line-soft align-top truncate">
                        <ItemLink code={it.itemCode} className="font-semibold" />
                      </td>
                      <td className="px-2.5 py-1.5 border-r border-line-soft align-top whitespace-normal break-words">
                        {it.description}
                      </td>
                      <td className="px-2.5 py-1.5 text-ink-muted border-r border-line-soft align-top whitespace-normal break-words">
                        {it.assignedLocation}
                      </td>
                      <td className="px-2.5 py-1.5 text-ink-muted border-r border-line-soft align-top">
                        {it.boqQty} {it.boqUom}
                      </td>
                      <td className="px-2.5 py-1.5 bg-brand-soft font-medium text-brand-strong border-r border-line-soft align-top">
                        {it.pqtoUom}
                      </td>
                      <td className="p-0 excel-cell bg-brand-soft text-right border-r border-line-soft align-top">
                        <input
                          type="number"
                          value={it.pqtoQty}
                          onChange={(e) => handleQtyChange(it.boqItemId, Number(e.target.value))}
                          className="w-full block text-right bg-transparent px-2.5 py-1.5 font-semibold text-brand-strong focus:outline-none"
                        />
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-ink-muted border-r border-line-soft align-top">
                        {it.prOrderedQty}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-bold border-r border-line-soft align-top">
                        <span className={remaining > 0 ? 'text-success' : 'text-[#9aa0a6]'}>
                          {remaining} {it.pqtoUom}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 align-top">
                        {(() => {
                          const st = getLinePrStatus(it);
                          return (
                            <span className={`inline-block px-1.5 py-0.5 text-2xs font-semibold rounded-md border whitespace-nowrap ${st.badgeClass}`}>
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
        )}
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
          <div className="bg-white border border-ink-subtle rounded-md shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 bg-ink text-white flex items-center justify-between">
              <span className="text-xs font-bold">
                Re-upload preview — {activePqto.pqtoNo} ({uploadPreview.fileName})
              </span>
              <button onClick={() => setUploadPreview(null)} className="p-1 text-ink-subtle hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: 'Lines updated', value: uploadPreview.preview.updated.length, cls: 'text-brand-strong' },
                  { label: 'New lines', value: uploadPreview.preview.added.length, cls: 'text-success' },
                  { label: 'Unchanged', value: uploadPreview.preview.unchangedCount, cls: 'text-ink-muted' },
                  { label: 'Skipped / errors', value: uploadPreview.preview.errors.length, cls: 'text-danger' },
                ].map((c) => (
                  <div key={c.label} className="border border-line rounded-md p-2 bg-surface-subtle">
                    <div className="text-2xs font-semibold text-ink-muted">{c.label}</div>
                    <div className={`text-lg font-bold ${c.cls}`}>{c.value}</div>
                  </div>
                ))}
              </div>
              {uploadPreview.preview.missingCount > 0 && (
                <div className="text-2xs text-ink-muted">
                  {uploadPreview.preview.missingCount} PQTO line(s) were not in the file and will be kept unchanged (re-upload never deletes lines).
                </div>
              )}
              {uploadPreview.preview.errors.length > 0 && (
                <div className="border border-danger-line bg-danger-soft rounded-md p-2 space-y-0.5 text-2xs text-danger">
                  {uploadPreview.preview.errors.map((er) => (
                    <div key={er}>• {er}</div>
                  ))}
                </div>
              )}
              {(uploadPreview.preview.updated.length > 0 || uploadPreview.preview.added.length > 0) && (
                <table className="w-full text-left border-collapse border border-line">
                  <thead>
                    <tr className="bg-surface-sunken">
                      <th className="px-2 py-1 font-semibold border-r border-line">Item Code</th>
                      <th className="px-2 py-1 font-semibold border-r border-line">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {uploadPreview.preview.updated.map((u) => (
                      <tr key={u.line.boqItemId}>
                        <td className="px-2 py-1 font-mono font-semibold border-r border-line-soft align-top">{u.line.itemCode}</td>
                        <td className="px-2 py-1">
                          {u.changes.map((c) => (
                            <div key={c.field}>
                              <span className="text-ink-muted">{c.field}:</span>{' '}
                              <span className="line-through text-[#9aa0a6]">{String(c.from) || '—'}</span>{' '}
                              → <span className="font-semibold text-brand-strong">{String(c.to)}</span>
                            </div>
                          ))}
                        </td>
                      </tr>
                    ))}
                    {uploadPreview.preview.added.map((a) => (
                      <tr key={a.boqItemId} className="bg-success-soft">
                        <td className="px-2 py-1 font-mono font-semibold border-r border-line-soft">{a.itemCode}</td>
                        <td className="px-2 py-1 text-success">
                          New line — {a.description} • {a.pqtoQty} {a.pqtoUom} • {a.assignedLocation}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="px-4 py-2.5 border-t border-line bg-surface-sunken flex justify-end gap-2">
              <button
                onClick={() => setUploadPreview(null)}
                className="px-3 py-1.5 bg-white hover:bg-line-soft border border-line rounded-md text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={uploadPreview.preview.updated.length === 0 && uploadPreview.preview.added.length === 0}
                onClick={handleApplyUpload}
                className="px-3 py-1.5 bg-brand hover:bg-brand-strong disabled:bg-[#9fb7d6] text-white rounded-md text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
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
