/**
 * Tests for: BOQ section headers, PQTO batch extract/re-upload, PQTO → PR edit,
 * Item Master upload, Item Detail Report, and users grouped per site.
 * Run with: npx tsx tests/feature-batch-dec2026.test.ts
 */
import { INITIAL_BOQ_ITEMS, INITIAL_PQTOS, INITIAL_PRS, INITIAL_POS, INITIAL_RECEIVINGS, INITIAL_STOCK, INITIAL_WITHDRAWALS, INITIAL_TRANSFERS, INITIAL_ADJUSTMENTS } from '../src/data/seedData';
import type { BoqItem, PqtoRecord, UserAccount } from '../src/types/erp';
import { classifyUploadedBoqRow, computeBoqSections, isTransactionalBoqItem } from '../src/utils/boq';
import { applyPqtoUpload, buildPqtoExtractRows, PQTO_EXTRACT_HEADERS, previewPqtoUpload } from '../src/utils/pqtoBatch';
import { pqtoLineToPrLine, PR_EDITABLE_STATUSES } from '../src/utils/prEdit';
import { applyItemMasterUpload, buildInitialItemMaster, previewItemMasterUpload } from '../src/utils/itemMaster';
import { buildItemReport } from '../src/utils/itemReport';
import { canAccessSite, getUserSites, toggleUserSite } from '../src/utils/sites';

let passed = 0;
let failed = 0;
const failures: string[] = [];
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅  ${name}`);
    passed++;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`  ❌  ${name}\n       → ${msg}`);
    failed++;
    failures.push(`${name}: ${msg}`);
  }
}
function describe(name: string, fn: () => void) {
  console.log(`\n📋 ${name}`);
  fn();
}
function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}
function eq<T>(a: T, b: T, label = '') {
  if (a !== b) throw new Error(`${label} expected "${String(b)}", got "${String(a)}"`);
}

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Turns extract rows back into the header-keyed shape parseSpreadsheetFile returns. */
const toRows = (headers: string[], matrix: (string | number)[][]) =>
  matrix.map((r) => Object.fromEntries(headers.map((h, i) => [norm(h), String(r[i] ?? '')])));

const mk = (over: Partial<BoqItem>): BoqItem => ({
  id: over.id || `b-${Math.random()}`,
  lineNo: 0,
  itemCode: '',
  description: '',
  boqUom: 'PC/s',
  boqQty: 1,
  pqtoUom: 'PC/s',
  pqtoQty: 1,
  assignedLocation: '',
  ...over,
});

describe('BOQ section headers', () => {
  const items = [
    mk({ id: 'h1', description: 'PLUMBING WORKS', isSectionHeader: true, boqQty: 0, pqtoQty: 0 }),
    mk({ id: 'a', itemCode: 'MAT-A', description: 'Pipe' }),
    mk({ id: 'sp', isBlankRow: true }),
    mk({ id: 'h2', description: 'FIRE PROTECTION WORKS', isSectionHeader: true }),
    mk({ id: 'b', itemCode: 'MAT-B', description: 'Valve' }),
    mk({ id: 'w', itemCode: 'MAT-W', isWorksRelated: true }),
  ];
  test('section headers are never transactional', () => {
    eq(items.filter(isTransactionalBoqItem).map((i) => i.id).join(','), 'a,b');
  });
  test('each item maps to the header above it', () => {
    const s = computeBoqSections(items);
    eq(s.a, 'PLUMBING WORKS');
    eq(s.b, 'FIRE PROTECTION WORKS');
    eq(s.h1, undefined);
  });
  test('upload: explicit HEADER row type', () => {
    eq(classifyUploadedBoqRow({ rowType: 'HEADER', itemCode: '', description: 'PLUMBING', boqQty: '', boqUom: '', pqtoQty: '' }), 'header');
  });
  test('upload: description-only row is a header', () => {
    eq(classifyUploadedBoqRow({ rowType: '', itemCode: '', description: 'ELECTRICAL WORKS', boqQty: '', boqUom: '', pqtoQty: '' }), 'header');
  });
  test('upload: description with qty but no code stays an item', () => {
    eq(classifyUploadedBoqRow({ rowType: '', itemCode: '', description: 'Misc pipe', boqQty: '4', boqUom: 'm', pqtoQty: '' }), 'item');
  });
  test('upload: SPACER and WORKS row types', () => {
    eq(classifyUploadedBoqRow({ rowType: 'spacer', itemCode: '', description: '', boqQty: '', boqUom: '', pqtoQty: '' }), 'spacer');
    eq(classifyUploadedBoqRow({ rowType: 'WORKS', itemCode: 'X', description: 'T&C', boqQty: '1', boqUom: 'lot', pqtoQty: '' }), 'works');
  });
  test('seed BOQ has no transactional rows lost by the new filter', () => {
    const legacy = INITIAL_BOQ_ITEMS.filter((it) => !it.isBlankRow && !it.isWorksRelated && !it.isLegacyFittingsRow && it.itemCode.trim() !== '');
    eq(INITIAL_BOQ_ITEMS.filter(isTransactionalBoqItem).length, legacy.length);
  });
});

describe('PQTO batch extract & re-upload', () => {
  const pqto: PqtoRecord = JSON.parse(JSON.stringify(INITIAL_PQTOS[0]));
  const extract = buildPqtoExtractRows(pqto);
  test('extract has one row per PQTO line with the line key first', () => {
    eq(extract.length, pqto.items.length);
    eq(extract[0][0], pqto.items[0].boqItemId);
  });
  test('unedited re-upload changes nothing', () => {
    const p = previewPqtoUpload(pqto, toRows(PQTO_EXTRACT_HEADERS, extract));
    eq(p.updated.length, 0);
    eq(p.added.length, 0);
    eq(p.unchangedCount, pqto.items.length);
  });
  test('edited qty, location and a new row are detected and applied', () => {
    const edited = extract.map((r) => [...r]);
    const first = pqto.items[0];
    const newQty = Math.max(first.prOrderedQty, first.pqtoQty) + 5;
    edited[0][8] = newQty;
    edited[0][4] = 'Zone Z - New';
    edited.push(['', 'PLUMBING WORKS', 'MAT-NEW-001', 'Brand new item', 'Zone Q', 3, 'PC/s', 'PC/s', 3, '']);
    const p = previewPqtoUpload(pqto, toRows(PQTO_EXTRACT_HEADERS, edited));
    eq(p.updated.length, 1, 'updated');
    eq(p.added.length, 1, 'added');
    const applied = applyPqtoUpload(pqto, p);
    eq(applied.items[0].pqtoQty, newQty);
    eq(applied.items[0].assignedLocation, 'Zone Z - New');
    eq(applied.items.length, pqto.items.length + 1);
    eq(applied.items[applied.items.length - 1].section, 'PLUMBING WORKS');
  });
  test('qty below PR-ordered is rejected, other fields still apply', () => {
    const withOrdered: PqtoRecord = { ...pqto, items: pqto.items.map((it, i) => (i === 0 ? { ...it, prOrderedQty: 10, pqtoQty: 20 } : it)) };
    const rows = buildPqtoExtractRows(withOrdered).map((r) => [...r]);
    rows[0][8] = 5;
    rows[0][3] = 'Edited description';
    const p = previewPqtoUpload(withOrdered, toRows(PQTO_EXTRACT_HEADERS, rows));
    eq(p.errors.length, 1, 'errors');
    const applied = applyPqtoUpload(withOrdered, p);
    eq(applied.items[0].pqtoQty, 20);
    eq(applied.items[0].description, 'Edited description');
  });
  test('invalid number is reported, not applied', () => {
    const rows = extract.map((r) => [...r]);
    rows[0][8] = 'abc';
    const p = previewPqtoUpload(pqto, toRows(PQTO_EXTRACT_HEADERS, rows));
    eq(p.errors.length, 1);
    eq(p.updated.length, 0);
  });
  test('re-upload never deletes lines missing from the file', () => {
    const p = previewPqtoUpload(pqto, toRows(PQTO_EXTRACT_HEADERS, extract.slice(0, 1)));
    eq(p.missingCount, pqto.items.length - 1);
    eq(applyPqtoUpload(pqto, p).items.length, pqto.items.length);
  });
});

describe('PQTO → edit PR', () => {
  test('only Draft / Pending / Rejected PRs are editable', () => {
    assert(PR_EDITABLE_STATUSES.includes('Draft') && PR_EDITABLE_STATUSES.includes('Rejected'), 'draft/rejected');
    assert(!PR_EDITABLE_STATUSES.includes('Approved') && !PR_EDITABLE_STATUSES.includes('Converted to PO'), 'locked');
  });
  test('PQTO line becomes a PR line with remaining as budget', () => {
    const line = { ...INITIAL_PQTOS[0].items[0], pqtoQty: 50, prOrderedQty: 20 };
    const pr = pqtoLineToPrLine(line);
    eq(pr.pqtoQty, 30);
    eq(pr.requestedQty, 30);
    eq(pr.itemCode, line.itemCode);
    eq(pr.uom, line.pqtoUom);
  });
});

describe('Item Master upload', () => {
  const master = buildInitialItemMaster(INITIAL_STOCK, INITIAL_BOQ_ITEMS);
  test('seed has one record per unique item code', () => {
    const codes = master.map((m) => m.itemCode.toUpperCase());
    eq(new Set(codes).size, codes.length);
    assert(master.length > 0, 'non-empty');
  });
  test('upsert by code: update, add, skip invalid, blanks keep values', () => {
    const existing = master[0];
    const rows = [
      { itemcode: existing.itemCode.toLowerCase(), description: '', uom: '', category: 'Updated Cat', unitcost: '1,250.50' },
      { itemcode: 'MAT-BRAND-NEW', description: 'New thing', uom: 'm' },
      { itemcode: 'MAT-NO-DESC', description: '' },
      { itemcode: 'MAT-BRAND-NEW', description: 'Duplicate' },
    ];
    const p = previewItemMasterUpload(master, rows);
    eq(p.toUpdate.length, 1, 'updates');
    eq(p.toAdd.length, 1, 'adds');
    eq(p.errors.length, 2, 'errors');
    const out = applyItemMasterUpload(master, p);
    const upd = out.find((m) => m.id === existing.id)!;
    eq(upd.category, 'Updated Cat');
    eq(upd.unitCost, 1250.5);
    eq(upd.description, existing.description, 'blank cell must not overwrite');
    eq(out.length, master.length + 1);
  });
});

describe('Item Detail Report', () => {
  const sources = {
    boqItems: INITIAL_BOQ_ITEMS,
    pqtos: INITIAL_PQTOS,
    prs: INITIAL_PRS,
    pos: INITIAL_POS,
    receivings: INITIAL_RECEIVINGS,
    withdrawals: INITIAL_WITHDRAWALS,
    transfers: INITIAL_TRANSFERS,
    adjustments: INITIAL_ADJUSTMENTS,
    stock: INITIAL_STOCK,
  };
  const code = INITIAL_POS[0].items[0].itemCode;
  const { summary, entries } = buildItemReport(code, sources);
  test('PO ordered qty matches the seed POs', () => {
    const expected = INITIAL_POS.filter((p) => p.status !== 'Returned to Applicant')
      .flatMap((p) => p.items)
      .filter((i) => i.itemCode === code)
      .reduce((s, i) => s + i.poQty, 0);
    eq(summary.poOrderedQty, expected);
  });
  test('received qty matches receiving records', () => {
    const expected = INITIAL_RECEIVINGS.flatMap((r) => r.items).filter((i) => i.itemCode === code).reduce((s, i) => s + i.actualReceivedQty, 0);
    eq(summary.receivedQty, expected);
  });
  test('ledger has an entry per matching document line', () => {
    assert(entries.some((e) => e.docType === 'PO'), 'has PO');
    assert(entries.every((e) => e.docNo), 'doc numbers set');
  });
  test('unknown item gives an empty report', () => {
    const r = buildItemReport('NOPE-000', sources);
    eq(r.entries.length, 0);
    eq(r.summary.onHandQty, 0);
  });
});

describe('Users grouped per site', () => {
  const base: UserAccount = { id: 'u', username: 'u', password: 'x', fullName: 'U', role: 'Applicant/Requestor', department: '' };
  const all = ['PROJ-TWRB', 'PROJ-CIVIL1', 'PROJ-NEW'];
  test('no restriction = all sites', () => {
    eq(getUserSites(base), null);
    assert(canAccessSite(base, 'PROJ-NEW'), 'all');
  });
  test('legacy businessUnitAccess still honoured', () => {
    const u = { ...base, businessUnitAccess: 'PROJ-CIVIL1' as const };
    assert(canAccessSite(u, 'PROJ-CIVIL1') && !canAccessSite(u, 'PROJ-TWRB'), 'legacy');
  });
  test('removing a site from an all-site user restricts to the rest', () => {
    const u = toggleUserSite(base, 'PROJ-NEW', all);
    eq(getUserSites(u)!.join(','), 'PROJ-TWRB,PROJ-CIVIL1');
  });
  test('adding back every site returns to all-site access', () => {
    const u = toggleUserSite(toggleUserSite(base, 'PROJ-NEW', all), 'PROJ-NEW', all);
    eq(getUserSites(u), null);
  });
  test('a user cannot be removed from their last site', () => {
    const u = { ...base, siteAccess: ['PROJ-TWRB'] };
    eq(toggleUserSite(u, 'PROJ-TWRB', all), u);
  });
  test('multi-site membership', () => {
    const u = { ...base, siteAccess: ['PROJ-TWRB', 'PROJ-NEW'] };
    assert(canAccessSite(u, 'PROJ-NEW') && !canAccessSite(u, 'PROJ-CIVIL1'), 'multi');
  });
});

console.log(`\n  RESULTS: ${passed} passed, ${failed} failed\n`);
if (failures.length) failures.forEach((f, i) => console.log(`    ${i + 1}. ${f}`));
if (failed > 0) process.exit(1);
