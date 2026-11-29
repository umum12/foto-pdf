/* script.js — Logika antarmuka: routing, upload, kelola foto, pengaturan, backup, cetak. */
(function () {
  'use strict';

  /* ================= Util ================= */

  var global = window;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function h(tag, props) {
    var e = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v == null || v === false) return;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      e.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return e;
  }

  /* Ikon garis (stroke) 24x24, satu keluarga gaya: tebal 1.9, ujung bulat. */
  var ICONS = {
    back: '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    home: '<path d="M4 11.2 12 4l8 7.2"/><path d="M6 10v9.2h12V10"/><path d="M10 19.2v-5h4v5"/>',
    upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15"/>',
    download: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M5 19.5h14"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>',
    images: '<rect x="7" y="3.5" width="13.5" height="13.5" rx="2.5"/><path d="M4.5 7.5v10A3 3 0 0 0 7.5 20.5h10"/><circle cx="12" cy="8.5" r="1.3"/><path d="m8 15 4-3.5 3 2.3 2.5-2 3 3"/>',
    file: '<path d="M14 3.5H7.5A2 2 0 0 0 5.5 5.5v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5"/><path d="M9 13h6"/><path d="M9 16.5h4"/>',
    sliders: '<path d="M4 7h9"/><path d="M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/>',
    archive: '<rect x="3.5" y="4" width="17" height="4.5" rx="1.2"/><path d="M5 8.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5"/><path d="M10 12.5h4"/>',
    restore: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4.5V8.5h4"/><path d="M12 8v4.2l2.8 1.8"/>',
    code: '<path d="m8.5 8-4 4 4 4"/><path d="m15.5 8 4 4-4 4"/><path d="m13.2 5.5-2.4 13"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    trash: '<path d="M4.5 6.5h15"/><path d="M9.5 6.5V4.5h5v2"/><path d="m6.5 6.5.8 12a1.8 1.8 0 0 0 1.8 1.7h5.8a1.8 1.8 0 0 0 1.8-1.7l.8-12"/><path d="M10 10.5v6"/><path d="M14 10.5v6"/>',
    type: '<path d="M5 7V5.5h14V7"/><path d="M12 5.5v13"/><path d="M9.5 18.5h5"/>',
    building: '<rect x="5" y="3.5" width="9" height="17" rx="1.5"/><path d="M14 9.5h3.5A1.5 1.5 0 0 1 19 11v9.5"/><path d="M8.5 8h2"/><path d="M8.5 11.5h2"/><path d="M8.5 15h2"/><path d="M3.5 20.5h17"/>',
    layout: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M3.5 10h17"/><path d="M10 10v10"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 7.8h.01"/>',
    shield: '<path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.4 7 9 4.1-1.6 7-4.8 7-9V6z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
    printer: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/>',
    up: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
    down: '<path d="M12 5v14"/><path d="m6 13 6 6 6-6"/>',
    drag: '<circle cx="9" cy="6.5" r="1.1"/><circle cx="15" cy="6.5" r="1.1"/><circle cx="9" cy="12" r="1.1"/><circle cx="15" cy="12" r="1.1"/><circle cx="9" cy="17.5" r="1.1"/><circle cx="15" cy="17.5" r="1.1"/>',
    edit: '<path d="M4.5 19.5 5 15.5 15.8 4.7a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19z"/><path d="m14 6.5 3.5 3.5"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    share: '<path d="M12 15V4"/><path d="m8 8 4-4 4 4"/><path d="M6 11H5.5A1.5 1.5 0 0 0 4 12.5v6A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H18"/>',
    'align-left': '<path d="M4 6.5h16"/><path d="M4 12h10"/><path d="M4 17.5h13"/>',
    'align-center': '<path d="M4 6.5h16"/><path d="M7 12h10"/><path d="M5.5 17.5h13"/>',
    'align-right': '<path d="M4 6.5h16"/><path d="M10 12h10"/><path d="M7 17.5h13"/>'
  };

  function iconSvg(name) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'ico');
    svg.innerHTML = ICONS[name] || '';
    return svg;
  }

  function hydrateIcons(root) {
    $$('[data-icon]', root).forEach(function (n) {
      if (n.firstChild && n.firstChild.nodeName === 'svg') return;
      n.insertBefore(iconSvg(n.getAttribute('data-icon')), n.firstChild);
    });
  }

  var h_ = h;
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function formatBytes(n) {
    if (!isFinite(n)) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
    return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }

  function plural(n, word) { return n + ' ' + word; }

  function toast(msg, kind, ms) {
    var host = $('#toasts');
    var t = h('div', { class: 'toast' + (kind ? ' ' + kind : ''), role: kind === 'error' ? 'alert' : 'status', text: msg });
    host.appendChild(t);
    if (global.FX) { if (kind === 'error') FX.error(); else if (kind === 'ok') FX.success(); else FX.notify(); }
    setTimeout(function () { t.remove(); }, ms || (kind === 'error' ? 7000 : 3500));
  }

  function showError(prefix, e) {
    if (global.console) console.error(e);
    var detail = e && (e.userMessage || e.message) ? (e.userMessage || e.message) : '';
    toast(prefix + (detail ? ' ' + detail : ''), 'error');
  }

  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var dlg = $('#dlg-confirm');
      $('#confirm-title').textContent = o.title || 'Konfirmasi';
      var body = $('#confirm-msg');
      body.textContent = '';
      (o.paragraphs || []).forEach(function (t) { body.appendChild(h('p', { text: t })); });
      var yes = $('#confirm-yes');
      yes.textContent = o.yes || 'Ya';
      yes.classList.toggle('danger', !!o.danger);
      var finished = false;
      function done(v) {
        if (finished) return;
        finished = true;
        if (dlg.open) dlg.close();
        resolve(v);
      }
      $('#confirm-form').onsubmit = function (ev) { ev.preventDefault(); done(true); };
      $('#confirm-no').onclick = function () { done(false); };
      dlg.oncancel = function (ev) { ev.preventDefault(); done(false); };
      dlg.showModal();
    });
  }

  /* ================= State ================= */

  var state = {
    project: null,
    photos: [],
    thumbUrls: new Map(),
    busy: false,
    autoPrint: false,
    printImages: null,
    logoUrl: null
  };

  function defaultProject() {
    var now = Date.now();
    return { id: DB.ACTIVE_ID, projectName: 'Proyek Aktif', createdAt: now, updatedAt: now, pdfSettings: PDF.normalizeSettings({}), logo: null };
  }

  function thumbUrl(p) {
    var u = state.thumbUrls.get(p.id);
    if (!u) {
      u = URL.createObjectURL(p.thumbBlob || p.imageBlob);
      state.thumbUrls.set(p.id, u);
    }
    return u;
  }

  function dropThumb(id) {
    var u = state.thumbUrls.get(id);
    if (u) { URL.revokeObjectURL(u); state.thumbUrls.delete(id); }
  }

  function dropAllThumbs() {
    state.thumbUrls.forEach(function (u) { URL.revokeObjectURL(u); });
    state.thumbUrls.clear();
  }

  function byId(id) {
    for (var i = 0; i < state.photos.length; i++) if (state.photos[i].id === id) return state.photos[i];
    return null;
  }

  /* Beri nomor urut 0..n-1; kembalikan foto yang nomornya berubah. */
  function renumber(list) {
    var changed = [];
    list.forEach(function (p, i) {
      if (p.currentOrder !== i) { p.currentOrder = i; changed.push(p); }
    });
    return changed;
  }

  function reloadFromDb() {
    return DB.getPhotos().then(function (list) {
      dropAllThumbs();
      state.photos = list;
      var changed = renumber(state.photos);
      return changed.length ? DB.putPhotos(changed) : null;
    });
  }

  /* ================= Badge timestamp ================= */

  var SRC = {
    EXIF: { cls: 'exif', label: 'EXIF', tip: 'Waktu asli dari metadata foto' },
    FILE: { cls: 'file', label: 'FILE', tip: 'Waktu file diterima/tersimpan di perangkat. Hanya perkiraan, bukan jaminan waktu pengambilan foto.' },
    MANUAL: { cls: 'manual', label: 'MANUAL', tip: 'Waktu yang diedit atau diisi pengguna' },
    NONE: { cls: 'none', label: 'KOSONG', tip: 'Waktu tidak ditemukan. Isi secara manual.' }
  };

  function srcInfo(p) { return SRC[p.timestampSource] || SRC.NONE; }

  function tsText(p) {
    return p.timestamp != null ? Photo.formatTimestamp(p.timestamp) : 'Belum ada timestamp';
  }

  /* ================= Routing ================= */

  var ROUTES = { '': 'dashboard', upload: 'upload', manage: 'manage', settings: 'settings', backup: 'backup', print: 'print' };
  var VIEWS = ['dashboard', 'upload', 'manage', 'settings', 'backup'];
  var shown = null;
  var navigated = false;
  var printToken = 0;
  var originalTitle = document.title;

  function currentRoute() {
    var r = location.hash.replace(/^#\/?/, '');
    return Object.prototype.hasOwnProperty.call(ROUTES, r) ? r : '';
  }

  function goBack() {
    if (navigated) history.back();
    else location.hash = '#/';
  }

  function route() {
    var r = currentRoute();
    var prev = shown;
    var leaveJobs = [];
    if (prev === 'settings' && r !== 'settings') leaveJobs.push(flushSettings());
    if (prev === 'print' && r !== 'print') { printToken++; teardownPrint(); }

    if (r === 'print' && !state.photos.length) {
      toast('Belum ada foto untuk dibuat PDF.', 'error');
      location.replace('#/');
      return;
    }

    shown = r;
    if (prev !== null && prev !== r) navigated = true;

    var viewName = ROUTES[r];
    VIEWS.forEach(function (v) { $('#view-' + v).hidden = (v !== viewName); });
    $('#view-print').hidden = (r !== 'print');
    document.body.classList.toggle('mode-print', r === 'print');

    if (r !== 'print') {
      var view = $('#view-' + ROUTES[r]);
      $('#appbar-title').textContent = view.getAttribute('data-title') || 'Dokumentasi Pengiriman';
      $('#btn-back').hidden = (r === '');
      $('#appbar').hidden = (r === '');
      document.title = originalTitle;
    }

    $$('#navbar .nav-item').forEach(function (a) {
      var on = a.getAttribute('data-route') === r;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });

    Promise.all(leaveJobs).then(function () { refreshAll(); });

    if (r === 'print') showPrint();
    window.scrollTo(0, 0);
  }

  /* ================= Render umum ================= */

  function refreshAll() {
    var n = state.photos.length;
    var s = state.project.pdfSettings;

    // Dashboard
    $('#dash-count').textContent = String(n);
    $('#dash-summary').textContent = n
      ? 'Akan menjadi ' + PDF.estimatePages(n, s.perPage) + ' halaman A4 (' + s.perPage + ' foto per halaman).'
      : 'Belum ada foto. Mulai dengan Upload Foto.';
    ['#btn-generate', '#btn-generate-2', '#btn-generate-3'].forEach(function (id) { $(id).disabled = n === 0; });
    var badge = $('#nav-count');
    badge.hidden = n === 0;
    badge.textContent = n > 99 ? '99+' : String(n);
    renderDashThumbs();

    if (shown === '') refreshStorage();
    if (shown === 'manage') renderManage();
    if (shown === 'settings') refreshSettingsView();
    if (shown === 'backup') refreshBackupView();
    if (shown === 'upload') $('#btn-to-manage').hidden = n === 0;
  }

  function renderDashThumbs() {
    var box = $('#dash-thumbs');
    var n = state.photos.length;
    box.textContent = '';
    box.hidden = n === 0;
    var max = 5;
    state.photos.slice(0, max).forEach(function (p) {
      box.appendChild(h('img', { src: thumbUrl(p), alt: '', draggable: 'false' }));
    });
    if (n > max) box.appendChild(h('span', { class: 'more', text: '+' + (n - max) }));
  }

  function refreshStorage() {
    DB.estimate().then(function (e) {
      var box = $('#dash-storage');
      if (!e || !e.quota) { box.textContent = ''; return; }
      box.textContent = 'Penyimpanan perangkat terpakai ' + formatBytes(e.usage) + ' dari ±' + formatBytes(e.quota) + ' yang tersedia untuk aplikasi ini.';
    });
  }

  /* ================= Upload ================= */

  function setUploadBusy(on) {
    $('#btn-pick').disabled = on;
    $('#btn-to-manage').classList.toggle('disabled', on);
  }

  function setBar(sel, done, total) {
    var pct = total ? Math.round(done / total * 100) : 0;
    $(sel).style.width = pct + '%';
    var pb = $(sel).parentNode;
    pb.setAttribute('aria-valuenow', String(pct));
  }

  function importFiles(fileList) {
    if (state.busy) return Promise.resolve();
    var files = Array.prototype.slice.call(fileList);
    if (!files.length) return Promise.resolve();

    state.busy = true;
    setUploadBusy(true);
    $('#upload-progress').hidden = false;
    $('#upload-result').hidden = true;
    $('#upload-thumbs').textContent = '';
    setBar('#upload-bar', 0, files.length);

    var known = {};
    state.photos.forEach(function (p) { if (p.signature) known[p.signature] = true; });
    var res = { added: [], dup: 0, failed: [], sources: { EXIF: 0, FILE: 0, NONE: 0 }, stopped: null };

    var chain = Promise.resolve();
    files.forEach(function (f, i) {
      chain = chain.then(function () {
        if (res.stopped) return;
        $('#upload-status').textContent = 'Memproses ' + (i + 1) + ' dari ' + files.length + ': ' + (f.name || 'foto');
        var sig = Photo.signatureOf(f);
        if (known[sig]) { res.dup++; setBar('#upload-bar', i + 1, files.length); return; }

        return Photo.processFile(f).then(function (data) {
          var order = state.photos.length;
          var rec = Object.assign({
            id: DB.uid(), projectId: DB.ACTIVE_ID,
            originalOrder: order, currentOrder: order, createdAt: Date.now()
          }, data);
          return DB.putPhoto(rec).then(function () {
            state.photos.push(rec);
            known[sig] = true;
            res.added.push(rec);
            res.sources[rec.timestampSource] = (res.sources[rec.timestampSource] || 0) + 1;
            $('#upload-thumbs').appendChild(h('img', { src: thumbUrl(rec), alt: 'Foto ' + (rec.currentOrder + 1), loading: 'lazy' }));
          });
        }).catch(function (e) {
          res.failed.push({ name: f.name || 'foto', reason: (e && e.userMessage) || 'Foto gagal diproses.' });
          if (e && e.code === 'quota') res.stopped = e.userMessage;
        }).then(function () {
          setBar('#upload-bar', i + 1, files.length);
          return tick();
        });
      });
    });

    return chain.then(function () {
      showUploadSummary(res, files.length);
    }).catch(function (e) {
      showError('Upload berhenti.', e);
    }).then(function () {
      state.busy = false;
      setUploadBusy(false);
      $('#upload-progress').hidden = true;
      refreshAll();
    });
  }

  function showUploadSummary(res, total) {
    var list = $('#upload-summary');
    list.textContent = '';
    var added = res.added.length;
    $('#upload-headline').textContent = added
      ? added + ' foto berhasil ditambahkan'
      : 'Tidak ada foto yang ditambahkan';

    if (res.sources.EXIF) list.appendChild(h('li', { text: 'Waktu dari EXIF (asli): ' + res.sources.EXIF }));
    if (res.sources.FILE) list.appendChild(h('li', { text: 'Waktu dari file di perangkat (perkiraan): ' + res.sources.FILE + '. WhatsApp biasanya menghapus EXIF; periksa dan edit di Kelola Foto bila perlu.' }));
    if (res.sources.NONE) list.appendChild(h('li', { class: 'bad', text: 'Tanpa timestamp: ' + res.sources.NONE + '. Isi manual di Kelola Foto.' }));
    if (res.dup) list.appendChild(h('li', { text: 'Dilewati karena sudah ada: ' + res.dup }));
    res.failed.slice(0, 8).forEach(function (f) {
      list.appendChild(h('li', { class: 'bad', text: f.name + ': ' + f.reason }));
    });
    if (res.failed.length > 8) list.appendChild(h('li', { class: 'bad', text: '…dan ' + (res.failed.length - 8) + ' foto lain gagal.' }));
    if (res.stopped) list.appendChild(h('li', { class: 'bad', text: 'Proses dihentikan. ' + res.stopped }));
    $('#upload-result').hidden = false;

    if (added && !res.failed.length) toast(added + ' foto ditambahkan.', 'ok');
    else if (!added && res.failed.length) toast('Foto gagal ditambahkan. Lihat rincian di layar.', 'error');
  }

  /* ================= Kelola foto ================= */

  function iconBtn(icon, label, onclick, disabled) {
    var b = h('button', { class: 'icon-btn', type: 'button', 'aria-label': label, title: label, onclick: onclick, disabled: disabled ? true : null });
    b.appendChild(iconSvg(icon));
    return b;
  }

  function photoCard(p, i, n) {
    var src = srcInfo(p);
    var fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    var card = h('article', { class: 'photo-card', 'data-id': p.id, draggable: fine ? 'true' : null },
      h('div', { class: 'pc-index', text: String(i + 1), 'aria-label': 'Nomor urut ' + (i + 1) }),
      h('button', { class: 'pc-thumb', type: 'button', 'aria-label': 'Lihat dan edit foto ' + (i + 1), onclick: function () { openEdit(p.id); } },
        h('img', { src: thumbUrl(p), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' })),
      h('div', { class: 'pc-info' },
        h('div', { class: 'pc-ts' + (p.timestamp == null ? ' empty' : ''), text: tsText(p) }),
        h('span', { class: 'badge ' + src.cls, text: src.label, title: src.tip }),
        h('div', { class: 'pc-name', text: p.fileName, title: p.fileName }),
        PDF.captionOf(p) ? h('div', { class: 'pc-cap', text: PDF.captionOf(p), title: 'Keterangan foto' }) : null),
      h('div', { class: 'pc-actions' },
        h('span', { class: 'drag-handle', 'aria-hidden': 'true', title: 'Seret untuk mengubah urutan' }, iconSvg('drag')),
        iconBtn('up', 'Naikkan foto ' + (i + 1), function () { movePhoto(i, i - 1); }, i === 0),
        iconBtn('down', 'Turunkan foto ' + (i + 1), function () { movePhoto(i, i + 1); }, i === n - 1),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn text', type: 'button', onclick: function () { openEdit(p.id); } }, iconSvg('edit'), 'Edit'),
        h('button', { class: 'btn text danger', type: 'button', onclick: function () { deleteWithConfirm(p.id); } }, iconSvg('trash'), 'Hapus')));
    return card;
  }

  function renderManage() {
    var list = $('#photo-list');
    var n = state.photos.length;
    list.textContent = '';
    state.photos.forEach(function (p, i) { list.appendChild(photoCard(p, i, n)); });

    $('#manage-count').textContent = n + ' foto';
    $('#manage-empty').hidden = n > 0;
    $('#btn-sort-time').disabled = n < 2;
    $('#btn-clear-all').disabled = n === 0;

    var c = { EXIF: 0, FILE: 0, MANUAL: 0, NONE: 0 };
    state.photos.forEach(function (p) { c[p.timestampSource] = (c[p.timestampSource] || 0) + 1; });
    var bits = [];
    if (c.EXIF) bits.push('EXIF ' + c.EXIF);
    if (c.FILE) bits.push('FILE ' + c.FILE);
    if (c.MANUAL) bits.push('MANUAL ' + c.MANUAL);
    if (c.NONE) bits.push('Kosong ' + c.NONE);
    $('#manage-sources').textContent = bits.length
      ? 'Sumber waktu: ' + bits.join(' · ') + (c.FILE ? ' (FILE = perkiraan dari waktu file di perangkat)' : '')
      : '';
  }

  function persistOrReload(promise) {
    return promise.catch(function (e) {
      showError('Perubahan gagal disimpan.', e);
      return reloadFromDb().then(function () { refreshAll(); });
    });
  }

  function reorderTo(from, to) {
    var n = state.photos.length;
    if (from === to || from < 0 || to < 0 || from >= n || to >= n) return Promise.resolve();
    var item = state.photos.splice(from, 1)[0];
    state.photos.splice(to, 0, item);
    var changed = renumber(state.photos);
    renderManage();
    var card = $('.photo-card[data-id="' + item.id + '"]');
    if (card && card.scrollIntoView) card.scrollIntoView({ block: 'nearest' });
    return persistOrReload(DB.putPhotos(changed));
  }

  function movePhoto(from, to) { return reorderTo(from, to); }

  function deleteWithConfirm(id) {
    var p = byId(id);
    if (!p) return Promise.resolve(false);
    var idx = state.photos.indexOf(p);
    return confirmDialog({
      title: 'Hapus foto ' + (idx + 1) + '?',
      paragraphs: ['Foto "' + p.fileName + '" akan dihapus dari proyek. Tindakan ini tidak bisa dibatalkan.'],
      yes: 'Hapus', danger: true
    }).then(function (ok) {
      if (!ok) return false;
      state.photos = state.photos.filter(function (x) { return x.id !== id; });
      var changed = renumber(state.photos);
      dropThumb(id);
      renderManage();
      refreshAll();
      return persistOrReload(DB.deletePhoto(id, changed)).then(function () {
        toast('Foto dihapus.');
        return true;
      });
    });
  }

  function sortByTime() {
    if (state.photos.length < 2) return;
    confirmDialog({
      title: 'Urutkan berdasarkan waktu?',
      paragraphs: ['Urutan foto akan diganti menjadi dari waktu paling awal ke paling akhir. Foto tanpa timestamp ditaruh di akhir.'],
      yes: 'Urutkan'
    }).then(function (ok) {
      if (!ok) return;
      var indexed = state.photos.map(function (p, i) { return { p: p, i: i }; });
      indexed.sort(function (a, b) {
        var ta = a.p.timestamp, tb = b.p.timestamp;
        if (ta == null && tb == null) return a.i - b.i;
        if (ta == null) return 1;
        if (tb == null) return -1;
        return ta - tb || a.i - b.i;
      });
      state.photos = indexed.map(function (x) { return x.p; });
      var changed = renumber(state.photos);
      renderManage();
      return persistOrReload(DB.putPhotos(changed)).then(function () { toast('Foto diurutkan berdasarkan waktu.', 'ok'); });
    });
  }

  function clearAll() {
    var n = state.photos.length;
    if (!n) return;
    confirmDialog({
      title: 'Hapus semua foto?',
      paragraphs: [
        n + ' foto akan dihapus dari proyek aktif. Tindakan ini tidak bisa dibatalkan.',
        'Simpan backup lebih dulu bila Anda mungkin membutuhkannya lagi.'
      ],
      yes: 'Hapus semua', danger: true
    }).then(function (ok) {
      if (!ok) return;
      return DB.clearPhotos().then(function () {
        dropAllThumbs();
        state.photos = [];
        $('#upload-result').hidden = true;
        refreshAll();
        toast('Semua foto dihapus.');
      }).catch(function (e) { showError('Gagal menghapus.', e); });
    });
  }

  /* Seret-lepas foto ke kotak upload (desktop). */
  function initDropzone() {
    var dz = $('#dropzone');
    var depth = 0;
    function hasFiles(ev) {
      var t = ev.dataTransfer && ev.dataTransfer.types;
      return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0;
    }
    dz.addEventListener('dragenter', function (ev) { if (!hasFiles(ev)) return; ev.preventDefault(); depth++; dz.classList.add('over'); });
    dz.addEventListener('dragover', function (ev) { if (!hasFiles(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; });
    dz.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) dz.classList.remove('over'); });
    dz.addEventListener('drop', function (ev) {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      depth = 0;
      dz.classList.remove('over');
      importFiles(ev.dataTransfer.files);
    });
  }

  /* Drag & drop (perangkat dengan pointer halus, mis. desktop) */
  function initDragDrop() {
    var list = $('#photo-list');
    var dragId = null;

    function clearMarks() {
      $$('.photo-card.drop-before, .photo-card.drop-after', list).forEach(function (c) {
        c.classList.remove('drop-before', 'drop-after');
      });
    }

    list.addEventListener('dragstart', function (ev) {
      var card = ev.target.closest && ev.target.closest('.photo-card');
      if (!card) return;
      dragId = card.getAttribute('data-id');
      card.classList.add('dragging');
      ev.dataTransfer.effectAllowed = 'move';
      try { ev.dataTransfer.setData('text/plain', dragId); } catch (_) { /* abaikan */ }
    });
    list.addEventListener('dragover', function (ev) {
      if (!dragId) return;
      var card = ev.target.closest && ev.target.closest('.photo-card');
      if (!card) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
      clearMarks();
      var r = card.getBoundingClientRect();
      var before = ev.clientY < r.top + r.height / 2;
      if (card.getAttribute('data-id') !== dragId) card.classList.add(before ? 'drop-before' : 'drop-after');
    });
    list.addEventListener('drop', function (ev) {
      if (!dragId) return;
      var card = ev.target.closest && ev.target.closest('.photo-card');
      ev.preventDefault();
      if (!card) return;
      var r = card.getBoundingClientRect();
      var before = ev.clientY < r.top + r.height / 2;
      var from = state.photos.findIndex(function (p) { return p.id === dragId; });
      var targetIdx = state.photos.findIndex(function (p) { return p.id === card.getAttribute('data-id'); });
      clearMarks();
      if (from < 0 || targetIdx < 0) return;
      var to = before ? targetIdx : targetIdx + 1;
      if (from < to) to--;
      dragId = null;
      reorderTo(from, to);
    });
    list.addEventListener('dragend', function () {
      dragId = null;
      clearMarks();
      $$('.photo-card.dragging', list).forEach(function (c) { c.classList.remove('dragging'); });
    });
  }

  /* ================= Dialog edit ================= */

  var edit = { id: null, url: null, initialTs: '', restoreAuto: false };

  function revokeEditUrl() {
    if (edit.url) { URL.revokeObjectURL(edit.url); edit.url = null; }
  }

  function fillEdit(p, idx) {
    var n = state.photos.length;
    $('#edit-title').textContent = 'Foto ' + (idx + 1) + ' dari ' + n;
    revokeEditUrl();
    edit.url = URL.createObjectURL(p.imageBlob);
    $('#edit-img').src = edit.url;
    $('#edit-file').textContent = p.fileName + ' · ' + p.width + '×' + p.height + ' px · ' + formatBytes(p.imageBlob.size);
    $('#edit-ts').value = Photo.toInputValue(p.timestamp);
    // Baca balik: browser menormalkan nilai (mis. membuang detik ":00"), sehingga
    // pembanding harus berasal dari nilai yang sudah dinormalkan itu.
    edit.initialTs = $('#edit-ts').value;
    edit.restoreAuto = false;
    var src = srcInfo(p);
    var badge = $('#edit-src');
    badge.className = 'badge ' + src.cls;
    badge.textContent = src.label;
    $('#edit-src-note').textContent = src.tip;
    $('#edit-cap-on').checked = p.captionEnabled === true;
    $('#edit-cap').value = typeof p.caption === 'string' ? p.caption : '';
    syncCaptionField(false);
    $('#edit-restore-auto').hidden = p.timestampSource !== 'MANUAL';
    var pos = $('#edit-pos');
    pos.max = String(n);
    pos.value = String(idx + 1);
  }

  /* Checkbox mencentang -> field keterangan tampil; tidak dicentang -> disembunyikan
   * (teks yang sudah diketik tetap disimpan di field agar tidak hilang bila dicentang lagi). */
  function syncCaptionField(focus) {
    var on = $('#edit-cap-on').checked;
    $('#edit-cap-field').hidden = !on;
    $('#edit-cap-count').textContent = $('#edit-cap').value.length + '/120';
    if (on && focus) $('#edit-cap').focus();
  }

  function cleanCaption(v) { return String(v || '').replace(/\s+/g, ' ').trim().slice(0, 120); }

  function openEdit(id) {
    var idx = state.photos.findIndex(function (p) { return p.id === id; });
    if (idx < 0) return;
    edit.id = id;
    fillEdit(state.photos[idx], idx);
    $('#dlg-edit').showModal();
  }

  function closeEdit() {
    var dlg = $('#dlg-edit');
    if (dlg.open) dlg.close();
  }

  function saveEdit() {
    var p = byId(edit.id);
    if (!p) { closeEdit(); return Promise.resolve(); }
    var idx = state.photos.indexOf(p);
    var val = $('#edit-ts').value;
    var tsChanged = false;

    if (edit.restoreAuto && Photo.fromInputValue(val) === p.autoTimestamp) {
      p.timestamp = p.autoTimestamp;
      p.timestampSource = p.autoSource || 'NONE';
      tsChanged = true;
    } else if (val !== edit.initialTs) {
      var ms = Photo.fromInputValue(val);
      if (val && ms == null) { toast('Format timestamp tidak valid.', 'error'); return Promise.resolve(); }
      p.timestamp = ms;
      p.timestampSource = ms == null ? 'NONE' : 'MANUAL';
      tsChanged = true;
    }

    var n = state.photos.length;
    var posRaw = parseInt($('#edit-pos').value, 10);
    var toIdx = clamp(isFinite(posRaw) ? posRaw : idx + 1, 1, n) - 1;

    var capOn = $('#edit-cap-on').checked;
    var capText = cleanCaption($('#edit-cap').value);
    var capChanged = capOn !== (p.captionEnabled === true) || capText !== (typeof p.caption === 'string' ? p.caption : '');
    if (capChanged) { p.captionEnabled = capOn; p.caption = capText; }

    var save = (tsChanged || capChanged) ? DB.putPhoto(p) : Promise.resolve();
    return persistOrReload(save).then(function () {
      closeEdit();
      if (toIdx !== idx) return reorderTo(idx, toIdx);
      renderManage();
    });
  }

  function initEditDialog() {
    var dlg = $('#dlg-edit');
    $('#edit-form').addEventListener('submit', function (ev) { ev.preventDefault(); saveEdit(); });
    $('#edit-close').addEventListener('click', closeEdit);
    $('#edit-cancel').addEventListener('click', closeEdit);
    dlg.addEventListener('close', function () {
      revokeEditUrl();
      $('#edit-img').removeAttribute('src');
      edit.id = null;
    });
    $('#edit-ts').addEventListener('input', function () { edit.restoreAuto = false; });
    $('#edit-cap-on').addEventListener('change', function () { syncCaptionField(true); });
    $('#edit-cap').addEventListener('input', function () { $('#edit-cap-count').textContent = this.value.length + '/120'; });
    $('#edit-restore-auto').addEventListener('click', function () {
      var p = byId(edit.id);
      if (!p) return;
      $('#edit-ts').value = Photo.toInputValue(p.autoTimestamp);
      edit.restoreAuto = true;
      toast('Timestamp dikembalikan ke hasil deteksi awal. Tekan Simpan untuk menerapkan.');
    });
    $('#edit-delete').addEventListener('click', function () {
      var id = edit.id;
      closeEdit();
      if (id) deleteWithConfirm(id);
    });
    $('#edit-replace').addEventListener('click', function () { $('#edit-replace-input').click(); });
    $('#edit-replace-input').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (!f) return;
      var p = byId(edit.id);
      if (!p) return;
      var btn = $('#edit-replace');
      btn.disabled = true;
      $('.lbl', btn).textContent = 'Memproses…';
      var keepTs = $('#edit-ts').value;
      var tsDirty = keepTs !== edit.initialTs;
      var keepCapOn = $('#edit-cap-on').checked, keepCap = $('#edit-cap').value;
      Photo.processFile(f).then(function (data) {
        var old = {
          imageBlob: p.imageBlob, thumbBlob: p.thumbBlob, width: p.width, height: p.height, mime: p.mime,
          fileName: p.fileName, signature: p.signature, fileLastModified: p.fileLastModified,
          autoTimestamp: p.autoTimestamp, autoSource: p.autoSource, timestamp: p.timestamp, timestampSource: p.timestampSource
        };
        p.imageBlob = data.imageBlob; p.thumbBlob = data.thumbBlob; p.width = data.width; p.height = data.height;
        p.mime = data.mime; p.fileName = data.fileName; p.signature = data.signature; p.fileLastModified = data.fileLastModified;
        p.autoTimestamp = data.autoTimestamp; p.autoSource = data.autoSource;
        // Timestamp hasil edit manual tidak diubah otomatis.
        if (p.timestampSource !== 'MANUAL') { p.timestamp = data.timestamp; p.timestampSource = data.timestampSource; }
        return DB.putPhoto(p).then(function () {
          dropThumb(p.id);
          var idx = state.photos.indexOf(p);
          fillEdit(p, idx);
          if (tsDirty) { $('#edit-ts').value = keepTs; }
          $('#edit-cap-on').checked = keepCapOn; $('#edit-cap').value = keepCap; syncCaptionField(false);
          renderManage();
          toast('Foto diganti.', 'ok');
        }, function (e) {
          Object.assign(p, old); // simpan gagal: kembalikan data lama di memori
          throw e;
        });
      }).catch(function (e) {
        showError('Foto tidak bisa diganti.', e);
      }).then(function () {
        btn.disabled = false;
        $('.lbl', btn).textContent = 'Ganti foto';
      });
    });
  }

  /* ================= Pengaturan PDF ================= */

  var saveTimer = null;
  var settingsDirty = false;

  function readSettingsForm() {
    return PDF.normalizeSettings({
      title: $('#set-title').value,
      tagline: $('#set-tagline').value,
      perPage: $('#set-perpage').value,
      margin: $('#set-margin').value,
      border: $('#set-border').checked,
      showTimestamp: $('#set-timestamp').checked,
      showLogo: $('#set-showlogo').checked,
      logoHeight: $('#set-logoh').value,
      logoPosition: ($('input[name="logopos"]:checked') || { value: 'left' }).value
    });
  }

  /* Pengaturan untuk layout/cetak: pengaturan tersimpan + logo (rasio dan blob). */
  function layoutSettings() {
    var s = Object.assign({}, state.project.pdfSettings);
    var lg = state.project.logo;
    s.logo = lg && lg.blob && lg.width > 0 && lg.height > 0 ? { ratio: lg.width / lg.height, blob: lg.blob } : null;
    return s;
  }

  function syncLogoControls(s) {
    $('#set-showlogo').checked = s.showLogo;
    $('#set-logoh').value = String(s.logoHeight);
    $('#set-logoh-out').textContent = s.logoHeight + ' mm';
    $$('input[name="logopos"]').forEach(function (r) { r.checked = r.value === s.logoPosition; });
  }

  function refreshLogoUI() {
    var lg = state.project.logo;
    var has = !!(lg && lg.blob);
    if (state.logoUrl) { URL.revokeObjectURL(state.logoUrl); state.logoUrl = null; }
    var img = $('#logo-img');
    if (has) {
      state.logoUrl = URL.createObjectURL(lg.blob);
      img.src = state.logoUrl;
    } else {
      img.removeAttribute('src');
    }
    img.hidden = !has;
    $('#logo-placeholder').hidden = has;
    $('#btn-logo-remove').hidden = !has;
    $('#btn-logo-pick .lbl').textContent = has ? 'Ganti logo' : 'Pilih logo';
    $('#logo-opts').disabled = !has;
    $('#logo-info').textContent = has
      ? (lg.fileName || 'logo') + ' · ' + lg.width + '×' + lg.height + ' px · ' + formatBytes(lg.blob.size)
      : 'Belum ada logo. Header hanya memuat teks.';
  }

  function pickLogo(file) {
    if (!file) return Promise.resolve();
    var btn = $('#btn-logo-pick');
    btn.disabled = true;
    $('.lbl', btn).textContent = 'Memproses…';
    return Photo.processLogo(file).then(function (lg) {
      state.project.logo = lg;
      $('#set-showlogo').checked = true;
      state.project.pdfSettings = readSettingsForm();
      settingsDirty = true;
      return flushSettings().then(function () {
        refreshLogoUI();
        refreshSettingsView();
        toast('Logo ditambahkan.', 'ok');
      });
    }).catch(function (e) {
      showError('Logo tidak bisa dipakai.', e);
    }).then(function () {
      btn.disabled = false;
      refreshLogoUI();
    });
  }

  function removeLogo() {
    if (!state.project.logo) return;
    confirmDialog({
      title: 'Hapus logo?',
      paragraphs: ['Logo akan dihapus dari proyek. Header PDF hanya akan berisi teks.'],
      yes: 'Hapus', danger: true
    }).then(function (ok) {
      if (!ok) return;
      state.project.logo = null;
      settingsDirty = true;
      return flushSettings().then(function () {
        refreshLogoUI();
        refreshSettingsView();
        toast('Logo dihapus.');
      });
    });
  }

  function writeSettingsForm(s) {
    $('#set-title').value = s.title;
    $('#set-tagline').value = s.tagline;
    syncPerPageControls(s.perPage);
    $('#set-margin').value = String(s.margin);
    $('#set-margin-out').textContent = s.margin + ' mm';
    $('#set-border').checked = s.border;
    $('#set-timestamp').checked = s.showTimestamp;
    syncLogoControls(s);
    refreshLogoUI();
  }

  function syncPerPageControls(n) {
    $('#set-perpage').value = String(n);
    $('#set-perpage-out').textContent = String(n);
    $$('#perpage-chips .chip').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-n')) === n ? 'true' : 'false');
    });
  }

  function setPerPage(n) {
    var r = $('#set-perpage');
    r.value = String(clamp(n, PDF.MIN_PER_PAGE, PDF.MAX_PER_PAGE));
    r.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function pct(v) { return (Math.round(v * 1000) / 1000) + '%'; }

  /* Gambar kecil susunan halaman A4 sesuai layout yang benar-benar akan dicetak. */
  function renderMini(L, showTs) {
    var box = $('#layout-mini');
    box.textContent = '';
    var W = PDF.PAPER_W, H = 296;
    function bar(cls, x, y, w, h) {
      var d = h_('div', { class: cls });
      d.style.left = pct(x / W * 100); d.style.top = pct(y / H * 100);
      d.style.width = pct(w / W * 100); d.style.height = pct(h / H * 100);
      box.appendChild(d);
      return d;
    }
    var s = L.settings;
    var hx = L.m, hw = W - 2 * L.m, hy = L.m;
    var lb = L.logoBox;
    if (lb) {
      var lx = L.logoPos === 'left' ? L.m : (L.logoPos === 'right' ? W - L.m - lb.w : (W - lb.w) / 2);
      bar('mini-logo', lx, hy, lb.w, lb.h);
      if (L.logoPos === 'center') hy += lb.h + 1.5;
    }
    var tw = lb && L.logoPos !== 'center' ? hw - 2 * lb.w - 4 : hw;
    if (s.title) { bar('mini-bar title', W / 2 - tw * 0.3, hy + 0.8, tw * 0.6, 3.2); hy += 7; }
    if (s.tagline) { bar('mini-bar', W / 2 - tw * 0.22, hy + 0.5, tw * 0.44, 2.2); }
    var fit = PDF.fitInBox(L.refRatio, L.boxW, L.boxH);
    var portrait = L.refRatio < 1;
    for (var i = 0; i < L.perPage; i++) {
      var r = Math.floor(i / L.cols), c = i % L.cols;
      var inRow = Math.min(L.cols, L.perPage - r * L.cols);
      var rowW = inRow * L.cellW + (inRow - 1) * L.gap;
      var x0 = L.m + (L.innerW - rowW) / 2 + c * (L.cellW + L.gap);
      var y0 = L.gridTop + r * (L.cellH + L.gap);
      var ph = bar('mini-photo' + (portrait ? ' p' : ''), x0 + (L.cellW - fit.w) / 2, y0 + L.bw + (L.boxH - fit.h) / 2, fit.w, fit.h);
      if (!showTs) ph.style.border = 'none';
      if (showTs && L.cap.h) bar('mini-cap', x0 + L.cellW * 0.15, y0 + L.cellH - L.cap.h + 0.4, L.cellW * 0.7, Math.max(0.9, L.cap.h * 0.45));
    }
  }

  function refreshLayoutInfo() {
    var s = state.project.pdfSettings;
    var n = state.photos.length;
    var L = PDF.chooseLayout(layoutSettings(), state.photos);
    renderMini(L, s.showTimestamp);
    var fit = PDF.fitInBox(L.refRatio, L.boxW, L.boxH);
    $('#layout-desc').textContent = 'Susunan otomatis: ' + L.cols + ' kolom × ' + L.rows + ' baris. Ukuran foto ±' +
      Math.round(fit.w) + '×' + Math.round(fit.h) + ' mm.';
    var notes = [];
    if (s.showTimestamp && L.cap.lines === 2) notes.push('Keterangan waktu dibuat 2 baris agar muat.');
    if (Math.min(fit.w, fit.h) < 25) notes.push('Foto cukup kecil; periksa keterbacaan di pratinjau cetak.');
    if (n && n < s.perPage) notes.push('Foto hanya ' + n + ', kurang dari ' + s.perPage + ' per halaman; ukuran foto tetap mengikuti susunan ini.');
    $('#layout-note').textContent = notes.join(' ');
  }

  function refreshSettingsView() {
    var s = state.project.pdfSettings;
    var n = state.photos.length;
    $('#set-now').textContent = Photo.formatTimestamp(Date.now());
    $('#set-estimate').textContent = n
      ? n + ' foto menjadi ' + PDF.estimatePages(n, s.perPage) + ' halaman'
      : 'belum ada foto';
    refreshLayoutInfo();
  }

  function onSettingsInput() {
    var s = readSettingsForm();
    state.project.pdfSettings = s;
    $('#set-margin-out').textContent = s.margin + ' mm';
    $('#set-logoh-out').textContent = s.logoHeight + ' mm';
    syncPerPageControls(s.perPage);
    settingsDirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSettings, 400);
    refreshSettingsView();
    $('#dash-summary').textContent = state.photos.length
      ? 'Akan menjadi ' + PDF.estimatePages(state.photos.length, s.perPage) + ' halaman A4 (' + s.perPage + ' foto per halaman).'
      : $('#dash-summary').textContent;
  }

  function flushSettings() {
    clearTimeout(saveTimer);
    if (!settingsDirty) return Promise.resolve();
    settingsDirty = false;
    state.project.projectName = state.project.pdfSettings.title || 'Proyek Aktif';
    state.project.updatedAt = Date.now();
    return DB.saveProject(state.project).catch(function (e) {
      settingsDirty = true;
      showError('Pengaturan gagal disimpan.', e);
    });
  }

  /* ================= Generate & cetak ================= */

  function generate() {
    if (!state.photos.length) { toast('Belum ada foto untuk dibuat PDF.', 'error'); return Promise.resolve(); }
    return flushSettings().then(function () {
      var s = state.project.pdfSettings;
      var missing = state.photos.filter(function (p) { return p.timestamp == null; }).length;
      var proceed = (s.showTimestamp && missing)
        ? confirmDialog({
            title: 'Ada foto tanpa timestamp',
            paragraphs: [missing + ' foto belum memiliki timestamp, sehingga keterangan waktunya akan kosong di PDF.', 'Lanjutkan membuat PDF?'],
            yes: 'Lanjutkan'
          })
        : Promise.resolve(true);
      return proceed.then(function (ok) {
        if (!ok) return;
        state.autoPrint = true;
        if (currentRoute() === 'print') route();
        else location.hash = '#/print';
      });
    });
  }

  function pdfTitle() {
    var t = (state.project.pdfSettings.title || 'Dokumentasi Pengiriman').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Dokumentasi Pengiriman';
    var d = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    return t + ' ' + d;
  }

  function fitPreview() {
    var root = $('#print-root');
    var avail = document.documentElement.clientWidth - 16;
    var pageW = PDF.PAPER_W * 96 / 25.4;
    var z = Math.min(1, avail / pageW);
    root.style.zoom = z < 1 ? z.toFixed(4) : '';
  }

  function teardownPrint() {
    var root = $('#print-root');
    root.textContent = '';
    if (state.printImages) { state.printImages.revoke(); state.printImages = null; }
    $('#print-busy').hidden = true;
    $('#print-info').textContent = '';
    $('#btn-print-now').disabled = true;
    document.title = originalTitle;
  }

  function doPrint() {
    try {
      window.print();
    } catch (e) {
      showError('Browser gagal membuka pratinjau cetak. Coba tombol "Cetak / Simpan PDF".', e);
    }
  }

  function showPrint() {
    var token = ++printToken;
    var settings = layoutSettings();
    var generatedAt = Date.now();
    var photos = state.photos.slice();
    var auto = state.autoPrint;
    state.autoPrint = false;

    teardownPrint();
    $('#print-info').textContent = '';
    $('#btn-print-now').disabled = true;
    $('#print-busy').hidden = false;
    $('#print-status').textContent = 'Menyiapkan halaman…';
    setBar('#print-bar', 0, photos.length);

    PDF.prepareImages(photos, settings, function (done, total) {
      if (token !== printToken) return;
      $('#print-status').textContent = 'Menyiapkan foto ' + done + ' dari ' + total + '…';
      setBar('#print-bar', done, total);
    }).then(function (images) {
      if (token !== printToken) { images.revoke(); return; }
      state.printImages = images;
      var info = PDF.render($('#print-root'), photos, settings, images, generatedAt);
      return PDF.settle($('#print-root')).then(function (decodeFailed) {
        if (token !== printToken) return;
        var failed = images.failed + decodeFailed;
        $('#print-info').textContent = info.pages + ' halaman · A4 Portrait';
        if (info.clipped) toast(info.clipped + ' keterangan terlalu panjang untuk ukuran kotak dan dipotong dengan "…". Kurangi foto per halaman atau persingkat teksnya.', 'error');
        $('#btn-print-now').disabled = false;
        document.title = pdfTitle();
        fitPreview();
        window.scrollTo(0, 0);
        if (failed) toast(failed + ' foto gagal dimuat dan diganti kotak kosong. Periksa foto tersebut di Kelola Foto.', 'error');
        if (auto) setTimeout(function () { if (token === printToken) doPrint(); }, 350);
      });
    }).catch(function (e) {
      showError('Gagal menyiapkan halaman cetak.', e);
    }).then(function () {
      if (token === printToken) $('#print-busy').hidden = true;
    });
  }

  /* ================= Backup & Restore ================= */

  function refreshBackupView() {
    var total = state.photos.reduce(function (a, p) { return a + (p.imageBlob ? p.imageBlob.size : 0); }, 0);
    $('#backup-size').textContent = state.photos.length
      ? state.photos.length + ' foto, ±' + formatBytes(total) + ' data foto.'
      : 'Belum ada foto untuk dibackup.';
    $('#btn-backup-zip').disabled = $('#btn-backup-json').disabled = state.photos.length === 0;
  }

  function backupBusy(on, label) {
    state.busy = on;
    ['#btn-backup-zip', '#btn-backup-json', '#btn-restore'].forEach(function (id) { $(id).disabled = on; });
    $('#backup-progress').hidden = !on;
    if (on) { setBar('#backup-bar', 0, 1); $('#backup-status').textContent = label || ''; }
    else refreshBackupView();
  }

  function runBackup(kind) {
    if (state.busy || !state.photos.length) return;
    backupBusy(true, 'Menyiapkan backup…');
    var progress = function (d, t) {
      setBar('#backup-bar', d, t);
      $('#backup-status').textContent = 'Memproses foto ' + d + ' dari ' + t + '…';
    };
    flushSettings().then(function () {
      var fn = kind === 'zip' ? Backup.exportZip : Backup.exportJson;
      return fn(state.project, state.photos, progress);
    }).then(function (out) {
      Backup.download(out.blob, out.filename);
      toast('Backup dibuat: ' + out.filename + ' (' + formatBytes(out.blob.size) + ')', 'ok', 6000);
    }).catch(function (e) {
      showError('Backup gagal dibuat.', e);
    }).then(function () { backupBusy(false); });
  }

  function runRestore(file) {
    if (state.busy || !file) return;
    backupBusy(true, 'Memeriksa file backup…');
    var staged = null;
    Backup.parse(file, function (d, t) {
      setBar('#backup-bar', d, t);
      $('#backup-status').textContent = 'Memeriksa foto ' + d + ' dari ' + t + '…';
    }).then(function (s) {
      staged = s;
      $('#backup-progress').hidden = true;
      var paras = [
        'File ' + s.source + ' berisi ' + s.photos.length + ' foto yang valid' + (s.totalInFile !== s.photos.length ? ' dari ' + s.totalInFile + '.' : '.'),
        'Judul: "' + (s.project.pdfSettings.title || '—') + '". Urutan, timestamp, dan pengaturan PDF akan dipulihkan.'
      ];
      if (s.skipped.length) {
        paras.push(s.skipped.length + ' foto dilewati: ' + s.skipped.slice(0, 3).map(function (x) { return x.name + ' (' + x.reason + ')'; }).join('; ') + (s.skipped.length > 3 ? '; …' : ''));
      }
      if (s.logo) paras.push('Logo perusahaan juga akan dipulihkan.');
      if (s.logoSkipped) paras.push('Logo dilewati: ' + s.logoSkipped);
      if (state.photos.length) paras.push('Proyek aktif saat ini (' + state.photos.length + ' foto) akan DIGANTI sepenuhnya.');
      return confirmDialog({ title: 'Pulihkan dari backup?', paragraphs: paras, yes: 'Pulihkan', danger: state.photos.length > 0 });
    }).then(function (ok) {
      if (!ok) { toast('Restore dibatalkan. Data tidak diubah.'); return; }
      var now = Date.now();
      var project = {
        id: DB.ACTIVE_ID,
        projectName: staged.project.projectName,
        createdAt: staged.project.createdAt,
        updatedAt: now,
        pdfSettings: staged.project.pdfSettings,
        logo: staged.logo || null
      };
      var records = staged.photos.map(function (p, i) {
        return Object.assign({}, p, { id: DB.uid(), projectId: DB.ACTIVE_ID, currentOrder: i, createdAt: p.createdAt || now });
      });
      return DB.replaceAll(project, records).then(function () {
        dropAllThumbs();
        state.project = project;
        state.photos = records;
        settingsDirty = false;
        writeSettingsForm(state.project.pdfSettings);
        $('#upload-result').hidden = true;
        toast('Restore berhasil: ' + records.length + ' foto dipulihkan.', 'ok', 6000);
      });
    }).catch(function (e) {
      showError('Restore gagal.', e);
    }).then(function () {
      backupBusy(false);
      refreshAll();
    });
  }

  /* ================= Inisialisasi ================= */

  function bindEvents() {
    $('#btn-back').addEventListener('click', goBack);
    $('#btn-print-back').addEventListener('click', goBack);
    $('#btn-print-now').addEventListener('click', doPrint);
    ['#btn-generate', '#btn-generate-2', '#btn-generate-3'].forEach(function (id) {
      $(id).addEventListener('click', generate);
    });

    // Upload
    var input = $('#file-input');
    $('#btn-pick').addEventListener('click', function () { if (!state.busy) input.click(); });
    input.addEventListener('change', function () {
      var files = Array.prototype.slice.call(input.files || []);
      input.value = '';
      importFiles(files);
    });
    $('#btn-to-manage').addEventListener('click', function (ev) {
      if (state.busy) ev.preventDefault();
    });
    $('#btn-add-more').addEventListener('click', function () { location.hash = '#/upload'; });
    initDropzone();

    // Kelola
    $('#btn-sort-time').addEventListener('click', sortByTime);
    $('#btn-clear-all').addEventListener('click', clearAll);
    initDragDrop();
    initEditDialog();

    // Pengaturan
    $('#perpage-dec').addEventListener('click', function () { setPerPage(Number($('#set-perpage').value) - 1); });
    $('#perpage-inc').addEventListener('click', function () { setPerPage(Number($('#set-perpage').value) + 1); });
    $('#perpage-chips').addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('button[data-n]');
      if (b) setPerPage(Number(b.getAttribute('data-n')));
    });
    $('#btn-logo-pick').addEventListener('click', function () { $('#logo-input').click(); });
    $('#btn-logo-remove').addEventListener('click', removeLogo);
    $('#logo-input').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      pickLogo(f);
    });
    $('#settings-form').addEventListener('input', onSettingsInput);
    $('#settings-form').addEventListener('change', onSettingsInput);

    // Backup
    $('#btn-backup-zip').addEventListener('click', function () { runBackup('zip'); });
    $('#btn-backup-json').addEventListener('click', function () { runBackup('json'); });
    $('#btn-restore').addEventListener('click', function () { if (!state.busy) $('#restore-input').click(); });
    $('#restore-input').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      runRestore(f);
    });

    window.addEventListener('hashchange', route);
    window.addEventListener('resize', function () { if (shown === 'print') fitPreview(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flushSettings();
    });
    window.addEventListener('pagehide', function () { flushSettings(); });

    window.addEventListener('unhandledrejection', function (ev) {
      if (global.console) console.error(ev.reason);
      toast('Terjadi kesalahan tak terduga. ' + ((ev.reason && ev.reason.userMessage) || ''), 'error');
    });
    window.addEventListener('error', function (ev) {
      if (global.console) console.error(ev.error || ev.message);
    });

    initInstall();
    initFeedback();
  }

  /* ================= Pasang aplikasi (PWA) ================= */

  var installEvt = null;

  function isStandalone() {
    try {
      if (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: minimal-ui)').matches)) return true;
    } catch (e) { /* abaikan */ }
    return navigator.standalone === true;
  }

  function isIosSafari() {
    var ua = navigator.userAgent || '';
    var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return ios && !/CriOS|FxiOS|EdgiOS/.test(ua);
  }

  /* Dibuka di browser -> tombol tampil. Dibuka sebagai aplikasi terpasang (PWA) -> tersembunyi.
   * Bila browser tidak memberi prompt native (mis. iOS, Firefox, atau Chrome belum siap),
   * tombol menampilkan petunjuk pemasangan manual yang sesuai perangkat. */
  function refreshInstallButton() {
    $('#btn-install').hidden = isStandalone();
  }

  function installHelp() {
    var ua = navigator.userAgent || '';
    var secure = window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    var paras;
    if (!secure) {
      paras = ['Pemasangan membutuhkan alamat HTTPS. Buka aplikasi lewat alamat https:// (mis. GitHub Pages), lalu coba lagi.'];
    } else if (isIosSafari()) {
      paras = [
        '1. Ketuk tombol Bagikan (kotak dengan panah ke atas) di bilah Safari.',
        '2. Pilih "Tambahkan ke Layar Utama".',
        '3. Ketuk "Tambah". Aplikasi muncul di layar utama dan bisa dipakai tanpa internet.'
      ];
    } else if (/iPad|iPhone|iPod/.test(ua)) {
      paras = ['Di iPhone/iPad, pemasangan hanya bisa lewat Safari. Buka alamat aplikasi di Safari, lalu pilih Bagikan → Tambahkan ke Layar Utama.'];
    } else if (/Android/.test(ua)) {
      paras = [
        '1. Ketuk menu ⋮ di pojok kanan atas browser.',
        '2. Pilih "Instal aplikasi" atau "Tambahkan ke layar utama".',
        '3. Konfirmasi. Setelah itu buka aplikasi dari ikon di layar utama.',
        'Bila pilihan itu tidak ada, pastikan memakai Chrome atau browser lain yang mendukung PWA, lalu muat ulang halaman dan coba lagi.'
      ];
    } else {
      paras = [
        'Di Chrome atau Edge, klik ikon pasang di ujung kanan kolom alamat, atau buka menu → "Instal Dokumentasi Pengiriman".',
        'Firefox desktop belum mendukung pemasangan aplikasi web.'
      ];
    }
    return confirmDialog({ title: 'Cara memasang aplikasi', paragraphs: paras, yes: 'Mengerti' });
  }

  function initInstall() {
    window.addEventListener('beforeinstallprompt', function (ev) {
      ev.preventDefault();
      installEvt = ev;
      refreshInstallButton();
    });
    window.addEventListener('appinstalled', function () {
      installEvt = null;
      refreshInstallButton();
      toast('Aplikasi berhasil dipasang.', 'ok');
    });
    try {
      var mq = matchMedia('(display-mode: standalone)');
      var on = function () { refreshInstallButton(); };
      if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
    } catch (e) { /* abaikan */ }

    $('#btn-install').addEventListener('click', function () {
      if (installEvt) {
        var ev = installEvt;
        installEvt = null; // prompt hanya bisa dipakai sekali
        ev.prompt();
        ev.userChoice.then(function (r) {
          if (r && r.outcome === 'dismissed') toast('Pemasangan dibatalkan. Tombol akan muncul lagi saat browser mengizinkan.');
        }).catch(function () { /* abaikan */ }).then(refreshInstallButton);
        refreshInstallButton();
      } else {
        installHelp();
      }
    });
    refreshInstallButton();
  }

  /* ================= Getar & suara ================= */

  function initFeedback() {
    if (!global.FX) return;
    var pairs = [['vibrate', '#fx-vibrate', '#fx-vibrate-note', 'Getaran singkat saat tombol ditekan serta saat proses berhasil atau gagal.', 'Tidak didukung oleh perangkat atau browser ini (mis. iPhone).'],
                 ['sound', '#fx-sound', '#fx-sound-note', 'Efek suara pendek untuk tombol dan hasil proses. Atur volume lewat volume media.', 'Tidak didukung oleh browser ini.']];
    pairs.forEach(function (x) {
      var name = x[0], box = $(x[1]), note = $(x[2]);
      var ok = FX.supports[name];
      box.checked = ok && FX.prefs[name];
      box.disabled = !ok;
      note.textContent = ok ? x[3] : x[4];
      box.addEventListener('change', function () {
        FX.set(name, box.checked);
        if (box.checked) FX.success(); // contoh langsung
      });
    });
    // Efek tekan untuk semua kontrol interaktif
    document.addEventListener('click', function (ev) {
      var t = ev.target.closest && ev.target.closest('button, a.btn, a.menu-item, a.nav-item, .chip, .seg, .switch, .icon-btn');
      if (!t || t.disabled || t.getAttribute('aria-disabled') === 'true') return;
      FX.tap();
    }, true);
  }

  /* ================= Splash ================= */

  var splashDone = false;
  var SPLASH_MIN_MS = 800;

  function splashStep(pct, text) {
    var bar = $('#splash-bar');
    if (!bar || splashDone) return;
    bar.style.width = pct + '%';
    if (bar.parentNode) bar.parentNode.setAttribute('aria-valuenow', String(pct));
    if (text) $('#splash-status').textContent = text;
  }

  function hideSplash() {
    var el = $('#splash');
    if (!el || splashDone) return;
    splashStep(100, 'Siap');
    var wait = Math.max(250, SPLASH_MIN_MS - (window.performance ? performance.now() : 0));
    setTimeout(function () {
      splashDone = true;
      el.classList.add('leaving');
      setTimeout(function () { el.remove(); }, 450);
    }, wait);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || location.protocol.indexOf('http') !== 0) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function (e) {
        if (global.console) console.warn('Service worker gagal didaftarkan:', e);
      });
    });
  }

  function fatal(e) {
    $('#fatal-msg').textContent = (e && e.userMessage) || 'Terjadi kesalahan saat memulai aplikasi.';
    $('#fatal').hidden = false;
    splashDone = true;
    var sp = $('#splash'); if (sp) sp.remove();
    $('#fatal-retry').onclick = function () { location.reload(); };
  }

  function init() {
    hydrateIcons(document);
    splashStep(15, 'Mempersiapkan aplikasi…');
    bindEvents();
    registerServiceWorker();
    setTimeout(hideSplash, 10000); // pengaman: jangan pernah menahan layar

    return DB.open().then(function () {
      splashStep(40, 'Membuka penyimpanan…');
      return DB.getProject();
    }).then(function (p) {
      if (p) return p;
      var np = defaultProject();
      return DB.saveProject(np).then(function () { return np; });
    }).then(function (p) {
      p.pdfSettings = PDF.normalizeSettings(p.pdfSettings);
      if (!p.logo || !p.logo.blob) p.logo = null;
      state.project = p;
      splashStep(65, 'Memuat pengaturan…');
      return reloadFromDb();
    }).then(function () {
      writeSettingsForm(state.project.pdfSettings);
      splashStep(90, 'Menyiapkan tampilan…');
      DB.persist();
      route();
      hideSplash();
    }).catch(function (e) {
      fatal(e);
    });
  }

  window.__app = { state: state, route: route }; // untuk pengujian
  init();
})();
