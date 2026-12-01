/* db.js — Penyimpanan lokal berbasis IndexedDB.
 *
 * Dua object store:
 *   projects : banyak proyek (id unik; data lama ber-id "active" tetap berlaku)
 *   photos   : foto sebagai Blob + metadata (index: projectId); satu foto milik tepat satu proyek
 *
 * Semua fungsi mengembalikan Promise. Error dibungkus menjadi Error dengan
 * properti `code` dan `userMessage` (bahasa Indonesia) agar mudah ditampilkan.
 */
(function (global) {
  'use strict';

  var DB_NAME = 'dokumentasi-pengiriman';
  var DB_VERSION = 1;
  var LEGACY_ID = 'active'; // id proyek tunggal pada versi lama; tetap dipakai sebagai proyek biasa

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

  /* Proyek yang sedang dibuka. Semua operasi foto hanya menyentuh proyek ini, jadi
   * foto proyek lain tidak mungkin ikut terbaca atau terubah. */
  var currentId = null;

  function setCurrent(id) { currentId = id || null; }
  function needCurrent() {
    if (!currentId) throw makeError('noproject', 'Tidak ada proyek yang sedang dibuka.');
    return currentId;
  }

  /* Perbarui updatedAt proyek yang sedang dibuka di dalam transaksi yang sama. */
  function touch(t) {
    var ps = t.objectStore('projects');
    var r = ps.get(needCurrent());
    r.onsuccess = function () {
      if (r.result) {
        r.result.updatedAt = Date.now();
        ps.put(r.result);
      }
    };
  }

  /* Hapus semua foto milik satu proyek (lewat index projectId). */
  /* Hapus semua foto proyek. `done` dipanggil setelah kursor habis, sehingga penulisan
     baru tidak ikut terhapus oleh kursor yang masih berjalan. */
  function deletePhotosOf(t, id, done) {
    var photos = t.objectStore('photos');
    var cur = photos.index('projectId').openKeyCursor(IDBKeyRange.only(id));
    cur.onsuccess = function () {
      var c = cur.result;
      if (c) { photos.delete(c.primaryKey); c.continue(); }
      else if (done) done();
    };
  }

  /* Semua proyek beserta jumlah fotonya (tanpa memuat foto). */
  /* Data versi lama (proyek tunggal) belum punya nama/tanggal: lengkapi saat dibaca. */
  function fill(p) {
    if (!p) return p;
    if (!p.projectName) p.projectName = (p.pdfSettings && p.pdfSettings.title) || 'Proyek Dokumentasi';
    if (!p.createdAt) p.createdAt = p.updatedAt || Date.now();
    if (!p.updatedAt) p.updatedAt = p.createdAt;
    return p;
  }

  function listProjects() {
    var counts = {};
    return run(['projects', 'photos'], 'readonly', function (t) {
      var all = t.objectStore('projects').getAll();
      all.onsuccess = function () {
        (all.result || []).forEach(function (p) {
          var c = t.objectStore('photos').index('projectId').count(IDBKeyRange.only(p.id));
          c.onsuccess = function () { counts[p.id] = c.result; };
        });
      };
      return all;
    }).then(function (list) {
      return (list || []).map(function (p) {
        fill(p);
        p.photoCount = counts[p.id] || 0;
        if (p.status !== 'archived') p.status = 'active';
        return p;
      });
    });
  }

  function getProject(id) {
    return run(['projects'], 'readonly', function (t) {
      return t.objectStore('projects').get(id);
    }).then(function (r) { return fill(r) || null; });
  }

  /* Simpan (atau buat) proyek. updatedAt ikut diperbarui kecuali opts.keepUpdated
   * (mis. saat mengarsipkan atau mencatat PDF dibuat). */
  function saveProject(project, opts) {
    if (!project || !project.id) return Promise.reject(makeError('noproject', 'Proyek tidak valid.'));
    var rec = Object.assign({}, project);
    delete rec.photoCount;
    if (!opts || !opts.keepUpdated) rec.updatedAt = Date.now();
    return run(['projects'], 'readwrite', function (t) {
      t.objectStore('projects').put(rec);
    }).then(function () { return rec; });
  }

  /* Hapus proyek beserta seluruh fotonya (atomik). */
  function deleteProject(id) {
    return run(['projects', 'photos'], 'readwrite', function (t) {
      deletePhotosOf(t, id);
      t.objectStore('projects').delete(id);
    });
  }

  function getPhotos(id) {
    var pid = id || needCurrent();
    return run(['photos'], 'readonly', function (t) {
      return t.objectStore('photos').index('projectId').getAll(pid);
    }).then(function (list) {
      return (list || []).sort(function (a, b) { return a.currentOrder - b.currentOrder; });
    });
  }

  function putPhotos(list) {
    if (!list || !list.length) return Promise.resolve();
    var pid = needCurrent();
    return run(['photos', 'projects'], 'readwrite', function (t) {
      var s = t.objectStore('photos');
      list.forEach(function (p) { s.put(Object.assign({}, p, { projectId: pid })); });
      touch(t);
    });
  }

  function putPhoto(photo) { return putPhotos([photo]); }

  /* Hapus satu foto sekaligus simpan nomor urut baru foto lain (atomik). */
  function deletePhoto(id, renumbered) {
    var pid = needCurrent();
    return run(['photos', 'projects'], 'readwrite', function (t) {
      var s = t.objectStore('photos');
      s.delete(id);
      (renumbered || []).forEach(function (p) { s.put(Object.assign({}, p, { projectId: pid })); });
      touch(t);
    });
  }

  /* Hapus semua foto proyek yang sedang dibuka (proyeknya tetap ada). */
  function clearPhotos() {
    var pid = needCurrent();
    return run(['photos', 'projects'], 'readwrite', function (t) {
      deletePhotosOf(t, pid);
      touch(t);
    });
  }

  /* Tulis satu proyek beserta fotonya (dipakai Restore). Bila id sudah ada, isinya
   * diganti. Atomik: gagal = proyek tersebut tidak berubah sama sekali. */
  function restoreProject(project, photos) {
    var rec = Object.assign({}, project);
    delete rec.photoCount;
    return run(['photos', 'projects'], 'readwrite', function (t) {
      t.objectStore('projects').put(rec);
      deletePhotosOf(t, rec.id, function () {
        var s = t.objectStore('photos');
        photos.forEach(function (p) { s.put(Object.assign({}, p, { projectId: rec.id })); });
      });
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
    LEGACY_ID: LEGACY_ID,
    open: open,
    explain: function (e) { return classify(e).userMessage; },
    setCurrent: setCurrent,
    listProjects: listProjects,
    getProject: getProject,
    saveProject: saveProject,
    deleteProject: deleteProject,
    getPhotos: getPhotos,
    putPhotos: putPhotos,
    putPhoto: putPhoto,
    deletePhoto: deletePhoto,
    clearPhotos: clearPhotos,
    restoreProject: restoreProject,
    estimate: estimate,
    persist: persist,
    uid: uid
  };
})(window);
