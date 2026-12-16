import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Download, Eye, FileText, Image as ImageIcon, MoreHorizontal, Paperclip, Printer, Trash2, Upload, X } from 'lucide-react';
import type { FileAttachment } from '../types/erp';
import { formatLocalTimestamp } from '../utils/audit';

export function StatusBadge({ status }: { status: string }) {
  const neutral = { pill: 'bg-surface-sunken text-ink-muted', dot: 'bg-ink-subtle' };
  const info = { pill: 'bg-brand-soft text-brand-strong', dot: 'bg-brand' };
  const pending = { pill: 'bg-warning-soft text-warning', dot: 'bg-warning' };
  const good = { pill: 'bg-success-soft text-success', dot: 'bg-success' };
  const bad = { pill: 'bg-danger-soft text-danger', dot: 'bg-danger' };
  const styles: Record<string, { pill: string; dot: string }> = {
    Draft: neutral,
    Posted: info,
    'Linked to PR': info,
    'Pending Approval': pending,
    Approved: good,
    Rejected: bad,
    'Returned to Applicant': bad,
    'Partially Received': pending,
    Completed: good,
    'Converted to PO': good,
    'With Stock': good,
    'Without Stock': bad,
    Issued: info,
  };
  const cfg = styles[status] || neutral;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-medium whitespace-nowrap ${cfg.pill}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      {status}
    </span>
  );
}

export function getPoStageLabel(status: string): { label: string; colorClass: string } {
  switch (status) {
    case 'Pending Approval':
      return { label: 'Waiting for Project Manager Approval', colorClass: 'text-warning' };
    case 'Returned to Applicant':
      return { label: 'Returned to Applicant — Revision Needed', colorClass: 'text-danger' };
    case 'Approved':
      return { label: 'Sent to Receiver (RCV) • In Transit / On Delivery', colorClass: 'text-brand-strong' };
    case 'Partially Received':
      return { label: 'On Delivery — Partially Received at Warehouse', colorClass: 'text-warning' };
    case 'Completed':
      return { label: 'Delivered & Received in Full', colorClass: 'text-success' };
    default:
      return { label: status, colorClass: 'text-ink-muted' };
  }
}

export function getPrStageLabel(
  status: string,
  linkedPo?: { poNo: string; status: string }
): { label: string; colorClass: string } {
  if (linkedPo) {
    const poStage = getPoStageLabel(linkedPo.status);
    return {
      label: `${linkedPo.poNo}: ${poStage.label}`,
      colorClass: poStage.colorClass,
    };
  }
  switch (status) {
    case 'Draft':
      return { label: 'Saved as Draft (Not Submitted)', colorClass: 'text-ink-muted' };
    case 'Pending Approval':
      return { label: 'Waiting for Project Manager Approval', colorClass: 'text-warning' };
    case 'Approved':
      return { label: 'Approved — Ready to Convert to PO', colorClass: 'text-success' };
    case 'Rejected':
      return { label: 'Rejected — Returned to Applicant', colorClass: 'text-danger' };
    case 'Converted to PO':
      return { label: 'Converted to Purchase Order', colorClass: 'text-brand-strong' };
    default:
      return { label: status, colorClass: 'text-ink-muted' };
  }
}

export function getWithdrawalStageLabel(status: string): { label: string; colorClass: string } {
  if (status === 'With Stock') {
    return { label: 'Issued to Site (Stock Deducted)', colorClass: 'text-success' };
  }
  return { label: 'Backordered — Awaiting Warehouse Stock', colorClass: 'text-danger' };
}

interface AttachmentUploaderProps {
  attachments: FileAttachment[];
  onAdd: (file: FileAttachment) => void;
  onRemove: (id: string) => void;
  required?: boolean;
  label?: string;
}

export function AttachmentUploader({
  attachments,
  onAdd,
  onRemove,
  required = true,
  label = 'Attachments (PDF, JPG, PNG, XLSX)',
}: AttachmentUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toUpperCase() || 'OTHER';
    const type: FileAttachment['type'] =
      ext === 'PDF' || ext === 'JPG' || ext === 'PNG' || ext === 'XLSX'
        ? ext
        : ext === 'JPEG'
        ? 'JPG'
        : ext === 'XLS' || ext === 'CSV'
        ? 'XLSX'
        : 'OTHER';

    const baseAttachment: FileAttachment = {
      id: `att-${Date.now()}`,
      name: file.name,
      type,
      size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      uploadedAt: formatLocalTimestamp(),
    };

    if (file.size <= 2 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        onAdd({
          ...baseAttachment,
          dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        });
      };
      reader.readAsDataURL(file);
    } else {
      onAdd(baseAttachment);
    }
    e.target.value = '';
  };

  const addQuickSample = (type: 'PDF' | 'JPG') => {
    onAdd({
      id: `att-${Date.now()}`,
      name:
        type === 'PDF'
          ? `Supporting_Doc_${Math.floor(Math.random() * 900 + 100)}.pdf`
          : `Signed_Scan_${Math.floor(Math.random() * 900 + 100)}.jpg`,
      type,
      size: type === 'PDF' ? '640 KB' : '480 KB',
      uploadedAt: formatLocalTimestamp(),
    });
  };

  return (
    <div className="bg-[#f8f9fa] border border-line rounded-md p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <label className="text-2xs font-semibold text-ink flex items-center gap-1.5">
          <Paperclip className="w-3.5 h-3.5 text-ink-muted" />
          {label}
          {required && <span className="text-danger font-bold">*</span>}
        </label>
        <div className="flex items-center gap-1">
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-1 text-2xs font-medium bg-white border border-line rounded-lg hover:bg-line-soft text-ink cursor-pointer"
          >
            <Upload className="w-3 h-3" /> Browse
          </button>
          <button
            type="button"
            onClick={() => addQuickSample('PDF')}
            className="px-2 py-1 text-2xs font-medium bg-white border border-line rounded-lg hover:bg-line-soft text-brand-strong cursor-pointer"
          >
            + PDF
          </button>
          <button
            type="button"
            onClick={() => addQuickSample('JPG')}
            className="px-2 py-1 text-2xs font-medium bg-white border border-line rounded-lg hover:bg-line-soft text-success cursor-pointer"
          >
            + JPG
          </button>
        </div>
      </div>

      {attachments.length === 0 ? (
        <p className="text-2xs text-ink-muted">
          No file attached.{required ? ' Attachment required.' : ''}
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-1.5 bg-white border border-line rounded-lg px-2 py-1 text-2xs"
            >
              {att.type === 'JPG' || att.type === 'PNG' ? (
                <ImageIcon className="w-3 h-3 text-success" />
              ) : (
                <FileText className="w-3 h-3 text-brand" />
              )}
              <span className="font-medium text-ink">{att.name}</span>
              <span className="text-ink-muted">({att.type}, {att.size})</span>
              <button
                type="button"
                onClick={() => onRemove(att.id)}
                className="text-ink-muted hover:text-danger ml-1 cursor-pointer"
                title="Remove"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface SummaryReportModalProps {
  title: string;
  headers: string[];
  rows: (string | number)[][];
  onClose: () => void;
}

export function SummaryReportModal({ title, headers, rows, onClose }: SummaryReportModalProps) {
  const [generatedAt] = React.useState(() => formatLocalTimestamp());
  const downloadCsv = () => {
    const csvContent = [
      headers.join(','),
      ...rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/\s+/g, '_')}_summary.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadExcel = () => {
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 31) || 'Summary');
    XLSX.writeFile(wb, `${title.toLowerCase().replace(/\s+/g, '_')}_summary.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  return createPortal(
    <div className="print-only-modal print-modal-backdrop fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4">
      <div className="print-modal-container bg-white rounded-md shadow-xl border border-ink-subtle w-full max-w-4xl max-h-[88vh] flex flex-col">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-ink text-white">
          <div className="text-xs font-semibold">
            {title} — Summary Report
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-surface-sunken text-ink text-2xs font-semibold rounded-md cursor-pointer"
              title="Print Summary Report or Save as PDF"
            >
              <Printer className="w-3 h-3 text-brand" /> Print
            </button>
            <button
              onClick={downloadExcel}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-success hover:bg-success text-white text-2xs font-semibold rounded-md cursor-pointer"
              title="Download as Excel (.xlsx)"
            >
              <Download className="w-3 h-3" /> Excel
            </button>
            <button
              onClick={downloadCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand hover:bg-brand-strong text-white text-2xs font-semibold rounded-md cursor-pointer"
            >
              <Download className="w-3 h-3" /> CSV
            </button>
            <button
              onClick={onClose}
              className="p-1 text-ink-subtle hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div id="printable-summary-document" className="p-3 overflow-auto print:overflow-visible print:p-0">
          <div className="hidden print:block mb-3 border-b pb-2">
            <h2 className="text-base font-bold">{title} — Official Summary Report</h2>
            <p className="text-2xs text-ink-muted">Date Generated: {generatedAt}</p>
          </div>
          <table className="w-full text-left border-collapse text-xs print:text-2xs border border-line">
            <thead>
              <tr className="bg-surface-sunken border-b border-line">
                {headers.map((h, i) => (
                  <th key={i} className="px-2.5 py-1.5 print:px-1.5 print:py-1 font-semibold text-ink border-r border-line whitespace-nowrap print:whitespace-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row, idx) => (
                <tr key={idx} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 print:px-1.5 print:py-1 text-ink border-r border-line-soft whitespace-nowrap print:whitespace-normal print:break-words">
                      {cIdx === row.length - 1 && typeof cell === 'string' ? (
                        <StatusBadge status={cell} />
                      ) : (
                        cell
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>,
    document.body
  );
}

function SpreadsheetPreview({ dataUrl }: { dataUrl: string }) {
  const [sheetIdx, setSheetIdx] = useState(0);

  const sheets = useMemo(() => {
    try {
      const base64 = dataUrl.split(',')[1] || '';
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      const wb = XLSX.read(bytes, { type: 'array' });
      return wb.SheetNames.map((name) => ({
        name,
        rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: '' }).slice(0, 100),
      }));
    } catch {
      return [];
    }
  }, [dataUrl]);

  if (sheets.length === 0) {
    return (
      <div className="bg-white border border-line p-6 text-center rounded-md text-xs text-ink-muted w-full">
        Unable to preview this spreadsheet. Click <strong>Download</strong> above to open it.
      </div>
    );
  }

  const activeSheet = sheets[sheetIdx] || sheets[0];

  return (
    <div className="w-full bg-white border border-line rounded-lg overflow-hidden">
      {sheets.length > 1 && (
        <div className="px-3 py-1.5 bg-surface-sunken border-b border-line flex flex-wrap gap-1.5">
          {sheets.map((s, idx) => (
            <button
              key={s.name}
              type="button"
              onClick={() => setSheetIdx(idx)}
              className={`px-2 py-0.5 text-2xs font-semibold rounded-md border cursor-pointer ${
                idx === sheetIdx
                  ? 'bg-brand text-white border-brand'
                  : 'bg-white text-ink border-line'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      <div className="max-h-[50vh] overflow-auto">
        <table className="w-full text-left border-collapse text-2xs">
          <tbody>
            {activeSheet.rows.map((row, rIdx) => (
              <tr key={rIdx} className={rIdx === 0 ? 'bg-surface-sunken font-bold' : rIdx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                <td className="px-2 py-1 border-b border-r border-line text-ink-muted font-mono w-8 text-center">
                  {rIdx + 1}
                </td>
                {(row as unknown[]).map((cell, cIdx) => (
                  <td key={cIdx} className="px-2 py-1 border-b border-r border-line-soft whitespace-nowrap max-w-[220px] truncate">
                    {String(cell ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-3 py-1 bg-surface-subtle border-t border-line text-2xs text-ink-muted">
        Showing up to first {activeSheet.rows.length} rows of {activeSheet.name}
      </div>
    </div>
  );
}

interface AttachmentViewerModalProps {
  docNo: string;
  attachments: FileAttachment[];
  onClose: () => void;
}

export function AttachmentViewerModal({ docNo, attachments, onClose }: AttachmentViewerModalProps) {
  const [selectedId, setSelectedId] = useState(attachments[0]?.id || '');
  const active = attachments.find((a) => a.id === selectedId) || attachments[0];

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-md shadow-xl border border-ink-subtle w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 bg-ink text-white shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Paperclip className="w-3.5 h-3.5 text-[#4da3ff]" />
            <span>Uploaded Attachments — {docNo} ({attachments.length})</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ink-subtle hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-surface-subtle border-b border-line flex flex-wrap gap-1.5">
          {attachments.map((att) => (
            <button
              key={att.id}
              type="button"
              onClick={() => setSelectedId(att.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border cursor-pointer ${
                active?.id === att.id
                  ? 'bg-brand-soft border-brand text-brand-strong font-semibold'
                  : 'bg-white border-line text-ink hover:bg-line-soft'
              }`}
            >
              {att.type === 'JPG' || att.type === 'PNG' ? (
                <ImageIcon className="w-3.5 h-3.5 text-success" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-brand" />
              )}
              <span>{att.name}</span>
              <span className="text-2xs text-ink-muted">({att.size})</span>
            </button>
          ))}
        </div>

        <div className="p-4 overflow-auto flex-1 bg-line-soft flex flex-col items-center justify-center min-h-[280px]">
          {!active ? (
            <p className="text-xs text-ink-muted">No attachments found for this document.</p>
          ) : active.dataUrl ? (
            <div className="w-full space-y-2 flex flex-col items-center">
              <div className="w-full flex items-center justify-between bg-white px-3 py-1.5 border border-line rounded-md text-xs">
                <span className="font-medium text-ink">
                  {active.name} ({active.type}, {active.size}) — Uploaded at {active.uploadedAt}
                </span>
                <a
                  href={active.dataUrl}
                  download={active.name}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand hover:bg-brand-strong text-white text-2xs font-semibold rounded-md"
                >
                  <Download className="w-3 h-3" /> Download
                </a>
              </div>
              {active.type === 'JPG' || active.type === 'PNG' ? (
                <img
                  src={active.dataUrl}
                  alt={active.name}
                  className="max-w-full max-h-[55vh] object-contain border border-line bg-white p-1"
                />
              ) : active.type === 'PDF' ? (
                <iframe
                  src={active.dataUrl}
                  title={active.name}
                  className="w-full h-[55vh] border border-line bg-white"
                />
              ) : active.type === 'XLSX' || /\.(xlsx|xls|csv)$/i.test(active.name) ? (
                <SpreadsheetPreview dataUrl={active.dataUrl} />
              ) : (
                <div className="bg-white border border-line p-6 text-center rounded-md text-xs text-ink-muted">
                  Preview not available for {active.type} files. Click <strong>Download</strong> above to open it.
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white border border-line p-6 rounded-md max-w-md w-full text-center space-y-2">
              <FileText className="w-8 h-8 text-brand mx-auto" />
              <div className="text-xs font-bold text-ink">{active.name}</div>
              <div className="text-2xs text-ink-muted">
                Type: {active.type} • Size: {active.size} • Uploaded: {active.uploadedAt}
              </div>
              <div className="text-2xs text-ink-muted bg-[#f8f9fa] border border-line-soft p-2 rounded-md">
                Sample / Seed attachment metadata attached to {docNo}. Upload a real file via <strong>Browse</strong> to preview or download its contents.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface AttachmentCellButtonProps {
  attachments: FileAttachment[];
  onOpen: () => void;
}

export function AttachmentCellButton({ attachments, onOpen }: AttachmentCellButtonProps) {
  if (!attachments || attachments.length === 0) {
    return <span className="text-ink-muted text-2xs">0 files</span>;
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex items-center gap-1 px-2 py-0.5 bg-brand-soft hover:bg-brand-soft text-brand-strong border border-brand-line rounded-md text-2xs font-semibold cursor-pointer"
      title={attachments.map((a) => a.name).join(', ')}
    >
      <Eye className="w-3 h-3" />
      <span>
        {attachments.length} {attachments.length === 1 ? 'File' : 'Files'}
      </span>
    </button>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-4 py-8 text-center flex flex-col items-center justify-center space-y-2">
      {icon && (
        <div className="w-9 h-9 rounded-full bg-surface-sunken border border-line flex items-center justify-center text-ink-subtle">
          {icon}
        </div>
      )}
      <div className="text-xs font-semibold text-ink">{title}</div>
      {description && <div className="text-2xs text-ink-muted max-w-md mx-auto leading-relaxed">{description}</div>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  subtext,
  icon,
  accent = 'blue',
  progressPct,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  subtext: string;
  icon: React.ReactNode;
  accent?: 'blue' | 'amber' | 'emerald' | 'rose' | 'slate';
  progressPct?: number;
  onClick?: () => void;
}) {
  const accentMap = {
    blue: { bar: 'bg-brand', iconBg: 'bg-brand-soft text-brand border-[#D7E2EE]' },
    amber: { bar: 'bg-warning', iconBg: 'bg-[#FDF6EA] text-[#9A681B] border-[#F0D9AE]' },
    emerald: { bar: 'bg-success', iconBg: 'bg-success-soft text-success border-success-line' },
    rose: { bar: 'bg-danger', iconBg: 'bg-danger-soft text-danger border-[#ECC8C8]' },
    slate: { bar: 'bg-ink-muted', iconBg: 'bg-surface-sunken text-ink-muted border-line' },
  }[accent];

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`group relative overflow-hidden text-left bg-white border border-line-soft rounded-lg p-5 transition-colors ${
        onClick
          ? 'hover:border-brand/40 hover:bg-surface-subtle cursor-pointer'
          : 'cursor-default'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted">
          {label}
        </span>
        <span className="text-ink-subtle opacity-70 shrink-0" aria-hidden="true">
          {icon}
        </span>
      </div>
      <div className="mt-2 text-[32px] leading-10 font-semibold tracking-tight text-ink tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-ink-subtle truncate">{subtext}</div>
      {progressPct !== undefined && (
        <div className="mt-2.5 w-full h-1.5 bg-surface-sunken rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${accentMap.bar}`}
            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
        </div>
      )}
    </button>
  );
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="p-3 space-y-2 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-9 bg-surface-sunken rounded-lg border border-line/60" />
      ))}
    </div>
  );
}

export function PaginationBar({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (next: number) => void;
  onPageSizeChange?: (next: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="px-3 py-2 bg-surface-subtle border-t border-line flex flex-wrap items-center justify-between gap-2 text-2xs text-ink-muted">
      <div>
        Showing <strong className="text-ink">{start}</strong>–
        <strong className="text-ink">{end}</strong> of{' '}
        <strong className="text-ink">{totalItems}</strong>
      </div>
      <div className="flex items-center gap-2">
        {onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-6 px-1.5 bg-white border border-line rounded text-2xs text-[#334155]"
          >
            <option value={10}>10 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
          </select>
        )}
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="px-2 py-0.5 bg-white border border-line rounded text-2xs font-semibold text-[#334155] disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            Prev
          </button>
          <span className="px-1.5 font-mono text-[#334155]">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="px-2 py-0.5 bg-white border border-line rounded text-2xs font-semibold text-[#334155] disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}


export interface MenuAction {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
  hint?: string;
}

/** Neutral toolbar button that opens a short list of related actions. Closes on outside click or Escape. */
export function MenuButton({
  label,
  icon: Icon,
  actions,
  align = 'left',
}: {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  actions: MenuAction[];
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-surface-sunken text-ink border border-line rounded-md text-xs font-medium cursor-pointer"
      >
        {Icon && <Icon className="w-3.5 h-3.5 text-ink-muted" />}
        {label}
        <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-1 z-30 min-w-56 bg-white border border-line rounded-lg shadow-lg py-1`}
        >
          {actions.map((a) => {
            const AIcon = a.icon;
            return (
              <button
                key={a.label}
                type="button"
                role="menuitem"
                title={a.hint}
                onClick={() => {
                  setOpen(false);
                  a.onSelect();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-ink hover:bg-surface-sunken cursor-pointer"
              >
                {AIcon && <AIcon className="w-3.5 h-3.5 text-ink-muted shrink-0" />}
                {a.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}


export interface PipelineStage {
  key: string;
  label: string;
  count: number;
  hint: string;
  tone: 'neutral' | 'pending' | 'good' | 'info';
}

/**
 * A process shown as the sequence it really is (e.g. Draft → Awaiting approval → Approved → On a PO).
 * Each stage is a filter button; the selected stage is highlighted. `aside` sits apart from the sequence
 * for states outside the happy path (e.g. Returned).
 */
export function PipelineStrip({
  label,
  stages,
  activeKey,
  onSelect,
  aside,
}: {
  label: string;
  stages: PipelineStage[];
  activeKey: string | null;
  onSelect: (key: string | null) => void;
  aside?: PipelineStage;
}) {
  const toneText: Record<PipelineStage['tone'], string> = {
    neutral: 'text-ink',
    pending: 'text-warning',
    good: 'text-success',
    info: 'text-brand-strong',
  };
  const stageButton = (st: PipelineStage, extra = '') => {
    const active = activeKey === st.key;
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => onSelect(active ? null : st.key)}
        className={`relative h-full w-full text-left px-5 py-4 cursor-pointer transition-colors ${
          active ? 'bg-brand-soft' : 'hover:bg-surface-subtle'
        } ${extra}`}
      >
        <span className="block text-xs text-ink-muted">{st.label}</span>
        <span className={`block mt-1 text-[30px] leading-9 font-semibold ${st.count > 0 ? toneText[st.tone] : 'text-ink-subtle'}`}>
          {st.count}
        </span>
        <span className="block mt-0.5 text-2xs text-ink-subtle">{st.hint}</span>
        {active && <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-brand" aria-hidden="true" />}
      </button>
    );
  };
  return (
    <section aria-label={label} className="bg-white border border-line-soft rounded-lg overflow-hidden flex flex-col md:flex-row">
      <ol className="flex-1 grid grid-cols-2 md:grid-cols-4">
        {stages.map((st, i) => (
          <li key={st.key} className="relative border-b md:border-b-0 border-line-soft">
            {stageButton(st)}
            {i < stages.length - 1 && (
              <ChevronRight
                aria-hidden="true"
                className="hidden md:block absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 w-5 h-5 p-0.5 rounded-full bg-white border border-line-soft text-ink-subtle"
              />
            )}
          </li>
        ))}
      </ol>
      {aside && (
        <div className="md:w-48 border-t md:border-t-0 md:border-l border-line-soft bg-surface-subtle">
          {stageButton(aside)}
        </div>
      )}
    </section>
  );
}


/**
 * ProcuSure brand: the red mark (cropped from the official logo artwork) plus the two-tone wordmark.
 * The logo file (public/brand/procusure-logo.jpg) is 1344x756 with the mark at roughly x 205-437, y 283-515.
 * Served from public/ rather than imported, so Node-run tests that load this module don't hit a .jpg import.
 */
const PROCUSURE_LOGO_URL = '/brand/procusure-logo.jpg';
export function BrandLogo({
  size = 28,
  showWordmark = true,
  tone = 'dark',
  className = '',
}: {
  size?: number;
  showWordmark?: boolean;
  /** dark: navy text for light backgrounds; light: white text for the navy sign-in panel */
  tone?: 'dark' | 'light';
  className?: string;
}) {
  const scale = size / 232;
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span
        aria-hidden="true"
        className="shrink-0 rounded-[3px]"
        style={{
          width: size,
          height: size,
          backgroundImage: `url(${PROCUSURE_LOGO_URL})`,
          backgroundSize: `${1344 * scale}px ${756 * scale}px`,
          backgroundPosition: `${-205 * scale}px ${-283 * scale}px`,
        }}
      />
      {showWordmark && (
        <span aria-hidden="true" className={`font-semibold tracking-tight whitespace-nowrap ${tone === 'light' ? 'text-white drop-shadow-sm' : 'text-ink'}`} style={{ fontSize: size * 0.6 }}>
          Procu<span style={{ color: tone === 'light' ? '#ffffff' : '#c8202f' }}>Sure</span>
        </span>
      )}
      <span className="sr-only">ProcuSure</span>
    </span>
  );
}

/** Floating bottom-right toast so status messages never push page content down. */
export function FloatingToast({
  kind = 'ok',
  message,
  onDismiss,
}: {
  kind?: 'ok' | 'err';
  message: string;
  onDismiss?: () => void;
}) {
  return createPortal(
    <div
      role="status"
      className={`fixed bottom-20 md:bottom-5 right-4 left-4 sm:left-auto sm:max-w-md z-[60] px-4 py-3 rounded-xl shadow-xl border flex items-center justify-between gap-3 text-xs font-medium ${
        kind === 'ok'
          ? 'bg-white border-success-line text-success'
          : 'bg-white border-danger-line text-danger'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {kind === 'ok' ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 text-success" />
        ) : (
          <AlertTriangle className="w-4 h-4 shrink-0 text-danger" />
        )}
        <span className="leading-snug text-ink">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="p-1 text-ink-subtle hover:text-ink cursor-pointer shrink-0"
          aria-label="Dismiss notification"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>,
    document.body
  );
}

/** Right-side slide-over detail drawer for inspecting PRs, POs, or Inventory records in context. */
export function DetailDrawer({
  title,
  subtitle,
  badge,
  onClose,
  headerActions,
  children,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  onClose: () => void;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-line flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 erp-arch-header flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-semibold tracking-tight text-white">{title}</h2>
              {badge}
            </div>
            {subtitle && <div className="mt-1 text-xs text-slate-200/90">{subtitle}</div>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-canvas">{children}</div>
      </div>
    </div>,
    document.body
  );
}

/** Compact overflow menu (`⋯`) for secondary table row actions. */
export interface RowMenuAction {
  label: string;
  icon?: React.ReactNode;
  danger?: boolean;
  onClick: () => void;
}

export function RowActionMenu({ actions }: { actions: RowMenuAction[] }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; right: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        btnRef.current &&
        !btnRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  if (actions.length === 0) return null;

  const handleToggle = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const estimatedHeight = actions.length * 34 + 12;
      const openUpward = rect.bottom + estimatedHeight > window.innerHeight - 16;
      setCoords({
        top: openUpward ? Math.max(8, rect.top - estimatedHeight - 4) : rect.bottom + 4,
        right: Math.max(8, window.innerWidth - rect.right),
      });
    }
    setOpen((v) => !v);
  };

  return (
    <div className="relative inline-block text-left">
      <button
        ref={btnRef}
        type="button"
        onClick={handleToggle}
        className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-surface-sunken border border-transparent hover:border-line cursor-pointer"
        title="More actions"
        aria-label="More actions"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            style={{ position: 'fixed', top: coords.top, right: coords.right }}
            className="w-44 bg-white border border-line rounded-lg shadow-xl z-[70] py-1 text-xs"
          >
            {actions.map((act, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setOpen(false);
                  act.onClick();
                }}
                className={`w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-surface-sunken cursor-pointer ${
                  act.danger ? 'text-danger' : 'text-ink'
                }`}
              >
                {act.icon}
                <span>{act.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
