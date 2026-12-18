/**
 * NIIT IMS — Google Drive Sync Bridge (Apps Script)
 * Master data lives in ONE Drive folder: "NIIT IMS Data"
 * Sheets mirror: "NIIT IMS Mirror" spreadsheet in the same folder.
 * Backups: backup/ snapshots inside the folder.
 *
 * SETUP: change SYNC_KEY below to your own secret, deploy as Web App
 * (Execute as: Me, Who has access: Anyone), paste the Web App URL + key
 * into NIIT IMS Settings > Google Drive Sync on each device.
 * REQUEST_KEY: limited key built into the app so a newly installed phone
 * can send an account request / check approval before sync is set up.
 * In the DEPLOYED script only, replace PASTE_REQUEST_KEY with the value
 * matching the app build. Never commit the real value to a public repo.
 * The request key cannot pull/push/snapshot data.
 */
var SYNC_KEY = 'CHANGE-THIS-KEY';
var REQUEST_KEY = 'PASTE_REQUEST_KEY';
var FOLDER_NAME = 'NIIT IMS Data';
var FOLDER_ID = ''; // Optional: paste your existing Drive folder ID (from its link .../folders/THIS_ID) to use that exact folder as master. Leave '' to auto-create/find by name.
var MODULES = ['pcs','leds','stock','procurement','distribution','maintenance',
               'locations','categories','suppliers','users','audit'];
var HEADERS = {
  pcs: ['Availability','Reg No','PC Make','PC Model','Processor','Core','Generation','Speed','PC Vendor','Operating system','RAM Type','RAM Capacity','HDD 1 Make','HDD 1 Model','HDD 1 Type','HDD 1 Serial No','HDD 1 Capacity','HDD 2 Make','HDD 2 Model','HDD 2 Type','HDD 2 Serial No','HDD 2 Capacity','Remarks'],
  leds: ['Availability',"LED's Reg No",'Make','Model','Serial No','LCD Vendor','Remarks'],
  stock: ['SKU','Item Name','Category','Unit','Quantity','Reorder Level','Location','Supplier','Unit Cost','Status'],
  procurement: ['Request No','Item / Description','Category','Quantity','Estimated Cost','Supplier','Department','Requested By','Request Date','Required Date','Status'],
  distribution: ['PC Reg No','LCD Reg No','Issued To','Type','Location','Desk No','Issue Date','Return Date','Status'],
  maintenance: ['Asset Reg No','Asset Type','Issue / Fault','Priority','Status','Reported By','Technician','Reported Date','Cost'],
  locations: ['Room / Location','Building','Floor','Capacity','In-charge'],
  categories: ['Name','Description','Status'],
  suppliers: ['Supplier','Contact Person','Email','Phone','City','Status'],
  users: ['Name','Email','Department','Role','Status'],
  audit: ['Date/Time','User','Action','Module','Record','Details']
};
var FIELDS = {
  pcs: ['__avail','regNo','brand','model','processor','core','generation','speed','pcVendor','os','ramType','ram','hddMake','hddModel','hddType','hddSerialNo','storage','hdd2Make','hdd2Model','hdd2Type','hdd2SerialNo','hdd2Capacity','remarks'],
  leds: ['__avail','regNo','brand','model','serialNo','lcdVendor','remarks'],
  stock: ['sku','itemName','category','unit','quantity','reorderLevel','location','supplier','unitCost','status'],
  procurement: ['requestNo','item','category','quantity','estimatedCost','supplier','department','requestedBy','requestDate','requiredDate','status'],
  distribution: ['pcReg','lcdReg','issuedTo','type','location','deskNo','issueDate','returnDate','status'],
  maintenance: ['assetReg','assetType','issue','priority','status','reportedBy','technician','reportedDate','cost'],
  locations: ['name','building','floor','capacity','inCharge'],
  categories: ['name','description','status'],
  suppliers: ['name','contactPerson','email','phone','city','status'],
  users: ['fullName','email','department','role','status'],
  audit: ['time','user','action','module','record','details']
};

function doGet(e) {
  return json_({ ok: true, service: 'NIIT IMS Drive Sync', time: new Date().toISOString() });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var req = JSON.parse(e.postData.contents || '{}');
    if (req.action === 'requestAccount' || req.action === 'verifyLogin') {
      if (!REQUEST_KEY || REQUEST_KEY === 'PASTE_REQUEST_KEY' ||
          !req.requestKey || req.requestKey !== REQUEST_KEY) {
        return json_({ ok: false, error: 'Account requests are not configured on the server' });
      }
      var reqFolder = getFolder_();
      return json_(req.action === 'requestAccount'
        ? requestAccount_(reqFolder, req) : verifyLogin_(reqFolder, req));
    }
    if (!req.key || req.key !== SYNC_KEY) return json_({ ok: false, error: 'Invalid sync key' });
    var folder = getFolder_();
    if (req.action === 'ping') {
      var sheet = getMirror_(folder);
      return json_({ ok: true, folderName: folder.getName(), folderId: folder.getId(),
                     folderUrl: folder.getUrl(), sheetUrl: sheet.getUrl(),
                     serverTime: new Date().toISOString() });
    }
    if (req.action === 'pull') {
      return json_({ ok: true, modules: visibleModules_(folder, req), settings: readSettings_(folder),
                     serverTime: new Date().toISOString() });
    }
    if (req.action === 'push') {
      var conflicts = [];
      var incoming = req.modules || {};
      MODULES.forEach(function (m) {
        if (!incoming[m]) return;
        if (m === 'users' && req.userRole !== 'Administrator') return;
        var master = readModule_(folder, m);
        var merged = merge_(master, incoming[m], m, conflicts);
        writeModule_(folder, m, merged);
      });
      if (req.settings) {
        var cur = readSettings_(folder);
        if (!cur || String(req.settings.updatedAt || '') >= String(cur.updatedAt || '')) {
          writeSettings_(folder, req.settings);
        }
      }
      updateMirror_(folder);
      return json_({ ok: true, modules: visibleModules_(folder, req), settings: readSettings_(folder),
                     conflicts: conflicts, serverTime: new Date().toISOString() });
    }
    if (req.action === 'snapshot') {
      var path = snapshot_(folder);
      return json_({ ok: true, path: path, serverTime: new Date().toISOString() });
    }
    return json_({ ok: false, error: 'Unknown action: ' + req.action });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}


/* ===== Limited account-request actions (REQUEST_KEY only) =====
   A new phone can request access and later check approval. These actions
   never return register data; requestAccount returns ok only and
   verifyLogin returns only that user's own profile (no password hash). */
function cleanStr_(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max || 200);
}
function requestAccount_(folder, req) {
  var u = req.user || {};
  var fullName = cleanStr_(u.fullName, 120);
  var email = cleanStr_(u.email, 160).toLowerCase();
  var department = cleanStr_(u.department, 120);
  var passwordHash = cleanStr_(u.passwordHash || u.passHash, 200);
  if (!fullName || !department || !passwordHash ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Please complete name, valid email, department and password' };
  }
  var allowedRoles = ['Storekeeper', 'Procurement Officer', 'Technician', 'Viewer'];
  var role = allowedRoles.indexOf(u.role) >= 0 ? u.role : 'Viewer'; // Administrator never via request
  var users = readModule_(folder, 'users');
  var duplicate = users.some(function (x) {
    return x && !x.deleted && String(x.email || '').toLowerCase() === email;
  });
  if (duplicate) {
    return { ok: false, error: 'An account with this email already exists or is pending approval. Try signing in.' };
  }
  var pending = users.filter(function (x) { return x && !x.deleted && x.status === 'Pending'; }).length;
  if (pending >= 50) {
    return { ok: false, error: 'Too many pending account requests. Contact the administrator.' };
  }
  var id = cleanStr_(u.id, 80);
  if (!id || users.some(function (x) { return x && x.id === id; })) id = 'usr-' + Utilities.getUuid();
  var now = new Date().toISOString();
  users.push({
    id: id, fullName: fullName, email: email, department: department,
    designation: cleanStr_(u.designation, 120),
    employeeId: cleanStr_(u.employeeId, 80), role: role, status: 'Pending',
    passHash: passwordHash, reason: cleanStr_(u.reason, 1000),
    createdAt: now, createdBy: 'Self (request)', updatedAt: now,
    updatedBy: 'Self (request)', updatedOn: now, version: 1, deleted: false
  });
  writeModule_(folder, 'users', users);
  updateMirrorModule_(folder, 'users');
  return { ok: true };
}
function verifyLogin_(folder, req) {
  var email = cleanStr_(req.email, 160).toLowerCase();
  var passwordHash = cleanStr_(req.passwordHash || req.passHash, 200);
  var generic = { ok: false, error: 'Incorrect email or password' };
  if (!email || !passwordHash) return generic;
  var user = readModule_(folder, 'users').filter(function (x) {
    return x && !x.deleted && String(x.email || '').toLowerCase() === email;
  })[0];
  if (!user || String(user.passHash || '') !== passwordHash) return generic;
  if (user.status === 'Pending') return { ok: true, status: 'Pending' };
  if (user.status !== 'Active') return generic;
  return { ok: true, status: 'Active', user: {
    id: user.id, fullName: user.fullName || '', email: user.email || email,
    department: user.department || '', designation: user.designation || '',
    employeeId: user.employeeId || '', role: user.role || 'Viewer', status: 'Active'
  } };
}

/** Daily backup trigger target: run setupDailyBackup() once in the editor. */
function dailyBackup() { snapshot_(getFolder_()); }
function setupDailyBackup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyBackup') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyBackup').timeBased().everyDays(1).atHour(2).create();
}

function merge_(master, incoming, module, conflicts) {
  var byId = {};
  master.forEach(function (r) { if (r && r.id) byId[r.id] = r; });
  incoming.forEach(function (r) {
    if (!r || !r.id) return;
    var cur = byId[r.id];
    if (!cur) { byId[r.id] = r; return; }
    var a = String(cur.updatedAt || ''), b = String(r.updatedAt || '');
    if (b > a || (b === a && Number(r.version || 0) > Number(cur.version || 0))) {
      if (JSON.stringify(cur) !== JSON.stringify(r) && a && b && a !== b) {
        conflicts.push({ module: module, id: r.id, keptUpdatedAt: b, droppedUpdatedAt: a });
      }
      byId[r.id] = r;
    } else if (a > b && JSON.stringify(cur) !== JSON.stringify(r)) {
      conflicts.push({ module: module, id: r.id, keptUpdatedAt: a, droppedUpdatedAt: b });
    }
  });
  return Object.keys(byId).map(function (k) { return byId[k]; });
}

function getFolder_() {
  var folder;
  if (FOLDER_ID) {
    folder = DriveApp.getFolderById(FOLDER_ID);
  } else {
    var it = DriveApp.getFoldersByName(FOLDER_NAME);
    folder = it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
  }
  ensureSub_(folder, 'data'); ensureSub_(folder, 'backup'); ensureSub_(folder, 'exports');
  return folder;
}
function ensureSub_(folder, name) {
  var it = folder.getFoldersByName(name);
  return it.hasNext() ? it.next() : folder.createFolder(name);
}
function dataFolder_(folder) { return ensureSub_(folder, 'data'); }

function readModule_(folder, m) {
  var it = dataFolder_(folder).getFilesByName(m + '.json');
  if (!it.hasNext()) return [];
  try { return JSON.parse(it.next().getBlob().getDataAsString() || '[]'); } catch (e) { return []; }
}
function writeModule_(folder, m, records) {
  var df = dataFolder_(folder);
  var it = df.getFilesByName(m + '.json');
  var text = JSON.stringify(records);
  if (it.hasNext()) it.next().setContent(text); else df.createFile(m + '.json', text, 'application/json');
}
// User accounts carry password hashes: only an Administrator sync may
// receive or write the users module. Other roles sync registers only.
function visibleModules_(folder, req) {
  var out = readAll_(folder);
  if (!req || req.userRole !== 'Administrator') delete out.users;
  return out;
}
function readAll_(folder) {
  var out = {};
  MODULES.forEach(function (m) { out[m] = readModule_(folder, m); });
  return out;
}
function readSettings_(folder) {
  var it = dataFolder_(folder).getFilesByName('settings.json');
  if (!it.hasNext()) return null;
  try { return JSON.parse(it.next().getBlob().getDataAsString() || 'null'); } catch (e) { return null; }
}
function writeSettings_(folder, settings) {
  var df = dataFolder_(folder);
  var it = df.getFilesByName('settings.json');
  var text = JSON.stringify(settings);
  if (it.hasNext()) it.next().setContent(text); else df.createFile('settings.json', text, 'application/json');
}

function getMirror_(folder) {
  var it = folder.getFilesByName('NIIT IMS Mirror');
  if (it.hasNext()) return SpreadsheetApp.open(it.next());
  var ss = SpreadsheetApp.create('NIIT IMS Mirror');
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  return ss;
}
function updateMirrorModule_(folder, m) {
  var ss = getMirror_(folder);
  var name = m.charAt(0).toUpperCase() + m.slice(1);
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var records = readModule_(folder, m).filter(function (r) { return !r.deleted; });
  var rows = [HEADERS[m]];
  records.forEach(function (r) {
    rows.push(FIELDS[m].map(function (f) { return r[f] == null ? '' : String(r[f]); }));
  });
  sh.clearContents();
  sh.getRange(1, 1, rows.length, HEADERS[m].length).setValues(rows);
  sh.setFrozenRows(1);
  return ss;
}
function updateMirror_(folder) {
  var ss = null;
  MODULES.forEach(function (m) { ss = updateMirrorModule_(folder, m); });
  var first = ss.getSheets()[0];
  if (first && first.getName() === 'Sheet1' && ss.getSheets().length > 1) ss.deleteSheet(first);
}

function snapshot_(folder) {
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd-HHmm');
  var dest = ensureSub_(ensureSub_(folder, 'backup'), stamp);
  var files = dataFolder_(folder).getFiles();
  while (files.hasNext()) { var f = files.next(); f.makeCopy(f.getName(), dest); }
  return 'backup/' + stamp;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
