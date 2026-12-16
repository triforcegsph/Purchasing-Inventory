import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Eye,
  FileBarChart2,
  FilePlus2,
  Filter,
  Package,
  Plus,
  Search,
  Send,
  ShoppingCart,
  Trash2,
  Upload,
  User,
  XCircle,
} from 'lucide-react';
import type {
  FileAttachment,
  ItemMasterRecord,
  PoRecord,
  PqtoRecord,
  PrLineItem,
  PrRecord,
  RequiredFieldConfig,
  TransactionLog,
  UserRole,
} from '../types/erp';
import {
  AttachmentCellButton,
  AttachmentUploader,
  AttachmentViewerModal,
  EmptyState,
  KpiCard,
  PaginationBar,
  StatusBadge,
  SummaryReportModal,
} from './SharedUI';
import { LiveTypeAhead } from './workflow/LiveTypeAhead';
import { TxnLink } from './QuickTrackContext';
import { AutoGrowTextarea, ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { exportRowsToExcel } from '../utils/exportCsv';
import { parseSpreadsheetFile, pickCell } from '../utils/excelUpload';
import { PqtoEditPrModal } from './PqtoEditPrModal';
import { PR_EDITABLE_STATUSES } from '../utils/prEdit';
import { nextDocNo } from '../utils/docNumbers';

const PR_COL_DEFAULTS: Record<string, number> = {
  code: 135,
  desc: 300,
  loc: 150,
  rem: 100,
  qty: 100,
  uom: 65,
  price: 110,
  sub: 115,
  val: 145,
  action: 55,
};
const PR_COL_KEYS = Object.keys(PR_COL_DEFAULTS);

const PR_REG_COL_DEFAULTS: Record<string, number> = {
  prNo: 135,
  date: 125,
  project: 155,
  requestor: 145,
  items: 95,
  amount: 125,
  status: 145,
  action: 235,
};
const PR_REG_COL_KEYS = Object.keys(PR_REG_COL_DEFAULTS);

type SortField = 'prNo' | 'createdAt' | 'jobNo' | 'applicant' | 'items' | 'estimatedAmount' | 'status';

interface PrModuleProps {
  pqtos: PqtoRecord[];
  prs: PrRecord[];
  /** Every existing number of this document type (unfiltered), for sequential numbering. */
  existingDocNos?: string[];
  setPrs: React.Dispatch<React.SetStateAction<PrRecord[]>>;
  pos?: PoRecord[];
  logs?: TransactionLog[];
  itemMaster?: ItemMasterRecord[];
  businessUnit?: string;
  config: RequiredFieldConfig;
  activeRole: UserRole;
  requesterName?: string;
  pendingRequestCount?: number;
  maxPendingRequests?: number;
  initialPqtoNo?: string;
  allRefDocNos?: string[];
  canNavigateToPo?: boolean;
  onApprovePr: (prId: string) => void;
  onRejectPr?: (prId: string, comments: string) => void;
  onNavigateToPo: (prNo: string) => void;
  onAddLog: (module: string, docNo: string, action: string, comments: string) => void;
}

export function PrModule({
  pqtos,
  prs,
  existingDocNos,
  setPrs,
  pos = [],
  logs = [],
  itemMaster = [],
  businessUnit = 'PROJ-TWRB',
  config,
  activeRole,
  requesterName = 'Engr. John Doe',
  pendingRequestCount = 0,
  maxPendingRequests = 3,
  initialPqtoNo,
  allRefDocNos,
  canNavigateToPo = true,
  onApprovePr,
  onRejectPr,
  onNavigateToPo,
  onAddLog,
}: PrModuleProps) {
  // View mode: list (management), create (new PR form), detail (PR details & timeline)
  const [viewMode, setViewMode] = useState<'list' | 'create' | 'detail'>(
    initialPqtoNo ? 'create' : 'list'
  );
  const [detailPrId, setDetailPrId] = useState<string | null>(null);

  // Table search, filters, sorting, pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | '7D' | '30D'>('ALL');
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Create form state
  const [selectedPqtoNo, setSelectedPqtoNo] = useState(initialPqtoNo || pqtos[0]?.pqtoNo || '');
  const [pqtoSearch, setPqtoSearch] = useState('');
  const refDocNo = (() => {
    const refs = allRefDocNos && allRefDocNos.length > 0 ? allRefDocNos : prs.map((p) => p.refDocNo);
    const maxNum = refs.reduce((max, r) => {
      const m = /^REF-REQ-(\d+)$/i.exec(r.trim());
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    return `REF-REQ-${String(maxNum + 1).padStart(3, '0')}`;
  })();
  const [jobNo, setJobNo] = useState('JOB-2026-884');
  const [spName, setSpName] = useState('SP-MECH-ALPHA');
  const [requiredDate, setRequiredDate] = useState('');
  const [purpose, setPurpose] = useState('');
  const [remarks, setRemarks] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);

  const itemCostMap = useMemo(() => {
    const map = new Map<string, number>();
    itemMaster.forEach((im) => {
      if (typeof im.unitCost === 'number' && im.unitCost > 0) {
        map.set(im.itemCode.toUpperCase(), im.unitCost);
      }
    });
    return map;
  }, [itemMaster]);

  const [draftItems, setDraftItems] = useState<PrLineItem[]>(() => {
    const pq = pqtos.find((p) => p.pqtoNo === (initialPqtoNo || pqtos[0]?.pqtoNo));
    if (!pq) return [];
    return pq.items.slice(0, 2).map((it, idx) => ({
      id: `draft-pr-${idx}`,
      itemCode: it.itemCode,
      description: it.description,
      uom: it.pqtoUom,
      pqtoQty: Math.max(0, it.pqtoQty - it.prOrderedQty),
      requestedQty: Math.min(4, Math.max(1, it.pqtoQty - it.prOrderedQty)),
      assignedLocation: it.assignedLocation,
      estimatedUnitPrice: itemCostMap.get(it.itemCode.toUpperCase()) ?? 0,
    }));
  });

  // Modals & feedback
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [viewingAttachments, setViewingAttachments] = useState<{
    docNo: string;
    attachments: FileAttachment[];
  } | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [editingPrId, setEditingPrId] = useState<string | null>(null);
  const editingPr = editingPrId ? prs.find((p) => p.id === editingPrId) : undefined;
  const editingPrPqto = editingPr
    ? pqtos.find((pq) => pq.pqtoNo === editingPr.pqtoNo) || pqtos[0]
    : undefined;
  const [rejectTargetPr, setRejectTargetPr] = useState<PrRecord | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const activePqto = pqtos.find((p) => p.pqtoNo === selectedPqtoNo) || pqtos[0];
  const cols = useColumnWidths('pr-lines', PR_COL_DEFAULTS);
  const regCols = useColumnWidths('pr-register', PR_REG_COL_DEFAULTS);

  const getLineUnitPrice = (it: PrLineItem) =>
    typeof it.estimatedUnitPrice === 'number'
      ? it.estimatedUnitPrice
      : itemCostMap.get(it.itemCode.toUpperCase()) ?? 0;

  const getPrEstimatedAmount = (pr: PrRecord) =>
    pr.items.reduce((sum, it) => sum + it.requestedQty * getLineUnitPrice(it), 0);

  // Summary counts from actual PRs
  const totalPrCount = prs.length;
  const pendingApprovalCount = prs.filter((p) => p.status === 'Pending Approval').length;
  const draftCount = prs.filter((p) => p.status === 'Draft').length;
  const approvedCount = prs.filter(
    (p) => p.status === 'Approved' || p.status === 'Converted to PO'
  ).length;
  const convertedCount = prs.filter((p) => p.status === 'Converted to PO').length;
  const rejectedCount = prs.filter((p) => p.status === 'Rejected').length;

  const uniqueProjects = useMemo(
    () => Array.from(new Set(prs.map((p) => p.jobNo).filter(Boolean))),
    [prs]
  );

  // Filtered & sorted PRs
  const filteredPrs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    const list = prs.filter((pr) => {
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'APPROVED_ALL') {
          if (pr.status !== 'Approved' && pr.status !== 'Converted to PO') return false;
        } else if (pr.status !== statusFilter) {
          return false;
        }
      }
      if (projectFilter !== 'ALL' && pr.jobNo !== projectFilter) return false;
      if (dateFilter !== 'ALL') {
        const prDateStr = pr.createdAt.slice(0, 10);
        if (dateFilter === 'TODAY' && prDateStr !== todayStr) return false;
        if (dateFilter === '7D' || dateFilter === '30D') {
          const days = dateFilter === '7D' ? 7 : 30;
          const prTime = new Date(prDateStr).getTime();
          if (!Number.isNaN(prTime)) {
            const diffDays = (now.getTime() - prTime) / (1000 * 60 * 60 * 24);
            if (diffDays > days) return false;
          }
        }
      }
      if (q) {
        const matches =
          pr.prNo.toLowerCase().includes(q) ||
          pr.refDocNo.toLowerCase().includes(q) ||
          pr.pqtoNo.toLowerCase().includes(q) ||
          pr.jobNo.toLowerCase().includes(q) ||
          pr.applicant.toLowerCase().includes(q) ||
          (pr.boqNo || '').toLowerCase().includes(q) ||
          pr.items.some(
            (it) =>
              it.itemCode.toLowerCase().includes(q) ||
              it.description.toLowerCase().includes(q)
          );
        if (!matches) return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'prNo') cmp = a.prNo.localeCompare(b.prNo);
      else if (sortField === 'createdAt') cmp = a.createdAt.localeCompare(b.createdAt);
      else if (sortField === 'jobNo') cmp = a.jobNo.localeCompare(b.jobNo);
      else if (sortField === 'applicant') cmp = a.applicant.localeCompare(b.applicant);
      else if (sortField === 'items') cmp = a.items.length - b.items.length;
      else if (sortField === 'estimatedAmount')
        cmp = getPrEstimatedAmount(a) - getPrEstimatedAmount(b);
      else if (sortField === 'status') cmp = a.status.localeCompare(b.status);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [prs, searchQuery, statusFilter, projectFilter, dateFilter, sortField, sortDir, itemCostMap]);

  const totalPages = Math.max(1, Math.ceil(filteredPrs.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pagedPrs = filteredPrs.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'createdAt' ? 'desc' : 'asc');
    }
  };

  const th = (key: string, label: string, extra = '') => (
    <th className={`relative px-2.5 py-2 font-medium border-r border-slate-200 ${extra}`}>
      <div className="truncate">{label}</div>
      <ColumnResizer onMouseDown={cols.startResize(key)} />
    </th>
  );

  const filteredPqtoLookup =
    activePqto?.items.filter(
      (it) =>
        it.itemCode.toLowerCase().includes(pqtoSearch.toLowerCase()) ||
        it.description.toLowerCase().includes(pqtoSearch.toLowerCase())
    ) || [];

  const copyFromPqtoItem = (it: PqtoRecord['items'][number]) => {
    const remaining = Math.max(0, it.pqtoQty - it.prOrderedQty);
    setDraftItems((prev) => [
      ...prev,
      {
        id: `pr-line-${Date.now()}-${Math.random()}`,
        itemCode: it.itemCode,
        description: it.description,
        uom: it.pqtoUom,
        pqtoQty: remaining,
        requestedQty: remaining > 0 ? Math.min(2, remaining) : 1,
        assignedLocation: it.assignedLocation,
        estimatedUnitPrice: itemCostMap.get(it.itemCode.toUpperCase()) ?? 0,
      },
    ]);
  };

  const addNewItemNotInBoq = () => {
    const sysCode = `SYS-NEW-${Math.floor(Math.random() * 900 + 100)}`;
    setDraftItems((prev) => [
      ...prev,
      {
        id: `pr-new-${Date.now()}`,
        itemCode: sysCode,
        description: 'Gasket Ring, EPDM Full-Face - 100mm (New Item)',
        uom: 'PC/s',
        pqtoQty: 0,
        requestedQty: 10,
        assignedLocation: 'Zone D - Rooftop',
        estimatedUnitPrice: 0,
        isNewItem: true,
        systemAssignedCode: sysCode,
      },
    ]);
    setSuccessMsg(`Added ${sysCode}. Requires approval before permanent BOQ/PQTO posting.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleExtractPrExcel = (targetPr?: PrRecord) => {
    const prNo = targetPr?.prNo || '';
    const ref = targetPr?.refDocNo || refDocNo;
    const pqto = targetPr?.pqtoNo || activePqto?.pqtoNo || '';
    const sourceItems = targetPr ? targetPr.items : draftItems;
    if (sourceItems.length === 0) {
      setErrorMsg('No line items to extract to Excel.');
      return;
    }
    const headers = [
      'PR No.',
      'Ref Doc No.',
      'PQTO No.',
      'Item Code',
      'Description',
      'UOM',
      'PQTO Qty',
      'Requested Qty',
      'Assigned Location',
    ];
    const rows = sourceItems.map((it) => [
      prNo,
      ref,
      pqto,
      it.itemCode,
      it.description,
      it.uom,
      it.pqtoQty,
      it.requestedQty,
      it.assignedLocation,
    ]);
    const filename = prNo ? `${prNo}-extract.xlsx` : `PR-draft-${ref || 'extract'}.xlsx`;
    exportRowsToExcel(filename, 'PR Items', headers, rows);
    setSuccessMsg(`Extracted ${rows.length} line item(s) to ${filename}.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleActivityUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const { rows } = await parseSpreadsheetFile(file);
      if (rows.length === 0) {
        setErrorMsg('Uploaded spreadsheet has no data rows.');
        return;
      }

      const firstPrNo = rows.map((r) => pickCell(r, ['prno', 'pr'])).find(Boolean) || '';
      const firstRef =
        rows.map((r) => pickCell(r, ['refdocno', 'refdoc', 'reference', 'prref'])).find(Boolean) ||
        '';
      const parsed: PrLineItem[] = [];
      rows.forEach((r, idx) => {
        const itemCode = pickCell(r, ['itemcode', 'code', 'item']).toUpperCase();
        const description = pickCell(r, ['description', 'desc', 'itemdescription']);
        if (!itemCode || !description) return;
        const uom = pickCell(r, ['uom', 'pqtouom', 'boquom']) || 'PC/s';
        const pqtoQtyRaw = Number(pickCell(r, ['pqtoqty', 'boqqty']) || 0);
        const reqQtyRaw = Number(pickCell(r, ['requestedqty', 'qty']) || pqtoQtyRaw || 1);
        const requestedQty = Number.isFinite(reqQtyRaw) && reqQtyRaw > 0 ? reqQtyRaw : 1;
        const pqtoQty = Number.isFinite(pqtoQtyRaw) && pqtoQtyRaw >= 0 ? pqtoQtyRaw : requestedQty;
        const assignedLocation =
          pickCell(r, ['assignedlocation', 'location']) || 'Site Central Laydown Yard';
        parsed.push({
          id: `pr-upl-${Date.now()}-${idx}`,
          itemCode,
          description,
          uom,
          pqtoQty,
          requestedQty,
          assignedLocation,
          estimatedUnitPrice: itemCostMap.get(itemCode) ?? 0,
        });
      });

      if (parsed.length === 0) {
        setErrorMsg('No valid rows found (requires Item Code and Description columns).');
        return;
      }

      const matchedEditablePr = prs.find(
        (p) =>
          (p.status === 'Draft' || p.status === 'Pending Approval' || p.status === 'Rejected') &&
          ((firstPrNo && p.prNo.toLowerCase() === firstPrNo.toLowerCase()) ||
            (firstRef && p.refDocNo.toLowerCase() === firstRef.toLowerCase()))
      );

      if (matchedEditablePr) {
        setPrs((prev) =>
          prev.map((p) => {
            if (p.id !== matchedEditablePr.id) return p;
            const merged = [...p.items];
            parsed.forEach((ni) => {
              const existingIdx = merged.findIndex(
                (ex) =>
                  ex.itemCode.toLowerCase() === ni.itemCode.toLowerCase() &&
                  ex.assignedLocation.toLowerCase() === ni.assignedLocation.toLowerCase()
              );
              if (existingIdx >= 0) {
                merged[existingIdx] = {
                  ...merged[existingIdx],
                  description: ni.description,
                  uom: ni.uom,
                  requestedQty: ni.requestedQty,
                };
              } else {
                merged.push(ni);
              }
            });
            return { ...p, items: merged };
          })
        );
        onAddLog(
          'PR',
          matchedEditablePr.prNo,
          'Re-uploaded PR Excel',
          `Updated/added ${parsed.length} item(s) under ${matchedEditablePr.prNo} (${matchedEditablePr.refDocNo}) from ${file.name}.`
        );
        setSuccessMsg(
          `Updated ${matchedEditablePr.prNo} (${matchedEditablePr.refDocNo}) with ${parsed.length} item(s) from "${file.name}".`
        );
      } else {
        setDraftItems(parsed);
        setViewMode('create');
        setSuccessMsg(`Loaded ${parsed.length} item(s) into Draft PR from "${file.name}".`);
      }
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse Excel/CSV file.');
    }
  };

  const handleCreatePr = (asDraft: boolean, autoApprove = false) => {
    setErrorMsg(null);
    if (!asDraft) {
      if (pendingRequestCount >= maxPendingRequests) {
        setErrorMsg(
          `Limit reached: You already have ${pendingRequestCount} Pending Approval requests (maximum ${maxPendingRequests} allowed). Wait for approval or save as Draft.`
        );
        return;
      }
      if (config.refDocNo && !refDocNo.trim()) {
        setErrorMsg('Reference Document Number is required.');
        return;
      }
    }
    const normalizedRef = refDocNo.trim().toLowerCase();
    const knownRefs = allRefDocNos ?? prs.map((p) => p.refDocNo.trim().toLowerCase());
    if (normalizedRef && knownRefs.includes(normalizedRef)) {
      setErrorMsg(
        `Duplicate Reference Document No. "${refDocNo.trim()}" already exists on another PR. Please enter a unique Reference Document No.`
      );
      return;
    }
    if (!asDraft) {
      if (config.attachments && attachments.length === 0) {
        setErrorMsg('At least 1 attachment (PDF, JPG, etc.) is required.');
        return;
      }
      if (draftItems.length === 0) {
        setErrorMsg('Please add at least one line item.');
        return;
      }
      const exceeded = draftItems.find((it) => !it.isNewItem && it.requestedQty > it.pqtoQty);
      if (exceeded && config.blockExceedPqto) {
        setErrorMsg(
          `Blocked: Requested qty (${exceeded.requestedQty}) for ${exceeded.itemCode} exceeds PQTO remaining (${exceeded.pqtoQty}).`
        );
        return;
      }
    }

    const hasNewItem = draftItems.some((i) => i.isNewItem);
    const prNo = nextDocNo('PR', existingDocNos ?? prs.map((p) => p.prNo));
    const newPr: PrRecord = {
      id: `pr-${Date.now()}`,
      prNo,
      pqtoNo: activePqto?.pqtoNo || selectedPqtoNo,
      boqNo: activePqto?.boqNo,
      refDocNo,
      jobNo,
      applicant: requesterName,
      spName,
      status: asDraft ? 'Draft' : autoApprove ? 'Approved' : 'Pending Approval',
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      requiredDate: requiredDate || undefined,
      purpose: purpose.trim() || undefined,
      remarks: remarks.trim() || undefined,
      attachments,
      items: draftItems,
      requiresBoqApproval: hasNewItem,
    };

    setPrs((prev) => [newPr, ...prev]);
    onAddLog(
      'PR',
      prNo,
      asDraft ? 'Saved as Draft' : autoApprove ? 'Submitted & Approved' : 'Submitted for Approval',
      `Ref: ${refDocNo}${hasNewItem ? ' | New Item Requires Approval' : ''}`
    );
    setSuccessMsg(
      `${prNo} ${asDraft ? 'saved as Draft' : autoApprove ? 'submitted and approved' : 'submitted for Approval'}.`
    );
    setViewMode('list');
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleSubmitDraftPr = (pr: PrRecord) => {
    setErrorMsg(null);
    if (pendingRequestCount >= maxPendingRequests) {
      setErrorMsg(
        `Limit reached: You already have ${pendingRequestCount} Pending Approval requests (maximum ${maxPendingRequests} allowed).`
      );
      return;
    }
    if (config.attachments && pr.attachments.length === 0) {
      setErrorMsg(`Cannot submit ${pr.prNo}: At least 1 attachment is required.`);
      return;
    }
    if (pr.items.length === 0) {
      setErrorMsg(`Cannot submit ${pr.prNo}: Add at least one line item.`);
      return;
    }
    const exceeded = pr.items.find((it) => !it.isNewItem && it.requestedQty > it.pqtoQty);
    if (exceeded && config.blockExceedPqto) {
      setErrorMsg(
        `Blocked: Requested qty (${exceeded.requestedQty}) for ${exceeded.itemCode} exceeds PQTO remaining (${exceeded.pqtoQty}).`
      );
      return;
    }

    setPrs((prev) =>
      prev.map((p) => (p.id === pr.id ? { ...p, status: 'Pending Approval' } : p))
    );
    onAddLog('PR', pr.prNo, 'Submitted for Approval', `Submitted draft ${pr.prNo} (${pr.refDocNo}).`);
    setSuccessMsg(`${pr.prNo} submitted for Approval.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleDeleteDraftPr = (pr: PrRecord) => {
    if (pr.status !== 'Draft') return;
    setPrs((prev) => prev.filter((p) => p.id !== pr.id));
    onAddLog('PR', pr.prNo, 'Deleted Draft PR', `Removed draft ${pr.prNo}.`);
    if (detailPrId === pr.id) {
      setDetailPrId(null);
      setViewMode('list');
    }
    setSuccessMsg(`Deleted draft ${pr.prNo}.`);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  // Draft form summary totals
  const draftTotalQty = draftItems.reduce((sum, it) => sum + (Number(it.requestedQty) || 0), 0);
  const draftEstimatedAmount = draftItems.reduce(
    (sum, it) => sum + (Number(it.requestedQty) || 0) * getLineUnitPrice(it),
    0
  );

  // Detail view record
  const detailPr = detailPrId ? prs.find((p) => p.id === detailPrId) : undefined;
  const detailRelatedPos = detailPr ? pos.filter((po) => po.prNo === detailPr.prNo) : [];
  const detailLogs = detailPr
    ? logs.filter((l) => l.docNo === detailPr.prNo || l.comments.includes(detailPr.prNo))
    : [];

  const openPrDetail = (pr: PrRecord) => {
    setDetailPrId(pr.id);
    setViewMode('detail');
    setErrorMsg(null);
  };

  return (
    <div className="space-y-5">
      {/* Alerts */}
      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-500 hover:text-rose-700 text-xs font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#202B38]">
            Purchase Requisitions
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Create, track, and approve material requisitions linked to project budgets.</span>
            <span className="text-[#E2E7ED]">•</span>
            <span>
              Project: <span className="font-semibold text-[#202B38]">{businessUnit}</span>
            </span>
            <span className="text-[#E2E7ED]">•</span>
            <span
              className={`font-medium ${
                pendingRequestCount >= maxPendingRequests ? 'text-[#C34D4D]' : 'text-[#244A73]'
              }`}
            >
              Pending Quota: {pendingRequestCount} / {maxPendingRequests}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode !== 'list' && (
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Requisitions
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSummary(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium shadow-2xs cursor-pointer"
          >
            <FileBarChart2 className="w-3.5 h-3.5 text-slate-500" /> Summary Report
          </button>
          <button
            type="button"
            onClick={() => handleExtractPrExcel()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-emerald-700 border border-slate-200 rounded-lg text-xs font-medium shadow-2xs cursor-pointer"
            title="Extract current PR draft to Excel"
          >
            <Download className="w-3.5 h-3.5" /> Extract Excel
          </button>
          <label
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium shadow-2xs cursor-pointer"
            title="Upload edited PR Excel (.xlsx/.csv)"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-600" /> Upload Excel
            <input type="file" accept=".csv,.xlsx,.xls" onChange={handleActivityUpload} className="hidden" />
          </label>
          {viewMode !== 'create' && (
            <button
              type="button"
              onClick={() => {
                setViewMode('create');
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#244A73] hover:bg-[#1E354D] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Create New PR
            </button>
          )}
        </div>
      </div>

      {/* ================= VIEW 1: REQUISITION MANAGEMENT ================= */}
      {viewMode === 'list' && (
        <>
          {/* 4 Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              label="Total Requisitions"
              value={totalPrCount}
              subtext={`${convertedCount} converted to PO`}
              icon={<ClipboardList className="w-4 h-4" />}
              accent="blue"
              onClick={() => {
                setStatusFilter('ALL');
                setCurrentPage(1);
              }}
            />
            <KpiCard
              label="Pending Approval"
              value={pendingApprovalCount}
              subtext={`${draftCount} saved as draft`}
              icon={<Clock className="w-4 h-4" />}
              accent="amber"
              onClick={() => {
                setStatusFilter('Pending Approval');
                setCurrentPage(1);
              }}
            />
            <KpiCard
              label="Approved"
              value={approvedCount}
              subtext="Ready for PO or converted"
              icon={<CheckCircle2 className="w-4 h-4" />}
              accent="emerald"
              onClick={() => {
                setStatusFilter('APPROVED_ALL');
                setCurrentPage(1);
              }}
            />
            <KpiCard
              label="Rejected"
              value={rejectedCount}
              subtext="Returned for revision"
              icon={<XCircle className="w-4 h-4" />}
              accent="rose"
              onClick={() => {
                setStatusFilter('Rejected');
                setCurrentPage(1);
              }}
            />
          </div>

          {/* Search & Filters Card */}
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search PR, Ref, PQTO, requestor, item..."
                    className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div className="inline-flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="Draft">Draft</option>
                    <option value="Pending Approval">Pending Approval</option>
                    <option value="APPROVED_ALL">Approved (All)</option>
                    <option value="Approved">Approved</option>
                    <option value="Converted to PO">Converted to PO</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>

                <select
                  value={projectFilter}
                  onChange={(e) => {
                    setProjectFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
                >
                  <option value="ALL">All Projects</option>
                  {uniqueProjects.map((proj) => (
                    <option key={proj} value={proj}>
                      {proj}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                  <select
                    value={dateFilter}
                    onChange={(e) => {
                      setDateFilter(e.target.value as typeof dateFilter);
                      setCurrentPage(1);
                    }}
                    className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
                  >
                    <option value="ALL">All Dates</option>
                    <option value="TODAY">Today</option>
                    <option value="7D">Last 7 Days</option>
                    <option value="30D">Last 30 Days</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {(searchQuery || statusFilter !== 'ALL' || projectFilter !== 'ALL' || dateFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('ALL');
                      setProjectFilter('ALL');
                      setDateFilter('ALL');
                      setCurrentPage(1);
                    }}
                    className="text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    Clear Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={regCols.resetWidths}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Reset Columns
                </button>
              </div>
            </div>

            {/* Enterprise Data Table */}
            {pagedPrs.length === 0 ? (
              <div className="py-8 px-4">
                <EmptyState
                  icon={<ClipboardList className="w-5 h-5 text-slate-400" />}
                  title="No purchase requisitions found"
                  description="Try adjusting your search or filter criteria, or create a new PR."
                  action={
                    <button
                      type="button"
                      onClick={() => setViewMode('create')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#244A73] hover:bg-[#1E354D] text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Create New PR
                    </button>
                  }
                />
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-[#E2E7ED]/70">
                  {pagedPrs.map((pr) => {
                    const totalQty = pr.items.reduce((s, it) => s + it.requestedQty, 0);
                    const estAmount = getPrEstimatedAmount(pr);
                    return (
                      <div key={pr.id} className="p-4 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => openPrDetail(pr)}
                              className="font-mono text-sm font-semibold text-[#244A73] hover:underline cursor-pointer"
                            >
                              {pr.prNo}
                            </button>
                            <div className="text-[11px] font-mono text-[#64748B] mt-0.5">
                              {pr.refDocNo} • {pr.createdAt}
                            </div>
                          </div>
                          <StatusBadge status={pr.status} />
                        </div>

                        <div className="grid grid-cols-2 gap-2 bg-[#F4F6F8] rounded-lg p-2.5 text-[11px]">
                          <div>
                            <span className="text-[#64748B]">Project: </span>
                            <span className="font-semibold text-[#202B38]">{pr.jobNo}</span>
                          </div>
                          <div>
                            <span className="text-[#64748B]">Requestor: </span>
                            <span className="font-medium text-[#202B38]">{pr.applicant}</span>
                          </div>
                          <div>
                            <span className="text-[#64748B]">Items: </span>
                            <span className="font-semibold text-[#202B38]">{pr.items.length} ({totalQty} qty)</span>
                          </div>
                          <div>
                            <span className="text-[#64748B]">Est. Amount: </span>
                            <span className="font-mono font-semibold text-[#202B38]">
                              {estAmount > 0 ? `₱${estAmount.toLocaleString()}` : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => openPrDetail(pr)}
                            className="flex-1 min-w-[100px] h-9 inline-flex items-center justify-center gap-1.5 bg-white hover:bg-[#F4F6F8] text-[#202B38] border border-[#E2E7ED] rounded-lg text-xs font-medium cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Details
                          </button>
                          {PR_EDITABLE_STATUSES.includes(pr.status) && (
                            <button
                              type="button"
                              onClick={() => setEditingPrId(pr.id)}
                              className="h-9 px-3 inline-flex items-center justify-center gap-1 bg-[#EEF3F8] text-[#244A73] border border-[#CBD8E6] rounded-lg text-xs font-medium cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> Edit
                            </button>
                          )}
                          {pr.status === 'Draft' && (
                            <button
                              type="button"
                              onClick={() => handleSubmitDraftPr(pr)}
                              className="h-9 px-3 inline-flex items-center justify-center gap-1 bg-[#244A73] text-white rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" /> Submit
                            </button>
                          )}
                          {pr.status === 'Pending Approval' && activeRole === 'REQ Approver' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onApprovePr(pr.id)}
                                className="h-9 px-3 bg-[#16845B] text-white rounded-lg text-xs font-semibold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectTargetPr(pr);
                                  setRejectComment('');
                                  setRejectError(null);
                                }}
                                className="h-9 px-3 bg-[#C34D4D] text-white rounded-lg text-xs font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {pr.status === 'Approved' && canNavigateToPo && (
                            <button
                              type="button"
                              onClick={() => onNavigateToPo(pr.prNo)}
                              className="h-9 px-3 inline-flex items-center justify-center gap-1 bg-[#244A73] text-white rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              To PO <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Data Table */}
                <div className="hidden md:block overflow-x-auto">
                <table
                  className="text-left border-collapse text-xs min-w-full"
                  style={{ tableLayout: 'fixed', width: regCols.totalWidth(PR_REG_COL_KEYS) }}
                >
                  <colgroup>{regCols.colEls(PR_REG_COL_KEYS)}</colgroup>
                  <thead>
                    <tr className="bg-slate-50/60 border-b border-slate-200 text-slate-500">
                      {(
                        [
                          ['prNo', 'prNo', 'PR Number'],
                          ['date', 'createdAt', 'Request Date'],
                          ['project', 'jobNo', 'Project'],
                          ['requestor', 'applicant', 'Requestor'],
                          ['items', 'items', 'Items'],
                          ['amount', 'estimatedAmount', 'Est. Amount'],
                          ['status', 'status', 'Approval Status'],
                        ] as [string, SortField, string][]
                      ).map(([colKey, field, lbl]) => (
                        <th
                          key={colKey}
                          className="relative px-3 py-2.5 font-medium border-r border-slate-200/70"
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(field)}
                            className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer truncate max-w-full"
                          >
                            <span>{lbl}</span>
                            <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />
                          </button>
                          <ColumnResizer onMouseDown={regCols.startResize(colKey)} />
                        </th>
                      ))}
                      <th className="px-3 py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedPrs.map((pr) => {
                      const totalQty = pr.items.reduce((s, it) => s + it.requestedQty, 0);
                      const estAmount = getPrEstimatedAmount(pr);
                      return (
                        <tr key={pr.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-3 py-2.5 border-r border-slate-100">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openPrDetail(pr)}
                                className="font-mono font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                              >
                                {pr.prNo}
                              </button>
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">
                              {pr.refDocNo}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-600 tabular-nums border-r border-slate-100">
                            {pr.createdAt}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-100">
                            <div className="font-medium text-slate-800 truncate">{pr.jobNo}</div>
                            <div className="text-[10px] font-mono text-slate-400 truncate">
                              <TxnLink docNo={pr.pqtoNo} />
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 truncate border-r border-slate-100">
                            {pr.applicant}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-100 tabular-nums">
                            <span className="font-semibold text-slate-800">{pr.items.length}</span>{' '}
                            <span className="text-slate-400">({totalQty} qty)</span>
                          </td>
                          <td className="px-3 py-2.5 font-mono font-medium text-slate-800 tabular-nums border-r border-slate-100">
                            {estAmount > 0 ? `₱${estAmount.toLocaleString()}` : '—'}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-100">
                            <StatusBadge status={pr.status} />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openPrDetail(pr)}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-md text-[11px] font-medium cursor-pointer"
                                title="View PR Details & Timeline"
                              >
                                <Eye className="w-3 h-3" /> Details
                              </button>
                              {PR_EDITABLE_STATUSES.includes(pr.status) && (
                                <button
                                  type="button"
                                  onClick={() => setEditingPrId(pr.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-[11px] font-medium cursor-pointer"
                                  title="Edit or add items to this PR"
                                >
                                  <Plus className="w-3 h-3" /> Edit
                                </button>
                              )}
                              {pr.status === 'Draft' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleSubmitDraftPr(pr)}
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-[11px] font-medium cursor-pointer"
                                    title="Submit draft for approval"
                                  >
                                    <Send className="w-3 h-3" /> Submit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDraftPr(pr)}
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
                                    title="Delete draft PR"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {pr.status === 'Pending Approval' && activeRole === 'REQ Approver' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onApprovePr(pr.id)}
                                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[11px] font-medium cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectTargetPr(pr);
                                      setRejectComment('');
                                      setRejectError(null);
                                    }}
                                    className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-[11px] font-medium cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {pr.status === 'Approved' && canNavigateToPo && (
                                <button
                                  type="button"
                                  onClick={() => onNavigateToPo(pr.prNo)}
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-[11px] font-medium cursor-pointer"
                                >
                                  To PO <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </>
            )}

            <PaginationBar
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredPrs.length}
              onPageChange={setCurrentPage}
            />
          </div>
        </>
      )}

      {/* ================= VIEW 2: CREATE PURCHASE REQUISITION ================= */}
      {viewMode === 'create' && (
        <div className="space-y-4">
          {/* SECTION A — GENERAL INFORMATION */}
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Section A — General Information
                </span>
                {activePqto?.boqNo && (
                  <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md border bg-white text-slate-700 border-slate-200">
                    BOQ: {activePqto.boqNo}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500">
                Linked to Project Quantity Take-Off (PQTO)
              </span>
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Linked PQTO
                </label>
                <select
                  value={selectedPqtoNo}
                  onChange={(e) => setSelectedPqtoNo(e.target.value)}
                  className="w-full h-8 text-xs border border-slate-200 rounded-lg px-2.5 bg-white"
                >
                  {pqtos.map((p) => (
                    <option key={p.id} value={p.pqtoNo}>
                      {p.pqtoNo} ({p.jobNo})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Reference Document No. {config.refDocNo && <span className="text-rose-600">*</span>}
                </label>
                <input
                  value={refDocNo}
                  readOnly
                  className="w-full h-8 text-xs border border-slate-200 rounded-lg px-2.5 bg-slate-50 text-slate-600 font-mono cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Project / Job No. <span className="text-rose-600">*</span>
                </label>
                <LiveTypeAhead
                  value={jobNo}
                  onChange={setJobNo}
                  placeholder="Type Job / Project No..."
                  options={Array.from(
                    new Set([
                      'JOB-2026-884',
                      'JOB-CIV-2026-01',
                      ...pqtos.map((p) => p.jobNo).filter(Boolean),
                      ...prs.map((p) => p.jobNo).filter(Boolean),
                    ])
                  ).map((j) => ({ value: j, label: j, category: 'Active Jobs / Projects' }))}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  SP Name / Cost Code
                </label>
                <LiveTypeAhead
                  value={spName}
                  onChange={setSpName}
                  placeholder="Type SP / Cost Code..."
                  options={Array.from(
                    new Set([
                      'SP-MECH-ALPHA',
                      'SP-CIV-FOUNDATION',
                      'SP-ELEC-RISER',
                      ...prs.map((p) => p.spName).filter((s): s is string => Boolean(s)),
                    ])
                  ).map((s) => ({ value: s, label: s, category: 'Cost Codes / SP Names' }))}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Requestor
                </label>
                <input
                  value={requesterName}
                  readOnly
                  className="w-full h-8 text-xs border border-slate-200 rounded-lg px-2.5 bg-slate-50 text-slate-600 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Request Date
                </label>
                <input
                  value={new Date().toISOString().slice(0, 10)}
                  readOnly
                  className="w-full h-8 text-xs border border-slate-200 rounded-lg px-2.5 bg-slate-50 text-slate-600 font-mono cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Required Date
                </label>
                <input
                  type="date"
                  value={requiredDate}
                  onChange={(e) => setRequiredDate(e.target.value)}
                  className="w-full h-8 text-xs border border-slate-200 rounded-lg px-2.5 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Purpose
                </label>
                <input
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g., Phase 2 pump room piping"
                  className="w-full h-8 text-xs border border-slate-200 rounded-lg px-2.5 bg-white"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Remarks
                </label>
                <input
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional delivery instructions or engineering notes..."
                  className="w-full h-8 text-xs border border-slate-200 rounded-lg px-2.5 bg-white"
                />
              </div>
            </div>
          </div>

          {/* SECTION B — MATERIAL REQUESTS */}
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                Section B — Material Requests ({draftItems.length} line{draftItems.length === 1 ? '' : 's'})
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={addNewItemNotInBoq}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 text-blue-600 border border-slate-200 rounded-lg text-[11px] font-medium cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" /> + New Item (Non-BOQ)
                </button>
              </div>
            </div>

            {/* PQTO Lookup Picker */}
            <div className="px-4 py-2.5 bg-blue-50/40 border-b border-slate-200/80">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-semibold text-blue-800">
                  PQTO Lookup ({selectedPqtoNo}): Click an item to add
                </span>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={pqtoSearch}
                    onChange={(e) => setPqtoSearch(e.target.value)}
                    placeholder="Search item code or description..."
                    className="w-full h-7 pl-8 pr-2.5 text-[11px] border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {filteredPqtoLookup.map((it) => {
                  const rem = Math.max(0, it.pqtoQty - it.prOrderedQty);
                  const fullyOrdered = rem === 0;
                  return (
                    <button
                      key={it.boqItemId}
                      type="button"
                      onClick={() => copyFromPqtoItem(it)}
                      title={
                        fullyOrdered
                          ? 'All planned units already ordered. Go to Withdrawal (WD) to issue from warehouse stock.'
                          : `${rem} ${it.pqtoUom} remaining in project budget`
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 border rounded-md text-[11px] cursor-pointer transition-colors ${
                        fullyOrdered
                          ? 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'
                          : 'bg-white hover:bg-blue-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <Plus className={`w-3 h-3 ${fullyOrdered ? 'text-slate-400' : 'text-blue-600'}`} />
                      <span className="font-mono font-semibold">{it.itemCode}</span>
                      {fullyOrdered ? (
                        <span className="text-slate-400">(Fully Ordered — use WD)</span>
                      ) : (
                        <span className="text-slate-500">
                          ({rem} {it.pqtoUom})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mobile Material Cards */}
            <div className="md:hidden divide-y divide-[#E2E7ED]/70">
              {draftItems.map((it) => {
                const exceeds = !it.isNewItem && it.requestedQty > it.pqtoQty;
                const unitPrice = getLineUnitPrice(it);
                const subtotal = (Number(it.requestedQty) || 0) * unitPrice;
                return (
                  <div key={it.id} className={`p-4 space-y-2.5 text-xs ${exceeds ? 'bg-[#FDF1F1]/60' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-[#202B38]">{it.itemCode}</span>
                        <span className="ml-2 text-[11px] text-[#64748B]">({it.uom})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftItems((prev) => prev.filter((r) => r.id !== it.id))}
                        className="p-1.5 text-[#64748B] hover:text-[#C34D4D] cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[#202B38] leading-snug">{it.description}</p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="col-span-2">
                        <label className="block text-[10px] font-medium text-[#64748B] mb-1">Assigned Location</label>
                        <input
                          value={it.assignedLocation}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((row) =>
                                row.id === it.id ? { ...row, assignedLocation: e.target.value } : row
                              )
                            )
                          }
                          className="w-full h-9 px-2.5 border border-[#E2E7ED] rounded-lg text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#64748B] mb-1">
                          Qty {it.isNewItem ? '' : `(Max ${it.pqtoQty})`}
                        </label>
                        <input
                          type="number"
                          value={it.requestedQty}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((row) =>
                                row.id === it.id ? { ...row, requestedQty: Number(e.target.value) } : row
                              )
                            )
                          }
                          className="w-full h-9 px-2.5 border border-[#E2E7ED] rounded-lg text-xs font-mono font-semibold bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-[#64748B] mb-1">Est. Unit Price</label>
                        <input
                          type="number"
                          min={0}
                          value={unitPrice}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((row) =>
                                row.id === it.id ? { ...row, estimatedUnitPrice: Number(e.target.value) } : row
                              )
                            )
                          }
                          className="w-full h-9 px-2.5 border border-[#E2E7ED] rounded-lg text-xs font-mono bg-white"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[11px]">
                      <span className={exceeds ? 'font-semibold text-[#C34D4D]' : 'text-[#16845B] font-medium'}>
                        {it.isNewItem ? 'New Item (Approval Req)' : exceeds ? 'Exceeds PQTO budget' : 'Budget OK'}
                      </span>
                      <span className="font-mono font-semibold text-[#202B38]">
                        Subtotal: ₱{subtotal.toLocaleString()}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Line Grid */}
            <div className="hidden md:block overflow-x-auto">
              <table
                className="text-left border-collapse text-xs min-w-full"
                style={{ tableLayout: 'fixed', width: cols.totalWidth(PR_COL_KEYS) }}
              >
                <colgroup>{cols.colEls(PR_COL_KEYS)}</colgroup>
                <thead>
                  <tr className="bg-slate-50/60 border-b border-slate-200 text-slate-500">
                    {th('code', 'Material Code')}
                    {th('desc', 'Material Description')}
                    {th('loc', 'Assigned Location')}
                    {th('rem', 'PQTO Budget', 'text-right')}
                    {th('qty', 'Quantity', 'text-right')}
                    {th('uom', 'UOM')}
                    {th('price', 'Est. Unit Price', 'text-right')}
                    {th('sub', 'Subtotal', 'text-right')}
                    {th('val', 'Validation')}
                    <th className="px-2 py-2 font-medium text-center">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draftItems.map((it) => {
                    const exceeds = !it.isNewItem && it.requestedQty > it.pqtoQty;
                    const unitPrice = getLineUnitPrice(it);
                    const subtotal = (Number(it.requestedQty) || 0) * unitPrice;
                    return (
                      <tr key={it.id} className={exceeds ? 'bg-rose-50/70' : 'hover:bg-slate-50/50'}>
                        <td className="px-2.5 py-2 font-mono font-medium border-r border-slate-100 align-top truncate">
                          {it.itemCode}
                        </td>
                        <td className="p-0 excel-cell border-r border-slate-100 align-top">
                          <AutoGrowTextarea
                            minRows={2}
                            value={it.description}
                            readOnly={!it.isNewItem}
                            onChange={(v) =>
                              setDraftItems((prev) =>
                                prev.map((row) => (row.id === it.id ? { ...row, description: v } : row))
                              )
                            }
                            className="px-2.5 py-1.5 bg-transparent text-xs focus:outline-none whitespace-pre-wrap break-words"
                          />
                        </td>
                        <td className="p-0 excel-cell border-r border-slate-100">
                          <input
                            value={it.assignedLocation}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((row) =>
                                  row.id === it.id ? { ...row, assignedLocation: e.target.value } : row
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 bg-transparent text-xs focus:outline-none"
                          />
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-500 border-r border-slate-100">
                          {it.isNewItem ? '—' : it.pqtoQty}
                        </td>
                        <td className="p-0 excel-cell border-r border-slate-100">
                          <input
                            type="number"
                            value={it.requestedQty}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((row) =>
                                  row.id === it.id
                                    ? { ...row, requestedQty: Number(e.target.value) }
                                    : row
                                )
                              )
                            }
                            className="w-full block px-2.5 py-1.5 bg-transparent text-right font-semibold font-mono tabular-nums text-xs focus:outline-none"
                          />
                        </td>
                        <td className="px-2.5 py-2 border-r border-slate-100">{it.uom}</td>
                        <td className="p-0 excel-cell border-r border-slate-100">
                          <input
                            type="number"
                            min={0}
                            value={unitPrice}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((row) =>
                                  row.id === it.id
                                    ? { ...row, estimatedUnitPrice: Number(e.target.value) }
                                    : row
                                )
                              )
                            }
                            className="w-full block px-2.5 py-1.5 bg-transparent text-right font-mono tabular-nums text-xs focus:outline-none"
                          />
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono font-medium tabular-nums text-slate-800 border-r border-slate-100">
                          ₱{subtotal.toLocaleString()}
                        </td>
                        <td className="px-2.5 py-2 text-[11px] border-r border-slate-100">
                          {it.isNewItem ? (
                            <span className="font-semibold text-blue-600">New Item (Approval Req)</span>
                          ) : exceeds ? (
                            <span className="font-semibold text-rose-600">
                              {it.pqtoQty === 0
                                ? `Budget exhausted${config.blockExceedPqto ? ' (Blocked)' : ' (Warn)'}`
                                : `Exceeds budget (${config.blockExceedPqto ? 'Blocked' : 'Warn'})`}
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-medium">OK</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => setDraftItems((prev) => prev.filter((r) => r.id !== it.id))}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Remove row"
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

            <div className="p-4 border-t border-slate-200/80">
              <AttachmentUploader
                attachments={attachments}
                required={config.attachments}
                onAdd={(file) => setAttachments((prev) => [...prev, file])}
                onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
              />
            </div>
          </div>

          {/* SECTION C — SUMMARY & SECTION D — ACTIONS */}
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-2xs p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Total Items
                </div>
                <div className="text-lg font-semibold text-slate-900 font-mono tabular-nums">
                  {draftItems.length}
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200 hidden sm:block" />
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Total Quantity
                </div>
                <div className="text-lg font-semibold text-slate-900 font-mono tabular-nums">
                  {draftTotalQty.toLocaleString()}
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200 hidden sm:block" />
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Estimated Amount
                </div>
                <div className="text-lg font-semibold text-emerald-700 font-mono tabular-nums">
                  ₱{draftEstimatedAmount.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  setErrorMsg(null);
                }}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleCreatePr(true)}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Save Draft
              </button>
              <button
                type="button"
                onClick={() => handleCreatePr(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#244A73] hover:bg-[#1E354D] text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Submit Requisition
              </button>
              {activeRole === 'REQ Approver' && (
                <button
                  type="button"
                  onClick={() => handleCreatePr(false, true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#16845B] hover:bg-[#116948] text-white rounded-lg text-xs font-semibold cursor-pointer"
                  title="Create and immediately approve this Purchase Requisition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Submit &amp; Approve PR
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= VIEW 3: PR DETAILS & APPROVAL TIMELINE ================= */}
      {viewMode === 'detail' && detailPr && (
        <div className="space-y-4">
          {/* Top Summary Header Card */}
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-2xs p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-base font-semibold font-mono text-slate-900">
                    {detailPr.prNo}
                  </h2>
                  <StatusBadge status={detailPr.status} />
                  {detailPr.requiresBoqApproval && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                      Includes Non-BOQ Item
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Ref: <span className="font-mono text-slate-700">{detailPr.refDocNo}</span> • PQTO:{' '}
                  <TxnLink docNo={detailPr.pqtoNo} className="font-mono" />
                  {detailPr.boqNo && (
                    <>
                      {' '}
                      • BOQ: <span className="font-mono text-slate-700">{detailPr.boqNo}</span>
                    </>
                  )}
                </p>
              </div>

              {/* Authorized Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExtractPrExcel(detailPr)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-emerald-700 border border-slate-200 rounded-lg text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export Excel
                </button>
                {PR_EDITABLE_STATUSES.includes(detailPr.status) && (
                  <button
                    type="button"
                    onClick={() => setEditingPrId(detailPr.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Edit / Add Items
                  </button>
                )}
                {detailPr.status === 'Draft' && (
                  <button
                    type="button"
                    onClick={() => handleSubmitDraftPr(detailPr)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Submit Requisition
                  </button>
                )}
                {detailPr.status === 'Pending Approval' && activeRole === 'REQ Approver' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onApprovePr(detailPr.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectTargetPr(detailPr);
                        setRejectComment('');
                        setRejectError(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </>
                )}
                {detailPr.status === 'Approved' && canNavigateToPo && (
                  <button
                    type="button"
                    onClick={() => onNavigateToPo(detailPr.prNo)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Convert to PO <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="pt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
              <div>
                <div className="text-[11px] text-slate-500">Project / Job No.</div>
                <div className="font-semibold text-slate-900 mt-0.5">{detailPr.jobNo}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Requestor</div>
                <div className="font-medium text-slate-900 mt-0.5 flex items-center gap-1">
                  <User className="w-3 h-3 text-slate-400" />
                  {detailPr.applicant}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Request Date</div>
                <div className="font-mono text-slate-800 mt-0.5">{detailPr.createdAt}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Required Date</div>
                <div className="font-mono text-slate-800 mt-0.5">{detailPr.requiredDate || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Total Quantity</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                  {detailPr.items.reduce((s, i) => s + i.requestedQty, 0).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Estimated Amount</div>
                <div className="font-mono font-semibold text-emerald-700 mt-0.5 tabular-nums">
                  {getPrEstimatedAmount(detailPr) > 0
                    ? `₱${getPrEstimatedAmount(detailPr).toLocaleString()}`
                    : '—'}
                </div>
              </div>
            </div>

            {(detailPr.purpose || detailPr.remarks) && (
              <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {detailPr.purpose && (
                  <div>
                    <span className="text-[11px] font-medium text-slate-500">Purpose: </span>
                    <span className="text-slate-800">{detailPr.purpose}</span>
                  </div>
                )}
                {detailPr.remarks && (
                  <div>
                    <span className="text-[11px] font-medium text-slate-500">Remarks: </span>
                    <span className="text-slate-800">{detailPr.remarks}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Material Breakdown */}
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-blue-600" /> Material Breakdown ({detailPr.items.length} items)
              </span>
              <AttachmentCellButton
                attachments={detailPr.attachments}
                onOpen={() =>
                  setViewingAttachments({ docNo: detailPr.prNo, attachments: detailPr.attachments })
                }
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/50 border-b border-slate-200 text-slate-500">
                    <th className="px-4 py-2.5 font-medium">Material Code</th>
                    <th className="px-4 py-2.5 font-medium">Description</th>
                    <th className="px-4 py-2.5 font-medium">Assigned Location</th>
                    <th className="px-4 py-2.5 font-medium text-right">PQTO Budget</th>
                    <th className="px-4 py-2.5 font-medium text-right">Requested Qty</th>
                    <th className="px-4 py-2.5 font-medium">UOM</th>
                    <th className="px-4 py-2.5 font-medium text-right">Est. Unit Price</th>
                    <th className="px-4 py-2.5 font-medium text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailPr.items.map((it) => {
                    const price = getLineUnitPrice(it);
                    const sub = it.requestedQty * price;
                    return (
                      <tr key={it.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                          {it.itemCode}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{it.description}</td>
                        <td className="px-4 py-2.5 text-slate-600">{it.assignedLocation}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                          {it.isNewItem ? '—' : it.pqtoQty}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {it.requestedQty}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{it.uom}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                          {price > 0 ? `₱${price.toLocaleString()}` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {sub > 0 ? `₱${sub.toLocaleString()}` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Related Purchase Orders + Approval Timeline */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Related POs */}
            <div className="bg-white border border-slate-200/80 rounded-xl shadow-2xs overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <ShoppingCart className="w-3.5 h-3.5 text-blue-600" /> Related Purchase Orders
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {detailRelatedPos.length} linked
                </span>
              </div>
              {detailRelatedPos.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<ShoppingCart className="w-5 h-5 text-slate-400" />}
                    title="No purchase orders yet"
                    description={
                      detailPr.status === 'Approved'
                        ? 'This PR is approved and ready to be converted into a Purchase Order.'
                        : 'Purchase Orders will appear here once this requisition is approved and converted.'
                    }
                  />
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {detailRelatedPos.map((po) => {
                    const poTotal = po.items.reduce((s, i) => s + i.poQty * i.unitPrice, 0);
                    return (
                      <div key={po.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <TxnLink docNo={po.poNo} className="font-mono font-semibold" />
                            <StatusBadge status={po.status} />
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {po.vendor} • {po.createdAt}
                          </div>
                        </div>
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">
                          ₱{poTotal.toLocaleString()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Visual Approval Timeline */}
            <div className="bg-white border border-slate-200/80 rounded-xl shadow-2xs overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-blue-600" /> Approval Timeline &amp; History
                </span>
              </div>
              <div className="p-4">
                <ol className="relative border-l border-slate-200 ml-2.5 space-y-5">
                  {/* Stage 1: Created */}
                  <li className="ml-5">
                    <span className="absolute -left-2.5 flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 ring-4 ring-white">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    </span>
                    <div className="text-xs font-semibold text-slate-900">
                      1. Requisition Created
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {detailPr.applicant} • <span className="font-mono">{detailPr.createdAt}</span>
                    </div>
                  </li>

                  {/* Stage 2: REQ Approval */}
                  <li className="ml-5">
                    <span
                      className={`absolute -left-2.5 flex items-center justify-center w-5 h-5 rounded-full ring-4 ring-white ${
                        detailPr.status === 'Approved' || detailPr.status === 'Converted to PO'
                          ? 'bg-emerald-100'
                          : detailPr.status === 'Rejected'
                          ? 'bg-rose-100'
                          : detailPr.status === 'Pending Approval'
                          ? 'bg-amber-100'
                          : 'bg-slate-100'
                      }`}
                    >
                      {detailPr.status === 'Approved' || detailPr.status === 'Converted to PO' ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      ) : detailPr.status === 'Rejected' ? (
                        <XCircle className="w-3 h-3 text-rose-600" />
                      ) : (
                        <Clock className="w-3 h-3 text-amber-600" />
                      )}
                    </span>
                    <div className="text-xs font-semibold text-slate-900">
                      2. REQ Approver Review
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Status: <span className="font-medium text-slate-700">{detailPr.status}</span>
                    </div>
                  </li>

                  {/* Stage 3: PO Conversion */}
                  <li className="ml-5">
                    <span
                      className={`absolute -left-2.5 flex items-center justify-center w-5 h-5 rounded-full ring-4 ring-white ${
                        detailRelatedPos.length > 0 || detailPr.status === 'Converted to PO'
                          ? 'bg-emerald-100'
                          : 'bg-slate-100'
                      }`}
                    >
                      <ShoppingCart
                        className={`w-3 h-3 ${
                          detailRelatedPos.length > 0 || detailPr.status === 'Converted to PO'
                            ? 'text-emerald-600'
                            : 'text-slate-400'
                        }`}
                      />
                    </span>
                    <div className="text-xs font-semibold text-slate-900">
                      3. Purchase Order Conversion
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {detailRelatedPos.length > 0
                        ? `${detailRelatedPos.map((p) => p.poNo).join(', ')} generated`
                        : 'Awaiting PO creation'}
                    </div>
                  </li>
                </ol>

                {detailLogs.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Audit Events
                    </div>
                    {detailLogs.slice(0, 6).map((l) => (
                      <div key={l.id} className="text-[11px] bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800">{l.action}</span>
                          <span className="font-mono text-slate-400">{l.timestamp}</span>
                        </div>
                        <div className="text-slate-600 mt-0.5">
                          {l.adminOrUser} — {l.comments}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {viewingAttachments && (
        <AttachmentViewerModal
          docNo={viewingAttachments.docNo}
          attachments={viewingAttachments.attachments}
          onClose={() => setViewingAttachments(null)}
        />
      )}

      {showSummary && (
        <SummaryReportModal
          title="Purchase Requisitions (PR)"
          headers={[
            'PR No.',
            'BOQ Ref',
            'PQTO No.',
            'Ref Doc No.',
            'Job No.',
            'Applicant',
            'Created At',
            'Items',
            'Status',
          ]}
          rows={prs.map((pr) => [
            pr.prNo,
            pr.boqNo || pqtos.find((pq) => pq.pqtoNo === pr.pqtoNo)?.boqNo || '—',
            pr.pqtoNo,
            pr.refDocNo,
            pr.jobNo,
            pr.applicant,
            pr.createdAt,
            String(pr.items.length),
            pr.status,
          ])}
          onClose={() => setShowSummary(false)}
        />
      )}

      {editingPr && editingPrPqto && (
        <PqtoEditPrModal
          pr={editingPr}
          pqto={editingPrPqto}
          preselected={[]}
          itemMaster={itemMaster}
          blockExceedPqto={config.blockExceedPqto}
          onSave={(items, addedCount) => {
            const nextStatus: PrRecord['status'] =
              editingPr.status === 'Rejected' ? 'Draft' : editingPr.status;
            setPrs((prev) =>
              prev.map((p) =>
                p.id === editingPr.id
                  ? {
                      ...p,
                      items,
                      status: nextStatus,
                      requiresBoqApproval: items.some((i) => i.isNewItem),
                    }
                  : p
              )
            );
            onAddLog(
              'PR',
              editingPr.prNo,
              'PR Lines Updated',
              `Updated ${editingPr.prNo} (+${addedCount} added, ${items.length} total lines).`
            );
            setSuccessMsg(`Updated ${editingPr.prNo} (${items.length} line item(s)).`);
            setTimeout(() => setSuccessMsg(null), 3500);
            setEditingPrId(null);
          }}
          onClose={() => setEditingPrId(null)}
        />
      )}

      {rejectTargetPr && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 bg-slate-900 text-white text-xs font-semibold uppercase tracking-wide flex items-center justify-between">
              <span>Reject PR — {rejectTargetPr.prNo}</span>
            </div>
            <div className="p-4 space-y-3 text-xs">
              {rejectError && (
                <div className="px-3 py-2 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-medium">
                  {rejectError}
                </div>
              )}
              <p className="text-slate-600">
                Provide a reason for rejecting <strong>{rejectTargetPr.prNo}</strong> (requested by{' '}
                <strong>{rejectTargetPr.applicant}</strong>):
              </p>
              <textarea
                rows={3}
                value={rejectComment}
                onChange={(e) => setRejectComment(e.target.value)}
                placeholder="Enter rejection reason (required)..."
                className="w-full p-2.5 border border-slate-200 rounded-lg text-xs"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRejectTargetPr(null)}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!rejectComment.trim()) {
                      setRejectError('Rejection reason is required.');
                      return;
                    }
                    if (onRejectPr) {
                      onRejectPr(rejectTargetPr.id, rejectComment.trim());
                    } else {
                      setPrs((prev) =>
                        prev.map((p) =>
                          p.id === rejectTargetPr.id ? { ...p, status: 'Rejected' } : p
                        )
                      );
                      onAddLog('PR', rejectTargetPr.prNo, 'REJECTED', rejectComment.trim());
                    }
                    setRejectTargetPr(null);
                  }}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
