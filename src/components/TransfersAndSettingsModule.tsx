import { useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Download,
  FileBarChart2,
  Mail,
  PackageCheck,
  PackageMinus,
  Percent,
  Plus,
  Printer,
  Search,
  Send,
  ShieldCheck,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import type {
  PoRecord,
  ReceivingRecord,
  RequiredFieldConfig,
  SmtpConfig,
  StockAdjustmentRecord,
  StockTransferRecord,
  UserRole,
  WarehouseStock,
  WithdrawalRecord,
} from '../types/erp';
import { StatusBadge, SummaryReportModal } from './SharedUI';
import { ItemLink, TxnLink } from './QuickTrackContext';
import { WithdrawalPrintModal } from './WithdrawalPrintModal';
import { exportRowsToCsv, exportRowsToExcel } from '../utils/exportCsv';
import { parseSpreadsheetFile, pickCell } from '../utils/excelUpload';
import { ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { testSmtpConnection } from '../utils/smtpClient';
import { nextDocNo } from '../utils/docNumbers';

const OTH_STK_DEFAULTS: Record<string, number> = {
  code: 135,
  desc: 300,
  sys: 130,
  loc: 170,
  avail: 110,
  res: 85,
  uom: 70,
  health: 155,
};
const OTH_STK_KEYS = Object.keys(OTH_STK_DEFAULTS);

const OTH_TRF_DEFAULTS: Record<string, number> = {
  trfNo: 125,
  type: 155,
  item: 260,
  route: 230,
  qty: 75,
  reason: 210,
};
const OTH_TRF_KEYS = Object.keys(OTH_TRF_DEFAULTS);

interface TransfersAndSettingsProps {
  stock: WarehouseStock[];
  setStock?: React.Dispatch<React.SetStateAction<WarehouseStock[]>>;
  transfers: StockTransferRecord[];
  config: RequiredFieldConfig;
  setConfig: React.Dispatch<React.SetStateAction<RequiredFieldConfig>>;
  onPostTransfer: (tr: StockTransferRecord) => void;
  pos?: PoRecord[];
  withdrawals?: WithdrawalRecord[];
  receivings?: ReceivingRecord[];
  adjustments?: StockAdjustmentRecord[];
  onPostAdjustment?: (adj: StockAdjustmentRecord) => void;
  smtpConfig?: SmtpConfig;
  setSmtpConfig?: React.Dispatch<React.SetStateAction<SmtpConfig>>;
  onAddLog?: (module: string, docNo: string, action: string, comments: string) => void;
  businessUnit?: string;
  activeRole?: UserRole;
  /** inventory: stock, movements, transfers. settings: validation rules and SMTP only (Administration). */
  mode?: 'inventory' | 'settings';
}

export function TransfersAndSettingsModule({
  stock,
  setStock,
  transfers,
  config,
  setConfig,
  onPostTransfer,
  pos = [],
  withdrawals = [],
  receivings = [],
  adjustments = [],
  onPostAdjustment,
  smtpConfig,
  setSmtpConfig,
  onAddLog,
  businessUnit = 'PROJ-TWRB',
  activeRole,
  mode = 'inventory',
}: TransfersAndSettingsProps) {
  const canManageInventory =
    activeRole === 'Warehouse Manager' || activeRole === 'Admin' || activeRole === 'Purchaser';
  const isPurchaser = activeRole === 'Purchaser';
  const isWarehouse = activeRole === 'Warehouse Manager';
  // Local SMTP state if parent doesn't provide setter
  const [localSmtp, setLocalSmtp] = useState<SmtpConfig>(
    smtpConfig || {
      host: 'smtp.triforcegs.com.ph',
      port: 587,
      encryption: 'TLS',
      username: 'procurement@triforcegs.com.ph',
      password: '••••••••••••',
      fromEmail: 'procurement@triforcegs.com.ph',
      fromName: 'Infor SunSystems Construction Procurement',
      recipientBoqToPr: 'purchasing@triforcegs.com.ph',
      notifyOnBoqToPr: true,
      notifyOnPoApproval: true,
      notifyOnLowStock: true,
      lastTestedAt: '2026-11-19 10:15',
      status: 'Connected',
    }
  );

  const activeSmtp = smtpConfig || localSmtp;
  const updateSmtp = (patch: Partial<SmtpConfig>) => {
    if (setSmtpConfig) {
      setSmtpConfig((prev) => ({ ...prev, ...patch }));
    } else {
      setLocalSmtp((prev) => ({ ...prev, ...patch }));
    }
  };

  // Section tab state
  const [selectedSection, setActiveSection] = useState<'overview' | 'movements' | 'stock' | 'transfers' | 'rules'>(
    isPurchaser || isWarehouse ? 'stock' : 'overview'
  );
  const activeSection = mode === 'settings' ? 'rules' : selectedSection === 'rules' ? 'overview' : selectedSection;
  const [showStockSummary, setShowStockSummary] = useState(false);
  const [showAvailabilityReport, setShowAvailabilityReport] = useState(false);
  const [showTransferSummary, setShowTransferSummary] = useState(false);
  const stkCols = useColumnWidths('oth-stock', OTH_STK_DEFAULTS);
  const trfCols = useColumnWidths('oth-transfers', OTH_TRF_DEFAULTS);

  // Stock Transfer state
  const [type, setType] = useState<'Stock Transfer' | 'Excess Return to Warehouse'>('Excess Return to Warehouse');
  const [selectedItemCode, setSelectedItemCode] = useState(stock[0]?.itemCode || '');
  const [fromLocation, setFromLocation] = useState('Zone A - Pump Room');
  const [toLocation, setToLocation] = useState('Central Warehouse');
  const [qty, setQty] = useState(2);
  const [reason, setReason] = useState('Excess material after installation');
  const [toast, setToast] = useState<string | null>(null);

  // Admin inventory search & filter
  const [inventorySearch, setInventorySearch] = useState('');
  const [systemFilter, setSystemFilter] = useState('ALL');

  // Inventory 2 Forms Tab: Form 1 = Issuances (Outflow), Form 2 = PO Receivings (Inflow)
  const [activeInventoryForm, setActiveInventoryForm] = useState<'issuance' | 'po'>('issuance');

  // SMTP Testing feedback state
  const [isTestingSmtp, setIsTestingSmtp] = useState(false);

  // Add Item to Inventory form state (visible by default for authorized roles)
  const [showAddItemForm, setShowAddItemForm] = useState(canManageInventory);
  const [newItemCode, setNewItemCode] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemUom, setNewItemUom] = useState('PC/s');
  const [newItemTag, setNewItemTag] = useState('MECH');
  const [newItemLocation, setNewItemLocation] = useState('');
  const [newItemQty, setNewItemQty] = useState(0);

  // Physical Count / Stock Adjustment state
  const [adjStockId, setAdjStockId] = useState(stock[0]?.id || '');
  const [adjDelta, setAdjDelta] = useState(0);
  const [adjReason, setAdjReason] = useState<StockAdjustmentRecord['reason']>('Physical Count');
  const [ledgerItemFilter, setLedgerItemFilter] = useState('ALL');
  const [printingWd, setPrintingWd] = useState<WithdrawalRecord | null>(null);

  const handlePostStockAdjustment = () => {
    const target = stock.find((s) => s.id === adjStockId) || stock[0];
    if (!target || adjDelta === 0) return;
    if (setStock) {
      setStock((prev) =>
        prev.map((s) =>
          s.id === target.id
            ? { ...s, availableStock: Math.max(0, s.availableStock + adjDelta) }
            : s
        )
      );
    }
    const adjNo = `ADJ-2026-${String(adjustments.length + 1).padStart(3, '0')}`;
    const rec: StockAdjustmentRecord = {
      id: `adj-${Date.now()}`,
      adjNo,
      itemCode: target.itemCode,
      description: target.description,
      assignedLocation: target.assignedLocation,
      qtyDelta: adjDelta,
      uom: target.uom,
      reason: adjReason,
      performedBy: activeRole || 'Warehouse Manager',
      performedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    if (onPostAdjustment) onPostAdjustment(rec);
    if (onAddLog) {
      onAddLog('INVENTORY', adjNo, `Stock Adjustment (${adjReason})`, `${target.itemCode} ${adjDelta > 0 ? '+' : ''}${adjDelta} ${target.uom}`);
    }
    setAdjDelta(0);
    notify(`Posted ${adjNo}: ${target.itemCode} (${adjDelta > 0 ? '+' : ''}${adjDelta} ${target.uom}).`);
  };

  const handleAddStockItem = () => {
    if (!newItemCode.trim() || !newItemDesc.trim()) return;
    if (!setStock) return;
    const item: WarehouseStock = {
      id: `stk-new-${Date.now()}`,
      itemCode: newItemCode.trim().toUpperCase(),
      description: newItemDesc.trim(),
      uom: newItemUom,
      systemTag: newItemTag,
      assignedLocation: newItemLocation.trim() || 'Central Warehouse',
      availableStock: newItemQty,
      reservedStock: 0,
    };
    setStock((prev) => [...prev, item]);
    if (onAddLog) {
      onAddLog('Inventory', item.itemCode, 'Item Added to Inventory', `${item.description} — ${item.availableStock} ${item.uom} @ ${item.assignedLocation}`);
    }
    notify(`${item.itemCode} added to inventory.`);
    setNewItemCode('');
    setNewItemDesc('');
    setNewItemUom('PC/s');
    setNewItemTag('MECH');
    setNewItemLocation('');
    setNewItemQty(0);
  };

  const handleUploadInventoryCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !setStock) return;
    try {
      const { rows } = await parseSpreadsheetFile(file);
      const parsed: WarehouseStock[] = [];
      rows.forEach((row, idx) => {
        const itemCode = pickCell(row, ['itemcode', 'code', 'item']);
        const description = pickCell(row, ['description', 'longdescription', 'desc', 'itemdescription', 'shortheading']);
        if (!itemCode || !description) return;
        const uom = pickCell(row, ['uom', 'baseitemunit', 'unitofpurchase']) || 'PC/s';
        const systemTag =
          pickCell(row, ['systemtag', 'system', 'commoditycode', 'lookupcode']) || 'MECH';
        const assignedLocation =
          pickCell(row, ['assignedlocation', 'defaultlocationid', 'location']) || 'Central Warehouse';
        const availableStock = Number(pickCell(row, ['availablestock', 'stock', 'qty', 'openingstock'])) || 0;

        parsed.push({
          id: `stk-xl-${Date.now()}-${idx}`,
          itemCode: itemCode.toUpperCase(),
          description,
          uom,
          systemTag,
          assignedLocation,
          availableStock,
          reservedStock: 0,
        });
      });

      if (parsed.length > 0) {
        setStock((prev) => [...prev, ...parsed]);
        if (onAddLog) {
          onAddLog('Inventory', file.name, 'Excel/CSV Upload', `Imported ${parsed.length} item(s) to inventory.`);
        }
        notify(`Imported ${parsed.length} item(s) from ${file.name}.`);
      } else {
        notify('No valid item rows found in the uploaded file.');
      }
    } catch {
      notify('Could not read file. Please upload a valid .xlsx, .xls, or .csv file.');
    } finally {
      e.target.value = '';
    }
  };

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  // -------------------------------------------------------------
  // Calculations: Percentage of Completion & Cost Projections
  // -------------------------------------------------------------
  const totalOrderQty = pos.reduce(
    (sum, p) => sum + p.items.reduce((iSum, it) => iSum + it.poQty, 0),
    0
  );

  const totalOrderBudget = pos.reduce(
    (sum, p) => sum + p.items.reduce((iSum, it) => iSum + (it.poQty * (it.unitPrice || 0)), 0),
    0
  );

  // Total Issued from Material Withdrawals
  const totalIssuedQty = withdrawals
    .filter((w) => w.status === 'With Stock')
    .reduce((sum, w) => sum + w.items.reduce((iSum, it) => iSum + it.requestedQty, 0), 0);

  // Estimate issued cost based on matched PO unit prices or standard rates
  const averageUnitCost = totalOrderQty > 0 ? totalOrderBudget / totalOrderQty : 4200;
  const totalIssuedCost = totalIssuedQty * averageUnitCost;

  // Percentage of Completion
  const completionPercentage = totalOrderQty > 0 ? (totalIssuedQty / totalOrderQty) * 100 : 0;
  const financialCompletionPercentage = totalOrderBudget > 0 ? (totalIssuedCost / totalOrderBudget) * 100 : 0;

  // Projection Cost at Completion = Actual Issued Cost + Remaining Qty * Avg Unit Rate
  const remainingQty = Math.max(0, totalOrderQty - totalIssuedQty);
  const projectedCostAtCompletion = totalIssuedCost + (remainingQty * averageUnitCost);
  const budgetVariance = totalOrderBudget - projectedCostAtCompletion;

  // Filtered Stock for Admin Items Inspector
  const filteredStock = stock.filter((s) => {
    const matchesSystem = systemFilter === 'ALL' || s.systemTag === systemFilter;
    const matchesQuery =
      s.itemCode.toLowerCase().includes(inventorySearch.toLowerCase()) ||
      s.description.toLowerCase().includes(inventorySearch.toLowerCase()) ||
      s.assignedLocation.toLowerCase().includes(inventorySearch.toLowerCase());
    return matchesSystem && matchesQuery;
  });

  const selectedStock = stock.find((s) => s.itemCode === selectedItemCode) || stock[0];

  const handlePostTransferSubmit = () => {
    if (!selectedStock || qty <= 0) return;
    const tr: StockTransferRecord = {
      id: `tr-${Date.now()}`,
      transferNo: nextDocNo('TR', transfers.map((t) => t.transferNo)),
      type,
      fromLocation,
      toLocation: type === 'Excess Return to Warehouse' ? 'Central Warehouse' : toLocation,
      itemCode: selectedStock.itemCode,
      description: selectedStock.description,
      qty,
      uom: selectedStock.uom,
      reason,
      performedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    onPostTransfer(tr);
    notify(`${tr.transferNo} (${type}) posted successfully.`);
  };

  const handleTestSmtp = async () => {
    setIsTestingSmtp(true);
    const testTime = new Date().toISOString().slice(0, 16).replace('T', ' ');
    try {
      const data = await testSmtpConnection(activeSmtp);
      if (!data.ok) {
        updateSmtp({ status: 'Failed', lastTestedAt: testTime });
        if (onAddLog) {
          onAddLog('SMTP', 'SMTP-TEST', 'Connection Failed', data.error || 'SMTP verification failed.');
        }
        notify(`SMTP Error: ${data.error || 'Verification failed'}`);
      } else {
        updateSmtp({ status: 'Connected', lastTestedAt: data.testedAt || testTime });
        if (onAddLog) {
          onAddLog(
            'SMTP',
            'SMTP-TEST',
            'Connection Verified (Nodemailer)',
            `Real SMTP handshake succeeded with ${activeSmtp.host}:${activeSmtp.port} (${activeSmtp.encryption}).`
          );
        }
        notify(`SMTP Test OK: Connected to ${activeSmtp.host}:${activeSmtp.port} via Nodemailer.`);
      }
    } catch {
      updateSmtp({ status: 'Failed', lastTestedAt: testTime });
      notify('SMTP service unreachable. Set SMTP_PASS in Vercel Environment Variables (or start local server on port 4000).');
    } finally {
      setIsTestingSmtp(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {toast && (
        <div className="bg-success-soft border border-success-line text-success px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {toast}
        </div>
      )}

      {/* Clean Sub-Navigation Tabs */}
      {mode === 'inventory' && (
      <div className="bg-white border border-line rounded-md p-2 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            isPurchaser
              ? ([
                  { key: 'stock', label: `Inventory Stock (${stock.length})` },
                  { key: 'overview', label: 'Cost & Movements' },
                ] as const)
              : isWarehouse
              ? ([
                  { key: 'stock', label: `Inventory Stock (${stock.length})` },
                  { key: 'movements', label: `Issuance & PO Inflows (${withdrawals.length})` },
                  { key: 'transfers', label: `Stock Transfers (${transfers.length})` },
                  { key: 'overview', label: 'Cost & Completion' },
                ] as const)
              : ([
                  { key: 'overview', label: 'Cost & Completion' },
                  { key: 'movements', label: `Issuance & PO Inflows (${withdrawals.length})` },
                  { key: 'stock', label: `Inventory Stock (${stock.length})` },
                  { key: 'transfers', label: `Stock Transfers (${transfers.length})` },
                ] as const)
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveSection(tab.key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                activeSection === tab.key
                  ? 'bg-brand text-white'
                  : 'bg-surface-sunken text-ink hover:bg-line-soft border border-line'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="text-2xs text-ink-muted px-0.5">
          {activeSection === 'stock' &&
            'Search current warehouse stock levels and manually add new items to inventory.'}
          {activeSection === 'movements' &&
            'View warehouse material issuances (with Print Receipt for receiver signature) and PO receivings.'}
          {activeSection === 'overview' &&
            'Review PO budget vs. site issuance completion and projected cost.'}
          {activeSection === 'transfers' &&
            'Log site-to-site stock transfers or excess material returns back to Central Warehouse.'}
          {activeSection === 'rules' &&
            'Configure required-field validation rules and SMTP email notifications.'}
        </p>
      </div>
      )}

      {activeSection === 'overview' && (
        <>
      {/* ========================================================================= */}
      {/* 1. ISSUANCE TOTAL / TOTAL ORDER % OF COMPLETION & PROJECTION COST CARD   */}
      {/* ========================================================================= */}
      <div className="bg-white border border-line rounded-md p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-brand" />
            <span className="text-sm font-semibold text-ink">
              Project Cost &amp; Completion Overview
            </span>
            <span className="text-2xs text-ink-muted">
              (Site Withdrawals vs. Purchase Order Budget)
            </span>
          </div>
          <span className="text-2xs text-ink-muted font-mono">
            Project: {businessUnit} • Base Currency: PHP (₱)
          </span>
        </div>

        {/* 4 Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Total Order */}
          <div className="border border-line rounded-md p-2.5 bg-surface-subtle space-y-1">
            <div className="text-2xs font-bold uppercase text-ink-muted flex items-center justify-between">
              <span>Total Orders (PO Budget)</span>
              <Boxes className="w-3.5 h-3.5 text-brand-strong" />
            </div>
            <div className="text-lg font-bold text-ink font-mono">
              ₱ {totalOrderBudget.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-2xs text-ink-muted">
              Total Material Qty: <strong className="text-ink">{totalOrderQty} units</strong> across {pos.length} POs
            </div>
          </div>

          {/* Total Issuance */}
          <div className="border border-line rounded-md p-2.5 bg-surface-subtle space-y-1">
            <div className="text-2xs font-bold uppercase text-ink-muted flex items-center justify-between">
              <span>Total Issuance to Site</span>
              <PackageMinus className="w-3.5 h-3.5 text-success" />
            </div>
            <div className="text-lg font-bold text-success font-mono">
              ₱ {totalIssuedCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-2xs text-ink-muted">
              Total Issued Qty: <strong className="text-success">{totalIssuedQty} units</strong> ({withdrawals.length} Slips)
            </div>
          </div>

          {/* Percentage of Completion */}
          <div className="border border-line rounded-md p-2.5 bg-surface-subtle space-y-1.5">
            <div className="text-2xs font-bold uppercase text-ink-muted flex items-center justify-between">
              <span>Percentage of Completion</span>
              <Percent className="w-3.5 h-3.5 text-brand" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-black text-brand font-mono">
                {completionPercentage.toFixed(1)}%
              </span>
              <span className="text-2xs text-ink-muted">
                (Spend: {financialCompletionPercentage.toFixed(1)}%)
              </span>
            </div>
            {/* Progress bar */}
            <div className="w-full bg-line-soft h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-brand h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, completionPercentage)}%` }}
              />
            </div>
          </div>

          {/* Projection Cost at Completion */}
          <div className="border border-line rounded-md p-2.5 bg-surface-subtle space-y-1">
            <div className="text-2xs font-bold uppercase text-ink-muted flex items-center justify-between">
              <span>Projected Cost at Completion</span>
              <ShieldCheck className="w-3.5 h-3.5 text-success" />
            </div>
            <div className="text-lg font-bold text-ink font-mono">
              ₱ {projectedCostAtCompletion.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-2xs text-success font-medium flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>Variance: ₱ {budgetVariance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (On Track)</span>
            </div>
          </div>
        </div>

        {/* Visual Pie Charts (Units & Budget Breakdown) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {/* Pie 1: Material Completion (Units) */}
          {(() => {
            const pct = Math.min(100, Math.max(0, completionPercentage));
            const r = 36;
            const c = 2 * Math.PI * r;
            const filled = (pct / 100) * c;
            return (
              <div className="border border-line rounded-md p-3 bg-surface-subtle flex items-center gap-4">
                <div className="relative w-24 h-24 shrink-0">
                  <svg viewBox="0 0 100 100" className="w-24 h-24 -rotate-90">
                    <circle cx="50" cy="50" r={r} fill="none" stroke="#dbe4ee" strokeWidth="16" />
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke="#137333"
                      strokeWidth="16"
                      strokeDasharray={`${filled} ${c}`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xs font-black text-ink font-mono">{pct.toFixed(1)}%</span>
                    <span className="text-2xs uppercase text-ink-muted">Issued</span>
                  </div>
                </div>
                <div className="space-y-1.5 text-xs flex-1 min-w-0">
                  <div className="font-bold text-ink uppercase text-2xs tracking-wide">
                    Material Completion (Units)
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-ink-muted">
                      <span className="w-2.5 h-2.5 rounded-xs bg-success inline-block" />
                      Issued to Site
                    </span>
                    <span className="font-mono font-semibold text-success">{totalIssuedQty} units</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-ink-muted">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#dbe4ee] inline-block" />
                      Remaining on Order
                    </span>
                    <span className="font-mono font-semibold text-ink">{remainingQty} units</span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Pie 2: Budget Spend Breakdown (PHP) */}
          {(() => {
            const pct = Math.min(100, Math.max(0, financialCompletionPercentage));
            const r = 36;
            const c = 2 * Math.PI * r;
            const filled = (pct / 100) * c;
            const remainingBudget = Math.max(0, totalOrderBudget - totalIssuedCost);
            return (
              <div className="border border-line rounded-md p-3 bg-surface-subtle flex items-center gap-4">
                <div className="relative w-24 h-24 shrink-0">
                  <svg viewBox="0 0 100 100" className="w-24 h-24 -rotate-90">
                    <circle cx="50" cy="50" r={r} fill="none" stroke="#dbe4ee" strokeWidth="16" />
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke="#0072ed"
                      strokeWidth="16"
                      strokeDasharray={`${filled} ${c}`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xs font-black text-ink font-mono">{pct.toFixed(1)}%</span>
                    <span className="text-2xs uppercase text-ink-muted">Spent</span>
                  </div>
                </div>
                <div className="space-y-1.5 text-xs flex-1 min-w-0">
                  <div className="font-bold text-ink uppercase text-2xs tracking-wide">
                    Budget Spend Breakdown (PHP)
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-ink-muted">
                      <span className="w-2.5 h-2.5 rounded-xs bg-brand inline-block" />
                      Issued Value
                    </span>
                    <span className="font-mono font-semibold text-brand-strong">
                      ₱ {totalIssuedCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-ink-muted">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#dbe4ee] inline-block" />
                      Remaining PO Budget
                    </span>
                    <span className="font-mono font-semibold text-ink">
                      ₱ {remainingBudget.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

        </>
      )}

      {activeSection === 'movements' && (
        <>
      {/* ========================================================================= */}
      {/* 2. INVENTORY 2 FORMS: FORM 1 (ISSUANCE) vs FORM 2 (PO RECEIVING)         */}
      {/* ========================================================================= */}
      <div className="bg-white border border-line rounded-md">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-ink">
              Inventory Movement Forms (Issuance vs. PO Inflows)
            </span>
          </div>

          {/* Form Switcher Tabs */}
          <div className="flex items-center bg-line-soft border border-line rounded-md p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveInventoryForm('issuance')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 font-semibold rounded-md transition-colors cursor-pointer ${
                activeInventoryForm === 'issuance'
                  ? 'bg-brand text-white shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <PackageMinus className="w-3.5 h-3.5" /> Form 1: Issuances (Stock Out / WD)
            </button>
            <button
              type="button"
              onClick={() => setActiveInventoryForm('po')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 font-semibold rounded-md transition-colors cursor-pointer ${
                activeInventoryForm === 'po'
                  ? 'bg-brand text-white shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <PackageCheck className="w-3.5 h-3.5" /> Form 2: PO Receivings (Stock In / RCV)
            </button>
          </div>
        </div>

        {/* Form 1: Material Issuances (Stock Outflow) */}
        {activeInventoryForm === 'issuance' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-sunken border-b border-line text-ink">
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Withdrawal Slip #</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">System Category</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Job No.</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Requester</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Item Issued</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line text-right">Issued Qty</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Date Performed</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Stock Status</th>
                  <th className="px-2.5 py-1.5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {withdrawals.map((w, idx) => (
                  <tr key={w.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                    <td className="px-2.5 py-1.5 font-mono font-semibold text-brand-strong border-r border-line-soft">
                      <TxnLink docNo={w.wdNo} className="font-semibold" />
                    </td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft">{w.systemTag}</td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft font-mono text-ink-muted">{w.jobNo}</td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft">{w.requestedBy}</td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft">
                      <div className="font-mono font-semibold">
                        {w.items[0]?.itemCode && <ItemLink code={w.items[0].itemCode} className="font-semibold" />}
                      </div>
                      <div className="text-2xs text-ink-muted truncate max-w-xs">{w.items[0]?.description}</div>
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-bold text-success border-r border-line-soft">
                      {w.items[0]?.requestedQty} {w.items[0]?.uom}
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-ink-muted border-r border-line-soft">{w.performedAt}</td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft">
                      <StatusBadge status={w.status} />
                    </td>
                    <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setPrintingWd(w)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-line-soft text-ink border border-line rounded-md text-2xs font-semibold cursor-pointer"
                        title="Print Issuance Receipt for Signature"
                      >
                        <Printer className="w-3 h-3 text-brand" /> Print Receipt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Form 2: PO Goods Receivings (Stock Inflow) */}
        {activeInventoryForm === 'po' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-sunken border-b border-line text-ink">
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Receiving #</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Purchase Order #</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Ref Doc / IAAS2</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">DR No. &amp; Date</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Delivered Items</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line text-right">Qty Received</th>
                  <th className="px-2.5 py-1.5 font-semibold border-r border-line">Stocking Date</th>
                  <th className="px-2.5 py-1.5 font-semibold">Receiving Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {receivings.map((r, idx) => (
                  <tr key={r.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                    <td className="px-2.5 py-1.5 font-mono font-semibold text-brand-strong border-r border-line-soft">{r.grnNo}</td>
                    <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">{r.poNo}</td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft">
                      <div>{r.refDocNo}</div>
                      <div className="text-2xs font-mono text-ink-muted">{r.iaas2RefNo}</div>
                    </td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft">
                      {r.drNo} ({r.drDate})
                    </td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft">
                      <div className="font-mono font-semibold">{r.items[0]?.itemCode}</div>
                      <div className="text-2xs text-ink-muted truncate max-w-xs">{r.items[0]?.description}</div>
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-bold text-brand border-r border-line-soft">
                      {r.items.reduce((sum, it) => sum + it.actualReceivedQty, 0)} units
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-ink-muted border-r border-line-soft">{r.performedAt}</td>
                    <td className="px-2.5 py-1.5">
                      <StatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

        </>
      )}

      {activeSection === 'stock' && (
        <>
      {/* ========================================================================= */}
      {/* 3. INVENTORY SYSTEM FOR ADMIN CHECKING THE ITEMS (STOCK INSPECTION)       */}
      {/* ========================================================================= */}
      <div className="bg-white border border-line rounded-md">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-ink">
              Admin Inventory Master Inspection &amp; Stock Checking
            </span>
            <span className="text-xs bg-brand-soft text-brand-strong border border-brand-line px-2 py-0.5 rounded-md font-semibold">
              {filteredStock.length} Active Items
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowStockSummary(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-line-soft text-ink border border-line rounded-md text-2xs font-semibold cursor-pointer"
            >
              <FileBarChart2 className="w-3 h-3" /> Summary Report
            </button>
            <button
              type="button"
              onClick={() => setShowAvailabilityReport(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand-soft hover:bg-[#d0e6ff] text-brand-strong border border-brand-line rounded-md text-2xs font-semibold cursor-pointer"
              title="Availability Stock & Drop-Off Location Report (PDF & Excel)"
            >
              <FileBarChart2 className="w-3 h-3" /> Availability &amp; Drop-Off Report
            </button>
            {canManageInventory && (
              <>
                <button
                  onClick={() => setShowAddItemForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand-soft hover:bg-[#d0e6ff] text-brand-strong border border-brand-line rounded-md text-2xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> {showAddItemForm ? 'Hide Item Input' : 'Add Item to Inventory'}
                </button>
                <label className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-line-soft text-ink border border-line rounded-md text-2xs font-semibold cursor-pointer">
                  <Upload className="w-3 h-3 text-success" /> Upload Excel / CSV
                  <input type="file" accept=".xlsx,.xls,.csv" onChange={handleUploadInventoryCsv} className="hidden" />
                </label>
              </>
            )}

            {/* System Filter */}
            <div className="flex items-center gap-1 text-xs">
              <span className="text-ink-muted">System:</span>
              <select
                value={systemFilter}
                onChange={(e) => setSystemFilter(e.target.value)}
                className="h-7 text-xs border border-line rounded-md px-2 bg-white"
              >
                <option value="ALL">All Systems</option>
                {Array.from(new Set(stock.map((s) => s.systemTag))).map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>

            {/* Search */}
            <div className="relative w-48 sm:w-60">
              <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                value={inventorySearch}
                onChange={(e) => setInventorySearch(e.target.value)}
                placeholder="Search item, code, location..."
                className="w-full h-7 pl-7 pr-2 text-xs border border-line rounded-md bg-white"
              />
            </div>
          </div>
        </div>

        {showAddItemForm && (
          <div className="px-3 py-3 bg-brand-soft border-b border-brand-line">
            <div className="text-2xs font-bold text-brand-strong uppercase tracking-wide mb-2 flex items-center justify-between">
              <span>New Inventory Item</span>
              <button onClick={() => setShowAddItemForm(false)} className="text-ink-muted hover:text-ink cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              <div className="flex flex-col gap-0.5">
                <label className="text-2xs font-semibold text-ink-muted uppercase">Item Code *</label>
                <input
                  value={newItemCode}
                  onChange={(e) => setNewItemCode(e.target.value)}
                  placeholder="MAT-XXX-00"
                  className="h-7 px-2 text-xs border border-line rounded-md bg-white font-mono"
                />
              </div>
              <div className="flex flex-col gap-0.5 col-span-2">
                <label className="text-2xs font-semibold text-ink-muted uppercase">Description *</label>
                <input
                  value={newItemDesc}
                  onChange={(e) => setNewItemDesc(e.target.value)}
                  placeholder="e.g. Gate Valve, Flanged PN16 - 100mm"
                  className="h-7 px-2 text-xs border border-line rounded-md bg-white"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-2xs font-semibold text-ink-muted uppercase">UOM</label>
                <select
                  value={newItemUom}
                  onChange={(e) => setNewItemUom(e.target.value)}
                  className="h-7 px-2 text-xs border border-line rounded-md bg-white"
                >
                  <option>PC/s</option>
                  <option>lot</option>
                  <option>m</option>
                  <option>kg</option>
                  <option>set</option>
                </select>
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-2xs font-semibold text-ink-muted uppercase">System Tag</label>
                <select
                  value={newItemTag}
                  onChange={(e) => setNewItemTag(e.target.value)}
                  className="h-7 px-2 text-xs border border-line rounded-md bg-white"
                >
                  {Array.from(
                    new Set([
                      'MECH',
                      'ELEC',
                      'CIVIL',
                      'PLBG',
                      'Fire Protection System',
                      'Fire Protection IWS System',
                      ...stock.map((s) => s.systemTag),
                    ])
                  ).map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-2xs font-semibold text-ink-muted uppercase">Location</label>
                <input
                  value={newItemLocation}
                  onChange={(e) => setNewItemLocation(e.target.value)}
                  placeholder="Central Warehouse"
                  className="h-7 px-2 text-xs border border-line rounded-md bg-white"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <label className="text-2xs font-semibold text-ink-muted uppercase">Opening Stock</label>
                <input
                  type="number"
                  value={newItemQty}
                  onChange={(e) => setNewItemQty(Number(e.target.value))}
                  className="h-7 px-2 text-xs border border-line rounded-md bg-white text-right"
                />
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                onClick={handleAddStockItem}
                disabled={!newItemCode.trim() || !newItemDesc.trim()}
                className="inline-flex items-center gap-1 px-3 py-1 bg-brand hover:bg-brand-strong disabled:bg-line text-white text-xs font-semibold rounded-md cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-3 h-3" /> Add to Inventory
              </button>
              <span className="text-2xs text-ink-muted">Item will appear immediately in the stock table and in the PR item picker after the next BOQ post.</span>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: stkCols.totalWidth(OTH_STK_KEYS) }}
          >
            <colgroup>{stkCols.colEls(OTH_STK_KEYS)}</colgroup>
            <thead>
              <tr className="bg-surface-sunken border-b border-line text-ink">
                {[
                  ['code', 'Item Code', ''],
                  ['desc', 'Description', ''],
                  ['sys', 'System Tag', ''],
                  ['loc', 'Location', ''],
                  ['avail', 'Available Stock', 'text-right bg-success-soft text-success'],
                  ['res', 'Reserved', 'text-right'],
                  ['uom', 'UOM', 'text-center'],
                ].map(([k, lbl, extra]) => (
                  <th key={k} className={`relative px-2.5 py-1.5 font-semibold border-r border-line ${extra}`}>
                    <div className="truncate">{lbl}</div>
                    <ColumnResizer onMouseDown={stkCols.startResize(k)} />
                  </th>
                ))}
                <th className="px-2.5 py-1.5 font-semibold">Stock Health Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredStock.map((s, idx) => {
                let statusBadge = 'In Stock (Healthy)';
                let statusStyle = 'bg-success-soft text-success border-success-line';
                if (s.availableStock === 0) {
                  statusBadge = 'Depleted / Out of Stock';
                  statusStyle = 'bg-danger-soft text-danger border-danger-line';
                } else if (s.availableStock < 10) {
                  statusBadge = 'Low Stock Reorder Alert';
                  statusStyle = 'bg-[#fff8e1] text-warning border-[#ffe082]';
                }

                return (
                  <tr key={s.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                    <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">
                      <ItemLink code={s.itemCode} className="font-semibold" />
                    </td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft">{s.description}</td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft text-ink-muted">{s.systemTag}</td>
                    <td className="px-2.5 py-1.5 border-r border-line-soft text-ink-muted">{s.assignedLocation}</td>
                    <td className="px-2.5 py-1.5 text-right font-bold font-mono text-success bg-[#f4fbf6] border-r border-line-soft">
                      {s.availableStock}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono text-ink-muted border-r border-line-soft">
                      {s.reservedStock}
                    </td>
                    <td className="px-2.5 py-1.5 text-center text-ink-muted border-r border-line-soft">{s.uom}</td>
                    <td className="px-2.5 py-1.5">
                      <span className={`inline-block px-1.5 py-0.5 rounded-md text-2xs font-semibold uppercase tracking-wide border ${statusStyle}`}>
                        {statusBadge}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Low-Stock Alert Strip + Export */}
      {(() => {
        const lowItems = stock.filter((s) => s.availableStock < (s.reorderPoint ?? 10));
        return (
          <div className="bg-white border border-line rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className={`w-4 h-4 ${lowItems.length > 0 ? 'text-warning' : 'text-success'}`} />
              <span>
                <strong>Reorder Alerts:</strong>{' '}
                {lowItems.length === 0
                  ? 'All stock items are above reorder thresholds.'
                  : `${lowItems.length} item(s) below reorder threshold (${lowItems.map((l) => l.itemCode).join(', ')})`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  exportRowsToExcel(
                    'warehouse-stock.xlsx',
                    'Inventory Stock',
                    ['Item Code', 'Description', 'System', 'Location', 'Available', 'Reserved', 'UOM'],
                    stock.map((s) => [s.itemCode, s.description, s.systemTag, s.assignedLocation, s.availableStock, s.reservedStock, s.uom])
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-success hover:bg-success text-white rounded-md text-2xs font-semibold cursor-pointer"
              >
                <Download className="w-3 h-3" /> Export Stock Excel
              </button>
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    'warehouse-stock.csv',
                    ['Item Code', 'Description', 'System', 'Location', 'Available', 'Reserved', 'UOM'],
                    stock.map((s) => [s.itemCode, s.description, s.systemTag, s.assignedLocation, s.availableStock, s.reservedStock, s.uom])
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-line-soft border border-line rounded-md text-2xs font-semibold cursor-pointer"
              >
                <Download className="w-3 h-3 text-success" /> Export Stock CSV
              </button>
            </div>
          </div>
        );
      })()}

      {/* Physical Count / Stock Adjustments & Stock Ledger (Bin Card) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {canManageInventory && (
          <div className="bg-white border border-line rounded-md">
            <div className="px-3 py-2 bg-surface-sunken border-b border-line text-sm font-semibold text-ink">
              Physical Count / Stock Adjustment
            </div>
            <div className="p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Stock Item</label>
                  <select
                    value={adjStockId}
                    onChange={(e) => setAdjStockId(e.target.value)}
                    className="w-full h-7 px-2 border border-line rounded-md bg-white"
                  >
                    {stock.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.itemCode} — {s.assignedLocation} (Avail: {s.availableStock})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Qty Delta (+/-)</label>
                  <input
                    type="number"
                    value={adjDelta}
                    onChange={(e) => setAdjDelta(Number(e.target.value))}
                    className="w-full h-7 px-2 border border-line rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Reason</label>
                  <select
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value as StockAdjustmentRecord['reason'])}
                    className="w-full h-7 px-2 border border-line rounded-md bg-white"
                  >
                    <option value="Physical Count">Physical Count</option>
                    <option value="Damaged">Damaged</option>
                    <option value="Lost">Lost</option>
                    <option value="Expired">Expired</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handlePostStockAdjustment}
                  className="h-7 px-3 bg-brand hover:bg-brand-strong text-white rounded-md font-semibold cursor-pointer"
                >
                  Post Adjustment
                </button>
              </div>
              {adjustments.length > 0 && (
                <div className="border-t border-line-soft pt-2 space-y-1 max-h-28 overflow-y-auto">
                  {adjustments.slice(0, 5).map((a) => (
                    <div key={a.id} className="flex items-center justify-between text-2xs">
                      <span>
                        <strong className="font-mono">{a.adjNo}</strong> • <ItemLink code={a.itemCode} /> ({a.reason})
                      </span>
                      <span className={`font-mono font-bold ${a.qtyDelta >= 0 ? 'text-success' : 'text-danger'}`}>
                        {a.qtyDelta >= 0 ? `+${a.qtyDelta}` : a.qtyDelta} {a.uom}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Stock Ledger (Bin Card) */}
        <div className={`bg-white border border-line rounded-md ${!canManageInventory ? 'lg:col-span-2' : ''}`}>
          <div className="px-3 py-2 bg-surface-sunken border-b border-line flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">
              Stock Ledger / Bin Card Movements
            </span>
            <select
              value={ledgerItemFilter}
              onChange={(e) => setLedgerItemFilter(e.target.value)}
              className="h-6 px-2 text-2xs border border-line rounded-md bg-white font-mono"
            >
              <option value="ALL">All Items</option>
              {Array.from(new Set(stock.map((s) => s.itemCode))).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="max-h-52 overflow-y-auto">
            <table className="w-full text-left border-collapse text-2xs">
              <thead>
                <tr className="bg-surface-sunken border-b border-line">
                  <th className="px-2 py-1 font-semibold">Doc No.</th>
                  <th className="px-2 py-1 font-semibold">Type</th>
                  <th className="px-2 py-1 font-semibold">Item</th>
                  <th className="px-2 py-1 font-semibold text-right">Qty</th>
                  <th className="px-2 py-1 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {[
                  ...receivings.flatMap((r) =>
                    r.items.map((it) => ({
                      key: `rcv-${r.id}-${it.id}`,
                      docNo: r.grnNo,
                      type: 'GRN (+)',
                      itemCode: it.itemCode,
                      qty: `+${it.actualReceivedQty}`,
                      positive: true,
                      at: r.performedAt,
                    }))
                  ),
                  ...withdrawals.flatMap((w) =>
                    w.items.map((it, i) => ({
                      key: `wd-${w.id}-${i}`,
                      docNo: w.wdNo,
                      type: 'WD (-)',
                      itemCode: it.itemCode,
                      qty: `-${it.requestedQty}`,
                      positive: false,
                      at: w.performedAt,
                    }))
                  ),
                  ...adjustments.map((a) => ({
                    key: `adj-${a.id}`,
                    docNo: a.adjNo,
                    type: `ADJ (${a.reason})`,
                    itemCode: a.itemCode,
                    qty: a.qtyDelta >= 0 ? `+${a.qtyDelta}` : String(a.qtyDelta),
                    positive: a.qtyDelta >= 0,
                    at: a.performedAt,
                  })),
                ]
                  .filter((m) => ledgerItemFilter === 'ALL' || m.itemCode === ledgerItemFilter)
                  .slice(0, 15)
                  .map((m) => (
                    <tr key={m.key}>
                      <td className="px-2 py-1 font-mono"><TxnLink docNo={m.docNo} /></td>
                      <td className="px-2 py-1">{m.type}</td>
                      <td className="px-2 py-1 font-mono"><ItemLink code={m.itemCode} /></td>
                      <td className={`px-2 py-1 text-right font-mono font-bold ${m.positive ? 'text-success' : 'text-danger'}`}>
                        {m.qty}
                      </td>
                      <td className="px-2 py-1 text-right font-mono text-ink-muted">{m.at}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
        </>
      )}

      {activeSection === 'rules' && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* SMTP Configuration for BOQ to PR Email Dispatch */}
        <div className="bg-white border border-line rounded-md">
          <div className="px-3 py-2 bg-surface-sunken border-b border-line flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-ink flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-brand" />
              SMTP Setup for BOQ to PR Email Notifications
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-success-soft text-success border border-success-line rounded-md text-2xs font-bold uppercase">
              <CheckCircle2 className="w-3 h-3 text-success" /> {activeSmtp.status}
            </span>
          </div>

          <div className="p-3 space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-2xs font-semibold text-ink-muted mb-0.5">SMTP Host Server</label>
                <input
                  value={activeSmtp.host}
                  onChange={(e) => updateSmtp({ host: e.target.value })}
                  placeholder="smtp.triforcegs.com.ph"
                  className="w-full h-7 border border-line rounded-md px-2 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Port &amp; Security</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    value={activeSmtp.port}
                    onChange={(e) => updateSmtp({ port: Number(e.target.value) })}
                    className="w-16 h-7 border border-line rounded-md px-2 bg-white font-mono"
                  />
                  <select
                    value={activeSmtp.encryption}
                    onChange={(e) => updateSmtp({ encryption: e.target.value as 'TLS' | 'SSL' | 'None' })}
                    className="flex-1 h-7 border border-line rounded-md px-1 bg-white font-semibold"
                  >
                    <option value="TLS">TLS</option>
                    <option value="SSL">SSL</option>
                    <option value="None">None</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Username / Sender Email</label>
                <input
                  value={activeSmtp.username}
                  onChange={(e) => updateSmtp({ username: e.target.value, fromEmail: e.target.value })}
                  className="w-full h-7 border border-line rounded-md px-2 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Target Notification Email (BOQ &rarr; PR)</label>
                <input
                  value={activeSmtp.recipientBoqToPr}
                  onChange={(e) => updateSmtp({ recipientBoqToPr: e.target.value })}
                  className="w-full h-7 border border-line rounded-md px-2 bg-white font-mono"
                />
              </div>
            </div>

            {/* Notification Event Triggers */}
            <div className="border border-line-soft rounded-md p-2 bg-surface-subtle space-y-1.5">
              <div className="text-2xs font-bold uppercase text-ink-muted">
                Automated SMTP Event Triggers
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeSmtp.notifyOnBoqToPr}
                  onChange={(e) => updateSmtp({ notifyOnBoqToPr: e.target.checked })}
                  className="w-3.5 h-3.5 accent-brand"
                />
                <span className="text-2xs font-medium text-ink">
                  Dispatch automated email when BOQ is converted / posted to PQTO/PR
                </span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeSmtp.notifyOnPoApproval}
                  onChange={(e) => updateSmtp({ notifyOnPoApproval: e.target.checked })}
                  className="w-3.5 h-3.5 accent-brand"
                />
                <span className="text-2xs font-medium text-ink">
                  Notify Applicant &amp; Warehouse Admin when Purchase Order is Approved
                </span>
              </label>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-2xs text-ink-muted font-mono">
                Last Handshake: {activeSmtp.lastTestedAt || 'Never'}
              </span>
              <button
                type="button"
                onClick={handleTestSmtp}
                disabled={isTestingSmtp}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3 h-3" />
                <span>{isTestingSmtp ? 'Testing...' : 'Test SMTP Connection'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Validation Rules */}
        <div className="bg-white border border-line rounded-md">
          <div className="px-3 py-2 bg-surface-sunken border-b border-line text-sm font-semibold text-ink">
              System Field &amp; Validation Rules
            </div>
            <div className="p-3 space-y-1 text-xs">
              {[
                { key: 'refDocNo', label: 'Require Reference Document No. (PR / PO)' },
                { key: 'iaas2RefNo', label: 'Require IAAS2 Reference No. (PO / Receiving)' },
                { key: 'attachments', label: 'Require File Attachments (PDF, JPG, etc.)' },
                { key: 'drDate', label: 'Require Date Refer to DR (Receiving)' },
                { key: 'blockExceedPqto', label: 'Block PR Qty exceeding PQTO Remaining Qty' },
              ].map((item) => {
                const k = item.key as keyof RequiredFieldConfig;
                return (
                  <label
                    key={k}
                    className="flex items-center justify-between px-2.5 py-1.5 border border-line rounded-md hover:bg-surface-subtle cursor-pointer"
                  >
                    <span className="font-medium text-ink">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={config[k]}
                      onChange={(e) => setConfig((prev) => ({ ...prev, [k]: e.target.checked }))}
                      className="w-4 h-4 accent-brand"
                    />
                  </label>
                );
              })}
            </div>
          </div>
      </div>
      )}

      {activeSection === 'transfers' && (
        <>
          {/* Stock Transfer & Excess Return Form */}
          <div className="bg-white border border-line rounded-md">
            <div className="px-3 py-2 bg-surface-sunken border-b border-line flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">
                Stock transfer & excess return
              </span>
              <button
                onClick={handlePostTransferSubmit}
                className="px-3 py-1 bg-brand hover:bg-brand-strong text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                Post Transfer
              </button>
            </div>

            <div className="p-3 space-y-2.5 text-xs">
              <div className="flex border border-line rounded-md overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setType('Excess Return to Warehouse');
                    setToLocation('Central Warehouse');
                  }}
                  className={`flex-1 py-1 font-semibold cursor-pointer ${
                    type === 'Excess Return to Warehouse'
                      ? 'bg-brand text-white'
                      : 'bg-white text-ink'
                  }`}
                >
                  Excess Return to Warehouse
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setType('Stock Transfer');
                    setToLocation('Zone C - Basement');
                  }}
                  className={`flex-1 py-1 font-semibold border-l border-line cursor-pointer ${
                    type === 'Stock Transfer'
                      ? 'bg-brand text-white'
                      : 'bg-white text-ink'
                  }`}
                >
                  Site-to-Site Transfer
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Material Item</label>
                  <select
                    value={selectedItemCode}
                    onChange={(e) => setSelectedItemCode(e.target.value)}
                    className="w-full h-7 border border-line rounded-md px-2 bg-white"
                  >
                    {stock.map((s) => (
                      <option key={s.id} value={s.itemCode}>
                        {s.itemCode} — {s.description} (Avail: {s.availableStock})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">From Location</label>
                  <input
                    value={fromLocation}
                    onChange={(e) => setFromLocation(e.target.value)}
                    className="w-full h-7 border border-line rounded-md px-2 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">To Location</label>
                  <input
                    value={type === 'Excess Return to Warehouse' ? 'Central Warehouse' : toLocation}
                    disabled={type === 'Excess Return to Warehouse'}
                    onChange={(e) => setToLocation(e.target.value)}
                    className="w-full h-7 border border-line rounded-md px-2 bg-white disabled:bg-surface-sunken"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    value={qty}
                    onChange={(e) => setQty(Number(e.target.value))}
                    className="w-full h-7 border border-line rounded-md px-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Reason</label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full h-7 border border-line rounded-md px-2"
                  />
                </div>
              </div>
            </div>
          </div>

      {/* Transfer & Return Register Table */}
      <div className="bg-white border border-line rounded-md">
        <div className="px-3 py-2 bg-surface-sunken border-b border-line flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">
            Transfer &amp; Return Register ({transfers.length} Recorded)
          </span>
          <button
            type="button"
            onClick={() => setShowTransferSummary(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-line-soft text-ink border border-line rounded-md text-2xs font-semibold cursor-pointer"
          >
            <FileBarChart2 className="w-3 h-3" /> Summary Report
          </button>
        </div>
        <div className="overflow-x-auto">
          <table
            className="text-left border-collapse text-xs min-w-full"
            style={{ tableLayout: 'fixed', width: trfCols.totalWidth(OTH_TRF_KEYS) }}
          >
            <colgroup>{trfCols.colEls(OTH_TRF_KEYS)}</colgroup>
            <thead>
              <tr className="bg-surface-sunken border-b border-line text-ink">
                {[
                  ['trfNo', 'Transfer No.', ''],
                  ['type', 'Type', ''],
                  ['item', 'Item', ''],
                  ['route', 'From → To', ''],
                  ['qty', 'Qty', 'text-right'],
                ].map(([k, lbl, extra]) => (
                  <th key={k} className={`relative px-2.5 py-1.5 font-semibold border-r border-line ${extra}`}>
                    <div className="truncate">{lbl}</div>
                    <ColumnResizer onMouseDown={trfCols.startResize(k)} />
                  </th>
                ))}
                <th className="px-2.5 py-1.5 font-semibold">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {transfers.map((t, idx) => (
                <tr key={t.id} className={idx % 2 === 1 ? 'bg-surface-subtle' : 'bg-white'}>
                  <td className="px-2.5 py-1.5 font-mono font-semibold border-r border-line-soft">{t.transferNo}</td>
                  <td className="px-2.5 py-1.5 font-medium text-brand-strong border-r border-line-soft">{t.type}</td>
                  <td className="px-2.5 py-1.5 border-r border-line-soft">
                    {t.itemCode} — {t.description}
                  </td>
                  <td className="px-2.5 py-1.5 text-ink-muted border-r border-line-soft">
                    {t.fromLocation} &rarr; {t.toLocation}
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-semibold border-r border-line-soft">
                    {t.qty} {t.uom}
                  </td>
                  <td className="px-2.5 py-1.5 text-ink-muted">{t.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Low-Stock Alert Strip + Export */}
      {(() => {
        const lowItems = stock.filter((s) => s.availableStock < (s.reorderPoint ?? 10));
        return (
          <div className="bg-white border border-line rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className={`w-4 h-4 ${lowItems.length > 0 ? 'text-warning' : 'text-success'}`} />
              <span>
                <strong>Reorder Alerts:</strong>{' '}
                {lowItems.length === 0
                  ? 'All stock items are above reorder thresholds.'
                  : `${lowItems.length} item(s) below reorder threshold (${lowItems.map((l) => l.itemCode).join(', ')})`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  exportRowsToExcel(
                    'warehouse-stock.xlsx',
                    'Inventory Stock',
                    ['Item Code', 'Description', 'System', 'Location', 'Available', 'Reserved', 'UOM'],
                    stock.map((s) => [s.itemCode, s.description, s.systemTag, s.assignedLocation, s.availableStock, s.reservedStock, s.uom])
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-success hover:bg-success text-white rounded-md text-2xs font-semibold cursor-pointer"
              >
                <Download className="w-3 h-3" /> Export Stock Excel
              </button>
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    'warehouse-stock.csv',
                    ['Item Code', 'Description', 'System', 'Location', 'Available', 'Reserved', 'UOM'],
                    stock.map((s) => [s.itemCode, s.description, s.systemTag, s.assignedLocation, s.availableStock, s.reservedStock, s.uom])
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-line-soft border border-line rounded-md text-2xs font-semibold cursor-pointer"
              >
                <Download className="w-3 h-3 text-success" /> Export Stock CSV
              </button>
            </div>
          </div>
        );
      })()}

      {/* Physical Count / Stock Adjustments & Stock Ledger (Bin Card) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {canManageInventory && (
          <div className="bg-white border border-line rounded-md">
            <div className="px-3 py-2 bg-surface-sunken border-b border-line text-sm font-semibold text-ink">
              Physical Count / Stock Adjustment
            </div>
            <div className="p-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Stock Item</label>
                  <select
                    value={adjStockId}
                    onChange={(e) => setAdjStockId(e.target.value)}
                    className="w-full h-7 px-2 border border-line rounded-md bg-white"
                  >
                    {stock.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.itemCode} — {s.assignedLocation} (Avail: {s.availableStock})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Qty Delta (+/-)</label>
                  <input
                    type="number"
                    value={adjDelta}
                    onChange={(e) => setAdjDelta(Number(e.target.value))}
                    className="w-full h-7 px-2 border border-line rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-2xs font-semibold text-ink-muted mb-0.5">Reason</label>
                  <select
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value as StockAdjustmentRecord['reason'])}
                    className="w-full h-7 px-2 border border-line rounded-md bg-white"
                  >
                    <option value="Physical Count">Physical Count</option>
                    <option value="Damaged">Damaged</option>
                    <option value="Lost">Lost</option>
                    <option value="Expired">Expired</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handlePostStockAdjustment}
                  className="h-7 px-3 bg-brand hover:bg-brand-strong text-white rounded-md font-semibold cursor-pointer"
                >
                  Post Adjustment
                </button>
              </div>
              {adjustments.length > 0 && (
                <div className="border-t border-line-soft pt-2 space-y-1 max-h-28 overflow-y-auto">
                  {adjustments.slice(0, 5).map((a) => (
                    <div key={a.id} className="flex items-center justify-between text-2xs">
                      <span>
                        <strong className="font-mono">{a.adjNo}</strong> • <ItemLink code={a.itemCode} /> ({a.reason})
                      </span>
                      <span className={`font-mono font-bold ${a.qtyDelta >= 0 ? 'text-success' : 'text-danger'}`}>
                        {a.qtyDelta >= 0 ? `+${a.qtyDelta}` : a.qtyDelta} {a.uom}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Stock Ledger (Bin Card) */}
        <div className={`bg-white border border-line rounded-md ${!canManageInventory ? 'lg:col-span-2' : ''}`}>
          <div className="px-3 py-2 bg-surface-sunken border-b border-line flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">
              Stock Ledger / Bin Card Movements
            </span>
            <select
              value={ledgerItemFilter}
              onChange={(e) => setLedgerItemFilter(e.target.value)}
              className="h-6 px-2 text-2xs border border-line rounded-md bg-white font-mono"
            >
              <option value="ALL">All Items</option>
              {Array.from(new Set(stock.map((s) => s.itemCode))).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="max-h-52 overflow-y-auto">
            <table className="w-full text-left border-collapse text-2xs">
              <thead>
                <tr className="bg-surface-sunken border-b border-line">
                  <th className="px-2 py-1 font-semibold">Doc No.</th>
                  <th className="px-2 py-1 font-semibold">Type</th>
                  <th className="px-2 py-1 font-semibold">Item</th>
                  <th className="px-2 py-1 font-semibold text-right">Qty</th>
                  <th className="px-2 py-1 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {[
                  ...receivings.flatMap((r) =>
                    r.items.map((it) => ({
                      key: `rcv-${r.id}-${it.id}`,
                      docNo: r.grnNo,
                      type: 'GRN (+)',
                      itemCode: it.itemCode,
                      qty: `+${it.actualReceivedQty}`,
                      positive: true,
                      at: r.performedAt,
                    }))
                  ),
                  ...withdrawals.flatMap((w) =>
                    w.items.map((it, i) => ({
                      key: `wd-${w.id}-${i}`,
                      docNo: w.wdNo,
                      type: 'WD (-)',
                      itemCode: it.itemCode,
                      qty: `-${it.requestedQty}`,
                      positive: false,
                      at: w.performedAt,
                    }))
                  ),
                  ...adjustments.map((a) => ({
                    key: `adj-${a.id}`,
                    docNo: a.adjNo,
                    type: `ADJ (${a.reason})`,
                    itemCode: a.itemCode,
                    qty: a.qtyDelta >= 0 ? `+${a.qtyDelta}` : String(a.qtyDelta),
                    positive: a.qtyDelta >= 0,
                    at: a.performedAt,
                  })),
                ]
                  .filter((m) => ledgerItemFilter === 'ALL' || m.itemCode === ledgerItemFilter)
                  .slice(0, 15)
                  .map((m) => (
                    <tr key={m.key}>
                      <td className="px-2 py-1 font-mono"><TxnLink docNo={m.docNo} /></td>
                      <td className="px-2 py-1">{m.type}</td>
                      <td className="px-2 py-1 font-mono"><ItemLink code={m.itemCode} /></td>
                      <td className={`px-2 py-1 text-right font-mono font-bold ${m.positive ? 'text-success' : 'text-danger'}`}>
                        {m.qty}
                      </td>
                      <td className="px-2 py-1 text-right font-mono text-ink-muted">{m.at}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
        </>
      )}

      {showStockSummary && (
        <SummaryReportModal
          title="Warehouse Inventory Stock"
          headers={['Item Code', 'Description', 'System Tag', 'Location', 'Available Stock', 'Reserved', 'UOM']}
          rows={filteredStock.map((s) => [
            s.itemCode,
            s.description,
            s.systemTag,
            s.assignedLocation,
            String(s.availableStock),
            String(s.reservedStock),
            s.uom,
          ])}
          onClose={() => setShowStockSummary(false)}
        />
      )}

      {showAvailabilityReport && (
        <SummaryReportModal
          title="Availability Stock & Drop-Off Location Report"
          headers={[
            'Item Code',
            'Description',
            'System',
            'Drop-Off / Storage Location',
            'UOM',
            'On-Hand',
            'Reserved',
            'Net Available',
            'Incoming (Open PO)',
            'Reorder Point',
            'Status',
          ]}
          rows={filteredStock.map((s) => {
            const netAvail = Math.max(0, s.availableStock - s.reservedStock);
            const incomingPo = pos
              .filter((p) => p.status === 'Approved' || p.status === 'Partially Received')
              .reduce(
                (sum, p) =>
                  sum +
                  p.items
                    .filter((i) => i.itemCode.toUpperCase() === s.itemCode.toUpperCase())
                    .reduce((isum, i) => isum + Math.max(0, i.poQty - i.receivedQty), 0),
                0
              );
            const reorder = s.reorderPoint ?? 10;
            const status =
              s.availableStock <= 0
                ? 'Out of Stock'
                : s.availableStock <= reorder
                ? 'Low Stock'
                : 'In Stock';
            return [
              s.itemCode,
              s.description,
              s.systemTag,
              s.assignedLocation,
              s.uom,
              s.availableStock,
              s.reservedStock,
              netAvail,
              incomingPo,
              reorder,
              status,
            ];
          })}
          onClose={() => setShowAvailabilityReport(false)}
        />
      )}

      {showTransferSummary && (
        <SummaryReportModal
          title="Stock Transfers & Excess Returns"
          headers={['Transfer No.', 'Type', 'Item', 'From', 'To', 'Qty', 'UOM', 'Reason']}
          rows={transfers.map((t) => [
            t.transferNo,
            t.type,
            `${t.itemCode} — ${t.description}`,
            t.fromLocation,
            t.toLocation,
            String(t.qty),
            t.uom,
            t.reason,
          ])}
          onClose={() => setShowTransferSummary(false)}
        />
      )}

      {printingWd && (
        <WithdrawalPrintModal
          withdrawal={printingWd}
          onClose={() => setPrintingWd(null)}
        />
      )}
    </div>
  );
}
