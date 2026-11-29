/* pdf.js — Layout halaman A4 Portrait untuk dicetak / disimpan sebagai PDF
 * lewat mekanisme print bawaan browser (window.print + @media print + @page).
 *
 * Jumlah foto per halaman fleksibel (1–24). Susunan kolom × baris dipilih otomatis:
 * semua kemungkinan dicoba, lalu dipilih yang menghasilkan foto paling besar
 * (dihitung dari rasio foto yang sebenarnya, jadi landscape/portrait ikut dipertimbangkan).
 *
 * Seluruh ukuran dihitung dalam milimeter agar hasilnya konsisten di HP maupun PC.
 * Rasio foto selalu dipertahankan (tidak dipotong, tidak ditarik).
 */
(function (global) {
  'use strict';

  var PAPER_W = 210;         // mm
  var PAGE_BOX_H = 296;      // mm — sedikit di bawah 297 agar tidak muncul halaman kosong di akhir
  var PRINT_DPI = 300;       // resolusi efektif target di kertas
  var MIN_PRINT_EDGE = 1200; // px
  var MAX_PRINT_EDGE = 2400; // px — batas atas demi memori HP; foto asli di database tidak diubah
  var FOOTER_H = 6;          // mm
  var GRID_TOP_GAP = 3;      // mm antara garis header dan foto
  var MIN_PER_PAGE = 1;
  var MAX_PER_PAGE = 24;
  var MAX_COLS = 8;
  var DEFAULT_RATIO = 4 / 3;

  // Lebar teks keterangan waktu dalam satuan em (Arial, angka ≈ 0,56 em).
  var CAP_EM_ONE_LINE = 15;  // "28 November 2026 | 08:35:12"
  var CAP_EM_TWO_LINE = 9;   // "28 November 2026"
  var PT_PER_MM = 72 / 25.4;
  var CAP_MAX_PT = 8.5;
  var CAP_MIN_ONE_LINE_PT = 7;  // di bawah ini pindah ke dua baris
  var CAP_MAX_TWO_LINE_PT = 8;

  // Keterangan foto (teks bebas dari pengguna), tampil di antara foto dan timestamp.
  var NOTE_MAX_LINES = 3;
  var NOTE_MIN_PT = 6.5;
  var NOTE_LINE_K = 1.25;     // tinggi baris = ukuran huruf × 1,25
  var NOTE_GAP = 0.8;         // mm di atas keterangan
  var NOTE_PAD = 0.6;         // mm cadangan tinggi
  var NOTE_SAFETY = 1.03;     // pengukuran dilebihkan sedikit agar tidak pernah terpotong tak terduga
  var NOTE_FONT = 'Arial, Helvetica, "Liberation Sans", sans-serif';

  var DEFAULTS = {
    title: 'Dokumentasi Pengiriman',
    tagline: 'Bukti pengiriman koran & dokumen',
    perPage: 4,
    margin: 10,
    border: true,
    showTimestamp: true,
    showLogo: true,
    logoHeight: 14,        // mm
    logoPosition: 'left'   // left | center | right
  };
  var LOGO_POSITIONS = ['left', 'center', 'right'];
  var LOGO_MIN_H = 8, LOGO_MAX_H = 30;

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function normalizeSettings(s) {
    var d = Object.assign({}, DEFAULTS, s || {});
    var per = Math.round(Number(d.perPage));
    var mar = Number(d.margin);
    d.perPage = clamp(isFinite(per) ? per : DEFAULTS.perPage, MIN_PER_PAGE, MAX_PER_PAGE);
    d.margin = clamp(isFinite(mar) ? mar : DEFAULTS.margin, 5, 25);
    d.border = !!d.border;
    d.showTimestamp = !!d.showTimestamp;
    d.title = d.title == null ? '' : String(d.title);
    d.tagline = d.tagline == null ? '' : String(d.tagline);
    var lh = Number(d.logoHeight);
    d.showLogo = d.showLogo !== false;
    d.logoHeight = clamp(isFinite(lh) ? Math.round(lh) : DEFAULTS.logoHeight, LOGO_MIN_H, LOGO_MAX_H);
    d.logoPosition = LOGO_POSITIONS.indexOf(d.logoPosition) >= 0 ? d.logoPosition : DEFAULTS.logoPosition;
    return d;
  }

  function estimatePages(count, perPage) {
    return count > 0 ? Math.ceil(count / perPage) : 0;
  }

  function textBlockHeight(s) {
    return (s.title ? 7 : 0) + (s.tagline ? 4.5 : 0) + 4;
  }

  /* Ukuran logo di header (mm), atau null bila tidak ada/disembunyikan.
   * `s.logo` = { ratio, blob } disuntikkan pemanggil; bukan bagian dari pengaturan tersimpan. */
  function logoBox(s) {
    if (!s.showLogo || !s.logo || !(s.logo.ratio > 0)) return null;
    var innerW = PAPER_W - 2 * s.margin;
    var h = s.logoHeight, w = h * s.logo.ratio;
    var maxW = s.logoPosition === 'center' ? innerW * 0.6 : innerW * 0.28;
    if (w > maxW) { w = maxW; h = w / s.logo.ratio; }
    return { w: w, h: h };
  }

  /* Tinggi isi header (tanpa jarak bawah 3 mm). */
  function headerContentHeight(s) {
    var t = textBlockHeight(s), lb = logoBox(s);
    if (!lb) return t;
    return s.logoPosition === 'center' ? t + lb.h + 1.5 : Math.max(t, lb.h);
  }

  function headerHeight(s) {
    return headerContentHeight(s) + 3;
  }

  /* Jarak antarfoto: makin padat makin rapat, tetapi tetap konsisten. */
  function gapFor(perPage) {
    return perPage > 12 ? 2.5 : perPage > 6 ? 3 : 4;
  }

  /* Ukuran tampil (mm) foto dengan rasio tertentu di dalam kotak, tanpa memotong/menarik. */
  function fitInBox(ratio, boxW, boxH) {
    if (boxW <= 0 || boxH <= 0) return { w: 0, h: 0 };
    var w = boxW, h = w / ratio;
    if (h > boxH) { h = boxH; w = h * ratio; }
    return { w: w, h: h };
  }

  /* Keterangan waktu: satu baris bila cukup lebar, kalau tidak dua baris (tanggal / jam).
   * Ukuran huruf menyesuaikan lebar sel supaya tidak terpotong dan tetap terbaca. */
  function captionSpec(s, cellW) {
    if (!s.showTimestamp) return { lines: 0, pt: 0, h: 0, gap: 0 };
    var onePt = Math.min(CAP_MAX_PT, cellW * PT_PER_MM / CAP_EM_ONE_LINE);
    var lines = 1, pt = onePt;
    if (onePt < CAP_MIN_ONE_LINE_PT) {
      lines = 2;
      pt = Math.min(CAP_MAX_TWO_LINE_PT, cellW * PT_PER_MM / CAP_EM_TWO_LINE);
    }
    var lineMm = pt / PT_PER_MM * 1.25;
    return { lines: lines, pt: Math.round(pt * 100) / 100, h: lines * lineMm + 0.6, gap: 1 };
  }

  /* Teks keterangan foto: hanya ada bila diaktifkan DAN diisi. */
  function captionOf(p) {
    if (!p || p.captionEnabled !== true || typeof p.caption !== 'string') return '';
    return p.caption.replace(/\s+/g, ' ').trim();
  }

  var measureCtx = null;
  function textWidthMm(str, pt) {
    if (measureCtx === null) {
      try { measureCtx = document.createElement('canvas').getContext('2d') || false; } catch (e) { measureCtx = false; }
    }
    if (measureCtx) {
      measureCtx.font = '600 ' + (pt * 96 / 72) + 'px ' + NOTE_FONT;
      return measureCtx.measureText(str).width * 25.4 / 96 * NOTE_SAFETY;
    }
    return str.length * pt / PT_PER_MM * 0.6 * NOTE_SAFETY; // cadangan bila canvas tidak ada
  }

  /* Jumlah baris bila teks dibungkus per kata (kata yang terlalu panjang dipecah per huruf). */
  function countLines(text, maxMm, pt) {
    var lines = 1, cur = '';
    text.split(' ').forEach(function (w) {
      var tryStr = cur ? cur + ' ' + w : w;
      if (textWidthMm(tryStr, pt) <= maxMm) { cur = tryStr; return; }
      if (cur) { lines++; cur = ''; }
      if (textWidthMm(w, pt) <= maxMm) { cur = w; return; }
      Array.prototype.forEach.call(w, function (ch) {
        if (cur && textWidthMm(cur + ch, pt) > maxMm) { lines++; cur = ch; } else { cur += ch; }
      });
    });
    return lines;
  }

  var noteCache = new Map();
  /* Ukuran keterangan untuk lebar sel tertentu: huruf sebesar mungkin yang muat dalam
   * NOTE_MAX_LINES baris; bila tetap tidak muat, huruf minimum dan sisanya dipotong (…). */
  function noteSpec(text, cellW) {
    if (!text) return null;
    var key = Math.round(cellW * 10) + '|' + text;
    var hit = noteCache.get(key);
    if (hit) return hit;
    var avail = Math.max(5, cellW - 1.2);
    var start = cellW >= 120 ? 11 : cellW >= 80 ? 10 : cellW >= 55 ? 9 : 8.5;
    var pt = start, lines = 1, fits = false;
    for (; pt >= NOTE_MIN_PT - 1e-6; pt -= 0.5) {
      lines = countLines(text, avail, pt);
      if (lines <= NOTE_MAX_LINES) { fits = true; break; }
    }
    if (!fits) { pt = NOTE_MIN_PT; lines = NOTE_MAX_LINES; }
    var lineMm = pt / PT_PER_MM * NOTE_LINE_K;
    var spec = { text: text, lines: lines, pt: Math.round(pt * 100) / 100, lineMm: lineMm,
      textH: lines * lineMm + NOTE_PAD, h: lines * lineMm + NOTE_PAD + NOTE_GAP, clipped: !fits };
    if (noteCache.size > 2000) noteCache.clear();
    noteCache.set(key, spec);
    return spec;
  }

  /* Kotak foto (mm) untuk satu foto di layout L. Foto tanpa keterangan memakai kotak penuh
   * (sama seperti sebelumnya); foto berketerangan lebih pendek sebesar tinggi keterangannya. */
  function photoBox(L, p) {
    var note = noteSpec(captionOf(p), L.cellW);
    return { boxW: L.boxW, boxH: note ? L.boxH - note.h : L.boxH, note: note };
  }

  /* Hitung layout untuk satu pilihan kolom. */
  function layoutForCols(s, cols, ratios, notes) {
    var per = s.perPage;
    var rows = Math.ceil(per / cols);
    var gap = gapFor(per);
    var m = s.margin;
    var hdrH = headerHeight(s);
    var innerW = PAPER_W - 2 * m;
    var innerH = PAGE_BOX_H - 2 * m;
    var gridH = innerH - hdrH - FOOTER_H - GRID_TOP_GAP;
    var cellW = (innerW - gap * (cols - 1)) / cols;
    var cellH = (gridH - gap * (rows - 1)) / rows;
    var cap = captionSpec(s, cellW);
    var bw = s.border ? 0.3 : 0;
    var boxW = cellW - 2 * bw;
    var boxH = cellH - cap.h - cap.gap - 2 * bw;
    var area = 0, minSide = Infinity;
    ratios.forEach(function (r, i) {
      var ns = notes && notes[i] ? noteSpec(notes[i], cellW) : null;
      var f = fitInBox(r, boxW, ns ? boxH - ns.h : boxH);
      area += f.w * f.h;
      minSide = Math.min(minSide, f.w, f.h);
    });
    return {
      logoBox: logoBox(s), logoPos: s.logoPosition, textH: textBlockHeight(s), contentH: hdrH - 3,
      perPage: per, cols: cols, rows: rows, gap: gap, m: m, hdrH: hdrH, gridH: gridH,
      gridTop: m + hdrH + GRID_TOP_GAP, innerW: innerW,
      cellW: cellW, cellH: cellH, cap: cap, bw: bw, boxW: boxW, boxH: boxH,
      empty: cols * rows - per,
      score: area / ratios.length,
      minSide: minSide === Infinity ? 0 : minSide
    };
  }

  function ratioOf(p) {
    return (p && p.width && p.height) ? p.width / p.height : DEFAULT_RATIO;
  }

  /* Pilih susunan terbaik: rata-rata luas foto terbesar; seri → lebih sedikit slot kosong,
   * lalu lebih sedikit kolom. `photos` boleh kosong (dipakai untuk pratinjau pengaturan). */
  function chooseLayout(settingsIn, photos) {
    var s = normalizeSettings(settingsIn);
    var ratios = (photos && photos.length ? photos : []).map(ratioOf);
    var notes = (photos && photos.length ? photos : []).map(captionOf);
    if (!ratios.length) ratios = [DEFAULT_RATIO];
    var best = null;
    var maxCols = Math.min(s.perPage, MAX_COLS);
    for (var c = 1; c <= maxCols; c++) {
      var L = layoutForCols(s, c, ratios, notes);
      if (!best) { best = L; continue; }
      var d = L.score - best.score;
      var eps = best.score * 0.002;
      if (d > eps || (Math.abs(d) <= eps && L.empty < best.empty)) best = L;
    }
    best.settings = s;
    var avg = ratios.reduce(function (a, r) { return a + r; }, 0) / ratios.length;
    best.refRatio = avg;
    return best;
  }

  function tick() {
    return new Promise(function (r) { setTimeout(r, 0); });
  }

  /* Siapkan URL gambar untuk cetak. Foto yang resolusinya jauh di atas kebutuhan
   * (±300 dpi pada ukuran tampil di halaman) diperkecil sementara agar memori HP
   * dan ukuran PDF tetap wajar. Foto asli di database tidak pernah diubah. */
  function prepareImages(photos, settingsIn, onProgress) {
    var L = chooseLayout(settingsIn, photos);
    var map = new Map();
    var urls = [];
    var failed = 0;
    var chain = Promise.resolve();
    photos.forEach(function (p, i) {
      chain = chain.then(function () {
        var pb = photoBox(L, p);
        var fit = fitInBox(ratioOf(p), pb.boxW, pb.boxH);
        var target = clamp(Math.ceil(Math.max(fit.w, fit.h) / 25.4 * PRINT_DPI), MIN_PRINT_EDGE, MAX_PRINT_EDGE);
        var edge = Math.max(p.width || 0, p.height || 0);
        var getBlob = edge > target * 1.3
          ? global.Photo.downscale(p.imageBlob, target)
          : Promise.resolve(p.imageBlob);
        return getBlob.then(function (blob) {
          var url = URL.createObjectURL(blob);
          urls.push(url);
          map.set(p.id, url);
        }, function () {
          failed++;
        });
      }).then(function () {
        if (onProgress) onProgress(i + 1, photos.length);
        return tick();
      });
    });
    return chain.then(function () {
      var logoUrl = null;
      var ls = normalizeSettings(settingsIn);
      if (L.logoBox && ls.logo && ls.logo.blob) {
        logoUrl = URL.createObjectURL(ls.logo.blob);
        urls.push(logoUrl);
      }
      return {
        map: map,
        logoUrl: logoUrl,
        failed: failed,
        revoke: function () {
          urls.forEach(function (u) { URL.revokeObjectURL(u); });
          urls.length = 0;
          map.clear();
        }
      };
    });
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function mm(v) { return (Math.round(v * 100) / 100) + 'mm'; }

  function placeholder(w, h, cls) {
    var d = el('div', 'pg-missing ' + (cls || ''), 'Foto tidak dapat dimuat');
    d.style.width = mm(w);
    d.style.height = mm(h);
    return d;
  }

  function buildCaption(p, cap) {
    var c = el('figcaption', 'pg-cap');
    c.style.height = mm(cap.h);
    c.style.fontSize = cap.pt + 'pt';
    c.style.marginTop = mm(cap.gap);
    c.style.lineHeight = mm(cap.h / cap.lines);
    if (p.timestamp == null) return c;
    var full = global.Photo.formatTimestamp(p.timestamp);
    if (cap.lines === 2) {
      var parts = full.split(' | ');
      c.appendChild(el('div', 'pg-cap-line', parts[0]));
      c.appendChild(el('div', 'pg-cap-line', parts[1] || ''));
    } else {
      c.textContent = full;
    }
    return c;
  }

  function buildNote(spec) {
    var n = el('div', 'pg-note', spec.text);
    n.style.fontSize = spec.pt + 'pt';
    n.style.lineHeight = mm(spec.lineMm);
    n.style.height = mm(spec.textH);
    n.style.marginTop = mm(NOTE_GAP);
    n.style.webkitLineClamp = String(spec.lines);
    n.dataset.lines = String(spec.lines);
    return n;
  }

  /* Bangun semua halaman ke dalam `root`. Mengembalikan { pages, layout, clipped }. */
  function render(root, photos, settingsIn, images, generatedMs) {
    var s = normalizeSettings(settingsIn);
    root.textContent = '';

    var L = chooseLayout(s, photos);
    var m = L.m;

    var groups = [];
    for (var i = 0; i < photos.length; i += s.perPage) groups.push(photos.slice(i, i + s.perPage));
    var total = groups.length;
    var generated = global.Photo.formatTimestamp(generatedMs);
    var clipped = 0;

    groups.forEach(function (group, pi) {
      var page = el('section', 'pg-page');
      page.style.padding = mm(m);

      var header = el('header', 'pg-header');
      header.style.height = mm(L.hdrH);
      var textWrap = el('div', 'pg-head-text');
      if (s.title) textWrap.appendChild(el('div', 'pg-title', s.title));
      if (s.tagline) textWrap.appendChild(el('div', 'pg-tagline', s.tagline));
      textWrap.appendChild(el('div', 'pg-meta', 'Dibuat: ' + generated));

      var lb = L.logoBox;
      if (!lb) {
        header.appendChild(textWrap);
      } else {
        // Logo dimuat bila ada; bila gagal, ruangnya tetap dicadangkan agar layout konsisten.
        var logoEl;
        if (images.logoUrl) {
          logoEl = document.createElement('img');
          logoEl.className = 'pg-logo';
          logoEl.alt = 'Logo';
          logoEl.src = images.logoUrl;
        } else {
          logoEl = el('div', 'pg-logo-missing');
        }
        logoEl.style.width = mm(lb.w);
        logoEl.style.height = mm(lb.h);
        logoEl.dataset.w = String(lb.w);
        logoEl.dataset.h = String(lb.h);
        if (L.logoPos === 'center') {
          var wrap = el('div', 'pg-logo-wrap');
          wrap.style.height = mm(lb.h);
          wrap.style.marginBottom = mm(1.5);
          wrap.appendChild(logoEl);
          header.appendChild(wrap);
          header.appendChild(textWrap);
        } else {
          // Spacer selebar logo di sisi lawan menjaga judul tetap di tengah halaman.
          var row = el('div', 'pg-head-row');
          row.style.height = mm(L.contentH);
          var spacer = el('div', 'pg-head-spacer');
          spacer.style.width = mm(lb.w);
          if (L.logoPos === 'left') { row.appendChild(logoEl); row.appendChild(textWrap); row.appendChild(spacer); }
          else { row.appendChild(spacer); row.appendChild(textWrap); row.appendChild(logoEl); }
          header.appendChild(row);
        }
      }
      page.appendChild(header);

      var gridEl = el('div', 'pg-grid');
      gridEl.style.height = mm(L.gridH);
      gridEl.style.marginTop = mm(GRID_TOP_GAP);
      gridEl.style.gap = mm(L.gap);

      for (var r = 0; r * L.cols < group.length; r++) {
        var row = el('div', 'pg-row');
        row.style.height = mm(L.cellH);
        row.style.gap = mm(L.gap);
        group.slice(r * L.cols, (r + 1) * L.cols).forEach(function (p) {
          var cell = el('figure', 'pg-cell');
          cell.style.width = mm(L.cellW);
          cell.style.height = mm(L.cellH);

          var pb = photoBox(L, p);
          var fit = fitInBox(ratioOf(p), pb.boxW, pb.boxH);
          var w = fit.w, h = fit.h;

          var url = images.map.get(p.id);
          if (url) {
            var img = document.createElement('img');
            img.className = 'pg-img' + (s.border ? ' bordered' : '');
            img.alt = p.fileName || '';
            img.style.width = mm(w);
            img.style.height = mm(h);
            img.dataset.w = String(w);
            img.dataset.h = String(h);
            img.src = url;
            cell.appendChild(img);
          } else {
            cell.appendChild(placeholder(w, h, s.border ? 'bordered' : ''));
          }

          // Urutan: foto → keterangan (bila ada) → timestamp.
          if (pb.note) { cell.appendChild(buildNote(pb.note)); if (pb.note.clipped) clipped++; }
          if (s.showTimestamp) cell.appendChild(buildCaption(p, L.cap));
          row.appendChild(cell);
        });
        gridEl.appendChild(row);
      }
      page.appendChild(gridEl);

      var foot = el('footer', 'pg-foot', 'Halaman ' + (pi + 1) + ' dari ' + total);
      foot.style.left = mm(m);
      foot.style.right = mm(m);
      foot.style.bottom = mm(m);
      foot.style.height = mm(FOOTER_H);
      foot.style.lineHeight = mm(FOOTER_H);
      page.appendChild(foot);

      root.appendChild(page);
    });

    return { pages: total, layout: L, clipped: clipped };
  }

  /* Tunggu semua gambar selesai di-decode. Gambar gagal diganti placeholder.
   * Mengembalikan jumlah gambar yang gagal. */
  function settle(root) {
    var imgs = Array.prototype.slice.call(root.querySelectorAll('img.pg-img'));
    var failed = 0;
    var logos = Array.prototype.slice.call(root.querySelectorAll('img.pg-logo'));
    var logoJobs = logos.map(function (img) {
      var done = img.decode ? img.decode() : Promise.resolve();
      return done.catch(function () {
        var ph = el('div', 'pg-logo-missing');
        ph.style.width = mm(parseFloat(img.dataset.w));
        ph.style.height = mm(parseFloat(img.dataset.h));
        img.replaceWith(ph);
      });
    });
    return Promise.all(logoJobs).then(function () { return Promise.all(imgs.map(function (img) {
      var done = img.decode ? img.decode() : new Promise(function (res, rej) {
        if (img.complete && img.naturalWidth) res(); else { img.onload = res; img.onerror = rej; }
      });
      return done.catch(function () {
        failed++;
        var ph = placeholder(parseFloat(img.dataset.w), parseFloat(img.dataset.h), img.classList.contains('bordered') ? 'bordered' : '');
        img.replaceWith(ph);
      });
    })); }).then(function () { return failed; });
  }

  global.PDF = {
    DEFAULTS: DEFAULTS,
    LOGO_MIN_H: LOGO_MIN_H,
    LOGO_MAX_H: LOGO_MAX_H,
    MIN_PER_PAGE: MIN_PER_PAGE,
    MAX_PER_PAGE: MAX_PER_PAGE,
    MAX_PRINT_EDGE: MAX_PRINT_EDGE,
    PAPER_W: PAPER_W,
    normalizeSettings: normalizeSettings,
    estimatePages: estimatePages,
    chooseLayout: chooseLayout,
    fitInBox: fitInBox,
    captionOf: captionOf,
    noteSpec: noteSpec,
    photoBox: photoBox,
    prepareImages: prepareImages,
    render: render,
    settle: settle
  };
})(window);
