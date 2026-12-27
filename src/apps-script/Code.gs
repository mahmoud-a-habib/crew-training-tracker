/**
 * ============================================================
 *  Training & Qualification Tracker — Google Sheets sync backend
 * ============================================================
 *  SETUP (about 2 minutes, done once):
 *   1. Create a new Google Sheet, e.g. "Crew Training Tracker".
 *   2. In that sheet: Extensions > Apps Script.
 *      Delete the sample code and paste this whole file.
 *   3. Change SECRET below to your own private password (letters / numbers),
 *      for example:  var SECRET = 'YOUR_SYNC_SECRET';
 *   4. Save (Ctrl+S), then: Deploy > New deployment.
 *        - Select type: Web app
 *        - Description: Crew Tracker Sync
 *        - Execute as: Me
 *        - Who has access: Anyone
 *      Click Deploy and approve the permissions.
 *   5. Copy the "Web app URL" (it ends with /exec).
 *   6. In the tracker app: Settings > Google Sheets Sync.
 *      Paste the URL, paste the same SECRET, then press "Connect & Test".
 *
 *  HOW IT WORKS:
 *   - The app sends a full JSON backup (including attached certificate
 *     images) to this script. It is stored in the "_data" tab in chunks.
 *   - The Employees / Courses / Certificates / Notifications tabs are a
 *     readable, one-way copy that is refreshed on every sync. Do not edit
 *     them expecting changes to reach the app — always edit inside the app.
 *   - If you edit this script later, redeploy it:
 *     Deploy > Manage deployments > (edit) > Version: New version > Deploy.
 *
 *  SECURITY: The Web app URL plus SECRET give full read/write access to the
 *  stored data. Keep the SECRET private and only share it with people who
 *  should be able to sync.
 * ============================================================
 */

var SECRET = 'YOUR_SYNC_SECRET';

/* Optional: leave empty when this script lives inside the sheet
   (Extensions > Apps Script). Or paste the spreadsheet ID from its URL. */
var SPREADSHEET_ID = '';

var DATA_TAB = '_data';
var CHUNK_SIZE = 40000;            // Google Sheets cell limit is 50,000 characters
var MAX_STATE_BYTES = 45 * 1024 * 1024;

/* ----------------------------- HTTP entry points ----------------------------- */

function doPost(e) {
  var out;
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      try { body = JSON.parse(e.postData.contents); } catch (parseErr) { body = {}; }
    }
    if (!body || typeof body !== 'object') body = {};
    if (e && e.parameter) {
      for (var k in e.parameter) {
        if (body[k] === undefined) body[k] = e.parameter[k];
      }
    }
    out = handle_(body);
  } catch (err) {
    out = { ok: false, error: 'Script error: ' + String((err && err.message) || err) };
  }
  return jsonOut_(out);
}

/* Lets you check the URL in a browser: .../exec?action=ping&token=YOUR_SECRET */
function doGet(e) {
  var out;
  try { out = handle_((e && e.parameter) || {}); }
  catch (err) { out = { ok: false, error: 'Script error: ' + String((err && err.message) || err) }; }
  return jsonOut_(out);
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function isArray_(x) {
  return Object.prototype.toString.call(x) === '[object Array]';
}

function book_() {
  if (SPREADSHEET_ID) return SpreadsheetApp.openById(SPREADSHEET_ID);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('No spreadsheet found. Open the script from your sheet: Extensions > Apps Script, or set SPREADSHEET_ID in the script.');
  }
  return ss;
}

/* ----------------------------- Router ----------------------------- */

function handle_(body) {
  var token = String(body.token || '');
  if (!SECRET || token !== SECRET) {
    return { ok: false, error: 'Invalid secret. Use the same secret as SECRET in the Apps Script and in the app Settings.' };
  }
  var action = String(body.action || 'ping');
  if (action === 'ping') return ping_();
  if (action === 'pull') return pull_();
  if (action === 'push') return push_(body);
  return { ok: false, error: 'Unknown action: ' + action };
}

/* ----------------------------- Actions ----------------------------- */

function readMeta_(sh) {
  if (!sh || sh.getLastRow() < 2) return null;
  var last = Math.min(sh.getLastRow(), 5);
  var rows = sh.getRange(1, 1, last, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === 'meta') {
      try { return JSON.parse(String(rows[i][1])); } catch (e) { return null; }
    }
  }
  return null;
}

function ping_() {
  var ss = book_();
  var meta = readMeta_(ss.getSheetByName(DATA_TAB));
  if (!meta || !meta.updatedAt) {
    return { ok: true, empty: true, updatedAt: 0, records: 0, files: 0, sheetName: ss.getName() };
  }
  return {
    ok: true,
    empty: false,
    updatedAt: Number(meta.updatedAt) || 0,
    syncedAt: meta.syncedAt || '',
    records: Number(meta.records) || 0,
    employees: Number(meta.employees) || 0,
    courses: Number(meta.courses) || 0,
    notifications: Number(meta.notifications) || 0,
    files: Number(meta.files) || 0,
    bytes: Number(meta.bytes) || 0,
    sheetName: ss.getName()
  };
}

function pull_() {
  var ss = book_();
  var sh = ss.getSheetByName(DATA_TAB);
  var meta = readMeta_(sh);
  if (!meta || !meta.updatedAt) return { ok: true, empty: true, updatedAt: 0 };
  var last = sh.getLastRow();
  var values = last >= 3 ? sh.getRange(3, 1, last - 2, 2).getValues() : [];
  var parts = [];
  for (var i = 0; i < values.length; i++) {
    var key = String(values[i][0] || '');
    if (key.indexOf('state-') === 0) {
      var idx = parseInt(key.slice(6), 10);
      if (!isNaN(idx)) parts[idx] = String(values[i][1] || '').replace(/^~/, '');
    }
  }
  var count = Number(meta.chunks) || parts.length;
  var text = '';
  for (var j = 0; j < count; j++) {
    if (parts[j] === undefined) throw new Error('The sync data in the sheet is incomplete (part ' + j + ' is missing).');
    text += parts[j];
  }
  if (!text) throw new Error('No saved data was found in the sheet.');
  return {
    ok: true,
    empty: false,
    updatedAt: Number(meta.updatedAt) || 0,
    syncedAt: meta.syncedAt || '',
    records: Number(meta.records) || 0,
    files: Number(meta.files) || 0,
    state: text
  };
}

function push_(body) {
  var text = typeof body.state === 'string' ? body.state : '';
  if (!text) return { ok: false, error: 'No data was received.' };
  if (text.length > MAX_STATE_BYTES) {
    return { ok: false, error: 'The data is too large for Google Sheets sync (' + Math.round(text.length / 1048576) + ' MB).' };
  }
  var parsed;
  try { parsed = JSON.parse(text); } catch (e) { return { ok: false, error: 'The data is not valid JSON.' }; }
  if (!parsed || !isArray_(parsed.employees) || !isArray_(parsed.courses) || !isArray_(parsed.records)) {
    return { ok: false, error: 'The data is missing employees, courses or records.' };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'Another sync is already running. Try again in a moment.' };
  try {
    var ss = book_();
    var now = Date.now();
    var chunks = [];
    for (var i = 0; i < text.length; i += CHUNK_SIZE) chunks.push(text.slice(i, i + CHUNK_SIZE));

    var files = 0, r, a;
    for (r = 0; r < parsed.records.length; r++) {
      var atts = parsed.records[r] ? parsed.records[r].attachments : null;
      if (isArray_(atts)) {
        for (a = 0; a < atts.length; a++) if (atts[a] && atts[a].data) files++;
      }
    }
    var meta = {
      version: 1,
      updatedAt: now,
      syncedAt: new Date(now).toISOString(),
      chunks: chunks.length,
      bytes: text.length,
      records: parsed.records.length,
      employees: parsed.employees.length,
      courses: parsed.courses.length,
      notifications: isArray_(parsed.notifications) ? parsed.notifications.length : 0,
      files: files
    };

    /* Readable tabs first, then the sync data tab */
    writeReadable_(ss, parsed);

    var dataSh = ss.getSheetByName(DATA_TAB);
    if (!dataSh) dataSh = ss.insertSheet(DATA_TAB);
    var rows = [['Key', 'Value'], ['meta', JSON.stringify(meta)]];
    for (var c = 0; c < chunks.length; c++) rows.push(['state-' + c, '~' + chunks[c]]);
    dataSh.clear();
    dataSh.getRange(1, 1, rows.length, 2).setValues(rows);
    dataSh.getRange(1, 1, 1, 2).setFontWeight('bold');

    return {
      ok: true,
      updatedAt: now,
      syncedAt: meta.syncedAt,
      chunks: chunks.length,
      bytes: text.length,
      records: meta.records,
      files: files,
      sheetName: ss.getName()
    };
  } finally {
    try { lock.releaseLock(); } catch (e) { /* ignore */ }
  }
}

/* ----------------------------- Readable tabs ----------------------------- */

function writeTable_(ss, name, headers, rows) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  sh.clear();
  var values = [headers];
  for (var i = 0; i < rows.length; i++) values.push(rows[i]);
  sh.getRange(1, 1, values.length, headers.length).setValues(values);
  sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  try { sh.setFrozenRows(1); } catch (e) { /* ignore */ }
}

function daysLeft_(todayUTC, expiry) {
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(expiry || ''));
  if (!m) return null;
  var t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.round((t - todayUTC) / 86400000);
}

function writeReadable_(ss, parsed) {
  var emps = parsed.employees || [];
  var courses = parsed.courses || [];
  var recs = parsed.records || [];
  var notifs = isArray_(parsed.notifications) ? parsed.notifications : [];
  var empById = {}, crsById = {}, i;

  for (i = 0; i < emps.length; i++) empById[emps[i].id] = emps[i];
  for (i = 0; i < courses.length; i++) crsById[courses[i].id] = courses[i];

  writeTable_(ss, 'Employees',
    ['ID', 'Name', 'Employee No.', 'Job Title', 'Department', 'Base', 'Email', 'Phone', 'Hiring Date', 'License No.', 'National ID', 'Passport No.', 'Passport Expiry', 'Last Flight', 'Address'],
    emps.map(function (e) {
      return [e.id || '', e.name || '', e.code || '', e.role || '', e.department || '', e.base || '', e.email || '', e.phone || '', e.hireDate || '', e.licenseNo || '', e.nationalId || '', e.passportNo || '', e.passportExpiry || '', e.lastFlight || '', e.address || ''];
    }));

  writeTable_(ss, 'Courses',
    ['ID', 'Code', 'Course / Certificate', 'Category', 'Issuing Authority', 'Validity (months)', 'Mandatory'],
    courses.map(function (c) {
      return [c.id || '', c.code || '', c.name || '', c.category || '', c.authority || '', Number(c.validityMonths) || 0, c.mandatory ? 'Yes' : 'No'];
    }));

  var ms = (parsed.settings && isArray_(parsed.settings.milestones) && parsed.settings.milestones.length) ? parsed.settings.milestones : [90];
  var dueMax = 0;
  for (i = 0; i < ms.length; i++) dueMax = Math.max(dueMax, Number(ms[i]) || 0);
  var today = new Date();
  var todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());

  writeTable_(ss, 'Certificates',
    ['Record ID', 'Employee', 'Employee No.', 'Department', 'Course / Certificate', 'Course Code', 'Certificate No.', 'Completion Date', 'Expiry Date', 'Days Left', 'Status', 'Attached Files', 'Notes'],
    recs.map(function (r) {
      r = r || {};
      var e = empById[r.employeeId] || {};
      var c = crsById[r.courseId] || {};
      var d = daysLeft_(todayUTC, r.expiryAt);
      var status = d === null ? '' : (d < 0 ? 'Expired' : (d <= dueMax ? 'Expiring Soon' : 'Valid'));
      var atts = isArray_(r.attachments) ? r.attachments : [];
      return [r.id || '', e.name || '', e.code || '', e.department || '', c.name || '', c.code || '', r.certNo || '', r.completedAt || '', r.expiryAt || '', d === null ? '' : d, status, atts.length, r.notes || ''];
    }));

  writeTable_(ss, 'Notifications',
    ['Date', 'Type', 'Milestone (days)', 'Read', 'Employee', 'Course', 'Message'],
    notifs.map(function (n) {
      n = n || {};
      var e = empById[n.employeeId] || {};
      var c = crsById[n.courseId] || {};
      return [n.at || '', n.kind || '', (n.milestone === null || n.milestone === undefined) ? '' : n.milestone, n.read ? 'Yes' : 'No', e.name || '', c.name || '', n.message || ''];
    }));
}

/* ============================================================
   EMAIL EXPIRY ALERTS
   ------------------------------------------------------------
   Sends ONE email when a certificate reaches a reminder
   milestone: 90, 60, 30, 14, 7, 3 and 2 days before expiry.
   The email lists the certificates that hit a milestone today,
   plus a report of everything else expiring within 90 days.
   It does NOT email every day — only on milestone days.

   SETUP (once, after pasting this script):
     1. Put the address that should receive alerts in
        ALERT_EMAIL below (leave empty to use the sheet
        owner's own email).
     2. In the Apps Script editor, select the function
        setupEmailAlerts and press Run. Approve the
        permissions (it needs to send email as you).
     3. You will get a confirmation email. From then on the
        check runs by itself every morning around 8 AM.
   ============================================================ */

var ALERT_EMAIL = 'alerts@example.com';
var ALERT_MILESTONES_DAYS = [90, 60, 30, 14, 7, 3, 2];

function setupEmailAlerts() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'checkExpiryAlerts') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('checkExpiryAlerts')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .create();
  MailApp.sendEmail(alertEmail_(),
    'تنبيهات انتهاء الشهادات اتفعّلت',
    'تمام، تنبيهات الإيميل شغالة.\n\n' +
    'هيوصلك إيميل لما أي شهادة يبقى فاضل على انتهائها: ' +
    '3 شهور، شهرين، شهر، أسبوعين، أسبوع، 3 أيام، أو يومين.\n' +
    'كل إيميل هيبقى فيه الشهادات اللي وصلت لمرحلة التنبيه، ' +
    'وتقرير بباقي الشهادات اللي هتنتهي خلال 3 شهور.\n\n' +
    'ملحوظة: التنبيهات بتشتغل على آخر بيانات اتزامنت من التطبيق، ' +
    'فافتح التطبيق واعمل مزامنة بعد أي تعديل مهم.');
}

function alertEmail_() {
  return ALERT_EMAIL || Session.getEffectiveUser().getEmail();
}

function readState_() {
  var ss = book_();
  var sh = ss.getSheetByName(DATA_TAB);
  var meta = readMeta_(sh);
  if (!meta || !meta.updatedAt) return null;
  var last = sh.getLastRow();
  var values = last >= 3 ? sh.getRange(3, 1, last - 2, 2).getValues() : [];
  var parts = [];
  for (var i = 0; i < values.length; i++) {
    var key = String(values[i][0] || '');
    if (key.indexOf('state-') === 0) {
      var idx = parseInt(key.slice(6), 10);
      if (!isNaN(idx)) parts[idx] = String(values[i][1] || '').replace(/^~/, '');
    }
  }
  var text = '';
  for (var j = 0; j < parts.length; j++) {
    if (parts[j] === undefined) return null;
    text += parts[j];
  }
  try { return JSON.parse(text); } catch (e) { return null; }
}

function milestoneLabel_(days) {
  if (days === 90) return '3 شهور';
  if (days === 60) return 'شهرين';
  if (days === 30) return 'شهر';
  if (days === 14) return 'أسبوعين';
  if (days === 7) return 'أسبوع';
  if (days === 3) return '3 أيام';
  if (days === 2) return 'يومين';
  return days + ' يوم';
}

function checkExpiryAlerts() {
  var state = readState_();
  if (!state) return;
  var emps = state.employees || [];
  var courses = state.courses || [];
  var recs = state.records || [];
  var empById = {}, crsById = {}, i;
  for (i = 0; i < emps.length; i++) empById[emps[i].id] = emps[i];
  for (i = 0; i < courses.length; i++) crsById[courses[i].id] = courses[i];

  var today = new Date();
  var todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  var props = PropertiesService.getScriptProperties();
  var sent = {};
  try { sent = JSON.parse(props.getProperty('alertsSent') || '{}'); } catch (e) { sent = {}; }

  var hits = [];      // reached a milestone today
  var upcoming = [];  // everything expiring within 90 days
  var expired = [];   // already expired

  for (i = 0; i < recs.length; i++) {
    var r = recs[i] || {};
    var d = daysLeft_(todayUTC, r.expiryAt);
    if (d === null) continue;
    var item = {
      id: r.id || ('row' + i),
      employee: (empById[r.employeeId] || {}).name || '—',
      course: (crsById[r.courseId] || {}).name || '—',
      expiry: r.expiryAt || '',
      days: d
    };
    if (d < 0) { expired.push(item); continue; }
    if (d <= 90) upcoming.push(item);

    /* Tightest milestone this certificate has crossed */
    var crossed = null;
    for (var m = 0; m < ALERT_MILESTONES_DAYS.length; m++) {
      if (d <= ALERT_MILESTONES_DAYS[m]) crossed = ALERT_MILESTONES_DAYS[m];
    }
    if (crossed === null) continue;
    var key = item.id + '@' + crossed + '@' + item.expiry;
    if (sent[key]) continue;
    /* Mark this and every larger milestone as sent, so a
       certificate added late does not fire old reminders. */
    for (var k = 0; k < ALERT_MILESTONES_DAYS.length; k++) {
      if (ALERT_MILESTONES_DAYS[k] >= crossed) {
        sent[item.id + '@' + ALERT_MILESTONES_DAYS[k] + '@' + item.expiry] = todayUTC;
      }
    }
    item.milestone = crossed;
    hits.push(item);
  }

  props.setProperty('alertsSent', JSON.stringify(sent));
  if (!hits.length) return;

  var byDays = function (a, b) { return a.days - b.days; };
  hits.sort(byDays);
  upcoming.sort(byDays);
  expired.sort(byDays);

  var line = function (it, withMilestone) {
    return '• ' + it.employee + ' — ' + it.course +
      '\n  الانتهاء: ' + it.expiry + ' (فاضل ' + it.days + ' يوم' +
      (withMilestone ? ' — تنبيه ' + milestoneLabel_(it.milestone) : '') + ')';
  };

  var body = 'الشهادات اللي وصلت لمرحلة تنبيه النهاردة (' + hits.length + '):\n\n' +
    hits.map(function (it) { return line(it, true); }).join('\n') +
    '\n\n————————————\n\n' +
    'تقرير: كل الشهادات اللي هتنتهي خلال 3 شهور (' + upcoming.length + '):\n\n' +
    (upcoming.length
      ? upcoming.map(function (it) { return line(it, false); }).join('\n')
      : 'لا يوجد') +
    (expired.length
      ? '\n\n————————————\n\nشهادات منتهية بالفعل (' + expired.length + '):\n\n' +
        expired.map(function (it) {
          return '• ' + it.employee + ' — ' + it.course +
            '\n  انتهت: ' + it.expiry + ' (من ' + Math.abs(it.days) + ' يوم)';
        }).join('\n')
      : '');

  MailApp.sendEmail(alertEmail_(),
    'تنبيه انتهاء شهادات: ' + hits.length + ' شهادة قربت تنتهي',
    body);
}
