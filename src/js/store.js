/* =========================================================
   Store — طبقة البيانات والتخزين المحلي ومنطق التذكيرات
   البيانات بتتحفظ في localStorage على جهاز المستخدم فقط
   ========================================================= */
const Store = (function () {
  'use strict';

  var KEY = 'fta.tracker.v1';
  var VERSION = 1;

  var DEFAULT_MILESTONES = [90, 60, 30, 14, 7, 1, 0];

  var DEPARTMENTS = ['Cabin Crew', 'Flight Deck', 'Academy & Training', 'Engineering & Maintenance', 'Safety & Security', 'Ground Operations', 'Customer Service'];
  var BASES = ['Cairo', 'Sharm El Sheikh', 'Hurghada', 'Jeddah', 'Riyadh', 'Dubai'];
  var COURSE_CATEGORIES = ['training', 'document'];
  var ROLES = ['Captain', 'First Officer', 'Senior Cabin Crew', 'Cabin Crew', 'Purser', 'Cabin Crew (CC)', 'Examiner', 'Instructor', 'Aircraft Maintenance Engineer', 'Maintenance Technician', 'Safety Officer', 'Security Officer', 'Operations Coordinator', 'Flight Planning Officer', 'Customer Service Agent'];

  /* Course definitions extracted from the crew file */
  var FILE_COURSE_DEFS = [
    { code: 'MED', name: 'Periodic Medical Examination', authority: 'Medical Department', validityMonths: 12, category: 'document' },
    { code: 'TYPE', name: 'Aircraft Type Rating', authority: 'Training Department', validityMonths: 12, category: 'document' },
    { code: 'GS', name: 'General Safety', authority: 'Safety Department', validityMonths: 24, category: 'training' },
    { code: 'PRAC', name: 'Practical Test', authority: 'Training Department', validityMonths: 12, category: 'training' },
    { code: 'AED', name: 'Automated External Defibrillator (AED)', authority: 'Medical Department', validityMonths: 12, category: 'training' },
    { code: 'FA', name: 'First Aid', authority: 'Medical Department', validityMonths: 24, category: 'training' },
    { code: 'SMS', name: 'Safety Management System (SMS)', authority: 'Safety Department', validityMonths: 24, category: 'training' },
    { code: 'DGR', name: 'Dangerous Goods Regulations (DGR)', authority: 'IATA', validityMonths: 24, category: 'training' },
    { code: 'SEC', name: 'Aviation Security', authority: 'Security Department', validityMonths: 24, category: 'training' },
    { code: 'CRM', name: 'Crew Resource Management (CRM)', authority: 'Academy', validityMonths: 24, category: 'training' },
    { code: 'COMP', name: 'Competency Check', authority: 'Training Department', validityMonths: 12, category: 'training' },
    { code: 'PPT', name: 'Passport', authority: 'Passport Office', validityMonths: 120, category: 'document' }
  ];

  var FILE_ROLE_LABELS = {
    crew: { role: 'Cabin Crew (CC)', department: 'Cabin Crew' },
    purser: { role: 'Purser', department: 'Cabin Crew' },
    examiner: { role: 'Examiner', department: 'Academy & Training' },
    instructor: { role: 'Instructor', department: 'Academy & Training' },
    other: { role: 'Unspecified', department: 'Unspecified' }
  };
  var DEPT_ROLES = {
    'Flight Deck': ['Captain', 'First Officer'],
    'Cabin Crew': ['Senior Cabin Crew', 'Cabin Crew'],
    'Engineering & Maintenance': ['Aircraft Maintenance Engineer', 'Maintenance Technician'],
    'Safety & Security': ['Safety Officer', 'Security Officer'],
    'Ground Operations': ['Operations Coordinator', 'Flight Planning Officer'],
    'Customer Service': ['Customer Service Agent']
  };

  var COURSE_SEED = [
    { code: 'AVS-101', name: 'Aviation Safety Fundamentals', authority: 'Safety Department', validityMonths: 12, mandatory: true },
    { code: 'EPC-110', name: 'Emergency Procedures & Aircraft Evacuation', authority: 'Safety Department', validityMonths: 12, mandatory: true },
    { code: 'CRM-200', name: 'Cockpit Crew Resource Management (CRM)', authority: 'Academy', validityMonths: 24, mandatory: true },
    { code: 'CS-120', name: 'Customer Service & Cabin Hospitality', authority: 'Academy', validityMonths: 24, mandatory: false },
    { code: 'DGR-210', name: 'Dangerous Goods (DGR)', authority: 'IATA', validityMonths: 24, mandatory: true },
    { code: 'FA-130', name: 'First Aid', authority: 'Medical Department', validityMonths: 24, mandatory: true },
    { code: 'SEC-140', name: 'Security & Safety (AVSEC)', authority: 'Security Department', validityMonths: 24, mandatory: true },
    { code: 'FIRE-115', name: 'Fire Fighting', authority: 'Safety Department', validityMonths: 12, mandatory: true },
    { code: 'CYB-150', name: 'Cybersecurity Awareness', authority: 'IT Department', validityMonths: 12, mandatory: false },
    { code: 'NAV-310', name: 'Aviation Systems & Navigation', authority: 'Academy', validityMonths: 36, mandatory: true },
    { code: 'ENG-320', name: 'A320 Engineering Maintenance', authority: 'Engineering Department', validityMonths: 36, mandatory: true },
    { code: 'ENG-220', name: 'Aviation English (ICAO 4)', authority: 'Academy', validityMonths: 36, mandatory: true }
  ];

  var EMPLOYEE_SEED = [
    { name: 'Demo Crew Member 1', role: 'Captain', dept: 'Flight Deck', base: 'Cairo' },
    { name: 'Demo Crew Member 2', role: 'First Officer', dept: 'Flight Deck', base: 'Jeddah' },
    { name: 'Demo Crew Member 3', role: 'Captain', dept: 'Flight Deck', base: 'Riyadh' },
    { name: 'Demo Crew Member 4', role: 'First Officer', dept: 'Flight Deck', base: 'Cairo' },
    { name: 'Demo Crew Member 5', role: 'Senior Cabin Crew', dept: 'Cabin Crew', base: 'Cairo' },
    { name: 'Demo Crew Member 6', role: 'Cabin Crew', dept: 'Cabin Crew', base: 'Jeddah' },
    { name: 'Demo Crew Member 7', role: 'Cabin Crew', dept: 'Cabin Crew', base: 'Cairo' },
    { name: 'Demo Crew Member 8', role: 'Aircraft Maintenance Engineer', dept: 'Engineering & Maintenance', base: 'Cairo' },
    { name: 'Demo Crew Member 9', role: 'Maintenance Technician', dept: 'Engineering & Maintenance', base: 'Jeddah' },
    { name: 'Demo Crew Member 10', role: 'Aircraft Maintenance Engineer', dept: 'Engineering & Maintenance', base: 'Cairo' },
    { name: 'Demo Crew Member 11', role: 'Safety Officer', dept: 'Safety & Security', base: 'Cairo' },
    { name: 'Demo Crew Member 12', role: 'Security Officer', dept: 'Safety & Security', base: 'Sharm El Sheikh' },
    { name: 'Demo Crew Member 13', role: 'Operations Coordinator', dept: 'Ground Operations', base: 'Cairo' },
    { name: 'Demo Crew Member 14', role: 'Flight Planning Officer', dept: 'Ground Operations', base: 'Riyadh' },
    { name: 'Demo Crew Member 15', role: 'Customer Service Agent', dept: 'Customer Service', base: 'Hurghada' },
    { name: 'Demo Crew Member 16', role: 'Customer Service Agent', dept: 'Customer Service', base: 'Dubai' }
  ];

  /* Offsets (in days) from today for demo expiry dates */
  var SEED_OFFSETS = [-52, -18, -5, 1, 9, 18, 27, 38, 47, 58, 66, 76, 84, 88, 118, 135, 176, 205, 240, 265, 300, 330, 360, 400, 450, 500, 560, 620, 700, 760];

  var MONTHS_AR = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  var db = null;
  var pendingFiles = [];

  /* ------------------------- تواريخ ------------------------- */

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function toISO(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseISO(s) { var p = String(s).split('-'); return new Date(+p[0], (+p[1]) - 1, +p[2]); }
  function todayISO() { return toISO(new Date()); }

  function addDays(iso, n) {
    var d = parseISO(iso);
    d.setDate(d.getDate() + n);
    return toISO(d);
  }

  function addMonths(iso, months) {
    var d = parseISO(iso);
    var day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + months);
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return toISO(d);
  }

  function dayDiff(fromISO, toISOStr) {
    var a = parseISO(fromISO), b = parseISO(toISOStr);
    return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
  }

  function daysLeft(expiryISO) { return dayDiff(todayISO(), expiryISO); }

  function fmtDateLong(iso) {
    var d = parseISO(iso);
    return d.getDate() + ' ' + MONTHS_AR[d.getMonth()] + ' ' + d.getFullYear();
  }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------- قراءة مساعدة ------------------------- */

  function findEmployee(id) {
    for (var i = 0; i < db.employees.length; i++) if (db.employees[i].id === id) return db.employees[i];
    return null;
  }
  function findCourse(id) {
    for (var i = 0; i < db.courses.length; i++) if (db.courses[i].id === id) return db.courses[i];
    return null;
  }
  function findRecord(id) {
    for (var i = 0; i < db.records.length; i++) if (db.records[i].id === id) return db.records[i];
    return null;
  }

  function maxMilestone() {
    var m = (db && db.settings && db.settings.milestones) || DEFAULT_MILESTONES;
    return m.length ? Math.max.apply(null, m) : 90;
  }

  function milestoneLabel(m) {
    if (m === 0) return 'expiry day';
    if (m === 1) return '1 day';
    if (m === 7) return '1 week';
    if (m === 14) return '2 weeks';
    if (m % 30 === 0) {
      var months = m / 30;
      if (months === 1) return '1 month';
      if (months === 2) return '2 months';
      return months + ' months';
    }
    return m + ' days';
  }

  function reachedMilestones(d) {
    return db.settings.milestones
      .filter(function (m) { return d <= m; })
      .sort(function (a, b) { return a - b; });
  }

  /* ------------------------- بناء البيانات ------------------------- */

  function freshSettings() {
    return { milestones: DEFAULT_MILESTONES.slice(), theme: 'dark', browserNotif: false };
  }

  function buildDemo() {
    var rand = mulberry32(20261217);
    var today = todayISO();

    var courses = COURSE_SEED.map(function (c, i) {
      return {
        id: 'crs-' + (i + 1), code: c.code, name: c.name,
        authority: c.authority, validityMonths: c.validityMonths, mandatory: c.mandatory,
        category: 'training'
      };
    });

    var employees = EMPLOYEE_SEED.map(function (e, i) {
      return {
        id: 'emp-' + (i + 1),
        code: 'EMP-' + (1001 + i),
        name: e.name, role: e.role, department: e.dept, base: e.base,
        email: 'emp' + (1001 + i) + '@example.com',
        phone: '',
        hireDate: addDays(today, -(Math.floor(rand() * 2800) + 400))
      };
    });

    var records = [];
    var seq = 0;

    employees.forEach(function (emp, ei) {
      var count = ei % 4 === 0 ? 4 : 3;
      var used = {};
      for (var k = 0; k < count; k++) {
        var course = null, guard = 0;
        while (guard++ < 60) {
          var cand = courses[Math.floor(rand() * courses.length)];
          if (!used[cand.id]) { course = cand; break; }
        }
        if (!course) continue;
        used[course.id] = true;

        var offset = SEED_OFFSETS[seq % SEED_OFFSETS.length];
        seq++;
        // نخلي تاريخ الإتمام دايمًا في الماضي
        var maxOffset = course.validityMonths * 30 - 70;
        if (offset > maxOffset) offset = maxOffset;

        var expiry = addDays(today, offset);
        var completed = addMonths(expiry, -course.validityMonths);

        records.push({
          id: 'rec-' + (records.length + 1),
          employeeId: emp.id,
          courseId: course.id,
          completedAt: completed,
          expiryAt: expiry,
          certNo: 'CERT-' + course.code.split('-')[0] + '-' + (10000 + Math.floor(rand() * 89999)),
          notes: '',
          attachments: [],
          fired: {},
          expiredFired: false
        });
      }
    });

    db = {
      version: VERSION,
      employees: employees,
      courses: courses,
      records: records,
      notifications: [],
      settings: freshSettings()
    };

    primeStartup();
    return db;
  }

  /* بناء البيانات الحقيقية من ملف الطاقم (seed-data.js) */
  function buildFromFile() {
    var src = window.AIRLINE_DATA;

    var courses = FILE_COURSE_DEFS.map(function (c) {
      return {
        id: 'crs-' + c.code, code: c.code, name: c.name, authority: c.authority,
        validityMonths: c.validityMonths, mandatory: true, category: c.category
      };
    });

    var courseIdByCode = {};
    courses.forEach(function (c) { courseIdByCode[c.code] = c.id; });

    var employees = src.employees.map(function (e) {
      var labels = FILE_ROLE_LABELS[e.rank] || FILE_ROLE_LABELS.other;
      return {
        id: e.id,
        code: e.code || '',
        name: e.name,
        role: labels.role,
        department: labels.department,
        base: '',
        email: e.email || '',
        phone: e.phone || '',
        hireDate: e.hireDate || '',
        licenseNo: e.licenseNo || '',
        nationalId: e.nationalId || '',
        passportNo: e.passportNo || '',
        passportExpiry: e.passportExpiry || '',
        address: e.address || '',
        lastFlight: e.lastFlight || '',
        selfDefense: e.selfDefense || '',
        ccRef: e.ccRef || ''
      };
    });

    var validEmp = {};
    employees.forEach(function (e) { validEmp[e.id] = true; });

    var records = [];
    src.records.forEach(function (r) {
      if (!validEmp[r.employeeId] || !courseIdByCode[r.courseCode] || !r.expiryAt) return;
      records.push({
        id: 'rec-' + (records.length + 1),
        employeeId: r.employeeId,
        courseId: courseIdByCode[r.courseCode],
        completedAt: r.completedAt || '',
        expiryAt: r.expiryAt,
        certNo: r.certNo || '',
        notes: r.notes || '',
        attachments: [],
        fired: {},
        expiredFired: false
      });
    });

    db = {
      version: VERSION,
      employees: employees,
      courses: courses,
      records: records,
      notifications: [],
      settings: freshSettings()
    };

    primeStartup();
    return db;
  }

  /* تذكيرات البداية بتتولّد بصمت (من غير رسائل) عشان السجل يبقى فيه محتوى */
  function primeStartup() {
    runReminders();
    db.notifications.forEach(function (n, i) { n.read = i % 3 !== 0; });
  }

  function buildSeed() {
    if (typeof window !== 'undefined' && window.AIRLINE_DATA && Array.isArray(window.AIRLINE_DATA.employees)) {
      return buildFromFile();
    }
    return buildDemo();
  }

  /* ------------------------- مرفقات الشهادات (صور / PDF) ------------------------- */

  var ATT_FILE_RE = /^data:(?:image\/(?:png|jpe?g|webp|gif|bmp|avif)|application\/pdf);base64,/i;
  var ATT_THUMB_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,/i;

  function sanitizeAttachment(a, sink) {
    if (!a || typeof a !== 'object' || !a.id) return null;
    var out = {
      id: String(a.id),
      name: String(a.name || 'Certificate image'),
      type: String(a.type || 'image/jpeg'),
      size: Math.max(0, Number(a.size) || 0),
      addedAt: a.addedAt || new Date().toISOString()
    };
    if (a.width) out.width = Math.max(0, Number(a.width) || 0);
    if (a.height) out.height = Math.max(0, Number(a.height) || 0);
    if (typeof a.thumb === 'string' && ATT_THUMB_RE.test(a.thumb)) out.thumb = a.thumb;
    if (sink && typeof a.data === 'string' && ATT_FILE_RE.test(a.data)) {
      sink.push({ id: out.id, dataUrl: a.data });
    }
    return out;
  }

  function sanitizeAttachments(list, sink) {
    if (!Array.isArray(list)) return [];
    var seen = {}, out = [];
    list.forEach(function (a) {
      var clean = sanitizeAttachment(a, sink);
      if (!clean || seen[clean.id]) return;
      seen[clean.id] = true;
      out.push(clean);
    });
    return out;
  }

  function addAttachment(recordId, att) {
    var rec = findRecord(recordId);
    if (!rec) return null;
    var clean = sanitizeAttachment(att, null);
    if (!clean) return null;
    if (!Array.isArray(rec.attachments)) rec.attachments = [];
    rec.attachments.push(clean);
    save();
    return clean;
  }

  function removeAttachment(recordId, attId) {
    var rec = findRecord(recordId);
    if (!rec || !Array.isArray(rec.attachments)) return null;
    var removed = null;
    rec.attachments = rec.attachments.filter(function (a) {
      if (a.id === attId) { removed = a; return false; }
      return true;
    });
    if (removed) save();
    return removed;
  }

  function attachmentIds() {
    var ids = [];
    if (!db) return ids;
    db.records.forEach(function (r) {
      (r.attachments || []).forEach(function (a) { ids.push(a.id); });
    });
    return ids;
  }

  function takePendingFiles() {
    var list = pendingFiles;
    pendingFiles = [];
    return list;
  }

  function normalize(parsed) {
    pendingFiles = [];
    var out = {
      version: VERSION,
      employees: Array.isArray(parsed.employees) ? parsed.employees : [],
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      records: Array.isArray(parsed.records) ? parsed.records : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      settings: freshSettings()
    };
    if (parsed.settings) {
      if (Array.isArray(parsed.settings.milestones) && parsed.settings.milestones.length) {
        out.settings.milestones = parsed.settings.milestones
          .filter(function (m) { return typeof m === 'number' && m >= 0; })
          .sort(function (a, b) { return b - a; });
        if (!out.settings.milestones.length) out.settings.milestones = DEFAULT_MILESTONES.slice();
      }
      if (parsed.settings.theme === 'light' || parsed.settings.theme === 'dark') out.settings.theme = parsed.settings.theme;
      out.settings.browserNotif = !!parsed.settings.browserNotif;
    }
    out.records.forEach(function (r) {
      if (!r.fired || typeof r.fired !== 'object') r.fired = {};
      r.expiredFired = !!r.expiredFired;
      // Backups embed each attachment's bytes as `data`; pull them out for File storage
      r.attachments = sanitizeAttachments(r.attachments, pendingFiles);
    });
    return out;
  }

  /* ------------------------- حفظ وتحميل ------------------------- */

  function save() {
    if (!db) return;
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* التخزين غير متاح */ }
    try {
      if (typeof document !== 'undefined' && typeof CustomEvent === 'function') {
        document.dispatchEvent(new CustomEvent('fta:saved'));
      }
    } catch (e2) { /* تجاهل */ }
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* تجاهل */ }

    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.employees) && Array.isArray(parsed.courses) && Array.isArray(parsed.records)) {
          db = normalize(parsed);
          return;
        }
      } catch (e) { /* ملف تالف — نعيد التوليد */ }
    }

    buildSeed();
    save();
  }

  function init() {
    load();
    return runReminders();
  }

  /* ------------------------- التذكيرات ------------------------- */

  function notifMessage(r, emp, course, kind, milestone, d) {
    if (kind === 'expired') {
      return 'Certificate "' + course.name + '" for ' + emp.name + ' expired ' + Math.abs(d) + ' days ago — renew immediately';
    }
    if (milestone === 0) {
      return 'Certificate "' + course.name + '" for ' + emp.name + ' expires today';
    }
    return 'Certificate "' + course.name + '" for ' + emp.name + ' expires in ' + milestoneLabel(milestone) + ' (' + d + (d === 1 ? ' day left)' : ' days left)');
  }

  function pushNotif(r, kind, milestone, d) {
    var emp = findEmployee(r.employeeId), course = findCourse(r.courseId);
    if (!emp || !course) return null;
    var n = {
      id: uid('ntf'),
      at: new Date().toISOString(),
      recordId: r.id,
      employeeId: r.employeeId,
      courseId: r.courseId,
      kind: kind,
      milestone: milestone,
      daysLeft: d,
      read: false,
      message: notifMessage(r, emp, course, kind, milestone, d)
    };
    db.notifications.unshift(n);
    return n;
  }

  /* بيمشي على كل الشهادات و يولّد تذكير جديد لكل مرحلة اتخطت لأول مرة */
  function runReminders() {
    if (!db) return [];
    var ms = db.settings.milestones.slice().sort(function (a, b) { return b - a; });
    var created = [];

    db.records.forEach(function (r) {
      var d = daysLeft(r.expiryAt);
      r.fired = r.fired || {};

      if (d < 0) {
        if (!r.expiredFired) {
          r.expiredFired = true;
          var n1 = pushNotif(r, 'expired', null, d);
          if (n1) created.push(n1);
        }
        return;
      }

      var reached = ms.filter(function (m) { return d <= m; });
      if (!reached.length) return;

      var pending = reached.filter(function (m) { return !r.fired[m]; });
      if (!pending.length) return;

      // كل المراحل اللي اتخطت بتتحسب "اتبعتت"، وبننبّه على أقرب واحدة بس
      reached.forEach(function (m) { r.fired[m] = true; });
      var urgent = Math.min.apply(null, pending);
      var n2 = pushNotif(r, 'milestone', urgent, d);
      if (n2) created.push(n2);
    });

    if (created.length) {
      if (db.notifications.length > 300) db.notifications.length = 300;
      save();
    }
    return created;
  }

  function markRead(id) {
    db.notifications.forEach(function (n) { if (n.id === id) n.read = true; });
    save();
  }

  function markAllRead() {
    db.notifications.forEach(function (n) { n.read = true; });
    save();
  }

  function clearNotifications() {
    db.notifications = [];
    save();
  }

  /* ------------------------- قراءات محسوبة ------------------------- */

  function recordsMeta() {
    var emps = {}, crs = {};
    db.employees.forEach(function (e) { emps[e.id] = e; });
    db.courses.forEach(function (c) { crs[c.id] = c; });

    return db.records.map(function (r) {
      var d = daysLeft(r.expiryAt);
      var status = d < 0 ? 'expired' : (d <= maxMilestone() ? 'expiring' : 'valid');
      var reached = d < 0 ? [] : reachedMilestones(d);
      var milestone = reached.length ? reached[0] : null;
      return {
        id: r.id,
        employeeId: r.employeeId,
        courseId: r.courseId,
        completedAt: r.completedAt,
        expiryAt: r.expiryAt,
        certNo: r.certNo || '',
        notes: r.notes || '',
        attachments: Array.isArray(r.attachments) ? r.attachments : [],
        fired: r.fired || {},
        expiredFired: !!r.expiredFired,
        employee: emps[r.employeeId] || null,
        course: crs[r.courseId] || null,
        daysLeft: d,
        status: status,
        milestone: milestone
      };
    });
  }

  function globalStats() {
    var meta = recordsMeta();
    var s = { employees: db.employees.length, courses: db.courses.length, total: meta.length, valid: 0, expiring: 0, expired: 0 };
    meta.forEach(function (r) { s[r.status] += 1; });
    s.due = s.expiring + s.expired;
    return s;
  }

  function employeeStats(empId) {
    var meta = recordsMeta().filter(function (r) { return r.employeeId === empId; });
    var s = { total: meta.length, valid: 0, expiring: 0, expired: 0 };
    meta.forEach(function (r) { s[r.status] += 1; });
    s.due = s.expiring + s.expired;
    return s;
  }

  function upcomingByMonth(n) {
    var today = new Date();
    var out = [];
    for (var i = 0; i < n; i++) {
      var d = new Date(today.getFullYear(), today.getMonth() + i, 1);
      var key = d.getFullYear() + '-' + pad2(d.getMonth() + 1);
      var count = db.records.filter(function (r) { return String(r.expiryAt).slice(0, 7) === key; }).length;
      out.push({ key: key, label: MONTHS_AR[d.getMonth()], value: count });
    }
    return out;
  }

  function departments() {
    var list = [];
    db.employees.forEach(function (e) {
      var d = e.department || 'Unspecified';
      if (list.indexOf(d) === -1) list.push(d);
    });
    return list;
  }

  function deptStats() {
    var meta = recordsMeta();
    return departments().map(function (dept) {
      var emps = db.employees.filter(function (e) { return (e.department || 'Unspecified') === dept; });
      var ids = {};
      emps.forEach(function (e) { ids[e.id] = true; });
      var recs = meta.filter(function (r) { return ids[r.employeeId]; });
      var due = recs.filter(function (r) { return r.status !== 'valid'; }).length;
      return { department: dept, employees: emps.length, total: recs.length, due: due };
    }).sort(function (a, b) { return b.employees - a.employees; });
  }

  function courseUsage(courseId) {
    return db.records.filter(function (r) { return r.courseId === courseId; }).length;
  }

  /* ------------------------- عمليات CRUD ------------------------- */

  var EMPLOYEE_FIELDS = ['code', 'name', 'role', 'department', 'base', 'email', 'phone', 'hireDate',
    'licenseNo', 'nationalId', 'passportNo', 'passportExpiry', 'address', 'lastFlight', 'selfDefense', 'ccRef'];

  function addEmployee(data) {
    var emp = { id: uid('emp') };
    EMPLOYEE_FIELDS.forEach(function (k) {
      emp[k] = data[k] == null ? '' : (typeof data[k] === 'string' ? data[k].trim() : data[k]);
    });
    if (!emp.department) emp.department = 'Unspecified';
    db.employees.push(emp);
    save();
    return emp;
  }

  function updateEmployee(id, data) {
    var emp = findEmployee(id);
    if (!emp) return null;
    EMPLOYEE_FIELDS.forEach(function (k) {
      if (data[k] !== undefined) emp[k] = typeof data[k] === 'string' ? data[k].trim() : data[k];
    });
    save();
    return emp;
  }

  function deleteEmployee(id) {
    var recIds = {};
    db.records = db.records.filter(function (r) {
      if (r.employeeId === id) { recIds[r.id] = true; return false; }
      return true;
    });
    db.employees = db.employees.filter(function (e) { return e.id !== id; });
    db.notifications = db.notifications.filter(function (n) {
      return n.employeeId !== id && !recIds[n.recordId];
    });
    save();
  }

  function addCourse(data) {
    var course = {
      id: uid('crs'),
      code: (data.code || '').trim(),
      name: (data.name || '').trim(),
      authority: (data.authority || '').trim(),
      validityMonths: Math.max(1, parseInt(data.validityMonths, 10) || 12),
      mandatory: !!data.mandatory,
      category: data.category === 'document' ? 'document' : 'training'
    };
    db.courses.push(course);
    save();
    return course;
  }

  function updateCourse(id, data) {
    var c = findCourse(id);
    if (!c) return null;
    if (data.code !== undefined) c.code = String(data.code).trim();
    if (data.name !== undefined) c.name = String(data.name).trim();
    if (data.authority !== undefined) c.authority = String(data.authority).trim();
    if (data.validityMonths !== undefined) c.validityMonths = Math.max(1, parseInt(data.validityMonths, 10) || c.validityMonths);
    if (data.mandatory !== undefined) c.mandatory = !!data.mandatory;
    if (data.category !== undefined) c.category = data.category === 'document' ? 'document' : 'training';
    save();
    return c;
  }

  function deleteCourse(id) {
    var used = courseUsage(id);
    if (used > 0) return { ok: false, reason: 'used', used: used };
    db.courses = db.courses.filter(function (c) { return c.id !== id; });
    save();
    return { ok: true };
  }

  function addRecord(data) {
    var course = findCourse(data.courseId);
    if (!course) return null;
    var completed = data.completedAt || todayISO();
    var expiry = data.expiryAt || addMonths(completed, course.validityMonths);
    var rec = {
      id: uid('rec'),
      employeeId: data.employeeId,
      courseId: data.courseId,
      completedAt: completed,
      expiryAt: expiry,
      certNo: (data.certNo || '').trim(),
      notes: (data.notes || '').trim(),
      attachments: [],
      fired: {},
      expiredFired: false
    };
    db.records.push(rec);
    save();
    return rec;
  }

  function resetRecordFlags(rec) {
    rec.fired = {};
    rec.expiredFired = false;
  }

  function updateRecord(id, data) {
    var rec = findRecord(id);
    if (!rec) return null;
    var course = findCourse(rec.courseId);
    if (data.completedAt !== undefined) rec.completedAt = data.completedAt;
    if (data.certNo !== undefined) rec.certNo = String(data.certNo).trim();
    if (data.notes !== undefined) rec.notes = String(data.notes).trim();

    var newExpiry = data.expiryAt;
    if (!newExpiry && data.completedAt && course) {
      newExpiry = addMonths(data.completedAt, course.validityMonths);
    }
    if (newExpiry && newExpiry !== rec.expiryAt) {
      rec.expiryAt = newExpiry;
      resetRecordFlags(rec);
    }
    save();
    return rec;
  }

  function renewRecord(id, completedAt, certNo) {
    var rec = findRecord(id);
    if (!rec) return null;
    var course = findCourse(rec.courseId);
    if (!course) return null;
    rec.completedAt = completedAt || todayISO();
    rec.expiryAt = addMonths(rec.completedAt, course.validityMonths);
    if (certNo !== undefined && certNo !== null) rec.certNo = String(certNo).trim();
    resetRecordFlags(rec);
    save();
    return rec;
  }

  function deleteRecord(id) {
    db.records = db.records.filter(function (r) { return r.id !== id; });
    db.notifications = db.notifications.filter(function (n) { return n.recordId !== id; });
    save();
  }

  /* ------------------------- الإعدادات والنسخ الاحتياطي ------------------------- */

  function setTheme(theme) {
    db.settings.theme = theme === 'light' ? 'light' : 'dark';
    save();
  }

  function setBrowserNotif(on) {
    db.settings.browserNotif = !!on;
    save();
  }

  function setMilestones(arr) {
    var clean = [];
    arr.forEach(function (m) {
      m = parseInt(m, 10);
      if (!isNaN(m) && m >= 0 && clean.indexOf(m) === -1) clean.push(m);
    });
    clean.sort(function (a, b) { return b - a; });
    if (!clean.length) clean = DEFAULT_MILESTONES.slice();
    db.settings.milestones = clean;
    save();
    return runReminders();
  }

  function exportJSON() {
    return JSON.stringify(db, null, 2);
  }

  /* Backup with every attachment's bytes embedded (when available in the local mirror) */
  function exportJSON() {
    var out = {
      version: db.version,
      settings: db.settings,
      employees: db.employees,
      courses: db.courses,
      notifications: db.notifications,
      records: db.records.map(function (r) {
        var rec = {};
        Object.keys(r).forEach(function (k) { rec[k] = r[k]; });
        rec.attachments = (r.attachments || []).map(function (a) {
          var copy = {};
          Object.keys(a).forEach(function (k) { copy[k] = a[k]; });
          var data = Files.getDataUrlSync(a.id);
          if (data) copy.data = data;
          return copy;
        });
        return rec;
      })
    };
    return JSON.stringify(out, null, 2);
  }

  function importJSON(text) {
    try {
      var parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.employees) || !Array.isArray(parsed.courses) || !Array.isArray(parsed.records)) return false;
      db = normalize(parsed);
      save();
      return true;
    } catch (e) {
      return false;
    }
  }

  function resetDemo() {
    buildSeed();
    save();
  }

  return {
    DEPARTMENTS: DEPARTMENTS,
    BASES: BASES,
    ROLES: ROLES,
    COURSE_CATEGORIES: COURSE_CATEGORIES,
    DEPT_ROLES: DEPT_ROLES,
    DEFAULT_MILESTONES: DEFAULT_MILESTONES,
    MONTHS_AR: MONTHS_AR,

    init: init,
    data: function () { return db; },
    save: save,

    addEmployee: addEmployee,
    updateEmployee: updateEmployee,
    deleteEmployee: deleteEmployee,
    addCourse: addCourse,
    updateCourse: updateCourse,
    deleteCourse: deleteCourse,
    addRecord: addRecord,
    updateRecord: updateRecord,
    renewRecord: renewRecord,
    deleteRecord: deleteRecord,
    addAttachment: addAttachment,
    removeAttachment: removeAttachment,
    attachmentIds: attachmentIds,
    takePendingFiles: takePendingFiles,
    uid: uid,

    setTheme: setTheme,
    setBrowserNotif: setBrowserNotif,
    setMilestones: setMilestones,
    exportJSON: exportJSON,
    importJSON: importJSON,
    resetDemo: resetDemo,

    runReminders: runReminders,
    markRead: markRead,
    markAllRead: markAllRead,
    clearNotifications: clearNotifications,

    recordsMeta: recordsMeta,
    globalStats: globalStats,
    employeeStats: employeeStats,
    upcomingByMonth: upcomingByMonth,
    deptStats: deptStats,
    departments: departments,
    courseUsage: courseUsage,

    findEmployee: findEmployee,
    findCourse: findCourse,
    findRecord: findRecord,

    todayISO: todayISO,
    addDays: addDays,
    addMonths: addMonths,
    daysLeft: daysLeft,
    dayDiff: dayDiff,
    parseISO: parseISO,
    toISO: toISO,
    fmtDateLong: fmtDateLong,
    milestoneLabel: milestoneLabel,
    maxMilestone: maxMilestone
  };
})();
