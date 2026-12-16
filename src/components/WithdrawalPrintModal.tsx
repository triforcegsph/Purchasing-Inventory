import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { WithdrawalRecord } from '../types/erp';

interface WithdrawalPrintModalProps {
  withdrawal: WithdrawalRecord;
  onClose: () => void;
}

export function WithdrawalPrintModal({ withdrawal, onClose }: WithdrawalPrintModalProps) {
  const totalQty = withdrawal.items.reduce((sum, it) => sum + it.requestedQty, 0);

  return createPortal(
    <div className="print-only-modal print-modal-backdrop fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="print-modal-container bg-white rounded-md shadow-2xl border border-ink-subtle w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* Top Toolbar (Hidden when printed) */}
        <div className="no-print flex items-center justify-between px-4 py-2.5 bg-ink text-white shrink-0">
          <div className="text-xs font-bold uppercase tracking-wide">
            Material Issuance Slip — <span className="font-mono text-[#4da3ff]">{withdrawal.wdNo}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div id="printable-summary-document" className="p-6 sm:p-8 overflow-y-auto print:overflow-visible print:p-0 text-ink text-xs space-y-5">
          {/* Company / Form Title */}
          <div className="border-b-2 border-ink pb-3 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-2xs font-bold uppercase tracking-widest text-ink-muted">
                Central Warehouse &amp; Site Operations
              </div>
              <h1 className="text-lg font-extrabold uppercase tracking-tight text-ink">
                Material Issuance / Withdrawal Slip
              </h1>
            </div>
            <div className="text-right">
              <div className="text-2xs uppercase text-ink-muted font-semibold">Issuance No.</div>
              <div className="text-base font-mono font-bold text-ink">{withdrawal.wdNo}</div>
              <div className="text-2xs text-ink-muted font-mono">{withdrawal.performedAt}</div>
            </div>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-surface-subtle border border-line p-3 rounded-md">
            <div>
              <div className="text-2xs font-semibold uppercase text-ink-muted">Job / Project No.</div>
              <div className="font-mono font-bold text-ink">{withdrawal.jobNo}</div>
            </div>
            <div>
              <div className="text-2xs font-semibold uppercase text-ink-muted">System Tag</div>
              <div className="font-semibold text-ink">{withdrawal.systemTag}</div>
            </div>
            <div>
              <div className="text-2xs font-semibold uppercase text-ink-muted">Requested By</div>
              <div className="font-semibold text-ink">{withdrawal.requestedBy}</div>
            </div>
            <div>
              <div className="text-2xs font-semibold uppercase text-ink-muted">Stock Status</div>
              <div className="font-bold text-ink">{withdrawal.status}</div>
            </div>
          </div>

          {/* Items Table */}
          <div>
            <table className="w-full text-left border-collapse border border-[#9ca3af] text-xs">
              <thead>
                <tr className="bg-surface-sunken border-b border-[#9ca3af]">
                  <th className="px-2.5 py-2 font-bold border-r border-line w-10 text-center">#</th>
                  <th className="px-2.5 py-2 font-bold border-r border-line">Item Code</th>
                  <th className="px-2.5 py-2 font-bold border-r border-line">Item Description</th>
                  <th className="px-2.5 py-2 font-bold border-r border-line">Destination / Location</th>
                  <th className="px-2.5 py-2 font-bold border-r border-line text-center">UOM</th>
                  <th className="px-2.5 py-2 font-bold text-right">Issued Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {withdrawal.items.map((it, idx) => (
                  <tr key={`${it.itemCode}-${idx}`}>
                    <td className="px-2.5 py-2 text-center font-mono border-r border-line">{idx + 1}</td>
                    <td className="px-2.5 py-2 font-mono font-semibold border-r border-line">{it.itemCode}</td>
                    <td className="px-2.5 py-2 border-r border-line">{it.description}</td>
                    <td className="px-2.5 py-2 border-r border-line">{it.assignedLocation}</td>
                    <td className="px-2.5 py-2 text-center border-r border-line">{it.uom}</td>
                    <td className="px-2.5 py-2 text-right font-mono font-bold">{it.requestedQty}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-surface-subtle border-t border-[#9ca3af] font-bold">
                  <td colSpan={5} className="px-2.5 py-1.5 text-right border-r border-line">
                    Total Issued Quantity:
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono">{totalQty}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Receiver & Signatories Block */}
          <div className="pt-4">
            <div className="text-2xs font-bold uppercase tracking-wide text-ink-muted mb-3">
              Authorization &amp; Receiver Acknowledgment
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
              <div className="border border-line rounded-md p-3 space-y-6">
                <div className="text-2xs font-bold uppercase text-ink-muted">
                  Issued / Released By (Warehouse)
                </div>
                <div className="space-y-1">
                  <div className="border-b border-ink h-7" />
                  <div className="text-2xs text-ink-muted">Signature over Printed Name</div>
                  <div className="text-2xs text-ink-muted pt-1">Date / Time: ___________________</div>
                </div>
              </div>

              <div className="border border-line rounded-md p-3 space-y-6">
                <div className="text-2xs font-bold uppercase text-ink-muted">
                  Approved By (Site / Project Engr.)
                </div>
                <div className="space-y-1">
                  <div className="border-b border-ink h-7" />
                  <div className="text-2xs text-ink-muted">Signature over Printed Name</div>
                  <div className="text-2xs text-ink-muted pt-1">Date / Time: ___________________</div>
                </div>
              </div>

              <div className="border-2 border-ink rounded-md p-3 space-y-4 bg-surface-subtle">
                <div className="text-2xs font-bold uppercase text-ink">
                  Received In Good Order By (Receiver)
                </div>
                <div className="space-y-1">
                  <div className="border-b border-ink h-7" />
                  <div className="text-2xs font-semibold text-ink">Receiver Signature</div>
                  <div className="text-2xs text-ink-muted pt-1">
                    Printed Name: <span className="font-semibold text-ink">{withdrawal.requestedBy}</span>
                  </div>
                  <div className="text-2xs text-ink-muted">Date / Time Received: ___________</div>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#d1d5db] pt-2 flex justify-between text-2xs text-ink-muted">
            <span>Document Ref: {withdrawal.wdNo} • Warehouse Copy / Receiver Copy</span>
            <span>Page 1 of 1</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

