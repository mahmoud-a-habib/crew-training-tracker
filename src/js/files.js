/* =========================================================
   Files — certificate image / PDF storage
   - Metadata (name, type, size, thumbnail) lives with each record in Store.
   - File bytes live in IndexedDB (large, persistent on file:// and http(s)).
   - A localStorage mirror is also written when the file fits, so files
     survive reloads even in preview origins with ephemeral IndexedDB.
   ========================================================= */
const Files = (function () {
  'use strict';

  var LS_PREFIX = 'fta.file.';
  var DB_NAME = 'fta-tracker-files';
  var STORE = 'files';
  var LS_MIRROR_MAX = 3 * 1024 * 1024;
  var OPEN_TIMEOUT = 4000;

  var idbPromise = null;
  var idbBroken = false;

  /* ------------------------- helpers ------------------------- */

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      if (!blob) { reject(new Error('Nothing to read')); return; }
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result)); };
      fr.onerror = function () { reject(fr.error || new Error('Could not read file')); };
      fr.readAsDataURL(blob);
    });
  }

  function dataUrlToBlob(dataUrl) {
    var str = String(dataUrl || '');
    var comma = str.indexOf(',');
    if (str.indexOf('data:') !== 0 || comma < 0) throw new Error('Invalid data URL');
    var head = str.slice(0, comma);
    var mime = (head.match(/^data:([^;,]+)/) || [])[1] || 'application/octet-stream';
    var bin = atob(str.slice(comma + 1));
    var len = bin.length;
    var arr = new Uint8Array(len);
    for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  /* ------------------------- localStorage mirror ------------------------- */

  function lsGet(id) {
    try { return localStorage.getItem(LS_PREFIX + id); } catch (e) { return null; }
  }

  function lsSet(id, dataUrl) {
    if (!dataUrl || dataUrl.length > LS_MIRROR_MAX) return false;
    try { localStorage.setItem(LS_PREFIX + id, dataUrl); return true; } catch (e) { return false; }
  }

  function lsDel(id) {
    try { localStorage.removeItem(LS_PREFIX + id); } catch (e) { /* ignore */ }
  }

  /* ------------------------- IndexedDB ------------------------- */

  function idbOpen() {
    if (idbBroken) return Promise.resolve(null);
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(function (resolve) {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { resolve(null); return; }
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        idbBroken = true;
        resolve(null);
      }, OPEN_TIMEOUT);
      req.onupgradeneeded = function () {
        try {
          if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
        } catch (e) { /* ignore */ }
      };
      req.onsuccess = function () {
        clearTimeout(timer);
        if (settled) { try { req.result.close(); } catch (e) { /* ignore */ } return; }
        settled = true;
        var d = req.result;
        d.onversionchange = function () { try { d.close(); } catch (e) { /* ignore */ } };
        resolve(d);
      };
      req.onerror = function () {
        clearTimeout(timer);
        if (settled) return;
        settled = true;
        idbBroken = true;
        resolve(null);
      };
      req.onblocked = function () {
        clearTimeout(timer);
        if (settled) return;
        settled = true;
        resolve(null);
      };
    });
    return idbPromise;
  }

  function idbRequest(mode, fn) {
    return idbOpen().then(function (db) {
      if (!db) return { ok: false };
      return new Promise(function (resolve) {
        var result;
        try {
          var tx = db.transaction(STORE, mode);
          var req = fn(tx.objectStore(STORE));
          if (req) req.onsuccess = function () { result = req.result; };
          tx.oncomplete = function () { resolve({ ok: true, value: result }); };
          tx.onerror = function () { resolve({ ok: false }); };
          tx.onabort = function () { resolve({ ok: false }); };
        } catch (e) { resolve({ ok: false }); }
      });
    }).catch(function () { return { ok: false }; });
  }

  function idbBlob(id) {
    return idbRequest('readonly', function (s) { return s.get(id); }).then(function (r) {
      return r.ok && r.value ? r.value : null;
    });
  }

  /* ------------------------- public API ------------------------- */

  function put(id, blob, dataUrl) {
    var duP = dataUrl ? Promise.resolve(dataUrl) : (blob ? blobToDataUrl(blob) : Promise.reject(new Error('Nothing to store')));
    return duP.then(function (du) {
      var lsOk = lsSet(id, du);
      var blobP;
      if (blob) blobP = Promise.resolve(blob);
      else { try { blobP = Promise.resolve(dataUrlToBlob(du)); } catch (e) { blobP = Promise.resolve(null); } }
      return blobP.then(function (b) {
        if (!b) return { ok: false };
        return idbRequest('readwrite', function (s) { return s.put(b, id); });
      }).then(function (r) {
        if (!lsOk && !(r && r.ok)) throw new Error('Browser storage is full');
        return { id: id, persisted: { local: lsOk, indexeddb: !!(r && r.ok) } };
      });
    });
  }

  function putDataUrl(id, dataUrl) {
    var blob = null;
    try { blob = dataUrlToBlob(dataUrl); } catch (e) { blob = null; }
    return put(id, blob, dataUrl);
  }

  function getBlob(id) {
    var ls = lsGet(id);
    if (ls) {
      try { return Promise.resolve(dataUrlToBlob(ls)); } catch (e) { /* fall through */ }
    }
    return idbBlob(id);
  }

  function getDataUrl(id) {
    var ls = lsGet(id);
    if (ls) return Promise.resolve(ls);
    return idbBlob(id).then(function (blob) {
      return blob ? blobToDataUrl(blob) : null;
    });
  }

  function remove(id) {
    lsDel(id);
    return idbRequest('readwrite', function (s) { return s.delete(id); }).then(function () { /* done */ });
  }

  function prune(keepIds) {
    var keep = {};
    (keepIds || []).forEach(function (id) { keep[id] = true; });
    try {
      var drop = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(LS_PREFIX) === 0 && !keep[k.slice(LS_PREFIX.length)]) drop.push(k);
      }
      drop.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } });
    } catch (e) { /* ignore */ }
    return idbRequest('readonly', function (s) { return s.getAllKeys ? s.getAllKeys() : null; }).then(function (r) {
      if (!r.ok || !r.value) return null;
      var dead = r.value.filter(function (k) { return !keep[k]; });
      if (!dead.length) return null;
      return idbRequest('readwrite', function (s) {
        dead.forEach(function (k) { s.delete(k); });
        return null;
      });
    }).then(function () { /* done */ });
  }

  function clear() {
    try {
      var drop = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(LS_PREFIX) === 0) drop.push(k);
      }
      drop.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } });
    } catch (e) { /* ignore */ }
    return idbRequest('readwrite', function (s) { return s.clear(); }).then(function () { /* done */ });
  }

  return {
    put: put,
    putDataUrl: putDataUrl,
    getBlob: getBlob,
    getDataUrl: getDataUrl,
    getDataUrlSync: lsGet,
    remove: remove,
    prune: prune,
    clear: clear,
    blobToDataUrl: blobToDataUrl,
    dataUrlToBlob: dataUrlToBlob,
    prefix: LS_PREFIX
  };
})();
