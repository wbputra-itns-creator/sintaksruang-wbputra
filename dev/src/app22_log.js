/* =====================================================================
 * SintaksRuang — bagian 22: LOG APLIKASI (riwayat perintah + durasi)
 *
 * Mencatat setiap perintah yang dijalankan: file yang sedang dibuka,
 * tanggal, jam mulai dan selesai, durasi (HH:MM:SS dan detik), status
 * (selesai / gagal / dibatalkan / ditolak), ukuran data, pengaturan, dan
 * "jeda layar" selama perintah berjalan.
 *
 * Sumber catatan:
 *  - withBusy() (app1_core.js) memanggil ALOG.begin / ALOG.end untuk semua
 *    proses berat (buka file, OSM, VGA, axial, segmen, ekspor, laporan, …).
 *    Bila proses lain masih berjalan, ALOG.reject mencatat upaya itu sebagai
 *    "ditolak" (aplikasi tidak menjalankan dua proses berat sekaligus).
 *  - logRun() (app1_core.js) meneruskan jenis analisis + pengaturannya ke
 *    ALOG.onRun. Bila terjadi di dalam / tepat setelah proses withBusy,
 *    pengaturan ditempelkan ke baris proses itu; bila tidak, dibuat baris
 *    "perintah cepat" (durasi diambil dari settings.ms bila ada).
 *
 * Jeda layar (bukti "tidak blank out"):
 *  - Selama perintah berjalan, requestAnimationFrame mengukur selang antar-
 *    bingkai layar. Selang panjang = tampilan tidak bisa merespons (klik,
 *    zoom, tombol Batal). Bila browser mendukung PerformanceObserver
 *    'longtask', durasi tugas panjang di utas utama ikut dipakai.
 *  - Disimpan: jeda terlama (ms) dan jumlah jeda ≥ 1 detik.
 *  - Saat tab disembunyikan (pindah tab / minimize) browser memperlambat
 *    requestAnimationFrame, jadi selang di masa itu TIDAK dihitung.
 *  Rujukan: W3C Long Tasks API (https://w3c.github.io/longtasks/);
 *  ambang 50 ms = batas "long task" RAIL (Google, 2015).
 *
 * Penyimpanan: localStorage browser ('sr_execlog_v1'), maks. 2.000 baris,
 * maks. 200 sesi. Log TIDAK dikirim ke server mana pun.
 * ===================================================================== */
var ALOG = {   // var (bukan const): modul lain memeriksa "typeof ALOG" sebelum modul ini dimuat
  KEY: 'sr_execlog_v1',
  MAX: 2000, MAX_SESS: 200,
  entries: [], sessions: [], sid: '', cur: null, nextId: 1, lastClosed: null,
  raf: 0, lastFrame: 0, hiddenSince: 0, obs: null, saveTimer: 0,
  filter: { range: 'session', kind: 'all' },

  /* ---------- simpan / muat ---------- */
  load() {
    try {
      const d = JSON.parse(localStorage.getItem(this.KEY) || 'null');
      if (d && Array.isArray(d.entries)) this.entries = d.entries.filter(e => e && e.start);
      if (d && Array.isArray(d.sessions)) this.sessions = d.sessions.filter(s => s && s.id);
    } catch (e) { this.entries = []; this.sessions = []; }
  },
  save() {
    if (this.entries.length > this.MAX) this.entries.splice(0, this.entries.length - this.MAX);
    const used = new Set(this.entries.map(e => e.sid)); used.add(this.sid);
    this.sessions = this.sessions.filter(s => used.has(s.id)).slice(-this.MAX_SESS);
    try { localStorage.setItem(this.KEY, JSON.stringify({ v: 1, sessions: this.sessions, entries: this.entries })); }
    catch (e) {
      // penyimpanan penuh: buang separuh baris tertua lalu coba lagi
      this.entries.splice(0, Math.ceil(this.entries.length / 2));
      try { localStorage.setItem(this.KEY, JSON.stringify({ v: 1, sessions: this.sessions, entries: this.entries })); } catch (e2) { /* abaikan */ }
    }
  },
  saveSoon() { clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => this.save(), 300); },

  /* ---------- info perangkat (sekali per sesi) ---------- */
  device() {
    const ua = navigator.userAgent || '';
    let browser = 'lainnya';
    // urutan penting: UA Edge dan Opera juga memuat "Chrome/…", jadi nama yang lebih khusus dicari lebih dulu
    const m = ['Edg', 'OPR', 'Firefox', 'Chrome', 'Version'].map(k => ua.match(new RegExp('(' + k + ')\\/(\\d+)'))).find(Boolean);
    if (m) browser = ({ Edg: 'Edge', OPR: 'Opera', Firefox: 'Firefox', Chrome: 'Chrome', Version: /Safari/.test(ua) ? 'Safari' : 'Browser' })[m[1]] + ' ' + m[2];
    const os = /Windows NT 10/.test(ua) ? 'Windows 10/11' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? (/iPhone|iPad/.test(ua) ? 'iOS' : 'macOS') : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'lainnya';
    return {
      app: APP_VERSION, build: APP_BUILD, browser, os,
      cpu: navigator.hardwareConcurrency || null,                  // jumlah utas CPU logis
      workers: typeof Pool !== 'undefined' ? Pool.size : null,     // Web Worker yang dipakai aplikasi
      ram: navigator.deviceMemory || null,                         // GB, perkiraan kasar (Chrome/Edge saja, dibulatkan ke bawah, maks. 8)
      screen: (screen.width || 0) + '×' + (screen.height || 0) + (window.devicePixelRatio && window.devicePixelRatio !== 1 ? ' @' + (+window.devicePixelRatio.toFixed(2)) + 'x' : ''),
      shared: typeof CAN_SHARE !== 'undefined' ? !!CAN_SHARE : false,
      lang: typeof LANG !== 'undefined' ? LANG : 'id',
      ua
    };
  },
  init() {
    this.load();
    const now = new Date();
    this.sid = 's' + now.getTime().toString(36);
    this.sessions.push(Object.assign({ id: this.sid, start: now.toISOString() }, this.device()));
    this.save();
    // pantau jeda panjang di utas utama (bila didukung browser)
    try {
      if (typeof PerformanceObserver !== 'undefined' && (PerformanceObserver.supportedEntryTypes || []).includes('longtask')) {
        this.obs = new PerformanceObserver(list => { if (!this.cur || document.hidden) return; for (const e of list.getEntries()) this.freeze(e.duration); });
        this.obs.observe({ type: 'longtask', buffered: false });
      }
    } catch (e) { this.obs = null; }
    document.addEventListener('visibilitychange', () => {
      if (!this.cur) return;
      if (document.hidden) { this.hiddenSince = performance.now(); this.cur.hidden = true; }
      else this.lastFrame = performance.now();   // selang selama tersembunyi tidak dihitung
    });
  },
  session() { return this.sessions.find(s => s.id === this.sid) || this.device(); },

  /* ---------- pengukur jeda layar ---------- */
  freeze(ms) {
    const c = this.cur; if (!c || !(ms > 0)) return;
    if (ms > c.freezeMax) c.freezeMax = ms;
    if (ms >= 1000) c.freeze1s++;
  },
  frameLoop() {
    const now = performance.now();
    if (!document.hidden && this.lastFrame) this.freeze(now - this.lastFrame);
    this.lastFrame = now;
    if (this.cur) this.raf = requestAnimationFrame(() => this.frameLoop());
  },

  /* ---------- ukuran data saat ini ---------- */
  planLines() { let n = 0; for (const L of S.layers || []) n += (L.segs ? L.segs.length : 0) / 4; return Math.round(n); },
  sizeText(e) {
    const st = e.settings || {}, P = [];
    const k = e.kind || '';
    if (st.cells) P.push(fmtInt(st.cells) + ' ' + tr('sel'));
    if (k === 'axial' && st.lines) P.push(fmtInt(st.lines) + ' ' + tr('garis axial'));
    if ((k === 'seg' || k === 'segStep') && st.N) P.push(fmtInt(st.N) + ' ' + tr('segmen'));
    if ((k === 'netcheck' || k === 'netfix') && (st.N || (st.before && st.before.N))) P.push(fmtInt(st.N || st.before.N) + ' ' + tr('garis'));
    if (k === 'import' && st.lines) P.push(fmtInt(st.lines) + ' ' + tr('garis') + (st.layers ? ', ' + st.layers + ' layer' : ''));
    if (k === 'osm' && st.width) P.push(fmtInt(st.width) + ' × ' + fmtInt(st.width) + ' m');
    if (k === 'jgraph' && st.k) P.push(fmtInt(st.k) + ' ' + tr('ruang'));
    if (k === 'agents' && st.steps) P.push(fmtInt(st.steps) + ' ' + tr('langkah'));
    if ((k === 'vgaStep' || k === 'segStep') && st.origins) P.push(fmtInt(st.origins) + ' ' + tr('titik asal'));
    if (k === 'iso' && st.area) P.push(tr('luas') + ' ' + fmt(st.area));
    return P.join(', ');
  },

  /* ---------- pencatatan ---------- */
  base(cmd) {
    this.nextId = Math.max(this.nextId || 1, this.entries.reduce((a, x) => Math.max(a, x.id || 0), 0) + 1, this.cur ? (this.cur.id || 0) + 1 : 1);
    return { id: this.nextId++, sid: this.sid, cmd, kind: '', file: S.fileName || '',
      start: new Date().toISOString(), end: null, ms: null, status: 'run', err: '', settings: null, planLines: this.planLines(),
      freezeMax: 0, freeze1s: 0, ver: APP_VERSION };
  },
  begin(title) {
    const e = this.base(title);
    e._t0 = performance.now();
    this.cur = e; this.lastFrame = 0;
    cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.frameLoop());
    return e;
  },
  end(e, status, err) {
    if (!e) return;
    e.ms = Math.max(0, performance.now() - e._t0);
    e.end = new Date().toISOString();
    e.status = status;
    if (err) e.err = String(friendlyError(err)).slice(0, 300);
    if (this.lastFrame && !document.hidden) this.freeze(performance.now() - this.lastFrame);
    e.freezeMax = Math.round(e.freezeMax); delete e._t0;
    if (!e.planLines) e.planLines = this.planLines();
    if (!e.file) e.file = S.fileName || '';
    this.cur = null; cancelAnimationFrame(this.raf);
    this.entries.push(e);
    this.lastClosed = { e, at: performance.now() };
    this.saveSoon(); this.refresh();
  },
  /* proses lain masih berjalan → perintah tidak dijalankan */
  reject(title) {
    const e = this.base(title);
    e.status = 'rejected'; e.ms = null; e.end = e.start;   // tidak dijalankan → durasi kosong
    e.err = this.cur ? tr('sedang berjalan: ') + tr(this.cur.cmd) : '';
    this.entries.push(e); this.saveSoon(); this.refresh();
  },
  /* dari logRun(): tempel pengaturan ke proses yang sedang/baru berjalan, atau buat baris perintah cepat */
  onRun(type, settings) {
    const st = Object.assign({}, settings || {});
    // proses withBusy yang sedang berjalan, atau yang selesai < 3 detik lalu (mis. logRun('vga') dipanggil sesudah withBusy)
    const lc = this.lastClosed;
    const fresh = lc && lc.e.status === 'ok' && performance.now() - lc.at < 3000 && (!lc.e.kind || lc.e.kind === 'import') ? lc.e : null;
    const host = this.cur || fresh;
    if (host && (!host.kind || host.kind === 'import')) {
      // satu proses bisa memanggil logRun lebih dari sekali (mis. unduh OSM = impor + osm): jenis terakhir yang utama, sisanya disimpan di 'also'
      if (host.kind) { host.also = host.also || {}; host.also[host.kind] = host.settings; }
      host.kind = type; host.settings = st;
      if (host === fresh) { this.saveSoon(); this.refresh(); }
      return;
    }
    const e = this.base(this.kindName(type));
    e.kind = type; e.settings = st; e.status = 'ok';
    if (isFinite(st.ms)) { e.ms = +st.ms; e.start = new Date(Date.now() - e.ms).toISOString(); }
    e.end = new Date().toISOString();
    this.entries.push(e); this.saveSoon(); this.refresh();
  },
  /* lama setiap tahap (ms) dari pencatat durasi (Trace, app1_core.js) → ditempel ke baris yang baru selesai; ikut di ekspor JSON */
  stages(st) {
    const e = this.entries[this.entries.length - 1]; if (!e || !e.end || Date.now() - Date.parse(e.end) > 5000) return;
    e.stages = {}; for (const k in st) e.stages[k] = st[k] === null || st[k] === undefined ? null : +st[k].toFixed(3);
    this.saveSoon();
  },
  /* perintah cepat yang tidak memakai logRun (mis. isovist titik) */
  instant(type, ms, settings) { this.onRun(type, Object.assign({}, settings || {}, { ms: Math.round(ms * 10) / 10 })); },

  kindName(k) {
    return ({ import: 'Impor file', osm: 'Mengunduh data OpenStreetMap', vga: 'Menjalankan VGA', vgaStep: 'Step depth VGA', iso: 'Isovist titik',
      isoPath: 'Isovist sepanjang jalur', axial: 'Analisis axial', seg: 'Analisis segmen', segStep: 'Step depth segmen', agents: 'Simulasi agen',
      jgraph: 'J-graph', variant: 'Simpan varian denah', netcheck: 'Periksa jaringan', netfix: 'Rapikan jaringan', path: 'Gambar garis sirkulasi', bench: 'Benchmark durasi analisis' })[k] || k || '–';
  },
  statusText(s) { return tr(({ ok: 'selesai', error: 'gagal', cancel: 'dibatalkan', rejected: 'ditolak', run: 'berjalan' })[s] || s); },

  /* ---------- format waktu ---------- */
  hms(ms) {
    if (ms === null || ms === undefined || !isFinite(ms)) return '–';
    const t = Math.round(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    const p = v => String(v).padStart(2, '0');
    return p(h) + ':' + p(m) + ':' + p(s);
  },
  secs(ms) { return ms === null || ms === undefined || !isFinite(ms) ? '' : (ms / 1000).toFixed(3); },
  localParts(iso) {
    const d = new Date(iso), p = v => String(v).padStart(2, '0');
    return { date: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), time: p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) };
  },
  dateShow(iso) { return new Date(iso).toLocaleDateString(LOC(), { day: '2-digit', month: '2-digit', year: 'numeric' }); },

  /* ---------- pilihan baris ---------- */
  rows() {
    const f = this.filter;
    let R = this.entries;
    if (f.range === 'session') R = R.filter(e => e.sid === this.sid);
    else if (f.range === 'today') { const d = this.localParts(new Date().toISOString()).date; R = R.filter(e => this.localParts(e.start).date === d); }
    if (f.kind === 'analysis') R = R.filter(e => /^(vga|vgaStep|iso|isoPath|axial|seg|segStep|agents|jgraph|netcheck|netfix|bench)$/.test(e.kind));
    else if (f.kind === 'file') R = R.filter(e => /^(import|osm)$/.test(e.kind) || /^(Membuka|Memuat|Menyimpan|Mengunduh)/.test(e.cmd));
    else if (f.kind === 'export') R = R.filter(e => /^(Membuat|Menyiapkan|Menyusun)/.test(e.cmd));
    else if (f.kind === 'problem') R = R.filter(e => e.status !== 'ok');
    return R;
  },
  summary(R) {
    const done = R.filter(e => e.status === 'ok' && isFinite(e.ms));
    const tot = done.reduce((a, e) => a + e.ms, 0);
    const longest = done.reduce((a, e) => (!a || e.ms > a.ms ? e : a), null);
    const fz = R.reduce((a, e) => Math.max(a, e.freezeMax || 0), 0);
    return { n: R.length, ok: done.length, err: R.filter(e => e.status === 'error').length, cancel: R.filter(e => e.status === 'cancel').length,
      rejected: R.filter(e => e.status === 'rejected').length, total: tot, longest, freezeMax: fz, freeze1s: R.reduce((a, e) => a + (e.freeze1s || 0), 0) };
  },
  settingsText(e) {
    if (!e.settings) return '';
    if (typeof rpSettingsText === 'function' && e.kind) {
      const keep = RP.lang; RP.lang = typeof LANG !== 'undefined' ? LANG : 'id';   // teks pengaturan dari laporan, dalam bahasa antarmuka
      try { const t = rpSettingsText(Object.assign({ type: e.kind }, e.settings)); if (t) return String(t).replace(/<[^>]+>/g, ''); } catch (x) { /* pakai cadangan */ }
      finally { RP.lang = keep; }
    }
    return Object.entries(e.settings).filter(([k, v]) => v !== null && typeof v !== 'object' && k !== 'ms').map(([k, v]) => k + '=' + v).join('; ');
  },

  /* ---------- ekspor ---------- */
  csv(R) {
    const q = v => { const s = v === null || v === undefined ? '' : String(v); return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const sess = new Map(this.sessions.map(s => [s.id, s]));
    const head = ['no', 'session', 'date', 'start', 'end', 'duration_hms', 'duration_s', 'command', 'type', 'file', 'data_size', 'plan_lines',
      'status', 'error', 'estimate_s', 'ui_max_freeze_s', 'ui_freezes_over_1s', 'settings_json', 'app_version', 'browser', 'os', 'cpu_threads', 'workers', 'ram_gb'];
    const lines = [head.join(',')];
    for (const e of R) {
      const s = sess.get(e.sid) || {}, a = this.localParts(e.start), b = e.end ? this.localParts(e.end) : { time: '' };
      const est = e.settings && isFinite(e.settings.estSecs) ? e.settings.estSecs : '';
      lines.push([e.id, e.sid, a.date, a.time, b.time, this.hms(e.ms), this.secs(e.ms), e.cmd, e.kind, e.file, this.sizeText(e), e.planLines,
        e.status, e.err, est, isFinite(e.freezeMax) ? (e.freezeMax / 1000).toFixed(3) : '', e.freeze1s || 0, e.settings ? JSON.stringify(e.settings) : '',
        e.ver, s.browser || '', s.os || '', s.cpu || '', s.workers || '', s.ram || ''].map(q).join(','));
    }
    return '\ufeff' + lines.join('\n');
  },
  stamp() { const p = this.localParts(new Date().toISOString()); return p.date + '_' + p.time.replace(/:/g, ''); },
  exportCSV() {
    const R = this.rows();
    if (!R.length) { toast('Log masih kosong untuk pilihan ini.', 'warn'); return; }
    download('sintaksruang_log_' + this.stamp() + '.csv', this.csv(R), 'text/csv');
    toast(tr(`Log diunduh (CSV, ${fmtInt(R.length)} baris).`), 'ok');
  },
  exportJSON() {
    const R = this.rows();
    if (!R.length) { toast('Log masih kosong untuk pilihan ini.', 'warn'); return; }
    const ids = new Set(R.map(e => e.sid));
    const out = { app: APP_NAME, version: APP_VERSION, build: APP_BUILD, exported: new Date().toISOString(),
      timezoneOffsetMin: -new Date().getTimezoneOffset(), filter: Object.assign({}, this.filter),
      note: 'Durations measured with performance.now() in the browser main thread; ui freeze = longest gap between screen frames (requestAnimationFrame) or long task while the command ran.',
      sessions: this.sessions.filter(s => ids.has(s.id)), entries: R };
    download('sintaksruang_log_' + this.stamp() + '.json', JSON.stringify(out, null, 1), 'application/json');
    toast(tr(`Log diunduh (JSON, ${fmtInt(R.length)} baris).`), 'ok');
  },
  async clear() {
    const v = await ask(tr('Kosongkan log aplikasi?'), tr('Semua riwayat perintah di browser ini akan dihapus. Unduh CSV/JSON dulu bila masih diperlukan untuk laporan atau artikel.'),
      [{ label: 'Batal', value: null }, { label: 'Kosongkan log', value: 'yes', kind: 'primary' }]);
    if (v !== 'yes') return;
    this.entries = []; this.nextId = 1; this.sessions = this.sessions.filter(s => s.id === this.sid); this.save(); this.refresh();
    toast('Log aplikasi dikosongkan.', 'ok');
  },

  /* ---------- tampilan ---------- */
  open() {
    $('#logModal').hidden = false;
    $('#logRange').value = this.filter.range; $('#logKind').value = this.filter.kind;
    this.render();
  },
  close() { $('#logModal').hidden = true; },
  // catatan: judul tombol #btnLog sengaja tidak diubah (teks statis harus pulih persis saat ganti bahasa)
  refresh() { const m = $('#logModal'); if (m && !m.hidden) this.render(); },
  render() {
    const R = this.rows(), Z = this.summary(R), E = escapeHtml;
    const s = this.session();
    const card = (l, v, tip) => `<div${tip ? ` title="${E(tr(tip))}"` : ''}><span>${l}</span><b>${v}</b></div>`;
    $('#logSum').innerHTML = card(tr('Perintah'), fmtInt(Z.n))
      + card(tr('Selesai'), fmtInt(Z.ok))
      + card(tr('Gagal / dibatalkan / ditolak'), `${Z.err} / ${Z.cancel} / ${Z.rejected}`)
      + card(tr('Total durasi (selesai)'), this.hms(Z.total))
      + card(tr('Perintah terlama'), Z.longest ? E(tr(Z.longest.cmd)) + ' · ' + this.hms(Z.longest.ms) : '–')
      + card(tr('Jeda layar terlama'), Z.n ? fmt(Z.freezeMax / 1000, 2) + ' ' + tr('dtk') : '–', 'Selang terpanjang tampilan tidak merespons selama perintah berjalan. Di bawah 1 detik = tidak terasa macet.')
      + card(tr('Jeda ≥ 1 detik'), fmtInt(Z.freeze1s));
    $('#logDev').textContent = `${APP_NAME} ${s.app} · ${s.browser} · ${s.os} · ${s.cpu || '?'} ${tr('utas CPU')} · ${s.workers || '?'} worker${s.ram ? ' · RAM ≥ ' + s.ram + ' GB' : ''} · ${tr('layar')} ${s.screen}`;
    if (!R.length) { $('#logTab').innerHTML = `<p class="muted small" style="padding:12px">${tr('Belum ada perintah yang tercatat untuk pilihan ini.')}</p>`; return; }
    const rows = R.slice(-500).reverse().map(e => {
      const a = this.localParts(e.start), b = e.end ? this.localParts(e.end) : { time: '' };
      const cls = e.status === 'ok' ? '' : e.status === 'error' ? 'lgerr' : 'lgwarn';
      const fz = e.status === 'ok' || e.status === 'error' || e.status === 'cancel' ? (e.ms > 0 || e.freezeMax ? fmt((e.freezeMax || 0) / 1000, 2) : '–') : '–';
      const st = this.settingsText(e);
      return `<tr class="${cls}"><td>${e.id}</td><td>${E(this.dateShow(e.start))}</td><td>${a.time}</td><td>${b.time}</td><td class="lgdur">${this.hms(e.ms)}</td><td>${e.ms === null ? '' : fmt(e.ms / 1000, 3)}</td>`
        + `<td class="lgcmd" title="${E(st)}">${E(tr(e.cmd))}</td><td>${E(e.file)}</td><td>${E(this.sizeText(e))}</td>`
        + `<td title="${E(e.err || '')}">${E(this.statusText(e.status))}${e.err ? ' ⓘ' : ''}</td><td>${fz}</td></tr>`;
    }).join('');
    $('#logTab').innerHTML = `<table><thead><tr><th>No</th><th>${tr('Tanggal')}</th><th>${tr('Mulai')}</th><th>${tr('Selesai')}</th><th>${tr('Durasi')}<br><small>HH:MM:SS</small></th><th>${tr('Detik')}</th><th>${tr('Perintah')}</th><th>File</th><th>${tr('Ukuran data')}</th><th>Status</th><th>${tr('Jeda layar')}<br><small>${tr('dtk')}</small></th></tr></thead><tbody>${rows}</tbody></table>`
      + (R.length > 500 ? `<p class="muted small">${tr(`Menampilkan 500 baris terbaru dari ${fmtInt(R.length)}. Semua baris ada di file CSV/JSON.`)}</p>` : '');
  },

  /* ---------- lampiran laporan A4 (sesi ini) ---------- */
  reportSection() {
    const R = this.entries.filter(e => e.sid === this.sid);
    if (!R.length) return '';
    const Z = this.summary(R), s = this.session();
    const L = (id, en) => RL(id, en);
    const name = c => RP.lang === 'en' ? tr(c) : c;
    let h = `<h1 class="app">${L('Lampiran — Log eksekusi', 'Appendix — Execution log')}</h1>`;
    h += `<p class="small">${L('Perangkat', 'Device')}: ${rpE(`${APP_NAME} ${s.app} (build ${s.build}) · ${s.browser} · ${s.os} · ${s.cpu || '?'} ${L('utas CPU', 'CPU threads')} · ${s.workers || '?'} Web Worker${s.ram ? ' · RAM ≥ ' + s.ram + ' GB' : ''}`)}. `
      + `${L('Durasi diukur dengan', 'Durations measured with')} <code>performance.now()</code>; ${L('jeda layar = selang terpanjang antar-bingkai layar selama perintah berjalan (tampilan tidak merespons).', 'UI freeze = longest gap between screen frames while the command ran (interface unresponsive).')}</p>`;
    h += `<p class="small">${L('Ringkasan', 'Summary')}: ${Z.n} ${L('perintah', 'commands')}, ${Z.ok} ${L('selesai', 'completed')}, ${Z.err} ${L('gagal', 'failed')}, ${Z.cancel} ${L('dibatalkan', 'cancelled')}, ${Z.rejected} ${L('ditolak karena proses lain berjalan', 'refused while another process was running')}. ${L('Total durasi', 'Total duration')} ${this.hms(Z.total)}; ${L('jeda layar terlama', 'longest UI freeze')} ${(Z.freezeMax / 1000).toFixed(2)} ${L('dtk', 's')}.</p>`;
    const rows = R.slice(-150).map(e => {
      const a = this.localParts(e.start);
      return [String(e.id), a.date + ' ' + a.time, rpE(name(e.cmd)), this.hms(e.ms), e.ms === null ? '' : (e.ms / 1000).toFixed(3), rpE(this.sizeText(e)), rpE(RP.lang === 'en' ? ({ ok: 'completed', error: 'failed', cancel: 'cancelled', rejected: 'refused', run: 'running' })[e.status] : ({ ok: 'selesai', error: 'gagal', cancel: 'dibatalkan', rejected: 'ditolak', run: 'berjalan' })[e.status]), e.freezeMax ? (e.freezeMax / 1000).toFixed(2) : '–'];
    });
    h += rpTable(['#', L('Mulai', 'Start'), L('Perintah', 'Command'), L('Durasi (HH:MM:SS)', 'Duration (HH:MM:SS)'), L('Detik', 'Seconds'), L('Ukuran data', 'Data size'), 'Status', L('Jeda layar (dtk)', 'UI freeze (s)')], rows,
      L('Perintah yang dijalankan pada sesi ini (maks. 150 terakhir). Log lengkap: menu Bantuan → Log aplikasi → Ekspor CSV/JSON.', 'Commands run in this session (last 150 at most). Full log: Help → Application log → Export CSV/JSON.'), { cls: 'small' });
    return h;
  },

  /* ---------- pasang tombol ---------- */
  bind() {
    $('#logClose').onclick = () => this.close();
    $('#logRange').onchange = (e) => { this.filter.range = e.target.value; this.render(); };
    $('#logKind').onchange = (e) => { this.filter.kind = e.target.value; this.render(); };
    $('#logCsv').onclick = () => this.exportCSV();
    $('#logJson').onclick = () => this.exportJSON();
    $('#logClear').onclick = () => this.clear();
    const b = $('#btnLog'); if (b) b.onclick = () => this.open();
    $('#logModal').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.close(); } });
    this.refresh();
  }
};
ALOG.init();
ALOG.bind();
