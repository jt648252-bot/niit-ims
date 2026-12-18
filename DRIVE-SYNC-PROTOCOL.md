# NIIT IMS Drive Sync Protocol (combined build, 18 Dec 2026)
Master: ONE Google Drive folder "NIIT IMS Data" in user's Google account, accessed via a Google Apps Script Web App deployed by the user (script code provided in app Settings + setup guide). Sheets mirror = spreadsheet "NIIT IMS Mirror" in same folder, read-only tabs per register, refreshed on sync. Backups = backup/ snapshots in Drive folder (daily via script trigger + before import/bulk delete from app request).

## Why Apps Script bridge
Drive API OAuth needs a Google Cloud project + per-device sign-in + authorized origins; Apps Script runs as the folder owner, devices connect with Web App URL + secret Sync Key. No passwords in app. Admin can revoke by redeploying/changing key.

## API (POST JSON to Web App URL; Apps Script doPost, also doGet ?action=ping)
Request: {key, action, deviceId, deviceName, userEmail, modules?: {pcs:[records], leds:[], stock:[], procurement:[], distribution:[], maintenance:[], locations:[], categories:[], suppliers:[], users:[], settings:{}, audit:[]}, since?: iso}
Actions:
- ping -> {ok:true, folderName, folderId, sheetUrl, serverTime}
- pull -> {ok:true, modules:{...all master records incl tombstones}, serverTime, version}
- push -> merge per record by id: higher updatedAt wins (tie: higher version), tombstones (deleted:true) retained; returns {ok:true, modules:{merged master}, conflicts:[{module,id,keptUpdatedAt,droppedUpdatedAt}], serverTime}
- snapshot -> copies data files to backup/YYYY-MM-DD-HHmm/ returns {ok:true, path}
Script stores each module as data/<module>.json in Drive folder; updates Sheets mirror tabs after push/pull (headers = current table columns incl two-HDD PC columns and LED columns); LockService around writes; validates key; audit entries appended/merged by id.

## Record sync fields (every register record)
id (stable unique), createdAt, createdBy, updatedAt, updatedBy, version (int, +1 each edit), deleted (bool tombstone; deletes set deleted:true instead of removing when sync configured; local lists hide tombstones). Users: password stored only as hash in sync payload. Settings: single object with updatedAt/version.

## App behaviour (web + Android identical)
Settings → Google Drive Sync section: setup guide steps, copy Apps Script code button (web) / view code, Web App URL field, Sync Key field, Device name field, Connect & Test, Sync Now, Auto-sync toggle (on save + every 60s check + on open), Disconnect, status (Not connected / Synced ✓ time / Syncing… / Offline — N changes waiting / Error), folder + Sheets mirror links after connect, Snapshot Now button, conflict log view (last conflicts).
Header sync status pill. Offline: changes queue locally (dirty flag), sync when online. First connect: choice Upload this device as master / Download Drive master (replace local, auto local backup first) / Merge both (per-record merge) — default Merge. Viewer role: pull only, no push. Duplicate guard Reg No/SKU on merge -> conflict log.
Until user pastes URL+key, app works exactly as now (local/server data), sync shows Not connected with setup steps. Never claim connected/synced without successful ping/push response.
