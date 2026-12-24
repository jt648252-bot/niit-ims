# NIIT IMS — Multi-Device Data on Single Google Drive Location: Detailed Plan
Date: 18 Dec 2026. Status: PLAN ONLY — build after user picks an option.

## 1. Goal
All devices (web app, Android phones/tablets, PCs) enter and see the SAME data, managed from ONE Google Drive location. Add/edit/delete/issue/return on any device appears on all others. Offline entry allowed, syncs when internet returns. Roles/permissions still enforced. No data loss, no duplicates, full backup history.

## 2. Current state (problem)
- Web app: data saved on the web app server — web users already share one copy.
- Android app: data saved inside each phone (localStorage) — every phone has its OWN separate copy. Phone data does not reach web or other phones.
- Backup/Restore file exists (manual export/import) — good for backup, not for daily multi-device work.

## 3. Options

### Option A — Google Drive as the single data location (user's request) ⭐ recommended if Drive is required
One shared Drive folder "NIIT IMS Data" holds the master data files. Every device connects to that folder, downloads latest, works, uploads changes.
- Folder layout:
  - NIIT-IMS-Data/
    - data/ pcs.json, leds.json, stock.json, procurement.json, distribution.json, maintenance.json, locations.json, categories.json, suppliers.json, users.json, settings.json, audit.json
    - backup/ dated snapshots (daily + before every big import), keep 30 days
    - exports/ CSV reports (optional, human-readable copies)
- Each record: unique ID, createdAt/By, updatedAt/By, version number, deleted flag (tombstone so deletes sync instead of reappearing).
- Sync flow per device: sign in to app → connect Google account once → app finds folder by ID → download master files → work offline or online → every save queues change → upload changed file(s) with version check → other devices pull on open / refresh button / auto-check every 60s.
- Conflict rule: if two devices edit the SAME record before syncing, last save wins per record (not whole file), and the losing version is written to audit log + conflict report for admin. Different records never conflict.
- Pros: data in user's own Drive, free (15 GB), easy backup/inspect, works web+Android, no server cost.
- Cons: not instant real-time (seconds–1 minute), Google sign-in needed on each device, Drive API limits fine for this size (hundreds–thousands of records), careful conflict handling required (planned above).
- Security: folder shared only with approved Google accounts (Editor) or app connects via OAuth with drive.file scope (app sees only its own folder). Passwords never stored in Drive files in plain text — hashed. Users/roles file admin-only write.

### Option B — Google Sheets as database
One spreadsheet, one tab per register, app reads/writes rows via Sheets API / Apps Script.
- Pros: human can view/edit data in Sheets, free.
- Cons: slower, row limits and quota, formula/typing accidents can corrupt data, conflict handling weaker, complex records (permissions, audit) awkward. Not recommended as master, good as read-only mirror/report.

### Option C — Free cloud database (Firebase/Supabase) + Drive backup
Real database as master, Drive folder receives automatic daily CSV/JSON backup.
- Pros: true real-time multi-device, best conflict handling, proper user auth.
- Cons: data not mainly in Drive (backup only), another account/service to set up, free tier limits to watch.

### Option D — Web server as master, Android connects to it
Host the web app publicly, Android app talks to same server API, Drive = backup.
- Pros: one code path, real-time.
- Cons: needs public hosting (free tiers exist but can sleep/change), server maintenance, data not in Drive.

## 4. Recommended plan (Option A, with C as upgrade path)
Phase 1 — Drive connection foundation
1. User creates/chooses Google account for NIIT IMS and folder "NIIT IMS Data" (or app creates it on first connect).
2. App Settings → "Google Drive Sync": Connect Google Drive button, folder ID field, connection status, last sync time, Sync Now button, auto-sync toggle (same place as current Backup/Restore).
3. OAuth sign-in per device once; token stored securely on device; disconnect option.

Phase 2 — Data engine
4. Record IDs + updatedAt/version/tombstone on every register (PCs, LEDs, Stock, Procurement, Distribution, Maintenance, Locations, Categories, Suppliers, Users, Settings, Audit).
5. Local copy on each device (works offline) + change queue; upload changed modules only; download check by file modified-time/version.
6. Per-record merge (last-save-wins + conflict log), duplicate guard on Reg No/SKU/Request No.
7. Audit log syncs too (who did what, on which device).

Phase 3 — First migration
8. Choose master copy (web data OR one phone OR fresh start). Upload it to Drive as version 1. Other devices download and replace local copy (with pre-migration backup file saved automatically).
9. Import existing CSV data (291 PCs / 292 LEDs etc.) once into master, verify counts on two devices.

Phase 4 — Roles & safety
10. App roles unchanged (Administrator/Storekeeper/Procurement/Technician/Viewer/Custom); Drive folder sharing limited to trusted accounts; Viewer devices get read-only sync (no upload).
11. Daily automatic snapshot in backup/ + snapshot before Import/Bulk delete; Restore from snapshot in Settings (admin only).
12. Sync status shown in header: Synced ✓ / Syncing… / Offline — N changes waiting / Conflict — tap to view.

Phase 5 — Testing before daily use
13. Two-device test: add PC on phone → appears on web; issue equipment on web → phone shows Issued; edit same record on both offline → conflict logged, no loss; delete on one → gone on other; airplane-mode entry → syncs after reconnect.
14. Count check: Overview totals equal on all devices; audit entries from both devices present.

## 5. What user must do (only these)
- Decide option A/B/C/D.
- Provide the Google account to own the Drive folder and sign in once on each device when app asks (secure Google page, password never shared with app/chat).
- Decide who gets Drive folder access (names/emails) and which copy is the first master.
- Test on two devices and confirm.

## 6. Costs & limits
- Google Drive free 15 GB — IMS data files are KB–few MB; years of backups fine.
- No paid service in Option A. Internet needed only to sync; entry works offline.
- Sync is near-real-time (on open, on save, every ~60s check), not instant push.

## 7. Risks & protections
- Two people edit same record offline → per-record last-save-wins + conflict report, nothing silently lost.
- Someone deletes Drive folder → daily snapshots + local copy on each device can re-upload master.
- Wrong Google account connected → app shows connected email + folder name, admin confirms before first sync; folder ID locked in Settings.
- Phone lost → remove its Drive access, change app passwords; data stays in Drive.


## Protocol V2 security pass (24 Dec 2026)
Shared Sync Key / request key / default admin removed. Per-device tokens, PBKDF2 password proofs, server-derived role/permissions, Administrator-only users/audit with secrets stripped. Current protocol: DRIVE-SYNC-PROTOCOL.md; setup: DRIVE-SYNC-SETUP-GUIDE.md. Earlier key-based sections above are historical.
