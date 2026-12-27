/* =========================================================
   GSheet — optional Google Sheets sync.
   Talks to the Apps Script Web App in apps-script/Code.gs:
   the whole app backup (JSON, with attached images embedded) is
   stored in the linked Google Sheet and can be loaded on any device.

   Config lives in localStorage under its own key so backups made
   with Export Backup never contain the URL / secret.
   ========================================================= */
var GSheet = (function () {
  'use strict';

  var CFG_KEY = 'fta.gsheetsync.v1';
  var REQUEST_TIMEOUT = 30000;
  var AUTO_PUSH_DELAY = 1500;
  var RETRY_DELAYS = [4000, 10000, 25000, 60000];

  var cfg = loadCfg();
  var started = false, applying = false, busy = false, blocked = false, lastError = '';
  var pushTimer = null, retryTimer = null, retries = 0;
  var applier = null;
  var queue = Promise.resolve();

  /* ------------------------------ config ------------------------------ */

  function loadCfg() {
    var out = { url: '', secret: '', autoSync: true, dirty: false, lastRemoteAt: 0, lastSyncAt: 0 };
    try {
      var raw = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        out.url = typeof raw.url === 'string' ? raw.url : '';
        out.secret = typeof raw.secret === 'string' ? raw.secret : '';
        out.autoSync = raw.autoSync !== false;
        out.dirty = !!raw.dirty;
        out.lastRemoteAt = Number(raw.lastRemoteAt) || 0;
        out.lastSyncAt = Number(raw.lastSyncAt) || 0;
      }
    } catch (e) { /* ignore corrupt config */ }
    return out;
  }

  function persist() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { /* storage unavailable */ }
  }

  function validUrl(u) {
    return /^https:\/\/[^\s]+$/i.test(String(u || '').trim());
  }

  function connected() {
    return validUrl(cfg.url) && !!cfg.secret;
  }

  function config() {
    return { url: cfg.url, secret: cfg.secret, autoSync: cfg.autoSync };
  }

  function status() {
    return {
      connected: connected(), validUrl: validUrl(cfg.url), autoSync: cfg.autoSync,
      busy: busy, dirty: cfg.dirty, blocked: blocked, lastError: lastError,
      lastSyncAt: cfg.lastSyncAt, lastRemoteAt: cfg.lastRemoteAt, url: cfg.url
    };
  }

  function emit(type, extra) {
    var detail = { type: type, status: status() };
    if (extra) for (var k in extra) detail[k] = extra[k];
    try { document.dispatchEvent(new CustomEvent('fta:gsync', { detail: detail })); } catch (e) { /* very old browser */ }
  }

  function setConfig(next) {
    next = next || {};
    var connChanged = false;
    if (next.url !== undefined) {
      var u = String(next.url || '').trim();
      if (u !== cfg.url) { cfg.url = u; connChanged = true; }
    }
    if (next.secret !== undefined) {
      var s = String(next.secret || '').trim();
      if (s !== cfg.secret) { cfg.secret = s; connChanged = true; }
    }
    if (next.autoSync !== undefined) cfg.autoSync = !!next.autoSync;
    if (connChanged) {
      cfg.dirty = false; cfg.lastRemoteAt = 0; cfg.lastSyncAt = 0;
      blocked = false; lastError = ''; retries = 0;
      clearPushTimer(); clearRetryTimer();
    }
    persist();
    emit('config', {});
    return status();
  }

  function disconnect() {
    cfg.url = ''; cfg.secret = ''; cfg.dirty = false; cfg.lastRemoteAt = 0; cfg.lastSyncAt = 0;
    blocked = false; lastError = ''; retries = 0;
    clearPushTimer(); clearRetryTimer();
    persist();
    emit('config', {});
    return status();
  }

  function setDirty(flag) {
    cfg.dirty = !!flag;
    persist();
    emit('dirty', {});
  }

  function clearPushTimer() { if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; } }
  function clearRetryTimer() { if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; } }

  /* ------------------------------ transport ------------------------------ */

  function requestAt(url, payload, timeoutMs) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return Promise.reject(new Error('You are offline — data will sync when the connection returns'));
    }
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) { /* ignore */ } }, timeoutMs || REQUEST_TIMEOUT) : null;
    var opts = {
      method: 'POST', redirect: 'follow', cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    };
    if (ctrl) opts.signal = ctrl.signal;

    return fetch(url, opts).then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error('Google returned HTTP ' + res.status + ' — check the Web App URL and the "Anyone" access setting');
      return res.text();
    }, function (err) {
      if (timer) clearTimeout(timer);
      if (err && err.name === 'AbortError') throw new Error('Google Sheets did not respond in time — try again');
      throw new Error('Could not reach Google Sheets — check your internet connection and the Web App URL');
    }).then(function (text) {
      var data = null;
      try { data = JSON.parse(text); } catch (e) { data = null; }
      if (!data || typeof data !== 'object') {
        throw new Error('Unexpected reply from the Web App URL — paste the URL that ends with /exec and set access to "Anyone"');
      }
      if (!data.ok) throw new Error(data.error || 'Google Sheets rejected the request');
      return data;
    });
  }

  function pingWith(url, secret) {
    return requestAt(String(url || '').trim(), { action: 'ping', token: String(secret || '').trim() });
  }

  function enqueue(fn) {
    var run = function () { return fn(); };
    var p = queue.then(run, run);
    queue = p.then(function () { }, function () { });
    return p;
  }

  /* ------------------------------ push / pull (raw, run inside the queue) ------------------------------ */

  function doPush(opts) {
    if (!connected()) return Promise.reject(new Error('Not connected to Google Sheets'));
    busy = true; lastError = '';
    emit('syncing', { manual: !!opts.manual, op: 'push' });
    var state;
    try { state = (typeof opts.state === 'string') ? opts.state : Store.exportJSON(); }
    catch (err) { busy = false; lastError = (err && err.message) || 'Could not prepare data'; emit('error', { manual: !!opts.manual, op: 'push', error: lastError }); return Promise.reject(err); }

    return requestAt(cfg.url, { action: 'push', token: cfg.secret, state: state }).then(function (res) {
      busy = false;
      cfg.dirty = false;
      cfg.lastRemoteAt = Number(res.updatedAt) || Date.now();
      cfg.lastSyncAt = Date.now();
      blocked = false; retries = 0;
      persist();
      emit('pushed', { manual: !!opts.manual, info: res });
      return res;
    }).catch(function (err) {
      busy = false;
      lastError = (err && err.message) || 'Sync failed';
      if (err && typeof err === 'object') err._gsEmitted = true;
      emit('error', { manual: !!opts.manual, op: 'push', error: lastError });
      throw err;
    });
  }

  function doPull(opts) {
    if (!connected()) return Promise.reject(new Error('Not connected to Google Sheets'));
    busy = true; lastError = '';
    emit('syncing', { manual: !!opts.manual, op: 'pull' });
    return requestAt(cfg.url, { action: 'pull', token: cfg.secret }).then(function (res) {
      if (res.empty || !res.state) {
        busy = false;
        cfg.lastRemoteAt = 0;
        cfg.dirty = false;
        blocked = false;
        persist();
        emit('pulled', { manual: !!opts.manual, empty: true, info: res });
        return res;
      }
      if (typeof applier !== 'function') throw new Error('The app is not ready to load data yet');
      var ok = false;
      applying = true;
      try { ok = applier(String(res.state)); }
      finally { applying = false; }
      if (!ok) throw new Error('The data saved in Google Sheets could not be read by this app');

      cfg.dirty = false;
      cfg.lastRemoteAt = Number(res.updatedAt) || Date.now();
      cfg.lastSyncAt = Date.now();
      blocked = false; retries = 0;
      persist();
      busy = false;
      emit('pulled', { manual: !!opts.manual, empty: false, info: res });
      return res;
    }).catch(function (err) {
      busy = false;
      lastError = (err && err.message) || 'Sync failed';
      if (err && typeof err === 'object') err._gsEmitted = true;
      emit('error', { manual: !!opts.manual, op: 'pull', error: lastError });
      throw err;
    });
  }

  function doCheck(opts) {
    if (!connected()) return Promise.resolve({ action: 'none' });
    busy = true; lastError = '';
    emit('syncing', { manual: !!opts.manual, op: 'check' });
    return requestAt(cfg.url, { action: 'ping', token: cfg.secret }).then(function (meta) {
      busy = false;
      var remoteAt = Number(meta.updatedAt) || 0;
      if (remoteAt > 0 && remoteAt > cfg.lastRemoteAt) {
        if (cfg.dirty) {
          blocked = true;
          persist();
          emit('blocked', { manual: !!opts.manual, remote: meta });
          return { action: 'blocked', remote: meta };
        }
        return doPull({ manual: !!opts.manual }).then(function () { return { action: 'pulled', remote: meta }; });
      }
      if (cfg.dirty) {
        if (cfg.autoSync || opts.manual) {
          return doPush({ manual: !!opts.manual }).then(function () { return { action: 'pushed', remote: meta }; });
        }
        emit('dirty', {});
        return { action: 'pending', remote: meta };
      }
      if (remoteAt && remoteAt !== cfg.lastRemoteAt) {
        cfg.lastRemoteAt = remoteAt;
        persist();
      }
      emit('uptodate', { manual: !!opts.manual, remote: meta });
      return { action: 'uptodate', remote: meta };
    }).catch(function (err) {
      busy = false;
      if (err && err._gsEmitted) return { action: 'error', error: lastError };
      lastError = (err && err.message) || 'Sync failed';
      emit('error', { manual: !!opts.manual, op: 'check', error: lastError });
      return { action: 'error', error: lastError };
    });
  }

  /* ------------------------------ public operations ------------------------------ */

  function pushNow(opts) {
    opts = opts || {};
    clearPushTimer(); clearRetryTimer();
    return enqueue(function () { return doPush(opts); });
  }

  function pullNow(opts) {
    opts = opts || {};
    clearPushTimer(); clearRetryTimer();
    return enqueue(function () { return doPull(opts); });
  }

  function checkNow(opts) {
    opts = opts || {};
    return enqueue(function () { return doCheck(opts); });
  }

  /* ------------------------------ auto sync ------------------------------ */

  function schedulePush(delay) {
    clearPushTimer();
    if (!started || !connected() || !cfg.autoSync || blocked || applying) return;
    pushTimer = setTimeout(function () {
      pushTimer = null;
      if (!connected() || !cfg.autoSync || blocked || applying) return;
      if (busy) { schedulePush(1200); return; }
      /* Ping first: pushes only if the sheet was not changed on another device (otherwise a conflict is raised) */
      checkNow({ manual: false }).then(function (res) {
        if (res && res.action === 'error') scheduleRetry();
      }, function () { scheduleRetry(); });
    }, typeof delay === 'number' ? delay : AUTO_PUSH_DELAY);
  }

  function scheduleRetry() {
    clearRetryTimer();
    if (!started || !connected() || !cfg.autoSync || blocked || retries >= RETRY_DELAYS.length) return;
    var delay = RETRY_DELAYS[retries];
    retries += 1;
    retryTimer = setTimeout(function () {
      retryTimer = null;
      if (started && connected() && cfg.autoSync && !blocked && cfg.dirty) schedulePush(60);
    }, delay);
  }

  function onSaved() {
    if (!started || applying) return;
    cfg.dirty = true;
    retries = 0;
    persist();
    emit('dirty', {});
    if (connected() && cfg.autoSync && !blocked) schedulePush(AUTO_PUSH_DELAY);
  }

  function start(opts) {
    opts = opts || {};
    if (typeof opts.applier === 'function') applier = opts.applier;
    if (started) return;
    started = true;
    document.addEventListener('fta:saved', onSaved);
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('online', function () {
        if (!started || !connected() || !cfg.autoSync || blocked) return;
        retries = 0;
        if (cfg.dirty) { schedulePush(900); }
        else checkNow({ manual: false });
      });
    }
    /* Auto-refresh: light ping when the app comes back to the foreground
       (iPhone PWA stays alive in the background) and every 60s while visible.
       Pulls only when the sheet actually changed, so it stays fast. */
    var lastAutoCheck = 0;
    function autoCheck() {
      if (!started || !connected() || !cfg.autoSync || blocked || busy) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      var now = Date.now();
      if (now - lastAutoCheck < 5000) return;
      lastAutoCheck = now;
      checkNow({ manual: false });
    }
    document.addEventListener('visibilitychange', autoCheck);
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('focus', autoCheck);
      window.addEventListener('pageshow', autoCheck);
    }
    setInterval(autoCheck, 60000);

    if (connected()) checkNow({ manual: false });
  }

  return {
    status: status,
    config: config,
    validUrl: validUrl,
    isConnected: connected,
    setConfig: setConfig,
    disconnect: disconnect,
    setDirty: setDirty,
    pingWith: pingWith,
    pushNow: pushNow,
    pullNow: pullNow,
    checkNow: checkNow,
    start: start,
    configKey: CFG_KEY
  };
})();
