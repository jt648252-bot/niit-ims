/**
 * NIIT IMS — Google Drive Sync Bridge (Apps Script) — Protocol V2
 * Master data lives in ONE Drive folder: "NIIT IMS Data"
 * Sheets mirror: "NIIT IMS Mirror" spreadsheet in the same folder.
 * Backups: backup/ snapshots inside the folder.
 *
 * SECURITY MODEL (V2):
 * - No shared Sync Key and no request key. Nothing secret is built into
 *   the app or shared between users.
 * - Passwords never reach the server as a reusable hash. The client
 *   derives a PBKDF2-HMAC-SHA256 proof (210000 iterations, per-user salt)
 *   and the server stores only SHA256('niit-v2$' + proof).
 * - Sign-in returns a random per-device sync token (90-day expiry).
 *   Only SHA256(token) is stored in the master. Every ping/pull/push/
 *   snapshot derives the user, role and permissions from that token —
 *   client-sent role/key fields are ignored.
 * - Users/audit modules are Administrator-only and password/token
 *   fields are stripped from every response.
 *
 * SETUP: optionally set FOLDER_ID to an existing Drive folder ID (from
 * its link .../folders/THIS_ID) in the DEPLOYED script only, deploy as
 * Web App (Execute as: Me, Who has access: Anyone). Devices sign in
 * with their approved account — no key to paste or share.
 */
var FOLDER_NAME = 'NIIT IMS Data';
var FOLDER_ID = ''; // Optional: existing Drive folder ID; '' = auto-create/find by name.
var MODULES = ['pcs','leds','stock','procurement','distribution','maintenance',
               'locations','categories','suppliers','users','audit'];
var REGISTER_MODULES = ['pcs','leds','stock','procurement','distribution','maintenance',
                        'locations','categories','suppliers'];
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
var MODULE_PERM = { pcs:'assets', leds:'assets', stock:'stock',
  procurement:'procurement', distribution:'distribution',
  maintenance:'maintenance', locations:'settings', categories:'settings',
  suppliers:'settings', users:'settings' };
var SECRET_FIELDS = ['passHash','passSalt','passIter','syncTokens',
  'localPassSalt','localPassHash','localPassIter','password','pass',
  'plainPassword','passwordHash','passwordProof','newPasswordSalt',
  'newPasswordIter','newPasswordProof'];
var TOKEN_DAYS = 90;
var MAX_TOKENS = 10;

function doGet(e) {
  return json_({ ok: true, service: 'NIIT IMS Drive Sync', protocol: 2,
                 time: new Date().toISOString() });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var folder = getFolder_();
    switch (req.action) {
      case 'setupStatus': return json_(setupStatus_(folder));
      case 'userDirectory': return json_(userDirectory_(folder, req));
      case 'setupAdmin': return json_(setupAdmin_(folder, req));
      case 'requestAccount': return json_(requestAccount_(folder, req));
      case 'requestPasswordReset': return json_(requestPasswordReset_(folder, req));
      case 'loginSalt': return json_(loginSalt_(folder, req));
      case 'verifyLogin': return json_(verifyLogin_(folder, req));
      case 'ping': case 'pull': case 'push': case 'snapshot':
      case 'changePassword': case 'revokeSync':
        return json_(authedAction_(folder, req));
      default:
        return json_({ ok: false, error: 'Unknown action: ' + req.action });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/* ================= helpers ================= */
function cleanStr_(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max || 200);
}
function sha256Hex_(s) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    String(s), Utilities.Charset.UTF_8);
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    out += (b < 16 ? '0' : '') + b.toString(16);
  }
  return out;
}
function constEq_(a, b) {
  a = String(a || ''); b = String(b || '');
  var diff = a.length ^ b.length;
  var n = Math.max(a.length, b.length);
  for (var i = 0; i < n; i++) {
    diff |= (a.charCodeAt(i % Math.max(a.length, 1)) || 0) ^
            (b.charCodeAt(i % Math.max(b.length, 1)) || 0);
  }
  return diff === 0 && a.length > 0;
}
function legacyHash_(p) { // old djb2 — migration check only, never stored anew
  var h = 5381, s = 'niit$' + String(p || '');
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return 'h' + h.toString(36);
}
function validProofFields_(salt, iter, proof) {
  salt = String(salt || ''); proof = String(proof || '');
  iter = Number(iter);
  return /^[A-Za-z0-9+/=_-]{16,96}$/.test(salt) &&
         /^[A-Za-z0-9+/=_-]{32,128}$/.test(proof) &&
         iter >= 10000 && iter <= 2000000;
}
function proofHash_(proof) { return sha256Hex_('niit-v2$' + String(proof || '')); }
function isLegacyUser_(u) { return !!(u && u.passHash && !u.passSalt); }
function findUserByEmail_(users, email) {
  email = cleanStr_(email, 160).toLowerCase();
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (u && !u.deleted && String(u.email || '').toLowerCase() === email) return u;
  }
  return null;
}
function stripSecrets_(rec) {
  var o = {};
  Object.keys(rec || {}).forEach(function (k) {
    if (SECRET_FIELDS.indexOf(k) < 0) o[k] = rec[k];
  });
  return o;
}
function publicUser_(u) {
  var o = stripSecrets_(u);
  return {
    id: o.id, fullName: o.fullName || '', email: o.email || '',
    department: o.department || '', designation: o.designation || '',
    employeeId: o.employeeId || '', role: o.role || 'Viewer',
    status: o.status || 'Pending', permissions: o.permissions || null,
    reason: o.reason || '', createdAt: o.createdAt || '',
    updatedAt: o.updatedAt || '', version: o.version || 1
  };
}
function rolePerms_(role) {
  function p(spec) {
    var mods = ['assets','stock','procurement','distribution','maintenance','reports','settings'];
    var out = {};
    mods.forEach(function (m) {
      var s = spec[m] || '';
      out[m] = { view: s.indexOf('v') >= 0, create: s.indexOf('c') >= 0,
                 edit: s.indexOf('e') >= 0, del: s.indexOf('d') >= 0 };
    });
    return out;
  }
  var presets = {
    'Administrator': p({assets:'vced',stock:'vced',procurement:'vced',distribution:'vced',maintenance:'vced',reports:'vced',settings:'vced'}),
    'Storekeeper': p({assets:'vce',stock:'vced',procurement:'v',distribution:'vce',maintenance:'v',reports:'v'}),
    'Procurement Officer': p({assets:'v',stock:'v',procurement:'vced',distribution:'v',reports:'v'}),
    'Technician': p({assets:'v',stock:'v',distribution:'v',maintenance:'vce',reports:'v'}),
    'Viewer': p({assets:'v',stock:'v',procurement:'v',distribution:'v',maintenance:'v',reports:'v'})
  };
  return presets[role] || null;
}
function userPerms_(user) {
  if (!user) return {};
  if (user.role === 'Administrator') return rolePerms_('Administrator');
  if (user.role === 'Custom' && user.permissions) return user.permissions;
  return rolePerms_(user.role) || rolePerms_('Viewer');
}
function can_(user, module, act) {
  if (!user || user.status !== 'Active' || user.deleted) return false;
  if (user.role === 'Administrator') return true;
  var perms = userPerms_(user);
  var permMod = MODULE_PERM[module] || module;
  return !!(perms[permMod] && perms[permMod][act]);
}

/* Rate limiting via script cache: {count, resetAt} per bucket+email. */
function rateState_(bucket, email) {
  var cache = CacheService.getScriptCache();
  var key = 'rl_' + bucket + '_' + sha256Hex_(String(email || '').toLowerCase()).slice(0, 32);
  var raw = cache.get(key);
  var st = null;
  try { st = raw ? JSON.parse(raw) : null; } catch (e) { st = null; }
  if (!st || !st.resetAt || Date.now() > st.resetAt) st = { count: 0, resetAt: 0 };
  return { cache: cache, key: key, st: st };
}
function rateHit_(bucket, email, limit, windowSec) {
  var r = rateState_(bucket, email);
  var now = Date.now();
  if (!r.st.resetAt || now > r.st.resetAt) r.st = { count: 0, resetAt: now + windowSec * 1000 };
  r.st.count++;
  r.cache.put(r.key, JSON.stringify(r.st), windowSec);
  return r.st.count <= limit;
}
function rateExceeded_(bucket, email, limit) {
  return rateState_(bucket, email).st.count >= limit;
}
function rateRecordFailure_(bucket, email, windowSec) {
  var r = rateState_(bucket, email);
  var now = Date.now();
  if (!r.st.resetAt || now > r.st.resetAt) r.st = { count: 0, resetAt: now + windowSec * 1000 };
  r.st.count++;
  r.cache.put(r.key, JSON.stringify(r.st), windowSec);
}
function rateClear_(bucket, email) {
  var r = rateState_(bucket, email);
  try { r.cache.remove(r.key); } catch (e) {}
}

/* ================= tokens ================= */
function issueToken_(user, deviceName) {
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  var now = new Date();
  var expires = new Date(now.getTime() + TOKEN_DAYS * 864e5);
  var tokens = (user.syncTokens || []).filter(function (t) {
    return t && t.tokenHash && new Date(t.expiresAt).getTime() > now.getTime();
  });
  tokens.push({
    tokenHash: sha256Hex_(token),
    deviceName: cleanStr_(deviceName, 120) || 'Device',
    createdAt: now.toISOString(), lastUsedAt: now.toISOString(),
    expiresAt: expires.toISOString()
  });
  tokens.sort(function (a, b) {
    return String(a.createdAt).localeCompare(String(b.createdAt));
  });
  while (tokens.length > MAX_TOKENS) tokens.shift();
  user.syncTokens = tokens;
  return { syncToken: token, tokenExpiresAt: expires.toISOString() };
}
function authenticate_(folder, req) {
  var token = cleanStr_(req && req.syncToken, 300);
  if (!token) return null;
  var hash = sha256Hex_(token);
  var users = readModule_(folder, 'users');
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (!u || u.deleted || u.status !== 'Active') continue;
    var tokens = u.syncTokens || [];
    for (var j = 0; j < tokens.length; j++) {
      var t = tokens[j];
      if (t && constEq_(t.tokenHash, hash)) {
        if (new Date(t.expiresAt).getTime() <= Date.now()) return null;
        var live = tokens.filter(function (x) {
          return x && new Date(x.expiresAt).getTime() > Date.now();
        });
        var stale = !t.lastUsedAt ||
          Date.now() - new Date(t.lastUsedAt).getTime() > 3600000;
        if (stale || live.length !== tokens.length) {
          t.lastUsedAt = new Date().toISOString();
          u.syncTokens = live;
          writeModule_(folder, 'users', users);
        }
        return u;
      }
    }
  }
  return null;
}

/* ================= public auth actions ================= */
function setupStatus_(folder) {
  var users = readModule_(folder, 'users').filter(function (u) {
    return u && !u.deleted;
  });
  return { ok: true, hasUsers: users.length > 0 };
}
function userDirectory_(folder, req) {
  if (!rateHit_('directory', 'all', 60, 900)) return { ok: false, error: 'Too many requests. Try again later.' };
  var users = readModule_(folder, 'users').filter(function (u) {
    return u && !u.deleted && u.status === 'Active';
  }).map(function (u) {
    return { fullName: u.fullName || '', email: u.email || '', role: u.role || 'Viewer', hasPassword: !!(u.passHash || u.passwordHash) };
  });
  users.sort(function (a, b) { return String(a.fullName).localeCompare(String(b.fullName)); });
  return { ok: true, users: users };
}
function setupAdmin_(folder, req) {
  var users = readModule_(folder, 'users');
  var live = users.filter(function (u) { return u && !u.deleted; });
  if (live.length) return { ok: false, error: 'Setup is already complete. Sign in or request an account.' };
  var u = req.user || {};
  var fullName = cleanStr_(u.fullName, 120);
  var email = cleanStr_(u.email, 160).toLowerCase();
  var department = cleanStr_(u.department, 120);
  if (!fullName || !department || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !validProofFields_(u.passwordSalt, u.passwordIter, u.passwordProof)) {
    return { ok: false, error: 'Please complete name, valid email, department and password' };
  }
  var now = new Date().toISOString();
  var admin = {
    id: cleanStr_(u.id, 80) || ('usr-' + Utilities.getUuid()),
    fullName: fullName, email: email, department: department,
    designation: cleanStr_(u.designation, 120) || 'System Administrator',
    employeeId: cleanStr_(u.employeeId, 80),
    role: 'Administrator', status: 'Active',
    passSalt: String(u.passwordSalt), passIter: Number(u.passwordIter),
    passHash: proofHash_(u.passwordProof), syncTokens: [],
    permissions: rolePerms_('Administrator'), reason: '',
    createdAt: now, createdBy: 'Setup', updatedAt: now,
    updatedBy: 'Setup', updatedOn: now, version: 1, deleted: false
  };
  var issued = issueToken_(admin, req.deviceName);
  users.push(admin);
  writeModule_(folder, 'users', users);
  updateMirrorModule_(folder, 'users');
  return { ok: true, status: 'Active', user: publicUser_(admin),
           syncToken: issued.syncToken, tokenExpiresAt: issued.tokenExpiresAt };
}
function requestAccount_(folder, req) {
  var u = req.user || {};
  var fullName = cleanStr_(u.fullName, 120);
  var email = cleanStr_(u.email, 160).toLowerCase();
  var department = cleanStr_(u.department, 120);
  if (!rateHit_('request', email || 'unknown', 5, 3600)) {
    return { ok: false, error: 'Too many requests for this email. Try again later.' };
  }
  if (!fullName || !department || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !validProofFields_(u.passwordSalt, u.passwordIter, u.passwordProof)) {
    return { ok: false, error: 'Please complete name, valid email, department and password' };
  }
  var allowedRoles = ['Storekeeper', 'Procurement Officer', 'Technician', 'Viewer'];
  var role = allowedRoles.indexOf(u.role) >= 0 ? u.role : 'Viewer';
  var users = readModule_(folder, 'users');
  if (findUserByEmail_(users, email)) {
    return { ok: false, error: 'An account with this email already exists or is pending approval. Try signing in.' };
  }
  var pending = users.filter(function (x) {
    return x && !x.deleted && x.status === 'Pending';
  }).length;
  if (pending >= 50) {
    return { ok: false, error: 'Too many pending account requests. Contact the administrator.' };
  }
  var id = cleanStr_(u.id, 80);
  if (!id || users.some(function (x) { return x && x.id === id; })) {
    id = 'usr-' + Utilities.getUuid();
  }
  var now = new Date().toISOString();
  users.push({
    id: id, fullName: fullName, email: email, department: department,
    designation: cleanStr_(u.designation, 120),
    employeeId: cleanStr_(u.employeeId, 80), role: role, status: 'Pending',
    passSalt: String(u.passwordSalt), passIter: Number(u.passwordIter),
    passHash: proofHash_(u.passwordProof), syncTokens: [],
    permissions: rolePerms_(role),
    reason: cleanStr_(u.reason, 1000),
    createdAt: now, createdBy: 'Self (request)', updatedAt: now,
    updatedBy: 'Self (request)', updatedOn: now, version: 1, deleted: false
  });
  writeModule_(folder, 'users', users);
  updateMirrorModule_(folder, 'users');
  return { ok: true };
}
function requestPasswordReset_(folder, req) {
  var email = cleanStr_(req.email, 160).toLowerCase();
  // Always answer ok so the form never reveals whether an ID exists.
  if (!email || !rateHit_('reset', email, 5, 3600)) return { ok: true };
  var users = readModule_(folder, 'users');
  var user = findUserByEmail_(users, email);
  if (user) {
    user.resetRequested = true;
    user.resetRequestedAt = new Date().toISOString();
    user.updatedAt = user.resetRequestedAt;
    user.version = (Number(user.version) || 1) + 1;
    writeModule_(folder, 'users', users);
    updateMirrorModule_(folder, 'users');
  }
  return { ok: true };
}
function loginSalt_(folder, req) {
  var email = cleanStr_(req.email, 160).toLowerCase();
  if (!rateHit_('salt', email || 'unknown', 30, 900)) {
    return { ok: false, error: 'Too many attempts. Try again later.' };
  }
  var user = findUserByEmail_(readModule_(folder, 'users'), email);
  if (!user) return { ok: true, exists: false, legacy: false };
  if (isLegacyUser_(user)) return { ok: true, exists: true, legacy: true };
  if (user.passSalt) {
    return { ok: true, exists: true, legacy: false,
             salt: user.passSalt, iter: Number(user.passIter) || 210000 };
  }
  return { ok: true, exists: true, legacy: false };
}
function verifyLogin_(folder, req) {
  var email = cleanStr_(req.email, 160).toLowerCase();
  var generic = { ok: false, error: 'Incorrect email or password' };
  if (req.passwordHash || req.passHash) {
    return { ok: false, error: 'Hash-only login is not accepted. Update the app and sign in again.' };
  }
  if (!email) return generic;
  if (rateExceeded_('login', email, 5)) {
    return { ok: false, error: 'Too many failed attempts. Try again in 15 minutes.' };
  }
  var users = readModule_(folder, 'users');
  var user = findUserByEmail_(users, email);
  if (!user) { rateRecordFailure_('login', email, 900); return generic; }
  var ok = false;
  if (isLegacyUser_(user)) {
    // One-time migration: password sent once over HTTPS, immediately
    // replaced by a v2 salt/proof hash. Hash-only login stays rejected.
    if (typeof req.password !== 'string' || !req.password ||
        !validProofFields_(req.newPasswordSalt, req.newPasswordIter, req.newPasswordProof)) {
      rateRecordFailure_('login', email, 900);
      return generic;
    }
    ok = constEq_(user.passHash, legacyHash_(req.password));
    if (ok) {
      user.passSalt = String(req.newPasswordSalt);
      user.passIter = Number(req.newPasswordIter);
      user.passHash = proofHash_(req.newPasswordProof);
      user.syncTokens = user.syncTokens || [];
      user.updatedAt = new Date().toISOString();
      user.updatedBy = 'Security upgrade';
      user.version = (Number(user.version) || 1) + 1;
    }
  } else if (user.passSalt) {
    if (!validProofFields_(user.passSalt, user.passIter, req.passwordProof)) {
      rateRecordFailure_('login', email, 900);
      return generic;
    }
    ok = constEq_(user.passHash, proofHash_(req.passwordProof));
  }
  if (!ok) { rateRecordFailure_('login', email, 900); return generic; }
  rateClear_('login', email);
  if (user.status === 'Pending') {
    writeModule_(folder, 'users', users);
    return { ok: true, status: 'Pending' };
  }
  if (user.status !== 'Active') {
    writeModule_(folder, 'users', users);
    return generic;
  }
  var issued = issueToken_(user, req.deviceName);
  writeModule_(folder, 'users', users);
  return { ok: true, status: 'Active', user: publicUser_(user),
           syncToken: issued.syncToken, tokenExpiresAt: issued.tokenExpiresAt };
}

/* ================= authenticated actions ================= */
function visibleModules_(folder, user) {
  var out = {};
  REGISTER_MODULES.forEach(function (m) { out[m] = readModule_(folder, m); });
  if (user.role === 'Administrator') {
    out.users = readModule_(folder, 'users').map(stripSecrets_);
    out.audit = readModule_(folder, 'audit');
  }
  return out;
}
function authedAction_(folder, req) {
  if (req.action === 'revokeSync') {
    var token = cleanStr_(req.syncToken, 300);
    if (token) {
      var hash = sha256Hex_(token);
      var users = readModule_(folder, 'users');
      var changed = false;
      users.forEach(function (u) {
        if (u && u.syncTokens) {
          var before = u.syncTokens.length;
          u.syncTokens = u.syncTokens.filter(function (t) {
            return !(t && constEq_(t.tokenHash, hash));
          });
          if (u.syncTokens.length !== before) changed = true;
        }
      });
      if (changed) writeModule_(folder, 'users', users);
    }
    return { ok: true };
  }
  var user = authenticate_(folder, req);
  if (!user) {
    return { ok: false, authError: true,
             error: 'Sign in again online — your sync session has expired or was revoked.' };
  }
  if (req.action === 'ping') {
    var sheet = getMirror_(folder);
    return { ok: true, folderName: folder.getName(), folderId: folder.getId(),
             folderUrl: folder.getUrl(), sheetUrl: sheet.getUrl(),
             user: publicUser_(user), serverTime: new Date().toISOString() };
  }
  if (req.action === 'pull') {
    return { ok: true, modules: visibleModules_(folder, user),
             settings: readSettings_(folder), user: publicUser_(user),
             serverTime: new Date().toISOString() };
  }
  if (req.action === 'snapshot') {
    if (user.role !== 'Administrator') {
      return { ok: false, error: 'Only an Administrator can take a Drive snapshot.' };
    }
    return { ok: true, path: snapshot_(folder),
             serverTime: new Date().toISOString() };
  }
  if (req.action === 'changePassword') {
    return changePassword_(folder, user, req);
  }
  if (req.action === 'push') {
    return push_(folder, user, req);
  }
  return { ok: false, error: 'Unknown action: ' + req.action };
}
function changePassword_(folder, authUser, req) {
  if (!authUser.passSalt ||
      !validProofFields_(authUser.passSalt, authUser.passIter, req.currentPasswordProof) ||
      !validProofFields_(req.newPasswordSalt, req.newPasswordIter, req.newPasswordProof)) {
    return { ok: false, error: 'Current password is incorrect' };
  }
  if (!constEq_(authUser.passHash, proofHash_(req.currentPasswordProof))) {
    return { ok: false, error: 'Current password is incorrect' };
  }
  var users = readModule_(folder, 'users');
  var user = null;
  users.forEach(function (u) { if (u && u.id === authUser.id) user = u; });
  if (!user) return { ok: false, error: 'Account not found' };
  user.passSalt = String(req.newPasswordSalt);
  user.passIter = Number(req.newPasswordIter);
  user.passHash = proofHash_(req.newPasswordProof);
  user.syncTokens = []; // revoke every device, then issue this one
  user.updatedAt = new Date().toISOString();
  user.updatedBy = user.email;
  user.version = (Number(user.version) || 1) + 1;
  var issued = issueToken_(user, req.deviceName);
  writeModule_(folder, 'users', users);
  return { ok: true, user: publicUser_(user),
           syncToken: issued.syncToken, tokenExpiresAt: issued.tokenExpiresAt };
}

function recordWins_(incoming, cur) {
  if (!cur) return true;
  var a = String(cur.updatedAt || ''), b = String(incoming.updatedAt || '');
  return b > a || (b === a && Number(incoming.version || 0) > Number(cur.version || 0));
}
function sameRecord_(a, b) {
  function clean(r) {
    var o = {};
    Object.keys(r || {}).sort().forEach(function (k) {
      if (k === '__avail' || k === 'updatedOn') return;
      o[k] = r[k];
    });
    return JSON.stringify(o);
  }
  return clean(a) === clean(b);
}
function push_(folder, user, req) {
  var conflicts = [];
  var incoming = req.modules || {};
  MODULES.forEach(function (m) {
    if (!Array.isArray(incoming[m])) return;
    if (m === 'users') { pushUsers_(folder, user, incoming[m], conflicts); return; }
    if (m === 'audit') { pushAudit_(folder, user, incoming[m]); return; }
    var master = readModule_(folder, m);
    var byId = {};
    master.forEach(function (r) { if (r && r.id) byId[r.id] = r; });
    var changed = false;
    incoming[m].forEach(function (raw) {
      if (!raw || !raw.id) return;
      var rec = stripSecrets_(raw);
      var cur = byId[rec.id];
      if (cur && sameRecord_(cur, rec)) return;
      if (cur && !recordWins_(rec, cur)) {
        conflicts.push({ module: m, id: rec.id,
          keptUpdatedAt: cur.updatedAt || '', droppedUpdatedAt: rec.updatedAt || '' });
        return;
      }
      var act = !cur ? 'create' : (rec.deleted && !cur.deleted ? 'del' : 'edit');
      if (!can_(user, m, act)) {
        conflicts.push({ module: m, id: rec.id,
          note: 'Not permitted for role ' + user.role + ' (' + act + ' ' + m + ') — change not saved to Drive' });
        return;
      }
      byId[rec.id] = rec;
      changed = true;
    });
    if (changed) {
      writeModule_(folder, m, Object.keys(byId).map(function (k) { return byId[k]; }));
    }
  });
  if (req.settings) {
    if (user.role !== 'Administrator') {
      conflicts.push({ module: 'settings', id: '',
        note: 'Settings can only be changed by an Administrator — change not saved to Drive' });
    } else {
      var cur = readSettings_(folder);
      if (!cur || String(req.settings.updatedAt || '') >= String(cur.updatedAt || '')) {
        writeSettings_(folder, req.settings);
      }
    }
  }
  updateMirror_(folder);
  return { ok: true, modules: visibleModules_(folder, user),
           settings: readSettings_(folder), conflicts: conflicts,
           user: publicUser_(user), serverTime: new Date().toISOString() };
}
function pushAudit_(folder, user, incoming) {
  var master = readModule_(folder, 'audit');
  var seen = {};
  master.forEach(function (r) { if (r && r.id) seen[r.id] = true; });
  var changed = false;
  incoming.forEach(function (raw) {
    if (!raw || !raw.id || seen[raw.id]) return; // append-only
    var rec = stripSecrets_(raw);
    rec.user = user.fullName || user.email;
    rec.createdBy = user.email;
    rec.updatedBy = user.email;
    master.push(rec);
    seen[rec.id] = true;
    changed = true;
  });
  if (changed) writeModule_(folder, 'audit', master);
}
function pushUsers_(folder, authUser, incoming, conflicts) {
  if (authUser.role !== 'Administrator') {
    conflicts.push({ module: 'users', id: '',
      note: 'Only an Administrator can change user accounts — change not saved to Drive' });
    return;
  }
  var master = readModule_(folder, 'users');
  var byId = {};
  master.forEach(function (r) { if (r && r.id) byId[r.id] = r; });
  var changed = false;
  incoming.forEach(function (raw) {
    if (!raw || !raw.id) return;
    var cur = byId[raw.id];
    var hasNewPassword = validProofFields_(raw.newPasswordSalt,
      raw.newPasswordIter, raw.newPasswordProof);
    var rec = stripSecrets_(raw);
    if (cur && !hasNewPassword && sameRecord_(stripSecrets_(cur), rec)) return;
    if (cur && !hasNewPassword && !recordWins_(rec, cur)) {
      conflicts.push({ module: 'users', id: rec.id,
        keptUpdatedAt: cur.updatedAt || '', droppedUpdatedAt: rec.updatedAt || '' });
      return;
    }
    // Preserve server-side secrets; client secret fields are ignored.
    if (cur) {
      if (cur.passSalt) rec.passSalt = cur.passSalt;
      if (cur.passIter) rec.passIter = cur.passIter;
      if (cur.passHash) rec.passHash = cur.passHash;
      rec.syncTokens = cur.syncTokens || [];
    } else {
      rec.syncTokens = [];
    }
    rec.email = cleanStr_(rec.email, 160).toLowerCase();
    var dup = master.some(function (x) {
      return x && x.id !== rec.id && !x.deleted &&
        String(x.email || '').toLowerCase() === rec.email;
    });
    if (!rec.email || dup) {
      conflicts.push({ module: 'users', id: rec.id,
        note: 'Duplicate or missing email — user change not saved to Drive' });
      return;
    }
    var roles = ['Administrator','Storekeeper','Procurement Officer','Technician','Viewer','Custom'];
    if (roles.indexOf(rec.role) < 0) rec.role = 'Viewer';
    if (['Active','Inactive','Pending'].indexOf(rec.status) < 0) rec.status = 'Pending';
    // Never let an admin lock themselves out.
    if (rec.id === authUser.id && (rec.role !== 'Administrator' ||
        rec.status !== 'Active' || rec.deleted)) {
      rec.role = 'Administrator'; rec.status = 'Active'; rec.deleted = false;
      conflicts.push({ module: 'users', id: rec.id,
        note: 'You cannot demote, deactivate or delete your own Administrator account' });
    }
    if (hasNewPassword) {
      rec.passSalt = String(raw.newPasswordSalt);
      rec.passIter = Number(raw.newPasswordIter);
      rec.passHash = proofHash_(raw.newPasswordProof);
      rec.syncTokens = []; // password reset revokes that user's devices
      rec.resetRequested = false; rec.resetRequestedAt = '';
    }
    byId[rec.id] = rec;
    changed = true;
  });
  var result = Object.keys(byId).map(function (k) { return byId[k]; });
  var activeAdmins = result.filter(function (u) {
    return u && !u.deleted && u.role === 'Administrator' && u.status === 'Active';
  }).length;
  if (!activeAdmins) {
    conflicts.push({ module: 'users', id: '',
      note: 'At least one active Administrator must remain — user changes not saved to Drive' });
    return;
  }
  if (activeAdmins > 1) {
    conflicts.push({ module: 'users', id: '',
      note: 'Only one Administrator is allowed for all devices — user changes not saved to Drive' });
    return;
  }
  if (changed) {
    writeModule_(folder, 'users', result);
    // Keep the in-memory auth user in step for the response profile.
    result.forEach(function (u) {
      if (u.id === authUser.id) {
        Object.keys(stripSecrets_(u)).forEach(function (k) { authUser[k] = u[k]; });
      }
    });
  }
}

/** Daily backup trigger target: run setupDailyBackup() once in the editor. */
function dailyBackup() { snapshot_(getFolder_()); }
function setupDailyBackup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyBackup') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyBackup').timeBased().everyDays(1).atHour(2).create();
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
