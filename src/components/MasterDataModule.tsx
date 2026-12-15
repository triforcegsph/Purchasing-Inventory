import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  Database,
  Download,
  FileBarChart2,
  FolderKanban,
  Package,
  Plus,
  Ruler,
  Search,
  Trash2,
  Warehouse,
} from 'lucide-react';
import type {
  FuturePriceRule,
  ItemMasterRecord,
  ProjectDefinition,
  UomMasterRecord,
  VendorRecord,
  WarehouseRecord,
  WarehouseStock,
} from '../types/erp';
import { exportRowsToExcel } from '../utils/exportCsv';
import { SummaryReportModal } from './SharedUI';
import { ColumnResizer } from './ResizableColumns';
import { useColumnWidths } from '../utils/useColumnWidths';
import { LiveTypeAhead, type TypeAheadOption } from './workflow/LiveTypeAhead';

const MDR_ITEM_DEFAULTS: Record<string, number> = {
  code: 130,
  desc: 280,
  uom: 70,
  sys: 115,
  loc: 175,
  avail: 85,
  res: 80,
  reord: 100,
};
const MDR_ITEM_KEYS = Object.keys(MDR_ITEM_DEFAULTS);

const MDR_VND_DEFAULTS: Record<string, number> = {
  code: 100,
  name: 210,
  tin: 120,
  cat: 165,
  contact: 210,
  terms: 90,
  status: 115,
};
const MDR_VND_KEYS = Object.keys(MDR_VND_DEFAULTS);

const MDR_WH_DEFAULTS: Record<string, number> = {
  code: 115,
  name: 210,
  type: 135,
  proj: 110,
  mgr: 155,
  skus: 65,
  units: 95,
  status: 90,
};
const MDR_WH_KEYS = Object.keys(MDR_WH_DEFAULTS);

const MDR_PRICE_DEFAULTS: Record<string, number> = {
  code: 125,
  desc: 250,
  vendor: 190,
  effDate: 115,
  price: 115,
  status: 135,
  remarks: 185,
  action: 70,
};
const MDR_PRICE_KEYS = Object.keys(MDR_PRICE_DEFAULTS);

type MasterTab = 'items' | 'vendors' | 'warehouses' | 'projects' | 'pricing';

interface MasterDataModuleProps {
  stock: WarehouseStock[];
  setStock: React.Dispatch<React.SetStateAction<WarehouseStock[]>>;
  vendors: VendorRecord[];
  setVendors: React.Dispatch<React.SetStateAction<VendorRecord[]>>;
  warehouses: WarehouseRecord[];
  setWarehouses: React.Dispatch<React.SetStateAction<WarehouseRecord[]>>;
  projects: ProjectDefinition[];
  setProjects: React.Dispatch<React.SetStateAction<ProjectDefinition[]>>;
  uoms: UomMasterRecord[];
  setUoms: React.Dispatch<React.SetStateAction<UomMasterRecord[]>>;
  itemMaster?: ItemMasterRecord[];
  futurePrices?: FuturePriceRule[];
  setFuturePrices?: React.Dispatch<React.SetStateAction<FuturePriceRule[]>>;
  canEdit: boolean;
  onAddLog: (module: string, docNo: string, action: string, comments: string, spName?: string) => void;
}

export function MasterDataModule({
  stock,
  setStock,
  vendors,
  setVendors,
  warehouses,
  setWarehouses,
  projects,
  setProjects,
  uoms,
  setUoms,
  itemMaster = [],
  futurePrices = [],
  setFuturePrices,
  canEdit,
  onAddLog,
}: MasterDataModuleProps) {
  const [activeTab, setActiveTab] = useState<MasterTab>('items');
  const [search, setSearch] = useState('');
  const [vendorStatusFilter, setVendorStatusFilter] = useState<'ALL' | VendorRecord['status']>('ALL');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [showSummary, setShowSummary] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const itemCols = useColumnWidths('mdr-items', MDR_ITEM_DEFAULTS);
  const vndCols = useColumnWidths('mdr-vendors', MDR_VND_DEFAULTS);
  const whCols = useColumnWidths('mdr-warehouses', MDR_WH_DEFAULTS);
  const priceCols = useColumnWidths('mdr-pricing', MDR_PRICE_DEFAULTS);

  // Future Pricing state
  const todayIso = new Date().toISOString().slice(0, 10);
  const [priceSimDate, setPriceSimDate] = useState(todayIso);
  const [fpItemQuery, setFpItemQuery] = useState('');
  const [fpItemCode, setFpItemCode] = useState('');
  const [fpDesc, setFpDesc] = useState('');
  const [fpUom, setFpUom] = useState('PC/s');
  const [fpVendor, setFpVendor] = useState('');
  const [fpPrice, setFpPrice] = useState('');
  const [fpCurrency, setFpCurrency] = useState<'PHP' | 'USD'>('PHP');
  const [fpEffDate, setFpEffDate] = useState(todayIso);
  const [fpRemarks, setFpRemarks] = useState('');

  // Add Item Master form state
  const [showAddItem, setShowAddItem] = useState(false);
  const [newItemCode, setNewItemCode] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemUom, setNewItemUom] = useState('PC/s');
  const [newItemSysTag, setNewItemSysTag] = useState('SYS-MECH-01');
  const [newItemLocation, setNewItemLocation] = useState(warehouses[0]?.name || 'Site Central Laydown Yard');
  const [newItemReorder, setNewItemReorder] = useState('10');

  // Add Vendor form state
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [newVendorCode, setNewVendorCode] = useState('');
  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorTin, setNewVendorTin] = useState('');
  const [newVendorCategory, setNewVendorCategory] = useState('Pipes, Valves & Fittings');
  const [newVendorContact, setNewVendorContact] = useState('');
  const [newVendorEmail, setNewVendorEmail] = useState('');
  const [newVendorPhone, setNewVendorPhone] = useState('');
  const [newVendorTerms, setNewVendorTerms] = useState<VendorRecord['paymentTerms']>('Net 30');

  // Add Warehouse form state
  const [showAddWarehouse, setShowAddWarehouse] = useState(false);
  const [newWhCode, setNewWhCode] = useState('');
  const [newWhName, setNewWhName] = useState('');
  const [newWhType, setNewWhType] = useState<WarehouseRecord['type']>('Project Sub-Store');
  const [newWhProject, setNewWhProject] = useState(projects[0]?.code || 'PROJ-TWRB');
  const [newWhManager, setNewWhManager] = useState('');
  const [newWhNote, setNewWhNote] = useState('');

  // Add Project & UOM form state
  const [newProjCode, setNewProjCode] = useState('');
  const [newProjName, setNewProjName] = useState('');
  const [newProjJobNo, setNewProjJobNo] = useState('');
  const [newProjCostCenter, setNewProjCostCenter] = useState('');
  const [newUomCode, setNewUomCode] = useState('');
  const [newUomName, setNewUomName] = useState('');
  const [newUomCategory, setNewUomCategory] = useState<UomMasterRecord['category']>('Count');

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const q = search.trim().toLowerCase();

  const filteredItems = useMemo(
    () =>
      stock.filter((s) => {
        const matchesLoc = locationFilter === 'ALL' || s.assignedLocation === locationFilter;
        const matchesQ =
          !q ||
          s.itemCode.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.systemTag.toLowerCase().includes(q) ||
          s.assignedLocation.toLowerCase().includes(q);
        return matchesLoc && matchesQ;
      }),
    [stock, locationFilter, q]
  );

  const filteredVendors = useMemo(
    () =>
      vendors.filter((v) => {
        const matchesStatus = vendorStatusFilter === 'ALL' || v.status === vendorStatusFilter;
        const matchesQ =
          !q ||
          v.vendorCode.toLowerCase().includes(q) ||
          v.name.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q) ||
          v.contactPerson.toLowerCase().includes(q) ||
          v.tin.toLowerCase().includes(q);
        return matchesStatus && matchesQ;
      }),
    [vendors, vendorStatusFilter, q]
  );

  const filteredWarehouses = useMemo(
    () =>
      warehouses.filter(
        (w) =>
          !q ||
          w.code.toLowerCase().includes(q) ||
          w.name.toLowerCase().includes(q) ||
          w.type.toLowerCase().includes(q) ||
          w.manager.toLowerCase().includes(q) ||
          (w.projectCode || '').toLowerCase().includes(q)
      ),
    [warehouses, q]
  );

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const code = newItemCode.trim().toUpperCase();
    const desc = newItemDesc.trim();
    if (!code || !desc) return;
    if (stock.some((s) => s.itemCode.toUpperCase() === code && s.assignedLocation === newItemLocation)) {
      notify(`Item ${code} already exists at ${newItemLocation}.`);
      return;
    }
    const created: WarehouseStock = {
      id: `stk-mdr-${Date.now()}`,
      itemCode: code,
      description: desc,
      uom: newItemUom,
      systemTag: newItemSysTag.trim() || 'SYS-GEN-01',
      assignedLocation: newItemLocation,
      availableStock: 0,
      reservedStock: 0,
      reorderPoint: Math.max(0, Number(newItemReorder) || 0),
    };
    setStock((prev) => [created, ...prev]);
    onAddLog(
      'Master Data',
      code,
      'Item Master Created',
      `Added ${code} (${desc}) · UOM ${newItemUom} · Location ${newItemLocation}`
    );
    setNewItemCode('');
    setNewItemDesc('');
    setShowAddItem(false);
    notify(`Added Item Master ${code}`);
  };

  const handleUpdateItemReorder = (id: string, reorderPoint: number) => {
    if (!canEdit) return;
    const target = stock.find((s) => s.id === id);
    if (!target) return;
    const safeVal = Math.max(0, reorderPoint);
    setStock((prev) => prev.map((s) => (s.id === id ? { ...s, reorderPoint: safeVal } : s)));
    onAddLog(
      'Master Data',
      target.itemCode,
      'Item Master Updated',
      `Updated reorder level of ${target.itemCode} from ${target.reorderPoint ?? 0} to ${safeVal}`
    );
  };

  const handleAddVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const name = newVendorName.trim();
    const code = (newVendorCode.trim() || `VND-${String(vendors.length + 1).padStart(3, '0')}`).toUpperCase();
    if (!name) return;
    const created: VendorRecord = {
      id: `vnd-${Date.now()}`,
      vendorCode: code,
      name,
      tin: newVendorTin.trim() || 'Pending TIN',
      category: newVendorCategory.trim() || 'General Supplies',
      contactPerson: newVendorContact.trim() || 'Procurement Desk',
      email: newVendorEmail.trim() || 'sales@vendor.local',
      phone: newVendorPhone.trim() || '—',
      paymentTerms: newVendorTerms,
      status: 'Active',
    };
    setVendors((prev) => [created, ...prev]);
    onAddLog(
      'Master Data',
      code,
      'Supplier Created',
      `Registered vendor ${name} (${code}) · Terms ${newVendorTerms}`
    );
    setNewVendorCode('');
    setNewVendorName('');
    setNewVendorTin('');
    setNewVendorContact('');
    setNewVendorEmail('');
    setNewVendorPhone('');
    setShowAddVendor(false);
    notify(`Registered supplier ${name}`);
  };

  const handleChangeVendorStatus = (id: string, status: VendorRecord['status']) => {
    if (!canEdit) return;
    const target = vendors.find((v) => v.id === id);
    if (!target) return;
    setVendors((prev) => prev.map((v) => (v.id === id ? { ...v, status } : v)));
    onAddLog(
      'Master Data',
      target.vendorCode,
      'Supplier Status Updated',
      `${target.name} status changed from ${target.status} to ${status}`
    );
    notify(`${target.name} marked as ${status}`);
  };

  const handleAddWarehouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const code = newWhCode.trim().toUpperCase();
    const name = newWhName.trim();
    if (!code || !name) return;
    if (warehouses.some((w) => w.code.toUpperCase() === code || w.name.toLowerCase() === name.toLowerCase())) {
      notify('Warehouse code or name already exists.');
      return;
    }
    const created: WarehouseRecord = {
      id: `wh-${Date.now()}`,
      code,
      name,
      type: newWhType,
      projectCode: newWhProject,
      manager: newWhManager.trim() || 'Warehouse Manager',
      capacityNote: newWhNote.trim() || undefined,
      status: 'Active',
    };
    setWarehouses((prev) => [...prev, created]);
    onAddLog(
      'Master Data',
      code,
      'Warehouse Created',
      `Added ${name} (${code}) · Type ${newWhType}`
    );
    setNewWhCode('');
    setNewWhName('');
    setNewWhManager('');
    setNewWhNote('');
    setShowAddWarehouse(false);
    notify(`Added warehouse ${name}`);
  };

  const handleToggleWarehouseStatus = (id: string) => {
    if (!canEdit) return;
    const target = warehouses.find((w) => w.id === id);
    if (!target) return;
    const nextStatus = target.status === 'Active' ? 'Inactive' : 'Active';
    setWarehouses((prev) => prev.map((w) => (w.id === id ? { ...w, status: nextStatus } : w)));
    onAddLog(
      'Master Data',
      target.code,
      'Warehouse Status Updated',
      `${target.name} set to ${nextStatus}`
    );
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const code = newProjCode.trim().toUpperCase();
    const name = newProjName.trim();
    if (!code || !name) return;
    if (projects.some((p) => p.code.toUpperCase() === code)) {
      notify(`Project ${code} already exists.`);
      return;
    }
    const created: ProjectDefinition = {
      code,
      name,
      jobNo: newProjJobNo.trim() || `JOB-${new Date().getFullYear()}-${projects.length + 1}`,
      costCenter: newProjCostCenter.trim() || `CC-${code}`,
      status: 'Active',
    };
    setProjects((prev) => [...prev, created]);
    onAddLog(
      'Master Data',
      code,
      'Project Created',
      `Added project ${code} (${name}) · Job ${created.jobNo}`
    );
    setNewProjCode('');
    setNewProjName('');
    setNewProjJobNo('');
    setNewProjCostCenter('');
    notify(`Added project ${code}`);
  };

  const handleAddUom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const code = newUomCode.trim();
    const name = newUomName.trim();
    if (!code || !name) return;
    if (uoms.some((u) => u.code.toLowerCase() === code.toLowerCase())) {
      notify(`UOM ${code} already exists.`);
      return;
    }
    const created: UomMasterRecord = {
      id: `uom-${Date.now()}`,
      code,
      name,
      category: newUomCategory,
      status: 'Active',
    };
    setUoms((prev) => [...prev, created]);
    onAddLog(
      'Master Data',
      code,
      'UOM Created',
      `Added UOM ${code} (${name}) · ${newUomCategory}`
    );
    setNewUomCode('');
    setNewUomName('');
    notify(`Added UOM ${code}`);
  };

  // Summary / Excel export payload based on active tab
  const exportConfig = useMemo(() => {
    if (activeTab === 'items') {
      return {
        filename: 'master-item-catalog.xlsx',
        sheet: 'Item Master',
        title: 'Item Master & Catalog Summary',
        headers: ['Item Code', 'Description', 'UOM', 'System Tag', 'Location', 'Available', 'Reserved', 'Reorder Point'],
        rows: filteredItems.map((s) => [
          s.itemCode,
          s.description,
          s.uom,
          s.systemTag,
          s.assignedLocation,
          s.availableStock,
          s.reservedStock,
          s.reorderPoint ?? 0,
        ]),
      };
    }
    if (activeTab === 'vendors') {
      return {
        filename: 'master-suppliers.xlsx',
        sheet: 'Suppliers',
        title: 'Supplier / Vendor Master List',
        headers: ['Vendor Code', 'Supplier Name', 'TIN', 'Category', 'Contact Person', 'Email', 'Phone', 'Terms', 'Status'],
        rows: filteredVendors.map((v) => [
          v.vendorCode,
          v.name,
          v.tin,
          v.category,
          v.contactPerson,
          v.email,
          v.phone,
          v.paymentTerms,
          v.status,
        ]),
      };
    }
    if (activeTab === 'warehouses') {
      return {
        filename: 'master-warehouses.xlsx',
        sheet: 'Warehouses',
        title: 'Warehouses & Storage Locations',
        headers: ['Code', 'Warehouse / Location', 'Type', 'Project', 'Manager', 'Linked SKUs', 'Total Units', 'Status'],
        rows: filteredWarehouses.map((w) => {
          const matched = stock.filter((s) => s.assignedLocation === w.name);
          const totalUnits = matched.reduce((sum, s) => sum + s.availableStock, 0);
          return [w.code, w.name, w.type, w.projectCode || '—', w.manager, matched.length, totalUnits, w.status];
        }),
      };
    }
    if (activeTab === 'pricing') {
      return {
        filename: 'master-future-pricing.xlsx',
        sheet: 'Future Pricing',
        title: 'Future Pricing & Effective Price Book',
        headers: ['Item Code', 'Description', 'UOM', 'Vendor', 'Effective Date', 'Unit Price', 'Currency', 'Remarks'],
        rows: futurePrices.map((fp) => [
          fp.itemCode,
          fp.description,
          fp.uom,
          fp.vendorName || 'All Vendors',
          fp.effectiveDate,
          fp.unitPrice,
          fp.currency,
          fp.remarks || '—',
        ]),
      };
    }
    return {
      filename: 'master-projects-uoms.xlsx',
      sheet: 'Projects',
      title: 'Projects & Cost Centers Master',
      headers: ['Project Code', 'Project Name', 'Job No.', 'Cost Center', 'Status'],
      rows: projects.map((p) => [p.code, p.name, p.jobNo, p.costCenter || '—', p.status || 'Active']),
    };
  }, [activeTab, filteredItems, filteredVendors, filteredWarehouses, stock, projects, futurePrices]);

  const activeVendorsCount = vendors.filter((v) => v.status === 'Active').length;
  const activeWarehousesCount = warehouses.filter((w) => w.status === 'Active').length;
  const activeUomsCount = uoms.filter((u) => u.status === 'Active').length;

  return (
    <div className="space-y-3">
      {/* Header Bar */}
      <div className="bg-white border border-[#cfd5dc] rounded-[2px] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8ec] pb-2">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0072ed]" />
            <span className="text-xs font-bold uppercase tracking-wide text-[#1f2328]">
              MDR — Master Data Repository
            </span>
            {!canEdit && (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#f5f7f9] text-[#5c646d] border border-[#cfd5dc] rounded-[2px]">
                Read-Only
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                exportRowsToExcel(
                  exportConfig.filename,
                  exportConfig.sheet,
                  exportConfig.headers,
                  exportConfig.rows
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#137333] hover:bg-[#0f5c29] text-white text-[11px] font-semibold rounded-[2px] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Excel
            </button>
            <button
              type="button"
              onClick={() => setShowSummary(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-[#eef0f3] text-[#1f2328] border border-[#b9c0c8] text-[11px] font-semibold rounded-[2px] cursor-pointer"
            >
              <FileBarChart2 className="w-3.5 h-3.5" /> Summary / PDF
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="border border-[#e5e8ec] bg-[#fafbfc] rounded-[2px] px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-[#5c646d]">Item Master SKUs</div>
            <div className="text-lg font-bold text-[#1f2328]">{stock.length}</div>
            <div className="text-[10px] text-[#5c646d]">Across {warehouses.length} locations</div>
          </div>
          <div className="border border-[#e5e8ec] bg-[#fafbfc] rounded-[2px] px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-[#5c646d]">Suppliers / Vendors</div>
            <div className="text-lg font-bold text-[#0072ed]">{activeVendorsCount}</div>
            <div className="text-[10px] text-[#5c646d]">{vendors.length} total registered</div>
          </div>
          <div className="border border-[#e5e8ec] bg-[#fafbfc] rounded-[2px] px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-[#5c646d]">Active Warehouses</div>
            <div className="text-lg font-bold text-[#137333]">{activeWarehousesCount}</div>
            <div className="text-[10px] text-[#5c646d]">Site stores &amp; yards</div>
          </div>
          <div className="border border-[#e5e8ec] bg-[#fafbfc] rounded-[2px] px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-[#5c646d]">Projects &amp; UOMs</div>
            <div className="text-lg font-bold text-[#1f2328]">
              {projects.length} / {activeUomsCount}
            </div>
            <div className="text-[10px] text-[#5c646d]">Cost centers &amp; units</div>
          </div>
        </div>

        {/* Tabs & Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'items', label: `Item Master (${stock.length})`, icon: Package },
                { id: 'vendors', label: `Suppliers (${vendors.length})`, icon: Building2 },
                { id: 'warehouses', label: `Warehouses (${warehouses.length})`, icon: Warehouse },
                { id: 'pricing', label: `Future Pricing (${futurePrices.length})`, icon: CalendarClock },
                { id: 'projects', label: `Projects & UOMs`, icon: FolderKanban },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-[2px] border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#0072ed] text-white border-[#0072ed]'
                      : 'bg-white text-[#1f2328] border-[#cfd5dc] hover:bg-[#f5f7f9]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {activeTab !== 'projects' && (
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#7d8691] absolute left-2.5 top-2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${activeTab}...`}
                className="w-full h-7 pl-8 pr-2 text-xs border border-[#b9c0c8] rounded-[2px] focus:outline-none focus:border-[#0072ed]"
              />
            </div>
          )}
        </div>

        {feedback && (
          <div className="px-3 py-1.5 bg-[#e6f4ea] border border-[#137333]/30 text-[#137333] text-xs font-medium rounded-[2px]">
            {feedback}
          </div>
        )}
      </div>

      {/* TAB 1: ITEM MASTER */}
      {activeTab === 'items' && (
        <div className="bg-white border border-[#cfd5dc] rounded-[2px] p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-[#5c646d]">Location:</span>
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              >
                <option value="ALL">All Locations ({stock.length})</option>
                {Array.from(new Set(stock.map((s) => s.assignedLocation))).map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => setShowAddItem((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0072ed] hover:bg-[#005ec4] text-white text-[11px] font-semibold rounded-[2px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New Item Master
              </button>
            )}
          </div>

          {showAddItem && canEdit && (
            <form
              onSubmit={handleAddItem}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 p-2.5 bg-[#f5f7f9] border border-[#cfd5dc] rounded-[2px]"
            >
              <input
                required
                placeholder="Item Code (e.g. MAT-VAL-050)"
                value={newItemCode}
                onChange={(e) => setNewItemCode(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <input
                required
                placeholder="Description"
                value={newItemDesc}
                onChange={(e) => setNewItemDesc(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white lg:col-span-2"
              />
              <select
                value={newItemUom}
                onChange={(e) => setNewItemUom(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              >
                {uoms
                  .filter((u) => u.status === 'Active')
                  .map((u) => (
                    <option key={u.id} value={u.code}>
                      {u.code} — {u.name}
                    </option>
                  ))}
              </select>
              <select
                value={newItemLocation}
                onChange={(e) => setNewItemLocation(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              >
                {warehouses
                  .filter((w) => w.status === 'Active')
                  .map((w) => (
                    <option key={w.id} value={w.name}>
                      {w.name}
                    </option>
                  ))}
              </select>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  placeholder="Reorder"
                  value={newItemReorder}
                  onChange={(e) => setNewItemReorder(e.target.value)}
                  className="w-20 h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
                />
                <input
                  placeholder="System Tag"
                  value={newItemSysTag}
                  onChange={(e) => setNewItemSysTag(e.target.value)}
                  className="flex-1 min-w-0 h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
                />
                <button
                  type="submit"
                  className="px-2.5 h-7 bg-[#137333] text-white text-xs font-semibold rounded-[2px] cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-[#e5e8ec] rounded-[2px]">
            <table
              className="text-left border-collapse min-w-full"
              style={{ tableLayout: 'fixed', width: itemCols.totalWidth(MDR_ITEM_KEYS) }}
            >
              <colgroup>{itemCols.colEls(MDR_ITEM_KEYS)}</colgroup>
              <thead>
                <tr className="bg-[#f5f7f9] border-b border-[#cfd5dc] text-[10px] uppercase text-[#5c646d]">
                  {[
                    ['code', 'Item Code', ''],
                    ['desc', 'Description', ''],
                    ['uom', 'UOM', ''],
                    ['sys', 'System Tag', ''],
                    ['loc', 'Assigned Location', ''],
                    ['avail', 'Available', 'text-right'],
                    ['res', 'Reserved', 'text-right'],
                  ].map(([k, lbl, extra]) => (
                    <th key={k} className={`relative px-2.5 py-2 font-semibold border-r border-[#e5e8ec] ${extra}`}>
                      <div className="truncate">{lbl}</div>
                      <ColumnResizer onMouseDown={itemCols.startResize(k)} />
                    </th>
                  ))}
                  <th className="px-2.5 py-2 font-semibold text-right">Reorder Point</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e8ec] text-xs">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[#f8fafc]">
                    <td className="px-2.5 py-2 font-mono font-semibold text-[#0072ed]">{item.itemCode}</td>
                    <td className="px-2.5 py-2 text-[#1f2328]">{item.description}</td>
                    <td className="px-2.5 py-2 text-[#5c646d]">{item.uom}</td>
                    <td className="px-2.5 py-2 font-mono text-[11px] text-[#5c646d]">{item.systemTag}</td>
                    <td className="px-2.5 py-2 text-[#1f2328]">{item.assignedLocation}</td>
                    <td className="px-2.5 py-2 text-right font-semibold">{item.availableStock}</td>
                    <td className="px-2.5 py-2 text-right text-[#5c646d]">{item.reservedStock}</td>
                    <td className="px-2.5 py-2 text-right">
                      {canEdit ? (
                        <input
                          type="number"
                          min={0}
                          value={item.reorderPoint ?? 0}
                          onChange={(e) => handleUpdateItemReorder(item.id, Number(e.target.value))}
                          className="w-16 h-6 px-1.5 text-right text-xs border border-[#cfd5dc] rounded-[2px]"
                        />
                      ) : (
                        <span>{item.reorderPoint ?? 0}</span>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-xs text-[#5c646d]">
                      No item master records match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: SUPPLIERS / VENDORS */}
      {activeTab === 'vendors' && (
        <div className="bg-white border border-[#cfd5dc] rounded-[2px] p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {(['ALL', 'Active', 'On Hold', 'Blacklisted'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setVendorStatusFilter(st)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-[2px] border cursor-pointer ${
                    vendorStatusFilter === st
                      ? 'bg-[#1f2328] text-white border-[#1f2328]'
                      : 'bg-white text-[#5c646d] border-[#cfd5dc] hover:bg-[#f5f7f9]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => setShowAddVendor((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0072ed] hover:bg-[#005ec4] text-white text-[11px] font-semibold rounded-[2px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Register Supplier
              </button>
            )}
          </div>

          {showAddVendor && canEdit && (
            <form
              onSubmit={handleAddVendor}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 p-2.5 bg-[#f5f7f9] border border-[#cfd5dc] rounded-[2px]"
            >
              <input
                placeholder="Vendor Code (auto if blank)"
                value={newVendorCode}
                onChange={(e) => setNewVendorCode(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <input
                required
                placeholder="Supplier Name *"
                value={newVendorName}
                onChange={(e) => setNewVendorName(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <input
                placeholder="TIN / Tax ID"
                value={newVendorTin}
                onChange={(e) => setNewVendorTin(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <input
                placeholder="Category"
                value={newVendorCategory}
                onChange={(e) => setNewVendorCategory(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <input
                placeholder="Contact Person"
                value={newVendorContact}
                onChange={(e) => setNewVendorContact(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <input
                type="email"
                placeholder="Email"
                value={newVendorEmail}
                onChange={(e) => setNewVendorEmail(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <input
                placeholder="Phone"
                value={newVendorPhone}
                onChange={(e) => setNewVendorPhone(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <div className="flex gap-1.5">
                <select
                  value={newVendorTerms}
                  onChange={(e) => setNewVendorTerms(e.target.value as VendorRecord['paymentTerms'])}
                  className="flex-1 h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
                >
                  <option value="COD">COD</option>
                  <option value="Net 15">Net 15</option>
                  <option value="Net 30">Net 30</option>
                  <option value="Net 45">Net 45</option>
                  <option value="Net 60">Net 60</option>
                </select>
                <button
                  type="submit"
                  className="px-3 h-7 bg-[#137333] text-white text-xs font-semibold rounded-[2px] cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-[#e5e8ec] rounded-[2px]">
            <table
              className="text-left border-collapse min-w-full"
              style={{ tableLayout: 'fixed', width: vndCols.totalWidth(MDR_VND_KEYS) }}
            >
              <colgroup>{vndCols.colEls(MDR_VND_KEYS)}</colgroup>
              <thead>
                <tr className="bg-[#f5f7f9] border-b border-[#cfd5dc] text-[10px] uppercase text-[#5c646d]">
                  {[
                    ['code', 'Code'],
                    ['name', 'Supplier Name'],
                    ['tin', 'TIN'],
                    ['cat', 'Category'],
                    ['contact', 'Contact'],
                    ['terms', 'Terms'],
                  ].map(([k, lbl]) => (
                    <th key={k} className="relative px-2.5 py-2 font-semibold border-r border-[#e5e8ec]">
                      <div className="truncate">{lbl}</div>
                      <ColumnResizer onMouseDown={vndCols.startResize(k)} />
                    </th>
                  ))}
                  <th className="px-2.5 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e8ec] text-xs">
                {filteredVendors.map((v) => (
                  <tr key={v.id} className="hover:bg-[#f8fafc]">
                    <td className="px-2.5 py-2 font-mono font-semibold text-[#0072ed]">{v.vendorCode}</td>
                    <td className="px-2.5 py-2 font-semibold text-[#1f2328]">{v.name}</td>
                    <td className="px-2.5 py-2 font-mono text-[11px] text-[#5c646d]">{v.tin}</td>
                    <td className="px-2.5 py-2 text-[#1f2328]">{v.category}</td>
                    <td className="px-2.5 py-2">
                      <div className="text-[#1f2328]">{v.contactPerson}</div>
                      <div className="text-[10px] text-[#5c646d]">
                        {v.email} · {v.phone}
                      </div>
                    </td>
                    <td className="px-2.5 py-2 text-[#1f2328]">{v.paymentTerms}</td>
                    <td className="px-2.5 py-2">
                      {canEdit ? (
                        <select
                          value={v.status}
                          onChange={(e) =>
                            handleChangeVendorStatus(v.id, e.target.value as VendorRecord['status'])
                          }
                          className={`h-6 px-1.5 text-[11px] font-semibold rounded-[2px] border ${
                            v.status === 'Active'
                              ? 'bg-[#e6f4ea] text-[#137333] border-[#137333]/30'
                              : v.status === 'On Hold'
                              ? 'bg-[#fef7e0] text-[#b06000] border-[#b06000]/30'
                              : 'bg-[#fce8e6] text-[#c5221f] border-[#c5221f]/30'
                          }`}
                        >
                          <option value="Active">Active</option>
                          <option value="On Hold">On Hold</option>
                          <option value="Blacklisted">Blacklisted</option>
                        </select>
                      ) : (
                        <span className="text-xs font-semibold">{v.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: WAREHOUSES & LOCATIONS */}
      {activeTab === 'warehouses' && (
        <div className="bg-white border border-[#cfd5dc] rounded-[2px] p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#5c646d]">
              Central directory of warehouses, laydown yards, and project sub-stores.
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() => setShowAddWarehouse((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0072ed] hover:bg-[#005ec4] text-white text-[11px] font-semibold rounded-[2px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Warehouse
              </button>
            )}
          </div>

          {showAddWarehouse && canEdit && (
            <form
              onSubmit={handleAddWarehouse}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 p-2.5 bg-[#f5f7f9] border border-[#cfd5dc] rounded-[2px]"
            >
              <input
                required
                placeholder="Code (e.g. WH-ZONE-B)"
                value={newWhCode}
                onChange={(e) => setNewWhCode(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <input
                required
                placeholder="Location Name *"
                value={newWhName}
                onChange={(e) => setNewWhName(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <select
                value={newWhType}
                onChange={(e) => setNewWhType(e.target.value as WarehouseRecord['type'])}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              >
                <option value="Main Warehouse">Main Warehouse</option>
                <option value="Site Laydown">Site Laydown</option>
                <option value="Project Sub-Store">Project Sub-Store</option>
                <option value="Staging Area">Staging Area</option>
              </select>
              <select
                value={newWhProject}
                onChange={(e) => setNewWhProject(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              >
                {projects.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code}
                  </option>
                ))}
              </select>
              <input
                placeholder="Custodian / Manager"
                value={newWhManager}
                onChange={(e) => setNewWhManager(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <div className="flex gap-1.5">
                <input
                  placeholder="Capacity / Notes"
                  value={newWhNote}
                  onChange={(e) => setNewWhNote(e.target.value)}
                  className="flex-1 min-w-0 h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
                />
                <button
                  type="submit"
                  className="px-2.5 h-7 bg-[#137333] text-white text-xs font-semibold rounded-[2px] cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-[#e5e8ec] rounded-[2px]">
            <table
              className="text-left border-collapse min-w-full"
              style={{ tableLayout: 'fixed', width: whCols.totalWidth(MDR_WH_KEYS) }}
            >
              <colgroup>{whCols.colEls(MDR_WH_KEYS)}</colgroup>
              <thead>
                <tr className="bg-[#f5f7f9] border-b border-[#cfd5dc] text-[10px] uppercase text-[#5c646d]">
                  {[
                    ['code', 'Code', ''],
                    ['name', 'Warehouse / Location', ''],
                    ['type', 'Type', ''],
                    ['proj', 'Project', ''],
                    ['mgr', 'Manager', ''],
                    ['skus', 'SKUs', 'text-right'],
                    ['units', 'Total Units', 'text-right'],
                  ].map(([k, lbl, extra]) => (
                    <th key={k} className={`relative px-2.5 py-2 font-semibold border-r border-[#e5e8ec] ${extra}`}>
                      <div className="truncate">{lbl}</div>
                      <ColumnResizer onMouseDown={whCols.startResize(k)} />
                    </th>
                  ))}
                  <th className="px-2.5 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e8ec] text-xs">
                {filteredWarehouses.map((w) => {
                  const matched = stock.filter((s) => s.assignedLocation === w.name);
                  const totalUnits = matched.reduce((sum, s) => sum + s.availableStock, 0);
                  return (
                    <tr key={w.id} className="hover:bg-[#f8fafc]">
                      <td className="px-2.5 py-2 font-mono font-semibold text-[#0072ed]">{w.code}</td>
                      <td className="px-2.5 py-2">
                        <div className="font-semibold text-[#1f2328]">{w.name}</div>
                        {w.capacityNote && <div className="text-[10px] text-[#5c646d]">{w.capacityNote}</div>}
                      </td>
                      <td className="px-2.5 py-2 text-[#5c646d]">{w.type}</td>
                      <td className="px-2.5 py-2 font-mono text-[11px]">{w.projectCode || '—'}</td>
                      <td className="px-2.5 py-2 text-[#1f2328]">{w.manager}</td>
                      <td className="px-2.5 py-2 text-right font-semibold">{matched.length}</td>
                      <td className="px-2.5 py-2 text-right font-semibold">{totalUnits}</td>
                      <td className="px-2.5 py-2">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleToggleWarehouseStatus(w.id)}
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-[2px] border ${
                            w.status === 'Active'
                              ? 'bg-[#e6f4ea] text-[#137333] border-[#137333]/30'
                              : 'bg-[#f5f7f9] text-[#5c646d] border-[#cfd5dc]'
                          } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          {w.status}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PROJECTS & UOMS */}
      {activeTab === 'projects' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Projects & Cost Centers */}
          <div className="bg-white border border-[#cfd5dc] rounded-[2px] p-3 space-y-3">
            <div className="flex items-center gap-2 border-b border-[#e5e8ec] pb-2">
              <FolderKanban className="w-4 h-4 text-[#0072ed]" />
              <span className="text-xs font-bold uppercase text-[#1f2328]">Projects &amp; Cost Centers</span>
            </div>
            {canEdit && (
              <form onSubmit={handleAddProject} className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                <input
                  required
                  placeholder="Code *"
                  value={newProjCode}
                  onChange={(e) => setNewProjCode(e.target.value)}
                  className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px]"
                />
                <input
                  required
                  placeholder="Project Name *"
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px]"
                />
                <input
                  placeholder="Job No."
                  value={newProjJobNo}
                  onChange={(e) => setNewProjJobNo(e.target.value)}
                  className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px]"
                />
                <input
                  placeholder="Cost Center"
                  value={newProjCostCenter}
                  onChange={(e) => setNewProjCostCenter(e.target.value)}
                  className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px]"
                />
                <button
                  type="submit"
                  className="h-7 px-2 bg-[#0072ed] text-white text-xs font-semibold rounded-[2px] cursor-pointer"
                >
                  + Add
                </button>
              </form>
            )}
            <div className="overflow-x-auto border border-[#e5e8ec] rounded-[2px]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f5f7f9] border-b border-[#cfd5dc] text-[10px] uppercase text-[#5c646d]">
                    <th className="px-2.5 py-1.5 font-semibold">Code</th>
                    <th className="px-2.5 py-1.5 font-semibold">Project Name</th>
                    <th className="px-2.5 py-1.5 font-semibold">Job No.</th>
                    <th className="px-2.5 py-1.5 font-semibold">Cost Center</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e8ec] text-xs">
                  {projects.map((p) => (
                    <tr key={p.code} className="hover:bg-[#f8fafc]">
                      <td className="px-2.5 py-2 font-mono font-semibold text-[#0072ed]">{p.code}</td>
                      <td className="px-2.5 py-2 font-medium">{p.name}</td>
                      <td className="px-2.5 py-2 font-mono text-[11px] text-[#5c646d]">{p.jobNo}</td>
                      <td className="px-2.5 py-2 font-mono text-[11px] text-[#5c646d]">
                        {p.costCenter || `CC-${p.code}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Units of Measure */}
          <div className="bg-white border border-[#cfd5dc] rounded-[2px] p-3 space-y-3">
            <div className="flex items-center gap-2 border-b border-[#e5e8ec] pb-2">
              <Ruler className="w-4 h-4 text-[#0072ed]" />
              <span className="text-xs font-bold uppercase text-[#1f2328]">Units of Measure (UOM)</span>
            </div>
            {canEdit && (
              <form onSubmit={handleAddUom} className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <input
                  required
                  placeholder="Code (e.g. LTR)"
                  value={newUomCode}
                  onChange={(e) => setNewUomCode(e.target.value)}
                  className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px]"
                />
                <input
                  required
                  placeholder="Name (e.g. Liters)"
                  value={newUomName}
                  onChange={(e) => setNewUomName(e.target.value)}
                  className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px]"
                />
                <select
                  value={newUomCategory}
                  onChange={(e) => setNewUomCategory(e.target.value as UomMasterRecord['category'])}
                  className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
                >
                  <option value="Count">Count</option>
                  <option value="Length">Length</option>
                  <option value="Weight">Weight</option>
                  <option value="Volume">Volume</option>
                  <option value="Package">Package</option>
                </select>
                <button
                  type="submit"
                  className="h-7 px-2 bg-[#0072ed] text-white text-xs font-semibold rounded-[2px] cursor-pointer"
                >
                  + Add UOM
                </button>
              </form>
            )}
            <div className="overflow-x-auto border border-[#e5e8ec] rounded-[2px]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f5f7f9] border-b border-[#cfd5dc] text-[10px] uppercase text-[#5c646d]">
                    <th className="px-2.5 py-1.5 font-semibold">Code</th>
                    <th className="px-2.5 py-1.5 font-semibold">Description</th>
                    <th className="px-2.5 py-1.5 font-semibold">Category</th>
                    <th className="px-2.5 py-1.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e8ec] text-xs">
                  {uoms.map((u) => (
                    <tr key={u.id} className="hover:bg-[#f8fafc]">
                      <td className="px-2.5 py-2 font-mono font-semibold text-[#0072ed]">{u.code}</td>
                      <td className="px-2.5 py-2">{u.name}</td>
                      <td className="px-2.5 py-2 text-[#5c646d]">{u.category}</td>
                      <td className="px-2.5 py-2">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() =>
                            setUoms((prev) =>
                              prev.map((x) =>
                                x.id === u.id
                                  ? { ...x, status: x.status === 'Active' ? 'Inactive' : 'Active' }
                                  : x
                              )
                            )
                          }
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-[2px] border ${
                            u.status === 'Active'
                              ? 'bg-[#e6f4ea] text-[#137333] border-[#137333]/30'
                              : 'bg-[#f5f7f9] text-[#5c646d] border-[#cfd5dc]'
                          } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          {u.status}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: FUTURE PRICING (SUNSYSTEMS EFFECTIVE-DATED PRICE BOOK) */}
      {activeTab === 'pricing' && (
        <div className="bg-white border border-[#cfd5dc] rounded-[2px] p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase text-[#1f2328]">
                Future Pricing — Effective-Dated Price Book (SunSystems Style)
              </div>
              <div className="text-[11px] text-[#5c646d]">
                Schedule future unit prices by Item Code, Vendor, and Effective Date. Purchase Orders automatically pick the latest active price on or before the PO date.
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[11px] font-semibold text-[#5c646d]">Simulate PO Date:</span>
              <input
                type="date"
                value={priceSimDate}
                onChange={(e) => setPriceSimDate(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white font-mono"
              />
            </div>
          </div>

          {canEdit && setFuturePrices && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const code = fpItemCode.trim().toUpperCase();
                const priceNum = Number(fpPrice);
                if (!code || !fpDesc.trim() || !(priceNum > 0) || !fpEffDate) return;
                const rule: FuturePriceRule = {
                  id: `fp-${Date.now()}`,
                  itemCode: code,
                  description: fpDesc.trim(),
                  uom: fpUom || 'PC/s',
                  vendorName: fpVendor || undefined,
                  unitPrice: priceNum,
                  currency: fpCurrency,
                  effectiveDate: fpEffDate,
                  remarks: fpRemarks.trim() || undefined,
                  createdBy: 'Master Data Admin',
                  createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
                };
                setFuturePrices((prev) => [rule, ...prev]);
                onAddLog(
                  'Master Data',
                  code,
                  'Future Price Scheduled',
                  `${fpCurrency} ${priceNum.toLocaleString()} effective ${fpEffDate}${fpVendor ? ` (${fpVendor})` : ' (All Vendors)'}`
                );
                setFpItemQuery('');
                setFpItemCode('');
                setFpDesc('');
                setFpPrice('');
                setFpRemarks('');
                notify(`Scheduled ${fpCurrency} ${priceNum.toLocaleString()} for ${code} effective ${fpEffDate}.`);
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2 p-2.5 bg-[#f4f8ff] border border-[#b3d1ff] rounded-[2px]"
            >
              <div className="lg:col-span-2">
                <LiveTypeAhead
                  value={fpItemQuery}
                  onChange={(val) => {
                    setFpItemQuery(val);
                    const trimmed = val.trim().toLowerCase();
                    if (!trimmed) {
                      setFpItemCode('');
                      setFpDesc('');
                      return;
                    }
                    const found = itemMaster.find(
                      (m) =>
                        m.itemCode.toLowerCase() === trimmed ||
                        `${m.itemCode} — ${m.description}`.toLowerCase() === trimmed
                    );
                    if (found) {
                      setFpItemCode(found.itemCode);
                      setFpDesc(found.description);
                      setFpUom(found.uom || 'PC/s');
                    }
                  }}
                  onSelectOption={(opt) => {
                    const found = itemMaster.find((m) => m.id === opt.value);
                    if (found) {
                      setFpItemQuery(`${found.itemCode} — ${found.description}`);
                      setFpItemCode(found.itemCode);
                      setFpDesc(found.description);
                      setFpUom(found.uom || 'PC/s');
                    }
                  }}
                  placeholder="Select Item Code / Desc *"
                  options={itemMaster
                    .filter((m) => m.status === 'Active')
                    .map(
                      (m): TypeAheadOption => ({
                        value: m.id,
                        label: `${m.itemCode} — ${m.description}`,
                        sublabel: `UOM: ${m.uom}`,
                        category: m.category,
                        keywords: [m.itemCode, m.description],
                      })
                    )}
                  inputClassName="h-7 text-xs bg-white"
                />
              </div>
              <div>
                <LiveTypeAhead
                  value={fpVendor}
                  onChange={(val) => setFpVendor(val === 'All Vendors (General)' ? '' : val)}
                  onSelectOption={(opt) =>
                    setFpVendor(opt.value === '__ALL__' ? '' : opt.value)
                  }
                  allowManual
                  placeholder="All Vendors (or pick supplier)..."
                  options={[
                    {
                      value: '__ALL__',
                      label: 'All Vendors (General)',
                      sublabel: 'Applies to every supplier',
                      category: 'Scope',
                    },
                    ...vendors
                      .filter((v) => v.status === 'Active')
                      .map((v) => ({
                        value: v.name,
                        label: v.name,
                        sublabel: `${v.vendorCode} · ${v.paymentTerms}`,
                        category: 'Active Suppliers',
                        keywords: [v.vendorCode, v.name, v.category],
                      })),
                  ]}
                  inputClassName="h-7 text-xs bg-white"
                />
              </div>
              <input
                type="date"
                required
                value={fpEffDate}
                onChange={(e) => setFpEffDate(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white font-mono"
                title="Effective Date"
              />
              <div className="flex gap-1">
                <select
                  value={fpCurrency}
                  onChange={(e) => setFpCurrency(e.target.value as 'PHP' | 'USD')}
                  className="w-16 h-7 px-1 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
                >
                  <option value="PHP">PHP</option>
                  <option value="USD">USD</option>
                </select>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  placeholder="Unit Price *"
                  value={fpPrice}
                  onChange={(e) => setFpPrice(e.target.value)}
                  className="flex-1 min-w-0 h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white text-right font-mono"
                />
              </div>
              <input
                placeholder="Remarks (e.g. Q1 Contract)"
                value={fpRemarks}
                onChange={(e) => setFpRemarks(e.target.value)}
                className="h-7 px-2 text-xs border border-[#b9c0c8] rounded-[2px] bg-white"
              />
              <button
                type="submit"
                disabled={!fpItemCode || !fpPrice}
                className="h-7 px-3 bg-[#0072ed] hover:bg-[#005ec4] disabled:opacity-45 text-white text-xs font-semibold rounded-[2px] cursor-pointer"
              >
                + Schedule Price
              </button>
            </form>
          )}

          <div className="overflow-x-auto border border-[#e5e8ec] rounded-[2px]">
            <table
              className="text-left border-collapse min-w-full"
              style={{ tableLayout: 'fixed', width: priceCols.totalWidth(MDR_PRICE_KEYS) }}
            >
              <colgroup>{priceCols.colEls(MDR_PRICE_KEYS)}</colgroup>
              <thead>
                <tr className="bg-[#f5f7f9] border-b border-[#cfd5dc] text-[10px] uppercase text-[#5c646d]">
                  {[
                    ['code', 'Item Code', ''],
                    ['desc', 'Description', ''],
                    ['vendor', 'Vendor Scope', ''],
                    ['effDate', 'Effective Date', ''],
                    ['price', 'Unit Price', 'text-right'],
                    ['status', `Status (as of ${priceSimDate})`, ''],
                    ['remarks', 'Remarks', ''],
                  ].map(([k, lbl, extra]) => (
                    <th key={k} className={`relative px-2.5 py-2 font-semibold border-r border-[#e5e8ec] ${extra}`}>
                      <div className="truncate">{lbl}</div>
                      <ColumnResizer onMouseDown={priceCols.startResize(k)} />
                    </th>
                  ))}
                  <th className="px-2.5 py-2 font-semibold text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e8ec] text-xs">
                {[...futurePrices]
                  .filter(
                    (fp) =>
                      !q ||
                      fp.itemCode.toLowerCase().includes(q) ||
                      fp.description.toLowerCase().includes(q) ||
                      (fp.vendorName || '').toLowerCase().includes(q)
                  )
                  .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
                  .map((fp) => {
                    const isFuture = fp.effectiveDate > priceSimDate;
                    const newerActiveExists =
                      !isFuture &&
                      futurePrices.some(
                        (other) =>
                          other.id !== fp.id &&
                          other.itemCode === fp.itemCode &&
                          (other.vendorName || '') === (fp.vendorName || '') &&
                          other.effectiveDate <= priceSimDate &&
                          other.effectiveDate > fp.effectiveDate
                      );
                    const statusLabel = isFuture
                      ? 'Scheduled (Future)'
                      : newerActiveExists
                      ? 'Superseded'
                      : 'Active (Current)';
                    const statusStyle = isFuture
                      ? 'bg-[#e7f1ff] text-[#004a99] border-[#90c2ff]'
                      : newerActiveExists
                      ? 'bg-[#f1f3f5] text-[#6b7280] border-[#d5dbe2]'
                      : 'bg-[#e6f4ea] text-[#137333] border-[#a8dab5]';
                    return (
                      <tr key={fp.id} className="hover:bg-[#f8fafc]">
                        <td className="px-2.5 py-2 font-mono font-semibold text-[#0072ed]">{fp.itemCode}</td>
                        <td className="px-2.5 py-2 text-[#1f2328] truncate">{fp.description}</td>
                        <td className="px-2.5 py-2 text-[#495057] truncate">
                          {fp.vendorName || <span className="italic text-[#5c646d]">All Vendors</span>}
                        </td>
                        <td className="px-2.5 py-2 font-mono text-[#1f2328]">{fp.effectiveDate}</td>
                        <td className="px-2.5 py-2 text-right font-mono font-semibold text-[#1f2328]">
                          {fp.currency === 'USD' ? '$' : '₱'}
                          {fp.unitPrice.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-2.5 py-2">
                          <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-[2px] border ${statusStyle}`}>
                            {statusLabel}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 text-[#5c646d] truncate">{fp.remarks || '—'}</td>
                        <td className="px-2.5 py-2 text-center">
                          {canEdit && setFuturePrices && (
                            <button
                              type="button"
                              onClick={() => {
                                setFuturePrices((prev) => prev.filter((x) => x.id !== fp.id));
                                onAddLog('Master Data', fp.itemCode, 'Future Price Removed', `Removed ${fp.effectiveDate} price rule`);
                              }}
                              className="text-[#6b7280] hover:text-[#d5002b] cursor-pointer"
                              title="Delete price rule"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                {futurePrices.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-xs text-[#5c646d]">
                      No effective-dated price rules configured yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showSummary && (
        <SummaryReportModal
          onClose={() => setShowSummary(false)}
          title={`${exportConfig.title} (${exportConfig.rows.length} record(s))`}
          headers={exportConfig.headers}
          rows={exportConfig.rows}
        />
      )}
    </div>
  );
}
