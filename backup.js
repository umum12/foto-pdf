/* backup.js — Backup & Restore (JSON mandiri dan arsip ZIP).
 *
 * Pembuat dan pembaca ZIP ditulis sendiri (tanpa library):
 *   - Penulis : metode "stored" (tanpa kompresi; foto JPG/PNG/WebP sudah terkompresi)
 *   - Pembaca : metode stored dan deflate (DecompressionStream), sehingga ZIP
 *               yang dibuat ulang oleh aplikasi lain tetap bisa dipulihkan.
 *
 * Restore dilakukan dua tahap: parse() memvalidasi & menyiapkan data TANPA
 * menyentuh database; commit dilakukan pemanggil setelah konfirmasi pengguna.
 */
(function (global) {
  'use strict';

  var APP_ID = 'dokumentasi-pengiriman';
  var VERSION = 2; // 2 = banyak proyek dalam satu backup; versi 1 (satu proyek) tetap bisa dipulihkan

  function fail(msg) {
    var e = new Error(msg);
    e.userMessage = msg;
    return e;
  }

  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /* ---------- Util ---------- */

  function stamp() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }

  function baseName() { return 'dokumentasi-pengiriman_' + stamp(); }

  function projectMeta(project) {
    return {
      id: project.id || null,
      status: project.status === 'archived' ? 'archived' : 'active',
      archivedAt: project.archivedAt || null,
      pdfGeneratedAt: project.pdfGeneratedAt || null,
      pdfPages: project.pdfPages || null,
      pdfPhotoCount: project.pdfPhotoCount || null,
      projectName: project.projectName,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      pdfSettings: project.pdfSettings
    };
  }

  function photoMeta(p) {
    return {
      id: p.id,
      fileName: p.fileName,
      mime: p.mime || (p.imageBlob && p.imageBlob.type) || 'image/jpeg',
      width: p.width,
      height: p.height,
      timestamp: p.timestamp == null ? null : p.timestamp,
      timestampSource: p.timestampSource,
      autoTimestamp: p.autoTimestamp == null ? null : p.autoTimestamp,
      autoSource: p.autoSource || 'NONE',
      originalOrder: p.originalOrder,
      currentOrder: p.currentOrder,
      createdAt: p.createdAt,
      signature: p.signature || null,
      fileLastModified: p.fileLastModified || null,
      captionEnabled: p.captionEnabled === true,
      caption: typeof p.caption === 'string' ? p.caption : ''
    };
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var s = String(r.result);
        resolve(s.slice(s.indexOf(',') + 1));
      };
      r.onerror = function () { reject(fail('Foto gagal dibaca saat membuat backup.')); };
      r.readAsDataURL(blob);
    });
  }

  function base64ToBlob(b64, mime) {
    var bin;
    try { bin = atob(b64); } catch (e) { throw new Error('base64'); }
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: mime });
  }

  function safeName(name, mime) {
    var base = String(name || 'foto').replace(/[\\/]/g, '_');
    var m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(base);
    var stem = (m[1] || 'foto').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'foto';
    return stem + '.' + global.Photo.extFor(mime);
  }

  function download(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  /* ---------- CRC32 & penulis ZIP ---------- */

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8) {
    var c = 0xffffffff;
    for (var i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildZip(entries, onProgress) {
    var enc = new TextEncoder();
    var now = new Date();
    var dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var dosDate = ((Math.max(now.getFullYear(), 1980) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

    var parts = [];
    var central = [];
    var offset = 0;
    var chain = Promise.resolve();

    entries.forEach(function (entry, idx) {
      chain = chain.then(function () {
        var blob = entry.blob instanceof Blob ? entry.blob : new Blob([entry.text || ''], { type: 'application/json' });
        return blob.arrayBuffer().then(function (ab) {
          var data = new Uint8Array(ab);
          var crc = crc32(data);
          var name = enc.encode(entry.name);

          var lh = new DataView(new ArrayBuffer(30));
          lh.setUint32(0, 0x04034b50, true);
          lh.setUint16(4, 20, true);
          lh.setUint16(6, 0x0800, true);      // nama berkas UTF-8
          lh.setUint16(8, 0, true);           // stored
          lh.setUint16(10, dosTime, true);
          lh.setUint16(12, dosDate, true);
          lh.setUint32(14, crc, true);
          lh.setUint32(18, data.length, true);
          lh.setUint32(22, data.length, true);
          lh.setUint16(26, name.length, true);
          lh.setUint16(28, 0, true);
          parts.push(lh.buffer, name, blob);

          var ch = new DataView(new ArrayBuffer(46));
          ch.setUint32(0, 0x02014b50, true);
          ch.setUint16(4, 20, true);
          ch.setUint16(6, 20, true);
          ch.setUint16(8, 0x0800, true);
          ch.setUint16(10, 0, true);
          ch.setUint16(12, dosTime, true);
          ch.setUint16(14, dosDate, true);
          ch.setUint32(16, crc, true);
          ch.setUint32(20, data.length, true);
          ch.setUint32(24, data.length, true);
          ch.setUint16(28, name.length, true);
          ch.setUint32(42, offset, true);
          central.push(ch.buffer, name);

          offset += 30 + name.length + data.length;
          if (offset > 0xfffffff0) throw fail('Backup terlalu besar untuk format ZIP (maksimum 4 GB). Kurangi jumlah foto.');
          if (onProgress) onProgress(idx + 1, entries.length);
          return tick();
        });
      });
    });

    return chain.then(function () {
      var cdSize = 0;
      central.forEach(function (b) { cdSize += b.byteLength; });
      var end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true);
      end.setUint16(8, entries.length, true);
      end.setUint16(10, entries.length, true);
      end.setUint32(12, cdSize, true);
      end.setUint32(16, offset, true);
      return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
    });
  }

  /* ---------- Pembaca ZIP ---------- */

  function readZipDirectory(file) {
    var size = file.size;
    var tailLen = Math.min(size, 65535 + 22);
    return file.slice(size - tailLen).arrayBuffer().then(function (tailBuf) {
      var tail = new DataView(tailBuf);
      var eocd = -1;
      for (var i = tailLen - 22; i >= 0; i--) {
        if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      }
      if (eocd < 0) throw fail('File ZIP tidak valid atau rusak.');
      var total = tail.getUint16(eocd + 10, true);
      var cdSize = tail.getUint32(eocd + 12, true);
      var cdOff = tail.getUint32(eocd + 16, true);
      if (total === 0xffff || cdOff === 0xffffffff) throw fail('ZIP64 tidak didukung. Buat ulang backup dari aplikasi ini.');
      if (cdOff + cdSize > size) throw fail('File ZIP tidak lengkap (kemungkinan terpotong saat disalin).');
      return file.slice(cdOff, cdOff + cdSize).arrayBuffer().then(function (cdBuf) {
        var cd = new DataView(cdBuf);
        var dec = new TextDecoder();
        var entries = [];
        var p = 0;
        for (var n = 0; n < total; n++) {
          if (p + 46 > cd.byteLength || cd.getUint32(p, true) !== 0x02014b50) throw fail('Daftar isi ZIP rusak.');
          var nlen = cd.getUint16(p + 28, true);
          var elen = cd.getUint16(p + 30, true);
          var clen = cd.getUint16(p + 32, true);
          entries.push({
            flags: cd.getUint16(p + 8, true),
            method: cd.getUint16(p + 10, true),
            csize: cd.getUint32(p + 20, true),
            usize: cd.getUint32(p + 24, true),
            lho: cd.getUint32(p + 42, true),
            name: dec.decode(new Uint8Array(cdBuf, p + 46, nlen))
          });
          p += 46 + nlen + elen + clen;
        }
        return entries.filter(function (e) { return e.name && e.name.slice(-1) !== '/'; });
      });
    });
  }

  function readZipEntry(file, e) {
    if (e.flags & 1) return Promise.reject(fail('ZIP terenkripsi tidak didukung.'));
    return file.slice(e.lho, e.lho + 30).arrayBuffer().then(function (lhBuf) {
      var lh = new DataView(lhBuf);
      if (lhBuf.byteLength < 30 || lh.getUint32(0, true) !== 0x04034b50) throw fail('Isi ZIP rusak.');
      var start = e.lho + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
      var raw = file.slice(start, start + e.csize);
      if (e.method === 0) return raw;
      if (e.method === 8) {
        if (typeof DecompressionStream === 'undefined') {
          throw fail('Browser ini tidak bisa membaca ZIP terkompresi. Gunakan backup ZIP dari aplikasi ini atau backup JSON.');
        }
        var stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Response(stream).blob();
      }
      throw fail('Metode kompresi ZIP tidak didukung.');
    });
  }

  /* ---------- Ekspor ---------- */

  function logoMeta(logo, file) {
    return { fileName: logo.fileName, mime: logo.mime, width: logo.width, height: logo.height, file: file || null };
  }

  function slug(name) {
    return String(name || 'proyek').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'proyek';
  }

  /* Entri ZIP satu proyek: <prefix>project.json, settings.json, logo/, photos/ */
  function zipEntriesFor(project, photos, prefix) {
    var list = photos.map(function (p, i) {
      var name = String(i + 1).padStart(3, '0') + '_' + safeName(p.fileName, p.mime);
      var meta = photoMeta(p);
      meta.file = 'photos/' + name;
      return { meta: meta, blob: p.imageBlob, name: prefix + meta.file };
    });
    var pm = projectMeta(project);
    var logoEntry = null;
    if (project.logo && project.logo.blob) {
      var lname = 'logo/logo.' + global.Photo.extFor(project.logo.mime);
      pm.logo = logoMeta(project.logo, lname);
      logoEntry = { name: prefix + lname, blob: project.logo.blob };
    }
    var projectJson = JSON.stringify({
      app: APP_ID, format: 'zip', version: VERSION,
      exportedAt: new Date().toISOString(),
      project: pm,
      photos: list.map(function (x) { return x.meta; })
    }, null, 2);
    var settingsJson = JSON.stringify(project.pdfSettings, null, 2);
    return [
      { name: prefix + 'project.json', text: projectJson },
      { name: prefix + 'settings.json', text: settingsJson }
    ].concat(logoEntry ? [logoEntry] : [], list.map(function (x) { return { name: x.name, blob: x.blob }; }));
  }

  /* items: [{ project, photos }] — seluruh proyek dalam satu ZIP, tiap proyek di foldernya sendiri. */
  function exportZip(items, onProgress) {
    var index = [];
    var entries = [];
    items.forEach(function (it, i) {
      var folder = 'projects/' + String(i + 1).padStart(2, '0') + '_' + slug(it.project.projectName) + '/';
      index.push({ folder: folder, id: it.project.id, name: it.project.projectName, status: it.project.status === 'archived' ? 'archived' : 'active', photos: it.photos.length });
      entries = entries.concat(zipEntriesFor(it.project, it.photos, folder));
    });
    var manifest = JSON.stringify({ app: APP_ID, format: 'zip', version: VERSION, exportedAt: new Date().toISOString(), projects: index }, null, 2);
    entries.unshift({ name: 'backup.json', text: manifest });
    return buildZip(entries, onProgress).then(function (blob) {
      return { blob: blob, filename: baseName() + '.zip' };
    });
  }

  /* items: [{ project, photos }] — satu file JSON mandiri berisi semua proyek (foto Base64). */
  function exportJson(items, onProgress) {
    var total = 0;
    items.forEach(function (it) { total += it.photos.length; });
    var done = 0;
    var parts = ['{"app":' + JSON.stringify(APP_ID) + ',"format":"json","version":' + VERSION +
      ',"exportedAt":' + JSON.stringify(new Date().toISOString()) + ',"projects":['];
    var chain = Promise.resolve();
    items.forEach(function (it, pi) {
      chain = chain.then(function () {
        var project = it.project;
        var logoP = (project.logo && project.logo.blob) ? blobToBase64(project.logo.blob) : Promise.resolve(null);
        return logoP.then(function (logoB64) {
          var pm = projectMeta(project);
          if (logoB64) { pm.logo = logoMeta(project.logo); pm.logo.dataBase64 = logoB64; }
          parts.push((pi ? ',' : '') + '{"project":' + JSON.stringify(pm) + ',"photos":[');
          var inner = Promise.resolve();
          it.photos.forEach(function (p, i) {
            inner = inner.then(function () {
              return blobToBase64(p.imageBlob).then(function (b64) {
                var meta = photoMeta(p);
                meta.dataBase64 = b64;
                parts.push((i ? ',' : '') + JSON.stringify(meta));
                done++;
                if (onProgress) onProgress(done, total);
                return tick();
              });
            });
          });
          return inner.then(function () { parts.push(']}'); });
        });
      });
    });
    return chain.then(function () {
      parts.push(']}');
      return { blob: new Blob(parts, { type: 'application/json' }), filename: baseName() + '.json' };
    });
  }

  /* ---------- Validasi & restore ---------- */

  function num(v, fallback) {
    return typeof v === 'number' && isFinite(v) ? v : fallback;
  }

  function cleanPhotoMeta(m, index) {
    var src = ['EXIF', 'FILE', 'MANUAL', 'NONE'];
    var ts = (m.timestamp === null || typeof m.timestamp === 'number') && isFinite(m.timestamp === null ? 0 : m.timestamp) ? m.timestamp : null;
    var source = src.indexOf(m.timestampSource) >= 0 ? m.timestampSource : (ts == null ? 'NONE' : 'MANUAL');
    if (ts == null && source !== 'MANUAL') source = 'NONE';
    var autoTs = typeof m.autoTimestamp === 'number' && isFinite(m.autoTimestamp) ? m.autoTimestamp : null;
    var autoSrc = src.indexOf(m.autoSource) >= 0 ? m.autoSource : (source === 'MANUAL' ? 'NONE' : source);
    if (m.autoTimestamp === undefined && source !== 'MANUAL') autoTs = ts;
    return {
      fileName: typeof m.fileName === 'string' && m.fileName ? m.fileName : 'foto-' + (index + 1),
      timestamp: ts,
      timestampSource: source,
      autoTimestamp: autoTs,
      autoSource: autoSrc,
      originalOrder: num(m.originalOrder, index),
      currentOrder: num(m.currentOrder, index),
      createdAt: num(m.createdAt, Date.now()),
      signature: typeof m.signature === 'string' ? m.signature : null,
      fileLastModified: num(m.fileLastModified, null),
      captionEnabled: m.captionEnabled === true,
      caption: typeof m.caption === 'string' ? m.caption.replace(/\s+/g, ' ').trim().slice(0, 120) : ''
    };
  }

  function sniffBackupKind(file) {
    return file.slice(0, 4).arrayBuffer().then(function (b) {
      var u = new Uint8Array(b);
      if (u[0] === 0x50 && u[1] === 0x4b && (u[2] === 0x03 || u[2] === 0x05)) return 'zip';
      return 'json';
    });
  }

  /* Memeriksa foto (decode + thumbnail + ukuran) lalu menyusun hasil terstaging. */
  function checkDoc(doc) {
    if (!doc || typeof doc !== 'object' || doc.app !== APP_ID) {
      throw fail('File ini bukan backup dari aplikasi Dokumentasi Pengiriman.');
    }
    if (typeof doc.version !== 'number' || doc.version > VERSION) {
      throw fail('Versi backup lebih baru daripada aplikasi ini. Perbarui aplikasi lalu coba lagi.');
    }
    if (!doc.project || typeof doc.project !== 'object' || !Array.isArray(doc.photos)) {
      throw fail('Struktur file backup tidak lengkap atau rusak.');
    }
  }

  function stage(kind, doc, exportedAt, loadBlob, onProgress) {
    checkDoc(doc);

    var out = [];
    var skipped = [];
    var chain = Promise.resolve();
    doc.photos.forEach(function (raw, i) {
      chain = chain.then(function () {
        var label = (raw && raw.fileName) || ('foto ke-' + (i + 1));
        if (!raw || typeof raw !== 'object') {
          skipped.push({ name: label, reason: 'Data foto tidak valid.' });
          return null;
        }
        return Promise.resolve().then(function () { return loadBlob(raw); }).then(function (blob) {
          if (!blob || !blob.size) throw new Error('kosong');
          return blob.arrayBuffer().then(function (hb) {
            var u8 = new Uint8Array(hb);
            var mime = global.Photo.sniffType(u8);
            if (!mime) throw new Error('format');
            if (!global.Photo.isComplete(u8, mime)) throw new Error('rusak');
            var typed = new Blob([hb], { type: mime });
            return global.Photo.inspect(typed).then(function (info) {
              var rec = cleanPhotoMeta(raw, i);
              rec.imageBlob = typed;
              rec.thumbBlob = info.thumbBlob;
              rec.width = info.width;
              rec.height = info.height;
              rec.mime = mime;
              out.push(rec);
            });
          });
        }).catch(function (e) {
          var reason = e && e.message === 'format' ? 'Format gambar tidak dikenali.'
            : e && e.message === 'rusak' ? 'Foto rusak atau terpotong.'
            : e && e.message === 'kosong' ? 'File foto tidak ditemukan di backup.'
            : e && e.userMessage ? e.userMessage : 'Foto rusak atau tidak bisa dibuka.';
          skipped.push({ name: label, reason: reason });
        });
      }).then(function () {
        if (onProgress) onProgress(i + 1, doc.photos.length);
        return tick();
      });
    });

    var logoResult = { logo: null, skipped: null };
    chain = chain.then(function () {
      var lm = doc.project.logo;
      if (!lm || typeof lm !== 'object') return null;
      return Promise.resolve().then(function () { return loadBlob(lm); }).then(function (blob) {
        if (!blob || !blob.size) throw new Error('kosong');
        return global.Photo.processLogoBlob(blob, typeof lm.fileName === 'string' ? lm.fileName : null);
      }).then(function (logo) {
        logoResult.logo = logo;
      }, function (e) {
        logoResult.skipped = e && e.message === 'kosong' ? 'file logo tidak ditemukan di backup.'
          : (e && e.userMessage ? e.userMessage : 'file logo rusak.');
      });
    });
    return chain.then(function () {
      if (doc.photos.length > 0 && out.length === 0) {
        throw fail('Tidak ada foto di backup yang bisa dipulihkan.');
      }
      out.sort(function (a, b) { return a.currentOrder - b.currentOrder; });
      out.forEach(function (p, i) { p.currentOrder = i; });
      var pm = doc.project;
      return {
        source: kind === 'zip' ? 'ZIP' : 'JSON',
        exportedAt: exportedAt || doc.exportedAt || null,
        project: {
          id: typeof pm.id === 'string' && pm.id ? pm.id : null,
          projectName: typeof pm.projectName === 'string' && pm.projectName ? pm.projectName.slice(0, 60) : 'Proyek',
          createdAt: num(pm.createdAt, Date.now()),
          updatedAt: num(pm.updatedAt, null),
          status: pm.status === 'archived' ? 'archived' : 'active',
          archivedAt: num(pm.archivedAt, null),
          pdfGeneratedAt: num(pm.pdfGeneratedAt, null),
          pdfPages: num(pm.pdfPages, null),
          pdfPhotoCount: num(pm.pdfPhotoCount, null),
          pdfSettings: global.PDF.normalizeSettings(pm.pdfSettings)
        },
        photos: out,
        skipped: skipped,
        logo: logoResult.logo,
        logoSkipped: logoResult.skipped,
        totalInFile: doc.photos.length
      };
    });
  }

  /* Tahap 1: baca daftar proyek di dalam file TANPA memeriksa foto dan tanpa menyentuh database.
   * Mengembalikan { kind, items:[{ name, id, status, photoCount }], _docs } untuk loadProject(). */
  function scan(file) {
    return sniffBackupKind(file).then(function (kind) {
      if (kind === 'zip') {
        return readZipDirectory(file).then(function (entries) {
          var projEntries = entries.filter(function (e) { return /(^|\/)project\.json$/.test(e.name); });
          if (!projEntries.length) throw fail('project.json tidak ditemukan di dalam ZIP. Pastikan ini backup dari aplikasi ini.');
          var byName = {};
          entries.forEach(function (e) { byName[e.name] = e; });
          var docs = [];
          var chain = Promise.resolve();
          projEntries.forEach(function (pe) {
            chain = chain.then(function () {
              var prefix = pe.name.slice(0, pe.name.length - 'project.json'.length);
              return readZipEntry(file, pe).then(function (b) { return b.text(); }).then(function (txt) {
                var doc;
                try { doc = JSON.parse(txt); } catch (e) { throw fail('project.json di dalam ZIP rusak.'); }
                checkDoc(doc);
                var se = byName[prefix + 'settings.json'];
                var pre = (!doc.project.pdfSettings && se)
                  ? readZipEntry(file, se).then(function (b) { return b.text(); }).then(function (t) {
                      try { doc.project.pdfSettings = JSON.parse(t); } catch (e) { /* pakai default */ }
                    })
                  : Promise.resolve();
                return pre.then(function () { docs.push({ doc: doc, prefix: prefix }); });
              });
            });
          });
          return chain.then(function () { return { kind: 'zip', file: file, byName: byName, docs: docs }; });
        });
      }
      return file.text().then(function (txt) {
        var root;
        try { root = JSON.parse(txt); } catch (e) { throw fail('File backup tidak valid (bukan JSON atau ZIP yang benar).'); }
        if (!root || typeof root !== 'object' || root.app !== APP_ID) throw fail('File ini bukan backup dari aplikasi Dokumentasi Pengiriman.');
        var list = Array.isArray(root.projects)
          ? root.projects.map(function (it) { return { app: root.app, version: root.version, project: it && it.project, photos: it && it.photos }; })
          : [root]; // format lama: satu proyek
        list.forEach(checkDoc);
        return { kind: 'json', docs: list.map(function (d) { return { doc: d, prefix: '' }; }) };
      });
    }).then(function (sc) {
      sc.items = sc.docs.map(function (d) {
        var pm = d.doc.project;
        return {
          name: typeof pm.projectName === 'string' && pm.projectName ? pm.projectName.slice(0, 60) : 'Proyek',
          id: typeof pm.id === 'string' && pm.id ? pm.id : null,
          status: pm.status === 'archived' ? 'archived' : 'active',
          photoCount: d.doc.photos.length
        };
      });
      return sc;
    });
  }

  /* Tahap 2: periksa foto satu proyek (decode + thumbnail) lalu kembalikan data terstaging. */
  function loadProject(sc, index, onProgress) {
    var d = sc.docs[index];
    if (!d) return Promise.reject(fail('Proyek tidak ditemukan di file backup.'));
    return Promise.resolve().then(function () {
      if (sc.kind === 'zip') {
        return stage('zip', d.doc, null, function (raw) {
          var path = typeof raw.file === 'string' ? raw.file : '';
          var entry = sc.byName[d.prefix + path] || sc.byName[path];
          if (!entry) throw new Error('kosong');
          return readZipEntry(sc.file, entry);
        }, onProgress);
      }
      return stage('json', d.doc, null, function (raw) {
        if (typeof raw.dataBase64 !== 'string' || !raw.dataBase64) throw new Error('kosong');
        return base64ToBlob(raw.dataBase64, raw.mime || 'image/jpeg');
      }, onProgress);
    });
  }

  global.Backup = {
    exportZip: exportZip,
    exportJson: exportJson,
    scan: scan,
    loadProject: loadProject,
    download: download,
    // diekspos agar bisa diuji
    _buildZip: buildZip,
    _crc32: crc32
  };
})(window);
