import type { BoqItem } from '../types/erp';

/** Standard section headers offered in the BOQ "Add Section Header" picker. */
export const BOQ_SECTION_PRESETS = [
  'GENERAL REQUIREMENTS',
  'PLUMBING WORKS',
  'SANITARY WORKS',
  'FIRE PROTECTION WORKS',
  'FIRE PROTECTION SYSTEM',
  'FIRE PROTECTION IWS SYSTEM',
  'MECHANICAL WORKS',
  'ELECTRICAL WORKS',
  'AUXILIARY / FDAS WORKS',
  'STRUCTURAL WORKS',
  'ARCHITECTURAL WORKS',
  'CIVIL / SITE WORKS',
];

/** True only for rows that carry real material quantities into PQTO → PR → PO. */
export function isTransactionalBoqItem(item: BoqItem): boolean {
  return (
    !item.isBlankRow &&
    !item.isWorksRelated &&
    !item.isSectionHeader &&
    !item.isLegacyFittingsRow &&
    item.itemCode.trim() !== ''
  );
}

/**
 * Returns a map of BOQ item id → the section header text it sits under
 * (the closest section header row above it, in BOQ order).
 */
export function computeBoqSections(items: BoqItem[]): Record<string, string> {
  const map: Record<string, string> = {};
  let current = '';
  for (const it of items) {
    if (it.isSectionHeader) {
      current = it.description.trim();
      continue;
    }
    if (current) map[it.id] = current;
  }
  return map;
}

/** Column order used by the BOQ Excel template (download + upload). */
export const BOQ_TEMPLATE_HEADERS = [
  'Row Type',
  'Item Code',
  'Description',
  'BOQ UOM',
  'BOQ Qty',
  'PQTO UOM',
  'PQTO Qty',
  'Assigned Location',
  'Cost Center',
  'Remarks',
];

export const BOQ_TEMPLATE_SAMPLE_ROWS: (string | number)[][] = [
  ['HEADER', '', 'PLUMBING WORKS', '', '', '', '', '', '', ''],
  ['ITEM', 'MAT-PPR-020', 'PPR Pipe PN20 - 20mm dia. x 4m', 'm', 120, 'PC/s', 30, 'Zone A - Toilets', 'CC-PLB-01', ''],
  ['ITEM', 'MAT-PPR-ELB-020', 'PPR Elbow 90° - 20mm', 'PC/s', 60, 'PC/s', 60, 'Zone A - Toilets', 'CC-PLB-01', ''],
  ['HEADER', '', 'FIRE PROTECTION WORKS', '', '', '', '', '', '', ''],
  ['ITEM', 'MAT-VLV-01', 'Gate Valve, Flanged PN16 - 100mm', 'PC/s', 4, 'PC/s', 4, 'Zone A - Pump Room', 'CC-MECH-01', ''],
  ['WORKS', 'MAT-WRK-01', 'Testing & Commissioning', 'lot', 1, 'lot', 0, 'Site-Wide', 'CC-GEN-00', 'No transaction'],
  ['SPACER', '', '', '', '', '', '', '', '', ''],
];

/**
 * Decides whether an uploaded row is a section header.
 * Explicit: Row Type = HEADER / SECTION. Implicit: description only — no code, qty or UOM.
 */
export function classifyUploadedBoqRow(fields: {
  rowType: string;
  itemCode: string;
  description: string;
  boqQty: string;
  boqUom: string;
  pqtoQty: string;
}): 'header' | 'spacer' | 'works' | 'item' | 'skip' {
  const t = fields.rowType.trim().toUpperCase();
  if (t === 'HEADER' || t === 'SECTION' || t === 'SECTION HEADER') return fields.description ? 'header' : 'skip';
  if (t === 'SPACER' || t === 'BLANK') return 'spacer';
  if (t === 'WORKS' || t === 'NO TXN' || t === 'NON-TRANSACTIONAL') return 'works';
  if (!fields.itemCode && !fields.description) return 'skip';
  if (!fields.itemCode && !fields.boqQty && !fields.boqUom && !fields.pqtoQty) return 'header';
  return 'item';
}
