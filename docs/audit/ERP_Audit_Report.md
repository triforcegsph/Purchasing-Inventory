# Purchasing & Inventory Management System: Professional ERP Audit

**Audit date:** 2026-12-16
**Build audited:** local dev (`http://localhost:5174`, working tree on `main` @ 4f26077 plus uncommitted changes), with the production bundle checked statically
**Method:** Source inspection (32k LOC), typecheck, lint, the project's scenario test scripts, and a live walkthrough of every module in a browser as Admin and as Applicant/Requestor, at 6 viewport sizes.
**Evidence:** screenshots are in [`screens/`](screens/). Credentials and secrets are deliberately left out of this report.

---

## 1. Executive Summary

The system has the **shape of an ERP**: a coherent BOQ → PQTO → PR → PO → Receiving → Withdrawal chain, role-based navigation, document registers, print layouts, audit logs and a working end-to-end tracker. The visual language is restrained, dense and businesslike. It does not look like a generic AI template, and in screenshots it would pass as a credible internal tool.

It is **not** yet a commercial-grade ERP, and the gap is in the foundations more than the styling:

1. **No server-side system of record.** All business data (PRs, POs, stock, logs, users) lives in each browser's `localStorage`. Two employees never see the same data. Clearing the browser deletes the company's records. An Express/MSSQL API exists in `server/`, but the web UI does not call it (only SMTP is wired).
2. **Authentication is client-side.** The account list, including passwords, ships in the public production JavaScript bundle. Anyone who opens the site can read it or bypass sign-in.
3. **Document integrity is weak.** PR, PO, GRN, WD and TR numbers come from `Math.random()` (duplicates are possible and the year is hard-coded to 2026). POs can be raised again for quantities already ordered. A missing price silently becomes ₱1,200. The audit log records the role, not the person.
4. **Any user can wipe all data** with one unconfirmed footer button ("Reset Test Data"), including a Requestor.

**Verdict:** a strong **prototype/demo**. It is suitable for a guided product demo, but not for a procurement department's real transactions until the foundations are fixed. The UI needs refinement, not a redesign.

## 2. Overall Professionalism Score

| Category | Score | Basis (observed) |
|---|---|---|
| Visual Design | **6/10** | Restrained palette and few gradients. Not template-like. Weakened by heavy colour-coded toolbars (BOQ) and mixed page-header styles. |
| Enterprise Design Quality | **5/10** | Good document registers and stepper. Data contradicts itself across modules (§5), and entry forms sit above registers. |
| Navigation | **5/10** | Logical groups, but pinning removes items from their groups. PR is missing from "Procurement" out of the box, there are two Item Masters, and settings live under Inventory. |
| Customer Usability | **5/10** | The happy path is guided by "Step N" hints. Single-line withdrawals, auto-filled receipt quantities and cryptic codes slow real users down. |
| Typography | **5/10** | Inter at 10–11 px dominates (`text-[11px]` ×367, `text-[10px]` ×155, `text-[9px]` ×11). Too small for all-day use. |
| Color Consistency | **5/10** | Tokens exist in `index.css`, but components hard-code ~900 hex values, and CSS overrides Tailwind arbitrary classes to "harmonise" them. |
| Forms & Tables | **5/10** | Numbers right-aligned, resizable columns, pagination. Action columns are clipped at 1440 px, 41 of 43 BOQ inputs have no label, and three date formats appear. |
| Dashboard | **6/10** | Real figures from data, an approval centre and reorder hints. Recent activity is unsorted and the KPIs contradict other modules. |
| Responsive Design | **4/10** | Clean only at 1920. The header overflows at 1440 (+78 px), 1366 (+152), 1024 (+252) and 768 (+480), so the page scrolls sideways. |
| Accessibility | **3/10** | 5 `aria-*` attributes and 0 `htmlFor` in the whole codebase. Unlabelled grid inputs, no headings on most module pages, 9–11 px text. |
| Technical Quality | **3/10** | Typechecks and lint pass, and 374 scenario assertions pass. But: localStorage persistence, a 2,162-line `App.tsx`, random document numbers, client-side auth, and a 1.28 MB single bundle. |
| **Overall Professionalism** | **4.5/10** | Looks 6–7. Behaves 3–4 as a multi-user business system. |

---

## 3. Visual Design Assessment

**Strengths (verified)**
- A muted navy/slate palette (`--erp-primary #244a73`), 1 px borders and low shadows read as enterprise, not consumer. There are no gradients, and no `rounded-2xl/3xl` anywhere.
- Monospace document numbers (PR-2026-0104, PO-2026-0452) and the period/role strip in the breadcrumb bar feel like a real ERP.
- Status pills use colour consistently: green = done, amber = pending, red = out of stock.

**Weaknesses**
- **Two page-header systems.** Dashboard, PQTO and PR use a large H1 title with a subtitle. BOQ, PO, Receiving, Withdrawal, Item Master, Master Data and Logs use a small uppercase card title ("PO — PURCHASE ORDER ENTRY"). Moving between modules feels like moving between products. (screens 03–14)
- **Module-code prefixes in titles** ("TRK —", "RCV —", "WD —", "MDR —", "ITM —") echo legacy green-screen ERPs. Users don't need them in every title.
- **BOQ toolbar:** 12 buttons with the same weight and 5 colour treatments (blue, orange, yellow, red, grey) compete for attention. (screen 04)
- **Typography:** body and table text at 11 px, labels at 10 px and some at 9 px. Commercial ERPs (Fiori, Dynamics) use 13–14 px body text and 12 px as the minimum.
- **"PC/s" as a unit label** looks like a typo to most readers. Use "pcs".
- **Colour tokens are bypassed.** `#e5e8ec` (215 uses), `#b9c0c8` (212), `#cfd5dc` (207) and `#0072ed` (131) are hard-coded. `index.css` then restyles `.bg-\[\#0072ed\]` and `.rounded-\[2px\]` inside `main` to override them. That hides drift instead of fixing it, and unexpected cascades follow (e.g. `rounded-[2px]` renders as 8 px).

## 4. Navigation Assessment

| Question a first-time user asks | Finding |
|---|---|
| Where do I create a PR? | Found easily (header **New Request**, PR page). But **Purchase Requisitions is missing from the Procurement group** because it is pre-pinned (`favoriteModules` defaults to `['pr','tracking']` and pinned items are filtered out of their groups, [App.tsx:1196](../../src/App.tsx:1196)). Procurement shows only "Purchase Orders". |
| Where are POs? | Clear. |
| How do I monitor approvals? | Split across the Dashboard "Unified Approval Center", the PR/PO registers, the Tracking filters and notifications. No single "My Approvals" inbox. |
| How do I track deliveries? | Tracking stepper is good (screen 09). |
| How do I manage inventory? | Confusing. Stock appears in **Item Master** (6 items), **Master Data → Item Master** (5 SKUs), **Withdrawal** (stock lookup) and **Transfers & Rules → Inventory Stock**. The counts disagree (6 vs 5). |
| Where are system settings? | SMTP and validation rules are a tab inside **Inventory → Transfers & Rules**, not Administration. |

Other findings:
- **Admin lands on "Transfers & Rules"** (`ROLE_DEFAULT_MODULE.Admin = 'transfers'`), not the Dashboard.
- **Process Designer** is defined in the nav but is not in the Admin role's default module list, so it does not appear in the sidebar. *(Potential: it may be reachable through a user's custom module list.)*
- The desktop sidebar and the mobile drawer are separate implementations with different structures: PR appears under Procurement in the drawer (screen 20) but not in the desktop sidebar.
- Breadcrumbs (`PROJ-TWRB > Procurement > Purchase Requisitions`) are consistent. Good.

**Header:** at 1440×900 the header is 1,503 px wide in a 1,425 px viewport, so the whole page scrolls horizontally and **Sign Out** is pushed off-screen (screen 16). The header contains search, ⌘K, My Requests, New Request, the project selector, + New, the bell and the user/role. That is too many items for one row.

## 5. Module-by-Module Assessment

Legend: **[V]** verified defect · **[P]** potential problem · **[R]** recommendation

**Dashboard** (screens 03, 17–19, 22)
- [V] Recent Transactions are not sorted: a 2026-12-16 entry sits above 2026-11-16 → 11-17 ascending.
- [V] The sign-in log row shows "Applicant/Requestor (Admin)" for the Admin user (see Logs).
- [V] Period shows **2026/011** on 2026-12-16. It is hard-coded.
- [R] "Ack" and "Draft PR" on inventory alerts are good ideas. Label "Ack" as "Dismiss" or "Acknowledge".

**BOQ** (screen 04)
- [V] The header shows **"Draft"** and **"2/3 APPROVED"** side by side, while rows 2–3 say "PR Approved (PR-2026-0104)". Downstream approvals exist on a BOQ that is still Draft.
- [V] Tracking says "3/4 BOQ/PQTO Approved" for the same project, while BOQ says "2/3". The counts disagree.
- [V] At 1440 px, "Remarks / Process Status / Action" are cut off behind the table's horizontal scroll.
- [R] A construction BOQ without **Unit Rate / Amount** columns is unusual. Estimators expect quantity × rate = amount, with section subtotals.
- [R] Group the 12 toolbar actions into a primary action, an "Add row ▾" menu, "Import/Export ▾" and "View ▾".

**PQTO** (screen 05)
- [V] **MAT-TEE-200-100** shows *PR Ordered 4* and *Status "Left Behind (No PR)"* at the same time.
- [V] Locations disagree across modules: PQTO "Zone A – Pump Room", BOQ "Bldg B – B2 Pump Room", PO "Zone C – Basement" for the elbow.
- [V] PQTO items (elbow, tee) don't match the BOQ rows (rebar, "fittings of the above" lot) for the same project.

**Purchase Requisitions** (screens 06, 07)
- [V] KPI "0 converted to PO", yet two POs reference PR-2026-0104. The PR status stays "Approved".
- [V] Est. Amount shows "—" in the register. PR lines default the unit price to 0, so the PR shows ₱0.
- [V] The Actions column is clipped at 1440 px ("To PO" is half visible).
- [V] Dates: "Required Date" uses the browser's `mm/dd/yyyy`, while everything else uses ISO `2026-11-16`.
- [+] The form is well sectioned (A General / B Materials), has a PQTO lookup with remaining quantities, and gives inline "Fully Ordered — use WD" guidance. This is good ERP behaviour.

**Purchase Orders** (screen 08)
- [V] **Over-ordering.** The entry form pre-loads the full PR quantity (12/10/12) for PR-2026-0104 even though PO-2026-0452 already covers it. `handleCreatePo` ([PoModule.tsx:149](../../src/components/PoModule.tsx:149)) doesn't subtract quantities already on PO, so duplicate POs are possible.
- [V] **Fabricated price.** Without a price rule or item cost, the unit price falls back to **₱1,200** ([PoModule.tsx:124–126](../../src/components/PoModule.tsx:124)). That is why two lines show exactly 1200.
- [V] The approver is hard-coded to `'Dir. Jane Doe'`.
- [V] The PO register has **no PO date and no PO amount** columns, which are core columns in any PO list.
- [V] Item Master Unit Cost is 0.00 for every item while POs use 2,890 / 1,200. Item cost and PO price are not connected.
- [R] Make the register list-first, with "Create PO" opening the entry form (as PR does).

**End-to-End Tracking** (screen 09)
- [V] Step 4 "PO & Approval" shows as complete ("Approved (SteelCore)") although PO-2026-0453 is **Pending Approval**. The "2. PO Approval (0)" filter count is also wrong.
- [+] The six-step stepper is the strongest UI in the product and is demo-worthy.

**Item Master** (screen 10)
- [V] It duplicates Master Data → Item Master, with different counts (6 vs 5).
- [P] Inline-editable Unit Cost in a list view, with no save or audit, makes accidental edits easy.
- [V] Rebar's UOM is PC/s here and **m** in the BOQ, with no conversion shown.

**Receiving** (screen 11)
- [V] "Actual DR Received" **pre-fills with the outstanding quantity** and shows "EXACT MATCH (100%)" before anyone has counted. That encourages blind receipt.
- [V] Three date formats on one screen: `12/16/2026` (input), `12/16/2026, 7:41:41 PM` (live) and `2026-11-17 11:42:10` (register).
- [P] There is no receiving warehouse or bin selection. Everything goes to "Central Warehouse".

**Withdrawal** (screen 12)
- [V] **One item per withdrawal** (radio select). Site issuance slips normally have many lines.
- [V] The register's "Status" column shows the **stock** state ("With Stock") instead of the transaction state (Issued/Approved).
- [V] Naming differs: "MEPF – Chilled Water" vs "Chilled Water System".

**Transfers & Rules** (screens 02, 16)
- [V] The SMTP card shows a static **"CONNECTED"** badge and a seed "Last Handshake" without any test being run.
- [R] Move Rules & SMTP to Administration. Mixing settings into an inventory module breaks first-time users' mental model.

**Master Data** (screen 13)
- [V] Reorder Point is 0 for every item, yet the Dashboard alerts use "Threshold 10". The alert source differs from master data.
- [R] Tabs (Items / Suppliers / Warehouses / Future Pricing / Projects & UOMs) are well organised. Make this the only Item Master.

**Transaction Logs** (screen 14)
- [V] `addLog` ([App.tsx:561](../../src/App.tsx:561)) writes `adminOrUser: "${activeRole} (Admin)"`. Every entry records the **role** with a hard-coded "(Admin)", **not the person**. The sign-in entry for Admin was written while the role was still the default (Applicant/Requestor).
- [V] `spName` defaults to `'SP-MECH-ALPHA'` for every entry, including sign-ins.
- [V] Timestamps are written in **UTC** (`toISOString`) but shown without a zone next to local-time screens. The 11:40 log entry was 7:40 PM local.
- [V] Logs live in localStorage, so the user can edit or delete them. That disqualifies them as an audit trail.

**User Manager** (screen 15)
- [P] 13 permission checkboxes per row, editable inline in the directory, appear to apply immediately. Mis-clicks change access with no confirmation.
- [V] Codes such as OTH, WFL and MDR are not self-explanatory.
- [V] Row actions (Reset PW, Remove) are clipped off-screen at 1440 px.
- [+] Groups, Users per Site and the Security Access Matrix are the right concepts.

**Login** (screen 01)
- [V] Submitting the empty form says "Invalid credentials" instead of "Email is required".

**Role check (Requestor, screen 21):** the nav is correctly reduced (Dashboard, BOQ, PQTO, PR, Withdrawal, Tracking). However, **[V] "Reset Test Data" is visible and active in the footer for a Requestor** ([App.tsx:1849](../../src/App.tsx:1849)). It has no role check and no confirmation.

## 6. Customer Experience Assessment

| Workflow | Assessment |
|---|---|
| 1. Create project | "+ New" in the header opens a modal with validation and a blank/sample template. OK. Switching projects swaps BOQ/PQTO through a client-side workspace snapshot. *(Not executed, to avoid changing data.)* |
| 2. Manage BOQ | Powerful, but the toolbar is overloaded. Status contradictions (Draft + approved) undermine trust. |
| 3. Quantity take-off | Clear remaining/ordered columns and a "Select Left-Behind" shortcut. Undermined by the contradictory row status. |
| 4. Create PR | Best workflow in the app: guided, sectioned, with PQTO balance checks. |
| 5. Submit for approval | Visible through status pills and notifications. There is no "My Approvals" queue for approvers. |
| 6. Create PO | Risky: re-orders already-ordered quantities and invents prices. |
| 7. Monitor deliveries | Tracking is good, but the step-4 roll-up is wrong. |
| 8. Receive | Fast, but too easy to receive without counting. Single warehouse. |
| 9. Withdraw | One line per transaction is slow for real site issuance. |
| 10. Track documents | ⌘K palette, a header search and the Tracking search exist. Good coverage. |

The "Step N: …" hint bar under each breadcrumb is helpful for first-time users. Commercial ERPs put this in onboarding or help instead. Consider letting users dismiss it.

## 7. Responsive Design Assessment

| Viewport | Page horizontal overflow | Notes |
|---|---|---|
| 1920×1080 | 0 px ✅ | Clean (screen 22). |
| 1440×900 | **+78 px** ❌ | Header overflow, Sign Out off-screen, table action columns clipped. |
| 1366×768 | **+152 px** ❌ | The most common corporate laptop size. User name truncated (screen 17). |
| 1024×768 | **+252 px** ❌ | KPI sub-text truncated ("0 WD pe…"), Inventory Intelligence cramped (screen 18). |
| 768×1024 | **+480 px** ❌ | The sidebar hides correctly, but the header still overflows (screen 19). |
| 390×844 | 0 px | The mobile drawer works (screen 20). *Content-width screenshots were distorted by the browser emulator's zoom, so treat mobile layout as **not fully verified**.* |

Root cause: the header is a single non-wrapping flex row with fixed-width children.

## 8. Technical Quality Assessment

**Stack (verified):** React 19 + TypeScript 7 + Vite 8, Tailwind CSS 4, lucide-react, SheetJS `xlsx` 0.18.5. The backend in `server/` (Express 5, MSSQL, nodemailer) has ~40 REST routes, and `api/smtp/*` holds Vercel serverless functions. An Android app lives in `android-app/`.

| Check | Result |
|---|---|
| `tsc -b` | ✅ passes |
| `oxlint` | ✅ 0 errors, 6 warnings (impure `Date.now()` during render, missing `useMemo` deps in `PrModule`) |
| Scenario tests (`npx tsx tests/*.test.ts`) | ✅ 374 assertions pass (76 + 92 + 69 + 110 + 27). They test seed data and utilities only. There are **no UI/integration tests and no test runner script**. |
| Console during walkthrough | ✅ no errors or warnings |
| Persistence | ❌ 33 `localStorage` keys through `useCachedState`. No backend for business data. |
| Auth | ❌ client-side comparison against an in-bundle account list. The production bundle contains usernames **and passwords**. |
| Document numbering | ❌ `Math.random()` in 10 places (PR, PO, GRN, WD, TR). Collisions are possible and "2026" is hard-coded. |
| Architecture | ⚠ `App.tsx` is 2,162 lines with ~30 state slices and three nav renders. `PrModule` 2,165, `TransfersAndSettingsModule` 1,832, `MasterDataModule` 1,570. Prop drilling instead of a store or context. |
| Bundle | ⚠ a single 1.28 MB JS chunk with no route-level code splitting. `xlsx` is loaded up front. |
| Dependencies | ⚠ `xlsx@0.18.5` on npm is unmaintained and has published advisories (prototype pollution, ReDoS). Upload parsing of untrusted Excel files is exposed. |
| Accessibility | ❌ 5 `aria-*` attributes and 0 `htmlFor` in all of `src`. BOQ page: 41/43 inputs unlabelled, 2 unnamed icon buttons, no headings. Modals lack `role="dialog"`. Focus is visible (browser default). |
| Leftovers | `README.md` is still the Vite template. `src/App.css` (184 lines) is legacy. CSS colour "harmonisation" overrides in `index.css`. |

## 9. Critical Issues

| ID | Module | Issue | Severity |
|---|---|---|---|
| C-01 | Platform | Business data only in browser localStorage. Not shared, not backed up, deletable by the user. | **CRITICAL** |
| C-02 | Auth | Account list with passwords in the public production bundle. Sign-in is client-side and bypassable. | **CRITICAL** |
| C-03 | All docs | Random document numbers. Duplicate PR/PO/GRN numbers are possible. | **CRITICAL** |
| C-04 | PO | No check against already-ordered quantities, so a PR can be ordered twice. | **CRITICAL** |
| C-05 | Footer | One-click, unconfirmed "Reset Test Data" available to every role. | **CRITICAL** |
| C-06 | Logs | Audit log records the role instead of the user, a fixed SP name and UTC time without a zone. User-editable. | **HIGH** |
| C-07 | PO | Silent ₱1,200 fallback unit price. | **HIGH** |

## 10. Issue Register

### 10a. Verified defects

| ID | Module | Description | Why it matters | Sev. | Recommended solution | Expected improvement |
|---|---|---|---|---|---|---|
| D-01 | Platform | localStorage persistence (C-01) | No multi-user operation, data loss | CRITICAL | Wire the UI to the existing `server/` API (projects, PR, PO, logs routes already exist). Keep localStorage only for UI preferences. | Real shared system of record |
| D-02 | Auth | Client-side auth, passwords in bundle (C-02) | Anyone can read accounts or bypass sign-in | CRITICAL | Use `/api/auth/login` (exists in `server/auth.ts`). Remove `SYSTEM_ACCOUNTS` from the frontend and rotate the seed passwords. | Real access control |
| D-03 | PR/PO/RCV/WD/TR | `Math.random()` numbering (C-03) | Duplicate document numbers | CRITICAL | Server-side sequence per type and year. Until then, max+1 per type with the current year. | Unique, auditable numbers |
| D-04 | PO | Re-orders full PR quantity (C-04) | Over-purchasing | CRITICAL | Default PO qty to PR qty minus qty already on non-cancelled POs. Block when it reaches 0. Set PR status to "Converted"/"Partially Converted". | Prevents duplicate spend |
| D-05 | Footer | Unguarded data reset (C-05) | Total data loss by any user | CRITICAL | Remove it from production builds, or limit it to Admin behind a typed confirmation. | Safety |
| D-06 | Logs | Wrong actor/SP/timezone (C-06) | Audit trail unusable | HIGH | Log `fullName` + user id + role, the real SP, and a local time with zone (or UTC labelled as such). Sort newest first. | Trustworthy audit |
| D-07 | PO | ₱1,200 fallback price (C-07) | Fabricated commitments | HIGH | Leave the price empty and require entry. Highlight missing prices. | Correct PO values |
| D-08 | Header | Overflow at ≤1440 px | Horizontal page scroll, Sign Out hidden | HIGH | Let the header wrap or collapse: move My Requests and + New into a "Create ▾" menu, and shrink search at <1536. | Clean at 1366/1440 |
| D-09 | Tracking | PO step shows complete while a PO is pending; filter count 0 | Misleading status | HIGH | Roll up the step as complete only when **all** linked POs are approved. | Accurate tracking |
| D-10 | PR | "0 converted to PO" while POs exist; PR stays "Approved" | KPI and status wrong | HIGH | Update the PR status when a PO is created (fixes D-04 too). | Consistent status |
| D-11 | BOQ/PQTO/Tracking | Contradictory status and counts (Draft + 2/3 approved; 3/4 vs 2/3; "Left Behind" with 4 ordered) | Users stop trusting the data | HIGH | Derive all approval counts from one shared selector. Reconcile the seed data. | Single source of truth |
| D-12 | Sidebar | Pinned items removed from their groups; PR missing from Procurement | Users can't find PR | MEDIUM | Show pinned items in **both** places, or don't pre-pin. | Predictable nav |
| D-13 | Items / Master Data | Two Item Master screens with different counts | Confusion, double maintenance | MEDIUM | Keep one (Master Data). Make Inventory → Item Master a stock view or remove it. | Clarity |
| D-14 | Receiving | Received qty pre-filled with "EXACT MATCH" | Blind receipts | MEDIUM | Default to empty, or add a "Receive all outstanding" button. Show match status only after entry. | Accurate GRNs |
| D-15 | Withdrawal | One line per slip; register shows stock status | Slow and mislabelled | MEDIUM | Multi-line slip and a transaction status column. | Real site issuance |
| D-16 | PO register | No PO date or amount columns | Core info missing | MEDIUM | Add Date, Total (₱) and Delivery date. | Scannable register |
| D-17 | Tables | Action columns clipped at 1440 (PR, BOQ, Users) | Actions hidden | MEDIUM | Pin the Actions column on the right, or use a row "⋯" menu. | Discoverable actions |
| D-18 | Global | Three date formats | Misreads | MEDIUM | One formatter (`YYYY-MM-DD HH:mm`). Use the same format for date inputs where feasible. | Consistency |
| D-19 | Rules | Static "CONNECTED" SMTP badge | False status | MEDIUM | Show "Not tested" until a real test succeeds. | Honest status |
| D-20 | Dashboard | Recent transactions unsorted; period hard-coded 2026/011 | Looks broken | LOW | Sort descending. Derive the period from the date. | Polish |
| D-21 | Login | Empty submit says "Invalid credentials" | Wrong feedback | LOW | Field-level "required" messages. | Polish |
| D-22 | A11y | Unlabelled inputs, 0 `htmlFor`, no dialog roles, 9–11 px text | Fails WCAG 2.1 AA | HIGH | Associate labels, `aria-label` grid cells, `role="dialog"` + focus trap, 12 px minimum. | Accessible |
| D-23 | Master Data / Dashboard | Reorder point 0, but alerts use threshold 10 | Unexplained alerts | LOW | Alerts read the item's reorder point. | Consistency |

### 10b. Potential problems (need confirmation)
- P-01: Process Designer may be unreachable for Admin (not in `ROLE_MODULES.Admin`).
- P-02: User Manager permission checkboxes appear to apply immediately, with no save or confirmation.
- P-03: Item Master inline Unit Cost edits have no audit trail.
- P-04: Mobile (390 px) content width. The emulator zoom prevented a reliable reading.
- P-05: `xlsx@0.18.5` advisories when parsing uploaded files.

### 10c. Design recommendations (subjective)
- R-01: Adopt one page-header pattern (title, meta line, right-aligned primary action) on every module, and drop the "XXX —" code prefixes.
- R-02: Raise the base table and body size to 13 px and labels to 12 px. Cap at three type sizes per screen.
- R-03: One primary button per screen. Secondary actions go in neutral buttons or overflow menus (especially the BOQ toolbar).
- R-04: Registers first, entry forms on demand (PO, Receiving, Withdrawal), as PR already does.
- R-05: Rename "PC/s" → "pcs". Spell out module codes in the User Manager.
- R-06: Replace hard-coded hex with the `--erp-*` tokens and delete the override block in `index.css`.
- R-07: Add BOQ Unit Rate / Amount and section subtotals if estimators will use the BOQ for costing.

## 11. Comparison Against Commercial ERP Standards

| Setting | Credible today? |
|---|---|
| Customer product demo (guided, single machine) | **Yes.** The flow and tracking stepper demo well. Avoid 1366 px projectors (header overflow). |
| Management presentation | **Mostly.** Fix the contradictory counts first. A sharp executive will notice "0 converted" next to two POs. |
| Construction management company (real use) | **No.** The single-browser data, duplicate numbers and over-ordering are blockers. |
| Corporate procurement department | **No.** No server-side audit trail, client-side auth, no real segregation of duties. |
| Warehouse operations | **No.** Single-line issues, a single warehouse on receipt, and blind receiving defaults. |

**What separates this from a mature ERP** is not visual polish. It is: (1) a server system of record with transactions, (2) controlled document numbering, (3) quantity commitments enforced across PR → PO → GRN, (4) a tamper-evident audit trail tied to real identities, and (5) consistent status derivation. These are table stakes, not extra features.

## 12. Prioritized Development Roadmap (proposed, not started)

**Phase 0: Stop-the-bleed (days)**
1. Remove or guard "Reset Test Data" (D-05).
2. Remove passwords from the frontend bundle and rotate the seed credentials (D-02 part 1).
3. Replace `Math.random()` numbering with a sequential generator (D-03 interim).
4. PO remaining-quantity guard and PR conversion status (D-04, D-10). Remove the ₱1,200 fallback (D-07).
5. Fix the log actor, sort order and timezone (D-06).

**Phase 1: Data integrity & trust (1–2 weeks)**
6. A shared status selectors module used by BOQ, PQTO, Tracking and Dashboard (D-09, D-11, D-23).
7. Reconcile the seed data (locations, items, statuses).
8. Fix header overflow and pinned actions columns (D-08, D-17). Unify date formatting (D-18).

**Phase 2: Backend integration (2–6 weeks)**
9. Wire auth to `/api/auth/*`, then PR/PO/Receiving/Logs to the existing routes. Keep localStorage for UI preferences only (D-01, D-02).
10. Server-side sequences and audit log.

**Phase 3: UX consistency (1–2 weeks, needs your approval: it changes visible design)**
11. One page-header pattern, type scale bump, toolbar consolidation, list-first PO/Receiving/Withdrawal (R-01…R-04).
12. Merge the two Item Masters and move Rules & SMTP to Administration (D-12, D-13).
13. Accessibility pass (D-22).

**Phase 4: Workflow depth**
14. Multi-line withdrawal slip, receiving warehouse/bin, "My Approvals" inbox (D-15, D-14).
15. Code-split per module and split `App.tsx` into state/context modules.

## 13. Final Verdict

> **It looks like a professional ERP. It does not yet behave like one.**

The visual direction is right and should be kept, not replaced. Refine it: one header pattern, larger type, calmer toolbars. The real work is in the foundations: a server system of record, real authentication, controlled document numbers and enforced quantity commitments. Until Phase 0–2 are done, position the product as a **demo/prototype**, not production software.

---

### Scope & limitations
- **Tested:** every sidebar module as Admin, and the Requestor navigation/PR view; 6 viewports; source, typecheck, lint, scenario tests; static check of the production bundle.
- **Not tested:** REQ Approver, PO Approver, Warehouse Manager and Purchaser sessions; submitting or approving documents (avoided, to leave data unchanged); Excel upload/export; print/PDF modals; SMTP sending; Process Designer; screen readers; real mobile hardware; signing in to production (only its public bundle was inspected).
- **Side effect:** the walkthrough signed in twice on the local dev app, which added two "User Signed In" rows to that browser's local log. No other data was changed.
