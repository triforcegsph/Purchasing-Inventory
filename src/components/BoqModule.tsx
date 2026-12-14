import React, { useState } from 'react';
import type { UserRole } from '../types/erp';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Columns,
  Copy,
  Download,
  Heading,
  RotateCcw,
  FileText,
  Layers,
  Plus,
  Printer,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { BoqItem, ItemMasterRecord, PrRecord } from '../types/erp';
import { ITEMIZED_FITTINGS_PRESET } from '../data/seedData';
import { StatusBadge } from './SharedUI';
import { BoqPrintModal } from './BoqPrintModal';
import { parseSpreadsheetFile, pickCell } from '../utils/excelUpload';
import { exportRowsToExcel } from '../utils/exportCsv';
import {
  BOQ_SECTION_PRESETS,
  BOQ_TEMPLATE_HEADERS,
  BOQ_TEMPLATE_SAMPLE_ROWS,
  classifyUploadedBoqRow,
  computeBoqSections,
} from '../utils/boq';
import { AutoGrowTextarea, ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { LiveTypeAhead, type TypeAheadOption } from './workflow/LiveTypeAhead';

const BOQ_COL_DEFAULTS: Record<string, number> = {
  select: 36,
  line: 44,
  code: 140,
  desc: 420,
  boqUom: 80,
  boqQty: 80,
  pqtoUom: 88,
  pqtoQty: 88,
  loc: 170,
  cc: 110,
  remarks: 170,
  action: 76,
};

interface BoqModuleProps {
  items: BoqItem[];
  setItems: React.Dispatch<React.SetStateAction<BoqItem[]>>;
  boqStatus: 'Draft' | 'Posted';
  onSaveDraft: () => void;
  onPostToPqto: () => void;
  onAddLog: (module: string, docNo: string, action: string, comments: string) => void;
  activeRole?: UserRole;
  prs?: PrRecord[];
  itemMaster?: ItemMasterRecord[];
  onCreatePrFromBoq?: (selectedItems: BoqItem[], submitImmediately: boolean) => void;
  onAddItemsToPrFromBoq?: (targetPrId: string, selectedItems: BoqItem[]) => void;
  onReuploadPrExcelFromBoq?: (rows: Record<string, string>[], fallbackPrId?: string) => string;
  startedFromNewRequest?: boolean;
  onDismissNewRequestPrompt?: () => void;
}

export function BoqModule({
  items,
  setItems,
  boqStatus,
  onSaveDraft,
  onPostToPqto,
  onAddLog,
  activeRole,
  prs = [],
  itemMaster = [],
  onCreatePrFromBoq,
  onAddItemsToPrFromBoq,
  onReuploadPrExcelFromBoq,
  startedFromNewRequest,
  onDismissNewRequestPrompt,
}: BoqModuleProps) {
  const canEdit = activeRole !== 'Applicant/Requestor' && activeRole !== undefined;
  const canAddBoqItems = activeRole !== undefined;
  const [arrangementMode, setArrangementMode] = useState<'boq-order' | 'master-code'>('boq-order');
  const [showCostCenter, setShowCostCenter] = useState(true);
  const [showRemarks, setShowRemarks] = useState(true);
  const [customHeaderName, setCustomHeaderName] = useState('Assigned Location');
  const [editingHeader, setEditingHeader] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showSectionPicker, setShowSectionPicker] = useState(false);
  const [sectionName, setSectionName] = useState(BOQ_SECTION_PRESETS[1]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetPrId, setTargetPrId] = useState<string>('');
  const [masterPickerQuery, setMasterPickerQuery] = useState('');
  const [activeCellSuggest, setActiveCellSuggest] = useState<{ id: string; field: 'code' | 'desc' } | null>(null);
  const cols = useColumnWidths('boq-grid', BOQ_COL_DEFAULTS);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const hasLegacyFittings = items.some((i) => i.isLegacyFittingsRow);

  const handleReplaceFittings = () => {
    const newItems: BoqItem[] = [];
    let lineCounter = 1;
    items.forEach((item) => {
      if (item.isLegacyFittingsRow) {
        newItems.push({
          id: `boq-ref-${Date.now()}`,
          lineNo: lineCounter++,
          itemCode: 'NOTE-FIT-00',
          description: 'Refer to the itemized fittings (Itemized below)',
          boqUom: 'lot',
          boqQty: 1,
          pqtoUom: 'PC/s',
          pqtoQty: 0,
          assignedLocation: item.assignedLocation,
          costCenter: item.costCenter,
          remarks: 'Section Header / Reference',
          isWorksRelated: true,
        });
        ITEMIZED_FITTINGS_PRESET.forEach((preset, idx) => {
          newItems.push({
            ...preset,
            id: `boq-fit-${Date.now()}-${idx}`,
            lineNo: lineCounter++,
          });
        });
      } else {
        newItems.push({ ...item, lineNo: lineCounter++ });
      }
    });
    setItems(newItems);
    onAddLog('BOQ', 'BOQ-2026-001', 'Replaced Legacy Fittings', 'Replaced "Fittings of the above" with Itemized Fittings.');
    notify('Replaced "Fittings of the above" with 5 itemized fittings rows.');
  };

  const handleCopySample = () => {
    const sampleRow: BoqItem = {
      id: `boq-${Date.now()}`,
      lineNo: items.length + 1,
      itemCode: `MAT-VLV-${Math.floor(Math.random() * 90 + 10)}`,
      description: 'Gate Valve, Flanged PN16 - 100mm',
      boqUom: 'lot',
      boqQty: 1,
      pqtoUom: 'PC/s',
      pqtoQty: 4,
      assignedLocation: 'Zone A - Pump Room',
      costCenter: 'CC-MECH-01',
      remarks: 'Copied from Sample BOQ',
    };
    setItems([...items, sampleRow]);
    notify('Copied sample BOQ line item.');
  };

  const handleUploadCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const { rows } = await parseSpreadsheetFile(file);
      if (rows.length === 0) {
        notify('Spreadsheet is empty or has no data rows.');
        e.target.value = '';
        return;
      }

      const newItems: BoqItem[] = [];
      let headerCount = 0;
      rows.forEach((row, i) => {
        const rowType = pickCell(row, ['rowtype', 'type', 'linetype']);
        const itemCode = pickCell(row, ['itemcode', 'code', 'item']);
        const description = pickCell(row, ['description', 'longdescription', 'desc', 'itemdescription', 'shortheading']);
        const boqUomRaw = pickCell(row, ['boquom', 'boqunit', 'uom', 'baseitemunit']);
        const boqQtyRaw = pickCell(row, ['boqqty', 'boqquantity', 'qty']);
        const pqtoQtyRaw = pickCell(row, ['pqtoqty', 'pqtoquantity']);
        const kind = classifyUploadedBoqRow({
          rowType,
          itemCode,
          description,
          boqQty: boqQtyRaw,
          boqUom: boqUomRaw,
          pqtoQty: pqtoQtyRaw,
        });
        if (kind === 'skip') return;
        const base = {
          id: `boq-xl-${Date.now()}-${i}`,
          lineNo: items.length + newItems.length + 1,
        };
        if (kind === 'header') {
          headerCount++;
          newItems.push({
            ...base,
            itemCode: '',
            description: description.toUpperCase(),
            boqUom: '',
            boqQty: 0,
            pqtoUom: '',
            pqtoQty: 0,
            assignedLocation: '',
            isSectionHeader: true,
          });
          return;
        }
        if (kind === 'spacer') {
          newItems.push({
            ...base,
            itemCode: '',
            description: '',
            boqUom: '',
            boqQty: 0,
            pqtoUom: '',
            pqtoQty: 0,
            assignedLocation: '',
            isBlankRow: true,
          });
          return;
        }

        const boqUom = boqUomRaw || 'PC/s';
        const boqQty = Number(boqQtyRaw) || 1;
        const pqtoUomRaw = pickCell(row, ['pqtouom', 'pqtounit', 'pquom', 'unitofpurchase', 'baseitemunit', 'uom']);
        const pqtoUom = pqtoUomRaw || 'PC/s';
        const pqtoQty = kind === 'works' ? 0 : Number(pqtoQtyRaw) || boqQty;
        const assignedLocation = pickCell(row, ['assignedlocation', 'defaultlocationid', 'location', 'zone', 'area']);
        const costCenter = pickCell(row, ['costcenter', 'cost', 'cc', 'commoditycode']);
        const remarks = pickCell(row, ['remarks', 'notes', 'note', 'lookupcode']);

        newItems.push({
          ...base,
          itemCode,
          description,
          boqUom,
          boqQty,
          pqtoUom,
          pqtoQty,
          assignedLocation,
          ...(costCenter ? { costCenter } : {}),
          ...(remarks ? { remarks } : {}),
          ...(kind === 'works' ? { isWorksRelated: true } : {}),
        });
      });

      if (newItems.length === 0) {
        notify('No valid item rows found. Check that Item Code / Description columns are present.');
        e.target.value = '';
        return;
      }

      setItems((prev) => [...prev, ...newItems]);
      const lineCount = newItems.length - headerCount;
      onAddLog(
        'BOQ',
        'BOQ-2026-001',
        'BOQ Upload',
        `Imported ${lineCount} row(s) and ${headerCount} section header(s) from ${file.name}.`
      );
      notify(`Imported ${lineCount} row(s) and ${headerCount} section header(s) from "${file.name}".`);
    } catch {
      notify('Could not read file. Please upload a valid .xlsx, .xls, or .csv file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddMaterialRow = () => {
    setItems([
      ...items,
      {
        id: `boq-mat-${Date.now()}`,
        lineNo: items.length + 1,
        itemCode: '',
        description: '',
        boqUom: 'PC/s',
        boqQty: 1,
        pqtoUom: 'PC/s',
        pqtoQty: 1,
        assignedLocation: '',
      },
    ]);
  };

  const handleDownloadTemplate = () => {
    exportRowsToExcel('BOQ_Import_Template.xlsx', 'BOQ Template', BOQ_TEMPLATE_HEADERS, BOQ_TEMPLATE_SAMPLE_ROWS);
  };

  const makeSectionHeader = (title: string): BoqItem => ({
    id: `boq-hdr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    lineNo: 0,
    itemCode: '',
    description: title.trim().toUpperCase(),
    boqUom: '',
    boqQty: 0,
    pqtoUom: '',
    pqtoQty: 0,
    assignedLocation: '',
    isSectionHeader: true,
  });

  const renumber = (list: BoqItem[]) => list.map((it, i) => ({ ...it, lineNo: i + 1 }));

  const handleAddSectionHeader = () => {
    const title = sectionName.trim();
    if (!title) return;
    setItems((prev) => renumber([...prev, makeSectionHeader(title)]));
    onAddLog('BOQ', 'BOQ-2026-001', 'Section Header Added', title.toUpperCase());
    notify(`Added section header "${title.toUpperCase()}".`);
    setShowSectionPicker(false);
  };

  const handleInsertHeaderAbove = (id: string) => {
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.id === id);
      if (idx < 0) return prev;
      const next = [...prev];
      next.splice(idx, 0, makeSectionHeader('NEW SECTION'));
      return renumber(next);
    });
  };

  const handleAddBlankRow = () => {
    setItems([
      ...items,
      {
        id: `boq-blank-${Date.now()}`,
        lineNo: items.length + 1,
        itemCode: '',
        description: '',
        boqUom: '',
        boqQty: 0,
        pqtoUom: '',
        pqtoQty: 0,
        assignedLocation: '',
        isBlankRow: true,
      },
    ]);
  };

  const handleAddWorksRow = () => {
    setItems([
      ...items,
      {
        id: `boq-works-${Date.now()}`,
        lineNo: items.length + 1,
        itemCode: `MAT-WRK-${items.length + 1}`,
        description: 'BOQ Works-related matters: Testing & Commissioning',
        boqUom: 'lot',
        boqQty: 1,
        pqtoUom: 'lot',
        pqtoQty: 0,
        assignedLocation: 'Site-Wide',
        costCenter: 'CC-GEN-00',
        remarks: 'No transaction processed',
        isWorksRelated: true,
      },
    ]);
  };

  const updateItem = (id: string, patch: Partial<BoqItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  // "Sort by Item Code" sorts inside each section so section headers stay on top of their items.
  const displayedItems = (() => {
    if (arrangementMode === 'boq-order') return items;
    const out: BoqItem[] = [];
    let bucket: BoqItem[] = [];
    const flush = () => {
      out.push(...bucket.sort((a, b) => (a.itemCode || 'ZZZ').localeCompare(b.itemCode || 'ZZZ')));
      bucket = [];
    };
    for (const it of items) {
      if (it.isSectionHeader) {
        flush();
        out.push(it);
      } else {
        bucket.push(it);
      }
    }
    flush();
    return out;
  })();
  const sectionOf = computeBoqSections(items);

  const colKeys = [
    'select',
    'line',
    'code',
    'desc',
    'boqUom',
    'boqQty',
    'pqtoUom',
    'pqtoQty',
    'loc',
    ...(showCostCenter ? ['cc'] : []),
    ...(showRemarks ? ['remarks'] : []),
    'action',
  ];
  const visibleColCount = colKeys.length;
  const selectableItems = displayedItems.filter(
    (it) => !it.isBlankRow && !it.isSectionHeader && !it.isWorksRelated && !it.isLegacyFittingsRow && it.itemCode.trim() !== ''
  );
  const selectedItems = selectableItems.filter((it) => selectedIds.includes(it.id));
  const allSelectableChecked =
    selectableItems.length > 0 && selectableItems.every((it) => selectedIds.includes(it.id));
  const editablePrs = prs.filter((p) => p.status === 'Draft' || p.status === 'Pending Approval' || p.status === 'Rejected');
  const activeTargetPr = editablePrs.find((p) => p.id === targetPrId) || editablePrs[0];

  const handleToggleSelectAll = () => {
    if (allSelectableChecked) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableItems.map((it) => it.id));
    }
  };

  const handleToggleRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleExtractPrExcel = () => {
    const sourceItems = selectedItems.length > 0 ? selectedItems : selectableItems;
    const prNo = activeTargetPr?.prNo || '';
    const refDocNo = activeTargetPr?.refDocNo || '';
    const headers = [
      'PR No.',
      'Ref Doc No.',
      'Item Code',
      'Description',
      'BOQ UOM',
      'Requested Qty',
      'Assigned Location',
      'Cost Center',
      'Remarks',
    ];
    const rows = sourceItems.map((it) => [
      prNo,
      refDocNo,
      it.itemCode,
      it.description,
      it.pqtoUom || it.boqUom || 'PC/s',
      it.pqtoQty > 0 ? it.pqtoQty : it.boqQty,
      it.assignedLocation || 'Site Central Laydown Yard',
      it.costCenter || '',
      it.remarks || '',
    ]);
    const fileLabel = prNo ? `${prNo}-boq-extract.xlsx` : 'boq-pr-extract.xlsx';
    exportRowsToExcel(fileLabel, 'PR Items', headers, rows);
    notify(
      prNo
        ? `Extracted ${rows.length} item(s) to ${fileLabel} with PR Ref ${prNo} (${refDocNo}).`
        : `Extracted ${rows.length} BOQ item(s) to ${fileLabel}. Fill PR No./Ref Doc No. or select a PR when re-uploading.`
    );
  };

  const handleReuploadPrExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onReuploadPrExcelFromBoq) return;
    try {
      const { rows } = await parseSpreadsheetFile(file);
      if (rows.length === 0) {
        notify('Uploaded Excel file is empty.');
        e.target.value = '';
        return;
      }
      const msg = onReuploadPrExcelFromBoq(rows, activeTargetPr?.id);
      notify(msg);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to parse PR Excel file.');
    }
    e.target.value = '';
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
        <div className="bg-[#e6f4ea] border border-[#a8dab5] text-[#137333] px-3 py-1.5 rounded-[2px] text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {toast}
        </div>
      )}

      {startedFromNewRequest && (
        <div className="bg-[#e7f1ff] border border-[#90c2ff] text-[#004a99] px-3 py-2 rounded-[2px] text-xs flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-bold">New Request (BOQ → PQTO → PR):</span> Add or review BOQ items below, then click <span className="font-semibold">Post to PQTO</span> to proceed to PQTO and create/add to a PR.
          </div>
          {onDismissNewRequestPrompt && (
            <button
              type="button"
              onClick={onDismissNewRequestPrompt}
              className="px-2 py-0.5 text-[11px] font-semibold bg-white border border-[#90c2ff] rounded-[2px] cursor-pointer hover:bg-[#f0f7ff]"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* BOQ -> PR Direct Request & Excel Re-upload Bar */}
      {(onCreatePrFromBoq || onAddItemsToPrFromBoq || onReuploadPrExcelFromBoq) && (
        <div className="bg-[#f8fafc] border border-[#cfd5dc] rounded-[2px] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase text-[#1f2328] mr-1">
              <ClipboardList className="w-3.5 h-3.5 text-[#0072ed]" />
              BOQ → PR Request ({selectedItems.length} selected)
            </span>
            {onCreatePrFromBoq && (
              <>
                <button
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={() => {
                    onCreatePrFromBoq(selectedItems, false);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#eef0f3] disabled:opacity-45 text-[#1f2328] border border-[#b9c0c8] text-[11px] font-semibold rounded-[2px] cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3 h-3 text-[#0072ed]" /> New Draft PR
                </button>
                <button
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={() => {
                    onCreatePrFromBoq(selectedItems, true);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0072ed] hover:bg-[#005ec4] disabled:opacity-45 text-white text-[11px] font-semibold rounded-[2px] cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowRight className="w-3 h-3" /> Submit New PR
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {editablePrs.length > 0 && onAddItemsToPrFromBoq && (
              <>
                <select
                  value={activeTargetPr?.id || ''}
                  onChange={(e) => setTargetPrId(e.target.value)}
                  className="h-7 px-2 text-[11px] border border-[#b9c0c8] rounded-[2px] bg-white max-w-[210px]"
                  title="Target PR for adding items or Excel extract/re-upload"
                >
                  {editablePrs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.prNo} ({p.refDocNo}) — {p.status}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={selectedItems.length === 0 || !activeTargetPr}
                  onClick={() => {
                    if (!activeTargetPr) return;
                    onAddItemsToPrFromBoq(activeTargetPr.id, selectedItems);
                    notify(`Added ${selectedItems.length} BOQ item(s) to ${activeTargetPr.prNo} (${activeTargetPr.refDocNo}).`);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#e7f1ff] hover:bg-[#d0e6ff] disabled:opacity-45 text-[#004a99] border border-[#90c2ff] text-[11px] font-semibold rounded-[2px] cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-3 h-3" /> Add to Same PR
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleExtractPrExcel}
              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] text-[#137333] border border-[#b9c0c8] text-[11px] font-semibold rounded-[2px] cursor-pointer"
              title="Extract BOQ items (with PR No. & Ref Doc No.) to Excel"
            >
              <Download className="w-3 h-3" /> Extract PR Excel
            </button>

            {onReuploadPrExcelFromBoq && (
              <label
                className="inline-flex items-center gap-1 px-2 py-1 bg-[#137333] hover:bg-[#0f5c29] text-white text-[11px] font-semibold rounded-[2px] cursor-pointer"
                title="Re-upload edited Excel using the same PR No. / Ref Doc No."
              >
                <Upload className="w-3 h-3" /> Re-upload PR Excel
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleReuploadPrExcel} className="hidden" />
              </label>
            )}
          </div>
        </div>
      )}

      {/* SunSystems Form Container */}
      <div className="bg-white border border-[#cfd5dc] rounded-[2px]">
        {/* Form Title & Primary Action Bar */}
        <div className="px-3 py-2 bg-[#f4f6f8] border-b border-[#cfd5dc] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#1f2328]">
              BOQ — Bill of Quantities & Master File
            </span>
            <StatusBadge status={boqStatus} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setShowPrintModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#eef0f3] text-[#005ec4] text-xs font-semibold rounded-[2px] border border-[#b9c0c8] cursor-pointer"
              title="Optional PDF Printable Report for BOQ"
            >
              <Printer className="w-3.5 h-3.5" /> Print BOQ (PDF)
            </button>
            {(canEdit || canAddBoqItems) && (
              <>
                {canEdit && (
                  <button
                    onClick={onSaveDraft}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] text-xs font-semibold rounded-[2px] border border-[#b9c0c8] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[#5c646d]" /> Save as Draft
                  </button>
                )}
                <button
                  onClick={onPostToPqto}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-[#0072ed] hover:bg-[#005ec4] text-white text-xs font-semibold rounded-[2px] cursor-pointer"
                >
                  Post to PQTO <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Secondary Toolbar */}
        <div className="px-3 py-2 bg-[#fafbfd] border-b border-[#cfd5dc] flex flex-wrap items-center gap-1.5">
          {canAddBoqItems && itemMaster.length > 0 && (
            <div className="w-64">
              <LiveTypeAhead
                value={masterPickerQuery}
                onChange={setMasterPickerQuery}
                placeholder="Type item code/desc to add..."
                emptyMessage="No matching Item Master SKU"
                options={itemMaster
                  .filter((m) => m.status === 'Active')
                  .map(
                    (m): TypeAheadOption => ({
                      value: m.id,
                      label: `${m.itemCode} — ${m.description}`,
                      sublabel: `UOM: ${m.uom}${m.category ? ` · ${m.category}` : ''}`,
                      category: m.category || 'Item Master',
                      keywords: [m.itemCode, m.description, m.uom, m.brand || ''],
                    })
                  )}
                onSelectOption={(opt) => {
                  const picked = itemMaster.find((m) => m.id === opt.value);
                  if (!picked) return;
                  setItems((prev) => [
                    ...prev,
                    {
                      id: `boq-itm-${Date.now()}`,
                      lineNo: prev.length + 1,
                      itemCode: picked.itemCode,
                      description: picked.description,
                      boqUom: picked.uom || 'PC/s',
                      boqQty: 1,
                      pqtoUom: picked.uom || 'PC/s',
                      pqtoQty: 1,
                      assignedLocation: 'Site Central Laydown Yard',
                      costCenter: 'CC-MECH-01',
                      remarks: 'Selected from Item Master',
                    },
                  ]);
                  onAddLog('BOQ', 'BOQ-2026-001', 'Item Added from Item Master', `${picked.itemCode} — ${picked.description}`);
                  notify(`Added ${picked.itemCode} from Item Master to BOQ.`);
                  setMasterPickerQuery('');
                }}
                inputClassName="h-7 text-[11px] bg-[#e7f1ff] border-[#b3d1ff] text-[#004a99] placeholder:text-[#4b7bb5]"
              />
            </div>
          )}
          {!canEdit && canAddBoqItems && (
            <button
              onClick={handleAddMaterialRow}
              className="inline-flex items-center gap-1 px-2 py-1 bg-[#e7f1ff] hover:bg-[#d0e6ff] text-[#004a99] border border-[#b3d1ff] rounded-[2px] text-[11px] font-semibold cursor-pointer"
              title="Add a new material item to BOQ"
            >
              <FileText className="w-3 h-3" /> Add Material Item
            </button>
          )}
          {canEdit && (
            <>
              <button
                onClick={handleCopySample}
                className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] border border-[#b9c0c8] rounded-[2px] text-[11px] font-medium cursor-pointer"
              >
                <Copy className="w-3 h-3 text-[#0072ed]" /> Insert Sample Item
              </button>

              <label className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] border border-[#b9c0c8] rounded-[2px] text-[11px] font-medium cursor-pointer">
                <Upload className="w-3 h-3 text-[#137333]" /> Upload Excel / CSV
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleUploadCsv} className="hidden" />
              </label>

              <button
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] border border-[#b9c0c8] rounded-[2px] text-[11px] font-medium cursor-pointer"
                title="Download the BOQ Excel template (supports HEADER rows such as PLUMBING WORKS)"
              >
                <Download className="w-3 h-3 text-[#137333]" /> Download Excel Template
              </button>

              <button
                onClick={handleAddMaterialRow}
                className="inline-flex items-center gap-1 px-2 py-1 bg-[#e7f1ff] hover:bg-[#d0e6ff] text-[#004a99] border border-[#b3d1ff] rounded-[2px] text-[11px] font-semibold cursor-pointer"
                title="Add a blank material row to fill in manually"
              >
                <FileText className="w-3 h-3" /> Add Material Item
              </button>

              <div className="relative">
                <button
                  onClick={() => setShowSectionPicker((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 bg-[#fff4e5] hover:bg-[#ffe8c7] text-[#8a4b00] border border-[#f5c27a] rounded-[2px] text-[11px] font-semibold cursor-pointer"
                  title="Add a section header row (e.g. PLUMBING WORKS) to group the items below it"
                >
                  <Heading className="w-3 h-3" /> Add Section Header
                </button>
                {showSectionPicker && (
                  <div className="absolute left-0 top-full mt-1 z-30 w-72 bg-white border border-[#b9c0c8] rounded-[2px] shadow-lg p-2 space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#495057]">Section header (follows BOQ template)</div>
                    <input
                      list="boq-section-presets"
                      value={sectionName}
                      onChange={(e) => setSectionName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddSectionHeader()}
                      autoFocus
                      placeholder="e.g. PLUMBING WORKS"
                      className="w-full h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] uppercase"
                    />
                    <datalist id="boq-section-presets">
                      {BOQ_SECTION_PRESETS.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                    <div className="flex flex-wrap gap-1">
                      {BOQ_SECTION_PRESETS.slice(1, 7).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setSectionName(p)}
                          className="px-1.5 py-0.5 text-[10px] bg-[#f4f6f8] hover:bg-[#e5e8ec] border border-[#d5dbe2] rounded-[2px] cursor-pointer"
                        >
                          {p.replace(' WORKS', '')}
                        </button>
                      ))}
                    </div>
                    <div className="flex justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowSectionPicker(false)}
                        className="px-2 py-1 text-[11px] bg-white border border-[#b9c0c8] rounded-[2px] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddSectionHeader}
                        className="px-2 py-1 text-[11px] font-semibold bg-[#0072ed] hover:bg-[#005ec4] text-white rounded-[2px] cursor-pointer"
                      >
                        Add Header
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {hasLegacyFittings && (
            <button
              onClick={handleReplaceFittings}
              className="inline-flex items-center gap-1 px-2 py-1 bg-[#fff8e1] hover:bg-[#ffecb3] text-[#8d6e00] border border-[#ffe082] rounded-[2px] text-[11px] font-semibold cursor-pointer"
            >
              <Layers className="w-3 h-3" /> Replace "Fittings of the above"
            </button>
          )}

          <button
            onClick={handleAddBlankRow}
            className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] border border-[#b9c0c8] rounded-[2px] text-[11px] font-medium cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Spacer Row
          </button>

          <button
            onClick={handleAddWorksRow}
            className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] border border-[#b9c0c8] rounded-[2px] text-[11px] font-medium cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Non-Transactional Item
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <div className="flex items-center border border-[#b9c0c8] rounded-[2px] overflow-hidden text-[11px]">
              <button
                onClick={() => setArrangementMode('boq-order')}
                className={`px-2 py-1 font-medium cursor-pointer ${
                  arrangementMode === 'boq-order' ? 'bg-[#0072ed] text-white' : 'bg-white text-[#1f2328]'
                }`}
              >
                BOQ Order
              </button>
              <button
                onClick={() => setArrangementMode('master-code')}
                className={`px-2 py-1 font-medium border-l border-[#b9c0c8] cursor-pointer ${
                  arrangementMode === 'master-code' ? 'bg-[#0072ed] text-white' : 'bg-white text-[#1f2328]'
                }`}
              >
                Sort by Item Code
              </button>
            </div>

            <button
              onClick={() => setShowCostCenter((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] text-[#1f2328] rounded-[2px] text-[11px] font-medium cursor-pointer"
            >
              <Columns className="w-3 h-3" /> {showCostCenter ? 'Hide' : 'Show'} Cost Center
            </button>
            <button
              onClick={() => setShowRemarks((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] text-[#1f2328] rounded-[2px] text-[11px] font-medium cursor-pointer"
            >
              <Columns className="w-3 h-3" /> {showRemarks ? 'Hide' : 'Show'} Remarks
            </button>
            <button
              onClick={cols.resetWidths}
              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] text-[#1f2328] rounded-[2px] text-[11px] font-medium cursor-pointer"
              title="Columns are adjustable — drag a column edge in the header. Click to restore default widths."
            >
              <RotateCcw className="w-3 h-3" /> Reset Columns
            </button>
          </div>
        </div>

        {/* High-Density SunSystems Grid */}
        <div className="overflow-x-auto">
          <table
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: cols.totalWidth(colKeys) }}
          >
            <colgroup>{cols.colEls(colKeys)}</colgroup>
            <thead>
              <tr className="bg-[#eef2f6] border-b border-[#cfd5dc] text-[#2d3339]">
                <th className="px-2 py-1.5 border-r border-[#d5dbe2] text-center">
                  <input
                    type="checkbox"
                    checked={allSelectableChecked}
                    onChange={handleToggleSelectAll}
                    title="Select all BOQ items for PR"
                    className="cursor-pointer"
                  />
                </th>
                {th('line', '#')}
                {th('code', 'Item Code')}
                {th('desc', 'Item Description')}
                {th('boqUom', 'BOQ UOM')}
                {th('boqQty', 'BOQ Qty', 'text-right')}
                {th('pqtoUom', 'PQTO UOM', 'bg-[#e7f1ff] text-[#004a99]')}
                {th('pqtoQty', 'PQTO Qty', 'text-right bg-[#e7f1ff] text-[#004a99]')}
                <th className="relative px-2.5 py-1.5 font-semibold border-r border-[#d5dbe2]">
                  {editingHeader ? (
                    <input
                      value={customHeaderName}
                      onChange={(e) => setCustomHeaderName(e.target.value)}
                      onBlur={() => setEditingHeader(false)}
                      onKeyDown={(e) => e.key === 'Enter' && setEditingHeader(false)}
                      autoFocus
                      className="w-full bg-white border border-[#0072ed] px-1 py-0.5 text-xs"
                    />
                  ) : (
                    <button
                      onClick={() => setEditingHeader(true)}
                      className="hover:underline text-left font-semibold cursor-pointer truncate max-w-full"
                      title="Edit header"
                    >
                      {customHeaderName} ✎
                    </button>
                  )}
                  <ColumnResizer onMouseDown={cols.startResize('loc')} />
                </th>
                {showCostCenter && th('cc', 'Cost Center')}
                {showRemarks && th('remarks', 'Remarks')}
                <th className="px-2 py-1.5 font-semibold text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d5dbe2]">
              {displayedItems.map((item, idx) => {
                if (item.isBlankRow) {
                  return (
                    <tr key={item.id} className="bg-[#f8f9fa]">
                      <td className="border-r border-[#e5e8ec]" />
                      <td className="px-2.5 py-1.5 text-[#6b7280] border-r border-[#e5e8ec]">{idx + 1}</td>
                      <td colSpan={visibleColCount - 3} className="px-2.5 py-1.5 text-[#6b7280] italic border-r border-[#e5e8ec]">
                        [Blank Line Row]
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {canEdit && (
                          <button onClick={() => removeItem(item.id)} className="text-[#6b7280] hover:text-[#d5002b] cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                }

                if (item.isSectionHeader) {
                  return (
                    <tr key={item.id} className="bg-[#fff4e5] border-t-2 border-[#f5c27a]">
                      <td className="border-r border-[#f3dcb5]" />
                      <td className="px-2.5 py-1.5 text-[#8a4b00] font-semibold border-r border-[#f3dcb5]">{idx + 1}</td>
                      <td colSpan={visibleColCount - 3} className="p-0 border-r border-[#f3dcb5]">
                        <div className="flex items-center gap-2 px-2.5">
                          <Heading className="w-3.5 h-3.5 text-[#b26a00] shrink-0" />
                          <input
                            readOnly={!canEdit}
                            value={item.description}
                            onChange={(e) => canEdit && updateItem(item.id, { description: e.target.value.toUpperCase() })}
                            placeholder="SECTION HEADER (e.g. PLUMBING WORKS)"
                            className="flex-1 py-1.5 bg-transparent text-xs font-bold uppercase tracking-wide text-[#8a4b00] focus:outline-none"
                          />
                          <span className="text-[10px] font-semibold text-[#b26a00] uppercase shrink-0">Section Header</span>
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {canEdit && (
                          <button onClick={() => removeItem(item.id)} className="text-[#6b7280] hover:text-[#d5002b] cursor-pointer" title="Remove header">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={item.id}
                    title={sectionOf[item.id] ? `Section: ${sectionOf[item.id]}` : undefined}
                    className={
                      item.isWorksRelated
                        ? 'bg-[#f4f6f8] text-[#495057]'
                        : item.isLegacyFittingsRow
                        ? 'bg-[#fffbeb]'
                        : idx % 2 === 1
                        ? 'bg-[#fafbfd]'
                        : 'bg-white'
                    }
                  >
                    <td className="px-2 py-1 border-r border-[#e5e8ec] text-center">
                      {!item.isWorksRelated && !item.isLegacyFittingsRow && item.itemCode.trim() !== '' && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => handleToggleRow(item.id)}
                          className="cursor-pointer"
                        />
                      )}
                    </td>
                    <td className="px-2.5 py-1 text-[#6b7280] border-r border-[#e5e8ec]">{idx + 1}</td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec] relative">
                      <input
                        readOnly={!canEdit}
                        value={item.itemCode}
                        onFocus={() => canEdit && !item.isWorksRelated && setActiveCellSuggest({ id: item.id, field: 'code' })}
                        onBlur={() => setTimeout(() => setActiveCellSuggest((cur) => (cur?.id === item.id && cur.field === 'code' ? null : cur)), 150)}
                        onChange={(e) => canEdit && updateItem(item.id, { itemCode: e.target.value })}
                        placeholder="Item code..."
                        className={`w-full px-2.5 py-1.5 bg-transparent font-mono text-xs focus:outline-none ${!canEdit ? 'cursor-default' : ''}`}
                      />
                      {activeCellSuggest?.id === item.id && activeCellSuggest.field === 'code' && (() => {
                        const q = item.itemCode.trim().toLowerCase();
                        const matches = itemMaster
                          .filter((m) => m.status === 'Active' && (!q || m.itemCode.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)))
                          .slice(0, 6);
                        if (matches.length === 0) return null;
                        return (
                          <div className="absolute left-0 top-full z-40 w-80 bg-white border border-[#90c2ff] shadow-lg rounded-[2px] max-h-48 overflow-y-auto">
                            {matches.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  updateItem(item.id, {
                                    itemCode: m.itemCode,
                                    description: m.description,
                                    boqUom: m.uom || 'PC/s',
                                    pqtoUom: m.uom || 'PC/s',
                                    remarks: 'Selected from Item Master',
                                  });
                                  setActiveCellSuggest(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 hover:bg-[#e7f1ff] border-b border-[#eef2f6] last:border-b-0 cursor-pointer"
                              >
                                <div className="font-mono text-[11px] font-bold text-[#0072ed]">{m.itemCode} <span className="font-normal text-[#5c646d]">({m.uom})</span></div>
                                <div className="text-[11px] text-[#1f2328] truncate">{m.description}</div>
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec] align-top relative">
                      <div
                        onFocus={() => canEdit && !item.isWorksRelated && setActiveCellSuggest({ id: item.id, field: 'desc' })}
                        onBlur={() => setTimeout(() => setActiveCellSuggest((cur) => (cur?.id === item.id && cur.field === 'desc' ? null : cur)), 150)}
                      >
                        <AutoGrowTextarea
                          readOnly={!canEdit}
                          minRows={2}
                          value={item.description}
                          onChange={(v) => canEdit && updateItem(item.id, { description: v })}
                          placeholder="Item description / specification"
                          className={`px-2.5 py-1.5 bg-transparent text-xs focus:outline-none whitespace-pre-wrap break-words ${!canEdit ? 'cursor-default' : ''}`}
                        />
                      </div>
                      {activeCellSuggest?.id === item.id && activeCellSuggest.field === 'desc' && (() => {
                        const q = item.description.trim().toLowerCase();
                        const matches = itemMaster
                          .filter((m) => m.status === 'Active' && (!q || m.description.toLowerCase().includes(q) || m.itemCode.toLowerCase().includes(q)))
                          .slice(0, 6);
                        if (matches.length === 0) return null;
                        return (
                          <div className="absolute left-0 top-full z-40 w-96 bg-white border border-[#90c2ff] shadow-lg rounded-[2px] max-h-48 overflow-y-auto">
                            {matches.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  updateItem(item.id, {
                                    itemCode: m.itemCode,
                                    description: m.description,
                                    boqUom: m.uom || 'PC/s',
                                    pqtoUom: m.uom || 'PC/s',
                                    remarks: 'Selected from Item Master',
                                  });
                                  setActiveCellSuggest(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 hover:bg-[#e7f1ff] border-b border-[#eef2f6] last:border-b-0 cursor-pointer"
                              >
                                <div className="font-mono text-[11px] font-bold text-[#0072ed]">{m.itemCode} <span className="font-normal text-[#5c646d]">({m.uom})</span></div>
                                <div className="text-[11px] text-[#1f2328] truncate">{m.description}</div>
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec]">
                      <select
                        disabled={!canEdit}
                        value={item.boqUom}
                        onChange={(e) => updateItem(item.id, { boqUom: e.target.value })}
                        className="w-full px-1.5 py-1.5 bg-transparent text-xs focus:outline-none disabled:cursor-default disabled:appearance-none"
                      >
                        <option value="lot">lot</option>
                        <option value="m">m</option>
                        <option value="PC/s">PC/s</option>
                      </select>
                    </td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec]">
                      <input
                        type="number"
                        readOnly={!canEdit}
                        value={item.boqQty}
                        onChange={(e) => canEdit && updateItem(item.id, { boqQty: Number(e.target.value) })}
                        className={`w-full px-2.5 py-1.5 bg-transparent text-right text-xs focus:outline-none ${!canEdit ? 'cursor-default' : ''}`}
                      />
                    </td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec] bg-[#f4f8ff]">
                      <select
                        disabled={!canEdit}
                        value={item.pqtoUom}
                        onChange={(e) => updateItem(item.id, { pqtoUom: e.target.value })}
                        className="w-full px-1.5 py-1.5 bg-transparent text-xs font-medium text-[#004a99] focus:outline-none disabled:cursor-default disabled:appearance-none"
                      >
                        <option value="PC/s">PC/s</option>
                        <option value="lot">lot</option>
                        <option value="m">m</option>
                      </select>
                    </td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec] bg-[#f4f8ff]">
                      <input
                        type="number"
                        disabled={!canEdit || item.isWorksRelated}
                        value={item.pqtoQty}
                        onChange={(e) => updateItem(item.id, { pqtoQty: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 bg-transparent text-right text-xs font-semibold text-[#004a99] focus:outline-none disabled:text-slate-400 disabled:cursor-default"
                      />
                    </td>
                    <td className="p-0 excel-cell border-r border-[#e5e8ec]">
                      <input
                        readOnly={!canEdit}
                        value={item.assignedLocation}
                        onChange={(e) => canEdit && updateItem(item.id, { assignedLocation: e.target.value })}
                        className={`w-full px-2.5 py-1.5 bg-transparent text-xs focus:outline-none ${!canEdit ? 'cursor-default' : ''}`}
                      />
                    </td>
                    {showCostCenter && (
                      <td className="p-0 excel-cell border-r border-[#e5e8ec]">
                        <input
                          readOnly={!canEdit}
                          value={item.costCenter || ''}
                          onChange={(e) => canEdit && updateItem(item.id, { costCenter: e.target.value })}
                          className={`w-full px-2.5 py-1.5 bg-transparent text-xs focus:outline-none ${!canEdit ? 'cursor-default' : ''}`}
                        />
                      </td>
                    )}
                    {showRemarks && (
                      <td className="px-2.5 py-1.5 text-[11px] border-r border-[#e5e8ec]">
                        {item.isWorksRelated ? (
                          <span className="px-1.5 py-0.5 bg-[#e9ecef] text-[#495057] font-semibold border border-[#ced4da] rounded-[2px]">
                            NO TXN
                          </span>
                        ) : (
                          <span className="text-[#5c646d]">{item.remarks || 'Active'}</span>
                        )}
                      </td>
                    )}
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      {canEdit && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleInsertHeaderAbove(item.id)}
                            className="text-[#6b7280] hover:text-[#b26a00] cursor-pointer"
                            title="Insert section header above this row"
                          >
                            <Heading className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => removeItem(item.id)}
                            className="text-[#6b7280] hover:text-[#d5002b] cursor-pointer"
                            title="Remove row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showPrintModal && (
        <BoqPrintModal
          items={items}
          boqStatus={boqStatus}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
}
