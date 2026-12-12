import type { PqtoRecord } from '../types/erp';
import { pickCell } from './excelUpload';

type PqtoLine = PqtoRecord['items'][number];

/** Column layout of the PQTO batch extract. "Line Key" lets a re-upload match rows exactly. */
export const PQTO_EXTRACT_HEADERS = [
  'Line Key',
  'Section',
  'Item Code',
  'Description',
  'Assigned Location',
  'BOQ Qty',
  'BOQ UOM',
  'PQTO UOM',
  'PQTO Qty',
  'PR Ordered (read-only)',
];

export function buildPqtoExtractRows(pqto: PqtoRecord): (string | number)[][] {
  return pqto.items.map((it) => [
    it.boqItemId,
    it.section || '',
    it.itemCode,
    it.description,
    it.assignedLocation,
    it.boqQty,
    it.boqUom,
    it.pqtoUom,
    it.pqtoQty,
    it.prOrderedQty,
  ]);
}

export interface PqtoFieldChange {
  field: 'description' | 'assignedLocation' | 'pqtoUom' | 'pqtoQty' | 'section' | 'boqQty' | 'boqUom';
  from: string | number;
  to: string | number;
}

export interface PqtoUploadPreview {
  updated: { line: PqtoLine; next: PqtoLine; changes: PqtoFieldChange[] }[];
  added: PqtoLine[];
  errors: string[];
  unchangedCount: number;
  /** PQTO lines that were not present in the file (kept as-is, never deleted). */
  missingCount: number;
}

const num = (v: string): number | undefined => {
  if (v === '') return undefined;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
};

/**
 * Compares an edited PQTO extract with the live PQTO and returns what would change.
 * Rows are matched by Line Key, then by Item Code + Location, then by Item Code alone.
 * Rows with no match and an Item Code become new PQTO lines.
 */
export function previewPqtoUpload(pqto: PqtoRecord, rows: Record<string, string>[]): PqtoUploadPreview {
  const preview: PqtoUploadPreview = { updated: [], added: [], errors: [], unchangedCount: 0, missingCount: 0 };
  const touched = new Set<string>();

  rows.forEach((row, idx) => {
    const rowNo = idx + 2; // header is row 1 in the extract
    const key = pickCell(row, ['linekey', 'boqitemid', 'key']);
    const itemCode = pickCell(row, ['itemcode', 'code']);
    const description = pickCell(row, ['description', 'desc']);
    const location = pickCell(row, ['assignedlocation', 'location']);
    const section = pickCell(row, ['section']);
    const pqtoUom = pickCell(row, ['pqtouom']);
    const pqtoQtyRaw = pickCell(row, ['pqtoqty']);
    const boqQtyRaw = pickCell(row, ['boqqty']);
    const boqUom = pickCell(row, ['boquom']);
    if (!key && !itemCode) return;

    const pqtoQty = num(pqtoQtyRaw);
    if (pqtoQtyRaw !== '' && (pqtoQty === undefined || pqtoQty < 0)) {
      preview.errors.push(`Row ${rowNo} (${itemCode || key}): PQTO Qty "${pqtoQtyRaw}" is not a valid number.`);
      return;
    }

    const match =
      (key && pqto.items.find((it) => it.boqItemId === key)) ||
      (itemCode &&
        pqto.items.find(
          (it) => it.itemCode === itemCode && (!location || it.assignedLocation === location) && !touched.has(it.boqItemId)
        )) ||
      undefined;

    if (!match) {
      if (!itemCode) {
        preview.errors.push(`Row ${rowNo}: Line Key "${key}" not found in this PQTO and no Item Code given.`);
        return;
      }
      const boqQty = num(boqQtyRaw) ?? 0;
      preview.added.push({
        boqItemId: `pqto-xl-${Date.now()}-${idx}`,
        itemCode,
        description: description || itemCode,
        boqUom: boqUom || pqtoUom || 'PC/s',
        boqQty,
        pqtoUom: pqtoUom || 'PC/s',
        pqtoQty: pqtoQty ?? boqQty,
        prOrderedQty: 0,
        assignedLocation: location || 'Site-Wide',
        ...(section ? { section } : {}),
      });
      return;
    }

    if (touched.has(match.boqItemId)) {
      preview.errors.push(`Row ${rowNo} (${itemCode || key}): duplicate of an earlier row — ignored.`);
      return;
    }
    touched.add(match.boqItemId);

    const next: PqtoLine = { ...match };
    const changes: PqtoFieldChange[] = [];
    const setStr = (field: 'description' | 'assignedLocation' | 'pqtoUom' | 'section' | 'boqUom', val: string) => {
      const cur = (match[field] as string | undefined) || '';
      if (val !== '' && val !== cur) {
        changes.push({ field, from: cur, to: val });
        (next as Record<string, unknown>)[field] = val;
      }
    };
    setStr('description', description);
    setStr('assignedLocation', location);
    setStr('pqtoUom', pqtoUom);
    setStr('section', section);
    setStr('boqUom', boqUom);
    const boqQty = num(boqQtyRaw);
    if (boqQty !== undefined && boqQty !== match.boqQty) {
      changes.push({ field: 'boqQty', from: match.boqQty, to: boqQty });
      next.boqQty = boqQty;
    }
    if (pqtoQty !== undefined && pqtoQty !== match.pqtoQty) {
      if (pqtoQty < match.prOrderedQty) {
        preview.errors.push(
          `Row ${rowNo} (${match.itemCode}): PQTO Qty ${pqtoQty} is below already PR-ordered ${match.prOrderedQty} — qty change skipped.`
        );
      } else {
        changes.push({ field: 'pqtoQty', from: match.pqtoQty, to: pqtoQty });
        next.pqtoQty = pqtoQty;
      }
    }

    if (changes.length > 0) preview.updated.push({ line: match, next, changes });
    else preview.unchangedCount++;
  });

  preview.missingCount = pqto.items.filter((it) => !touched.has(it.boqItemId)).length;
  return preview;
}

export function applyPqtoUpload(pqto: PqtoRecord, preview: PqtoUploadPreview): PqtoRecord {
  const byId = new Map(preview.updated.map((u) => [u.line.boqItemId, u.next]));
  return {
    ...pqto,
    items: [...pqto.items.map((it) => byId.get(it.boqItemId) || it), ...preview.added],
  };
}
