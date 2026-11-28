/* pdf.js — Layout halaman A4 Portrait untuk dicetak / disimpan sebagai PDF
 * lewat mekanisme print bawaan browser (window.print + @media print + @page).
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
  var GAP = 4;               // mm antarfoto
  var FOOTER_H = 6;          // mm
  var GRID_TOP_GAP = 3;      // mm antara garis header dan foto

  var GRIDS = {
    1: { cols: 1, rows: 1 },
    2: { cols: 1, rows: 2 },
    3: { cols: 2, rows: 2 },
    4: { cols: 2, rows: 2 },
    5: { cols: 2, rows: 3 },
    6: { cols: 2, rows: 3 }
  };

  var DEFAULTS = {
    title: 'Dokumentasi Pengiriman',
    tagline: 'Bukti pengiriman koran & dokumen',
    perPage: 4,
    margin: 10,
    border: true,
    showTimestamp: true
  };

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function normalizeSettings(s) {
    var d = Object.assign({}, DEFAULTS, s || {});
    var per = Math.round(Number(d.perPage));
    var mar = Number(d.margin);
    d.perPage = clamp(isFinite(per) ? per : DEFAULTS.perPage, 1, 6);
    d.margin = clamp(isFinite(mar) ? mar : DEFAULTS.margin, 5, 25);
    d.border = !!d.border;
    d.showTimestamp = !!d.showTimestamp;
    d.title = d.title == null ? '' : String(d.title);
    d.tagline = d.tagline == null ? '' : String(d.tagline);
    return d;
  }

  function estimatePages(count, perPage) {
    return count > 0 ? Math.ceil(count / perPage) : 0;
  }

  function headerHeight(s) {
    return (s.title ? 7 : 0) + (s.tagline ? 4.5 : 0) + 4 + 3;
  }

  /* Seluruh ukuran tata letak (mm). Dipakai render() dan prepareImages(). */
  function layoutFor(s) {
    var grid = GRIDS[s.perPage];
    var m = s.margin;
    var hdrH = headerHeight(s);
    var innerW = PAPER_W - 2 * m;
    var innerH = PAGE_BOX_H - 2 * m;
    var gridH = innerH - hdrH - FOOTER_H - GRID_TOP_GAP;
    var cellW = (innerW - GAP * (grid.cols - 1)) / grid.cols;
    var cellH = (gridH - GAP * (grid.rows - 1)) / grid.rows;
    var capH = s.showTimestamp ? 5 : 0;
    var capGap = s.showTimestamp ? 1 : 0;
    var bw = s.border ? 0.3 : 0;
    return {
      grid: grid, m: m, hdrH: hdrH, gridH: gridH, cellW: cellW, cellH: cellH,
      capH: capH, capGap: capGap, bw: bw,
      boxW: cellW - 2 * bw,
      boxH: cellH - capH - capGap - 2 * bw
    };
  }

  /* Ukuran tampil (mm) foto dengan rasio tertentu di dalam kotak, tanpa memotong/menarik. */
  function fitInBox(ratio, boxW, boxH) {
    var w = boxW, h = w / ratio;
    if (h > boxH) { h = boxH; w = h * ratio; }
    return { w: w, h: h };
  }

  function tick() {
    return new Promise(function (r) { setTimeout(r, 0); });
  }

  /* Siapkan URL gambar untuk cetak. Foto yang resolusinya jauh di atas kebutuhan
   * (±300 dpi pada ukuran tampil di halaman) diperkecil sementara agar memori HP
   * dan ukuran PDF tetap wajar. Foto asli di database tidak pernah diubah. */
  function prepareImages(photos, settingsIn, onProgress) {
    var L = layoutFor(normalizeSettings(settingsIn));
    var map = new Map();
    var urls = [];
    var failed = 0;
    var chain = Promise.resolve();
    photos.forEach(function (p, i) {
      chain = chain.then(function () {
        var ratio = (p.width && p.height) ? p.width / p.height : 4 / 3;
        var fit = fitInBox(ratio, L.boxW, L.boxH);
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
      return {
        map: map,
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

  /* Bangun semua halaman ke dalam `root`. Mengembalikan { pages }. */
  function render(root, photos, settingsIn, images, generatedMs) {
    var s = normalizeSettings(settingsIn);
    root.textContent = '';

    var L = layoutFor(s);
    var grid = L.grid, m = L.m, hdrH = L.hdrH, gridH = L.gridH, cellW = L.cellW, cellH = L.cellH;
    var capH = L.capH, capGap = L.capGap, boxW = L.boxW, boxH = L.boxH;

    var groups = [];
    for (var i = 0; i < photos.length; i += s.perPage) groups.push(photos.slice(i, i + s.perPage));
    var total = groups.length;
    var generated = global.Photo.formatTimestamp(generatedMs);

    groups.forEach(function (group, pi) {
      var page = el('section', 'pg-page');
      page.style.padding = mm(m);

      var header = el('header', 'pg-header');
      header.style.height = mm(hdrH);
      if (s.title) header.appendChild(el('div', 'pg-title', s.title));
      if (s.tagline) header.appendChild(el('div', 'pg-tagline', s.tagline));
      header.appendChild(el('div', 'pg-meta', 'Dibuat: ' + generated));
      page.appendChild(header);

      var gridEl = el('div', 'pg-grid');
      gridEl.style.height = mm(gridH);
      gridEl.style.marginTop = mm(GRID_TOP_GAP);
      gridEl.style.gap = mm(GAP);

      for (var r = 0; r * grid.cols < group.length; r++) {
        var row = el('div', 'pg-row');
        row.style.height = mm(cellH);
        row.style.gap = mm(GAP);
        group.slice(r * grid.cols, (r + 1) * grid.cols).forEach(function (p) {
          var cell = el('figure', 'pg-cell');
          cell.style.width = mm(cellW);
          cell.style.height = mm(cellH);

          var ratio = (p.width && p.height) ? p.width / p.height : 4 / 3;
          var fit = fitInBox(ratio, boxW, boxH);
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

          if (s.showTimestamp) {
            var cap = el('figcaption', 'pg-cap', p.timestamp != null ? global.Photo.formatTimestamp(p.timestamp) : '');
            cap.style.height = mm(capH);
            cap.style.lineHeight = mm(capH);
            cap.style.marginTop = mm(capGap);
            cell.appendChild(cap);
          }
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

    return { pages: total };
  }

  /* Tunggu semua gambar selesai di-decode. Gambar gagal diganti placeholder.
   * Mengembalikan jumlah gambar yang gagal. */
  function settle(root) {
    var imgs = Array.prototype.slice.call(root.querySelectorAll('img.pg-img'));
    var failed = 0;
    return Promise.all(imgs.map(function (img) {
      var done = img.decode ? img.decode() : new Promise(function (res, rej) {
        if (img.complete && img.naturalWidth) res(); else { img.onload = res; img.onerror = rej; }
      });
      return done.catch(function () {
        failed++;
        var ph = placeholder(parseFloat(img.dataset.w), parseFloat(img.dataset.h), img.classList.contains('bordered') ? 'bordered' : '');
        img.replaceWith(ph);
      });
    })).then(function () { return failed; });
  }

  global.PDF = {
    DEFAULTS: DEFAULTS,
    GRIDS: GRIDS,
    MAX_PRINT_EDGE: MAX_PRINT_EDGE,
    PAPER_W: PAPER_W,
    normalizeSettings: normalizeSettings,
    estimatePages: estimatePages,
    prepareImages: prepareImages,
    render: render,
    settle: settle
  };
})(window);
