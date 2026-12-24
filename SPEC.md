# NIIT, NASTP Delta-3 IMS — rebuild spec (inspected 18 Dec 2026)
Source: https://niitims.at246017.chatgpt.site/ (Administrator view, read-only inspection, no records changed)
User orders: detailed app, ALL options, modern design + transition effects, web + Android, minimization SUGGEST ONLY (user approves removals).

## Shell
- Navy sidebar (collapsible to icon rail), top bar: org title, screen title, Secure session pill, avatar menu (name, role, Change password, Sign out)
- Nav (9): Overview, Assets, Stock Ledger, Procurement, Distribution, Maintenance, AI Insights, Reports, Settings
- Breadcrumb Overview / Screen, eyebrow + description per screen
- Public: Sign in (work email, password+Show) / Request account (full name, email, department, designation, employee ID optional, requested role [Admin disabled], password 8+, reason) -> Pending -> admin approval
- Roles: Administrator, Storekeeper, Procurement Officer, Technician, Viewer, Custom

## Common register pattern
Count line, Bulk Upload, Bulk Update, Export, Manual Entry (Distribution + Return Equipment), search, select-all + bulk bar, row Details/Edit/Delete (Distribution: Print receipt/Edit/Delete; Users: Reset password/Edit/Delete), pagination 10/25/50/100 default 25, empty state, Add/Edit modal, Details modal (all fields + Id, Updated by/on), status pills.

## Overview
Quick actions: Add asset, Add stock, Issue equipment, Log maintenance. KPI cards: Total PCs, Total LED/Displays, Available PCs, Available LED, Issued Equipment, Stock Ledger Items, Low Stock Alerts, Open Maintenance, Procurement Requests. Charts/panels: availability donut, distribution summary, low-stock, recent activity.

## Assets
Tabs PCs / LED-Displays. Search only.
PC cols (corrected by user paste 18 Dec 2026, exact order, checkbox first, all data columns sortable ▲/▼, default Reg No ascending): Availability(pill), Reg No(link), PC Make, PC Model, Processor, Core, Generation, Speed, PC Vendor, Operating system, RAM Type, RAM Capacity, HDD 1 Make, HDD 1 Model, HDD 1 Type, HDD 1 Serial No, HDD 1 Capacity, HDD 2 Make, HDD 2 Model, HDD 2 Type, HDD 2 Serial No, HDD 2 Capacity, Remarks, Actions (two HDDs per PC, user 18 Dec 2026; HDD 2 optional, blank = —)
PC form: Reg No, PC Make, PC Model, Serial No, Processor, Core, Generation, Speed, PC Vendor, Operating system, RAM Type, RAM Capacity, HDD 1 section (Make, Model, Type, Serial No, Capacity), HDD 2 (optional) section (Make, Model, Type, Serial No, Capacity), MAC, Location/Room, Class, Desk No, Assigned To, Purchase Date, Warranty Expiry, Status(Active,Available,Issued,Maintenance,Retired,Disposed), Remarks. Old keys brand/model/ram/storage preserved under new labels; existing single-HDD data (hddMake/hddModel/hddType/hddSerialNo/storage) is HDD 1, HDD 2 uses hdd2Make/hdd2Model/hdd2Type/hdd2SerialNo/hdd2Capacity. PC search/details/import template/export/report use two-HDD names (report omits Actions); old CSV headers Brand/Model/RAM/Storage and single-HDD headers incl. 'HHD Serial No' still accepted on import, mapping to HDD 1.
LED/LCD cols (corrected by user 18 Dec 2026, exact order, checkbox first, all data columns sortable ▲/▼, default LED's Reg No ascending): Availability(pill), LED's Reg No(link), Make, Model, Serial No, LCD Vendor, Remarks, Actions
LED form: LED's Reg No, Make, Model, Serial No, LCD Vendor, Size, Location/Room, Class, Desk No, Assigned To, Purchase Date, Warranty Expiry, Status, Remarks. Old key brand preserved as Make; LED search/import/export/report use new names.

## Stock Ledger
Form: SKU, Item Name, Category, Unit, Quantity, Reorder Level, Location/Room, Supplier, Unit Cost, Status(In Stock,Low Stock,Out of Stock), Remarks

## Procurement
Form: Request No, Item/Description, Category, Quantity, Estimated Cost, Supplier, Department, Requested By, Request Date, Required Date, Status(Draft,Pending,Approved,Rejected,Ordered,Received), Remarks

## Distribution
Mismatches only checkbox. Cols: PC Reg, LCD Reg, Mismatch pill, Issued To, Type, Location, Desk, Issue Date, Return Date, Status, Actions
Edit: Asset pair (PC/LCD searchable), Recipient (Issued To, Type User/Lab/Classroom/Office/Department/Other, Location, Desk), Dates&return (Issue, Return, Status Issued/Returned/Overdue/Lost, Condition, Remarks)
Issue wizard 3 steps: Equipment (PC+LED searchable, issued warning + release-reissue confirm, mismatch warning) -> Recipient (Issued To*, Type*, Location*, transfer remarks, optional Desk/Issue/Expected Return/Condition/Remarks) -> Confirm summary
Return wizard 3 steps: Allocation list -> Return Date, Condition, Received By, Remarks -> Confirm
Print receipt modal: org header, details, Issued By/Received By signature lines, Print/Close

## Maintenance
Form: Asset Reg No, Asset Type, Issue/Fault, Priority(Low,Medium,High,Critical), Status(Open,In Progress,Completed,Cancelled), Reported By, Assigned Technician, Reported Date, Completed Date, Cost, Remarks

## AI Insights
Insight cards, Ask box + Analyse, preset chips (mismatch, low-stock, availability), results panel

## Reports
Filters: Report Type(PCs,LED,Stock,Procurement,Distribution,Maintenance), Status, Location/Room, Date From/To, Search; Clear, Export CSV, Print/PDF; full results table, no pagination

## Settings (9)
1 Business Profile: Org Name, Campus/Site, Address, Contact Email/Phone, Currency, Date Format, Time Zone, Save
2 Locations/Rooms register: Room Name, Building, Floor, Capacity, In-charge, Remarks
3 Users & Roles register: Name, Email, Role, Status; Add/Edit: Full Name, Email, Department, Designation, Employee ID, Status(Active,Inactive,Pending), Temporary Password, Module permissions matrix View/Create/Edit/Delete x Assets,Stock,Procurement,Distribution,Maintenance,Reports,Settings; Reset password
4 Asset Categories: Name, Description, Status, Remarks
5 Suppliers: Name, Contact Person, Email, Phone, City, Address, Status, Remarks
6 Alert Thresholds: low-stock, warranty days, overdue days, maintenance days + toggles, Save
7 Notifications: toggles (low stock, overdue, maintenance, account requests, backup), email, Save
8 Google Drive Backup: connection status, last result, last backup, folder ID, Connect, Save folder, Refresh
9 Audit Log: Date/Time, User, Action, Module, Record, Details; search, filters, Export

## Known quirks in original (fix in rebuild)
Overview stock counts disagree with empty Stock register; search persists unapplied; empty registers hide headers; issue dropdowns list all equipment not only available.
Live data at inspection: PCs 291, LED 292, Issued 213, mismatches 166/213, users 7. Do NOT copy live records unless user asks/imports.

## Google Drive Sync (combined, Android v1.3 / versionCode 4, 18 Dec 2026)
Per DRIVE-SYNC-PROTOCOL.md + DRIVE-SYNC-SETUP-GUIDE.md. Master = one Drive folder "NIIT IMS Data" via user-deployed Apps Script Web App (exact apps-script/Code.gs embedded in Settings → Google Drive Sync with Copy button: clipboard, AndroidSave Code.gs fallback; setup steps in-app). Sheets mirror "NIIT IMS Mirror" + backup/ snapshots handled by script; app Snapshot Now + auto snapshot request before import/bulk delete (throttled 10 min).
Settings → Google Drive Sync (Protocol V2): account sync status (signed-in user, per-device token connected/not), Device name, Connect & Test (ping), Sync Now (push+pull per-record merge; Viewer pull-only), Auto-sync toggle (on save debounced + 60s interval + on open, online only), Disconnect/revoke this device, Snapshot Now (Administrator only), status/last sync/folder+Sheets links, conflict log (last 50), setup steps + Copy Apps Script code. Header sync pill (Not connected / Syncing… / Synced ✓ time / Offline — N waiting / Error / Security upgraded — sign in again online). Never claims synced without successful ping/push/pull response.
Record sync fields on all registers (pcs, leds, stock, procurement, distribution, maintenance, locations, categories, suppliers, users, audit): id, createdAt, createdBy, updatedAt (monotonic), updatedBy, version (+1/edit), deleted tombstone. Existing local data migrated on load (ids/timestamps assigned). Deletes tombstone; lists/counts/reports/search hide tombstones. Settings payload = profile+alerts with updatedAt/version (Administrator push only). Passwords: PBKDF2-HMAC-SHA256 proof (210k iterations, per-user salt), server stores SHA256 of proof; per-device sync tokens (90-day, hash-only server-side) derive role/permissions; users/audit Administrator-only with secrets stripped; backup export strips token + password verifiers. POST text/plain JSON (no CORS preflight), redirects followed, 45s timeout. Duplicate Reg No/SKU/Request No/email after merge -> conflict log. Android: INTERNET + ACCESS_NETWORK_STATE permissions; native AndroidSync HTTP bridge + AndroidCrypto PBKDF2 bridge; http(s) links open in browser.
Verified: jsdom smoke 30/30 with mocked Apps Script fetch (migration, sign-in/KPI, exact PC two-HDD + LED headers, ping, first-connect merge/download/upload, push merge, conflict newer-wins + log, tombstone hide+push, offline queue + reconnect, snapshot, copy code exact, viewer pull-only, issue wizard, auto toggle, disconnect, zero JS errors). APK apksigner OK same cert, badging v1.3/code4, embedded index.html md5 matches source. LIVE Drive test pending user's deployed Apps Script URL + key; phone test pending.
