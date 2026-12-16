import { useState } from 'react';
import { Download, RotateCcw, Search } from 'lucide-react';
import type { TransactionLog, UserRole } from '../types/erp';
import { TxnLink } from './QuickTrackContext';
import { EmptyState, PaginationBar } from './SharedUI';
import { exportRowsToCsv } from '../utils/exportCsv';
import { ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { sortLogsNewestFirst } from '../utils/audit';

const LOG_COL_DEFAULTS: Record<string, number> = {
  ts: 165,
  user: 210,
  sp: 130,
  mod: 95,
  doc: 160,
  act: 170,
  comments: 380,
};
const LOG_COL_KEYS = Object.keys(LOG_COL_DEFAULTS);

const ROLE_VISIBLE_MODULES: Record<UserRole, string[]> = {
  'Applicant/Requestor': ['BOQ', 'PQTO', 'PR', 'PO', 'WITHDRAWAL', 'SYSTEM', 'SMTP'],
  'REQ Approver':        ['BOQ', 'PQTO', 'PR', 'PO', 'RFQ', 'SYSTEM', 'SMTP'],
  'PO Approver':         ['BOQ', 'PQTO', 'PR', 'PO', 'RFQ', 'INVOICE', 'SYSTEM', 'SMTP'],
  'Warehouse Manager':   ['RECEIVING', 'WITHDRAWAL', 'TRANSFERS', 'PO', 'INVENTORY', 'SYSTEM', 'SMTP'],
  'Purchaser':           ['BOQ', 'PQTO', 'PR', 'PO', 'RFQ', 'VENDOR', 'INVOICE', 'INVENTORY', 'SYSTEM', 'SMTP'],
  'Admin':               ['BOQ', 'PQTO', 'PR', 'PO', 'RFQ', 'VENDOR', 'INVOICE', 'RECEIVING', 'WITHDRAWAL', 'TRANSFERS', 'INVENTORY', 'SYSTEM', 'SMTP'],
};

export function LogsModule({ logs, activeRole }: { logs: TransactionLog[]; activeRole: UserRole }) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const cols = useColumnWidths('logs-grid', LOG_COL_DEFAULTS);

  const th = (key: string, label: string, extra = '') => (
    <th className={`relative px-2.5 py-1.5 font-semibold border-r border-line ${extra}`}>
      <div className="truncate">{label}</div>
      <ColumnResizer onMouseDown={cols.startResize(key)} />
    </th>
  );

  const visibleModules = ROLE_VISIBLE_MODULES[activeRole];
  const roleLogs = sortLogsNewestFirst(logs).filter((l) => visibleModules.includes(l.module.toUpperCase()));

  const filtered = roleLogs.filter(
    (l) =>
      l.docNo.toLowerCase().includes(query.toLowerCase()) ||
      l.spName.toLowerCase().includes(query.toLowerCase()) ||
      l.adminOrUser.toLowerCase().includes(query.toLowerCase()) ||
      l.comments.toLowerCase().includes(query.toLowerCase()) ||
      l.module.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="bg-white border border-line rounded-lg">
      <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-ink">
            Audit trail
          </span>
          <span className="px-1.5 py-0.5 text-2xs font-semibold bg-brand-soft text-brand-strong border border-brand-line rounded-md">
            {activeRole}
          </span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter SP Name, Doc No, User..."
              className="w-full h-7 pl-7 pr-2 text-xs border border-line rounded-md bg-white"
            />
          </div>
          <button
            type="button"
            onClick={cols.resetWidths}
            className="inline-flex items-center gap-1 h-7 px-2.5 bg-white hover:bg-line-soft border border-line rounded-md text-xs font-medium text-ink cursor-pointer shrink-0"
            title="Reset column widths"
          >
            <RotateCcw className="w-3 h-3" /> Reset columns
          </button>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                'transaction-audit-logs.csv',
                ['Timestamp', 'User', 'SP Name', 'Module', 'Doc No', 'Action', 'Comments'],
                filtered.map((l) => [l.timestamp, l.adminOrUser, l.spName, l.module, l.docNo, l.action, l.comments])
              )
            }
            className="inline-flex items-center gap-1 h-7 px-2.5 bg-white hover:bg-line-soft border border-line rounded-md text-xs font-semibold text-ink cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-success" /> Export CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table
          className="text-left border-collapse text-xs min-w-full"
          style={{ tableLayout: 'fixed', width: cols.totalWidth(LOG_COL_KEYS) }}
        >
          <colgroup>{cols.colEls(LOG_COL_KEYS)}</colgroup>
          <thead>
            <tr className="bg-surface-sunken border-b border-line text-ink">
              {th('ts', 'Date & Time')}
              {th('user', 'Admin / User')}
              {th('sp', 'SP Name')}
              {th('mod', 'Module')}
              {th('doc', 'Doc No.')}
              {th('act', 'Action')}
              <th className="px-2.5 py-1.5 font-semibold">Comments</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <EmptyState
                    title="No audit logs found"
                    description="Try clearing your search filter to see all recorded transactions."
                  />
                </td>
              </tr>
            ) : (
              filtered.slice((page - 1) * pageSize, page * pageSize).map((log, idx) => (
                <tr key={log.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                  <td className="px-2.5 py-1.5 font-mono text-ink-muted border-r border-line-soft whitespace-nowrap">{log.timestamp}</td>
                  <td className="px-2.5 py-1.5 font-medium border-r border-line-soft">{log.adminOrUser}</td>
                  <td className="px-2.5 py-1.5 font-mono text-brand-strong border-r border-line-soft">{log.spName || '—'}</td>
                  <td className="px-2.5 py-1.5 font-semibold border-r border-line-soft">{log.module}</td>
                  <td className="px-2.5 py-1.5 font-mono text-brand-strong border-r border-line-soft">
                    <TxnLink docNo={log.docNo} />
                  </td>
                  <td className="px-2.5 py-1.5 font-medium border-r border-line-soft">{log.action}</td>
                  <td className="px-2.5 py-1.5 text-ink-muted">{log.comments}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <PaginationBar
        totalItems={filtered.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(n) => {
          setPageSize(n);
          setPage(1);
        }}
      />
    </div>
  );
}
