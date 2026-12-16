import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileBarChart2,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ItemMasterRecord } from '../types/erp';
import { ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { EmptyState } from './SharedUI';
import { parseSpreadsheetFile } from '../utils/excelUpload';
import { exportRowsToExcel } from '../utils/exportCsv';
import {
  ITEM_MASTER_HEADERS,
  ITEM_MASTER_SAMPLE_ROWS,
  applyItemMasterUpload,
  previewItemMasterUpload,
  type ItemMasterUploadPreview,
} from '../utils/itemMaster';
import { buildItemReport, type ItemReportSources } from '../utils/itemReport';

interface ItemMasterModuleProps {
  items: ItemMasterRecord[];
  setItems: React.Dispatch<React.SetStateAction<ItemMasterRecord[]>>;
  sources: ItemReportSources;
  canEdit: boolean;
  businessUnit: string;
  onAddLog: (module: string, docNo: string, action: string, comments: string) => void;
}

const COL_DEFAULTS: Record<string, number> = {
  code: 150,
  desc: 380,
  uom: 70,
  cat: 140,
  brand: 110,
  cost: 100,
  onhand: 90,
  status: 90,
  action: 120,
};
const COL_KEYS = Object.keys(COL_DEFAULTS);

const peso = (n: number) => `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function ItemMasterModule({ items, setItems, sources, canEdit, businessUnit, onAddLog }: ItemMasterModuleProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [preview, setPreview] = useState<{ fileName: string; data: ItemMasterUploadPreview } | null>(null);
  const [reportCode, setReportCode] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState({ itemCode: '', description: '', uom: 'PC/s', category: 'General' });
  const cols = useColumnWidths('item-master', COL_DEFAULTS);

  const notify = (kind: 'ok' | 'err', msg: string) => {
    setToast({ kind, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const categories = Array.from(new Set(items.map((i) => i.category))).sort();
  const onHand = (code: string) =>
    sources.stock
      .filter((s) => s.itemCode.toUpperCase() === code.toUpperCase())
      .reduce((sum, s) => sum + s.availableStock, 0);

  const filtered = items.filter((i) => {
    const q = search.toLowerCase();
    return (
      (category === 'ALL' || i.category === category) &&
      (!q ||
        i.itemCode.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        (i.brand || '').toLowerCase().includes(q))
    );
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { rows } = await parseSpreadsheetFile(file);
      if (rows.length === 0) {
        notify('err', 'The file has no data rows.');
        return;
      }
      setPreview({ fileName: file.name, data: previewItemMasterUpload(items, rows) });
    } catch {
      notify('err', 'Could not read file. Please upload a valid .xlsx, .xls, or .csv file.');
    }
  };

  const applyUpload = () => {
    if (!preview) return;
    setItems((prev) => applyItemMasterUpload(prev, preview.data));
    onAddLog(
      'Item Master',
      preview.fileName,
      'Item Master Upload',
      `${preview.data.toAdd.length} added, ${preview.data.toUpdate.length} updated, ${preview.data.errors.length} skipped.`
    );
    notify('ok', `Item Master updated — ${preview.data.toAdd.length} added, ${preview.data.toUpdate.length} updated.`);
    setPreview(null);
  };

  const handleExport = () =>
    exportRowsToExcel(
      `Item_Master_${new Date().toISOString().slice(0, 10)}.xlsx`,
      'Item Master',
      ITEM_MASTER_HEADERS,
      items.map((i) => [i.itemCode, i.description, i.uom, i.category, i.brand, i.specification, i.unitCost, i.status])
    );

  const handleAddItem = () => {
    const code = draft.itemCode.trim();
    if (!code || !draft.description.trim()) {
      notify('err', 'Item Code and Description are required.');
      return;
    }
    if (items.some((i) => i.itemCode.toUpperCase() === code.toUpperCase())) {
      notify('err', `Item Code ${code} already exists.`);
      return;
    }
    const rec: ItemMasterRecord = {
      id: `itm-${code.toUpperCase()}-${Date.now()}`,
      itemCode: code,
      description: draft.description.trim(),
      uom: draft.uom || 'PC/s',
      category: draft.category || 'General',
      status: 'Active',
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    setItems((prev) => [...prev, rec].sort((a, b) => a.itemCode.localeCompare(b.itemCode)));
    onAddLog('Item Master', code, 'Item Added', rec.description);
    setDraft({ itemCode: '', description: '', uom: 'PC/s', category: draft.category });
    setShowAdd(false);
  };

  const th = (key: string, label: string, extra = '') => (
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
          <span className="text-xs font-bold uppercase tracking-wide text-[#1f2328]">
            ITM — Item Master ({items.length} items)
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {canEdit && (
              <>
                <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0072ed] hover:bg-[#005ec4] text-white text-xs font-semibold rounded-[2px] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload Item Master
                  <input type="file" accept=".xlsx,.xls,.csv" onChange={handleUpload} className="hidden" />
                </label>
                <button
                  onClick={() =>
                    exportRowsToExcel('Item_Master_Template.xlsx', 'Item Master', ITEM_MASTER_HEADERS, ITEM_MASTER_SAMPLE_ROWS)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] text-xs font-semibold rounded-[2px] border border-[#b9c0c8] cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#137333]" /> Template
                </button>
                <button
                  onClick={() => setShowAdd((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#eef0f3] text-[#005ec4] text-xs font-semibold rounded-[2px] border border-[#b9c0c8] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Item
                </button>
              </>
            )}
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] text-xs font-semibold rounded-[2px] border border-[#b9c0c8] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#137333]" /> Export
            </button>
          </div>
        </div>

        {showAdd && canEdit && (
          <div className="px-3 py-2 bg-[#f4f8ff] border-b border-[#cfd5dc] flex flex-wrap items-end gap-2 text-xs">
            {[
              { k: 'itemCode', label: 'Item Code', w: 'w-36' },
              { k: 'description', label: 'Description', w: 'flex-1 min-w-[240px]' },
              { k: 'uom', label: 'UOM', w: 'w-20' },
              { k: 'category', label: 'Category', w: 'w-36' },
            ].map((f) => (
              <div key={f.k} className={f.w}>
                <label className="block text-[11px] font-semibold text-[#495057] mb-0.5">{f.label}</label>
                <input
                  value={draft[f.k as keyof typeof draft]}
                  onChange={(e) => setDraft((d) => ({ ...d, [f.k]: e.target.value }))}
                  list={f.k === 'category' ? 'itm-categories' : undefined}
                  className="w-full h-7 px-2 border border-[#b9c0c8] rounded-[2px] bg-white"
                />
              </div>
            ))}
            <datalist id="itm-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <button
              onClick={handleAddItem}
              className="h-7 px-3 bg-[#0072ed] hover:bg-[#005ec4] text-white font-semibold rounded-[2px] cursor-pointer"
            >
              Save
            </button>
          </div>
        )}

        <div className="px-3 py-2 bg-[#fafbfd] border-b border-[#cfd5dc] flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item code, description, brand..."
              className="w-full h-7 pl-7 pr-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-7 text-xs border border-[#b9c0c8] rounded-[2px] px-2 bg-white"
          >
            <option value="ALL">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            onClick={cols.resetWidths}
            className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] rounded-[2px] text-[11px] font-medium cursor-pointer"
            title="Columns are adjustable — drag a column edge. Click to restore default widths."
          >
            <RotateCcw className="w-3 h-3" /> Reset Columns
          </button>
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="No items" description="Upload an Item Master file or adjust the filters." />
        ) : (
          <>
            {/* Mobile Item Master Cards */}
            <div className="md:hidden divide-y divide-[#E2E7ED]/70">
              {filtered.map((i) => (
                <div key={i.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setReportCode(i.itemCode)}
                      className="font-mono text-sm font-semibold text-[#244A73] hover:underline cursor-pointer text-left"
                    >
                      {i.itemCode}
                    </button>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded-md border ${
                        i.status === 'Active'
                          ? 'bg-[#ECF7F2] text-[#16845B] border-[#BBE2D2]'
                          : 'bg-slate-100 text-slate-600 border-[#E2E7ED]'
                      }`}
                    >
                      {i.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#202B38] leading-snug">{i.description}</p>
                  <div className="grid grid-cols-3 gap-2 bg-[#F4F6F8] rounded-lg p-2.5 text-[11px]">
                    <div>
                      <div className="text-[#64748B]">Category</div>
                      <div className="font-medium text-[#202B38] truncate">{i.category}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">On Hand</div>
                      <div className="font-mono font-semibold text-[#202B38]">{onHand(i.itemCode)} {i.uom}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Unit Cost</div>
                      <div className="font-mono font-medium text-[#202B38]">
                        {i.unitCost !== undefined ? peso(i.unitCost) : '—'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setReportCode(i.itemCode)}
                      className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 bg-white hover:bg-[#F4F6F8] border border-[#E2E7ED] rounded-lg text-xs font-medium text-[#244A73] cursor-pointer"
                    >
                      <FileBarChart2 className="w-3.5 h-3.5" /> Item Report
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setItems((prev) => prev.filter((x) => x.id !== i.id));
                          onAddLog('Item Master', i.itemCode, 'Item Removed', i.description);
                        }}
                        className="h-9 px-3 text-[#64748B] hover:text-[#C34D4D] border border-[#E2E7ED] rounded-lg cursor-pointer"
                        title="Remove from Item Master"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Item Master Table */}
            <div className="hidden md:block overflow-x-auto">
            <table
              className="text-left border-collapse text-xs min-w-full"
              style={{ tableLayout: 'fixed', width: cols.totalWidth(COL_KEYS) }}
            >
              <colgroup>{cols.colEls(COL_KEYS)}</colgroup>
              <thead>
                <tr className="bg-[#eef2f6] border-b border-[#cfd5dc] text-[#2d3339]">
                  {th('code', 'Item Code')}
                  {th('desc', 'Description')}
                  {th('uom', 'UOM')}
                  {th('cat', 'Category')}
                  {th('brand', 'Brand')}
                  {th('cost', 'Unit Cost', 'text-right')}
                  {th('onhand', 'On Hand', 'text-right')}
                  {th('status', 'Status')}
                  <th className="px-2 py-1.5 font-semibold text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d5dbe2]">
                {filtered.map((i, idx) => (
                  <tr key={i.id} className={idx % 2 === 1 ? 'bg-[#fafbfd]' : 'bg-white'}>
                    <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-[#e5e8ec] align-top truncate">
                      <button
                        onClick={() => setReportCode(i.itemCode)}
                        className="text-[#005ec4] hover:underline cursor-pointer"
                        title="Open item detail report"
                      >
                        {i.itemCode}
                      </button>
                    </td>
                    <td className="px-2.5 py-1.5 border-r border-[#e5e8ec] align-top whitespace-normal break-words">
                      {i.description}
                      {i.specification && <div className="text-[10px] text-[#6b7280]">{i.specification}</div>}
                    </td>
                    <td className="px-2.5 py-1.5 border-r border-[#e5e8ec] align-top">{i.uom}</td>
                    <td className="px-2.5 py-1.5 border-r border-[#e5e8ec] align-top truncate">{i.category}</td>
                    <td className="px-2.5 py-1.5 border-r border-[#e5e8ec] align-top truncate">{i.brand || '—'}</td>
                    <td className="px-2.5 py-1.5 border-r border-[#e5e8ec] align-top text-right">
                      {canEdit ? (
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={i.unitCost ?? ''}
                          placeholder="0.00"
                          onChange={(e) => {
                            const raw = e.target.value;
                            const val = raw === '' ? undefined : Math.max(0, Number(raw));
                            setItems((prev) =>
                              prev.map((x) =>
                                x.id === i.id
                                  ? { ...x, unitCost: val, updatedAt: new Date().toISOString().slice(0, 10) }
                                  : x
                              )
                            );
                          }}
                          onBlur={(e) => {
                            const raw = e.target.value;
                            if (raw !== '') {
                              onAddLog('Item Master', i.itemCode, 'Unit Cost Updated', `Std. Cost set to ₱${Number(raw).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`);
                            }
                          }}
                          className="w-full h-6 px-1.5 text-right text-xs border border-[#cfd5dc] rounded-[2px] bg-white font-mono focus:outline-none focus:border-[#0072ed]"
                        />
                      ) : (
                        <span>{i.unitCost !== undefined ? peso(i.unitCost) : '—'}</span>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 border-r border-[#e5e8ec] align-top text-right font-semibold">
                      {onHand(i.itemCode)}
                    </td>
                    <td className="px-2.5 py-1.5 border-r border-[#e5e8ec] align-top">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-[2px] border ${
                          i.status === 'Active'
                            ? 'bg-[#e6f4ea] text-[#137333] border-[#a8dab5]'
                            : 'bg-[#f1f3f5] text-[#6b7280] border-[#d5dbe2]'
                        }`}
                      >
                        {i.status}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-center align-top whitespace-nowrap">
                      <button
                        onClick={() => setReportCode(i.itemCode)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-white hover:bg-[#e7f1ff] border border-[#b9c0c8] rounded-[2px] text-[10.5px] font-semibold text-[#005ec4] cursor-pointer"
                      >
                        <FileBarChart2 className="w-3 h-3" /> Report
                      </button>
                      {canEdit && (
                        <button
                          onClick={() => {
                            setItems((prev) => prev.filter((x) => x.id !== i.id));
                            onAddLog('Item Master', i.itemCode, 'Item Removed', i.description);
                          }}
                          className="ml-1.5 text-[#6b7280] hover:text-[#d5002b] cursor-pointer align-middle"
                          title="Remove from Item Master"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white border border-[#8d96a0] rounded-[2px] shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 bg-[#23262b] text-white flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide">Item Master upload preview — {preview.fileName}</span>
              <button onClick={() => setPreview(null)} className="p-1 text-slate-300 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: 'New items', value: preview.data.toAdd.length, cls: 'text-[#137333]' },
                  { label: 'Updated', value: preview.data.toUpdate.length, cls: 'text-[#005ec4]' },
                  { label: 'Unchanged', value: preview.data.unchanged, cls: 'text-[#495057]' },
                  { label: 'Skipped', value: preview.data.errors.length, cls: 'text-[#c5221f]' },
                ].map((c) => (
                  <div key={c.label} className="border border-[#cfd5dc] rounded-[2px] p-2 bg-[#fafbfd]">
                    <div className="text-[10px] uppercase font-semibold text-[#6b7280]">{c.label}</div>
                    <div className={`text-lg font-bold ${c.cls}`}>{c.value}</div>
                  </div>
                ))}
              </div>
              {preview.data.errors.length > 0 && (
                <div className="border border-[#f5c2c0] bg-[#fce8e6] rounded-[2px] p-2 space-y-0.5 text-[11px] text-[#c5221f]">
                  {preview.data.errors.map((er) => (
                    <div key={er}>• {er}</div>
                  ))}
                </div>
              )}
              <div className="space-y-0.5">
                {preview.data.toAdd.slice(0, 50).map((a) => (
                  <div key={a.id} className="text-[#137333]">
                    + <span className="font-mono font-semibold">{a.itemCode}</span> — {a.description}
                  </div>
                ))}
                {preview.data.toUpdate.slice(0, 50).map((u) => (
                  <div key={u.before.id} className="text-[#005ec4]">
                    ~ <span className="font-mono font-semibold">{u.before.itemCode}</span> — {u.fields.join(', ')}
                  </div>
                ))}
                {preview.data.toAdd.length + preview.data.toUpdate.length > 100 && (
                  <div className="text-[#6b7280]">…and more</div>
                )}
              </div>
            </div>
            <div className="px-4 py-2.5 border-t border-[#cfd5dc] bg-[#f4f6f8] flex justify-end gap-2">
              <button
                onClick={() => setPreview(null)}
                className="px-3 py-1.5 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] rounded-[2px] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={preview.data.toAdd.length + preview.data.toUpdate.length === 0}
                onClick={applyUpload}
                className="px-3 py-1.5 bg-[#0072ed] hover:bg-[#005ec4] disabled:bg-[#9fb7d6] text-white rounded-[2px] text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
              >
                Apply Upload
              </button>
            </div>
          </div>
        </div>
      )}

      {reportCode && (
        <ItemDetailReportModal
          itemCode={reportCode}
          master={items.find((i) => i.itemCode === reportCode)}
          sources={sources}
          businessUnit={businessUnit}
          onClose={() => setReportCode(null)}
        />
      )}
    </div>
  );
}

const DOC_LABEL: Record<string, string> = {
  BOQ: 'Bill of Quantities',
  PQTO: 'Qty Take-Off',
  PR: 'Purchase Requisition',
  PO: 'Purchase Order',
  RCV: 'Receiving (DR)',
  WD: 'Withdrawal',
  TRF: 'Transfer / Return',
  ADJ: 'Stock Adjustment',
};

export function ItemDetailReportModal({
  itemCode,
  master,
  sources,
  businessUnit,
  onClose,
}: {
  itemCode: string;
  master?: ItemMasterRecord;
  sources: ItemReportSources;
  businessUnit: string;
  onClose: () => void;
}) {
  const { entries, summary, stockRows } = buildItemReport(itemCode, sources);
  const description =
    master?.description || stockRows[0]?.description || sources.boqItems.find((b) => b.itemCode === itemCode)?.description || '';
  const uom = master?.uom || stockRows[0]?.uom || '';
  const [generated] = useState(() => new Date().toLocaleString('en-PH'));

  const handleExcel = () => {
    exportRowsToExcel(
      `Item_Detail_${itemCode}.xlsx`,
      itemCode,
      ['Date', 'Doc Type', 'Doc No.', 'Reference', 'Location', 'Qty In', 'Qty Out', 'Planned / Committed', 'Unit Price', 'Status'],
      entries.map((e) => [
        e.date,
        DOC_LABEL[e.docType],
        e.docNo,
        e.reference,
        e.location,
        e.direction === 1 ? e.qty : '',
        e.direction === -1 ? e.qty : '',
        e.direction === 0 ? e.qty : '',
        e.unitPrice ?? '',
        e.status,
      ])
    );
  };

  const kpis = [
    { label: 'BOQ Qty', value: summary.boqQty },
    { label: 'PQTO Qty', value: summary.pqtoQty },
    { label: 'PR Requested', value: summary.prRequestedQty },
    { label: 'PO Ordered', value: summary.poOrderedQty },
    { label: 'Received', value: summary.receivedQty },
    { label: 'Issued to Site', value: summary.issuedQty },
    { label: 'Open PO (Undelivered)', value: summary.openPoQty },
    { label: 'On Hand', value: summary.onHandQty },
  ];

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="print-modal-container bg-[#f4f6f8] rounded-[2px] shadow-2xl border border-[#8d96a0] w-full max-w-5xl max-h-[95vh] flex flex-col overflow-hidden my-auto">
        <div className="no-print flex flex-wrap items-center justify-between px-4 py-2 bg-[#23262b] text-white gap-2">
          <span className="text-xs font-bold uppercase tracking-wider">Item Detail Report • {itemCode}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExcel}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#2b2f36] hover:bg-[#383d46] border border-[#495057] rounded-[2px] text-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Excel
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-3 py-1 bg-[#0072ed] hover:bg-[#005ec4] text-xs font-semibold rounded-[2px] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
            <button onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-4 bg-[#cfd5dc]">
          <div
            id="printable-po-document"
            className="bg-white text-black p-6 sm:p-8 shadow-md border border-[#b9c0c8] mx-auto text-[11px] space-y-4"
            style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
          >
            <div className="flex items-start justify-between border-b border-black pb-2">
              <div>
                <div className="text-[15px] font-bold">PURCHASING &amp; INVENTORY SYSTEM</div>
                <div className="text-[13px] font-bold">Item Detail Report</div>
              </div>
              <div className="text-right text-[10px]">
                <div>Project: <span className="font-semibold">{businessUnit}</span></div>
                <div>Generated: {generated}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-1">
              <div className="col-span-2"><span className="font-bold">Item Code: </span><span className="font-mono">{itemCode}</span></div>
              <div><span className="font-bold">UOM: </span>{uom || '—'}</div>
              <div><span className="font-bold">Category: </span>{master?.category || '—'}</div>
              <div className="col-span-2 sm:col-span-4"><span className="font-bold">Description: </span>{description || '—'}</div>
              {master?.specification && (
                <div className="col-span-2 sm:col-span-4"><span className="font-bold">Specification: </span>{master.specification}</div>
              )}
              <div><span className="font-bold">Brand: </span>{master?.brand || '—'}</div>
              <div><span className="font-bold">Std. Cost: </span>{master?.unitCost !== undefined ? peso(master.unitCost) : '—'}</div>
              <div><span className="font-bold">Avg. PO Price: </span>{summary.avgUnitPrice ? peso(summary.avgUnitPrice) : '—'}</div>
              <div><span className="font-bold">PO Value: </span>{peso(summary.poValue)}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {kpis.map((k) => (
                <div key={k.label} className="border border-gray-300 rounded-[2px] p-2">
                  <div className="text-[9px] uppercase font-semibold text-gray-600">{k.label}</div>
                  <div className="text-[15px] font-bold">
                    {k.value.toLocaleString()} <span className="text-[10px] font-normal text-gray-500">{uom}</span>
                  </div>
                </div>
              ))}
            </div>

            {stockRows.length > 0 && (
              <div>
                <div className="font-bold uppercase text-[10px] mb-1">Stock by Location</div>
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-y border-black text-left">
                      <th className="py-1 pr-2">Location</th>
                      <th className="py-1 pr-2">System Tag</th>
                      <th className="py-1 pr-2 text-right">Available</th>
                      <th className="py-1 pr-2 text-right">Reserved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockRows.map((s) => (
                      <tr key={s.id} className="border-b border-gray-200">
                        <td className="py-1 pr-2">{s.assignedLocation}</td>
                        <td className="py-1 pr-2">{s.systemTag}</td>
                        <td className="py-1 pr-2 text-right font-semibold">{s.availableStock}</td>
                        <td className="py-1 pr-2 text-right">{s.reservedStock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div>
              <div className="font-bold uppercase text-[10px] mb-1">Transaction Detail ({entries.length})</div>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-y border-black text-left">
                    <th className="py-1 pr-2">Date</th>
                    <th className="py-1 pr-2">Document</th>
                    <th className="py-1 pr-2">Doc No.</th>
                    <th className="py-1 pr-2">Reference</th>
                    <th className="py-1 pr-2">Location</th>
                    <th className="py-1 pr-2 text-right">In</th>
                    <th className="py-1 pr-2 text-right">Out</th>
                    <th className="py-1 pr-2 text-right">Planned</th>
                    <th className="py-1 pr-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-3 text-center text-gray-500 italic">No transactions found for this item.</td>
                    </tr>
                  )}
                  {entries.map((e, i) => (
                    <tr key={`${e.docNo}-${i}`} className="border-b border-gray-200 align-top">
                      <td className="py-1 pr-2 whitespace-nowrap">{e.date || '—'}</td>
                      <td className="py-1 pr-2">{DOC_LABEL[e.docType]}</td>
                      <td className="py-1 pr-2 font-mono">{e.docNo}</td>
                      <td className="py-1 pr-2">{e.reference}</td>
                      <td className="py-1 pr-2">{e.location}</td>
                      <td className="py-1 pr-2 text-right text-green-700 font-semibold">{e.direction === 1 ? e.qty : ''}</td>
                      <td className="py-1 pr-2 text-right text-red-700 font-semibold">{e.direction === -1 ? e.qty : ''}</td>
                      <td className="py-1 pr-2 text-right text-gray-600">
                        {e.direction === 0 ? e.qty : ''}
                        {e.unitPrice !== undefined && <div className="text-[9px]">@ {peso(e.unitPrice)}</div>}
                      </td>
                      <td className="py-1 pr-2">{e.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
