import { useState } from 'react';
import { AlertTriangle, Plus, Save, Search, Trash2, X } from 'lucide-react';
import type { PqtoRecord, PrLineItem, PrRecord } from '../types/erp';
import { StatusBadge } from './SharedUI';
import { pqtoLineToPrLine } from '../utils/prEdit';

type PqtoLine = PqtoRecord['items'][number];

interface PqtoEditPrModalProps {
  pr: PrRecord;
  pqto: PqtoRecord;
  /** PQTO lines pre-selected on the PQTO grid; appended when the modal opens. */
  preselected: PqtoLine[];
  blockExceedPqto: boolean;
  onSave: (items: PrLineItem[], addedCount: number) => void;
  onClose: () => void;
}

export function PqtoEditPrModal({ pr, pqto, preselected, blockExceedPqto, onSave, onClose }: PqtoEditPrModalProps) {
  const isAlreadyOnPr = (it: PqtoLine, lines: PrLineItem[]) =>
    lines.some((l) => l.itemCode === it.itemCode && l.assignedLocation === it.assignedLocation);

  const [lines, setLines] = useState<PrLineItem[]>(() => {
    const base = pr.items.map((l) => ({ ...l }));
    preselected.forEach((it) => {
      if (!isAlreadyOnPr(it, base)) base.push(pqtoLineToPrLine(it));
    });
    return base;
  });
  const originalCount = pr.items.length;
  const [search, setSearch] = useState('');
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
      <div className="bg-white border border-[#8d96a0] rounded-[2px] shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 bg-[#23262b] text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
            <span>Edit PR {pr.prNo} — Add items from {pqto.pqtoNo}</span>
            <StatusBadge status={pr.status} />
          </div>
          <button onClick={onClose} className="p-1 text-slate-300 hover:text-white cursor-pointer" title="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-5 gap-0">
          {/* PQTO lookup */}
          <div className="lg:col-span-2 border-b lg:border-b-0 lg:border-r border-[#cfd5dc] bg-[#f4f8ff] p-3 space-y-2">
            <div className="text-[11px] font-semibold text-[#004a99]">PQTO items — click + to add to this PR</div>
            <div className="relative">
              <Search className="w-3 h-3 text-[#6b7280] absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code, description, section..."
                className="w-full h-7 pl-6 pr-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
            </div>
            <div className="space-y-1 max-h-[55vh] overflow-y-auto">
              {lookup.map((it) => {
                const rem = Math.max(0, it.pqtoQty - it.prOrderedQty);
                const onPr = isAlreadyOnPr(it, lines);
                return (
                  <div
                    key={it.boqItemId}
                    className={`flex items-start gap-2 p-1.5 border rounded-[2px] text-[11px] ${
                      onPr ? 'bg-[#eef2f6] border-[#d5dbe2]' : 'bg-white border-[#cfd5dc]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={onPr}
                      onClick={() => setLines((prev) => [...prev, pqtoLineToPrLine(it)])}
                      className="mt-0.5 p-0.5 rounded-[2px] bg-[#0072ed] text-white disabled:bg-[#cfd5dc] cursor-pointer disabled:cursor-default"
                      title={onPr ? 'Already on this PR' : 'Add to PR'}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="font-mono font-semibold">{it.itemCode}</div>
                      <div className="text-[#495057] whitespace-normal break-words">{it.description}</div>
                      <div className="text-[10px] text-[#6b7280]">
                        {it.section ? `${it.section} • ` : ''}
                        {it.assignedLocation} • Rem: {rem} {it.pqtoUom}
                        {onPr && <span className="ml-1 font-semibold text-[#005ec4]">(on PR)</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* PR lines */}
          <div className="lg:col-span-3 p-3 space-y-2">
            {error && (
              <div className="px-2.5 py-1.5 bg-[#fce8e6] border border-[#f5c2c0] text-[#c5221f] rounded-[2px] text-xs font-medium flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> {error}
              </div>
            )}
            {pr.status === 'Rejected' && (
              <div className="px-2.5 py-1.5 bg-[#fff8e1] border border-[#ffe082] text-[#8d6e00] rounded-[2px] text-[11px]">
                This PR was rejected. Saving changes returns it to <strong>Draft</strong> so it can be resubmitted.
              </div>
            )}
            <div className="text-[11px] font-semibold text-[#495057]">
              PR lines ({lines.length}) — {lines.length - originalCount >= 0 ? `+${lines.length - originalCount}` : lines.length - originalCount} vs. saved
            </div>
            <div className="overflow-x-auto border border-[#cfd5dc] rounded-[2px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#eef2f6] border-b border-[#cfd5dc]">
                    <th className="px-2 py-1.5 font-semibold border-r border-[#d5dbe2]">Item</th>
                    <th className="px-2 py-1.5 font-semibold border-r border-[#d5dbe2]">Location</th>
                    <th className="px-2 py-1.5 font-semibold border-r border-[#d5dbe2] text-right">Rem.</th>
                    <th className="px-2 py-1.5 font-semibold border-r border-[#d5dbe2] text-right">Req. Qty</th>
                    <th className="px-2 py-1.5 font-semibold w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e8ec]">
                  {lines.map((l) => {
                    const isNew = !pr.items.some((o) => o.id === l.id);
                    const exceeds = !l.isNewItem && l.requestedQty > l.pqtoQty;
                    return (
                      <tr key={l.id} className={exceeds ? 'bg-[#fce8e6]' : isNew ? 'bg-[#e6f4ea]' : 'bg-white'}>
                        <td className="px-2 py-1.5 border-r border-[#e5e8ec] align-top">
                          <div className="font-mono font-semibold">
                            {l.itemCode}
                            {isNew && <span className="ml-1 text-[9px] font-bold text-[#137333] uppercase">new</span>}
                          </div>
                          <div className="text-[11px] text-[#495057] whitespace-normal break-words">{l.description}</div>
                        </td>
                        <td className="p-0 border-r border-[#e5e8ec] align-top">
                          <input
                            value={l.assignedLocation}
                            onChange={(e) => updateLine(l.id, { assignedLocation: e.target.value })}
                            className="w-full px-2 py-1.5 bg-transparent text-xs focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right text-[#5c646d] border-r border-[#e5e8ec] align-top">
                          {l.isNewItem ? '—' : `${l.pqtoQty} ${l.uom}`}
                        </td>
                        <td className="p-0 border-r border-[#e5e8ec] align-top">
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
                            className="text-[#6b7280] hover:text-[#d5002b] cursor-pointer"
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

        <div className="px-4 py-2.5 border-t border-[#cfd5dc] bg-[#f4f6f8] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-white hover:bg-[#eef0f3] border border-[#b9c0c8] rounded-[2px] text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#0072ed] hover:bg-[#005ec4] text-white rounded-[2px] text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save PR Changes
          </button>
        </div>
      </div>
    </div>
  );
}
