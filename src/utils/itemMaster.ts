import type { BoqItem, ItemMasterRecord, WarehouseStock } from '../types/erp';
import { pickCell } from './excelUpload';

export const ITEM_MASTER_HEADERS = [
  'Item Code',
  'Description',
  'UOM',
  'Category',
  'Brand',
  'Specification',
  'Unit Cost',
  'Status',
];

export const ITEM_MASTER_SAMPLE_ROWS: (string | number)[][] = [
  ['MAT-PPR-020', 'PPR Pipe PN20 - 20mm dia. x 4m', 'PC/s', 'Plumbing', 'Neltex', 'PN20, 4m length', 185, 'Active'],
  ['MAT-VLV-01', 'Gate Valve, Flanged PN16 - 100mm', 'PC/s', 'Fire Protection', 'Kitz', 'PN16 flanged, cast iron', 8650, 'Active'],
];

const today = () => new Date().toISOString().slice(0, 10);

const categoryFromCode = (code: string): string => {
  const c = code.toUpperCase();
  if (/PPR|PVC|PIPE|SAN|PLB/.test(c)) return 'Plumbing';
  if (/VLV|FP|SPR/.test(c)) return 'Fire Protection';
  if (/ELB|TEE|RED|FIT|FLG|CAP/.test(c)) return 'Fittings';
  if (/WIR|CBL|ELEC|BRK/.test(c)) return 'Electrical';
  if (/CEM|RBR|STL|CHB|AGG/.test(c)) return 'Civil / Structural';
  return 'General';
};

/** Seeds the Item Master from existing warehouse stock and BOQ lines (one record per item code). */
export function buildInitialItemMaster(stock: WarehouseStock[], boqItems: BoqItem[]): ItemMasterRecord[] {
  const map = new Map<string, ItemMasterRecord>();
  const add = (code: string, description: string, uom: string) => {
    const key = code.trim().toUpperCase();
    if (!key || map.has(key)) return;
    map.set(key, {
      id: `itm-${key}`,
      itemCode: code.trim(),
      description,
      uom: uom || 'PC/s',
      category: categoryFromCode(code),
      status: 'Active',
      updatedAt: today(),
    });
  };
  stock.forEach((s) => add(s.itemCode, s.description, s.uom));
  boqItems
    .filter((b) => !b.isBlankRow && !b.isSectionHeader && !b.isWorksRelated && b.itemCode.trim())
    .forEach((b) => add(b.itemCode, b.description, b.pqtoUom || b.boqUom));
  return Array.from(map.values()).sort((a, b) => a.itemCode.localeCompare(b.itemCode));
}

export interface ItemMasterUploadPreview {
  toAdd: ItemMasterRecord[];
  toUpdate: { before: ItemMasterRecord; after: ItemMasterRecord; fields: string[] }[];
  unchanged: number;
  errors: string[];
}

/** Upserts uploaded rows by Item Code (case-insensitive). Blank cells never overwrite existing values. */
export function previewItemMasterUpload(
  existing: ItemMasterRecord[],
  rows: Record<string, string>[]
): ItemMasterUploadPreview {
  const out: ItemMasterUploadPreview = { toAdd: [], toUpdate: [], unchanged: 0, errors: [] };
  const byCode = new Map(existing.map((r) => [r.itemCode.trim().toUpperCase(), r]));
  const seen = new Set<string>();

  rows.forEach((row, idx) => {
    const rowNo = idx + 2;
    const itemCode = pickCell(row, ['itemcode', 'code', 'item']).trim();
    const description = pickCell(row, ['description', 'itemdescription', 'desc', 'longdescription']);
    const uom = pickCell(row, ['uom', 'unit', 'baseitemunit', 'unitofmeasure']);
    const category = pickCell(row, ['category', 'itemcategory', 'group', 'trade']);
    const brand = pickCell(row, ['brand', 'make', 'manufacturer']);
    const specification = pickCell(row, ['specification', 'spec', 'specs']);
    const unitCostRaw = pickCell(row, ['unitcost', 'cost', 'price', 'unitprice']);
    const statusRaw = pickCell(row, ['status']);

    if (!itemCode) {
      if (description) out.errors.push(`Row ${rowNo}: missing Item Code — skipped.`);
      return;
    }
    const key = itemCode.toUpperCase();
    if (seen.has(key)) {
      out.errors.push(`Row ${rowNo}: duplicate Item Code ${itemCode} in file — only the first row is used.`);
      return;
    }
    seen.add(key);

    let unitCost: number | undefined;
    if (unitCostRaw) {
      const n = Number(unitCostRaw.replace(/,/g, ''));
      if (!Number.isFinite(n) || n < 0) {
        out.errors.push(`Row ${rowNo} (${itemCode}): Unit Cost "${unitCostRaw}" is invalid — cost ignored.`);
      } else {
        unitCost = n;
      }
    }
    const status: ItemMasterRecord['status'] | undefined = statusRaw
      ? /^in/i.test(statusRaw)
        ? 'Inactive'
        : 'Active'
      : undefined;

    const current = byCode.get(key);
    if (!current) {
      if (!description) {
        out.errors.push(`Row ${rowNo} (${itemCode}): new item needs a Description — skipped.`);
        return;
      }
      out.toAdd.push({
        id: `itm-${key}-${Date.now()}-${idx}`,
        itemCode,
        description,
        uom: uom || 'PC/s',
        category: category || categoryFromCode(itemCode),
        ...(brand ? { brand } : {}),
        ...(specification ? { specification } : {}),
        ...(unitCost !== undefined ? { unitCost } : {}),
        status: status || 'Active',
        updatedAt: today(),
      });
      return;
    }

    const after: ItemMasterRecord = { ...current };
    const fields: string[] = [];
    const patch = <K extends keyof ItemMasterRecord>(k: K, v: ItemMasterRecord[K] | undefined | '') => {
      if (v === undefined || v === '' || v === current[k]) return;
      after[k] = v as ItemMasterRecord[K];
      fields.push(String(k));
    };
    patch('description', description);
    patch('uom', uom);
    patch('category', category);
    patch('brand', brand);
    patch('specification', specification);
    patch('unitCost', unitCost);
    patch('status', status);
    if (fields.length) {
      after.updatedAt = today();
      out.toUpdate.push({ before: current, after, fields });
    } else {
      out.unchanged++;
    }
  });
  return out;
}

export function applyItemMasterUpload(
  existing: ItemMasterRecord[],
  preview: ItemMasterUploadPreview
): ItemMasterRecord[] {
  const updates = new Map(preview.toUpdate.map((u) => [u.before.id, u.after]));
  return [...existing.map((r) => updates.get(r.id) || r), ...preview.toAdd].sort((a, b) =>
    a.itemCode.localeCompare(b.itemCode)
  );
}
