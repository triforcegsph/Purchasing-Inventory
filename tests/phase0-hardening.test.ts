/**
 * Phase 0 hardening tests: document numbering, PO quantity/price guards,
 * audit-log formatting, data-reset permission, and password hashing.
 * Run with: npx tsx tests/phase0-hardening.test.ts
 */
import { INITIAL_PRS, INITIAL_POS } from '../src/data/seedData';
import type { FuturePriceRule, ItemMasterRecord, PoRecord, PrRecord, TransactionLog, UserAccount } from '../src/types/erp';
import { nextDocNo } from '../src/utils/docNumbers';
import { getRemainingPoLines, prStatusAfterPo, resolvePoUnitPrice } from '../src/utils/procurement';
import { canResetData, formatLocalTimestamp, formatLogActor, sortLogsNewestFirst } from '../src/utils/audit';
import { generateTempPassword, hashPassword, migrateAccountPasswords, verifyPassword, withoutSecrets } from '../src/utils/passwords';
import { SYSTEM_ACCOUNTS } from '../src/components/LoginPage';
import { widthOverrides } from '../src/utils/columnWidthStore';

let passed = 0;
let failed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  ✅  ${name}`);
    passed++;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`  ❌  ${name}\n       → ${msg}`);
    failed++;
    failures.push(`${name}: ${msg}`);
  }
}
function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}
function eq<T>(a: T, b: T, label = '') {
  if (a !== b) throw new Error(`${label} expected "${String(b)}", got "${String(a)}"`);
}

const DEC_2026 = new Date(2026, 11, 16, 19, 5, 9);
const JAN_2027 = new Date(2027, 0, 2, 8, 0, 0);

console.log('\n📋 Document numbering');
await test('next number is max sequence + 1 for the same prefix and year', () => {
  eq(nextDocNo('PO', ['PO-2026-0452', 'PO-2026-0453', 'PR-2026-0999'], DEC_2026), 'PO-2026-0454');
});
await test('first document of a prefix starts at 0001', () => {
  eq(nextDocNo('GRN', [], DEC_2026), 'GRN-2026-0001');
});
await test('uses the current year and restarts the sequence each year', () => {
  eq(nextDocNo('PR', ['PR-2026-0104'], JAN_2027), 'PR-2027-0001');
});
await test('ignores malformed numbers and is case-insensitive on the prefix', () => {
  eq(nextDocNo('WD', ['wd-2026-0310', 'WD-2026-ABC', 'WD-2026-0301'], DEC_2026), 'WD-2026-0311');
});
await test('never repeats an existing number across 50 sequential creations', () => {
  const nos: string[] = [];
  for (let i = 0; i < 50; i++) nos.push(nextDocNo('TR', nos, DEC_2026));
  eq(new Set(nos).size, 50, 'unique count');
});

console.log('\n📋 PO remaining quantity');
const pr = INITIAL_PRS.find((p) => p.prNo === 'PR-2026-0104') as PrRecord;
await test('seed PR-2026-0104 is fully covered by PO-2026-0452, so nothing remains', () => {
  const remaining = getRemainingPoLines(pr, INITIAL_POS);
  eq(remaining.reduce((s, r) => s + r.remainingQty, 0), 0, 'remaining total');
});
await test('with no POs, every PR line remains in full', () => {
  const remaining = getRemainingPoLines(pr, []);
  eq(remaining.length, pr.items.length, 'line count');
  remaining.forEach((r) => eq(r.remainingQty, r.prItem.requestedQty, r.prItem.itemCode));
});
await test('a partial PO leaves only the balance', () => {
  const partial: PoRecord = {
    ...INITIAL_POS[0],
    id: 'po-x',
    poNo: 'PO-2026-0999',
    status: 'Pending Approval',
    items: [{ ...INITIAL_POS[0].items[0], poQty: 5 }],
  };
  const line = getRemainingPoLines(pr, [partial]).find((r) => r.prItem.itemCode === partial.items[0].itemCode);
  eq(line?.remainingQty, partial.items[0].prQty - 5, 'balance');
});
await test('POs returned to applicant do not consume PR quantity', () => {
  const returned = INITIAL_POS.filter((p) => p.prNo === pr.prNo).map((p) => ({ ...p, status: 'Returned to Applicant' as const }));
  const remaining = getRemainingPoLines(pr, returned);
  eq(remaining.reduce((s, r) => s + r.remainingQty, 0), pr.items.reduce((s, i) => s + i.requestedQty, 0), 'total');
});
await test('PR becomes "Converted to PO" when fully ordered, otherwise keeps its status', () => {
  eq(prStatusAfterPo({ ...pr, status: 'Approved' }, INITIAL_POS), 'Converted to PO');
  eq(prStatusAfterPo({ ...pr, status: 'Approved' }, []), 'Approved');
});

console.log('\n📋 PO unit price');
const master = (code: string, unitCost: number) => ({ itemCode: code, unitCost }) as ItemMasterRecord;
const rule = (over: Partial<FuturePriceRule>) => ({ id: 'r', itemCode: 'A', unitPrice: 0, effectiveDate: '2026-01-01', ...over }) as FuturePriceRule;
await test('no rule and no item cost gives no price (no ₱1,200 default)', () => {
  const r = resolvePoUnitPrice({ itemCode: 'X', vendor: 'V', orderDate: '2026-12-16', futurePrices: [], itemMaster: [master('X', 0)] });
  eq(r.price, null, 'price');
});
await test('item master cost is used when there is no active rule', () => {
  const r = resolvePoUnitPrice({ itemCode: 'X', vendor: 'V', orderDate: '2026-12-16', futurePrices: [], itemMaster: [master('X', 850)] });
  eq(r.price, 850, 'price');
});
await test('vendor-specific active rule beats general rule and item cost', () => {
  const r = resolvePoUnitPrice({
    itemCode: 'A',
    vendor: 'V',
    orderDate: '2026-12-16',
    futurePrices: [rule({ unitPrice: 100 }), rule({ id: 'r2', unitPrice: 90, vendorName: 'V' })],
    itemMaster: [master('A', 50)],
  });
  eq(r.price, 90, 'price');
});
await test('a manual override wins, including an override of 0', () => {
  const base = { itemCode: 'A', vendor: 'V', orderDate: '2026-12-16', futurePrices: [rule({ unitPrice: 100 })], itemMaster: [] };
  eq(resolvePoUnitPrice({ ...base, override: 75 }).price, 75, 'override');
  eq(resolvePoUnitPrice({ ...base, override: 0 }).price, 0, 'zero override');
});

console.log('\n📋 Audit log');
await test('timestamps are local time, not UTC', () => {
  eq(formatLocalTimestamp(DEC_2026), '2026-12-16 19:05:09');
});
await test('actor records the person and their role', () => {
  eq(formatLogActor({ fullName: 'Engr. John Doe', role: 'Applicant/Requestor' }), 'Engr. John Doe (Applicant/Requestor)');
});
await test('logs sort newest first regardless of insertion order', () => {
  const mk = (id: string, timestamp: string) => ({ id, timestamp }) as TransactionLog;
  const sorted = sortLogsNewestFirst([mk('a', '2026-11-16 10:15:22'), mk('b', '2026-12-16 11:40:36'), mk('c', '2026-11-17 11:42:10')]);
  eq(sorted.map((l) => l.id).join(','), 'b,c,a');
});
await test('only Admin may reset data', () => {
  eq(canResetData('Admin'), true);
  (['Applicant/Requestor', 'REQ Approver', 'PO Approver', 'Warehouse Manager', 'Purchaser'] as const).forEach((r) =>
    eq(canResetData(r), false, r)
  );
});

console.log('\n📋 Passwords');
const acct = (over: Partial<UserAccount>) =>
  ({ id: 'u', username: 'User@Example.com', fullName: 'U', role: 'Admin', department: '', ...over }) as UserAccount;
await test('hash is deterministic, differs per user, and is not the password', async () => {
  const a = await hashPassword('a@x.com', 'secret-1');
  eq(a, await hashPassword('A@X.com', 'secret-1'), 'case-insensitive username');
  assert(a !== (await hashPassword('b@x.com', 'secret-1')), 'per-user salt');
  assert(!a.includes('secret-1') && /^[0-9a-f]{64}$/.test(a), 'hex digest');
});
await test('verifyPassword accepts the right password and rejects a wrong one', async () => {
  const a = acct({ passwordHash: await hashPassword('user@example.com', 'right-pass') });
  eq(await verifyPassword(a, 'right-pass'), true, 'right');
  eq(await verifyPassword(a, 'wrong-pass'), false, 'wrong');
});
await test('legacy plaintext accounts are migrated to a hash and the plaintext is dropped', async () => {
  const [m] = await migrateAccountPasswords([acct({ password: 'legacy-pw' })]);
  eq(m.password, undefined, 'plaintext removed');
  eq(await verifyPassword(m, 'legacy-pw'), true, 'still verifies');
});
await test('seed accounts ship no plaintext passwords', () => {
  SYSTEM_ACCOUNTS.forEach((a) => {
    eq(a.password, undefined, a.username);
    assert(/^[0-9a-f]{64}$/.test(a.passwordHash || ''), `${a.username} has hash`);
  });
});
await test('the signed-in user kept in browser storage carries no password data', () => {
  const safe = withoutSecrets(acct({ password: 'pw', passwordHash: 'abc' }));
  eq('password' in safe, false, 'password key');
  eq('passwordHash' in safe, false, 'hash key');
  eq(safe.username, 'User@Example.com', 'other fields kept');
});
await test('temporary passwords are 12 chars from an unambiguous alphabet and vary', () => {
  const a = generateTempPassword();
  const b = generateTempPassword();
  assert(/^[A-HJ-NP-Za-km-z2-9]{12}$/.test(a), `format: ${a}`);
  assert(a !== b, 'random');
});

console.log('\n📋 Column widths');
await test('only columns the user resized are saved, so new defaults still apply', () => {
  const saved = widthOverrides({ a: 100, b: 250, c: 80 }, { a: 100, b: 200, c: 80 });
  eq(JSON.stringify(saved), JSON.stringify({ b: 250 }));
});
await test('nothing is saved when every column is at its default', () => {
  eq(Object.keys(widthOverrides({ a: 100 }, { a: 100 })).length, 0);
});

console.log(`\n  RESULTS: ${passed} passed, ${failed} failed`);
if (failed) {
  failures.forEach((f) => console.log(`   - ${f}`));
  process.exit(1);
}
