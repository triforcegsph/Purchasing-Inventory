# Update Logs — Purchasing & Inventory System

## 2026-12-12
- **Larger description box**: item descriptions in `BOQ`, `PR` lines and **New Request** are now multi-line boxes that grow with the text (and can be dragged taller); `PQTO` and Item Master wrap long descriptions.
- **Adjustable columns**: drag a column edge in the header to resize it in `BOQ`, `PQTO`, `PR` lines and `ITM`. Each user's widths are saved in the browser; **Reset Columns** restores the defaults.
- **BOQ section headers** (e.g. `PLUMBING WORKS`): **Add Section Header** (with presets), plus an insert-header-above button on every row. Headers print on the BOQ PDF, carry into `PQTO` as section groupings, and are never posted to PQTO/PR. The BOQ Excel template now has a `Row Type` column (`HEADER` / `ITEM` / `WORKS` / `SPACER`); a row with only a description is also read as a header.
- **PQTO → edit PR**: tick PQTO lines, pick a Draft / Pending / Rejected PR on that PQTO and add them, or open the PR to change quantities, locations or remove lines. Saving a Rejected PR returns it to Draft. Over-budget lines follow the "Block PR Qty exceeding PQTO" rule.
- **PQTO batch extract & re-upload**: **Batch Extract (Excel)** downloads every PQTO line with a `Line Key`. Edit it and **Re-upload Edited** to see a preview of changed, new and skipped rows before applying. Re-upload never deletes lines and won't drop a PQTO Qty below what is already PR-ordered.
- **Item Master (`ITM`)**: new module with Excel/CSV upload (upsert by Item Code, preview first, blank cells keep existing values), template download, export, manual add, category filter and on-hand qty.
- **Item Detail Report**: per-item report from Item Master showing item info, BOQ / PQTO / PR / PO / received / issued / open PO / on-hand totals, stock by location, and every transaction line. Print/PDF and Excel export. *Initial layout — to be aligned with the sample report once provided.*
- **Users per Site**: new `USR` tab that groups users under each site/project (a user can belong to several sites or all), with a User × Site matrix. The project selector only lists a user's sites. The older single "Business Unit" setting is still honoured.

## 2026-11-24
- **SunSystems-Style User Manager (`USR`)**:
  - Upgraded [UserManagerModule.tsx](src/components/UserManagerModule.tsx) with **Users**, **User Groups** (create/edit custom security groups with module & action permissions and sync to members), and **Security Access Matrix** tabs, plus account **Active/Suspended** status, **Business Unit** assignment, **Max Pending Requests** override, and password reset.
- **End-to-End Attachment Carryover (`af74316`)**:
  - Carried Requestor PR attachments automatically into generated POs and displayed them in `PO` and `RCV` before approval/receiving.
- **Simplified Requestor Interface (`e790688`, `74bb9e4`, `6ffbca7`)**:
  - Streamlined `Applicant/Requestor` navigation in [App.tsx](src/App.tsx) to 3 focused modules (`PR` Purchase Requisition, `WD` Withdrawal, `TRK` End-to-End Tracking), defaulting directly to `PR` and hiding the function-code jump bar for a cleaner workspace.
- **Summary Report Access (User, Purchasing & Warehousing)** (`46d0514`):
  - Added **Summary Report** export/print modal to **Purchase Requisitions (`PR`)** ([PrModule.tsx](src/components/PrModule.tsx)), **My Requests** ([MyRequestsModal.tsx](src/components/MyRequestsModal.tsx)), and **Inventory Stock** ([TransfersAndSettingsModule.tsx](src/components/TransfersAndSettingsModule.tsx)) — complementing existing Summary Reports in `PO`, `RCV`, and `WD`.
- **Requestor Account Isolation & Pending Limit** (`9aff36c`):
  - Restricted `Applicant/Requestor` accounts (`Engr. John Doe`, `Engr. Maria Santos`, `Engr. Carlos Reyes`) to view only their own requests across `My Requests`, `PR`, `PO`, `WD`, and `TRK`.
  - Enforced a **maximum of 3 `Pending Approval` requests** per requestor (with a live `Pending: X / 3` badge and submit block in `NewRequestModal` and `PrModule`).
- **Scenarios & Upload Templates** (`4300a6e`):
  - Added `SCENARIOS.md` and updated CSV/Excel upload templates.

## 2026-11-23
- **Excel (`.xlsx` / `.xls`) & CSV Upload Support** (`d82b72b`, `f6b5014`):
  - Added `src/utils/excelUpload.ts` using SheetJS (`xlsx`) to import `.xlsx`, `.xls`, and `.csv` in both **BOQ** and **Inventory Stock**, including SunSystems `Item Upload.xlsx` templates with headers on Row 8.
  - Added sample CSV templates in `public/templates/boq-upload-template.csv` and `public/templates/inventory-upload-template.csv`.

## 2026-11-20
- **Catalog Item Dropdown & Inventory Item Input** (`5616e98`, `80b69d7`):
  - Updated `PR` **Catalog Item** dropdown to show both `PQTO Rem` and `Whse` stock.
  - Made the **New Inventory Item** input form visible by default on `Inventory Stock` with bulk CSV upload.

## 2026-11-19
- **Cost & Completion Pie Charts** (`025659c`):
  - Renamed dashboard to **Project Cost & Completion Overview** and added **Material Completion (Units)** and **Budget Spend Breakdown (PHP)** pie charts.
- **Role Separation & UI Cleanup** (`f1cd7f4`, `f923308`, `38c15b0`, `0d93771`, `117505d`):
  - Added separate **`Admin`** account (`admin@triforcegs.com.ph`), distinct from **`Warehouse Manager`** and **`Purchaser`**.
  - Scoped **`Purchaser`** to Purchasing + `INV — Inventory & Cost` (without SMTP/Rules/Transfer clutter) and added 4 clean tabs to `Transfers & Rules`.
  - Added plain-English quick guides to every module and restored the grouped sidebar layout.
- **Excel-Aligned Module Naming** (`f97c008`, `6bf64ec`):
  - Aligned module codes to `PR`, `PO`, `RCV`, `WD`, `OTH` (keeping legacy aliases `PRQ`, `POE`, `GRN`, `ISS`, `STR` working in the quick-jump search bar).
- **Additional Accounts & Branding Removal** (`06d772c`, `9b13728`, `26ac502`):
  - Added `applicant2@triforcegs.com.ph` (`Engr. Maria Santos`) and `applicant3@triforcegs.com.ph` (`Engr. Carlos Reyes`).
  - Removed `Triforce Global Solutions` / `TRIFORCEGS` display branding, keeping **Purchasing & Inventory System**.
  - Fixed PQTO remaining quantity validation and added inline `Validation` column in `NewRequestModal`.

