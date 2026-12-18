# NIIT IMS — NIIT, NASTP Delta-3 Inventory Management System

Web + Android inventory management: Assets (PCs with two HDDs + LED/LCD displays), Stock Ledger, Procurement, Distribution (Issue/Return wizards + print receipt), Maintenance, Reports, Settings (Users & Roles, Locations, Categories, Suppliers, Alerts & Notifications, Backup/Restore, Audit Log), Overview with Smart Insights.

## Use
- **Web (GitHub Pages):** open the Pages link for this repo. Data saves in the browser on that device, or connect Google Drive Sync (below) to share one master copy across all devices.
- **Android:** APK built from the same app (offline, local data + Drive Sync).

## Google Drive Sync (single master location)
All devices can manage the same data from one Google Drive folder ("NIIT IMS Data") with a Sheets mirror and daily backups. One-time setup: see `DRIVE-SYNC-SETUP-GUIDE.md`. The Apps Script bridge code is in `apps-script/Code.gs` — set your own secret `SYNC_KEY` before deploying; never commit your real key.

## Docs
- `SPEC.md` — full feature/column specification
- `GOOGLE-DRIVE-SYNC-PLAN.md` — multi-device plan
- `DRIVE-SYNC-PROTOCOL.md` — sync protocol
- `DRIVE-SYNC-SETUP-GUIDE.md` — setup steps

## Security note
First login is a default Administrator account — change its password immediately after first sign-in, especially since this repository is public. Keep your Drive Sync Key private.
