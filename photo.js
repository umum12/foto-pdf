/* photo.js — Pemrosesan foto: deteksi format, pembaca EXIF, timestamp, thumbnail.
 *
 * Tanpa library eksternal. Parser EXIF ditulis sendiri (JPEG, PNG eXIf, WebP EXIF).
 *
 * Timestamp disimpan sebagai epoch milidetik (UTC) dan SELALU ditampilkan
 * pada zona waktu Asia/Jakarta (UTC+7, tanpa DST).
 *
 * Sumber timestamp:
 *   EXIF   : DateTimeOriginal / DateTimeDigitized dari metadata foto
 *   FILE   : file.lastModified (waktu file diterima/tersimpan di perangkat)
 *   MANUAL : diisi/diedit pengguna
 *   NONE   : tidak ada sumber sama sekali
 */
(function (global) {
  'use strict';

  var TZ_OFFSET_MIN = 7 * 60; // Asia/Jakarta
  var MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
    'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var THUMB_EDGE = 360;

  function fail(code, message) {
    var e = new Error(message);
    e.code = code;
    e.userMessage = message;
    return e;
  }

  /* ---------- Format & konversi waktu ---------- */

  function pad(n, w) {
    var s = String(n);
    while (s.length < (w || 2)) s = '0' + s;
    return s;
  }

  function wall(ms) {
    var d = new Date(ms + TZ_OFFSET_MIN * 60000);
    return {
      y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(),
      h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds()
    };
  }

  /* "28 November 2026 | 08:35:12" */
  function formatTimestamp(ms) {
    if (ms == null || !isFinite(ms)) return '';
    var w = wall(ms);
    return w.d + ' ' + MONTHS[w.mo] + ' ' + w.y + ' | ' + pad(w.h) + ':' + pad(w.mi) + ':' + pad(w.s);
  }

  /* Nilai untuk <input type="datetime-local" step="1"> */
  function toInputValue(ms) {
    if (ms == null || !isFinite(ms)) return '';
    var w = wall(ms);
    return w.y + '-' + pad(w.mo + 1) + '-' + pad(w.d) + 'T' + pad(w.h) + ':' + pad(w.mi) + ':' + pad(w.s);
  }

  function fromInputValue(str) {
    if (!str) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(str);
    if (!m) return null;
    var ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - TZ_OFFSET_MIN * 60000;
    return isFinite(ms) ? ms : null;
  }

  /* ---------- Deteksi format ---------- */

  function sniffType(u8) {
    if (u8.length >= 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return 'image/jpeg';
    if (u8.length >= 8 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return 'image/png';
    if (u8.length >= 12 && u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 &&
        u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50) return 'image/webp';
    return null;
  }

  function extFor(mime) {
    return mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  }

  /* ---------- Pemeriksaan kelengkapan file ----------
   * Browser tetap menampilkan sebagian gambar dari file yang terpotong, jadi
   * onload saja tidak cukup untuk mendeteksi foto rusak. */

  function jpegComplete(u8) {
    var n = u8.length;
    var off = 2;
    // lewati segmen header sampai SOS
    while (off + 4 <= n) {
      if (u8[off] !== 0xff) return false;
      var marker = u8[off + 1];
      if (marker === 0xff) { off++; continue; }
      if (marker === 0xd9) return true;
      if (marker >= 0xd0 && marker <= 0xd7) { off += 2; continue; }
      var len = (u8[off + 2] << 8) | u8[off + 3];
      off += 2 + len;
      if (marker === 0xda) break;
    }
    // data piksel: cari penanda EOI (FF D9); FF00, RSTn, dan FF berulang dilewati
    for (var i = off; i + 1 < n; i++) {
      if (u8[i] !== 0xff) continue;
      var m = u8[i + 1];
      if (m === 0xd9) return true;
      if (m === 0x00 || m === 0xff || (m >= 0xd0 && m <= 0xd7)) continue;
      i++; // penanda lain (mis. SOS berikutnya pada JPEG progresif)
    }
    return false;
  }

  function pngComplete(u8) {
    var view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var off = 8;
    while (off + 12 <= u8.length) {
      var len = view.getUint32(off);
      var type = String.fromCharCode(u8[off + 4], u8[off + 5], u8[off + 6], u8[off + 7]);
      if (type === 'IEND') return true;
      off += 12 + len;
    }
    return false;
  }

  function webpComplete(u8) {
    var view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    return u8.length >= 12 && view.getUint32(4, true) + 8 <= u8.length;
  }

  function isComplete(u8, mime) {
    try {
      if (mime === 'image/jpeg') return jpegComplete(u8);
      if (mime === 'image/png') return pngComplete(u8);
      if (mime === 'image/webp') return webpComplete(u8);
    } catch (e) { return false; }
    return true;
  }

  /* ---------- Pembaca EXIF ---------- */

  function str4(view, off) {
    return String.fromCharCode(view.getUint8(off), view.getUint8(off + 1),
      view.getUint8(off + 2), view.getUint8(off + 3));
  }

  function findInJpeg(view) {
    if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return -1;
    var off = 2;
    while (off + 4 <= view.byteLength) {
      if (view.getUint8(off) !== 0xff) { off++; continue; }
      var marker = view.getUint8(off + 1);
      if (marker === 0xff) { off++; continue; }
      if (marker === 0xda || marker === 0xd9) break;
      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { off += 2; continue; }
      var len = view.getUint16(off + 2);
      if (marker === 0xe1 && off + 10 <= view.byteLength &&
          view.getUint32(off + 4) === 0x45786966 && view.getUint16(off + 8) === 0) {
        return off + 10;
      }
      off += 2 + len;
    }
    return -1;
  }

  function findInPng(view) {
    if (view.byteLength < 16 || view.getUint32(0) !== 0x89504e47) return -1;
    var off = 8;
    while (off + 12 <= view.byteLength) {
      var len = view.getUint32(off);
      var type = str4(view, off + 4);
      if (type === 'eXIf') return off + 8;
      if (type === 'IEND') break;
      off += 12 + len;
    }
    return -1;
  }

  function findInWebp(view) {
    if (view.byteLength < 20 || str4(view, 0) !== 'RIFF' || str4(view, 8) !== 'WEBP') return -1;
    var off = 12;
    while (off + 8 <= view.byteLength) {
      var type = str4(view, off);
      var size = view.getUint32(off + 4, true);
      if (type === 'EXIF') {
        var data = off + 8;
        if (data + 6 <= view.byteLength && view.getUint32(data) === 0x45786966 && view.getUint16(data + 4) === 0) {
          return data + 6;
        }
        return data;
      }
      off += 8 + size + (size & 1);
    }
    return -1;
  }

  /* Parser TIFF minimal: hanya tag tanggal yang dibutuhkan. */
  function parseTiff(view, start) {
    if (start < 0 || start + 8 > view.byteLength) return null;
    var bo = view.getUint16(start);
    var little;
    if (bo === 0x4949) little = true;
    else if (bo === 0x4d4d) little = false;
    else return null;
    if (view.getUint16(start + 2, little) !== 42) return null;

    function readAscii(valPtr, count) {
      var off = count <= 4 ? valPtr : start + view.getUint32(valPtr, little);
      if (off < 0 || off + count > view.byteLength) return null;
      var s = '';
      for (var i = 0; i < count; i++) {
        var c = view.getUint8(off + i);
        if (c === 0) break;
        s += String.fromCharCode(c);
      }
      return s;
    }

    function readIfd(off, handler) {
      var p = start + off;
      if (p < 0 || p + 2 > view.byteLength) return;
      var n = view.getUint16(p, little);
      for (var i = 0; i < n; i++) {
        var e = p + 2 + i * 12;
        if (e + 12 > view.byteLength) break;
        handler(view.getUint16(e, little), view.getUint16(e + 2, little),
          view.getUint32(e + 4, little), e + 8);
      }
    }

    var out = {};
    var exifPtr = null;
    readIfd(view.getUint32(start + 4, little), function (tag, type, count, vp) {
      if (tag === 0x8769) exifPtr = view.getUint32(vp, little);
    });
    if (exifPtr != null) {
      readIfd(exifPtr, function (tag, type, count, vp) {
        if (type !== 2) return;
        if (tag === 0x9003) out.original = readAscii(vp, count);
        else if (tag === 0x9004) out.digitized = readAscii(vp, count);
        else if (tag === 0x9011) out.offsetOriginal = readAscii(vp, count);
        else if (tag === 0x9012) out.offsetDigitized = readAscii(vp, count);
      });
    }
    return out;
  }

  function readExif(buf, mime) {
    try {
      var view = new DataView(buf);
      var start = -1;
      if (mime === 'image/jpeg') start = findInJpeg(view);
      else if (mime === 'image/png') start = findInPng(view);
      else if (mime === 'image/webp') start = findInWebp(view);
      return start < 0 ? null : parseTiff(view, start);
    } catch (e) {
      return null; // metadata rusak: anggap tidak ada, jangan gagalkan foto
    }
  }

  /* "2026:11:28 08:35:12" (+ offset "+07:00" bila ada) -> epoch ms */
  function parseExifDate(str, offsetStr) {
    if (!str) return null;
    var m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(str.trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = +m[5], s = +m[6];
    if (y < 1990 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
    var offMin = TZ_OFFSET_MIN;
    if (offsetStr) {
      var o = /^([+-])(\d{2}):(\d{2})/.exec(offsetStr.trim());
      if (o) offMin = (o[1] === '-' ? -1 : 1) * (+o[2] * 60 + +o[3]);
    }
    var ms = Date.UTC(y, mo - 1, d, h, mi, s) - offMin * 60000;
    return isFinite(ms) ? ms : null;
  }

  /* Urutan: EXIF DateTimeOriginal -> EXIF DateTimeDigitized -> file.lastModified. */
  function detectTimestamp(buf, mime, lastModified) {
    var exif = readExif(buf, mime);
    if (exif) {
      var o = parseExifDate(exif.original, exif.offsetOriginal);
      if (o != null) return { timestamp: o, source: 'EXIF' };
      var d = parseExifDate(exif.digitized, exif.offsetDigitized);
      if (d != null) return { timestamp: d, source: 'EXIF' };
    }
    if (isFinite(lastModified) && lastModified > 0) {
      return { timestamp: Math.floor(lastModified / 1000) * 1000, source: 'FILE' };
    }
    return { timestamp: null, source: 'NONE' };
  }

  /* ---------- Decode gambar & thumbnail ---------- */

  function loadImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('decode'));
      };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) {
        if (b) resolve(b); else reject(new Error('toBlob'));
      }, type, quality);
    });
  }

  /* Ukuran asli (sudah memperhitungkan orientasi EXIF) + thumbnail JPEG kecil. */
  function inspect(blob) {
    return loadImage(blob).then(function (r) {
      var img = r.img;
      var w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h) {
        URL.revokeObjectURL(r.url);
        throw new Error('ukuran');
      }
      var scale = Math.min(1, THUMB_EDGE / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      return canvasToBlob(canvas, 'image/jpeg', 0.82).then(function (thumb) {
        URL.revokeObjectURL(r.url);
        img.src = '';
        canvas.width = canvas.height = 0;
        return { width: w, height: h, thumbBlob: thumb };
      }, function (e) {
        URL.revokeObjectURL(r.url);
        throw e;
      });
    });
  }

  /* Perkecil untuk cetak hanya bila sisi terpanjang melebihi `maxEdge` (JPEG q=0.92). */
  function downscale(blob, maxEdge) {
    return loadImage(blob).then(function (r) {
      var img = r.img;
      var w = img.naturalWidth, h = img.naturalHeight;
      var scale = Math.min(1, maxEdge / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      return canvasToBlob(canvas, 'image/jpeg', 0.92).then(function (out) {
        URL.revokeObjectURL(r.url);
        img.src = '';
        canvas.width = canvas.height = 0;
        return out;
      }, function (e) {
        URL.revokeObjectURL(r.url);
        throw e;
      });
    });
  }

  /* ---------- Proses satu file menjadi rekaman foto ---------- */

  function signatureOf(file) {
    return [file.name || '', file.size || 0, file.lastModified || 0].join('|');
  }

  /* Hasil: bidang rekaman foto (tanpa id/urutan). Melempar Error ber-userMessage. */
  function processFile(file) {
    return file.arrayBuffer().then(function (buf) {
      if (!buf.byteLength) throw fail('empty', 'File kosong.');
      var u8 = new Uint8Array(buf);
      var mime = sniffType(u8);
      if (!mime) {
        var nm = file.name || '';
        if (/\.(heic|heif)$/i.test(nm)) throw fail('format', 'Format HEIC/HEIF tidak didukung browser. Ubah dulu ke JPG.');
        if (/\.(jpe?g|png|webp)$/i.test(nm)) throw fail('corrupt', 'Foto rusak atau isinya bukan gambar yang valid.');
        throw fail('format', 'Format tidak didukung. Gunakan JPG, PNG, atau WebP.');
      }
      if (!isComplete(u8, mime)) throw fail('corrupt', 'Foto rusak atau terpotong (file tidak lengkap).');
      var blob = new Blob([buf], { type: mime });
      return inspect(blob).then(function (info) {
        var ts = detectTimestamp(buf, mime, file.lastModified);
        return {
          fileName: file.name || 'foto',
          imageBlob: blob,
          thumbBlob: info.thumbBlob,
          width: info.width,
          height: info.height,
          mime: mime,
          timestamp: ts.timestamp,
          timestampSource: ts.source,
          autoTimestamp: ts.timestamp,
          autoSource: ts.source,
          signature: signatureOf(file),
          fileLastModified: file.lastModified || null
        };
      }, function () {
        throw fail('corrupt', 'Foto rusak atau tidak bisa dibuka.');
      });
    }, function (e) {
      if (e && e.userMessage) throw e;
      throw fail('read', 'Foto gagal dibaca. Coba pilih ulang file tersebut.');
    });
  }

  /* ---------- Logo perusahaan ----------
   * Hanya JPG/PNG/WebP. Logo yang sangat besar diperkecil (sisi terpanjang 1200 px,
   * cukup untuk ±300 dpi pada lebar 100 mm). Format asli dipertahankan sehingga
   * transparansi PNG/WebP tidak hilang. */
  var LOGO_MAX_EDGE = 1200;
  var LOGO_MAX_BYTES = 15 * 1024 * 1024;

  function processLogoBuffer(buf, fileName) {
    var u8 = new Uint8Array(buf);
    if (!u8.length) return Promise.reject(fail('empty', 'File logo kosong.'));
    if (u8.length > LOGO_MAX_BYTES) return Promise.reject(fail('big', 'File logo terlalu besar (maksimum 15 MB).'));
    var mime = sniffType(u8);
    if (!mime) return Promise.reject(fail('format', 'Format logo tidak didukung. Gunakan PNG, JPG, atau WebP.'));
    if (!isComplete(u8, mime)) return Promise.reject(fail('corrupt', 'File logo rusak atau terpotong.'));
    var blob = new Blob([buf], { type: mime });
    return loadImage(blob).then(function (r) {
      var img = r.img, w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h) { URL.revokeObjectURL(r.url); throw fail('corrupt', 'Logo tidak bisa dibuka.'); }
      var base = { width: w, height: h, mime: mime, fileName: fileName || ('logo.' + extFor(mime)) };
      if (Math.max(w, h) <= LOGO_MAX_EDGE) {
        URL.revokeObjectURL(r.url);
        base.blob = blob;
        return base;
      }
      var scale = LOGO_MAX_EDGE / Math.max(w, h);
      var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw; canvas.height = ch;
      var ctx = canvas.getContext('2d');
      if (mime === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, cw, ch);
      return canvasToBlob(canvas, mime, 0.92).then(function (out) {
        URL.revokeObjectURL(r.url);
        canvas.width = canvas.height = 0;
        base.blob = out; base.width = cw; base.height = ch;
        return base;
      }, function () {
        URL.revokeObjectURL(r.url);
        throw fail('corrupt', 'Logo gagal diproses.');
      });
    }, function () {
      throw fail('corrupt', 'File logo rusak atau bukan gambar yang valid.');
    });
  }

  function processLogo(file) {
    return file.arrayBuffer().then(function (buf) {
      return processLogoBuffer(buf, file.name);
    }, function () {
      throw fail('read', 'Logo gagal dibaca. Coba pilih ulang file tersebut.');
    });
  }

  function processLogoBlob(blob, fileName) {
    return blob.arrayBuffer().then(function (buf) { return processLogoBuffer(buf, fileName); });
  }

  global.Photo = {
    MONTHS: MONTHS,
    formatTimestamp: formatTimestamp,
    toInputValue: toInputValue,
    fromInputValue: fromInputValue,
    sniffType: sniffType,
    extFor: extFor,
    loadImage: loadImage,
    inspect: inspect,
    downscale: downscale,
    processFile: processFile,
    processLogo: processLogo,
    processLogoBlob: processLogoBlob,
    isComplete: isComplete,
    detectTimestamp: detectTimestamp,
    parseExifDate: parseExifDate,
    signatureOf: signatureOf
  };
})(window);
