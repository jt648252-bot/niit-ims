# NIIT IMS — NIIT, NASTP Delta-3 Inventory Management System

Web + Android inventory management: Assets (PCs with two HDDs + LED/LCD displays), Stock Ledger, Procurement, Distribution (Issue/Return wizards + print receipt), Maintenance, Reports, Settings (Users & Roles, Locations, Categories, Suppliers, Alerts & Notifications, Backup/Restore, Audit Log), Overview with Smart Insights.

## Use
- **Web (GitHub Pages):** open the Pages link for this repo. Data saves in the browser on that device, or connect Google Drive Sync (below) to share one master copy across all devices.
- **Android:** APK built from the same app (offline, local data + Drive Sync).

## Google Drive Sync (single master location)
All devices can manage the same data from one Google Drive folder ("NIIT IMS Data") with a Sheets mirror and daily backups. One-time setup: see `DRIVE-SYNC-SETUP-GUIDE.md`. The Apps Script bridge code is in `apps-script/Code.gs`. Protocol V2: no sync key — approved users sign in and each device gets its own secure token automatically. See `DRIVE-SYNC-PROTOCOL.md`.

## Docs
- `SPEC.md` — full feature/column specification
- `GOOGLE-DRIVE-SYNC-PLAN.md` — multi-device plan
- `DRIVE-SYNC-PROTOCOL.md` — sync protocol
- `DRIVE-SYNC-SETUP-GUIDE.md` — setup steps

## Security note
There is no default account or password. Sign in with an approved account, request an account, or create the first Administrator when the master is empty. Never commit real folder IDs, tokens, or passwords to this public repository.
