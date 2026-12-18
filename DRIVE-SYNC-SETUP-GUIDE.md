# NIIT IMS — Google Drive Sync Setup (one time, ~5 minutes)
Master data: one Google Drive folder "NIIT IMS Data" + Sheets mirror + daily backups.
You do this once in the Google account that will own the data. No password is shared with the app.

1. Open https://script.google.com → New project. Name it "NIIT IMS Drive Sync".
2. Delete the sample code. In NIIT IMS: Settings → Google Drive Sync → "Copy Apps Script code". Paste it in the editor.
3. In the code, change SYNC_KEY = 'CHANGE-THIS-KEY' to your own secret key (e.g. a long random word+numbers). Remember it — every device needs the same key. Optional: to use your existing Drive folder as master, set FOLDER_ID = 'the ID from your folder link after /folders/'.
4. Click Deploy → New deployment → type: Web app. Execute as: Me. Who has access: Anyone. Deploy. Approve the Google permission screen (it asks to access your Drive/Sheets — this is your own script).
5. Copy the Web app URL (ends with /exec).
6. Optional daily backup: in the editor, select function setupDailyBackup → Run once, approve.
7. In NIIT IMS (web or Android): Settings → Google Drive Sync → paste Web App URL + Sync Key, set Device name, tap Connect & Test. You should see folder "NIIT IMS Data" and the Sheets mirror link.
8. First device with real data: choose "Upload this device as master" (or Merge). Every other device: paste same URL + key, Connect, choose "Download Drive master" or Merge.
9. Turn Auto-sync ON on each device. Header pill shows Synced ✓ / Offline changes waiting.

Notes
- Anyone with URL + key can sync — keep the key private; change it in the script and redeploy to revoke devices.
- Drive folder appears in your Drive: NIIT IMS Data/data (master JSON), backup/ (snapshots), NIIT IMS Mirror (Sheets, read-only viewing).
- App works offline; changes sync when internet returns. Same record edited on two devices: latest save wins, conflict shown in Settings → Google Drive Sync.
- Viewer role devices only download, never upload.

Account requests from new phones (v1.3.8)
- The app contains the deployed Web App URL and a limited REQUEST_KEY, so "Request account" on a newly installed phone sends the request to the Drive master even before sync setup; the administrator sees it after sync (auto-sync on app open) in Overview + Settings → Users & Roles, and approving there syncs back.
- In the DEPLOYED Apps Script only, set REQUEST_KEY to the value matching the app build (administrator keeps it; the repo/embedded code keeps the PASTE_REQUEST_KEY placeholder — never commit the real value publicly). Redeploy a new version after changing it.
- After approval, the user signs in on their phone with email + password (checked with the server); they still need the Sync Key from the administrator (Settings → Google Drive Sync) to load inventory data. The request key alone cannot download or change data.
