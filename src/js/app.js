/* =========================================================
   App — منطق نظام التدريب والتأهيل لطاقم الطيران
   ========================================================= */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var esc = UI.esc;
  var icon = UI.icon;

  var state = {
    view: 'overview',
    empSearch: '', empDept: 'all', empPage: 1, empPageSize: 8,
    recSearch: '', recStatus: 'all', recCourse: 'all',
    recSort: { key: 'daysLeft', dir: 'asc' }, recPage: 1, recPageSize: 8,
    alertTab: 'active'
  };

  var profileOpenId = null;

  function plural(n, one, many) {
    return UI.fmtNum(n) + ' ' + (Math.abs(n) === 1 ? one : many);
  }

  /* ============================ عام ============================ */

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
    var btn = $('#themeBtn');
    if (btn) btn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
  }

  function syncSwitch(btn, on) {
    if (!btn) return;
    btn.classList.toggle('on', !!on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  }

  function updateBadges() {
    var db = Store.data();
    if (!db) return;
    var unread = db.notifications.filter(function (n) { return !n.read; }).length;
    var due = Store.globalStats().due;

    var bell = $('#bellCount');
    if (bell) { bell.hidden = unread === 0; bell.textContent = unread > 99 ? '99+' : String(unread); }

    var nav = $('#navAlertCount');
    if (nav) { nav.hidden = due === 0; nav.textContent = due > 99 ? '99+' : String(due); }

    var sb = $('#sidebarMilestones');
    if (sb) sb.textContent = db.settings.milestones.slice(0, 3).map(Store.milestoneLabel).join(' ← ') + ' ← …';
  }

  function notifyBrowser(n) {
    var settings = Store.data().settings;
    if (!settings.browserNotif || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    try {
      new Notification('Certificate Reminder — Training Tracker', { body: n.message, tag: n.recordId + ':' + n.kind + ':' + n.milestone });
    } catch (e) { /* تجاهل */ }
  }

  function afterDataChange(created) {
    updateBadges();
    var list = created || [];
    list.slice(0, 3).forEach(function (n) {
      UI.toast(n.message, n.kind === 'expired' ? 'danger' : 'warn');
      notifyBrowser(n);
    });
    if (list.length > 3) {
      UI.toast('And ' + (list.length - 3) + ' more new reminders — check the Alerts page', 'info');
    }
  }

  function openSidebar() {
    var sb = $('#sidebar'), ov = $('#overlay');
    if (sb) sb.classList.add('open');
    if (ov) ov.classList.add('show');
  }

  function closeSidebar() {
    var sb = $('#sidebar'), ov = $('#overlay');
    if (sb) sb.classList.remove('open');
    if (ov) ov.classList.remove('show');
  }

  /* ============================ Dashboard ============================ */

  function kpiCard(o) {
    return `<article class="card kpi">
      <div class="kpi-top"><span class="chip ${o.tone}">${icon(o.icon)}</span><span class="muted">${o.label}</span></div>
      <div class="kpi-value">${o.value}</div>
      <div class="kpi-sub">${o.sub}</div>
    </article>`;
  }

  function renderOverview() {
    var s = Store.globalStats();
    var maxMs = Store.maxMilestone();
    var meta = Store.recordsMeta();
    var urgent = meta.filter(function (r) { return r.status !== 'valid' && r.employee && r.course; })
      .sort(function (a, b) { return a.daysLeft - b.daysLeft; }).slice(0, 6);
    var depts = Store.deptStats();

    var urgentHtml = urgent.length
      ? `<ul class="mini-list">` + urgent.map(function (r) {
          return `<li>
            ${UI.avatar(r.employee.name, 'sm')}
            <div class="mini-main"><strong>${esc(r.employee.name)}</strong><span class="muted small">${esc(r.course.name)}</span></div>
            <div class="mini-end">
              <span class="days ${UI.daysTone(r.daysLeft)}">${UI.daysText(r.daysLeft)}</span>
              <span class="muted small">${UI.fmtDate(r.expiryAt)}</span>
            </div>
          </li>`;
        }).join('') + `</ul>`
      : `<div class="empty">${icon('check')}<strong>All clear</strong><span class="small">No certificates are nearing expiry right now</span></div>`;

    var deptHtml = depts.length
      ? `<div class="dept-list">` + depts.map(function (d) {
          var pct = d.total ? Math.round(d.due / d.total * 100) : 0;
          var tone = pct >= 60 ? 'danger' : (pct > 0 ? 'warn' : 'ok');
          return `<div class="dept-row">
            <span class="dept-name" title="${esc(d.department)}">${esc(d.department)}</span>
            <div class="bar-track"><div class="bar-fill ${tone}" style="width:${pct}%"></div></div>
            <span class="dept-meta"><strong>${UI.fmtNum(d.due)}</strong> / ${UI.fmtNum(d.total)}</span>
          </div>`;
        }).join('') + `</div>`
      : `<div class="empty">${icon('users')}<span class="small">No employees registered yet</span></div>`;

    return `
    <div class="view-head">
      <div><h1>Dashboard</h1><p class="muted">A quick look at crew certificates, courses and renewal status</p></div>
      <div class="view-head-actions">
        <button class="btn ghost" data-nav="alerts">${icon('bell')} Active Alerts</button>
        <button class="btn primary" data-action="add-rec">${icon('plus')} Add Certificate</button>
      </div>
    </div>

    <section class="kpis">
      ${kpiCard({ label: 'Employees', value: UI.fmtNum(s.employees), sub: plural(s.courses, 'certificate type', 'certificate types') + ' in the catalog', icon: 'users', tone: 'violet' })}
      ${kpiCard({ label: 'Total Certificates', value: UI.fmtNum(s.total), sub: 'recorded across all employees', icon: 'award', tone: 'cyan' })}
      ${kpiCard({ label: 'Valid Certificates', value: UI.fmtNum(s.valid), sub: 'More than ' + maxMs + ' days to expiry', icon: 'shield', tone: 'green' })}
      ${kpiCard({ label: 'Expiring Soon', value: UI.fmtNum(s.expiring), sub: 'Within the next ' + maxMs + ' days', icon: 'clock', tone: 'amber' })}
      ${kpiCard({ label: 'Expired Certificates', value: UI.fmtNum(s.expired), sub: 'need immediate renewal', icon: 'alert', tone: 'red' })}
    </section>

    <section class="grid-2">
      <article class="card">
        <div class="card-head">
          <div><h3>Certificates Expiring in the Next 6 Months</h3><p class="muted small">Number of certificates expiring each month</p></div>
          <span class="legend"><i class="dot" style="background:#ff2e88"></i> Certificates</span>
        </div>
        <div class="chart" id="chart-expiry-months" style="height:260px"></div>
      </article>
      <article class="card">
        <div class="card-head"><div><h3>Certificate Status</h3><p class="muted small">Breakdown of all registered certificates</p></div></div>
        <div class="donut" id="chart-status"></div>
      </article>
    </section>

    <section class="grid-2">
      <article class="card">
        <div class="card-head">
          <div><h3>Urgent Reminders</h3><p class="muted small">Certificates closest to expiry, or already expired</p></div>
          <button class="link" data-nav="alerts">View all</button>
        </div>
        ${urgentHtml}
      </article>
      <article class="card">
        <div class="card-head"><div><h3>Follow-up by Department</h3><p class="muted small">Certificates needing attention out of each department's total</p></div></div>
        ${deptHtml}
      </article>
    </section>`;
  }

  function mountOverview() {
    var s = Store.globalStats();
    Charts.bars($('#chart-expiry-months'), Store.upcomingByMonth(6), {
      color: '#ff2e88',
      format: function (v) { return plural(v, 'certificate', 'certificates'); }
    });
    Charts.donut($('#chart-status'), [
      { label: 'Valid', value: s.valid, color: '#34d399' },
      { label: 'Expiring Soon', value: s.expiring, color: '#fbbf24' },
      { label: 'Expired', value: s.expired, color: '#ff5a6e' }
    ], {
      format: function (v) { return plural(v, 'certificate', 'certificates'); },
      centerTitle: UI.fmtNum(s.total),
      centerSub: 'Total Certificates'
    });
  }

  /* ============================ الموظفون ============================ */

  function filteredEmployees() {
    var q = state.empSearch.trim().toLowerCase();
    var list = Store.data().employees.slice();
    if (q) {
      list = list.filter(function (e) {
        return [e.name, e.code, e.role, e.department, e.email, e.phone].join(' ').toLowerCase().indexOf(q) !== -1;
      });
    }
    if (state.empDept !== 'all') {
      list = list.filter(function (e) { return (e.department || 'Unspecified') === state.empDept; });
    }
    list.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'en'); });
    return list;
  }

  function empCountsHtml(e) {
    var st = Store.employeeStats(e.id);
    if (!st.total) return '<span class="count-pill none">No certificates</span>';
    var out = [];
    if (st.valid) out.push('<span class="count-pill ok" title="Valid">' + st.valid + '</span>');
    if (st.expiring) out.push('<span class="count-pill amber" title="Expiring Soon">' + st.expiring + '</span>');
    if (st.expired) out.push('<span class="count-pill danger" title="Expired">' + st.expired + '</span>');
    return '<span class="emp-counts">' + out.join('') + '</span>';
  }

  function employeesTableHtml() {
    var rows = filteredEmployees();
    var pageRows = rows;

    var body = pageRows.length ? pageRows.map(function (e) {
      return `<tr>
        <td><div class="cell-user">${UI.avatar(e.name)}<div><strong>${esc(e.name)}</strong><span class="muted small">${e.code ? 'ID: ' + esc(e.code) : 'No ID'}</span></div></div></td>
        <td>${esc(e.role || '—')}</td>
        <td>${esc(e.department || 'Unspecified')}</td>
        <td>${empCountsHtml(e)}</td>
        <td class="actions">
          <button class="icon-btn sm" data-action="profile" data-id="${e.id}" title="Employee profile">${icon('eye')}</button>
          <button class="icon-btn sm" data-action="edit-emp" data-id="${e.id}" title="Edit">${icon('pencil')}</button>
          <button class="icon-btn sm danger" data-action="del-emp" data-id="${e.id}" title="Delete">${icon('trash')}</button>
        </td>
      </tr>`;
    }).join('') : `<tr class="empty-row"><td colspan="5"><div class="empty">${icon('users')}<strong>No matching employees</strong><span class="small">Try adjusting your search or filter</span></div></td></tr>`;

    return `<div class="table-wrap"><table class="table">
      <thead><tr><th>Employee</th><th>Job Title</th><th>Department</th><th>Certificates</th><th>Actions</th></tr></thead>
      <tbody>${body}</tbody>
    </table></div>
    <div class="table-foot">
      <span class="muted small">${plural(rows.length, 'employee', 'employees')}</span>
    </div>`;
  }

  function renderEmployees() {
    var depts = Store.departments();
    var opts = '<option value="all">All Departments</option>' + depts.map(function (d) {
      return '<option value="' + esc(d) + '"' + (state.empDept === d ? ' selected' : '') + '>' + esc(d) + '</option>';
    }).join('');

    return `<div class="view-head">
      <div><h1>Employees</h1><p class="muted">Crew details and certificates — ${plural(Store.data().employees.length, 'employee', 'employees')}</p></div>
      <div class="view-head-actions"><button class="btn ghost" data-action="export-xlsx">${icon('sheet')} Export Excel</button><button class="btn primary" data-action="add-emp">${icon('plus')} Add Employee</button></div>
    </div>
    <article class="card">
      <div class="toolbar">
        <label class="search-field">${icon('search')}<input id="empSearch" type="search" placeholder="Search by name, ID, job title..." value="${esc(state.empSearch)}" /></label>
        <select id="empDept" class="select">${opts}</select>
      </div>
      <div id="employees-table">${employeesTableHtml()}</div>
    </article>`;
  }

  function refreshEmployeesTable() {
    var box = $('#employees-table');
    if (box) box.innerHTML = employeesTableHtml();
  }

  /* ============================ الشهادات والدورات ============================ */

  function filteredRecords() {
    var q = state.recSearch.trim().toLowerCase();
    var list = Store.recordsMeta();

    if (q) {
      list = list.filter(function (r) {
        var hay = (r.employee ? r.employee.name + ' ' + r.employee.code + ' ' + r.employee.department : '') + ' ' +
          (r.course ? r.course.name + ' ' + r.course.code : '') + ' ' + (r.certNo || '');
        return hay.toLowerCase().indexOf(q) !== -1;
      });
    }
    if (state.recStatus !== 'all') list = list.filter(function (r) { return r.status === state.recStatus; });
    if (state.recCourse !== 'all') list = list.filter(function (r) { return r.courseId === state.recCourse; });

    var key = state.recSort.key;
    var dir = state.recSort.dir === 'asc' ? 1 : -1;
    return list.sort(function (a, b) {
      if (key === 'employee') return String(a.employee ? a.employee.name : '').localeCompare(String(b.employee ? b.employee.name : ''), 'en') * dir;
      if (key === 'course') return String(a.course ? a.course.name : '').localeCompare(String(b.course ? b.course.name : ''), 'en') * dir;
      if (key === 'expiry') return String(a.expiryAt).localeCompare(String(b.expiryAt)) * dir;
      return (a.daysLeft - b.daysLeft) * dir;
    });
  }

  function sortArrow(key) {
    if (state.recSort.key !== key) return '';
    return state.recSort.dir === 'asc' ? ' ↑' : ' ↓';
  }

  function recordsTableHtml() {
    var rows = filteredRecords();
    var pageRows = rows;

    var th = function (key, label) {
      return `<th><button class="th-sort" data-rec-sort="${key}">${label}${sortArrow(key)}</button></th>`;
    };

    var body = pageRows.length ? pageRows.map(function (r) {
      var emp = r.employee || { name: '—', department: '' };
      var crs = r.course || { name: '—', code: '', authority: '' };
      var msText = r.milestone !== null && r.milestone !== undefined && r.status !== 'expired'
        ? `<span class="muted small">Reminder: ${Store.milestoneLabel(r.milestone)}</span>` : '';
      var attN = r.attachments ? r.attachments.length : 0;
      var attBtn = attN
        ? `<button class="icon-btn sm att-btn" type="button" data-action="gallery" data-id="${r.id}" title="${plural(attN, 'file', 'files')} attached — view images" aria-label="View attached files (${attN})">${icon('image')}<span class="att-count">${attN}</span></button>`
        : '';
      return `<tr>
        <td><div class="cell-user">${UI.avatar(emp.name, 'sm')}<div><strong>${esc(emp.name)}</strong><span class="muted small">${esc(emp.department || '')}</span></div></div></td>
        <td><div class="cell-course"><strong>${esc(crs.name)}</strong><span class="muted small">${esc(crs.code || '')}${crs.authority ? ' · ' + esc(crs.authority) : ''}</span></div></td>
        <td><div class="cell-stack">
          <span class="num">${UI.fmtDate(r.expiryAt)}</span>
          ${r.completedAt ? `<span class="muted small">Completed: ${UI.fmtDate(r.completedAt)}</span>` : ''}
        </div></td>
        <td><span class="days ${UI.daysTone(r.daysLeft)}">${UI.daysText(r.daysLeft)}</span></td>
        <td><div class="cell-stack">${UI.statusBadge(r.status)}${msText}</div></td>
        <td class="actions">
          ${attBtn}
          <button class="btn renew sm" data-action="renew" data-id="${r.id}">${icon('rotate')} Renew</button>
          <button class="icon-btn sm" data-action="edit-rec" data-id="${r.id}" title="Edit">${icon('pencil')}</button>
          <button class="icon-btn sm danger" data-action="del-rec" data-id="${r.id}" title="Delete">${icon('trash')}</button>
        </td>
      </tr>`;
    }).join('') : `<tr class="empty-row"><td colspan="6"><div class="empty">${icon('award')}<strong>No matching certificates</strong><span class="small">Try adjusting your search or filters</span></div></td></tr>`;

    return `<div class="table-wrap"><table class="table">
      <thead><tr>
        ${th('employee', 'Employee')}
        ${th('course', 'Course / Certificate')}
        ${th('expiry', 'Expiry Date')}
        ${th('daysLeft', 'Remaining')}
        <th>Status</th>
        <th>Actions</th>
      </tr></thead>
      <tbody>${body}</tbody>
    </table></div>
    <div class="table-foot">
      <span class="muted small">${plural(rows.length, 'certificate', 'certificates')}</span>
    </div>`;
  }

  function renderRecords() {
    var db = Store.data();
    var courseOpts = '<option value="all">All Courses & Certificates</option>' + db.courses.slice()
      .sort(function (a, b) { return a.name.localeCompare(b.name, 'en'); })
      .map(function (c) {
        return '<option value="' + c.id + '"' + (state.recCourse === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
      }).join('');

    var statusOpts = [['all', 'All Statuses'], ['expired', 'Expired'], ['expiring', 'Expiring Soon'], ['valid', 'Valid']]
      .map(function (o) {
        return '<option value="' + o[0] + '"' + (state.recStatus === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('');

    return `<div class="view-head">
      <div><h1>Certificates & Courses</h1><p class="muted">All crew certificates and expiry dates — ${plural(db.records.length, 'certificate', 'certificates')}</p></div>
      <div class="view-head-actions"><button class="btn primary" data-action="add-rec">${icon('plus')} Add Certificate</button></div>
    </div>
    <article class="card">
      <div class="toolbar">
        <label class="search-field">${icon('search')}<input id="recSearch" type="search" placeholder="Search by employee, course, certificate no..." value="${esc(state.recSearch)}" /></label>
        <select id="recStatus" class="select">${statusOpts}</select>
        <select id="recCourse" class="select" style="max-width:260px">${courseOpts}</select>
      </div>
      <div id="records-table">${recordsTableHtml()}</div>
    </article>`;
  }

  function refreshRecordsTable() {
    var box = $('#records-table');
    if (box) box.innerHTML = recordsTableHtml();
  }

  /* ============================ Course Catalog ============================ */

  function renderCourses() {
    var db = Store.data();
    var courses = db.courses.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'en'); });

    var cards = courses.length ? courses.map(function (c) {
      var used = Store.courseUsage(c.id);
      var isDoc = c.category === 'document';
      return `<article class="card course-card">
        <div class="course-top">
          <span class="chip ${isDoc ? 'amber' : 'violet'}">${icon(isDoc ? 'id' : 'book')}</span>
          <span class="pill ${isDoc ? '' : 'violet'}">${isDoc ? 'Document / License' : 'Training Course'}</span>
        </div>
        <div>
          <h3>${esc(c.name)}</h3>
          <span class="course-code">${esc(c.code || '')}${c.authority ? ' · ' + esc(c.authority) : ''}</span>
        </div>
        <div class="course-meta">
          <span class="pill">${icon('rotate')} Validity: ${UI.fmtNum(c.validityMonths)} months</span>
          ${c.mandatory ? `<span class="pill violet">Mandatory</span>` : `<span class="pill">Optional</span>`}
        </div>
        <div class="course-foot">
          <span class="course-usage">${icon('users')} <strong>${UI.fmtNum(used)}</strong> ${used === 1 ? 'employee' : 'employees'}</span>
          <div class="course-actions">
            <button class="icon-btn sm" data-action="edit-course" data-id="${c.id}" title="Edit">${icon('pencil')}</button>
            <button class="icon-btn sm danger" data-action="del-course" data-id="${c.id}" title="Delete">${icon('trash')}</button>
          </div>
        </div>
      </article>`;
    }).join('') : `<div class="empty" style="grid-column:1/-1">${icon('book')}<strong>No courses in the catalog</strong><span class="small">Start by adding your first course</span></div>`;

    return `<div class="view-head">
      <div><h1>Course Catalog</h1><p class="muted">Course and certificate types with their validity periods — ${UI.fmtNum(courses.length)} types</p></div>
      <div class="view-head-actions"><button class="btn primary" data-action="add-course">${icon('plus')} Add Course</button></div>
    </div>
    <div class="courses-grid">${cards}</div>`;
  }

  /* ============================ التنبيهات ============================ */

  function alertsActiveHtml(due) {
    if (!due.length) {
      return `<div class="empty">${icon('check')}<strong>No active alerts</strong><span class="small">All certificates are valid and up to date</span></div>`;
    }
    var milestones = Store.data().settings.milestones.slice().sort(function (a, b) { return a - b; });
    var groups = [];

    var expired = due.filter(function (r) { return r.status === 'expired'; });
    if (expired.length) groups.push({ title: 'Expired — needs immediate renewal', color: 'var(--red)', rows: expired });

    milestones.forEach(function (m) {
      var rows = due.filter(function (r) { return r.status !== 'expired' && r.milestone === m; });
      if (!rows.length) return;
      var title = m === 0 ? 'Expires today' : Store.milestoneLabel(m) + ' or less remaining (' + m + (m === 1 ? ' day)' : ' days)');
      var color = m <= 30 ? '#ff8a5c' : 'var(--amber)';
      groups.push({ title: title, color: color, rows: rows });
    });

    return groups.map(function (g) {
      return `<div class="alert-group">
        <div class="alert-group-head"><span class="dot" style="background:${g.color}"></span><strong>${g.title}</strong><span class="muted">· ${plural(g.rows.length, 'certificate', 'certificates')}</span></div>
        ${g.rows.map(function (r) {
          var attN = r.attachments ? r.attachments.length : 0;
          return `<div class="rec-row">
            ${UI.avatar(r.employee.name, 'sm')}
            <div class="mini-main"><strong>${esc(r.employee.name)}</strong><span class="muted small">${esc(r.course.name)} · expires ${UI.fmtDate(r.expiryAt)}</span></div>
            <div class="mini-end"><span class="days ${UI.daysTone(r.daysLeft)}">${UI.daysText(r.daysLeft)}</span></div>
            <div class="rec-actions">
              ${attN ? `<button class="icon-btn sm att-btn" type="button" data-action="gallery" data-id="${r.id}" title="${plural(attN, 'file', 'files')} attached — view images" aria-label="View attached files (${attN})">${icon('image')}<span class="att-count">${attN}</span></button>` : ''}
              <button class="btn renew sm" data-action="renew" data-id="${r.id}">${icon('rotate')} Renew</button>
              <button class="icon-btn sm" data-action="profile" data-id="${r.employeeId}" title="Employee profile">${icon('eye')}</button>
            </div>
          </div>`;
        }).join('')}
      </div>`;
    }).join('');
  }

  function alertsHistoryHtml(db) {
    var list = db.notifications;
    if (!list.length) {
      return `<div class="empty">${icon('clock')}<strong>History is empty</strong><span class="small">New reminders will appear here as soon as a certificate nears expiry</span></div>`;
    }
    var unread = list.filter(function (n) { return !n.read; }).length;
    var items = list.map(function (n) {
      return `<button class="notif-item ${n.read ? '' : 'unread'}" ${n.read ? '' : 'data-action="read-notif"'} data-id="${n.id}">
        <span class="notif-icon ${n.kind === 'expired' ? 'danger' : 'warn'}">${icon(n.kind === 'expired' ? 'alert' : 'clock')}</span>
        <span class="notif-main"><p>${esc(n.message)}</p><span class="notif-time">${UI.fmtDateTime(n.at)} · ${UI.relTime(n.at)}</span></span>
        ${n.read ? '' : '<span class="notif-dot"></span>'}
      </button>`;
    }).join('');

    return `<div class="toolbar" style="justify-content:space-between">
        <span class="muted small">${UI.fmtNum(list.length)} reminders · ${UI.fmtNum(unread)} unread</span>
        <div class="data-actions">
          ${unread ? `<button class="btn ghost sm" data-action="mark-all-read">${icon('check')} Mark All as Read</button>` : ''}
          <button class="btn danger sm" data-action="clear-log">${icon('trash')} Clear History</button>
        </div>
      </div>
      <div class="notif-list">${items}</div>`;
  }

  function renderAlerts() {
    var db = Store.data();
    var due = Store.recordsMeta().filter(function (r) { return r.status !== 'valid' && r.employee && r.course; })
      .sort(function (a, b) { return a.daysLeft - b.daysLeft; });
    var unread = db.notifications.filter(function (n) { return !n.read; }).length;

    return `<div class="view-head">
      <div><h1>Alerts</h1><p class="muted">Certificate expiry reminders: 3 months → 2 months → 1 month → … down to expiry day</p></div>
      <div class="view-head-actions"><button class="btn ghost" data-nav="settings">${icon('sliders')} Reminder Schedule</button></div>
    </div>
    <article class="card">
      <div class="tabs">
        <button class="tab ${state.alertTab === 'active' ? 'active' : ''}" data-tab="active">${icon('bell')} Active Alerts <span class="tab-count">${UI.fmtNum(due.length)}</span></button>
        <button class="tab ${state.alertTab === 'history' ? 'active' : ''}" data-tab="history">${icon('clock')} Reminder History <span class="tab-count">${UI.fmtNum(unread)}</span></button>
      </div>
      ${state.alertTab === 'history' ? alertsHistoryHtml(db) : alertsActiveHtml(due)}
    </article>`;
  }

  /* ============================ الإعدادات ============================ */

  function renderSettings() {
    var db = Store.data();
    var s = Store.globalStats();
    var settings = db.settings;
    var milestones = settings.milestones.slice().sort(function (a, b) { return b - a; });

    var chips = milestones.map(function (m) {
      return `<span class="milestone-chip">${Store.milestoneLabel(m)} <span class="m-days">${m === 1 ? '1 day' : m + ' days'}</span>
        <button type="button" data-action="del-milestone" data-days="${m}" title="Remove milestone" aria-label="Remove ${m}-day milestone">${icon('x')}</button></span>`;
    }).join('');

    return `<div class="view-head"><div><h1>Settings</h1><p class="muted">Reminder schedule, appearance, and data backup</p></div></div>
    <section class="settings-grid">

      <article class="card span-2">
        <div class="card-head"><div><h3>Reminder Schedule</h3><p class="muted small">Each milestone fires once per certificate when its remaining days reach that threshold. Default: 3 months → 2 months → 1 month → 2 weeks → 1 week → 1 day → expiry day.</p></div></div>
        <div class="setting-row col">
          <div class="milestone-chips">${chips}</div>
          <div class="add-milestone">
            <input class="input" type="number" id="newMilestone" min="0" max="3650" placeholder="Number of days" />
            <button class="btn ghost sm" data-action="add-milestone">${icon('plus')} Add Milestone</button>
            <span class="muted small">e.g. 45 days · 180 days · 0 days (expiry day)</span>
          </div>
        </div>
      </article>

      <article class="card">
        <div class="card-head"><h3>Appearance</h3></div>
        <div class="setting-row">
          <div><strong>Dark Mode</strong><span class="muted small">Switch between dark and light theme</span></div>
          <button class="switch ${settings.theme === 'dark' ? 'on' : ''}" data-toggle="theme" role="switch" aria-checked="${settings.theme === 'dark'}" aria-label="Dark Mode"><span></span></button>
        </div>
      </article>

      <article class="card">
        <div class="card-head"><h3>Notifications</h3></div>
        <div class="setting-row">
          <div><strong>Browser Notifications</strong><span class="muted small">Desktop notification when a new reminder is generated (requires browser permission)</span></div>
          <button class="switch ${settings.browserNotif ? 'on' : ''}" data-toggle="browser-notif" role="switch" aria-checked="${settings.browserNotif}" aria-label="Browser Notifications"><span></span></button>
        </div>
      </article>

      <article class="card span-2">
        <div class="card-head"><div><h3>Data & Backup</h3><p class="muted small">Data is stored locally in this browser on this device. Make a backup regularly.</p></div></div>
        <div class="data-actions">
          <button class="btn primary" data-action="export-json">${icon('download')} Export Backup (JSON)</button>
          <button class="btn ghost" data-action="import-json">${icon('upload')} Import Backup</button>
          <button class="btn ghost" data-action="export-csv">${icon('file')} Export Certificates (CSV)</button>
          <button class="btn primary" data-action="export-xlsx">${icon('sheet')} Export Crew List (Excel)</button>
          <button class="btn danger" data-action="reset-data">${icon('refresh')} Reset from Crew File</button>
        </div>
        ${storageInfoHtml()}
      </article>

      ${gsheetCardHtml()}

      <article class="card span-2">
        <div class="card-head"><h3>About</h3></div>
        <p class="muted small" style="line-height:1.95">
          Airline crew training & qualification tracker — records employees, their certificates and expiry dates,
          and sends automatic reminders at milestones before expiry.<br>
          Current data: <strong>${UI.fmtNum(s.employees)}</strong> employees · <strong>${UI.fmtNum(s.total)}</strong> certificates · <strong>${UI.fmtNum(s.courses)}</strong> certificate types —
          Source: <span style="direction:ltr;unicode-bidi:embed">crew list updated.xlsx</span><br>
          Runs entirely in the browser (HTML + CSS + JavaScript) with no external libraries.
        </p>
      </article>
    </section>`;
  }

  /* ============================ Google Sheets Sync ============================ */

  function gsPillLabel(st) {
    if (!st.connected) return 'Not connected';
    if (st.busy) return 'Syncing…';
    if (st.blocked) return 'Action needed';
    if (st.lastError) return 'Sync error';
    if (st.dirty) return 'Unsent changes';
    return 'Connected';
  }

  function gsPillTone(st) {
    if (!st.connected) return '';
    if (st.busy) return 'busy';
    if (st.blocked || st.lastError) return 'warn';
    return 'ok';
  }

  function gsStatusHtml(st) {
    if (!st.connected) {
      return '<strong>Not connected.</strong> Paste the Google Sheets Web App URL and secret above, then press <strong>Connect &amp; Test</strong>. ' +
        'Without a connection the app keeps working on this device only.';
    }
    var html = '';
    if (st.blocked) {
      html += '<strong>Both this device and the Google Sheet have newer data.</strong> Press <strong>Sync Now</strong> to choose: overwrite the sheet with this device\'s data, or load the sheet\'s data onto this device. ';
    } else if (st.busy) {
      html += '<strong>Syncing with Google Sheets…</strong> ';
    } else if (st.lastError) {
      html += '<strong>Last sync failed:</strong> ' + esc(st.lastError) + (st.dirty ? ' — your changes are saved on this device and will be retried.' : '');
    } else if (st.dirty) {
      html += '<strong>Saved on this device</strong> — waiting to be saved to the Google Sheet. ';
    } else {
      html += '<strong>Connected.</strong> This device and the Google Sheet are in sync. ';
    }
    var bits = [];
    bits.push('Last sync: ' + (st.lastSyncAt ? esc(UI.relTime(new Date(st.lastSyncAt).toISOString())) : 'not yet'));
    bits.push(st.autoSync ? 'Auto-save on' : 'Auto-save off');
    bits.push('Backup includes attached files');
    html += '<span class="small">' + bits.join(' · ') + '</span>';
    return html;
  }

  function gsheetCardHtml() {
    var cfg = GSheet.config();
    var st = GSheet.status();
    return `<article class="card span-2" id="gsheetCard">
      <div class="card-head">
        <div><h3>${icon('sheet')} Google Sheets Sync</h3><p class="muted small">Optional: keep a copy of all data (employees, certificates and attached images) in a Google Sheet you own, and load it on any device.</p></div>
        <span class="gs-pill ${gsPillTone(st)}" id="gsPill">${gsPillLabel(st)}</span>
      </div>
      <div class="form-grid gs-form">
        <div class="field full">
          <label for="gsUrl">Apps Script Web App URL</label>
          <input class="input ltr" id="gsUrl" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(cfg.url)}" />
          <span class="hint">From the Setup Guide below: deploy the script as a Web App (access: Anyone) and paste the URL ending with /exec.</span>
        </div>
        <div class="field">
          <label for="gsSecret">Secret</label>
          <input class="input ltr" id="gsSecret" type="password" autocomplete="off" spellcheck="false" placeholder="Same as SECRET in Code.gs" value="${esc(cfg.secret)}" />
        </div>
        <div class="field">
          <label>Automatic saving</label>
          <div class="gs-auto-row">
            <div><strong>Save changes automatically</strong><span class="muted small">Sends changes to the sheet about 1.5s after each edit</span></div>
            <button type="button" class="switch ${cfg.autoSync ? 'on' : ''}" id="gsAuto" data-toggle="gs-auto" role="switch" aria-checked="${cfg.autoSync}" aria-label="Automatic saving"><span></span></button>
          </div>
        </div>
      </div>
      <div class="gs-actions">
        <button class="btn primary" type="button" id="gsConnectBtn" data-action="gs-connect">${icon('link')} Connect &amp; Test</button>
        <button class="btn ghost" type="button" data-action="gs-sync" ${st.connected ? '' : 'disabled'}>${icon('rotate')} Sync Now</button>
        <button class="btn ghost" type="button" data-action="gs-load" ${st.connected ? '' : 'disabled'}>${icon('cloud')} Load from Sheet</button>
        <button class="btn ghost" type="button" data-action="gs-guide">${icon('book')} Setup Guide</button>
        <button class="btn danger" type="button" id="gsDisconnectBtn" data-action="gs-disconnect" ${st.connected ? '' : 'hidden'}>${icon('logout')} Disconnect</button>
      </div>
      <div class="gs-msg" id="gsMsg"></div>
      <div class="gs-status" id="gsStatus">${gsStatusHtml(st)}</div>
    </article>`;
  }

  function refreshGSheetUI() {
    var card = $('#gsheetCard');
    if (!card) return;
    var st = GSheet.status();
    var pill = $('#gsPill');
    if (pill) { pill.className = 'gs-pill ' + gsPillTone(st); pill.textContent = gsPillLabel(st); }
    var status = $('#gsStatus');
    if (status) {
      status.className = 'gs-status' + (st.connected && (st.blocked || st.lastError) ? ' warn' : '');
      status.innerHTML = gsStatusHtml(st);
    }
    var syncBtn = card.querySelector('[data-action="gs-sync"]');
    if (syncBtn) { syncBtn.disabled = !st.connected || st.busy; syncBtn.innerHTML = icon('rotate') + (st.busy ? ' Syncing…' : ' Sync Now'); }
    var loadBtn = card.querySelector('[data-action="gs-load"]');
    if (loadBtn) loadBtn.disabled = !st.connected || st.busy;
    var disc = $('#gsDisconnectBtn');
    if (disc) disc.hidden = !st.connected;
    var connectBtn = $('#gsConnectBtn');
    if (connectBtn && !connectBtn.dataset.busy) {
      connectBtn.disabled = false;
      connectBtn.innerHTML = icon('link') + ' Connect &amp; Test';
    }
  }

  function setGsMsg(msg, ok) {
    var el = $('#gsMsg');
    if (!el) return;
    el.className = 'gs-msg' + (ok ? ' ok' : '');
    el.textContent = msg || '';
  }

  function gsReadInputs() {
    var u = $('#gsUrl'), s = $('#gsSecret');
    return { url: u ? u.value.trim() : '', secret: s ? s.value.trim() : '' };
  }

  function gsRestoreInputs() {
    var cfg = GSheet.config();
    var u = $('#gsUrl'), s = $('#gsSecret');
    if (u) u.value = cfg.url || '';
    if (s) s.value = cfg.secret || '';
  }

  function gsRemoteSummary(meta) {
    var parts = [];
    if (meta.records !== undefined) parts.push(plural(Number(meta.records) || 0, 'certificate', 'certificates'));
    if (meta.employees !== undefined) parts.push(plural(Number(meta.employees) || 0, 'employee', 'employees'));
    if (meta.files) parts.push(plural(Number(meta.files), 'attached file', 'attached files'));
    var d = null;
    if (meta.updatedAt) d = new Date(Number(meta.updatedAt));
    else if (meta.syncedAt) d = new Date(meta.syncedAt);
    if (d && !isNaN(d.getTime())) parts.push('saved ' + UI.relTime(d.toISOString()));
    return parts.join(' · ');
  }

  /* Called by GSheet after a pull: replace local data with the sheet's backup */
  function applyRemoteState(text) {
    var ok = false;
    try { ok = Store.importJSON(String(text)); } catch (e) { ok = false; }
    if (!ok) return false;
    var pending = Store.takePendingFiles();
    resetFilters();
    applyTheme(Store.data().settings.theme);
    var created = Store.runReminders();
    render();
    syncFiles();
    afterDataChange(created);
    refreshGSheetUI();
    setGsMsg('');
    if (pending.length) {
      writePendingFiles(pending).then(function (res) {
        if (res.failed.length) {
          UI.toast(plural(res.failed.length, 'attached file', 'attached files') + ' from the Google Sheet could not be saved: ' + res.failed[0].message, 'warn');
        }
        if (state.view === 'settings') refreshGSheetUI();
      });
    }
    return true;
  }

  function openGSheetConflict() {
    UI.modal({
      title: 'Choose Which Data to Keep',
      subtitle: 'Both this device and the Google Sheet have changes',
      size: 'md',
      body:
        '<div class="confirm-body">' +
          '<div class="confirm-icon info">' + icon('alert') + '</div>' +
          '<p>This device has <strong>unsent changes</strong>, and the Google Sheet has <strong>newer data</strong> (for example from another device).</p>' +
        '</div>' +
        '<p class="muted small" style="margin-top:12px;line-height:1.65"><strong>Overwrite Sheet</strong> saves this device\'s data to the Google Sheet (the sheet\'s newer data is replaced). <strong>Load from Sheet</strong> replaces this device\'s data with the sheet\'s data (unsent changes on this device are lost).</p>' +
        '<div class="modal-foot">' +
          '<button class="btn ghost" type="button" data-modal-close>Cancel</button>' +
          '<button class="btn danger" type="button" id="gsConflictOverwrite">' + icon('upload') + ' Overwrite Sheet</button>' +
          '<button class="btn primary" type="button" id="gsConflictLoad">' + icon('download') + ' Load from Sheet</button>' +
        '</div>',
      onMount: function (el) {
        el.querySelector('#gsConflictOverwrite').addEventListener('click', function () {
          UI.closeModal();
          GSheet.pushNow({ manual: true }).catch(function () { /* toast via event */ });
        });
        el.querySelector('#gsConflictLoad').addEventListener('click', function () {
          UI.closeModal();
          GSheet.pullNow({ manual: true }).catch(function () { /* toast via event */ });
        });
      }
    });
  }

  function gsManualCheck() {
    return GSheet.checkNow({ manual: true }).then(function (res) {
      if (res && res.action === 'blocked') openGSheetConflict();
      return res;
    }, function () { return null; });
  }

  function chooseGSheetAfterConnect(meta, name, inp) {
    var decided = false;
    var summary = gsRemoteSummary(meta) || 'existing data';
    var accept = function () {
      decided = true;
      UI.closeModal();
      GSheet.setConfig({ url: inp.url, secret: inp.secret });
      refreshGSheetUI();
    };
    UI.modal({
      title: 'Google Sheet Already Has Data',
      subtitle: name,
      size: 'md',
      body:
        '<div class="confirm-body">' +
          '<div class="confirm-icon info">' + icon('sheet') + '</div>' +
          '<p>The connection works. This Google Sheet already contains saved data:<br><strong>' + esc(summary) + '</strong></p>' +
        '</div>' +
        '<p class="muted small" style="margin-top:12px;line-height:1.65"><strong>Load from Sheet</strong> brings the sheet\'s data onto this device (this device\'s current data is replaced). <strong>Overwrite Sheet</strong> replaces the sheet\'s data with this device\'s data.</p>' +
        '<div class="modal-foot">' +
          '<button class="btn ghost" type="button" data-modal-close>Cancel</button>' +
          '<button class="btn danger" type="button" id="gsChoiceOverwrite">' + icon('upload') + ' Overwrite Sheet</button>' +
          '<button class="btn primary" type="button" id="gsChoiceLoad">' + icon('download') + ' Load from Sheet</button>' +
        '</div>',
      onClose: function () {
        if (decided) return;
        gsRestoreInputs();
        refreshGSheetUI();
        setGsMsg(GSheet.isConnected() ? 'Connection cancelled — still connected to the previous Google Sheet.' : 'Connection cancelled — nothing was changed.');
      },
      onMount: function (el) {
        el.querySelector('#gsChoiceLoad').addEventListener('click', function () {
          accept();
          setGsMsg('');
          GSheet.pullNow({ manual: true }).catch(function () { /* toast via event */ });
        });
        el.querySelector('#gsChoiceOverwrite').addEventListener('click', function () {
          accept();
          setGsMsg('');
          GSheet.pushNow({ manual: true }).then(function () {
            setGsMsg('Connected — this device\'s data was saved to the Google Sheet.', true);
          }, function () { /* toast via event */ });
        });
      }
    });
  }

  function connectGSheet() {
    var inp = gsReadInputs();
    if (!inp.url || !GSheet.validUrl(inp.url) || inp.url.indexOf('/exec') === -1) {
      var m1 = 'Enter the Apps Script Web App URL — it starts with https:// and ends with /exec';
      setGsMsg(m1 + '. Press Setup Guide to see how to get it.');
      UI.toast(m1, 'danger');
      return;
    }
    if (!inp.secret) {
      setGsMsg('Enter the secret — it must match SECRET in your Apps Script.');
      UI.toast('Enter the secret from your Apps Script', 'danger');
      return;
    }
    var btn = $('#gsConnectBtn');
    if (btn) {
      btn.dataset.busy = '1';
      btn.disabled = true;
      btn.innerHTML = icon('rotate') + ' Testing…';
      var ic = btn.querySelector('.icon');
      if (ic) ic.style.animation = 'spin .9s linear infinite';
    }
    setGsMsg('');
    var restoreBtn = function () {
      var b = $('#gsConnectBtn');
      if (!b) return;
      delete b.dataset.busy;
      b.disabled = false;
      b.innerHTML = icon('link') + ' Connect &amp; Test';
    };
    GSheet.pingWith(inp.url, inp.secret).then(function (meta) {
      restoreBtn();
      var name = meta.sheetName ? '“' + meta.sheetName + '”' : 'the Google Sheet';
      var cfg = GSheet.config();
      var same = GSheet.isConnected() && cfg.url === inp.url && cfg.secret === inp.secret;
      if (same) {
        setGsMsg('Connection OK — checking for changes…', true);
        gsManualCheck();
        return;
      }
      if (meta.empty) {
        GSheet.setConfig({ url: inp.url, secret: inp.secret });
        refreshGSheetUI();
        setGsMsg('Connected to ' + name + '. Saving this device\'s data to the sheet…', true);
        GSheet.pushNow({ manual: true }).then(function () {
          setGsMsg('Connected to ' + name + ' — data saved to the Google Sheet.', true);
        }, function () {
          setGsMsg('Connection works, but saving to the sheet failed. Check the message above and try Sync Now.', false);
        });
      } else {
        setGsMsg('Connection OK — choose whether to load the sheet\'s data or overwrite it.', true);
        chooseGSheetAfterConnect(meta, name, inp);
      }
    }, function (err) {
      restoreBtn();
      var msg = (err && err.message) || 'Could not connect to Google Sheets';
      setGsMsg(msg);
      UI.toast(msg, 'danger');
    });
  }

  function syncGSheetNow() {
    if (!GSheet.isConnected()) {
      UI.toast('Connect to Google Sheets first — paste the Web App URL and secret, then Connect & Test', 'warn');
      return;
    }
    setGsMsg('');
    gsManualCheck();
  }

  function loadGSheetNow() {
    if (!GSheet.isConnected()) {
      UI.toast('Connect to Google Sheets first — paste the Web App URL and secret, then Connect & Test', 'warn');
      return;
    }
    var doIt = function () { setGsMsg(''); GSheet.pullNow({ manual: true }).catch(function () { /* toast via event */ }); };
    if (!GSheet.status().dirty) { doIt(); return; }
    UI.confirm({
      title: 'Load from Sheet',
      danger: true,
      confirmLabel: 'Load from Sheet',
      message: 'This replaces the data on this device with the data saved in the Google Sheet. <strong>Unsent changes on this device will be overwritten.</strong>',
      onConfirm: doIt
    });
  }

  function disconnectGSheet() {
    UI.confirm({
      title: 'Disconnect Google Sheets',
      danger: true,
      confirmLabel: 'Disconnect',
      message: 'Auto-save to the Google Sheet will stop on this device. Your data stays on this device, and anything already saved stays in the sheet.',
      onConfirm: function () {
        GSheet.disconnect();
        var u = $('#gsUrl'), s = $('#gsSecret');
        if (u) u.value = '';
        if (s) s.value = '';
        setGsMsg('');
        refreshGSheetUI();
        UI.toast('Disconnected from Google Sheets', 'info');
      }
    });
  }

  function toggleGSheetAuto() {
    var next = !GSheet.config().autoSync;
    GSheet.setConfig({ autoSync: next });
    var sw = $('#gsAuto');
    if (sw) {
      sw.classList.toggle('on', next);
      sw.setAttribute('aria-checked', next ? 'true' : 'false');
    }
    refreshGSheetUI();
    UI.toast(next ? 'Auto-save to Google Sheets turned on' : 'Auto-save to Google Sheets turned off — press Sync Now to send changes', 'info');
    if (next && GSheet.isConnected()) GSheet.checkNow({ manual: false });
  }

  function copyText(text, done) {
    var fallback = function () {
      var ok = false;
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { ta.setSelectionRange(0, text.length); } catch (e) { /* ignore */ }
        ok = document.execCommand('copy');
        ta.remove();
      } catch (e2) { ok = false; }
      return ok;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallback()); });
    } else {
      done(fallback());
    }
  }

  function openGSheetGuide() {
    var code = (typeof window.GSHEET_SCRIPT === 'string' && window.GSHEET_SCRIPT) ? window.GSHEET_SCRIPT : '';
    UI.modal({
      title: 'Google Sheets Sync — Setup Guide',
      subtitle: 'One-time setup (about 3 minutes) in your own Google account',
      size: 'lg',
      body:
        '<div class="gs-guide">' +
          '<div class="gs-guide-note">' + icon('info') + ' The app keeps working offline on this device. When connected, every change is also saved to a Google Sheet you own — so you can open the same data on your iPhone and your computer.</div>' +
          '<ol>' +
            '<li>Open <b>Google Sheets</b> at <code>sheets.new</code> and create a blank spreadsheet, for example <b>Crew Training Tracker</b>.</li>' +
            '<li>In the sheet menu choose <b>Extensions → Apps Script</b>. Delete the sample code that appears.</li>' +
            '<li>Copy the script below (or press <b>Copy Script</b>) and paste it into the Apps Script editor.</li>' +
            '<li>Near the top, change <code>var SECRET = \'change-this-secret-1234\';</code> to your own private password (letters and numbers). You will type the same value as <b>Secret</b> in the app.</li>' +
            '<li>Press <b>Save</b>, then <b>Deploy → New deployment</b>. Choose type <b>Web app</b>.<br>Set <b>Execute as: Me</b> and <b>Who has access: Anyone</b>. Press <b>Deploy</b> and approve the permissions (pick your Google account → Advanced → Allow).</li>' +
            '<li>Copy the <b>Web app URL</b> — it ends with <code>/exec</code>.</li>' +
            '<li>Back in the tracker: <b>Settings → Google Sheets Sync</b>. Paste the URL, enter the same <b>Secret</b>, then press <b>Connect &amp; Test</b>.</li>' +
          '</ol>' +
          '<div class="gs-code-head"><strong>Apps Script code (Code.gs)</strong>' +
            '<button class="btn primary sm" type="button" id="gsCopyCode">' + icon('copy') + ' Copy Script</button></div>' +
          '<pre class="gs-code" id="gsCode" tabindex="0">' + esc(code || 'Script not loaded — open apps-script/Code.gs from the app folder.') + '</pre>' +
          '<p class="muted small" style="margin-top:12px;line-height:1.65">What gets saved: the full app data (employees, courses, certificates, reminders, settings and attached images) goes into a hidden <code>_data</code> tab in 40,000-character chunks. The <b>Employees</b>, <b>Courses</b>, <b>Certificates</b> and <b>Notifications</b> tabs are a readable one-way copy refreshed on every save — don\'t edit them by hand and expect changes to come back to the app. Keep the Web App URL and secret private: anyone who has both can read and overwrite the sync data.</p>' +
        '</div>',
      onMount: function (el) {
        var btn = el.querySelector('#gsCopyCode');
        if (!btn) return;
        btn.addEventListener('click', function () {
          if (!code) { UI.toast('Script not available', 'danger'); return; }
          copyText(code, function (ok) {
            if (ok) {
              UI.toast('Apps Script code copied — paste it into Extensions → Apps Script', 'success');
              btn.innerHTML = icon('check') + ' Copied';
            } else {
              UI.toast('Could not copy automatically — select the code and copy it manually', 'warn');
            }
          });
        });
      }
    });
  }

  var lastGsErrToast = '';

  function onGSyncEvent(e) {
    var d = (e && e.detail) || {};
    refreshGSheetUI();
    if (d.type === 'pushed') {
      lastGsErrToast = '';
      if (d.manual) {
        var info = d.info || {};
        var msg = 'Saved to Google Sheets';
        if (info.records !== undefined) msg += ' — ' + plural(Number(info.records) || 0, 'certificate', 'certificates');
        if (Number(info.files)) msg += ' · ' + plural(Number(info.files), 'attached file', 'attached files');
        UI.toast(msg, 'success');
      }
    } else if (d.type === 'pulled') {
      lastGsErrToast = '';
      if (d.empty) {
        if (d.manual) UI.toast('The Google Sheet has no saved data yet — press Sync Now to save this device\'s data', 'info');
      } else {
        UI.toast(d.manual ? 'Loaded data from Google Sheets' : 'Newer data found — loaded from Google Sheets', 'success');
      }
    } else if (d.type === 'blocked') {
      if (!d.manual && lastGsErrToast !== 'blocked') {
        lastGsErrToast = 'blocked';
        UI.toast('Both this device and the Google Sheet changed — open Settings → Google Sheets Sync and press Sync Now to choose which data to keep', 'warn');
      }
    } else if (d.type === 'error') {
      var err = d.error || 'Sync failed';
      if (d.manual) {
        UI.toast('Google Sheets: ' + err, 'danger');
        lastGsErrToast = err;
      } else if (lastGsErrToast !== err) {
        lastGsErrToast = err;
        UI.toast('Google Sheets auto-save failed: ' + err, 'warn');
      }
    } else if (d.type === 'uptodate') {
      if (d.manual) UI.toast('Google Sheets is up to date', 'info');
    }
  }

  /* ============================ Mobile web app (PWA / iPhone) ============================ */

  function isIOSDevice() {
    var ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isStandaloneMode() {
    if (navigator.standalone === true) return true;
    try {
      if (window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches)) return true;
    } catch (e) { /* ignore */ }
    return false;
  }

  function initMobile() {
    var hint = $('#installHint');
    if (!hint || !isIOSDevice() || isStandaloneMode()) return;
    var dismissed = false;
    try { dismissed = localStorage.getItem('fta.installHint.v1') === 'dismissed'; } catch (e) { /* storage unavailable */ }
    if (dismissed) return;
    hint.innerHTML = icon('share') +
      '<div class="ih-main"><strong>Add to Home Screen</strong><span>Install this app on your iPhone: tap the Share button, then choose “Add to Home Screen”.</span></div>' +
      '<button type="button" class="ih-close" id="installHintClose" aria-label="Dismiss">' + icon('x') + '</button>';
    hint.hidden = false;
    var close = $('#installHintClose');
    if (close) close.addEventListener('click', function () {
      hint.hidden = true;
      try { localStorage.setItem('fta.installHint.v1', 'dismissed'); } catch (e) { /* ignore */ }
    });
  }

  function registerServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return; // file:// cannot register a service worker
    try {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline support unavailable */ });
    } catch (e) { /* ignore */ }
  }

  /* ============================ التنقل والرسم ============================ */

  var VIEWS = {
    overview: renderOverview,
    employees: renderEmployees,
    records: renderRecords,
    courses: renderCourses,
    alerts: renderAlerts,
    settings: renderSettings
  };

  function render() {
    var view = $('#view');
    if (!view) return;
    view.innerHTML = VIEWS[state.view]();
    $$('.nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === state.view);
    });
    if (state.view === 'overview') mountOverview();
    updateBadges();
  }

  function go(view, force) {
    if (!VIEWS[view]) return;
    if (state.view === view && !force) { closeSidebar(); return; }
    state.view = view;
    state.empPage = 1;
    state.recPage = 1;
    render();
    closeSidebar();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  /* ============================ مساعدات النماذج والملف ============================ */

  function union(a, b) {
    var out = a.slice();
    b.forEach(function (x) { if (x && out.indexOf(x) === -1) out.push(x); });
    return out;
  }

  function datalistHtml(id, items) {
    return '<datalist id="' + id + '">' + items.map(function (x) {
      return '<option value="' + esc(x) + '"></option>';
    }).join('') + '</datalist>';
  }

  function infoItem(ic, label, value, ltr) {
    return '<div class="info-item">' + icon(ic) + '<div><label>' + label + '</label>' +
      '<span class="' + (ltr && value ? 'ltr' : '') + '">' + (value ? esc(value) : '—') + '</span></div></div>';
  }

  /* بعد أي تعديل: شغّل التذكيرات، أعد الرسم، نظّف الملفات غير المستخدمة، اعرض الإشعارات الجديدة، وارجع افتح ملف الموظف لو مطلوب */
  function afterMutation(backProfileId) {
    var created = Store.runReminders();
    render();
    syncFiles();
    afterDataChange(created);
    if (backProfileId && Store.findEmployee(backProfileId)) openProfile(backProfileId);
  }

  /* ------------------------- Certificate images / scans ------------------------- */

  var MAX_ATT_PER_RECORD = 8;
  var MAX_IMAGE_SIDE = 1600;
  var MAX_IMAGE_BYTES = 25 * 1024 * 1024;
  var MAX_PDF_BYTES = 5 * 1024 * 1024;
  var MAX_DATAURL_CHARS = 520 * 1024;
  var IMAGE_EXT_RE = /^(jpe?g|png|webp|gif|bmp|avif)$/i;
  var IMAGE_ENCODE_STEPS = [[0.82, 1], [0.68, 1], [0.56, 1], [0.5, 0.82], [0.55, 0.66], [0.5, 0.52]];

  function syncFiles() {
    try {
      var p = Files.prune(Store.attachmentIds());
      if (p && typeof p.catch === 'function') p.catch(function () { /* ignore */ });
    } catch (e) { /* ignore */ }
  }

  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return Math.round(n) + ' B';
  }

  function attachmentStats() {
    var count = 0, bytes = 0;
    Store.data().records.forEach(function (r) {
      (r.attachments || []).forEach(function (a) {
        count += 1;
        bytes += Number(a.size) || 0;
      });
    });
    return { count: count, bytes: bytes };
  }

  function storageInfoHtml() {
    var st = attachmentStats();
    var files = st.count
      ? plural(st.count, 'uploaded file', 'uploaded files') + ' · about ' + fmtBytes(st.bytes)
      : 'No certificate images uploaded yet';
    return '<div class="storage-info">' + icon('image') +
      '<span><strong>Certificate files:</strong> ' + files + '</span>' +
      '<span class="small">— attached images &amp; scans are kept in this browser and included in JSON backups.</span></div>';
  }

  function writePendingFiles(list) {
    if (!list || !list.length) return Promise.resolve({ ok: 0, failed: [] });
    var ok = 0, failed = [];
    var chain = Promise.resolve();
    list.forEach(function (f, i) {
      chain = chain.then(function () {
        return new Promise(function (resolve) {
          var done = false;
          var timer = setTimeout(function () {
            if (done) return;
            done = true;
            failed.push({ name: 'File ' + (i + 1), message: 'Saving took too long — try importing again' });
            resolve();
          }, 8000);
          Files.putDataUrl(f.id, f.dataUrl).then(function () {
            if (done) return;
            done = true; clearTimeout(timer); ok += 1; resolve();
          }, function (err) {
            if (done) return;
            done = true; clearTimeout(timer);
            failed.push({ name: 'File ' + (i + 1), message: (err && err.message) || 'Could not save the file' });
            resolve();
          });
        });
      });
    });
    return chain.then(function () { return { ok: ok, failed: failed }; });
  }

  function reportAttachmentFailures(res) {
    if (!res || !res.failed || !res.failed.length) return;
    var n = res.failed.length;
    UI.toast((n === 1 ? '1 file' : n + ' files') + ' could not be saved: ' + res.failed[0].message, 'danger');
  }

  function lockSubmit(btn) {
    if (!btn) return;
    btn.disabled = true;
    btn.innerHTML = icon('refresh') + ' Saving…';
    var ic = btn.querySelector('.icon');
    if (ic) ic.style.animation = 'spin .9s linear infinite';
  }

  function restoreSubmit(btn, html) {
    if (!btn) return;
    btn.disabled = false;
    btn.innerHTML = html;
  }

  function whenAttachmentsIdle(attCtrl) {
    return attCtrl && attCtrl.isBusy() ? attCtrl.whenIdle() : Promise.resolve();
  }

  function commitAttachments(attCtrl, recordId) {
    if (!attCtrl || !recordId) return Promise.resolve({ added: 0, removed: 0, failed: [] });
    return attCtrl.commit(recordId).catch(function (err) {
      return { added: 0, removed: 0, failed: [{ name: 'Attachments', message: (err && err.message) || 'Could not save the attachments' }] };
    });
  }

  function encodeCanvas(canvas, quality) {
    return new Promise(function (resolve) {
      function tryType(type, next) {
        try {
          canvas.toBlob(function (blob) {
            if (blob && blob.type === type) { resolve(blob); return; }
            if (next) next();
            else resolve(blob && blob.type && blob.type.indexOf('image/') === 0 ? blob : null);
          }, type, quality);
        } catch (e) { resolve(null); }
      }
      tryType('image/webp', function () { tryType('image/jpeg', null); });
    });
  }

  function loadImageElement(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({
          source: img, width: img.naturalWidth, height: img.naturalHeight,
          cleanup: function () { URL.revokeObjectURL(url); }
        });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not read this image')); };
      img.src = url;
    });
  }

  function decodeUploadImage(file) {
    if (typeof createImageBitmap === 'function') {
      var p;
      try { p = createImageBitmap(file, { imageOrientation: 'from-image' }); }
      catch (e) { p = null; }
      if (p && typeof p.then === 'function') {
        return p.then(function (bmp) {
          return {
            source: bmp, width: bmp.width, height: bmp.height,
            cleanup: function () { try { bmp.close(); } catch (e) { /* ignore */ } }
          };
        }).catch(function () { return loadImageElement(file); });
      }
    }
    return loadImageElement(file);
  }

  function encodeAdaptive(canvas, steps) {
    var i = 0;
    function attempt() {
      if (i >= steps.length) return Promise.reject(new Error('Could not process this image'));
      var step = steps[i++];
      var q = step[0], scale = step[1];
      var work = canvas;
      if (scale < 1) {
        var c2 = document.createElement('canvas');
        c2.width = Math.max(1, Math.round(canvas.width * scale));
        c2.height = Math.max(1, Math.round(canvas.height * scale));
        var x = c2.getContext('2d');
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, c2.width, c2.height);
        if ('imageSmoothingQuality' in x) x.imageSmoothingQuality = 'high';
        x.drawImage(canvas, 0, 0, c2.width, c2.height);
        work = c2;
      }
      return encodeCanvas(work, q).then(function (blob) {
        if (!blob) return attempt();
        return Files.blobToDataUrl(blob).then(function (du) {
          if (du.length > MAX_DATAURL_CHARS && i < steps.length) return attempt();
          return { blob: blob, dataUrl: du, width: work.width, height: work.height };
        });
      });
    }
    return attempt();
  }

  /* Resize + compress an uploaded image and build a small thumbnail for lists */
  function processImageFile(file) {
    if (file.size > MAX_IMAGE_BYTES) return Promise.reject(new Error('Image is larger than 25 MB'));
    return decodeUploadImage(file).then(function (img) {
      var canvas, thumbBlobP;
      try {
        var w = img.width, h = img.height;
        if (!w || !h) throw new Error('Could not read this image');
        var scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
        canvas = document.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
        if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img.source, 0, 0, cw, ch);

        var tScale = Math.min(1, 220 / Math.max(cw, ch));
        var tc = document.createElement('canvas');
        tc.width = Math.max(1, Math.round(cw * tScale));
        tc.height = Math.max(1, Math.round(ch * tScale));
        var tctx = tc.getContext('2d');
        tctx.fillStyle = '#ffffff'; tctx.fillRect(0, 0, tc.width, tc.height);
        if ('imageSmoothingQuality' in tctx) tctx.imageSmoothingQuality = 'high';
        tctx.drawImage(canvas, 0, 0, tc.width, tc.height);
        thumbBlobP = encodeCanvas(tc, 0.62);
      } finally {
        img.cleanup();
      }
      return Promise.all([
        encodeAdaptive(canvas, IMAGE_ENCODE_STEPS),
        thumbBlobP.catch(function () { return null; })
      ]);
    }).then(function (res) {
      var main = res[0], thumbBlob = res[1];
      var thumbP = thumbBlob
        ? Files.blobToDataUrl(thumbBlob).catch(function () { return ''; })
        : Promise.resolve('');
      return thumbP.then(function (thumb) {
        return {
          kind: 'image', name: file.name || 'image', type: main.blob.type, size: main.blob.size,
          width: main.width, height: main.height, blob: main.blob, dataUrl: main.dataUrl, thumb: thumb
        };
      });
    });
  }

  function processPdfFile(file) {
    if (file.size > MAX_PDF_BYTES) return Promise.reject(new Error('PDF is larger than 5 MB'));
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        resolve({
          kind: 'pdf', name: file.name || 'document.pdf', type: 'application/pdf', size: file.size,
          width: 0, height: 0, blob: file, dataUrl: String(fr.result), thumb: ''
        });
      };
      fr.onerror = function () { reject(new Error('Could not read this file')); };
      fr.readAsDataURL(file);
    });
  }

  function processUploadFile(file) {
    var type = String(file.type || '').toLowerCase();
    var ext = String(file.name || '').split('.').pop().toLowerCase();
    if (type === 'application/pdf' || ext === 'pdf') return processPdfFile(file);
    if (type.indexOf('image/') === 0) {
      if (type === 'image/svg+xml') return Promise.reject(new Error('SVG files are not supported — use JPG, PNG, WebP, GIF or PDF'));
      return processImageFile(file);
    }
    if (IMAGE_EXT_RE.test(ext)) return processImageFile(file);
    return Promise.reject(new Error('Unsupported file type — use JPG, PNG, WebP, GIF or PDF'));
  }

  /* Download name with an extension that matches the stored file type */
  function attDownloadName(a) {
    var ext = '';
    if (a.type === 'application/pdf') ext = 'pdf';
    else if (a.type === 'image/webp') ext = 'webp';
    else if (a.type === 'image/png') ext = 'png';
    else if (a.type === 'image/jpeg') ext = 'jpg';
    else if (a.type === 'image/gif') ext = 'gif';
    var base = String(a.name || 'certificate').replace(/\.[a-z0-9]+$/i, '').trim() || 'certificate';
    return ext ? base + '.' + ext : (a.name || 'certificate');
  }

  function attThumbHtml(att) {
    var isPdf = att.type === 'application/pdf';
    if (!isPdf && att.thumb) return '<img src="' + esc(att.thumb) + '" alt="" />';
    return '<span class="att-fallback">' + icon(isPdf ? 'file' : 'image') + '<em>' + (isPdf ? 'PDF' : 'IMG') + '</em></span>';
  }

  function attFieldHtml(record) {
    var existing = record && Array.isArray(record.attachments) ? record.attachments : [];
    var tiles = existing.map(function (a) {
      return '<div class="att-tile" title="' + esc(a.name) + '">' + attThumbHtml(a) +
        '<button type="button" class="att-x" data-att-remove="' + esc(a.id) + '" aria-label="Remove ' + esc(a.name) + '">' + icon('x') + '</button></div>';
    }).join('');
    return '<div class="field full att-field">' +
      '<label>Certificate Images / Scans <span class="muted">(optional)</span></label>' +
      '<div class="att-upload" id="rfDrop" tabindex="0" role="button" aria-label="Upload certificate images">' +
        icon('upload') +
        '<div><strong>Click to upload or drag &amp; drop</strong><span class="muted small">JPG, PNG, WebP, GIF or PDF · up to ' + MAX_ATT_PER_RECORD + ' files · images are resized automatically</span></div>' +
        '<input type="file" id="rfFiles" accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,application/pdf" multiple hidden />' +
      '</div>' +
      '<div class="att-grid" id="rfAttGrid"' + (tiles ? '' : ' hidden') + '>' + tiles + '</div>' +
      '<div class="form-error" id="rfAttErr" hidden></div>' +
    '</div>';
  }

  /* Manages the existing/pending tiles inside a certificate form */
  function initAttachmentField(scope, existing) {
    var drop = scope.querySelector('#rfDrop');
    var input = scope.querySelector('#rfFiles');
    var grid = scope.querySelector('#rfAttGrid');
    var errBox = scope.querySelector('#rfAttErr');
    if (!drop || !input || !grid || typeof FileReader === 'undefined') return null;

    var existingList = (existing || []).slice();
    var removedIds = [];
    var pending = [];
    var seq = 0;
    var idleWaiters = [];

    function isBusy() { return pending.some(function (p) { return p.status === 'processing'; }); }
    function flushIdle() {
      if (isBusy() || !idleWaiters.length) return;
      var ws = idleWaiters;
      idleWaiters = [];
      ws.forEach(function (fn) { fn(); });
    }
    function whenIdle() {
      if (!isBusy()) return Promise.resolve();
      return new Promise(function (resolve) { idleWaiters.push(resolve); });
    }

    function totalCount() {
      return existingList.length + pending.filter(function (p) { return p.status !== 'error'; }).length;
    }
    function showErr(msg) {
      if (!errBox) return;
      errBox.textContent = msg || '';
      errBox.hidden = !msg;
    }
    function render() {
      var html = '';
      existingList.forEach(function (a) {
        html += '<div class="att-tile" title="' + esc(a.name) + '">' + attThumbHtml(a) +
          '<button type="button" class="att-x" data-att-remove="' + esc(a.id) + '" aria-label="Remove ' + esc(a.name) + '">' + icon('x') + '</button></div>';
      });
      pending.forEach(function (p) {
        if (p.status === 'processing') {
          html += '<div class="att-tile processing" title="Processing ' + esc(p.name) + '"><span class="att-spin">' + icon('refresh') + '</span></div>';
        } else if (p.status === 'ready') {
          html += '<div class="att-tile pending" title="' + esc(p.name) + '">' + attThumbHtml(p) +
            '<span class="att-new">New</span>' +
            '<button type="button" class="att-x" data-att-remove="' + esc(p.key) + '" aria-label="Remove ' + esc(p.name) + '">' + icon('x') + '</button></div>';
        }
      });
      grid.innerHTML = html;
      grid.hidden = !html;
    }

    function acceptFiles(fileList) {
      var files = Array.prototype.slice.call(fileList || []);
      if (!files.length) return;
      showErr('');
      var room = MAX_ATT_PER_RECORD - totalCount();
      var skipped = 0;
      files.forEach(function (file) {
        if (room <= 0) { skipped += 1; return; }
        room -= 1;
        seq += 1;
        var slot = { key: 'new-' + seq, name: file.name || 'file', status: 'processing' };
        pending.push(slot);
        render();
        processUploadFile(file).then(function (res) {
          if (pending.indexOf(slot) === -1) { flushIdle(); return; }
          slot.status = 'ready';
          slot.kind = res.kind; slot.name = res.name; slot.type = res.type; slot.size = res.size;
          slot.width = res.width; slot.height = res.height;
          slot.blob = res.blob; slot.dataUrl = res.dataUrl; slot.thumb = res.thumb;
          render();
          flushIdle();
        }).catch(function (err) {
          if (pending.indexOf(slot) === -1) { flushIdle(); return; }
          pending = pending.filter(function (p) { return p !== slot; });
          showErr('"' + (file.name || 'File') + '": ' + (err && err.message ? err.message : 'Could not process this file'));
          render();
          flushIdle();
        });
      });
      if (skipped > 0) {
        showErr('You can attach up to ' + MAX_ATT_PER_RECORD + ' files per certificate — ' + skipped + (skipped === 1 ? ' file was' : ' files were') + ' skipped');
      }
      input.value = '';
    }

    grid.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-att-remove]') : null;
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      var key = b.getAttribute('data-att-remove');
      var ex = existingList.filter(function (a) { return a.id === key; })[0];
      if (ex) {
        existingList = existingList.filter(function (a) { return a.id !== key; });
        removedIds.push(key);
        showErr('');
        render();
        return;
      }
      pending = pending.filter(function (p) { return p.key !== key; });
      render();
      flushIdle();
    });

    input.addEventListener('click', function (e) { e.stopPropagation(); });
    drop.addEventListener('click', function (e) { if (e.target !== input) input.click(); });
    drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    input.addEventListener('change', function () { acceptFiles(input.files); });
    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.add('drag'); });
    });
    ['dragleave', 'dragend'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.remove('drag'); });
    });
    drop.addEventListener('drop', function (e) {
      e.preventDefault();
      e.stopPropagation();
      drop.classList.remove('drag');
      if (e.dataTransfer && e.dataTransfer.files) acceptFiles(e.dataTransfer.files);
    });

    render();

    return {
      isBusy: isBusy,
      whenIdle: whenIdle,
      /* Persist queued removals and new files for the saved record */
      commit: function (recordId) {
        var failures = [];
        var added = 0, removed = 0;
        var chain = Promise.resolve();
        removedIds.forEach(function (id) {
          chain = chain.then(function () {
            Store.removeAttachment(recordId, id);
            removed += 1;
            return Files.remove(id).catch(function () { /* ignore */ });
          });
        });
        pending.filter(function (p) { return p.status === 'ready'; }).forEach(function (p) {
          chain = chain.then(function () {
            var id = Store.uid('att');
            var meta = {
              id: id, name: p.name, type: p.type, size: p.size,
              addedAt: new Date().toISOString()
            };
            if (p.width && p.height) { meta.width = p.width; meta.height = p.height; }
            if (p.thumb) meta.thumb = p.thumb;
            return Files.put(id, p.blob, p.dataUrl).then(function () {
              Store.addAttachment(recordId, meta);
              added += 1;
            }).catch(function (err) {
              failures.push({ name: p.name, message: err && err.message ? err.message : 'Could not save the file' });
            });
          });
        });
        return chain.then(function () { return { added: added, removed: removed, failed: failures }; });
      }
    };
  }

  /* Full-screen viewer for one certificate's images / PDFs */
  function openGallery(recId, attId, fromProfile) {
    var rec = Store.findRecord(recId);
    if (!rec) return;
    var emp = Store.findEmployee(rec.employeeId), crs = Store.findCourse(rec.courseId);
    if (!emp || !crs) { UI.toast('This certificate is linked to missing data', 'danger'); return; }
    var atts = (rec.attachments || []).slice();
    if (!atts.length) { UI.toast('No files attached to this certificate', 'info'); return; }

    var currentId = atts.filter(function (a) { return a.id === attId; }).length ? attId : atts[0].id;
    var token = 0, objUrl = null;

    function release() {
      if (objUrl) { try { URL.revokeObjectURL(objUrl); } catch (e) { /* ignore */ } }
      objUrl = null;
    }
    function attsNow() {
      var r = Store.findRecord(recId);
      return r && Array.isArray(r.attachments) ? r.attachments.slice() : [];
    }
    function current() {
      return attsNow().filter(function (a) { return a.id === currentId; })[0] || null;
    }

    UI.modal({
      title: 'Certificate Files',
      subtitle: crs.name + ' — ' + emp.name,
      size: 'lg',
      body: '<div class="gallery" id="galleryRoot"></div>',
      onMount: function (el) {
        var root = el.querySelector('#galleryRoot');

        function paint(state) {
          var a = current();
          if (!a) return;
          var list = attsNow();
          var isPdf = a.type === 'application/pdf';
          var stage;
          if (state === 'loading') {
            stage = '<div class="gallery-stage"><span class="gallery-loading">' + icon('refresh') + ' Loading…</span></div>';
          } else if (state === 'missing') {
            stage = '<div class="gallery-stage"><div class="gal-missing">' + icon('image') + '<strong>File not available</strong><span>This file is missing from browser storage. Upload it again from the certificate edit form, or import a backup that includes it.</span></div></div>';
          } else if (isPdf) {
            stage = '<div class="gallery-stage pdf"><div class="pdf-card">' + icon('file') + '<strong>' + esc(a.name) + '</strong><span class="muted small">PDF document · ' + fmtBytes(a.size) + '</span></div></div>';
          } else {
            stage = '<div class="gallery-stage"><img class="gallery-img" src="' + objUrl + '" alt="' + esc(a.name) + '" /></div>';
          }
          var idx = list.map(function (x) { return x.id; }).indexOf(a.id);
          var meta = '<div class="gal-meta"><span class="muted small">' + esc(a.name) + ' · ' + fmtBytes(a.size) +
            (a.width && a.height ? ' · ' + UI.fmtNum(a.width) + '×' + UI.fmtNum(a.height) + ' px' : '') +
            (list.length > 1 ? ' · ' + (idx + 1) + ' of ' + list.length : '') + '</span>' +
            '<div class="gal-actions">' +
              (isPdf && state === 'ready' ? '<button type="button" class="btn ghost sm" data-gal="open">' + icon('eye') + ' Open PDF</button>' : '') +
              '<button type="button" class="btn ghost sm" data-gal="download"' + (state === 'ready' && objUrl ? '' : ' disabled') + '>' + icon('download') + ' Download</button>' +
              '<button type="button" class="btn danger sm" data-gal="delete">' + icon('trash') + ' Delete</button>' +
            '</div></div>';
          var thumbs = list.length > 1 ? '<div class="gal-thumbs">' + list.map(function (x) {
            return '<button type="button" class="gal-thumb' + (x.id === a.id ? ' active' : '') + '" data-gal="select" data-att="' + esc(x.id) + '" title="' + esc(x.name) + '" aria-label="' + esc(x.name) + '">' + attThumbHtml(x) + '</button>';
          }).join('') + '</div>' : '';
          root.innerHTML = stage + meta + thumbs;
        }

        function show(id) {
          currentId = id;
          var my = ++token;
          release();
          paint('loading');
          var a = current();
          if (!a) return;
          Files.getBlob(a.id).then(function (blob) {
            if (my !== token) return;
            if (!blob) { paint('missing'); return; }
            objUrl = URL.createObjectURL(blob);
            paint('ready');
          }).catch(function () {
            if (my !== token) return;
            paint('missing');
          });
        }

        function askDelete() {
          var a = current();
          if (!a) return;
          var isPdf = a.type === 'application/pdf';
          var label = isPdf ? 'Delete File' : 'Delete Image';
          UI.confirm({
            title: label,
            danger: true,
            confirmLabel: label,
            message: 'This will remove <strong>' + esc(a.name) + '</strong> from this certificate. This action cannot be undone.',
            onConfirm: function () {
              Store.removeAttachment(recId, a.id);
              Files.remove(a.id).catch(function () { /* ignore */ });
              UI.toast(isPdf ? 'File deleted' : 'Image deleted', 'success');
              syncFiles();
              render();
              var rest = attsNow();
              if (rest.length) openGallery(recId, rest[0].id, fromProfile);
              else if (fromProfile && Store.findEmployee(emp.id)) openProfile(emp.id);
            }
          });
        }

        root.addEventListener('click', function (e) {
          var t = e.target.closest ? e.target.closest('[data-gal]') : null;
          if (!t) return;
          var act = t.getAttribute('data-gal');
          if (act === 'select') {
            var id = t.getAttribute('data-att');
            if (id && id !== currentId) show(id);
          } else if (act === 'open') {
            if (!objUrl) return;
            var w = window.open(objUrl, '_blank');
            if (!w) UI.toast('Your browser blocked the new tab — allow pop-ups for this page', 'warn');
          } else if (act === 'download') {
            var a = current();
            if (!objUrl || !a) return;
            var link = document.createElement('a');
            link.href = objUrl;
            link.download = attDownloadName(a);
            document.body.appendChild(link);
            link.click();
            link.remove();
          } else if (act === 'delete') {
            askDelete();
          }
        });

        show(currentId);
      },
      onClose: function () {
        token += 1;
        release();
      }
    });
  }

  /* ============================ ملف الموظف ============================ */

  function profileHtml(emp) {
    var st = Store.employeeStats(emp.id);
    var recs = Store.recordsMeta().filter(function (r) { return r.employeeId === emp.id && r.course; })
      .sort(function (a, b) { return a.daysLeft - b.daysLeft; });

    var recsHtml = recs.length ? recs.map(function (r) {
      var months = r.course.validityMonths || 12;
      var totalDays = Math.max(1, months * 30);
      var pct = r.daysLeft < 0 ? 0 : Math.max(0, Math.min(100, Math.round(r.daysLeft / totalDays * 100)));
      return '<div class="profile-rec">' +
        '<div class="pr-main">' +
          '<strong>' + esc(r.course.name) + '</strong>' +
          '<span class="muted small">' + esc(r.course.code || '') +
            (r.course.authority ? ' · ' + esc(r.course.authority) : '') +
            (r.certNo ? ' · Certificate No. ' + esc(r.certNo) : '') + '</span>' +
          '<div class="pr-progress"><div class="bar-track"><div class="bar-fill ' + UI.daysTone(r.daysLeft) +
            '" style="width:' + pct + '%"></div></div><span class="muted small">' +
            (r.daysLeft < 0 ? 'Expired' : pct + '% remaining') + '</span></div>' +
        '</div>' +
        '<div class="pr-side">' +
          '<span class="num small">' + UI.fmtDate(r.expiryAt) + '</span>' +
          '<span class="days ' + UI.daysTone(r.daysLeft) + '">' + UI.daysText(r.daysLeft) + '</span>' +
        '</div>' +
        '<div class="pr-actions">' +
          '<button class="btn renew sm" type="button" data-action="renew" data-id="' + r.id + '">' + icon('rotate') + ' Renew</button>' +
          '<button class="icon-btn sm" type="button" data-action="edit-rec" data-id="' + r.id + '" title="Edit">' + icon('pencil') + '</button>' +
          '<button class="icon-btn sm danger" type="button" data-action="del-rec" data-id="' + r.id + '" title="Delete">' + icon('trash') + '</button>' +
        '</div>' +
        (r.attachments && r.attachments.length ? '<div class="pr-atts">' + r.attachments.map(function (a) {
          return '<button type="button" class="pr-att" data-action="gallery" data-id="' + r.id + '" data-att="' + esc(a.id) + '" data-from="profile" title="' + esc(a.name) + '" aria-label="View ' + esc(a.name) + '">' + attThumbHtml(a) + '</button>';
        }).join('') + '<span class="muted small">' + plural(r.attachments.length, 'file', 'files') + ' · click to view</span></div>' : '') +
      '</div>';
    }).join('') : '<div class="empty">' + icon('award') + '<strong>No certificates registered for this employee</strong><span class="small">Click "Add Certificate" to record the first course</span></div>';

    return '<div class="profile-head">' +
      UI.avatar(emp.name, 'lg') +
      '<div class="profile-id">' +
        '<div class="profile-name">' + esc(emp.name) + '</div>' +
        '<div class="profile-role">' + esc(emp.role || 'Unspecified') + '</div>' +
        '<div class="profile-tags">' +
          (emp.code ? '<span class="pill violet">ID: ' + esc(emp.code) + '</span>' : '') +
          '<span class="pill">' + esc(emp.department || 'Unspecified') + '</span>' +
          '<span class="pill">' + icon('award') + ' ' + plural(st.total, 'certificate', 'certificates') + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="profile-head-actions">' +
        '<button class="btn primary sm" type="button" data-action="add-rec" data-emp="' + emp.id + '">' + icon('plus') + ' Add Certificate</button>' +
        '<button class="btn ghost sm" type="button" data-action="edit-emp" data-id="' + emp.id + '">' + icon('pencil') + ' Edit</button>' +
      '</div>' +
    '</div>' +
    '<div class="profile-stats">' +
      '<div class="pstat"><strong>' + UI.fmtNum(st.total) + '</strong><span>Total Certificates</span></div>' +
      '<div class="pstat ok"><strong>' + UI.fmtNum(st.valid) + '</strong><span>Valid</span></div>' +
      '<div class="pstat amber"><strong>' + UI.fmtNum(st.expiring) + '</strong><span>Expiring Soon</span></div>' +
      '<div class="pstat danger"><strong>' + UI.fmtNum(st.expired) + '</strong><span>Expired</span></div>' +
    '</div>' +
    '<div class="profile-info-grid">' +
      infoItem('calendar', 'Joining Date', emp.hireDate ? UI.fmtDate(emp.hireDate) : '') +
      infoItem('phone', 'Phone', emp.phone, true) +
      infoItem('mail', 'Email', emp.email, true) +
      infoItem('award', 'License No.', emp.licenseNo, true) +
      infoItem('id', 'National ID', emp.nationalId, true) +
      infoItem('id', 'Passport No.', emp.passportNo, true) +
      infoItem('calendar', 'Passport Expiry', emp.passportExpiry ? UI.fmtDate(emp.passportExpiry) : '') +
      infoItem('plane', 'Last Flight', emp.lastFlight ? UI.fmtDate(emp.lastFlight) : '') +
      infoItem('shield', 'Self-Defense Year', emp.selfDefense, true) +
      infoItem('file', 'CC Record Ref.', emp.ccRef, true) +
      infoItem('pin', 'Address', emp.address) +
    '</div>' +
    '<div class="profile-section-title"><h3>Certificates & Courses</h3><span class="muted small">' +
      plural(recs.length, 'certificate', 'certificates') + ' — soonest expiry first</span></div>' +
    recsHtml;
  }

  function openProfile(id) {
    var emp = Store.findEmployee(id);
    if (!emp) return;
    profileOpenId = null;
    UI.modal({
      title: 'Employee Profile',
      subtitle: 'Employee details, certificates and expiry dates',
      size: 'xl',
      body: profileHtml(emp),
      onClose: function () { if (profileOpenId === id) profileOpenId = null; }
    });
    profileOpenId = id;
  }

  /* ============================ نموذج الموظف ============================ */

  function employeeFormHtml(emp) {
    var v = function (k) { return emp ? esc(emp[k] || '') : ''; };
    var depts = union(Store.DEPARTMENTS, Store.departments());
    var roles = union(Store.ROLES, []);
    if (emp && emp.role && roles.indexOf(emp.role) === -1) roles.push(emp.role);

    return '<form id="empForm" novalidate><div class="form-grid">' +
      '<div class="form-section-title">' + icon('user') + ' Basic Information</div>' +
      '<div class="field"><label for="efName">Full Name <span class="req">*</span></label><input class="input" id="efName" value="' + v('name') + '" placeholder="e.g. Ahmed Mohamed Ali" autocomplete="off" /></div>' +
      '<div class="field"><label for="efCode">ID</label><input class="input" id="efCode" value="' + v('code') + '" placeholder="e.g. 156" autocomplete="off" /></div>' +
      '<div class="field"><label for="efRole">Job Title</label><input class="input" id="efRole" list="roleList" value="' + v('role') + '" placeholder="e.g. Cabin Crew" autocomplete="off" /></div>' +
      '<div class="field"><label for="efDept">Department</label><input class="input" id="efDept" list="deptList" value="' + v('department') + '" placeholder="e.g. Cabin Crew" autocomplete="off" /></div>' +
      '<div class="field"><label for="efHire">Joining Date</label><input class="input" type="date" id="efHire" value="' + v('hireDate') + '" /></div>' +
      '<div class="field"><label for="efPhone">Phone</label><input class="input" id="efPhone" inputmode="tel" value="' + v('phone') + '" placeholder="01xxxxxxxxx" autocomplete="off" /></div>' +
      '<div class="field"><label for="efEmail">Email</label><input class="input" type="email" id="efEmail" value="' + v('email') + '" placeholder="name@example.com" autocomplete="off" /></div>' +
      '<div class="field full"><label for="efAddress">Address</label><input class="input" id="efAddress" value="' + v('address') + '" placeholder="City, street, building no." autocomplete="off" /></div>' +

      '<div class="form-section-title">' + icon('id') + ' Documents & Licenses</div>' +
      '<div class="field"><label for="efLicense">License No.</label><input class="input" id="efLicense" value="' + v('licenseNo') + '" autocomplete="off" /></div>' +
      '<div class="field"><label for="efNational">National ID</label><input class="input" id="efNational" inputmode="numeric" value="' + v('nationalId') + '" autocomplete="off" /></div>' +
      '<div class="field"><label for="efPassport">Passport No.</label><input class="input" id="efPassport" value="' + v('passportNo') + '" autocomplete="off" /></div>' +
      '<div class="field"><label for="efPassportExp">Passport Expiry</label><input class="input" type="date" id="efPassportExp" value="' + v('passportExpiry') + '" /></div>' +
      '<div class="field"><label for="efLastFlight">Last Flight</label><input class="input" type="date" id="efLastFlight" value="' + v('lastFlight') + '" /></div>' +
      '<div class="field"><label for="efSelfDefense">Self-Defense Year</label><input class="input" id="efSelfDefense" inputmode="numeric" value="' + v('selfDefense') + '" placeholder="e.g. 2015" autocomplete="off" /></div>' +
      '<div class="field"><label for="efCcRef">CC Record Ref.</label><input class="input" id="efCcRef" value="' + v('ccRef') + '" placeholder="Optional" autocomplete="off" /></div>' +

      '<div class="form-error" id="efErr" style="grid-column:1/-1"></div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<button class="btn ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn primary" type="submit">' + icon('save') + (emp ? ' Save Changes' : ' Add Employee') + '</button>' +
      '</div></form>' +
      datalistHtml('roleList', roles) + datalistHtml('deptList', depts);
  }

  function openEmployeeForm(id) {
    var backProfile = profileOpenId;
    var emp = id ? Store.findEmployee(id) : null;
    if (id && !emp) return;

    UI.modal({
      title: emp ? 'Edit Employee' : 'Add New Employee',
      subtitle: emp ? emp.name : 'Register the employee details and documents',
      size: 'lg',
      body: employeeFormHtml(emp),
      onMount: function (el) {
        var form = el.querySelector('#empForm');
        var err = el.querySelector('#efErr');
        var get = function (sel) { return form.querySelector(sel).value.trim(); };

        form.addEventListener('submit', function (ev) {
          ev.preventDefault();
          err.textContent = '';
          var d = {
            name: get('#efName'), code: get('#efCode'), role: get('#efRole'),
            department: get('#efDept') || 'Unspecified', hireDate: get('#efHire'),
            phone: get('#efPhone'), email: get('#efEmail'), address: get('#efAddress'),
            licenseNo: get('#efLicense'), nationalId: get('#efNational'),
            passportNo: get('#efPassport'), passportExpiry: get('#efPassportExp'),
            lastFlight: get('#efLastFlight'), selfDefense: get('#efSelfDefense'), ccRef: get('#efCcRef')
          };
          if (!d.name) { err.textContent = 'Please enter the employee name'; form.querySelector('#efName').focus(); return; }
          if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) { err.textContent = 'Invalid email address format'; form.querySelector('#efEmail').focus(); return; }

          if (emp) {
            Store.updateEmployee(emp.id, d);
            UI.toast('Employee changes saved', 'success');
          } else {
            Store.addEmployee(d);
            UI.toast('Employee added successfully', 'success');
          }
          UI.closeModal();
          afterMutation(backProfile);
        });
      }
    });
  }

  /* ============================ نماذج الشهادات ============================ */

  function employeeOptions(selectedId) {
    return Store.data().employees.slice()
      .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'en'); })
      .map(function (e) {
        return '<option value="' + e.id + '"' + (selectedId === e.id ? ' selected' : '') + '>' +
          esc(e.name) + (e.code ? ' (' + esc(e.code) + ')' : '') + '</option>';
      }).join('');
  }

  function courseOptions() {
    return Store.data().courses.slice()
      .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'en'); })
      .map(function (c) {
        return '<option value="' + c.id + '">' + esc(c.name) + ' — valid for ' + UI.fmtNum(c.validityMonths) + ' months</option>';
      }).join('');
  }

  function previewHtml(expiryISO, note) {
    if (!expiryISO) return '<span class="muted">Select a course and completion date to auto-calculate the expiry date</span>';
    var d = Store.daysLeft(expiryISO);
    return '<span>Expiry date: <strong>' + UI.fmtDate(expiryISO) + '</strong></span>' +
      (note ? '<span class="preview-note">' + note + '</span>' : '') +
      '<span class="days ' + UI.daysTone(d) + '">' + UI.daysText(d) + '</span>';
  }

  function openRecordForm(recId, prefillEmpId) {
    if (recId) { openEditRecordForm(recId); return; }

    var backProfile = profileOpenId;
    var today = Store.todayISO();
    var body = '<form id="recForm" novalidate><div class="form-grid">' +
      '<div class="field"><label for="rfEmp">Employee <span class="req">*</span></label>' +
        '<select class="select" id="rfEmp"><option value="">— Select employee —</option>' + employeeOptions(prefillEmpId || '') + '</select></div>' +
      '<div class="field"><label for="rfCourse">Course / Certificate <span class="req">*</span></label>' +
        '<select class="select" id="rfCourse"><option value="">— Select course —</option>' + courseOptions() + '</select></div>' +
      '<div class="field"><label for="rfCompleted">Completion / Renewal Date</label><input class="input" type="date" id="rfCompleted" value="' + today + '" /></div>' +
      '<div class="field"><label for="rfExpiry">Expiry Date</label><input class="input" type="date" id="rfExpiry" /><span class="hint">Auto-calculated from the course validity; you can override it manually.</span></div>' +
      '<div class="field"><label for="rfCert">Certificate No.</label><input class="input" id="rfCert" placeholder="Optional" autocomplete="off" /></div>' +
      '<div class="field"><label for="rfNotes">Notes</label><input class="input" id="rfNotes" placeholder="Optional" autocomplete="off" /></div>' +
      attFieldHtml(null) +
      '<div class="expiry-preview" id="rfPreview"></div>' +
      '<div class="form-error" id="rfErr" style="grid-column:1/-1"></div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<button class="btn ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn primary" type="submit">' + icon('save') + ' Save Certificate</button>' +
      '</div></form>';

    UI.modal({
      title: 'Add Certificate / Course',
      subtitle: 'Link the course to an employee and record the expiry date',
      size: 'lg',
      body: body,
      onMount: function (el) {
        var form = el.querySelector('#recForm');
        var err = el.querySelector('#rfErr');
        var empSel = form.querySelector('#rfEmp');
        var courseSel = form.querySelector('#rfCourse');
        var compIn = form.querySelector('#rfCompleted');
        var expIn = form.querySelector('#rfExpiry');
        var preview = form.querySelector('#rfPreview');
        var attCtrl = initAttachmentField(form, []);
        var expiryDirty = false;
        var busy = false;

        function computed() {
          var c = Store.findCourse(courseSel.value);
          return c && compIn.value ? Store.addMonths(compIn.value, c.validityMonths) : '';
        }
        function refresh() {
          var c = Store.findCourse(courseSel.value);
          var ex = expIn.value;
          var def = computed();
          var note = '';
          if (def && ex && ex !== def) note = 'Default by validity: ' + UI.fmtDate(def) + ' (' + UI.fmtNum(c.validityMonths) + ' months)';
          else if (def && ex === def) note = 'Auto-calculated: completion date + ' + UI.fmtNum(c.validityMonths) + ' months validity';
          preview.innerHTML = previewHtml(ex, note);
        }
        function applyDefault(force) {
          if (force || !expiryDirty) { var d = computed(); if (d) expIn.value = d; }
          refresh();
        }

        courseSel.addEventListener('change', function () { applyDefault(false); err.textContent = ''; });
        compIn.addEventListener('input', function () { applyDefault(false); });
        compIn.addEventListener('change', function () { applyDefault(false); });
        expIn.addEventListener('input', function () { expiryDirty = true; refresh(); });
        expIn.addEventListener('change', function () { expiryDirty = true; refresh(); });
        applyDefault(true);

        form.addEventListener('submit', function (ev) {
          ev.preventDefault();
          if (busy) return;
          err.textContent = '';
          var empId = empSel.value;
          var c = Store.findCourse(courseSel.value);
          if (!empId) { err.textContent = 'Select the employee'; empSel.focus(); return; }
          if (!c) { err.textContent = 'Select the course or certificate'; courseSel.focus(); return; }
          var comp = compIn.value || today;
          var ex = expIn.value || Store.addMonths(comp, c.validityMonths);
          if (ex < comp) { err.textContent = 'Expiry date must be on or after the completion date'; expIn.focus(); return; }
          busy = true;
          var btn = form.querySelector('button[type="submit"]');
          lockSubmit(btn);
          whenAttachmentsIdle(attCtrl).then(function () {
            var rec = Store.addRecord({
              employeeId: empId, courseId: c.id, completedAt: comp, expiryAt: ex,
              certNo: form.querySelector('#rfCert').value.trim(), notes: form.querySelector('#rfNotes').value.trim()
            });
            return commitAttachments(attCtrl, rec.id).then(function (res) {
              UI.closeModal();
              UI.toast(res.added ? 'Certificate added with ' + plural(res.added, 'file', 'files') : 'Certificate added for the employee', 'success');
              afterMutation(backProfile);
              reportAttachmentFailures(res);
            });
          }).catch(function (e) {
            busy = false;
            restoreSubmit(btn, icon('save') + ' Save Certificate');
            err.textContent = (e && e.message) || 'Could not save the certificate';
          });
        });
      }
    });
  }

  function openEditRecordForm(recId) {
    var backProfile = profileOpenId;
    var rec = Store.findRecord(recId);
    if (!rec) return;
    var emp = Store.findEmployee(rec.employeeId), crs = Store.findCourse(rec.courseId);
    if (!emp || !crs) { UI.toast('This certificate is linked to missing data', 'danger'); return; }

    var body = '<form id="recForm" novalidate><div class="form-grid">' +
      '<div class="expiry-preview">' +
        '<span>Employee: <strong>' + esc(emp.name) + '</strong></span>' +
        '<span>Course: <strong>' + esc(crs.name) + '</strong> (validity ' + UI.fmtNum(crs.validityMonths) + ' months)</span>' +
      '</div>' +
      '<div class="field"><label for="rfCompleted">Completion Date</label><input class="input" type="date" id="rfCompleted" value="' + esc(rec.completedAt || '') + '" /></div>' +
      '<div class="field"><label for="rfExpiry">Expiry Date <span class="req">*</span></label><input class="input" type="date" id="rfExpiry" value="' + esc(rec.expiryAt || '') + '" /></div>' +
      '<div class="field"><label for="rfCert">Certificate No.</label><input class="input" id="rfCert" value="' + esc(rec.certNo || '') + '" placeholder="Optional" autocomplete="off" /></div>' +
      '<div class="field"><label for="rfNotes">Notes</label><input class="input" id="rfNotes" value="' + esc(rec.notes || '') + '" placeholder="Optional" autocomplete="off" /></div>' +
      attFieldHtml(rec) +
      '<div class="expiry-preview" id="rfPreview"></div>' +
      '<div class="form-error" id="rfErr" style="grid-column:1/-1"></div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<button class="btn ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn primary" type="submit">' + icon('save') + ' Save Changes</button>' +
      '</div></form>';

    UI.modal({
      title: 'Edit Certificate',
      subtitle: crs.name + ' — ' + emp.name,
      size: 'lg',
      body: body,
      onMount: function (el) {
        var form = el.querySelector('#recForm');
        var err = el.querySelector('#rfErr');
        var compIn = form.querySelector('#rfCompleted');
        var expIn = form.querySelector('#rfExpiry');
        var preview = form.querySelector('#rfPreview');
        var attCtrl = initAttachmentField(form, rec.attachments || []);
        var busy = false;

        function refresh() {
          var ex = expIn.value;
          var def = compIn.value ? Store.addMonths(compIn.value, crs.validityMonths) : '';
          var note = '';
          if (def && ex && ex !== def) note = 'Default by validity: ' + UI.fmtDate(def) + ' (+' + UI.fmtNum(crs.validityMonths) + ' months)';
          else if (def && ex === def) note = 'Matches course validity (' + UI.fmtNum(crs.validityMonths) + ' months)';
          preview.innerHTML = previewHtml(ex, note);
        }
        compIn.addEventListener('input', refresh);
        compIn.addEventListener('change', refresh);
        expIn.addEventListener('input', refresh);
        expIn.addEventListener('change', refresh);
        refresh();

        form.addEventListener('submit', function (ev) {
          ev.preventDefault();
          if (busy) return;
          err.textContent = '';
          var comp = compIn.value;
          var ex = expIn.value;
          if (!ex) { err.textContent = 'Enter the expiry date'; expIn.focus(); return; }
          if (comp && ex < comp) { err.textContent = 'Expiry date must be on or after the completion date'; expIn.focus(); return; }
          busy = true;
          var btn = form.querySelector('button[type="submit"]');
          lockSubmit(btn);
          whenAttachmentsIdle(attCtrl).then(function () {
            Store.updateRecord(rec.id, {
              completedAt: comp, expiryAt: ex,
              certNo: form.querySelector('#rfCert').value.trim(), notes: form.querySelector('#rfNotes').value.trim()
            });
            return commitAttachments(attCtrl, rec.id).then(function (res) {
              UI.closeModal();
              UI.toast('Certificate changes saved', 'success');
              afterMutation(backProfile);
              reportAttachmentFailures(res);
            });
          }).catch(function (e) {
            busy = false;
            restoreSubmit(btn, icon('save') + ' Save Changes');
            err.textContent = (e && e.message) || 'Could not save the certificate';
          });
        });
      }
    });
  }

  /* ============================ نموذج التجديد ============================ */

  function openRenewForm(recId) {
    var backProfile = profileOpenId;
    var rec = Store.findRecord(recId);
    if (!rec) return;
    var emp = Store.findEmployee(rec.employeeId), crs = Store.findCourse(rec.courseId);
    if (!emp || !crs) { UI.toast('This certificate is linked to missing data', 'danger'); return; }
    var today = Store.todayISO();

    var body = '<form id="rnForm" novalidate><div class="form-grid">' +
      '<div class="expiry-preview">' +
        '<span>Employee: <strong>' + esc(emp.name) + '</strong></span>' +
        '<span>Course: <strong>' + esc(crs.name) + '</strong></span>' +
        '<span class="preview-note">Current expiry: ' + UI.fmtDate(rec.expiryAt) + '</span>' +
      '</div>' +
      '<div class="field"><label for="rnCompleted">Renewal / Completion Date <span class="req">*</span></label><input class="input" type="date" id="rnCompleted" value="' + today + '" /></div>' +
      '<div class="field"><label for="rnCert">Certificate No.</label><input class="input" id="rnCert" value="' + esc(rec.certNo || '') + '" placeholder="Optional" autocomplete="off" /></div>' +
      attFieldHtml(rec) +
      '<div class="expiry-preview" id="rnPreview"></div>' +
      '<div class="form-error" id="rnErr" style="grid-column:1/-1"></div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<button class="btn ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn renew" type="submit">' + icon('rotate') + ' Confirm Renewal</button>' +
      '</div></form>';

    UI.modal({
      title: 'Renew Certificate',
      subtitle: crs.name + ' — ' + emp.name,
      size: 'lg',
      body: body,
      onMount: function (el) {
        var form = el.querySelector('#rnForm');
        var err = el.querySelector('#rnErr');
        var compIn = form.querySelector('#rnCompleted');
        var preview = el.querySelector('#rnPreview');
        var attCtrl = initAttachmentField(form, rec.attachments || []);
        var busy = false;

        function newExpiry() { return compIn.value ? Store.addMonths(compIn.value, crs.validityMonths) : ''; }
        function refresh() {
          var ex = newExpiry();
          preview.innerHTML = previewHtml(ex, ex ? 'New validity: ' + UI.fmtNum(crs.validityMonths) + ' months from the renewal date' : '');
        }
        compIn.addEventListener('input', refresh);
        compIn.addEventListener('change', refresh);
        refresh();

        form.addEventListener('submit', function (ev) {
          ev.preventDefault();
          if (busy) return;
          err.textContent = '';
          var comp = compIn.value;
          if (!comp) { err.textContent = 'Enter the renewal date'; compIn.focus(); return; }
          var ex = newExpiry();
          busy = true;
          var btn = form.querySelector('button[type="submit"]');
          lockSubmit(btn);
          whenAttachmentsIdle(attCtrl).then(function () {
            Store.renewRecord(rec.id, comp, form.querySelector('#rnCert').value.trim());
            return commitAttachments(attCtrl, rec.id).then(function (res) {
              UI.closeModal();
              UI.toast('Certificate renewed — new expiry: ' + UI.fmtDate(ex), 'success');
              afterMutation(backProfile);
              reportAttachmentFailures(res);
            });
          }).catch(function (e) {
            busy = false;
            restoreSubmit(btn, icon('rotate') + ' Confirm Renewal');
            err.textContent = (e && e.message) || 'Could not renew the certificate';
          });
        });
      }
    });
  }

  /* ============================ نموذج الدورة ============================ */

  function openCourseForm(id) {
    var c = id ? Store.findCourse(id) : null;
    if (id && !c) return;
    var v = function (k) { return c ? esc(c[k] == null ? '' : c[k]) : ''; };

    var body = '<form id="crsForm" novalidate><div class="form-grid">' +
      '<div class="field"><label for="cfName">Course / Certificate Name <span class="req">*</span></label><input class="input" id="cfName" value="' + v('name') + '" placeholder="e.g. General Safety" autocomplete="off" /></div>' +
      '<div class="field"><label for="cfCode">Code</label><input class="input" id="cfCode" value="' + v('code') + '" placeholder="e.g. GS" autocomplete="off" /></div>' +
      '<div class="field"><label for="cfAuthority">Issuing Authority</label><input class="input" id="cfAuthority" value="' + v('authority') + '" placeholder="e.g. Safety Department" autocomplete="off" /></div>' +
      '<div class="field"><label for="cfValidity">Validity Period (months) <span class="req">*</span></label><input class="input" type="number" id="cfValidity" min="1" max="600" value="' + (c ? esc(c.validityMonths) : '12') + '" /></div>' +
      '<div class="field"><label for="cfCategory">Category</label><select class="select" id="cfCategory">' +
        '<option value="training"' + (!c || c.category !== 'document' ? ' selected' : '') + '>Training Course</option>' +
        '<option value="document"' + (c && c.category === 'document' ? ' selected' : '') + '>Document / License</option>' +
      '</select></div>' +
      '<div class="field"><label>Mandatory</label><label class="check-line"><input type="checkbox" id="cfMandatory"' + (!c || c.mandatory ? ' checked' : '') + ' /> Mandatory for all crew</label></div>' +
      '<div class="form-error" id="cfErr" style="grid-column:1/-1"></div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<button class="btn ghost" type="button" data-modal-close>Cancel</button>' +
        '<button class="btn primary" type="submit">' + icon('save') + (c ? ' Save Changes' : ' Add Course') + '</button>' +
      '</div></form>';

    UI.modal({
      title: c ? 'Edit Catalog Course' : 'Add New Course',
      subtitle: 'Course name, validity period and issuing authority',
      size: 'lg',
      body: body,
      onMount: function (el) {
        var form = el.querySelector('#crsForm');
        var err = el.querySelector('#cfErr');
        form.addEventListener('submit', function (ev) {
          ev.preventDefault();
          err.textContent = '';
          var name = form.querySelector('#cfName').value.trim();
          var months = parseInt(form.querySelector('#cfValidity').value, 10);
          if (!name) { err.textContent = 'Enter the course name'; form.querySelector('#cfName').focus(); return; }
          if (isNaN(months) || months < 1 || months > 600) { err.textContent = 'Validity must be a number between 1 and 600 months'; form.querySelector('#cfValidity').focus(); return; }
          var d = {
            name: name, code: form.querySelector('#cfCode').value.trim(),
            authority: form.querySelector('#cfAuthority').value.trim(),
            validityMonths: months, category: form.querySelector('#cfCategory').value,
            mandatory: form.querySelector('#cfMandatory').checked
          };
          if (c) {
            Store.updateCourse(c.id, d);
            UI.toast('Course changes saved', 'success');
          } else {
            Store.addCourse(d);
            UI.toast('Course added to the catalog', 'success');
          }
          UI.closeModal();
          afterMutation(null);
        });
      }
    });
  }

  /* ============================ الحذف والتأكيدات ============================ */

  function confirmDeleteEmployee(id) {
    var emp = Store.findEmployee(id);
    if (!emp) return;
    var count = Store.data().records.filter(function (r) { return r.employeeId === id; }).length;
    UI.confirm({
      title: 'Delete Employee',
      danger: true,
      confirmLabel: 'Delete Employee',
      message: 'This will permanently delete <strong>' + esc(emp.name) + '</strong>' +
        (count ? ' along with <strong>' + UI.fmtNum(count) + '</strong> registered ' + (count === 1 ? 'certificate' : 'certificates') : '') +
        ' and all related reminders. This action cannot be undone.',
      onConfirm: function () {
        Store.deleteEmployee(id);
        UI.toast('Employee deleted', 'success');
        afterMutation(null);
      }
    });
  }

  function confirmDeleteRecord(id) {
    var back = profileOpenId;
    var rec = Store.findRecord(id);
    if (!rec) return;
    var emp = Store.findEmployee(rec.employeeId), crs = Store.findCourse(rec.courseId);
    UI.confirm({
      title: 'Delete Certificate',
      danger: true,
      confirmLabel: 'Delete Certificate',
      message: 'This will permanently delete certificate <strong>' + esc(crs ? crs.name : '') + '</strong>' +
        (emp ? ' for <strong>' + esc(emp.name) + '</strong>' : '') +
        ' along with its reminders. Are you sure?',
      onConfirm: function () {
        Store.deleteRecord(id);
        UI.toast('Certificate deleted', 'success');
        afterMutation(back);
      }
    });
  }

  function confirmDeleteCourse(id) {
    var c = Store.findCourse(id);
    if (!c) return;
    var used = Store.courseUsage(id);
    if (used > 0) {
      UI.toast('Cannot delete "' + c.name + '": used by ' + UI.fmtNum(used) + ' registered ' + (used === 1 ? 'certificate' : 'certificates'), 'danger');
      return;
    }
    UI.confirm({
      title: 'Delete Catalog Course',
      danger: true,
      confirmLabel: 'Delete Course',
      message: 'This will permanently delete <strong>' + esc(c.name) + '</strong> from the course catalog. Are you sure?',
      onConfirm: function () {
        Store.deleteCourse(id);
        UI.toast('Course removed from catalog', 'success');
        afterMutation(null);
      }
    });
  }

  /* ============================ مراحل التذكير ============================ */

  function addMilestone() {
    var input = $('#newMilestone');
    if (!input) return;
    var raw = String(input.value).trim();
    var m = parseInt(raw, 10);
    if (raw === '' || isNaN(m) || m < 0 || m > 3650) {
      UI.toast('Enter a valid number of days between 0 and 3650', 'danger');
      input.focus();
      return;
    }
    var cur = Store.data().settings.milestones;
    if (cur.indexOf(m) !== -1) {
      UI.toast('This milestone already exists: ' + Store.milestoneLabel(m), 'warn');
      input.focus();
      return;
    }
    var created = Store.setMilestones(cur.concat([m]));
    render();
    afterDataChange(created);
    UI.toast('Reminder milestone added: ' + Store.milestoneLabel(m), 'success');
  }

  function removeMilestone(m) {
    var cur = Store.data().settings.milestones;
    if (isNaN(m)) return;
    if (cur.length <= 1) { UI.toast('Keep at least one reminder milestone', 'danger'); return; }
    if (cur.indexOf(m) === -1) return;
    var created = Store.setMilestones(cur.filter(function (x) { return x !== m; }));
    render();
    afterDataChange(created);
    UI.toast('Milestone removed: ' + Store.milestoneLabel(m), 'info');
  }

  /* ============================ التصدير والاستيراد ============================ */

  function csvCell(v) {
    return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  }

  function exportCSV() {
    var meta = Store.recordsMeta().filter(function (r) { return r.employee && r.course; })
      .sort(function (a, b) { return a.daysLeft - b.daysLeft; });
    var statusAr = { valid: 'Valid', expiring: 'Expiring Soon', expired: 'Expired' };
    var rows = [['Employee Name', 'ID', 'Job Title', 'Department', 'Course / Certificate', 'Course Code',
      'Issuing Authority', 'Completion Date', 'Expiry Date', 'Days Left', 'Status', 'Certificate No.']];
    meta.forEach(function (r) {
      rows.push([
        r.employee.name, r.employee.code || '', r.employee.role || '', r.employee.department || '',
        r.course.name, r.course.code || '', r.course.authority || '',
        r.completedAt || '', r.expiryAt, r.daysLeft, statusAr[r.status] || r.status, r.certNo || ''
      ]);
    });
    var csv = '\ufeff' + rows.map(function (row) { return row.map(csvCell).join(','); }).join('\r\n');
    UI.download('crew-certificates-' + Store.todayISO() + '.csv', csv, 'text/csv;charset=utf-8');
    UI.toast('Exported ' + UI.fmtNum(meta.length) + ' certificates to CSV', 'success');
  }


  /* ---- Export crew list as .xlsx in the original crew-list layout ---- */
  function exportCrewXLSX() {
    var db = Store.data();
    var courseCodeById = {};
    db.courses.forEach(function (c) { courseCodeById[c.id] = c.code; });
    // latest expiry per employee + course code
    var expiry = {};
    db.records.forEach(function (r) {
      var code = courseCodeById[r.courseId];
      if (!code || !r.expiryAt) return;
      var key = r.employeeId + '|' + code;
      if (!expiry[key] || r.expiryAt > expiry[key]) expiry[key] = r.expiryAt;
    });
    function exp(empId, code) { return expiry[empId + '|' + code] || ''; }

    var headers = ['ID', 'NAME', 'RANK', 'DATE OF JOINING ', 'LICENSE N0.', 'MEDICAL', 'TYPE',
      'GENERAL SAFETY', 'PRACTICAL', '     AED', 'FIRST AID', ' SMS', 'DGR', 'Security',
      '    CRM', 'LAST FLT', 'Self defense', 'instructor', 'examinar', 'Competency',
      'CC TR RECORD REF', ' Nationa ID', 'PASSPORT', 'PASSPORT EXPIRY', 'Address', 'Phone no.', 'Email'];
    var widths = [10.11, 22.89, 12, 15.44, 14.89, 12.89, 14.66, 14.33, 12, 14.66, 12.89, 13.33,
      16.66, 14.22, 15.44, 13.11, 13.44, 12, 12, 14.78, 15, 19.44, 13.22, 23.89, 51.78, 22.78, 43.44];

    var rows = db.employees.map(function (e) {
      return [
        numOrText(e.code), e.name || '', e.role || '', dateCell(e.hireDate), numOrText(e.licenseNo),
        dateCell(exp(e.id, 'MED')), dateCell(exp(e.id, 'TYPE')), dateCell(exp(e.id, 'GS')),
        dateCell(exp(e.id, 'PRAC')), dateCell(exp(e.id, 'AED')), dateCell(exp(e.id, 'FA')),
        dateCell(exp(e.id, 'SMS')), dateCell(exp(e.id, 'DGR')), dateCell(exp(e.id, 'SEC')),
        dateCell(exp(e.id, 'CRM')), dateCell(e.lastFlight), e.selfDefense || '', '', '',
        dateCell(exp(e.id, 'COMP')), e.ccRef || '', e.nationalId || '', e.passportNo || '',
        dateCell(e.passportExpiry || exp(e.id, 'PPT')), e.address || '', e.phone || '', e.email || ''
      ];
    });

    function numOrText(v) {
      v = String(v == null ? '' : v).trim();
      return /^\d+$/.test(v) ? { n: Number(v) } : v;
    }
    function dateCell(iso) {
      if (!iso) return '';
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
      if (!m) return String(iso);
      var serial = Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000);
      return { d: serial };
    }

    var blob = buildXLSX(headers, rows, widths);
    UI.download('crew list updated ' + Store.todayISO() + '.xlsx', blob,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    UI.toast('Exported ' + UI.fmtNum(rows.length) + ' employees to Excel', 'success');
  }

  function buildXLSX(headers, rows, widths) {
    function escXml(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
    function colName(i) {
      var s = '';
      i += 1;
      while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
      return s;
    }
    function cellXml(r, c, v, isHeader) {
      var ref = colName(c) + r;
      if (v === '' || v == null) return '';
      if (typeof v === 'object' && v.d != null) return '<c r="' + ref + '" s="2"><v>' + v.d + '</v></c>';
      if (typeof v === 'object' && v.n != null) return '<c r="' + ref + '"><v>' + v.n + '</v></c>';
      return '<c r="' + ref + '"' + (isHeader ? ' s="1"' : '') + ' t="inlineStr"><is><t xml:space="preserve">' +
        escXml(v) + '</t></is></c>';
    }
    var cols = widths.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join('');
    var sheetRows = ['<row r="1">' + headers.map(function (h, c) { return cellXml(1, c, h, true); }).join('') + '</row>'];
    rows.forEach(function (row, ri) {
      sheetRows.push('<row r="' + (ri + 2) + '">' +
        row.map(function (v, c) { return cellXml(ri + 2, c, v, false); }).join('') + '</row>');
    });
    var sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<cols>' + cols + '</cols><sheetData>' + sheetRows.join('') + '</sheetData></worksheet>';
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="d/m/yyyy"/></numFmts>' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFF0000"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/><bgColor rgb="FFD9E2F3"/></patternFill></fill></fills>' +
      '<borders count="1"><border/></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>';
    var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>';
    var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
    return zipStore([
      ['[Content_Types].xml', contentTypes],
      ['_rels/.rels', rootRels],
      ['xl/workbook.xml', workbook],
      ['xl/_rels/workbook.xml.rels', wbRels],
      ['xl/worksheets/sheet1.xml', sheet],
      ['xl/styles.xml', styles]
    ]);
  }

  /* Minimal ZIP writer (stored, no compression) for the .xlsx export */
  function zipStore(files) {
    var enc = new TextEncoder();
    var crcTable = zipStore._crc;
    if (!crcTable) {
      crcTable = zipStore._crc = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        crcTable[n] = c >>> 0;
      }
    }
    function crc32(bytes) {
      var crc = 0xFFFFFFFF;
      for (var i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
      return (crc ^ 0xFFFFFFFF) >>> 0;
    }
    var chunks = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f[0]), data = enc.encode(f[1]), crc = crc32(data);
      var local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // UTF-8 names
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(local.buffer), name, data);
      var cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, data.length, true);
      cen.setUint32(24, data.length, true);
      cen.setUint16(28, name.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var centralSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    return new Blob(chunks.concat(central, [new Uint8Array(end.buffer)]),
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function exportJSONFile() {
    UI.download('crew-training-backup-' + Store.todayISO() + '.json', Store.exportJSON(), 'application/json');
    UI.toast('Backup downloaded', 'success');
  }

  function triggerImport() {
    var f = $('#importFile');
    if (!f) return;
    f.value = '';
    f.click();
  }

  function resetFilters() {
    state.empSearch = ''; state.empDept = 'all'; state.empPage = 1;
    state.recSearch = ''; state.recStatus = 'all'; state.recCourse = 'all'; state.recPage = 1;
    state.alertTab = 'active';
  }

  function handleImportFile(input) {
    var file = input.files && input.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var ok = Store.importJSON(String(reader.result));
      if (!ok) { UI.toast('Invalid file — make sure it is a JSON backup exported from this app', 'danger'); return; }
      var pending = Store.takePendingFiles();
      resetFilters();
      applyTheme(Store.data().settings.theme);
      var created = Store.runReminders();
      render();
      syncFiles();
      afterDataChange(created);
      UI.toast('Backup imported successfully' + (pending.length ? ' — restoring ' + plural(pending.length, 'attached file', 'attached files') + '…' : ''), 'success');
      writePendingFiles(pending).then(function (res) {
        if (res.failed.length) {
          UI.toast((res.failed.length === 1 ? '1 attached file' : res.failed.length + ' attached files') + ' could not be restored: ' + res.failed[0].message, 'danger');
        } else if (res.ok) {
          UI.toast(plural(res.ok, 'attached file', 'attached files') + ' restored from the backup', 'success');
        }
        if (state.view === 'settings') render();
      });
    };
    reader.onerror = function () { UI.toast('Could not read the file', 'danger'); };
    reader.readAsText(file, 'utf-8');
  }

  function clearLog() {
    UI.confirm({
      title: 'Clear Reminder History',
      danger: true,
      confirmLabel: 'Clear History',
      message: 'This clears all reminders in the history. Active alerts remain unaffected. Are you sure?',
      onConfirm: function () {
        Store.clearNotifications();
        UI.toast('Reminder history cleared', 'success');
        render();
      }
    });
  }

  function confirmReset() {
    UI.confirm({
      title: 'Reset Data',
      danger: true,
      confirmLabel: 'Reset',
      message: 'All changes and additions will be cleared and the original data from ' +
        '<strong>crew list updated.xlsx</strong> (11 employees, 99 certificates) will be restored. This action cannot be undone.',
      onConfirm: function () {
        Store.resetDemo();
        resetFilters();
        applyTheme(Store.data().settings.theme);
        var created = Store.runReminders();
        go('overview', true);
        syncFiles();
        afterDataChange(created);
        UI.toast('Data reset from the original crew file', 'success');
      }
    });
  }

  /* ============================ المظهر وإشعارات المتصفح ============================ */

  function toggleTheme() {
    var next = Store.data().settings.theme === 'dark' ? 'light' : 'dark';
    Store.setTheme(next);
    applyTheme(next);
    if (state.view === 'settings') render();
    UI.toast(next === 'light' ? 'Switched to light mode' : 'Switched to dark mode', 'info');
  }

  function toggleBrowserNotif() {
    var settings = Store.data().settings;
    if (settings.browserNotif) {
      Store.setBrowserNotif(false);
      if (state.view === 'settings') render();
      UI.toast('Browser notifications turned off', 'info');
      return;
    }
    if (typeof Notification === 'undefined') {
      UI.toast('This browser does not support notifications', 'danger');
      return;
    }
    var finish = function (granted) {
      Store.setBrowserNotif(!!granted);
      if (state.view === 'settings') render();
      updateBadges();
      UI.toast(granted ? 'Browser notifications enabled — you will get alerts on your device' : 'Notification permission not granted. You can enable it in your browser settings', granted ? 'success' : 'warn');
    };
    try {
      if (Notification.permission === 'granted') { finish(true); return; }
      if (Notification.permission === 'denied') { finish(false); return; }
      var p = Notification.requestPermission(finish);
      if (p && typeof p.then === 'function') p.then(finish);
    } catch (err) { finish(false); }
  }

  /* ============================ موزّع الأحداث ============================ */

  function handleAction(action, btn) {
    var id = btn.getAttribute('data-id');
    switch (action) {
      case 'add-emp': openEmployeeForm(null); break;
      case 'edit-emp': openEmployeeForm(id); break;
      case 'del-emp': confirmDeleteEmployee(id); break;
      case 'profile': openProfile(id); break;
      case 'gallery': openGallery(id, btn.getAttribute('data-att') || null, btn.getAttribute('data-from') === 'profile'); break;

      case 'add-rec': openRecordForm(null, btn.getAttribute('data-emp') || ''); break;
      case 'edit-rec': openRecordForm(id); break;
      case 'renew': openRenewForm(id); break;
      case 'del-rec': confirmDeleteRecord(id); break;

      case 'add-course': openCourseForm(null); break;
      case 'edit-course': openCourseForm(id); break;
      case 'del-course': confirmDeleteCourse(id); break;

      case 'add-milestone': addMilestone(); break;
      case 'del-milestone': removeMilestone(parseInt(btn.getAttribute('data-days'), 10)); break;

      case 'export-json': exportJSONFile(); break;
      case 'import-json': triggerImport(); break;
      case 'export-csv': exportCSV(); break;
      case 'export-xlsx': exportCrewXLSX(); break;
      case 'reset-data': confirmReset(); break;

      case 'gs-connect': connectGSheet(); break;
      case 'gs-sync': syncGSheetNow(); break;
      case 'gs-load': loadGSheetNow(); break;
      case 'gs-guide': openGSheetGuide(); break;
      case 'gs-disconnect': disconnectGSheet(); break;

      case 'read-notif':
        if (id) { Store.markRead(id); render(); updateBadges(); }
        break;
      case 'mark-all-read':
        Store.markAllRead(); render(); updateBadges();
        UI.toast('All reminders marked as read', 'success');
        break;
      case 'clear-log': clearLog(); break;

      default: break;
    }
  }

  function onDocClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var nav = t.closest('[data-nav]');
    if (nav) { go(nav.getAttribute('data-nav')); return; }

    var tab = t.closest('[data-tab]');
    if (tab) {
      state.alertTab = tab.getAttribute('data-tab') === 'history' ? 'history' : 'active';
      render();
      return;
    }

    var sort = t.closest('[data-rec-sort]');
    if (sort) {
      var key = sort.getAttribute('data-rec-sort');
      if (state.recSort.key === key) state.recSort.dir = state.recSort.dir === 'asc' ? 'desc' : 'asc';
      else state.recSort = { key: key, dir: 'asc' };
      state.recPage = 1;
      refreshRecordsTable();
      return;
    }

    var ep = t.closest('[data-emp-page]');
    if (ep) {
      state.empPage += ep.getAttribute('data-emp-page') === 'next' ? 1 : -1;
      refreshEmployeesTable();
      return;
    }

    var rp = t.closest('[data-rec-page]');
    if (rp) {
      state.recPage += rp.getAttribute('data-rec-page') === 'next' ? 1 : -1;
      refreshRecordsTable();
      return;
    }

    var toggle = t.closest('[data-toggle]');
    if (toggle) {
      var kind = toggle.getAttribute('data-toggle');
      if (kind === 'theme') toggleTheme();
      else if (kind === 'browser-notif') toggleBrowserNotif();
      else if (kind === 'gs-auto') toggleGSheetAuto();
      return;
    }

    var act = t.closest('[data-action]');
    if (act) { handleAction(act.getAttribute('data-action'), act); return; }
  }

  function onDocInput(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'recSearch') { state.recSearch = t.value; state.recPage = 1; refreshRecordsTable(); }
    else if (t.id === 'empSearch') { state.empSearch = t.value; state.empPage = 1; refreshEmployeesTable(); }
  }

  function onDocChange(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'empDept') { state.empDept = t.value; state.empPage = 1; refreshEmployeesTable(); }
    else if (t.id === 'recStatus') { state.recStatus = t.value; state.recPage = 1; refreshRecordsTable(); }
    else if (t.id === 'recCourse') { state.recCourse = t.value; state.recPage = 1; refreshRecordsTable(); }
    else if (t.id === 'importFile') { handleImportFile(t); }
  }

  function bindEvents() {
    var menu = $('#menuBtn'); if (menu) menu.addEventListener('click', openSidebar);
    var ov = $('#overlay'); if (ov) ov.addEventListener('click', closeSidebar);
    var theme = $('#themeBtn'); if (theme) theme.addEventListener('click', toggleTheme);
    var bell = $('#bellBtn'); if (bell) bell.addEventListener('click', function () { go('alerts'); });

    var gs = $('#globalSearch');
    if (gs) gs.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      state.recSearch = gs.value.trim();
      state.recStatus = 'all';
      state.recCourse = 'all';
      state.recPage = 1;
      go('records', true);
      gs.value = '';
      gs.blur();
    });

    document.addEventListener('click', onDocClick);
    document.addEventListener('input', onDocInput);
    document.addEventListener('change', onDocChange);
    document.addEventListener('fta:gsync', onGSyncEvent);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSidebar();
    });
  }

  /* فحص دوري للتذكيرات (لو التطبيق فاتح لفترة طويلة) */
  function tickReminders() {
    var created = Store.runReminders();
    if (!created.length) return;
    if (state.view === 'alerts') render();
    afterDataChange(created);
  }

  function init() {
    bindEvents();
    initMobile();
    var created = Store.init();
    applyTheme(Store.data().settings.theme);
    render();
    syncFiles();
    afterDataChange(created);
    registerServiceWorker();
    GSheet.start({ applier: applyRemoteState });
    refreshGSheetUI();
    setInterval(tickReminders, 60000);
  }

  init();
})();
