# NIIT IMS — Google Drive Sync Setup (Protocol V2, one time, ~5 minutes)
Master data: one Google Drive folder "NIIT IMS Data" + Sheets mirror + daily backups.
You do this once in the Google account that will own the data. There is no sync key to set, paste, or share.

1. Open https://script.google.com → New project. Name it "NIIT IMS Drive Sync".
2. Delete the sample code. In NIIT IMS: Settings → Google Drive Sync → "Copy Apps Script code". Paste it in the editor.
3. Optional: to use your existing Drive folder as master, set `FOLDER_ID` in the deployed code to the ID from your folder link after `/folders/`. Leave it `''` to auto-create/find the "NIIT IMS Data" folder. Never commit a real folder ID to a public repo.
4. Click Deploy → New deployment → type: Web app. Execute as: Me. Who has access: Anyone. Deploy. Approve the Google permission screen (it asks to access your Drive/Sheets — this is your own script).
5. Optional daily backup: in the editor select function `setupDailyBackup` → Run once, approve.
6. In NIIT IMS (web or Android): sign in online with an approved account. This device connects automatically with its own secure token — nothing to paste. Settings → Google Drive Sync shows the account status; tap Connect & Test / Sync Now to confirm.
7. Turn Auto-sync ON on each device. Header pill shows Synced ✓ / Offline changes waiting.

Accounts
- New phone: "Request account" sends the request to the Drive master; the administrator approves in Overview (Smart Insights → Pending account requests) or Settings → Users & Roles. After approval the user signs in online and syncs — no key needed from the administrator.
- First-ever setup with an empty master: the app shows "Create Administrator". Once any account exists, setup is disabled on the server.
- Password change/reset needs internet. Resetting a user's password signs out that user's devices; they sign in again with the new password.
- Revoke a device: Disconnect in Settings → Google Drive Sync on that device, reset the user's password, or set the account Inactive.

Notes
- Drive folder appears in your Drive: NIIT IMS Data/data (master JSON), backup/ (snapshots), NIIT IMS Mirror (Sheets, read-only viewing).
- App works offline; changes sync when internet returns. Same record edited on two devices: latest save wins and the conflict is logged.
- Viewer role devices only download, never upload.
- Upgrading from the old key-based version: redeploy the new Apps Script code as a new version of the same Web App (same /exec URL), install the new app, and sign in online once. Old app versions will stop syncing after the redeploy; local data is safe and syncs after sign-in on the new version.
