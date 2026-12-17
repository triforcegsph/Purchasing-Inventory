import React, { useRef, useState } from 'react';
import type { UserRole } from '../types/erp';
import {
  ArrowUpDown,
  CheckCircle2,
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
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type { BoqDocument, BoqItem, ItemMasterRecord, PqtoRecord, PrRecord } from '../types/erp';
import { ITEMIZED_FITTINGS_PRESET } from '../data/seedData';
import { MenuButton, StatusBadge } from './SharedUI';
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
import { buildLocationOptions } from '../utils/locationOptions';

const BOQ_COL_DEFAULTS: Record<string, number> = {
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
  status: 155,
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
  itemMaster?: ItemMasterRecord[];
  pqtos?: PqtoRecord[];
  prs?: PrRecord[];
  boqDocs?: BoqDocument[];
  activeBoqId?: string;
  activeBoqNo?: string;
  onSelectBoqDoc?: (id: string) => void;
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
  itemMaster = [],
  pqtos = [],
  prs = [],
  boqDocs = [],
  activeBoqId,
  activeBoqNo,
  onSelectBoqDoc,
  startedFromNewRequest,
  onDismissNewRequestPrompt,
}: BoqModuleProps) {
  const canEdit = activeRole !== 'Applicant/Requestor' && activeRole !== undefined;
  const canAddBoqItems = activeRole !== undefined;
  const isOwnDraftRow = (id: string) =>
    id.startsWith('boq-mat-') ||
    id.startsWith('boq-itm-') ||
    id.startsWith('boq-works-') ||
    id.startsWith('boq-blank-');
  const [arrangementMode, setArrangementMode] = useState<'boq-order' | 'master-code'>('boq-order');
  const [showItemCode, setShowItemCode] = useState(false);
  const [showCostCenter, setShowCostCenter] = useState(true);
  const [showRemarks, setShowRemarks] = useState(true);
  const [customHeaderName, setCustomHeaderName] = useState('Assigned Location');
  const [editingHeader, setEditingHeader] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showSectionPicker, setShowSectionPicker] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [sectionName, setSectionName] = useState(BOQ_SECTION_PRESETS[1]);
  const [masterPickerQuery, setMasterPickerQuery] = useState('');
  const [activeCellSuggest, setActiveCellSuggest] = useState<{
    id: string;
    field: 'code' | 'desc';
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  } | null>(null);
  const cols = useColumnWidths('boq-grid', BOQ_COL_DEFAULTS);

  const openCellSuggest = (el: HTMLElement, id: string, field: 'code' | 'desc') => {
    const rect = el.getBoundingClientRect();
    const openUp = window.innerHeight - rect.bottom < 220;
    setActiveCellSuggest({
      id,
      field,
      top: openUp ? rect.top - 4 : rect.bottom + 2,
      left: rect.left,
      width: Math.max(rect.width, 320),
      openUp,
    });
  };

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

  const handleBreakDownLot = (item: BoqItem) => {
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.id === item.id);
      if (idx < 0) return prev;
      const next = [...prev];
      const baseCode = item.itemCode || 'MAT-LOT';
      next.splice(idx, 1, {
        ...item,
        isWorksRelated: true,
        remarks: `Lot Header (${item.boqQty} lot broken down below)`,
      }, {
        id: `boq-itm-lot1-${Date.now()}`,
        lineNo: idx + 2,
        itemCode: `${baseCode}-A`,
        description: `${item.description} — Component 1`,
        boqUom: 'PC/s',
        boqQty: Math.max(1, item.pqtoQty || 1),
        pqtoUom: 'PC/s',
        pqtoQty: Math.max(1, item.pqtoQty || 1),
        assignedLocation: item.assignedLocation,
        costCenter: item.costCenter,
        remarks: 'Lot breakdown item',
      });
      return renumber(next);
    });
    notify(`Broke down lot "${item.description || item.itemCode}" into itemized PC/s row.`);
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
    'line',
    ...(showItemCode ? ['code'] : []),
    'desc',
    'boqUom',
    'boqQty',
    'pqtoUom',
    'pqtoQty',
    'loc',
    ...(showCostCenter ? ['cc'] : []),
    ...(showRemarks ? ['remarks'] : []),
    'status',
    'action',
  ];
  const visibleColCount = colKeys.length;

  const getBoqItemProcessStatus = (item: BoqItem) => {
    if (item.isWorksRelated) {
      return { kind: 'none' as const, label: 'Non-Transactional', badgeClass: 'bg-[#e9ecef] text-ink-muted border-[#ced4da]' };
    }
    const matchingPqtos = pqtos.filter((pq) => pq.items.some((pi) => pi.boqItemId === item.id));
    if (matchingPqtos.length === 0) {
      return { kind: 'draft' as const, label: 'BOQ Draft (Not in PQTO)', badgeClass: 'bg-surface-sunken text-ink-muted border-line' };
    }
    const pqtoNos = new Set(matchingPqtos.map((pq) => pq.pqtoNo));
    const itemCodeUpper = item.itemCode.trim().toUpperCase();
    const itemDescLower = item.description.trim().toLowerCase();
    const matchingPrs = prs.filter(
      (pr) =>
        (pqtoNos.has(pr.pqtoNo) || (activeBoqNo && pr.boqNo === activeBoqNo)) &&
        pr.items.some((l) => {
          const lCode = l.itemCode.trim().toUpperCase();
          const lDesc = l.description.trim().toLowerCase();
          return (itemCodeUpper !== '' && lCode === itemCodeUpper) || (itemDescLower !== '' && lDesc === itemDescLower);
        })
    );
    if (matchingPrs.length === 0) {
      const latestPqtoNo = matchingPqtos[0].pqtoNo;
      return { kind: 'pqto' as const, label: `In PQTO (${latestPqtoNo} · No PR)`, badgeClass: 'bg-[#fff4e5] text-[#8a4b00] border-[#f5c27a]' };
    }
    const prio: PrRecord['status'][] = ['Converted to PO', 'Approved', 'Pending Approval', 'Draft', 'Rejected'];
    const best = prio.map((st) => matchingPrs.find((p) => p.status === st)).find(Boolean) || matchingPrs[0];
    if (best.status === 'Converted to PO') {
      return { kind: 'approved' as const, label: `Done · PO (${best.prNo})`, badgeClass: 'bg-success-soft text-success border-success-line' };
    }
    if (best.status === 'Approved') {
      return { kind: 'approved' as const, label: `PR Approved (${best.prNo})`, badgeClass: 'bg-success-soft text-success border-success-line' };
    }
    if (best.status === 'Pending Approval') {
      return { kind: 'pending' as const, label: `Pending Appr (${best.prNo})`, badgeClass: 'bg-[#fef7e0] text-warning border-[#f6d48a]' };
    }
    if (best.status === 'Draft') {
      return { kind: 'pending' as const, label: `In Draft PR (${best.prNo})`, badgeClass: 'bg-brand-soft text-brand-strong border-brand-line' };
    }
    return { kind: 'rejected' as const, label: `Rejected (${best.prNo})`, badgeClass: 'bg-danger-soft text-danger border-danger-line' };
  };

  const transactionalBoqRows = items.filter(
    (it) => !it.isBlankRow && !it.isSectionHeader && !it.isWorksRelated && !it.isLegacyFittingsRow
  );
  const approvedBoqCount = transactionalBoqRows.filter(
    (it) => getBoqItemProcessStatus(it).kind === 'approved'
  ).length;

  const th = (key: string, label: React.ReactNode, extra = '') => (
    <th className={`relative px-2.5 py-1.5 font-semibold border-r border-line ${extra}`}>
      <div className="truncate">{label}</div>
      <ColumnResizer onMouseDown={cols.startResize(key)} />
    </th>
  );

  return (
    <div className="space-y-3">
      {toast && (
        <div className="bg-success-soft border border-success-line text-success px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {toast}
        </div>
      )}

      {startedFromNewRequest && (
        <div className="bg-brand-soft border border-brand-line text-brand-strong px-3 py-2 rounded-md text-xs flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-bold">New Request (BOQ → PQTO → PR):</span> Add or review BOQ items below, then click <span className="font-semibold">Post to PQTO</span> to proceed to PQTO and create/add to a PR.
          </div>
          {onDismissNewRequestPrompt && (
            <button
              type="button"
              onClick={onDismissNewRequestPrompt}
              className="px-2 py-0.5 text-2xs font-semibold bg-white border border-brand-line rounded-md cursor-pointer hover:bg-[#f0f7ff]"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* SunSystems Form Container */}
      <div className="bg-white border border-line rounded-lg">
        {/* Form Title & Primary Action Bar */}
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-ink">
              BOQ worksheet
            </span>
            {boqDocs.length > 0 && onSelectBoqDoc && (
              <select
                value={activeBoqId || boqDocs[0]?.id || ''}
                onChange={(e) => onSelectBoqDoc(e.target.value)}
                className="h-7 px-2 text-xs font-semibold border border-line rounded-md bg-white text-ink"
                title="Switch between saved BOQ documents"
              >
                {boqDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.boqNo} — {d.title} ({d.status}, {d.items.length} rows)
                  </option>
                ))}
              </select>
            )}
            <StatusBadge status={boqStatus} />
            {transactionalBoqRows.length > 0 && approvedBoqCount > 0 && (
              <span className="px-2 py-0.5 text-2xs font-bold rounded-md border bg-success-soft text-success border-success-line">
                {approvedBoqCount === transactionalBoqRows.length
                  ? 'All Items Approved'
                  : `${approvedBoqCount}/${transactionalBoqRows.length} Approved`}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setShowPrintModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-line-soft text-brand-strong text-xs font-semibold rounded-md border border-line cursor-pointer"
              title="Optional PDF Printable Report for BOQ"
            >
              <Printer className="w-3.5 h-3.5" /> Print BOQ
            </button>
            {(canEdit || canAddBoqItems) && (
              <>
                {canEdit && (
                  <button
                    onClick={onSaveDraft}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-line-soft text-ink text-xs font-semibold rounded-md border border-line cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-ink-muted" /> Save draft
                  </button>
                )}
                <button
                  onClick={onPostToPqto}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer"
                >
                  Post to PQTO
                </button>
              </>
            )}
          </div>
        </div>

        {/* Secondary Toolbar */}
        <div className="px-3 py-2 bg-surface-subtle border-b border-line flex flex-wrap items-center gap-1.5">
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
                inputClassName="h-7 text-2xs bg-brand-soft border-brand-line text-brand-strong placeholder:text-[#4b7bb5]"
              />
            </div>
          )}
          {!canEdit && canAddBoqItems && (
            <button
              onClick={handleAddMaterialRow}
              className="inline-flex items-center gap-1 px-2 py-1 bg-brand-soft hover:bg-[#d0e6ff] text-brand-strong border border-brand-line rounded-md text-2xs font-semibold cursor-pointer"
              title="Add a new material item to BOQ"
            >
              <FileText className="w-3 h-3" /> Add material item
            </button>
          )}
          {canEdit && (
            <>
              <button
                onClick={handleAddMaterialRow}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-brand hover:bg-brand-strong text-white rounded-md text-xs font-semibold cursor-pointer"
                title="Add a blank material row to fill in manually"
              >
                <Plus className="w-3.5 h-3.5" /> Add material item
              </button>

              <div className="relative">
                <MenuButton
                  label="Add row"
                  icon={Layers}
                  actions={[
                    { label: 'Section header…', icon: Heading, onSelect: () => setShowSectionPicker(true), hint: 'Group the items below it, e.g. PLUMBING WORKS' },
                    { label: 'Non-transactional item', icon: Plus, onSelect: handleAddWorksRow },
                    { label: 'Spacer row', icon: Plus, onSelect: handleAddBlankRow },
                    { label: 'Sample item', icon: Copy, onSelect: handleCopySample },
                  ]}
                />
                {showSectionPicker && (
                  <div className="absolute left-0 top-full mt-1 z-30 w-72 bg-white border border-line rounded-lg shadow-lg p-2 space-y-1.5">
                    <div className="text-2xs font-semibold text-ink-muted">Section header (follows BOQ template)</div>
                    <input
                      list="boq-section-presets"
                      value={sectionName}
                      onChange={(e) => setSectionName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddSectionHeader()}
                      autoFocus
                      placeholder="e.g. PLUMBING WORKS"
                      className="w-full h-7 px-2 text-xs border border-line rounded-md"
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
                          className="px-1.5 py-0.5 text-2xs bg-surface-sunken hover:bg-line-soft border border-line rounded-md cursor-pointer"
                        >
                          {p.replace(' WORKS', '')}
                        </button>
                      ))}
                    </div>
                    <div className="flex justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowSectionPicker(false)}
                        className="px-2 py-1 text-2xs bg-white border border-line rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddSectionHeader}
                        className="px-2 py-1 text-2xs font-semibold bg-brand hover:bg-brand-strong text-white rounded-md cursor-pointer"
                      >
                        Add Header
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <MenuButton
                label="Import / Export"
                icon={Upload}
                actions={[
                  { label: 'Upload Excel / CSV…', icon: Upload, onSelect: () => uploadInputRef.current?.click() },
                  { label: 'Download Excel template', icon: Download, onSelect: handleDownloadTemplate, hint: 'Supports HEADER rows such as PLUMBING WORKS' },
                ]}
              />
              <input ref={uploadInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleUploadCsv} className="hidden" />
            </>
          )}

          {hasLegacyFittings && (
            <button
              onClick={handleReplaceFittings}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-surface-sunken text-ink border border-line rounded-md text-xs font-medium cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-warning" /> Itemize "Fittings of the above"
            </button>
          )}

          {!canEdit && (
            <>
              <button
                onClick={handleAddBlankRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-surface-sunken text-ink border border-line rounded-md text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Spacer Row
              </button>
              <button
                onClick={handleAddWorksRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-surface-sunken text-ink border border-line rounded-md text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Non-Transactional Item
              </button>
            </>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <MenuButton
              label="Tools"
              icon={SlidersHorizontal}
              align="right"
              actions={[
                {
                  label: arrangementMode === 'boq-order' ? '✓ Order: BOQ Order' : 'Order: BOQ Order',
                  icon: ArrowUpDown,
                  onSelect: () => setArrangementMode('boq-order'),
                },
                {
                  label: arrangementMode === 'master-code' ? '✓ Order: Sort by Item Code' : 'Order: Sort by Item Code',
                  icon: ArrowUpDown,
                  onSelect: () => setArrangementMode('master-code'),
                },
                {
                  label: `${showItemCode ? 'Hide' : 'Show'} item code`,
                  icon: Columns,
                  onSelect: () => setShowItemCode((v) => !v),
                  hint: 'Item codes are hidden by default for a new BOQ (mapped in PQTO)',
                },
                {
                  label: `${showCostCenter ? 'Hide' : 'Show'} cost center`,
                  icon: Columns,
                  onSelect: () => setShowCostCenter((v) => !v),
                },
                {
                  label: `${showRemarks ? 'Hide' : 'Show'} remarks`,
                  icon: Columns,
                  onSelect: () => setShowRemarks((v) => !v),
                },
                {
                  label: 'Reset column widths',
                  icon: RotateCcw,
                  onSelect: cols.resetWidths,
                },
                ...(canAddBoqItems && items.length > 0
                  ? [
                      {
                        label: canEdit ? 'Clear BOQ' : 'Clear Added Draft Items',
                        icon: Trash2,
                        onSelect: () => {
                          if (canEdit) {
                            setItems([]);
                            notify('Cleared BOQ items.');
                          } else {
                            setItems((prev) => prev.filter((it) => !isOwnDraftRow(it.id)));
                            notify('Cleared your added BOQ draft items.');
                          }
                        },
                        hint: 'Clear BOQ items to start fresh',
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>

        {/* High-Density SunSystems Grid */}
        <div className="overflow-x-auto">
          <table data-sticky-actions
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: cols.totalWidth(colKeys) }}
          >
            <colgroup>{cols.colEls(colKeys)}</colgroup>
            <thead>
              <tr className="bg-surface-sunken border-b border-line text-ink">
                {th('line', '#')}
                {showItemCode && th('code', 'Item Code')}
                {th('desc', 'Item Description')}
                {th('boqUom', 'BOQ UOM')}
                {th('boqQty', 'BOQ Qty', 'text-right')}
                {th('pqtoUom', 'PQTO UOM', 'bg-brand-soft text-brand-strong')}
                {th('pqtoQty', 'PQTO Qty', 'text-right bg-brand-soft text-brand-strong')}
                <th className="relative px-2.5 py-1.5 font-semibold border-r border-line">
                  {editingHeader ? (
                    <input
                      value={customHeaderName}
                      onChange={(e) => setCustomHeaderName(e.target.value)}
                      onBlur={() => setEditingHeader(false)}
                      onKeyDown={(e) => e.key === 'Enter' && setEditingHeader(false)}
                      autoFocus
                      className="w-full bg-white border border-brand px-1 py-0.5 text-xs"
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
                {th('status', 'Process Status')}
                <th className="px-2 py-1.5 font-semibold text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {displayedItems.map((item, idx) => {
                if (item.isBlankRow) {
                  return (
                    <tr key={item.id} className="bg-[#f8f9fa]">
                      <td className="px-2.5 py-1.5 text-ink-muted border-r border-line-soft">{idx + 1}</td>
                      <td colSpan={visibleColCount - 2} className="px-2.5 py-1.5 text-ink-muted italic border-r border-line-soft">
                        [Blank Line Row]
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {(canEdit || isOwnDraftRow(item.id)) && (
                          <button onClick={() => removeItem(item.id)} className="text-ink-muted hover:text-danger cursor-pointer">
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
                      <td className="px-2.5 py-1.5 text-[#8a4b00] font-semibold border-r border-[#f3dcb5]">{idx + 1}</td>
                      <td colSpan={visibleColCount - 2} className="p-0 border-r border-[#f3dcb5]">
                        <div className="flex items-center gap-2 px-2.5">
                          <Heading className="w-3.5 h-3.5 text-[#b26a00] shrink-0" />
                          <input
                            readOnly={!canEdit}
                            value={item.description}
                            onChange={(e) => canEdit && updateItem(item.id, { description: e.target.value.toUpperCase() })}
                            placeholder="SECTION HEADER (e.g. PLUMBING WORKS)"
                            className="flex-1 py-1.5 bg-transparent text-xs font-bold text-[#8a4b00] focus:outline-none"
                          />
                          <span className="text-2xs font-semibold text-[#b26a00] shrink-0">Section Header</span>
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {canEdit && (
                          <button onClick={() => removeItem(item.id)} className="text-ink-muted hover:text-danger cursor-pointer" title="Remove header">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                }

                const canEditRow = canEdit || isOwnDraftRow(item.id);
                return (
                  <tr
                    key={item.id}
                    title={sectionOf[item.id] ? `Section: ${sectionOf[item.id]}` : undefined}
                    className={
                      item.isWorksRelated
                        ? 'bg-surface-sunken text-ink-muted'
                        : item.isLegacyFittingsRow
                        ? 'bg-[#fffbeb]'
                        : idx % 2 === 1
                        ? 'bg-surface-subtle'
                        : 'bg-white'
                    }
                  >
                    <td className="px-2.5 py-1 text-ink-muted border-r border-line-soft">{idx + 1}</td>
                    {showItemCode && (
                      <td className="p-0 excel-cell border-r border-line-soft relative">
                        <input
                          readOnly={!canEditRow}
                          value={item.itemCode}
                          onFocus={(e) => canEditRow && !item.isWorksRelated && openCellSuggest(e.currentTarget, item.id, 'code')}
                          onBlur={() => setTimeout(() => setActiveCellSuggest((cur) => (cur?.id === item.id && cur.field === 'code' ? null : cur)), 150)}
                          onChange={(e) => {
                            if (!canEditRow) return;
                            updateItem(item.id, { itemCode: e.target.value });
                            if (!item.isWorksRelated) openCellSuggest(e.currentTarget, item.id, 'code');
                          }}
                          placeholder="Item code..."
                          className={`w-full px-2.5 py-1.5 bg-transparent font-mono text-xs focus:outline-none ${!canEditRow ? 'cursor-default' : ''}`}
                        />
                        {activeCellSuggest?.id === item.id && activeCellSuggest.field === 'code' && (() => {
                          const q = item.itemCode.trim().toLowerCase();
                          const matches = itemMaster
                            .filter((m) => m.status === 'Active' && (!q || m.itemCode.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)))
                            .slice(0, 6);
                          if (matches.length === 0) return null;
                          return (
                            <div
                              style={{
                                position: 'fixed',
                                left: activeCellSuggest.left,
                                top: activeCellSuggest.openUp ? undefined : activeCellSuggest.top,
                                bottom: activeCellSuggest.openUp ? window.innerHeight - activeCellSuggest.top : undefined,
                                width: activeCellSuggest.width,
                              }}
                              className="z-50 bg-white border border-brand-line shadow-xl rounded-md max-h-48 overflow-y-auto"
                            >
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
                                  className="w-full text-left px-2.5 py-1.5 hover:bg-brand-soft border-b border-surface-sunken last:border-b-0 cursor-pointer"
                                >
                                  <div className="font-mono text-2xs font-bold text-brand">{m.itemCode} <span className="font-normal text-ink-muted">({m.uom})</span></div>
                                  <div className="text-2xs text-ink truncate">{m.description}</div>
                                </button>
                              ))}
                            </div>
                          );
                        })()}
                      </td>
                    )}
                    <td className="p-0 excel-cell border-r border-line-soft align-top relative">
                      <div
                        onFocus={(e) => canEditRow && !item.isWorksRelated && openCellSuggest(e.currentTarget, item.id, 'desc')}
                        onBlur={() => setTimeout(() => setActiveCellSuggest((cur) => (cur?.id === item.id && cur.field === 'desc' ? null : cur)), 150)}
                      >
                        <AutoGrowTextarea
                          readOnly={!canEditRow}
                          minRows={2}
                          value={item.description}
                          onChange={(v) => canEditRow && updateItem(item.id, { description: v })}
                          placeholder="Item description / specification"
                          className={`px-2.5 py-1.5 bg-transparent text-xs focus:outline-none whitespace-pre-wrap break-words ${!canEditRow ? 'cursor-default' : ''}`}
                        />
                      </div>
                      {activeCellSuggest?.id === item.id && activeCellSuggest.field === 'desc' && (() => {
                        const q = item.description.trim().toLowerCase();
                        const matches = itemMaster
                          .filter((m) => m.status === 'Active' && (!q || m.description.toLowerCase().includes(q) || m.itemCode.toLowerCase().includes(q)))
                          .slice(0, 6);
                        if (matches.length === 0) return null;
                        return (
                          <div
                            style={{
                              position: 'fixed',
                              left: activeCellSuggest.left,
                              top: activeCellSuggest.openUp ? undefined : activeCellSuggest.top,
                              bottom: activeCellSuggest.openUp ? window.innerHeight - activeCellSuggest.top : undefined,
                              width: activeCellSuggest.width,
                            }}
                            className="z-50 bg-white border border-brand-line shadow-xl rounded-md max-h-48 overflow-y-auto"
                          >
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
                                className="w-full text-left px-2.5 py-1.5 hover:bg-brand-soft border-b border-surface-sunken last:border-b-0 cursor-pointer"
                              >
                                <div className="font-mono text-2xs font-bold text-brand">{m.itemCode} <span className="font-normal text-ink-muted">({m.uom})</span></div>
                                <div className="text-2xs text-ink truncate">{m.description}</div>
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="p-0 excel-cell border-r border-line-soft">
                      <select
                        disabled={!canEditRow}
                        value={item.boqUom}
                        onChange={(e) => updateItem(item.id, { boqUom: e.target.value })}
                        className="w-full px-1.5 py-1.5 bg-transparent text-xs focus:outline-none disabled:cursor-default disabled:appearance-none"
                      >
                        <option value="lot">lot</option>
                        <option value="m">m</option>
                        <option value="PC/s">PC/s</option>
                      </select>
                    </td>
                    <td className="p-0 excel-cell border-r border-line-soft">
                      <input
                        type="number"
                        readOnly={!canEditRow}
                        value={item.boqQty}
                        onChange={(e) => canEditRow && updateItem(item.id, { boqQty: Number(e.target.value) })}
                        className={`w-full px-2.5 py-1.5 bg-transparent text-right text-xs focus:outline-none ${!canEditRow ? 'cursor-default' : ''}`}
                      />
                    </td>
                    <td className="p-0 excel-cell border-r border-line-soft bg-brand-soft">
                      <select
                        disabled={!canEditRow}
                        value={item.pqtoUom}
                        onChange={(e) => updateItem(item.id, { pqtoUom: e.target.value })}
                        className="w-full px-1.5 py-1.5 bg-transparent text-xs font-medium text-brand-strong focus:outline-none disabled:cursor-default disabled:appearance-none"
                      >
                        <option value="PC/s">PC/s</option>
                        <option value="lot">lot</option>
                        <option value="m">m</option>
                      </select>
                    </td>
                    <td className="p-0 excel-cell border-r border-line-soft bg-brand-soft">
                      <input
                        type="number"
                        disabled={!canEditRow || item.isWorksRelated}
                        value={item.pqtoQty}
                        onChange={(e) => updateItem(item.id, { pqtoQty: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 bg-transparent text-right text-xs font-semibold text-brand-strong focus:outline-none disabled:text-ink-subtle disabled:cursor-default"
                      />
                    </td>
                    <td className="p-0 excel-cell border-r border-line-soft">
                      {canEditRow ? (
                        <LiveTypeAhead
                          value={item.assignedLocation}
                          onChange={(val) => updateItem(item.id, { assignedLocation: val })}
                          allowManual
                          placeholder="Location..."
                          options={buildLocationOptions(items.map((x) => x.assignedLocation))}
                          inputClassName="h-7 text-xs bg-transparent border-0 rounded-none"
                        />
                      ) : (
                        <span className="block px-2.5 py-1.5 text-xs">{item.assignedLocation}</span>
                      )}
                    </td>
                    {showCostCenter && (
                      <td className="p-0 excel-cell border-r border-line-soft">
                        <input
                          readOnly={!canEditRow}
                          value={item.costCenter || ''}
                          onChange={(e) => canEditRow && updateItem(item.id, { costCenter: e.target.value })}
                          className={`w-full px-2.5 py-1.5 bg-transparent text-xs focus:outline-none ${!canEditRow ? 'cursor-default' : ''}`}
                        />
                      </td>
                    )}
                    {showRemarks && (
                      <td className="px-2.5 py-1.5 text-2xs border-r border-line-soft">
                        {item.isWorksRelated ? (
                          <span className="px-1.5 py-0.5 bg-[#e9ecef] text-ink-muted font-semibold border border-[#ced4da] rounded-md">
                            NO TXN
                          </span>
                        ) : (
                          <span className="text-ink-muted">{item.remarks || 'Active'}</span>
                        )}
                      </td>
                    )}
                    <td className="px-2 py-1.5 border-r border-line-soft">
                      {(() => {
                        const st = getBoqItemProcessStatus(item);
                        return (
                          <span className={`inline-block px-1.5 py-0.5 text-2xs font-semibold rounded-md border whitespace-nowrap ${st.badgeClass}`}>
                            {st.label}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-2 py-1.5 text-center whitespace-nowrap">
                      {canEditRow && (
                        <div className="inline-flex items-center gap-1.5">
                          {item.boqUom === 'lot' && !item.isWorksRelated && (
                            <button
                              onClick={() => handleBreakDownLot(item)}
                              className="px-1 py-0.5 text-2xs font-semibold bg-[#fff8e1] hover:bg-[#ffecb3] text-warning border border-[#ffe082] rounded-md cursor-pointer"
                              title="Break down lot into itemized PC/s rows"
                            >
                              Split Lot
                            </button>
                          )}
                          {canEdit && (
                            <button
                              onClick={() => handleInsertHeaderAbove(item.id)}
                              className="text-ink-muted hover:text-[#b26a00] cursor-pointer"
                              title="Insert section header above this row"
                            >
                              <Heading className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => removeItem(item.id)}
                            className="text-ink-muted hover:text-danger cursor-pointer"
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
              {displayedItems.length === 0 && (
                <tr>
                  <td colSpan={visibleColCount} className="px-3 py-8 text-center text-xs text-ink-muted">
                    No BOQ items yet — type in the Item Master search box or click <span className="font-semibold">Add material item</span> above to start your new request.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showPrintModal && (
        <BoqPrintModal
          items={items}
          boqStatus={boqStatus}
          showItemCode={showItemCode}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
}
