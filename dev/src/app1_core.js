/* =====================================================================
 * SintaksRuang — aplikasi utama (bagian 1: state, worker pool, layer, impor)
 * ===================================================================== */
'use strict';
const APP_NAME = 'SintaksRuang';
const APP_VERSION = '1.29.1';
const APP_BUILD = '@@BUILD@@';   // diisi dev/build.js (sidik isi aplikasi)
const PROJECT_ID = 'SintaksRuang'; // penanda file proyek — jangan diubah agar proyek lama tetap bisa dibuka
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const ROLE_LABEL = { wall: 'Dinding', axial: 'Axial / As jalan', ignore: 'Abaikan' };
const LAYER_COLORS = ['#e8eef7', '#ff6b6b', '#ffd166', '#06d6a0', '#4cc9f0', '#c77dff', '#f78c6b', '#90be6d', '#f9c74f', '#a0c4ff'];

const S = {
  layers: [], nextLayerId: 1,
  view: { cx: 0, cy: 0, k: 1 },
  active: 'plan', tool: 'select', bgDark: true,
  vga: null, axial: null, seg: null, iso: null,
  isoPath: null,             // jalur animasi isovist { pts: [[x, y], …], speed }
  sel: new Set(),            // indeks elemen terpilih pada peta aktif
  links: [], linkPick: null, osmW: new Map(), // link/unlink garis axial (kunci koordinat)
  vgaMerges: [],             // gabung titik antarlantai VGA [{x1, y1, x2, y2}] (app35)
  geoRef: null,              // { origin: [lon0, lat0] } bila koordinat = meter lokal dari lintang/bujur
  basemap: { on: false, opacity: 0.6, src: 'osm' },
  models: [],                // model regresi tersimpan (UPM); tetap ada walau denah diganti
  runs: [],                  // riwayat analisis + pengaturannya (untuk laporan)
  compare: { on: false, attr2: null },
  planSel: new Set(),        // "layerId:k" pada denah
  disp: {}, draft: null, undo: [], agents: null, busy: false,
  units: '', fileName: ''
};
const defDisp = () => ({ attr: null, scheme: 'spectral', mode: 'continuous', classes: 7, auto: true, min: 0, max: 1, invert: false, lw: 2, labels: false, hideNaN: false });
['plan', 'vga', 'axial', 'seg'].forEach(m => S.disp[m] = defDisp());

/* ---------- format angka ---------- */
function fmt(v, d) {
  if (v === null || v === undefined || !isFinite(v)) return '–';
  const a = Math.abs(v);
  if (d !== undefined) return v.toLocaleString(LOC(), { maximumFractionDigits: d, minimumFractionDigits: 0 });
  if (a !== 0 && (a < 0.001 || a >= 1e7)) return v.toExponential(3);
  const dig = a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : 4;
  return v.toLocaleString(LOC(), { maximumFractionDigits: dig });
}
function niceNum(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x))), f = x / e;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e;
}
function parseRadii(str, allowFloat) {
  const out = [];
  for (const t of String(str).split(/[,;\s]+/).filter(Boolean)) {
    if (/^n$/i.test(t)) { if (!out.includes(-1)) out.push(-1); continue; }
    const v = allowFloat ? parseFloat(t.replace(',', '.')) : parseInt(t, 10);
    if (isFinite(v) && v > 0 && !out.includes(v)) out.push(v);
  }
  return out.length ? out : [-1];
}

/* ---------- toast & status ---------- */
function toast(msg, kind, ms) {
  if (BT.bench) { if (kind === 'err' || kind === 'warn' || !BT.msg) BT.msg = msg; return; }   // mode benchmark: tanpa pesan di layar
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = msg;
  el.title = 'Klik untuk menutup'; el.onclick = () => el.remove();
  const box = $('#toasts');
  box.appendChild(el);
  while (box.children.length > 2) box.firstChild.remove();
  setTimeout(() => el.remove(), ms || (kind === 'err' ? 8000 : kind === 'warn' ? 7000 : 4000));
  status(msg);
}
function status(msg) { if (!BT.bench) $('#statusMsg').textContent = msg; }
/* progres: ke pop-up loading bila sedang sibuk, selain itu ke bilah status */
function setProgress(p, label) {
  if (BT.bench) return;
  if (S.busy) { Busy.progress(p, label); return; }
  $('#prog').hidden = false;
  $('#progBar').style.width = Math.round(Math.max(0, Math.min(1, p || 0)) * 100) + '%';
  $('#progTxt').textContent = label + ' ' + Math.round((p || 0) * 100) + '%';
}
function hideProgress() { $('#prog').hidden = true; }
const nextPaint = () => BT.bench ? Promise.resolve() : new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
function fmtDur(sec) {
  if (!isFinite(sec)) return '–';
  sec = Math.max(0, Math.round(sec));
  const U = LANG === 'en' ? [' s', ' min', ' h', ' days'] : [' dtk', ' mnt', ' jam', ' hari'];
  if (sec < 60) return sec + U[0];
  const m = Math.floor(sec / 60), r = sec % 60;
  if (m < 60) return m + U[1] + (r && m < 10 ? ' ' + r + U[0] : '');
  const h = Math.floor(m / 60);
  if (h < 48) return h + U[2] + (m % 60 ? ' ' + (m % 60) + U[1] : '');
  return Math.round(h / 24) + U[3];
}
function fmtBytes(b) {
  if (b >= 1e9) return (b / 1e9).toLocaleString(LOC(), { maximumFractionDigits: 1 }) + ' GB';
  if (b >= 1e6) return Math.round(b / 1e6).toLocaleString(LOC()) + ' MB';
  return Math.max(1, Math.round(b / 1e3)).toLocaleString(LOC()) + ' KB';
}
const fmtInt = (n) => Math.round(n).toLocaleString(LOC());
const fmtDec = (v) => { const t = String(+(+v).toPrecision(6)); return LANG === 'en' ? t : t.replace('.', ','); };

/* ---------- angka dari kolom isian (koma atau titik) ---------- */
function readNum(id, opt) {
  opt = opt || {};
  const el = $('#' + id);
  const raw = String(el.value).trim().replace(/\s+/g, '').replace(',', '.');
  const label = opt.label || id;
  const ok = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(raw);
  const v = ok ? (opt.int ? Math.round(parseFloat(raw)) : parseFloat(raw)) : NaN;
  const bad = (why) => { toast(`Isian "${label}" ${why}`, 'err'); el.focus(); if (el.select) el.select(); return null; };
  if (!ok || !isFinite(v)) return bad(`harus berupa angka${opt.example ? ', contoh: ' + opt.example : ''}. Koma atau titik desimal boleh dipakai.`);
  if (opt.min !== undefined && (opt.minExclusive ? v <= opt.min : v < opt.min)) return bad(`harus ${opt.minExclusive ? 'lebih dari' : 'minimal'} ${fmtDec(opt.min)}.`);
  if (opt.max !== undefined && v > opt.max) return bad(`maksimal ${fmtDec(opt.max)}.`);
  return v;
}
function setNum(id, v) { $('#' + id).value = fmtDec(v); }

/* =====================================================================
 * POP-UP LOADING — selalu tampil saat aplikasi bekerja
 * ===================================================================== */
const Busy = {
  timer: null, t0: 0, phase: '', phaseT0: 0, p: null, lastBeat: 0,
  open(title) {
    $('#ldTitle').textContent = title;
    $('#ldPhase').textContent = 'Menyiapkan…';
    $('#ldPct').textContent = ''; $('#ldTime').textContent = '';
    $('#ldNote').hidden = true; $('#ldWarn').hidden = true;
    $('#ldCancel').disabled = false; $('#ldCancel').textContent = 'Batal';
    this.t0 = this.phaseT0 = this.lastBeat = performance.now();
    this.phase = ''; this.p = null; this.setBar(null);
    $('#toasts').innerHTML = '';
    $('#loading').hidden = false;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 500);
  },
  note(html) { const el = $('#ldNote'); el.innerHTML = html; el.hidden = !html; },
  progress(p, phase) {
    const now = performance.now();
    this.lastBeat = now;
    if (phase !== undefined && phase !== null && phase !== this.phase) { this.phase = phase; this.phaseT0 = now; $('#ldPhase').textContent = phase; }
    this.p = (p === null || p === undefined || !isFinite(p)) ? null : Math.max(0, Math.min(1, p));
    this.setBar(this.p); this.tick();
  },
  beat() { this.lastBeat = performance.now(); },
  setBar(p) {
    const wrap = $('#ldBarWrap'), bar = $('#ldBar');
    if (p === null) { wrap.classList.add('indet'); bar.style.width = ''; }
    else { wrap.classList.remove('indet'); bar.style.width = (p * 100).toFixed(1) + '%'; }
  },
  tick() {
    if ($('#loading').hidden) return;
    const now = performance.now();
    let txt = 'berjalan ' + fmtDur((now - this.t0) / 1000);
    if (this.p !== null && this.p > 0.01 && now - this.phaseT0 > 1500) {
      const pe = (now - this.phaseT0) / 1000;
      txt += ' · sisa tahap ini ± ' + fmtDur(pe * (1 - this.p) / this.p);
    }
    $('#ldTime').textContent = txt;
    $('#ldPct').textContent = this.p !== null ? Math.floor(this.p * 100) + '%' : '';
    const silent = (now - this.lastBeat) / 1000;
    const w = $('#ldWarn');
    if (silent > 25) {
      w.hidden = false;
      w.textContent = `Belum ada kabar dari proses perhitungan selama ${fmtDur(silent)}. Komputer mungkin kehabisan memori atau sangat sibuk. Anda bisa menunggu, atau klik Batal lalu perbesar ukuran sel grid.`;
    } else if (!w.dataset.keep) w.hidden = true;
  },
  close() { clearInterval(this.timer); this.timer = null; $('#loading').hidden = true; }
};

/* ---------- dialog pilihan (pengganti confirm) ---------- */
function ask(title, html, buttons) {
  return new Promise(resolve => {
    const m = $('#askModal');
    $('#askTitle').textContent = title;
    $('#askBody').innerHTML = html;
    const bx = $('#askBtns'); bx.innerHTML = '';
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
    const done = (v) => { m.hidden = true; m.classList.remove('wide'); $('#askBody').onclick = null; document.removeEventListener('keydown', onKey, true); resolve(v); };
    $('#askBody').onclick = (e) => { const t = e.target.closest && e.target.closest('[data-ask-value]'); if (t) { e.preventDefault(); done(t.dataset.askValue); } };
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = 'btn ' + (b.kind || '');
      el.textContent = b.label;
      el.onclick = () => done(b.value);
      bx.appendChild(el);
    }
    document.addEventListener('keydown', onKey, true);
    m.hidden = false;
    setTimeout(() => { const f = bx.querySelector('.primary') || bx.lastChild; if (f) f.focus(); }, 0);
  });
}

/* ---------- galat: selalu diberitahukan ---------- */
function friendlyError(e) {
  const m = String((e && (e.message || e.reason)) || e || 'galat tidak dikenal');
  if (/allocation failed|Invalid typed array length|Invalid array buffer length|out of memory|Array buffer allocation|RangeError/i.test(m))
    return 'Memori komputer tidak cukup untuk perhitungan ini. Perbesar ukuran sel grid (sel 2× lebih besar = 4× lebih sedikit sel).';
  if (/Unexpected token|JSON/i.test(m)) return 'Isi file tidak bisa dibaca (format rusak atau bukan file yang didukung).';
  return m;
}
function handleError(e, title) {
  const raw = String((e && e.message) || e);
  if (raw.includes('dibatalkan')) { toast((title || 'Proses') + ' dibatalkan.', 'warn'); return; }
  console.error(e);
  toast((title ? title + ' gagal: ' : 'Terjadi galat: ') + friendlyError(e), 'err', 12000);
}
window.addEventListener('error', (e) => {
  const msg = String(e.message || '');
  if (/ResizeObserver loop/i.test(msg)) return;
  if (S.busy && Busy.timer) Busy.beat();
  handleError(e.error || msg);
});
window.addEventListener('unhandledrejection', (e) => handleError(e.reason));

/* =====================================================================
 * PENCATAT DURASI PER TAHAP (Trace) — dipakai pesan "Selesai dalam … detik",
 * log aplikasi, dan mode benchmark (app31_benchmark.js)
 *
 * Semua waktu memakai performance.now() (W3C High Resolution Time).
 * Tahap: 'impor' | 'graf' | 'hitung' | 'tampil'; selain itu = 'lain'.
 *   tahap  = waktu di utas utama + waktu hitung worker yang PALING LAMA bekerja
 *            (worker berjalan bersamaan, jadi waktunya tidak dijumlahkan);
 *   kirim  = lama kerja kelompok worker − worker terlama
 *            (kirim data, menyalin hasil, antrean, menunggu worker lain);
 *   total  = selisih jam awal dan akhir, BUKAN penjumlahan tahap;
 *   lain   = total − semua tahap − kirim;
 *   cpu    = khusus tahap 'hitung': utas utama + jumlah waktu semua worker.
 * ===================================================================== */
class Trace {
  constructor(bench) {
    this.bench = !!bench; this.acc = {}; this.kirim = 0; this.cpu = 0; this.workers = 0;
    this.name = 'lain'; this.poolWall = 0; this.total = null;
    this.t0 = this.p0 = performance.now();
  }
  /* tutup tahap berjalan, mulai tahap baru */
  phase(name) {
    if (this.total !== null) return;
    const now = performance.now(), main = Math.max(0, now - this.p0 - this.poolWall);
    this.acc[this.name] = (this.acc[this.name] || 0) + main;
    if (this.name === 'hitung') this.cpu += main;
    this.name = name; this.p0 = now; this.poolWall = 0;
  }
  /* satu kelompok kerja worker selesai: wall = lama di utas utama, calc = waktu hitung tiap worker */
  pool(wall, calc) {
    if (this.total !== null) return;
    const used = calc.filter(v => v > 0), top = Math.min(wall, used.reduce((a, v) => Math.max(a, v), 0));
    this.poolWall += wall; this.acc[this.name] = (this.acc[this.name] || 0) + top; this.kirim += wall - top;
    if (this.name === 'hitung') { this.cpu += used.reduce((a, v) => a + v, 0); this.workers = Math.max(this.workers, used.length); }
  }
  stop() {
    if (this.total !== null) return this;
    this.phase('lain'); this.total = performance.now() - this.t0;
    const a = this.acc;
    this.lain = this.total - (a.impor || 0) - (a.graf || 0) - (a.hitung || 0) - (a.tampil || 0) - this.kirim;
    return this;
  }
  /* angka per tahap (ms); null = tahap itu tidak ada / belum tercapai */
  stages() {
    const g = (k) => k in this.acc ? this.acc[k] : null;
    return { impor: g('impor'), graf: g('graf'), hitung: g('hitung'), tampil: g('tampil'), total: this.total, kirim: this.kirim, lain: this.lain, cpu: this.cpu, workers: this.workers };
  }
}
/* tunggu sampai peta tergambar. Tab tersembunyi tidak menggambar, jadi dibatasi 250 ms agar hasil tetap dilaporkan. */
const paintDone = (max) => new Promise(res => {
  const t = setTimeout(res, max || 250);
  requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => { clearTimeout(t); c.port1.close(); res(); }; c.port2.postMessage(0); });
});
const BT = {
  cur: null,          // pencatat yang sedang berjalan (penerima waktu worker)
  bench: false,       // true selama mode benchmark: tanpa pop-up, pesan, dialog, log, dan laporan kemajuan
  err: null, msg: '', segWeights: null, srcs: [],
  start() { if (!this.bench) this.cur = new Trace(false); return this.cur; },
  /* analisis biasa: tunggu gambar, tutup jam, kembalikan kalimat "Selesai dalam X detik." */
  async done(tk) {
    if (!tk || tk.bench) return '';
    await paintDone(); tk.stop(); if (this.cur === tk) this.cur = null;
    if (typeof ALOG !== 'undefined') ALOG.stages(tk.stages());
    return tr(`Selesai dalam ${this.secs(tk.total)} detik.`);
  },
  secs(ms) { const s = ms / 1000; return fmtDec(+s.toFixed(s < 10 ? 2 : 1)); },
  /* berkas asal peta, untuk mengukur ulang tahap impor (hanya acuan berkas, isinya tidak disimpan) */
  source(file, replace) { if (!file) { this.srcs = []; this.srcPart = !replace; return; } if (replace) { this.srcs = [file]; this.srcPart = false; } else if (!this.srcPart && this.srcs.length) this.srcs.push(file); this.srcSig = this.planSig(); },
  planSig() { let h = 0, n = 0; for (const L of S.layers) { n += L.segs.length; for (let i = 0; i < L.segs.length; i++) h = (Math.imul(h, 31) + Math.round(L.segs[i] * 1e4)) | 0; } return n + ':' + h; }
};

/* =====================================================================
 * WORKER POOL — membagi pekerjaan ke beberapa inti CPU
 * ===================================================================== */
const Pool = {
  size: Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)),
  workers: [], url: null, inline: false, cancelled: false, cur: null, jobId: 0,
  ensure() {
    if (this.inline) return;
    try {
      if (!this.url) this.url = URL.createObjectURL(new Blob([document.getElementById('worker-src').textContent], { type: 'text/javascript' }));
      while (this.workers.length < this.size) this.workers.push(new Worker(this.url));
    } catch (e) {
      console.warn('Web Worker tidak tersedia, memakai mode satu-utas.', e);
      this.inline = true;
    }
  },
  cancel() {
    this.cancelled = true;
    this.workers.forEach(w => w.terminate());
    this.workers = [];
    if (this.cur) { const r = this.cur; this.cur = null; r(new Error('dibatalkan')); }
  },
  run(task, data, n, opt) {
    opt = opt || {};
    if (this.cancelled) return Promise.reject(new Error('dibatalkan'));
    this.ensure();
    const tk = BT.cur, tw = performance.now();   // pencatat durasi (Trace)
    if (this.inline) return this.runInline(task, data, n, opt, tk);
    return new Promise((resolve0, reject) => {
      const job = ++this.jobId, calc = new Map();
      const resolve = () => { if (tk) tk.pool(performance.now() - tw, [...calc.values()]); resolve0(); };
      const quiet = !!(tk && tk.bench);
      const ws = this.workers.slice(0, Math.max(1, Math.min(opt.maxWorkers || 99, this.workers.length)));
      const nChunks = Math.max(1, Math.min(n, ws.length * (opt.chunksPerWorker || 6)));
      const chunks = [];
      for (let c = 0; c < nChunks; c++) {
        const a = Math.floor(n * c / nChunks), b = Math.floor(n * (c + 1) / nChunks);
        if (b > a) chunks.push([a, b]);
      }
      if (!chunks.length) { resolve(); return; }
      let next = 0, done = 0, finished = 0, failed = false;
      const partial = new Map();
      const fail = (err) => { if (failed) return; failed = true; this.cur = null; reject(err); };
      this.cur = fail;
      const report = () => { if (quiet) return; let p = done; for (const v of partial.values()) p += v; opt.onProgress && opt.onProgress(p / n); };
      const dispatch = (w) => { if (next < chunks.length) { const [a, b] = chunks[next++]; w.postMessage({ cmd: 'run', job, from: a, to: b }); } };
      ws.forEach(w => {
        w.onmessage = (e) => {
          const m = e.data;
          if (m.job !== job || failed) return;
          if (m.calc !== undefined) calc.set(w, (calc.get(w) || 0) + m.calc);
          Busy.beat();
          if (m.cmd === 'ready') dispatch(w);
          else if (m.cmd === 'progress') { partial.set(m.from, m.done); report(); }
          else if (m.cmd === 'result') {
            partial.delete(m.from); done += m.to - m.from;
            try { opt.onResult && opt.onResult(m.from, m.to, m.res); } catch (err) { fail(err); return; }
            report(); finished++;
            if (finished === chunks.length) { this.cur = null; resolve(); } else dispatch(w);
          } else if (m.cmd === 'error') fail(new Error(m.message));
        };
        w.onerror = (ev) => { ev.preventDefault && ev.preventDefault(); fail(new Error(ev.message || 'Proses perhitungan berhenti tiba-tiba (kemungkinan memori habis).')); };
        w.onmessageerror = () => fail(new Error('Data hasil perhitungan tidak bisa diterima (kemungkinan terlalu besar).'));
        w.postMessage({ cmd: 'init', task, data, job, quiet });
      });
    });
  },
  async runInline(task, data, n, opt, tk) {
    const tw = performance.now(); let calc = 0, c0 = tw;
    const T = Tasks[task], ctx = T.init(data);
    calc += performance.now() - c0;
    const step = Math.max(1, Math.ceil(n / 60));
    for (let a = 0; a < n; a += step) {
      if (this.cancelled) throw new Error('dibatalkan');
      const b = Math.min(n, a + step);
      c0 = performance.now();
      const res = T.run(ctx, a, b); delete res._transfer;
      calc += performance.now() - c0;
      opt.onResult && opt.onResult(a, b, res);
      if (!(tk && tk.bench)) opt.onProgress && opt.onProgress(b / n);
      await new Promise(r => setTimeout(r, 0));
    }
    if (tk) tk.pool(performance.now() - tw, [calc]);
  }
};
const CAN_SHARE = typeof SharedArrayBuffer !== 'undefined' && self.crossOriginIsolated === true;

async function withBusy(title, fn, opt) {
  opt = opt || {};
  // mode benchmark (app31): jalankan isinya saja, tanpa pop-up, log, dan penyegaran panel; galat diteruskan ke pencatat
  if (BT.bench) { try { await fn(() => {}); return true; } catch (e) { BT.err = e; return false; } }
  if (S.busy) {
    if (typeof ALOG !== 'undefined') ALOG.reject(title);   // log aplikasi: perintah ditolak (app22_log.js)
    toast('Masih ada proses berjalan. Tunggu hingga selesai atau klik Batal.', 'warn'); return false;
  }
  S.busy = true; document.body.classList.add('busy');
  const LG = typeof ALOG !== 'undefined' ? ALOG.begin(title) : null;   // log aplikasi: mulai
  Pool.cancelled = false;
  Busy.open(title);
  if (opt.note) Busy.note(opt.note);
  status(title + '…');
  await nextPaint();
  const t0 = performance.now();
  let ok = true, err = null;
  try {
    await fn((p, phase) => Busy.progress(p, phase));
    const dt = (performance.now() - t0) / 1000;
    status(`${title} selesai${dt >= 1 ? ' (' + fmtDur(dt) + ')' : ''}.`);
  } catch (e) { ok = false; err = e; handleError(e, title); }
  finally {
    S.busy = false; document.body.classList.remove('busy');
    // log aplikasi: selesai / gagal / dibatalkan (durasi diukur di ALOG.end)
    if (LG) { try { const c = !ok && String((err && err.message) || err).includes('dibatalkan'); ALOG.end(LG, ok ? 'ok' : c ? 'cancel' : 'error', ok || c ? null : err); } catch (x) { console.warn(x); } }
    Busy.close(); refreshAll();
  }
  return ok;
}

/* =====================================================================
 * LAYER
 * ===================================================================== */
function guessRole(name) {
  const n = name.toLowerCase();
  if (/axial|aksial|as[ _-]?jalan|centre|center|road|jalan|street|segmen|line_map|garis/.test(n)) return 'axial';
  if (/furn|perabot|mebel|text|teks|dim|hatch|arsir|anno|grid|as[ _-]?kolom|title|kop|pintu|door|swing|window|jendela|tree|pohon|plant|vegeta|symbol|simbol|defpoint/.test(n)) return 'ignore';
  return 'wall';
}
function addLayer(name, segs, role, color) {
  let base = name, k = 2;
  while (S.layers.some(l => l.name === name)) name = base + ' (' + (k++) + ')';
  const L = { id: S.nextLayerId++, name, role: role || guessRole(name), visible: true, color: color || LAYER_COLORS[(S.layers.length) % LAYER_COLORS.length], segs: Array.from(segs) };
  S.layers.push(L);
  return L;
}
function layerByName(name) { return S.layers.find(l => l.name === name); }
function segsByRole(role) {
  const out = [];
  for (const L of S.layers) if (L.visible && L.role === role) for (let k = 0; k < L.segs.length; k++) out.push(L.segs[k]);
  return new Float64Array(out);
}
/* catat setiap analisis beserta pengaturannya (dipakai Laporan; ikut tersimpan di file proyek) */
function logRun(type, settings) {
  if (BT.bench) return;   // ulangan benchmark punya catatan sendiri (app31)
  S.runs = S.runs || [];
  S.runs.push(Object.assign({ type, time: new Date().toISOString(), version: APP_VERSION }, settings || {}));
  if (S.runs.length > 200) S.runs.splice(0, S.runs.length - 200);
  if (typeof ALOG !== 'undefined') { try { ALOG.onRun(type, settings); } catch (e) { console.warn(e); } }   // log aplikasi (app22_log.js)
}
function planBBox() {
  const bb = Geo.bboxOf(S.layers.filter(l => l.visible).map(l => l.segs));
  return bb || Geo.bboxOf(S.layers.map(l => l.segs));
}
/* geometri berubah → batalkan hasil yang bergantung padanya */
function geometryChanged(which, quiet) {
  const notes = [];
  if (typeof iaWallsChanged === 'function') setTimeout(iaWallsChanged, 0);   // animasi isovist: dinding berubah → hitung ulang
  if (S.vga && (which === 'wall' || which === 'all')) {
    const V = S.vga;
    const had = V.attrNames.length > 0 || !!V.matrix;
    V.blocked = Geo.blockCells(V.grid, Geo.mergeCollinear(segsByRole('wall'), V.grid.s * 1e-6));
    let lost = 0;
    for (let c = 0; c < V.filled.length; c++) if (V.blocked[c] && V.filled[c]) { V.filled[c] = 0; lost++; }
    if (had || lost) vgaResetResults();
    if (had) notes.push('hasil VGA dihapus');
  }
  if (S.axial && (which === 'axial' || which === 'all') && !S.axial.stale) { S.axial.stale = true; notes.push('hasil Axial perlu dijalankan ulang'); }
  if (S.seg && (which === 'axial' || which === 'all') && !S.seg.stale) { S.seg.stale = true; notes.push('hasil Segmen perlu dijalankan ulang'); }
  S.iso = null;
  if (notes.length && !quiet) toast('Garis berubah: ' + notes.map(tr).join(', ') + '.', 'warn', 6000);
}

/* =====================================================================
 * IMPOR FILE
 * ===================================================================== */
async function openFile(file) {
  const name = file.name, lower = name.toLowerCase();
  const mode = S.importMode; S.importMode = null;
  if (/\.(dwg|dwf|rvt|skp|pdf|png|jpe?g|gif|bmp|tiff?|docx?|xlsx?|zip|rar)$/i.test(lower)) {
    const ext = lower.split('.').pop().toUpperCase();
    toast(ext === 'DWG' ? 'File DWG tidak bisa dibaca langsung. Di AutoCAD: Save As → pilih tipe "DXF", lalu buka file .dxf-nya di sini.'
      : `Format ${ext} tidak didukung. Gunakan DXF, GeoJSON, atau TXT/CSV berisi garis x1,y1,x2,y2.`, 'err', 10000);
    return;
  }
  if (file.size > 300e6) { toast('File terlalu besar (' + fmtBytes(file.size) + '). Hapus layer yang tidak perlu di CAD lalu simpan ulang.', 'err'); return; }
  let res = null, proj = null;
  const ok = await withBusy('Membuka ' + name, async (prog) => {
    prog(null, 'Membaca file (' + fmtBytes(file.size) + ')…');
    const text = await file.text();
    prog(null, 'Mengurai garis…');
    await nextPaint();
    ({ res, proj } = parsePlanText(text, name));
  });
  if (!ok) return;
  if (proj) { await loadProject(proj); BT.source(file, true); return; }
  if (res) {
    if (res.geographic) toast('Koordinat lintang/bujur diproyeksikan ke meter (lokal).', 'ok');
    await importLayers(res, name, mode, file);
  }
}
/* isi berkas → garis per layer (res) atau proyek (proj); dipakai openFile dan pengukuran tahap impor di benchmark */
function parsePlanText(text, name) {
  const lower = name.toLowerCase(), base = name.replace(/\.[^.]+$/, '');
  if (lower.endsWith('.srproj.json') || lower.endsWith('.srproj')) return { res: null, proj: JSON.parse(text) };
  if (lower.endsWith('.dxf')) {
    if (text.startsWith('AutoCAD Binary DXF')) throw new Error('DXF biner tidak didukung. Simpan ulang sebagai DXF ASCII.');
    return { res: Geo.parseDXF(text), proj: null };
  }
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
    const obj = JSON.parse(text);
    if (obj && obj.app === PROJECT_ID) return { res: null, proj: obj };
    const res = Geo.parseGeoJSON(obj, base);
    res.defaultRole = 'axial';
    return { res, proj: null };
  }
  return { res: Geo.parseLinesText(text, base), proj: null };
}
async function importLayers(res, fname, mode, file) {
  const layers = Array.from(res.layers.values()).filter(l => l.segs.length);
  if (!layers.length) {
    toast(`Tidak ada garis yang bisa dibaca dari ${fname}. ` + ((res.warnings || []).join(' ') || 'Pastikan gambar berada di model space dan berupa garis/polyline (bukan teks, arsiran, atau objek 3D).'), 'err', 10000);
    return;
  }
  let replace = true;
  if (S.layers.length && mode === 'add') replace = false;
  else if (S.layers.length) {
    const v = await ask('Membuka file baru', `File <b>${escapeHtml(fname)}</b> berisi ${layers.length} layer. Apa yang dilakukan dengan denah yang sekarang?`,
      [{ label: 'Batal', value: null }, { label: 'Tambahkan sebagai layer baru', value: 'add' }, { label: 'Ganti denah', value: 'replace', kind: 'primary' }]);
    if (!v) { toast('Impor dibatalkan.'); return; }
    replace = v === 'replace';
  }
  if (replace) resetAll();
  layers.sort((a, b) => a.name.localeCompare(b.name));
  for (const l of layers) {
    const L = addLayer(l.name, l.segs, l.role || (res.defaultRole && guessRole(l.name) === 'wall' ? res.defaultRole : undefined));
    if (l.color && l.color >= 1 && l.color <= 255) L.color = aciColor(l.color);
    else if (typeof l.color === 'string' && /^#[0-9a-f]{6}$/i.test(l.color)) L.color = l.color;
    if (res.osm) L.osm = true;
    if (l.level) L.level = l.level;   // jembatan (+1) / terowongan (−1) dari OSM, untuk pemeriksa jaringan
    if (l.cls) L.cls = l.cls;         // kelas jalan OSM (Geo.ROAD_CLASSES)
    osmStoreWidths(l.segs, l.wid);
  }
  if (res.ctx) S.osmX = Geo.p3MergeCtx(S.osmX, res.ctx);   // data pelengkap Presentasi 3D (app32)
  // posisi geografis (untuk peta latar OSM dan sisipan OSM berikutnya)
  if (replace) S.geoRef = res.geographic && res.origin ? { origin: res.origin.slice(), source: res.osm ? 'osm' : 'geojson' } : null;
  else if (!S.geoRef && res.osm && res.origin) S.geoRef = { origin: res.origin.slice(), source: 'osm' };
  if (typeof syncBasemapUI === 'function') syncBasemapUI();
  if (replace) { S.units = res.units !== undefined ? (Geo.UNIT_NAMES[res.units] || '') : (res.geographic ? 'meter' : ''); S.fileName = fname; }
  const total = layers.reduce((s, l) => s + l.segs.length / 4, 0);
  BT.source(file, replace);
  logRun('import', { file: fname, mode: replace ? 'replace' : 'add', layers: layers.length, lines: total, osm: !!res.osm });
  toast(`${fname}: ${layers.length} layer, ${fmtInt(total)} garis dimuat. Periksa peran tiap layer di panel kiri.`, 'ok', 6000);
  if (typeof goalAfterImport === 'function') setTimeout(goalAfterImport, 450);
  if (res.counts) {
    const skipped = ['HATCH', 'TEXT', 'MTEXT', 'DIMENSION', 'SOLID', '3DFACE', 'POINT'].filter(t => res.counts[t]).map(t => t + ' ×' + res.counts[t]);
    if (skipped.length) setTimeout(() => status('Diabaikan (bukan garis): ' + skipped.join(', ')), 50);
  }
  geometryChanged('all', true);
  if (replace) suggestScale();
  zoomFit();
  openStep('stepPlan');
  refreshAll();
}
/* lebar jalan terukur dari tag OSM width=* (meter), disimpan per garis dengan kunci koordinat (lineKey),
   sehingga tetap cocok walau urutan layer berubah; garis yang bentuknya berubah kehilangan lebarnya (kembali ke kelas). */
function osmStoreWidths(segs, wid) {
  if (!wid || !wid.length) return;
  if (!S.osmW) S.osmW = new Map();
  for (let i = 0; i < wid.length && 4 * i + 3 < segs.length; i++) if (wid[i] > 0) S.osmW.set(lineKey(segs, i), wid[i]);
}
function aciColor(i) {
  const base = { 1: '#ff4d4d', 2: '#ffe14d', 3: '#4dff6a', 4: '#4de8ff', 5: '#5b7bff', 6: '#ff5bf0', 7: '#e8eef7', 8: '#8a8f98', 9: '#c0c4cc' };
  if (base[i]) return base[i];
  const h = (i * 47) % 360; return `hsl(${h},70%,62%)`;
}
function suggestScale() {
  const bb = planBBox(); if (!bb) return;
  const ext = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0);
  const sel = $('#scaleSel');
  $('#scaleRow').hidden = false;
  if (S.units === 'mm' || (!S.units && ext > 5000 && ext < 2e6)) sel.value = '0.001';
  else if (S.units === 'cm') sel.value = '0.01';
  else sel.value = '1';
  if (sel.value !== '1') setTimeout(() => toast('Denah tampaknya dalam ' + (sel.value === '0.001' ? 'milimeter' : 'sentimeter') + '. Disarankan ubah ke meter: klik "Terapkan" pada baris Skala koordinat di panel kiri.', 'warn', 10000), 300);
}
function applyScale(f) {
  if (!S.layers.length) { toast('Buka denah terlebih dahulu.'); return; }
  if (!(f > 0) || f === 1) { toast('Skala × 1 dipilih — koordinat tidak berubah. Pilih konversi (mis. mm → meter) lalu klik Terapkan.'); return; }
  for (const L of S.layers) for (let k = 0; k < L.segs.length; k++) L.segs[k] *= f;
  if (S.vga) { const s = S.vga.grid.s * f; S.vga = null; $('#gridSize').value = +s.toPrecision(3); }
  if (S.axial) { scaleArr(S.axial.lines, f); S.axial.stale = true; }
  if (S.seg) { S.seg = null; }
  if (S.links.length) S.links = S.links.map(l => Object.assign({}, l, { a: scaleKey(l.a, f), b: scaleKey(l.b, f), x: (l.x || 0) * f, y: (l.y || 0) * f }));
  S.p3 = null; S.osmX = null;   // potongan & data pelengkap Presentasi 3D memakai koordinat lama
  if (S.geoRef) { S.geoRef = null; S.basemap.on = false; syncBasemapUI(); setTimeout(() => toast('Posisi geografis dilepas karena koordinat diskalakan; peta latar dimatikan.', 'warn', 7000), 50); }
  S.units = f === 0.001 || f === 0.01 || f === 0.3048 || f === 0.0254 ? 'meter' : S.units;
  S.iso = null; S.isoPath = null; if (typeof iaReset === 'function') iaReset(); S.active = 'plan'; S.sel.clear();
  $('#scaleSel').value = '1';
  zoomFit(); refreshAll();
  toast('Koordinat diskalakan × ' + f, 'ok');
  function scaleArr(a, f) { for (let k = 0; k < a.length; k++) a[k] *= f; }
  function scaleKey(key, f) { return key.split(';').map(p => p.split(',').map(v => (+v * f).toPrecision(10)).join(',')).sort().join(';'); }
}
function resetAll() {
  S.layers = []; S.nextLayerId = 1; S.vga = null; S.axial = null; S.seg = null; S.iso = null; S.isoPath = null;
  S.isoHide = false; S.isoPathHide = false;
  if (typeof jgClear === 'function') jgClear(true);
  if (typeof iaReset === 'function') iaReset();
  S.sel.clear(); S.planSel.clear(); S.undo = []; S.draft = null; stopAgents();
  S.links = []; S.linkPick = null; S.vgaMerges = []; if (typeof VM !== 'undefined') VM.pick = null; S.osmW = new Map(); S.osmX = null; S.p3 = null;
  S.geoRef = null; S.basemap.on = false; S.compare.on = false; S.runs = []; S.locManual = null;
  BT.srcs = []; BT.srcPart = false;
  if (typeof syncBasemapUI === 'function') syncBasemapUI();
  ['plan', 'vga', 'axial', 'seg'].forEach(m => S.disp[m] = defDisp());
  S.active = 'plan';
}
