/* =========================================================
   UI — عناصر واجهة مشتركة: أيقونات، تنسيقات، Toast، Modals
   ========================================================= */
const UI = (function () {
  'use strict';

  var MONTHS = Store.MONTHS_AR;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtNum(n) { return new Intl.NumberFormat('en-US').format(Math.round(Number(n) || 0)); }

  function parseISO(iso) {
    if (!iso) return null;
    var p = String(iso).split('-');
    if (p.length < 3) return null;
    return new Date(+p[0], (+p[1]) - 1, +p[2]);
  }

  function fmtDate(iso) {
    var d = parseISO(iso);
    if (!d) return '—';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  function fmtDateShort(iso) {
    var d = parseISO(iso);
    if (!d) return '—';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2);
  }

  function fmtDateTime(isoDateTime) {
    var d = new Date(isoDateTime);
    if (isNaN(d.getTime())) return '—';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ' — ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function relTime(isoDateTime) {
    var d = new Date(isoDateTime);
    if (isNaN(d.getTime())) return '';
    var diff = Math.round((Date.now() - d.getTime()) / 1000);
    if (diff < 60) return 'just now';
    if (diff < 3600) return Math.floor(diff / 60) + ' min ago';
    if (diff < 86400) return Math.floor(diff / 3600) + ' hr ago';
    if (diff < 172800) return 'yesterday';
    if (diff < 604800) return Math.floor(diff / 86400) + ' days ago';
    return fmtDate(fmtISODate(d));
  }

  function fmtISODate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /* Remaining time label */
  function daysText(days) {
    if (days === null || days === undefined) return '—';
    if (days < 0) {
      var overdue = Math.abs(days);
      return fmtNum(overdue) + (overdue === 1 ? ' day overdue' : ' days overdue');
    }
    if (days === 0) return 'Expires today';
    if (days === 1) return '1 day left';
    return fmtNum(days) + ' days left';
  }

  /* كلاس لوني حسب الخطورة */
  function daysTone(days) {
    if (days < 0) return 'danger';
    if (days === 0) return 'danger';
    if (days <= 30) return 'warn';
    if (days <= 90) return 'amber';
    return 'ok';
  }

  var STATUS_LABEL = { valid: 'Valid', expiring: 'Expiring Soon', expired: 'Expired' };
  var STATUS_TONE = { valid: 'ok', expiring: 'warn', expired: 'danger' };

  function statusBadge(status) {
    return '<span class="badge ' + (STATUS_TONE[status] || 'neutral') + '">' + (STATUS_LABEL[status] || status) + '</span>';
  }

  function segmentBadge(seg) {
    var tone = seg === 'VIP' ? 'vip' : (seg === 'New' || seg === 'جديد' ? 'info' : 'neutral');
    return '<span class="badge ' + tone + '">' + esc(seg) + '</span>';
  }

  /* ------------------------- الأيقونات ------------------------- */

  var ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/>',
    bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
    chevronRight: '<path d="M9 6l6 6-6 6"/>',
    chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pencil: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M21 15l-4.5-4.5L7 20"/>',
    share: '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    cloud: '<path d="M17.5 19H7a4.5 4.5 0 0 1-.9-8.9A6 6 0 0 1 17.7 9a5 5 0 0 1-.2 10z"/>',
    sheet: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    award: '<circle cx="12" cy="9" r="5"/><path d="M8.5 13.5L7 22l5-2.5L17 22l-1.5-8.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    alert: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v4M12 17.5v.01"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
    rotate: '<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4v7h-7"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    pin: '<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    plane: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3.2 3.2 0 0 1 0 6.1"/><path d="M18 14.6c2 .8 3.3 2.6 3.3 5.4"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    sliders: '<path d="M5 21v-7M5 10V3M12 21v-9M12 8V3M19 21v-5M19 12V3"/><circle cx="5" cy="12" r="2"/><circle cx="12" cy="10" r="2"/><circle cx="19" cy="14" r="2"/>',
    file: '<path d="M6 3h8l4 4v14H6V3z"/><path d="M14 3v4h4"/>',
    save: '<path d="M5 3h11l3 3v15H5V3z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
    id: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="12" r="2"/><path d="M5.5 16.5c.8-1.3 2-2 3.5-2s2.7.7 3.5 2M14.5 10h4M14.5 14h3"/>',
    logout: '<path d="M15 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-5 4 5 4M5 12h11"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'
  };

  function icon(name, cls) {
    return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  /* ------------------------- الصور الرمزية ------------------------- */

  var AV_TONES = ['violet', 'cyan', 'green', 'amber', 'pink', 'blue', 'teal', 'rose'];

  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].charAt(0);
    return parts[0].charAt(0) + parts[parts.length - 1].charAt(0);
  }

  function avatar(name, size) {
    var h = 0;
    for (var i = 0; i < String(name).length; i++) h = (h * 31 + name.charCodeAt(i)) % 9973;
    var tone = AV_TONES[h % AV_TONES.length];
    var cls = size === 'xs' ? ' xs' : (size === 'lg' ? ' lg' : (size === 'md' ? '' : ' sm'));
    return '<span class="avatar ' + tone + cls + '">' + esc(initials(name)) + '</span>';
  }

  /* ------------------------- Toast ------------------------- */

  function toast(message, type) {
    var box = document.getElementById('toasts');
    if (!box) return;
    type = type || 'success';
    var el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = icon(type === 'danger' ? 'alert' : (type === 'info' ? 'info' : (type === 'warn' ? 'clock' : 'check'))) +
      '<span>' + esc(message) + '</span>';
    box.appendChild(el);

    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 260);
    }, 4200);
  }

  /* ------------------------- Modal ------------------------- */

  var modalEscHandler = null;
  var modalOnClose = null;

  function closeModal() {
    var root = document.getElementById('modalRoot');
    if (!root) return;
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (modalEscHandler) { document.removeEventListener('keydown', modalEscHandler); modalEscHandler = null; }
    var cb = modalOnClose; modalOnClose = null;
    if (typeof cb === 'function') cb();
  }

  function modal(opts) {
    opts = opts || {};
    var root = document.getElementById('modalRoot');
    if (!root) return null;
    closeModal();

    var wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML =
      '<div class="modal-card ' + (opts.size || 'md') + '" role="dialog" aria-modal="true">' +
        '<div class="modal-head">' +
          '<div class="modal-titles"><h2>' + esc(opts.title || '') + '</h2>' +
            (opts.subtitle ? '<p class="muted small">' + esc(opts.subtitle) + '</p>' : '') + '</div>' +
          '<button class="icon-btn" data-modal-close type="button" aria-label="Close">' + icon('x') + '</button>' +
        '</div>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
      '</div>';

    root.appendChild(wrap);
    document.body.classList.add('modal-open');

    wrap.addEventListener('mousedown', function (e) {
      if (e.target === wrap) closeModal();
    });
    wrap.querySelectorAll('[data-modal-close]').forEach(function (b) {
      b.addEventListener('click', closeModal);
    });

    modalOnClose = opts.onClose || null;
    modalEscHandler = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
    };
    document.addEventListener('keydown', modalEscHandler);

    if (typeof opts.onMount === 'function') opts.onMount(wrap);

    // تركيز أول حقل
    var first = wrap.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea');
    if (first) setTimeout(function () { try { first.focus(); } catch (err) { /* تجاهل */ } }, 40);

    return wrap;
  }

  function confirm(opts) {
    opts = opts || {};
    modal({
      title: opts.title || 'Confirm',
      size: 'sm',
      body:
        '<div class="confirm-body">' +
          '<div class="confirm-icon ' + (opts.danger ? 'danger' : 'info') + '">' + icon(opts.danger ? 'alert' : 'info') + '</div>' +
          '<p>' + (opts.message || 'Are you sure?') + '</p>' +
        '</div>' +
        '<div class="modal-foot">' +
          '<button class="btn ghost" type="button" data-modal-close>Cancel</button>' +
          '<button class="btn ' + (opts.danger ? 'danger-solid' : 'primary') + '" type="button" id="confirmOk">' + esc(opts.confirmLabel || 'Confirm') + '</button>' +
        '</div>',
      onMount: function (el) {
        el.querySelector('#confirmOk').addEventListener('click', function () {
          closeModal();
          if (typeof opts.onConfirm === 'function') opts.onConfirm();
        });
      }
    });
  }

  /* ------------------------- تنزيل ملف نصي ------------------------- */

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  return {
    esc: esc,
    fmtNum: fmtNum,
    fmtDate: fmtDate,
    fmtDateShort: fmtDateShort,
    fmtDateTime: fmtDateTime,
    fmtISODate: fmtISODate,
    relTime: relTime,
    daysText: daysText,
    daysTone: daysTone,
    statusBadge: statusBadge,
    segmentBadge: segmentBadge,
    statusLabel: STATUS_LABEL,
    icon: icon,
    avatar: avatar,
    toast: toast,
    modal: modal,
    closeModal: closeModal,
    confirm: confirm,
    download: download
  };
})();
