/* db.js — Penyimpanan lokal berbasis IndexedDB.
 *
 * Dua object store:
 *   projects : satu proyek aktif (id = "active")
 *   photos   : foto sebagai Blob + metadata (index: projectId)
 *
 * Semua fungsi mengembalikan Promise. Error dibungkus menjadi Error dengan
 * properti `code` dan `userMessage` (bahasa Indonesia) agar mudah ditampilkan.
 */
(function (global) {
  'use strict';

  var DB_NAME = 'dokumentasi-pengiriman';
  var DB_VERSION = 1;
  var ACTIVE_ID = 'active';

  var dbPromise = null;

  function makeError(code, message, cause) {
    var e = new Error(message);
    e.code = code;
    e.userMessage = message;
    e.cause = cause;
    return e;
  }

  function classify(e) {
    if (e && e.userMessage) return e;
    var name = e && e.name;
    if (name === 'QuotaExceededError') {
      return makeError('quota', 'Penyimpanan perangkat penuh. Hapus beberapa foto atau kosongkan ruang penyimpanan, lalu coba lagi.', e);
    }
    if (name === 'SecurityError' || name === 'InvalidStateError' || name === 'NotAllowedError') {
      return makeError('denied', 'Browser menolak akses penyimpanan lokal. Pastikan mode penyamaran/privat tidak dipakai dan penyimpanan situs tidak diblokir.', e);
    }
    return makeError('unknown', 'Terjadi kesalahan pada penyimpanan lokal' + (e && e.message ? ' (' + e.message + ')' : '') + '.', e);
  }

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(makeError('unsupported', 'Browser ini tidak mendukung penyimpanan lokal (IndexedDB).'));
        return;
      }
      var req;
      try {
        req = global.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (e) {
        reject(classify(e));
        return;
      }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('photos')) {
          var s = db.createObjectStore('photos', { keyPath: 'id' });
          s.createIndex('projectId', 'projectId', { unique: false });
        }
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onversionchange = function () { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = function () { reject(classify(req.error)); };
      req.onblocked = function () {
        reject(makeError('blocked', 'Penyimpanan sedang dipakai tab lain. Tutup tab aplikasi yang lain lalu muat ulang.'));
      };
    });
    dbPromise.catch(function () { dbPromise = null; });
    return dbPromise;
  }

  function unwrap(out) {
    if (Array.isArray(out)) return out.map(unwrap);
    if (out && typeof IDBRequest !== 'undefined' && out instanceof IDBRequest) return out.result;
    return out;
  }

  /* Jalankan satu transaksi. `work(tx)` harus sinkron dan boleh mengembalikan
   * IDBRequest (atau array-nya); hasilnya diambil setelah transaksi selesai. */
  function run(stores, mode, work) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t, out;
        try {
          t = db.transaction(stores, mode);
        } catch (e) {
          reject(classify(e));
          return;
        }
        t.oncomplete = function () { resolve(unwrap(out)); };
        t.onerror = function (ev) {
          reject(classify((ev && ev.target && ev.target.error) || t.error));
        };
        t.onabort = function () {
          reject(classify(t.error || { name: 'AbortError', message: 'Transaksi dibatalkan' }));
        };
        try {
          out = work(t);
        } catch (e) {
          try { t.abort(); } catch (_) { /* abaikan */ }
          reject(classify(e));
        }
      });
    });
  }

  /* Perbarui updatedAt proyek di dalam transaksi yang sama. */
  function touch(t) {
    var ps = t.objectStore('projects');
    var r = ps.get(ACTIVE_ID);
    r.onsuccess = function () {
      if (r.result) {
        r.result.updatedAt = Date.now();
        ps.put(r.result);
      }
    };
  }

  function getProject() {
    return run(['projects'], 'readonly', function (t) {
      return t.objectStore('projects').get(ACTIVE_ID);
    }).then(function (r) { return r || null; });
  }

  function saveProject(project) {
    var rec = Object.assign({}, project, { id: ACTIVE_ID });
    return run(['projects'], 'readwrite', function (t) {
      t.objectStore('projects').put(rec);
    });
  }

  function getPhotos() {
    return run(['photos'], 'readonly', function (t) {
      return t.objectStore('photos').index('projectId').getAll(ACTIVE_ID);
    }).then(function (list) {
      return (list || []).sort(function (a, b) { return a.currentOrder - b.currentOrder; });
    });
  }

  function putPhotos(list) {
    if (!list || !list.length) return Promise.resolve();
    return run(['photos', 'projects'], 'readwrite', function (t) {
      var s = t.objectStore('photos');
      list.forEach(function (p) { s.put(Object.assign({}, p, { projectId: ACTIVE_ID })); });
      touch(t);
    });
  }

  function putPhoto(photo) { return putPhotos([photo]); }

  /* Hapus satu foto sekaligus simpan nomor urut baru foto lain (atomik). */
  function deletePhoto(id, renumbered) {
    return run(['photos', 'projects'], 'readwrite', function (t) {
      var s = t.objectStore('photos');
      s.delete(id);
      (renumbered || []).forEach(function (p) { s.put(Object.assign({}, p, { projectId: ACTIVE_ID })); });
      touch(t);
    });
  }

  function clearPhotos() {
    return run(['photos', 'projects'], 'readwrite', function (t) {
      t.objectStore('photos').clear();
      touch(t);
    });
  }

  /* Ganti seluruh proyek aktif (dipakai Restore). Atomik: gagal = tidak ada yang berubah. */
  function replaceAll(project, photos) {
    var rec = Object.assign({}, project, { id: ACTIVE_ID });
    return run(['photos', 'projects'], 'readwrite', function (t) {
      var s = t.objectStore('photos');
      s.clear();
      t.objectStore('projects').put(rec);
      photos.forEach(function (p) { s.put(Object.assign({}, p, { projectId: ACTIVE_ID })); });
    });
  }

  function estimate() {
    if (global.navigator && navigator.storage && navigator.storage.estimate) {
      return navigator.storage.estimate().then(function (e) {
        return { usage: e.usage || 0, quota: e.quota || 0 };
      }).catch(function () { return null; });
    }
    return Promise.resolve(null);
  }

  /* Minta browser agar data tidak dihapus otomatis saat ruang menipis. */
  function persist() {
    if (global.navigator && navigator.storage && navigator.storage.persist) {
      return navigator.storage.persist().catch(function () { return false; });
    }
    return Promise.resolve(false);
  }

  function uid() {
    if (global.crypto && crypto.randomUUID) {
      try { return crypto.randomUUID(); } catch (_) { /* konteks tidak aman */ }
    }
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  global.DB = {
    ACTIVE_ID: ACTIVE_ID,
    open: open,
    explain: function (e) { return classify(e).userMessage; },
    getProject: getProject,
    saveProject: saveProject,
    getPhotos: getPhotos,
    putPhotos: putPhotos,
    putPhoto: putPhoto,
    deletePhoto: deletePhoto,
    clearPhotos: clearPhotos,
    replaceAll: replaceAll,
    estimate: estimate,
    persist: persist,
    uid: uid
  };
})(window);
