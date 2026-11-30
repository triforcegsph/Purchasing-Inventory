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
      <div className="print-modal-container bg-white rounded-[2px] shadow-2xl border border-[#8d96a0] w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* Top Toolbar (Hidden when printed) */}
        <div className="no-print flex items-center justify-between px-4 py-2.5 bg-[#23262b] text-white shrink-0">
          <div className="text-xs font-bold uppercase tracking-wide">
            Material Issuance Slip — <span className="font-mono text-[#4da3ff]">{withdrawal.wdNo}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#0072ed] hover:bg-[#005ec4] text-white text-xs font-semibold rounded-[2px] cursor-pointer"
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
        <div id="printable-summary-document" className="p-6 sm:p-8 overflow-y-auto print:overflow-visible print:p-0 text-[#111827] text-xs space-y-5">
          {/* Company / Form Title */}
          <div className="border-b-2 border-[#1f2328] pb-3 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#4b5563]">
                Central Warehouse &amp; Site Operations
              </div>
              <h1 className="text-lg font-extrabold uppercase tracking-tight text-[#111827]">
                Material Issuance / Withdrawal Slip
              </h1>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase text-[#4b5563] font-semibold">Issuance No.</div>
              <div className="text-base font-mono font-bold text-[#111827]">{withdrawal.wdNo}</div>
              <div className="text-[11px] text-[#4b5563] font-mono">{withdrawal.performedAt}</div>
            </div>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#f8fafc] border border-[#cfd5dc] p-3 rounded-[2px]">
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#6b7280]">Job / Project No.</div>
              <div className="font-mono font-bold text-[#111827]">{withdrawal.jobNo}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#6b7280]">System Tag</div>
              <div className="font-semibold text-[#111827]">{withdrawal.systemTag}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#6b7280]">Requested By</div>
              <div className="font-semibold text-[#111827]">{withdrawal.requestedBy}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#6b7280]">Stock Status</div>
              <div className="font-bold text-[#111827]">{withdrawal.status}</div>
            </div>
          </div>

          {/* Items Table */}
          <div>
            <table className="w-full text-left border-collapse border border-[#9ca3af] text-xs">
              <thead>
                <tr className="bg-[#eef2f6] border-b border-[#9ca3af]">
                  <th className="px-2.5 py-2 font-bold border-r border-[#cbd5e1] w-10 text-center">#</th>
                  <th className="px-2.5 py-2 font-bold border-r border-[#cbd5e1]">Item Code</th>
                  <th className="px-2.5 py-2 font-bold border-r border-[#cbd5e1]">Item Description</th>
                  <th className="px-2.5 py-2 font-bold border-r border-[#cbd5e1]">Destination / Location</th>
                  <th className="px-2.5 py-2 font-bold border-r border-[#cbd5e1] text-center">UOM</th>
                  <th className="px-2.5 py-2 font-bold text-right">Issued Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#cbd5e1]">
                {withdrawal.items.map((it, idx) => (
                  <tr key={`${it.itemCode}-${idx}`}>
                    <td className="px-2.5 py-2 text-center font-mono border-r border-[#cbd5e1]">{idx + 1}</td>
                    <td className="px-2.5 py-2 font-mono font-semibold border-r border-[#cbd5e1]">{it.itemCode}</td>
                    <td className="px-2.5 py-2 border-r border-[#cbd5e1]">{it.description}</td>
                    <td className="px-2.5 py-2 border-r border-[#cbd5e1]">{it.assignedLocation}</td>
                    <td className="px-2.5 py-2 text-center border-r border-[#cbd5e1]">{it.uom}</td>
                    <td className="px-2.5 py-2 text-right font-mono font-bold">{it.requestedQty}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#f8fafc] border-t border-[#9ca3af] font-bold">
                  <td colSpan={5} className="px-2.5 py-1.5 text-right border-r border-[#cbd5e1]">
                    Total Issued Quantity:
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono">{totalQty}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Receiver & Signatories Block */}
          <div className="pt-4">
            <div className="text-[10px] font-bold uppercase tracking-wide text-[#4b5563] mb-3">
              Authorization &amp; Receiver Acknowledgment
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
              <div className="border border-[#cfd5dc] rounded-[2px] p-3 space-y-6">
                <div className="text-[10px] font-bold uppercase text-[#4b5563]">
                  Issued / Released By (Warehouse)
                </div>
                <div className="space-y-1">
                  <div className="border-b border-[#1f2328] h-7" />
                  <div className="text-[10px] text-[#4b5563]">Signature over Printed Name</div>
                  <div className="text-[10px] text-[#6b7280] pt-1">Date / Time: ___________________</div>
                </div>
              </div>

              <div className="border border-[#cfd5dc] rounded-[2px] p-3 space-y-6">
                <div className="text-[10px] font-bold uppercase text-[#4b5563]">
                  Approved By (Site / Project Engr.)
                </div>
                <div className="space-y-1">
                  <div className="border-b border-[#1f2328] h-7" />
                  <div className="text-[10px] text-[#4b5563]">Signature over Printed Name</div>
                  <div className="text-[10px] text-[#6b7280] pt-1">Date / Time: ___________________</div>
                </div>
              </div>

              <div className="border-2 border-[#1f2328] rounded-[2px] p-3 space-y-4 bg-[#fafbfd]">
                <div className="text-[10px] font-bold uppercase text-[#111827]">
                  Received In Good Order By (Receiver)
                </div>
                <div className="space-y-1">
                  <div className="border-b border-[#1f2328] h-7" />
                  <div className="text-[10px] font-semibold text-[#111827]">Receiver Signature</div>
                  <div className="text-[10px] text-[#4b5563] pt-1">
                    Printed Name: <span className="font-semibold text-[#111827]">{withdrawal.requestedBy}</span>
                  </div>
                  <div className="text-[10px] text-[#6b7280]">Date / Time Received: ___________</div>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#d1d5db] pt-2 flex justify-between text-[10px] text-[#6b7280]">
            <span>Document Ref: {withdrawal.wdNo} • Warehouse Copy / Receiver Copy</span>
            <span>Page 1 of 1</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

