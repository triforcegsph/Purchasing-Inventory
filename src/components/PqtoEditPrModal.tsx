import { useState } from 'react';
import { AlertTriangle, Plus, Save, Search, Trash2, X } from 'lucide-react';
import type { ItemMasterRecord, PqtoRecord, PrLineItem, PrRecord } from '../types/erp';
import { StatusBadge } from './SharedUI';
import { pqtoLineToPrLine } from '../utils/prEdit';

type PqtoLine = PqtoRecord['items'][number];

interface PqtoEditPrModalProps {
  pr: PrRecord;
  pqto: PqtoRecord;
  /** PQTO lines pre-selected on the PQTO grid; appended when the modal opens. */
  preselected: PqtoLine[];
  itemMaster?: ItemMasterRecord[];
  blockExceedPqto: boolean;
  onSave: (items: PrLineItem[], addedCount: number) => void;
  onClose: () => void;
}

export function PqtoEditPrModal({
  pr,
  pqto,
  preselected,
  itemMaster = [],
  blockExceedPqto,
  onSave,
  onClose,
}: PqtoEditPrModalProps) {
  const isAlreadyOnPr = (it: { itemCode: string; assignedLocation?: string }, lines: PrLineItem[]) =>
    lines.some(
      (l) =>
        l.itemCode.toLowerCase() === it.itemCode.toLowerCase() &&
        (it.assignedLocation === undefined || l.assignedLocation === it.assignedLocation)
    );

  const [lines, setLines] = useState<PrLineItem[]>(() => {
    const base = pr.items.map((l) => ({ ...l }));
    preselected.forEach((it) => {
      if (!isAlreadyOnPr(it, base)) base.push(pqtoLineToPrLine(it));
    });
    return base;
  });
  const originalCount = pr.items.length;
  const [sourceTab, setSourceTab] = useState<'pqto' | 'catalog'>('pqto');
  const [search, setSearch] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customUom, setCustomUom] = useState('PC/s');
  const [customLocation, setCustomLocation] = useState('Site Central');
  const [customQty, setCustomQty] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const lookup = pqto.items.filter((it) => {
    const q = search.toLowerCase();
    return (
      !q ||
      it.itemCode.toLowerCase().includes(q) ||
      it.description.toLowerCase().includes(q) ||
      (it.section || '').toLowerCase().includes(q)
    );
  });

  const pqtoCodes = new Set(pqto.items.map((i) => i.itemCode.toLowerCase()));
  const catalogLookup = itemMaster.filter((it) => {
    if (it.status !== 'Active') return false;
    const q = search.toLowerCase();
    return (
      !q ||
      it.itemCode.toLowerCase().includes(q) ||
      it.description.toLowerCase().includes(q) ||
      it.category.toLowerCase().includes(q)
    );
  });

  const addCatalogItem = (it: ItemMasterRecord) => {
    const line: PrLineItem = {
      id: `pr-cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemCode: it.itemCode,
      description: it.description,
      uom: it.uom || 'PC/s',
      pqtoQty: 0,
      requestedQty: 1,
      assignedLocation: 'Site Central',
      isNewItem: true,
      systemAssignedCode: it.itemCode,
    };
    setLines((prev) => [...prev, line]);
  };

  const handleAddCustomItem = () => {
    setError(null);
    const code = customCode.trim().toUpperCase() || `NEW-MAT-${Date.now().toString().slice(-4)}`;
    const desc = customDesc.trim();
    if (!desc) {
      setError('Enter a description for the custom item.');
      return;
    }
    const line: PrLineItem = {
      id: `pr-cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemCode: code,
      description: desc,
      uom: customUom.trim() || 'PC/s',
      pqtoQty: 0,
      requestedQty: customQty > 0 ? customQty : 1,
      assignedLocation: customLocation.trim() || 'Site Central',
      isNewItem: true,
      systemAssignedCode: code,
    };
    setLines((prev) => [...prev, line]);
    setCustomCode('');
    setCustomDesc('');
    setCustomQty(1);
  };

  const updateLine = (id: string, patch: Partial<PrLineItem>) =>
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const handleSave = () => {
    setError(null);
    if (lines.length === 0) {
      setError('A PR must keep at least one line item.');
      return;
    }
    const bad = lines.find((l) => !(l.requestedQty > 0));
    if (bad) {
      setError(`Requested qty for ${bad.itemCode} must be greater than 0.`);
      return;
    }
    const exceeded = lines.find((l) => !l.isNewItem && l.requestedQty > l.pqtoQty);
    if (exceeded && blockExceedPqto) {
      setError(
        `Blocked: ${exceeded.itemCode} requested ${exceeded.requestedQty} exceeds PQTO remaining ${exceeded.pqtoQty}.`
      );
      return;
    }
    const added = lines.filter((l) => !pr.items.some((o) => o.id === l.id)).length;
    onSave(lines, added);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-ink-subtle rounded-md shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 bg-ink text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
            <span>Edit PR {pr.prNo} — Add items from {pqto.pqtoNo}</span>
            <StatusBadge status={pr.status} />
          </div>
          <button onClick={onClose} className="p-1 text-slate-300 hover:text-white cursor-pointer" title="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-5 gap-0">
          {/* PQTO + Item Master lookup */}
          <div className="lg:col-span-2 border-b lg:border-b-0 lg:border-r border-line bg-brand-soft p-3 space-y-2">
            <div className="flex items-center gap-1 bg-white border border-line rounded-md p-0.5 text-2xs font-semibold">
              <button
                type="button"
                onClick={() => setSourceTab('pqto')}
                className={`flex-1 py-1 px-2 rounded-md cursor-pointer transition-colors ${
                  sourceTab === 'pqto' ? 'bg-brand text-white' : 'text-ink-muted hover:bg-surface-sunken'
                }`}
              >
                PQTO ({pqto.items.length})
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('catalog')}
                className={`flex-1 py-1 px-2 rounded-md cursor-pointer transition-colors ${
                  sourceTab === 'catalog' ? 'bg-brand text-white' : 'text-ink-muted hover:bg-surface-sunken'
                }`}
              >
                Item Master / Custom ({itemMaster.filter((i) => i.status === 'Active').length})
              </button>
            </div>
            <div className="text-2xs font-semibold text-brand-strong">
              {sourceTab === 'pqto'
                ? 'PQTO items — click + to add to this PR'
                : 'Other Item Master or custom items (flags BOQ approval)'}
            </div>
            <div className="relative">
              <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  sourceTab === 'pqto'
                    ? 'Search code, description, section...'
                    : 'Search Item Master code, description, category...'
                }
                className="w-full h-7 pl-6 pr-2 text-xs border border-line rounded-md bg-white"
              />
            </div>
            {sourceTab === 'pqto' ? (
              <div className="space-y-1 max-h-[55vh] overflow-y-auto">
                {lookup.map((it) => {
                  const rem = Math.max(0, it.pqtoQty - it.prOrderedQty);
                  const onPr = isAlreadyOnPr(it, lines);
                  return (
                    <div
                      key={it.boqItemId}
                      className={`flex items-start gap-2 p-1.5 border rounded-md text-2xs ${
                        onPr ? 'bg-surface-sunken border-line' : 'bg-white border-line'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={onPr}
                        onClick={() => setLines((prev) => [...prev, pqtoLineToPrLine(it)])}
                        className="mt-0.5 p-0.5 rounded-md bg-brand text-white disabled:bg-line cursor-pointer disabled:cursor-default"
                        title={onPr ? 'Already on this PR' : 'Add to PR'}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="font-mono font-semibold">{it.itemCode}</div>
                        <div className="text-ink-muted whitespace-normal break-words">{it.description}</div>
                        <div className="text-2xs text-ink-muted">
                          {it.section ? `${it.section} • ` : ''}
                          {it.assignedLocation} • Rem: {rem} {it.pqtoUom}
                          {onPr && <span className="ml-1 font-semibold text-brand-strong">(on PR)</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="p-2 bg-white border border-line rounded-md space-y-1.5">
                  <div className="text-2xs font-bold uppercase text-ink-muted">Add Custom / Unlisted Item</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={customCode}
                      onChange={(e) => setCustomCode(e.target.value)}
                      placeholder="Item Code (optional)"
                      className="h-7 px-2 text-xs border border-line rounded-md font-mono"
                    />
                    <input
                      value={customUom}
                      onChange={(e) => setCustomUom(e.target.value)}
                      placeholder="UOM (e.g. PC/s)"
                      className="h-7 px-2 text-xs border border-line rounded-md"
                    />
                  </div>
                  <input
                    value={customDesc}
                    onChange={(e) => setCustomDesc(e.target.value)}
                    placeholder="Item description *"
                    className="w-full h-7 px-2 text-xs border border-line rounded-md"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      value={customLocation}
                      onChange={(e) => setCustomLocation(e.target.value)}
                      placeholder="Location"
                      className="col-span-2 h-7 px-2 text-xs border border-line rounded-md"
                    />
                    <input
                      type="number"
                      min={1}
                      value={customQty}
                      onChange={(e) => setCustomQty(Number(e.target.value))}
                      placeholder="Qty"
                      className="h-7 px-2 text-xs border border-line rounded-md text-right"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCustomItem}
                    className="w-full inline-flex items-center justify-center gap-1 py-1 bg-success hover:bg-[#0f5b28] text-white rounded-md text-2xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Custom Item to PR
                  </button>
                </div>
                <div className="space-y-1 max-h-[34vh] overflow-y-auto">
                  {catalogLookup.length === 0 ? (
                    <div className="text-2xs text-ink-muted py-2 text-center">No matching Item Master items.</div>
                  ) : (
                    catalogLookup.map((it) => {
                      const onPr = isAlreadyOnPr({ itemCode: it.itemCode }, lines);
                      const inPqto = pqtoCodes.has(it.itemCode.toLowerCase());
                      return (
                        <div
                          key={it.id}
                          className={`flex items-start gap-2 p-1.5 border rounded-md text-2xs ${
                            onPr ? 'bg-surface-sunken border-line' : 'bg-white border-line'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={onPr}
                            onClick={() => addCatalogItem(it)}
                            className="mt-0.5 p-0.5 rounded-md bg-brand text-white disabled:bg-line cursor-pointer disabled:cursor-default"
                            title={onPr ? 'Already on this PR' : 'Add to PR'}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="font-mono font-semibold">{it.itemCode}</div>
                            <div className="text-ink-muted whitespace-normal break-words">{it.description}</div>
                            <div className="text-2xs text-ink-muted">
                              {it.category} • {it.uom}
                              {inPqto && <span className="ml-1 text-warning font-semibold">(in PQTO)</span>}
                              {onPr && <span className="ml-1 font-semibold text-brand-strong">(on PR)</span>}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* PR lines */}
          <div className="lg:col-span-3 p-3 space-y-2">
            {error && (
              <div className="px-2.5 py-1.5 bg-danger-soft border border-danger-line text-danger rounded-md text-xs font-medium flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> {error}
              </div>
            )}
            {pr.status === 'Rejected' && (
              <div className="px-2.5 py-1.5 bg-[#fff8e1] border border-[#ffe082] text-warning rounded-md text-2xs">
                This PR was rejected. Saving changes returns it to <strong>Draft</strong> so it can be resubmitted.
              </div>
            )}
            <div className="text-2xs font-semibold text-ink-muted">
              PR lines ({lines.length}) — {lines.length - originalCount >= 0 ? `+${lines.length - originalCount}` : lines.length - originalCount} vs. saved
            </div>
            <div className="overflow-x-auto border border-line rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-sunken border-b border-line">
                    <th className="px-2 py-1.5 font-semibold border-r border-line">Item</th>
                    <th className="px-2 py-1.5 font-semibold border-r border-line">Location</th>
                    <th className="px-2 py-1.5 font-semibold border-r border-line text-right">Rem.</th>
                    <th className="px-2 py-1.5 font-semibold border-r border-line text-right">Req. Qty</th>
                    <th className="px-2 py-1.5 font-semibold w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {lines.map((l) => {
                    const isNew = !pr.items.some((o) => o.id === l.id);
                    const exceeds = !l.isNewItem && l.requestedQty > l.pqtoQty;
                    return (
                      <tr key={l.id} className={exceeds ? 'bg-danger-soft' : isNew ? 'bg-success-soft' : 'bg-white'}>
                        <td className="px-2 py-1.5 border-r border-line-soft align-top">
                          <div className="font-mono font-semibold">
                            {l.itemCode}
                            {isNew && <span className="ml-1 text-2xs font-bold text-success uppercase">new</span>}
                            {l.isNewItem && (
                              <span className="ml-1 text-2xs font-bold text-warning uppercase">boq approval</span>
                            )}
                          </div>
                          <div className="text-2xs text-ink-muted whitespace-normal break-words">{l.description}</div>
                        </td>
                        <td className="p-0 border-r border-line-soft align-top">
                          <input
                            value={l.assignedLocation}
                            onChange={(e) => updateLine(l.id, { assignedLocation: e.target.value })}
                            className="w-full px-2 py-1.5 bg-transparent text-xs focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right text-ink-muted border-r border-line-soft align-top">
                          {l.isNewItem ? '—' : `${l.pqtoQty} ${l.uom}`}
                        </td>
                        <td className="p-0 border-r border-line-soft align-top">
                          <input
                            type="number"
                            min={0}
                            value={l.requestedQty}
                            onChange={(e) => updateLine(l.id, { requestedQty: Number(e.target.value) })}
                            className="w-20 ml-auto block px-2 py-1.5 bg-transparent text-right font-semibold text-xs focus:outline-none"
                          />
                        </td>
                        <td className="px-1 py-1.5 text-center align-top">
                          <button
                            type="button"
                            onClick={() => setLines((prev) => prev.filter((x) => x.id !== l.id))}
                            className="text-ink-muted hover:text-danger cursor-pointer"
                            title="Remove line"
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
          </div>
        </div>

        <div className="px-4 py-2.5 border-t border-line bg-surface-sunken flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-white hover:bg-line-soft border border-line rounded-md text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-brand hover:bg-brand-strong text-white rounded-md text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save PR Changes
          </button>
        </div>
      </div>
    </div>
  );
}
