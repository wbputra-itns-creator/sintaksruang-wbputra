/* SintaksRuang — alur analisis & simulasi agen. Aturan agen "standard" dan
 * step depth metrik/sudut VGA diterjemahkan dari depthmapX/salalib (GPL-3.0,
 * © UCL, A. Turner, T. Varoudis, P. Koutsolampros). GPL-3.0 — lihat LICENSE. */
/* =====================================================================
 * bagian 3: analisis (VGA, isovist, axial, segmen, step depth, agen)
 * ===================================================================== */
function setAttr(M, name, arr) {
  M.attrs.set(name, arr);
  if (!M.attrNames.includes(name)) M.attrNames.push(name);
  if (M.statCache) M.statCache.delete(name);
  if (M.orderCache) M.orderCache.delete(name);
  if (M.jenksCache) for (const k of Array.from(M.jenksCache.keys())) if (k.startsWith(name + '|')) M.jenksCache.delete(k);
  if (M === S.vga) M.imgKey = null;
}
/* sidik jari geometri, agar peta yang sama dipakai ulang (kolom buatan pengguna tidak hilang) */
function geomSig(arr, extra) {
  let h1 = 0x811c9dc5, h2 = 0;
  for (let i = 0; i < arr.length; i++) { const v = Math.round(arr[i] * 1e6); h1 = Math.imul(h1 ^ (v & 0xffff), 16777619); h1 = Math.imul(h1 ^ (v >>> 16), 16777619); h2 = (h2 + v * (i + 1)) % 2147483647; }
  return arr.length + ':' + (h1 >>> 0) + ':' + h2 + ':' + JSON.stringify(extra || '');
}
function pearsonR2(x, y) {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < x.length; i++) {
    const a = x[i], b = y[i]; if (!isFinite(a) || !isFinite(b)) continue;
    n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b;
  }
  if (n < 3) return { r2: NaN, n };
  const cov = sxy - sx * sy / n, vx = sxx - sx * sx / n, vy = syy - sy * sy / n;
  const r = cov / Math.sqrt(vx * vy);
  const slope = cov / vx, icpt = (sy - slope * sx) / n;
  return { r2: r * r, r, slope, icpt, n };
}
class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, topK = k[0], topV = v[0], lk = k.pop(), lv = v.pop();
    if (k.length) {
      let i = 0; const n = k.length;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; }
      k[i] = lk; v[i] = lv;
    }
    this.lastKey = topK; return topV;
  }
}

/* ---------------- VGA: grid & isian ---------------- */
let gridUserSet = false;
function suggestGridSize() {
  const bb = planBBox(); if (!bb) return 1;
  return niceNum(Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) / 110);
}
function unitLabel() { return S.units || 'satuan'; }
function ensureGrid() {
  if (S.vga) return S.vga;
  const bb = planBBox(); if (!bb) return null;
  if (!gridUserSet) setNum('gridSize', +suggestGridSize().toPrecision(3));
  const s = readNum('gridSize', { label: 'Ukuran sel grid', min: 0, minExclusive: true, example: '0,5' });
  if (s === null) return null;
  return makeVGA(s, []);
}
function makeVGA(s, seeds) {
  const bb = planBBox(); if (!bb) { toast('Buka denah terlebih dahulu.'); return null; }
  if (!(s > 0)) { toast('Ukuran sel grid harus lebih dari 0.', 'err'); return null; }
  const grid = Geo.makeGrid(bb, s);
  if (grid.w * grid.h > 9e6) {
    const s2 = niceUp(s * Math.sqrt(grid.w * grid.h / 2e6));
    toast(`Ukuran sel ${fmtDec(s)} ${unitLabel()} terlalu kecil untuk denah ini (grid ${fmtInt(grid.w)} × ${fmtInt(grid.h)}). Gunakan minimal ± ${fmtDec(s2)} ${unitLabel()}.`, 'err', 10000);
    return null;
  }
  const walls = Geo.mergeCollinear(segsByRole('wall'), s * 1e-6);
  S.vga = {
    grid, blocked: Geo.blockCells(grid, walls), filled: new Uint8Array(grid.w * grid.h), seeds: [],
    version: 1, cellGrid: null, cellIdx: null, n: 0, matrix: null, matrixVersion: -1, attrs: new Map(), attrNames: [], img: null, imgKey: null
  };
  S.disp.vga.attr = null;
  for (const [x, y] of seeds) fillAt(x, y, true);
  return S.vga;
}
/* ganti ukuran sel, terapkan ulang isian, beri tahu hasilnya */
function changeGrid(s) {
  if (!S.layers.length) { toast('Buka denah terlebih dahulu.'); return null; }
  const seeds = S.vga ? S.vga.seeds.slice() : [];
  gridUserSet = true; setNum('gridSize', s);
  const V = makeVGA(s, seeds);
  if (!V) return null;
  S.active = 'vga';
  const n = countFilled();
  if (seeds.length) {
    toast(`Grid ${fmtDec(s)} ${unitLabel()} dibuat (${fmtInt(V.grid.w)} × ${fmtInt(V.grid.h)}). Isian diterapkan ulang: ${fmtInt(n)} sel.`, 'ok', 6000);
    warnCellCount();
  } else {
    const bb = planBBox(), approx = (bb.x1 - bb.x0) * (bb.y1 - bb.y0) / (s * s) * 0.8;
    toast(`Grid ${fmtDec(s)} ${unitLabel()} dibuat (${fmtInt(V.grid.w)} × ${fmtInt(V.grid.h)}). Langkah berikut: klik "Isi ruang" lalu klik di dalam denah.`, 'ok', 6000);
    if (approx > maxCells()) setTimeout(() => toast(`Perhatian: dengan sel ${fmtDec(s)} ${unitLabel()}, denah ini bisa berisi hingga ± ${fmtInt(approx)} sel — terlalu banyak untuk VGA. Pertimbangkan ukuran sel ± ${fmtDec(suggestCellSize(approx, s))} ${unitLabel()}.`, 'warn', 10000), 200);
  }
  refreshAll();
  return V;
}

/* ---------- perkiraan beban VGA (dikalibrasi pada laptop 1 inti) ---------- */
const VGA_K = { vis: 5e-9, glob: 4.2e-12, loc: 6e-12, iso: 1.2e-4 };
function workersEff() { return Pool.inline ? 1 : Pool.size > 1 ? Pool.size * 0.85 : 1; }
function maxCells() { return CAN_SHARE ? 70000 : 50000; }
function vgaOpts() { const c = id => !!($(id) && $(id).checked); return { global: c('#vgaGlobal'), local: c('#vgaLocal'), iso: c('#vgaIso'), thru: c('#vgaThru'), metric: c('#vgaMetric'), angular: c('#vgaAngular') }; }
/* biaya properti isovist per sel DIUKUR, bukan ditebak: banyaknya dinding sangat menentukan (peta OSM
   bisa ribuan kali lebih berat daripada denah bangunan). Sampel ≤ 24 sel terisi (tersebar merata)
   dihitung dengan metode cepat di utas utama; hasilnya disimpan sampai dinding/isian berubah. */
var ISO_COST = { key: '', ms: 0, prepMs: 0, n: 0 };
function isoWallsAndBox() {
  const walls = segsByRole('wall'), b = planBBox(), pad = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1e-3 + 1e-6;
  return { walls, bb: { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad } };
}
function isoCostSample() {
  const V = S.vga; if (!V || !V.filled) return null;
  const { walls, bb } = isoWallsAndBox();
  let h = walls.length; for (let i = 0; i < walls.length; i += 97) h = (h * 31 + Math.round(walls[i] * 1000)) | 0;
  const key = [V.version, V.grid.s, V.grid.w, V.grid.h, walls.length, h].join('|');
  if (ISO_COST.key === key) return ISO_COST;
  const cells = []; for (let c = 0; c < V.filled.length; c++) if (V.filled[c]) cells.push(c);
  if (!cells.length) return null;
  const G = V.grid, k = Math.min(24, cells.length), t0 = performance.now();
  const C = isoPrep(walls, bb);
  const t1 = performance.now();
  const at = (i) => { const c = cells[Math.floor((i + 0.5) * cells.length / k)]; isoAutoMeasures(C, G.x0 + ((c % G.w) + 0.5) * G.s, G.y0 + (((c / G.w) | 0) + 0.5) * G.s); };
  // pemanasan (kompilasi JIT) tidak ikut diukur: 8 panggilan pertama jauh lebih lambat daripada kerja sebenarnya
  for (let i = 0; i < Math.min(8, k); i++) { at(i); if (performance.now() - t1 > 300) break; }
  const t2 = performance.now(); let done = 0;
  for (let i = 0; i < k; i++) { at(i); done++; if (performance.now() - t2 > 600) break; }   // batas ±0,6 s agar layar tidak tertahan
  const t3 = performance.now();
  ISO_COST = { key, ms: (t3 - t2) / done, prepMs: t1 - t0, n: done, walls: walls.length >> 2, splits: C.splits, fast: C.nWallEnd >= ISO_FAST_MIN_ENDS };
  return ISO_COST;
}
/* biaya graf visibilitas juga DIUKUR: per sel asal, bayangan setiap dinding diraster baris demi baris, sehingga
   biayanya ≈ sel × dinding × baris — denah bangunan murah, kawasan kota dengan ribuan dinding mahal. Beberapa sel
   asal (≤ 16, tersebar) dihitung dengan algoritma yang sama (VisTask) di utas utama; indeks lokal, status VGA tidak diubah. */
var VIS_COST = { key: '', ms: 0, n0: 0, n: 0 };
function visCostSample() {
  const V = S.vga; if (!V || !V.filled) return null;
  const G = V.grid, walls0 = segsByRole('wall');
  let h = walls0.length; for (let i = 0; i < walls0.length; i += 97) h = (h * 31 + Math.round(walls0[i] * 1000)) | 0;
  const key = [V.version, G.s, G.w, G.h, walls0.length, h].join('|');
  if (VIS_COST.key === key) return VIS_COST;
  const cg = []; let i0 = G.w, j0 = G.h, i1 = -1, j1 = -1;
  for (let c = 0; c < V.filled.length; c++) if (V.filled[c]) { cg.push(c); const i = c % G.w, j = (c / G.w) | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  const n = cg.length; if (n < 2) return null;
  const walls = Geo.mergeCollinear(walls0, G.s * 1e-6);
  const c = VisTask.init({ n, w: G.w, s: G.s, x0: G.x0, y0: G.y0, i0, j0, i1, j1, cellGrid: Int32Array.from(cg), segs: walls });
  const k = Math.min(16, n), src = (i) => Math.floor((i + 0.5) * n / k);
  const t0 = performance.now();
  for (let i = 0; i < Math.min(8, k); i++) { VisTask.run(c, src(k - 1 - i), src(k - 1 - i) + 1); if (performance.now() - t0 > 400) break; }   // pemanasan JIT (tidak diukur)
  const t1 = performance.now(); let done = 0;
  for (let i = 0; i < k; i++) { VisTask.run(c, src(i), src(i) + 1); done++; if (performance.now() - t1 > 600) break; }
  VIS_COST = { key, ms: (performance.now() - t1) / done, n0: n, n: done, walls: walls.length >> 2 };
  return VIS_COST;
}
function visSeconds(n) {
  const c = visCostSample();
  if (!c) return VGA_K.vis * n * n;
  // jumlah sel lain (mis. saran ukuran sel lebih besar): baris ∝ √n, jadi biaya per sel asal ∝ √n → total ∝ n^1,5
  return n * (c.ms / 1000) * Math.pow(n / c.n0, 0.5);
}
function isoSeconds(n) {
  const c = isoCostSample();
  // ×1,3: cadangan untuk variasi antarsel dan pemindahan data antar-worker
  return c ? (c.prepMs / 1000) + 1.3 * n * c.ms / 1000 / workersEff() : VGA_K.iso * n / workersEff();
}
/* Through Vision: n sel × sel yang terlihat × panjang garis pandang (± 0,35 × akar jumlah sel, dalam langkah) */
var THRU_NS = 4;   // nanodetik per langkah garis, diukur di Chrome
function thruSeconds(n) { return n * (n * visShare()) * 0.35 * Math.sqrt(n) * THRU_NS * 1e-9; }
/* bagian sel yang saling terlihat: dari graf bila sudah ada, selain itu anggap 0,4 */
function visShare() {
  const V = S.vga, c = V && V.attrs && V.attrs.get('Connectivity');
  if (!c || !V.cellGrid || V.n < 2) return 0.4;
  let s = 0; for (let i = 0; i < c.length; i++) s += c[i]; return s / c.length / V.n;
}
/* apakah kernel WebAssembly SIMD kemungkinan dipakai worker (untuk perkiraan waktu) */
var VK_VALID = null;
function vkLikely(n) {
  if (fastOff()) return false;
  if (VK_VALID === null) { try { const b = vkBytes(true) || vkBytes(false); VK_VALID = !!(b && WebAssembly.validate(b)); } catch (e) { VK_VALID = false; } }
  return VK_VALID && (CAN_SHARE || n * Math.ceil(n / 32) * 4 <= VK.PRIV_MAX);
}
function estimateVGA(n, opt) {
  const tVis = visSeconds(n) / workersEff();
  let t = 0;
  // kernel WebAssembly: BFS ± 4,7×, ukuran lokal ± 6× lebih cepat (diukur 1.29.0, kota 39.559 sel); dipakai faktor hati-hati
  const fg = vkLikely(n) ? 0.3 : 1, fl = vkLikely(n) ? 0.25 : 1;
  if (opt.global) t += fg * VGA_K.glob * n * n * n;
  if (opt.local) t += fl * VGA_K.loc * n * n * n;
  t = t / workersEff() + tVis;
  const tIso = opt.iso ? isoSeconds(n) : 0;
  t += tIso;
  if (opt.thru) t += thruSeconds(n) / workersEff();
  if (opt.metric) t += vpSeconds(n, 'metric');
  if (opt.angular) t += vpSeconds(n, 'angular');
  const mat = n * Math.ceil(n / 32) * 4;
  const copies = CAN_SHARE ? 1 : 1 + Math.min(Pool.size, mat > 400e6 ? 1 : mat > 150e6 ? 2 : mat > 50e6 ? 3 : 99);
  return { t, tIso, tVis, mat, mem: mat * copies };
}
function niceUp(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  for (const f of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (f * e >= x * 0.999) return +(f * e).toPrecision(3);
  return x;
}
function suggestCellSize(n, s, opt) {
  opt = opt || vgaOpts();
  // ukuran "bulat" terkecil yang lebih besar dari sekarang dengan perkiraan terukur (graf + ukuran + isovist) ≤ ± 40 detik
  let last = s;
  for (const f of [1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    const s2 = niceUp(s * f); if (s2 <= last) continue; last = s2;
    if (estimateVGA(Math.max(2, Math.round(n * (s / s2) * (s / s2))), opt).t <= 40) return s2;
  }
  return last;
}
function warnCellCount() {
  const V = S.vga; if (!V) return;
  const n = countFilled(); if (n < 2) return;
  const opt = vgaOpts(), est = estimateVGA(n, opt), s = V.grid.s;
  if (n > maxCells()) toast(`${fmtInt(n)} sel terisi — terlalu banyak untuk VGA di browser (batas ${fmtInt(maxCells())}). Disarankan ukuran sel ${fmtDec(suggestCellSize(n, s))} ${unitLabel()}.`, 'err', 10000);
  else if (est.t > 30) toast(`${fmtInt(n)} sel terisi. Perkiraan waktu VGA ± ${fmtDur(est.t)}. Agar lebih cepat, gunakan ukuran sel ${fmtDec(suggestCellSize(n, s))} ${unitLabel()}.`, 'warn', 9000);
}
function estTable(n, opt) {
  const e = estimateVGA(n, opt), c = opt.iso ? isoCostSample() : null, cv = visCostSample();
  return `<table><tr><td>Jumlah sel</td><td>${fmtInt(n)}</td></tr><tr><td>Perkiraan memori</td><td>± ${fmtBytes(e.mem)}</td></tr><tr><td>Perkiraan waktu</td><td>± ${fmtDur(e.t)}</td></tr>`
    + `<tr><td>… di antaranya graf visibilitas</td><td>± ${fmtDur(e.tVis)}</td></tr>`
    + (opt.iso ? `<tr><td>… di antaranya properti isovist</td><td>± ${fmtDur(e.tIso)}</td></tr>` : '')
    + (cv ? `<tr><td>Dasar perkiraan graf</td><td>${tr(`diukur pada ${cv.n} sel asal contoh: ${fmtDec(+cv.ms.toPrecision(2))} md/sel, ${fmtInt(cv.walls)} garis dinding`)}</td></tr>` : '')
    + (c ? `<tr><td>Dasar perkiraan isovist</td><td>${tr(`diukur pada ${c.n} sel contoh: ${fmtDec(+c.ms.toPrecision(2))} md/sel, ${fmtInt(c.walls)} garis dinding`)}</td></tr>` : '') + `</table>`;
}
/* cek beban sebelum membangun graf; kembalikan true bila boleh lanjut. retry() dipanggil bila grid diganti. */
async function checkVgaBudget(opt, what, retry) {
  const V = S.vga, n = countFilled(), s = V.grid.s, u = unitLabel();
  const est = estimateVGA(n, opt);
  const s2 = suggestCellSize(n, s, opt), n2 = Math.round(n * (s / s2) * (s / s2));
  const e2 = estimateVGA(n2, opt);
  if (n > maxCells()) {
    const v = await ask('Jumlah sel terlalu banyak',
      `Dengan ukuran sel <b>${fmtDec(s)} ${u}</b>, ruang yang diisi berisi terlalu banyak sel untuk ${what} di browser (batas aman ${fmtInt(maxCells())} sel):${estTable(n, opt)}
       Saran: ukuran sel <b>${fmtDec(s2)} ${u}</b> → ± ${fmtInt(n2)} sel, ± ${fmtDur(e2.t)}.<br><small>Hasil VGA umumnya sudah stabil dengan sel 0,3–0,6 m untuk bangunan.</small>`,
      [{ label: 'Batal', value: null }, { label: `Pakai sel ${fmtDec(s2)} ${u} lalu jalankan`, value: 'use', kind: 'primary' }]);
    if (v === 'use') { if (changeGrid(s2)) await retry(); }
    else toast(`${what} tidak dijalankan. Perbesar ukuran sel grid terlebih dahulu.`, 'warn');
    return false;
  }
  if (est.t > 30) {
    const noIso = opt.iso && (est.tIso > 0.25 * est.t || est.tIso > 20) ? estimateVGA(n, Object.assign({}, opt, { iso: false })) : null;
    const btns = [{ label: 'Batal', value: null }, { label: `Pakai sel ${fmtDec(s2)} ${u}`, value: 'use' }];
    if (noIso) btns.push({ label: tr(`Tanpa properti isovist (± ${fmtDur(noIso.t)})`), value: 'noiso' });
    btns.push({ label: `Tetap jalankan (± ${fmtDur(est.t)})`, value: 'run', kind: 'primary' });
    const v = await ask('Perhitungan akan lama',
      `${what} dengan ukuran sel <b>${fmtDec(s)} ${u}</b> diperkirakan cukup berat:${estTable(n, opt)}
       Perkiraan ini tergantung kecepatan komputer. Selama berjalan, pop-up kemajuan tampil dan Anda bisa membatalkan kapan saja.<br><br>
       Alternatif lebih cepat: sel <b>${fmtDec(s2)} ${u}</b> → ± ${fmtInt(n2)} sel, ± ${fmtDur(e2.t)}.`
       + (noIso ? '<br>' + tr(`Atau hilangkan centang <b>Properti isovist</b>: ukuran global dan lokal tetap dihitung (± ${fmtDur(noIso.t)}). Tetap jalankan bila bidang pandang penting untuk studi Anda, mis. jalur evakuasi.`) : ''),
      btns);
    if (v === 'use') { if (changeGrid(s2)) await retry(); return false; }
    if (v === 'noiso') { $('#vgaIso').checked = false; status('Properti isovist tidak dihitung kali ini (centang dihilangkan).'); return true; }
    if (v !== 'run') { toast(`${what} dibatalkan.`, 'warn'); return false; }
  }
  return true;
}
function vgaResetResults() {
  const V = S.vga; if (!V) return;
  V.version++; V.cellGrid = null; V.cellIdx = null; V.matrix = null; V.wmem = null; V.n = 0; V.isoCheck = null;
  V.attrs = new Map(); V.attrNames = []; V.statCache = null; V.orderCache = null; V.imgKey = null;
  S.disp.vga.attr = null;
  if (S.active === 'vga') S.sel.clear();
  stopAgents(true);
}
function countFilled() { const V = S.vga; if (!V) return 0; let n = 0; for (let c = 0; c < V.filled.length; c++) n += V.filled[c]; return n; }
function fillAt(wx, wy, silent) {
  const V = ensureGrid(); if (!V) return;
  const G = V.grid, i = Math.floor((wx - G.x0) / G.s), j = Math.floor((wy - G.y0) / G.s);
  if (i < 0 || j < 0 || i >= G.w || j >= G.h) { if (!silent) toast('Titik berada di luar grid. Klik di dalam denah.'); return; }
  const c = j * G.w + i;
  if (V.blocked[c]) { if (!silent) toast('Sel itu dilewati dinding (ditandai merah samar). Klik sedikit lebih ke dalam ruang.'); return; }
  if (V.filled[c]) { if (!silent) toast('Ruang ini sudah terisi. Klik ruang lain yang belum terisi, atau langsung "Jalankan VGA".'); return; }
  const had = V.attrNames.length > 0;
  const added = Geo.floodFill(G, V.blocked, V.filled, i, j);
  V.seeds.push([wx, wy]);
  vgaResetResults();
  if (!silent) {
    let leak = false;
    for (let x = 0; x < G.w && !leak; x++) if (V.filled[x] || V.filled[(G.h - 1) * G.w + x]) leak = true;
    for (let y = 0; y < G.h && !leak; y++) if (V.filled[y * G.w] || V.filled[y * G.w + G.w - 1]) leak = true;
    if (leak) toast('Isian mencapai tepi grid — kemungkinan ada celah di dinding luar atau Anda mengklik di luar bangunan. Klik "Hapus isian" lalu coba lagi.', 'err', 10000);
    else {
      toast(`${fmtInt(added)} sel terisi. Total ${fmtInt(countFilled())} sel.${had ? ' Hasil VGA sebelumnya dihapus.' : ''} Lanjutkan: klik ruang lain atau "Jalankan VGA".`, 'ok', 6000);
      setTimeout(warnCellCount, 150);
    }
  }
  refreshAll();
}
function clearFill() {
  if (!S.vga || !countFilled()) { toast('Belum ada isian yang bisa dihapus.'); return; }
  S.vga.filled.fill(0); S.vga.seeds = []; vgaResetResults(); refreshAll();
  toast('Isian dan hasil VGA dihapus. Klik "Isi ruang" untuk mengisi lagi.');
}
function vgaIndex() {
  const V = S.vga, G = V.grid;
  if (V.cellGrid) return;
  const cg = [];
  for (let c = 0; c < V.filled.length; c++) if (V.filled[c]) cg.push(c);
  V.cellGrid = Int32Array.from(cg); V.n = cg.length;
  V.cellIdx = new Int32Array(G.w * G.h).fill(-1);
  let i0 = G.w, j0 = G.h, i1 = -1, j1 = -1;
  cg.forEach((c, f) => { V.cellIdx[c] = f; const i = c % G.w, j = (c / G.w) | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; });
  V.bb = { i0, j0, i1, j1 };
  V.px = new Float64Array(V.n); V.py = new Float64Array(V.n);
  cg.forEach((c, f) => { V.px[f] = G.x0 + ((c % G.w) + 0.5) * G.s; V.py[f] = G.y0 + (((c / G.w) | 0) + 0.5) * G.s; });
}
async function ensureMatrix(label) {
  const V = S.vga;
  if (V.matrix && V.matrixVersion === V.version) return;
  label = label || 'Membangun graf visibilitas';
  setProgress(0, label);
  setProgress(null, label + ' — menyiapkan memori…');
  await nextPaint();
  vgaIndex();
  const n = V.n, W = (n + 31) >>> 5, bytes = n * W * 4, G = V.grid;
  if (n < 2) throw new Error('Isi ruang terlebih dahulu (minimal 2 sel).');
  if (bytes > 1.6e9) throw new Error(`Terlalu banyak sel (${fmtInt(n)}). Perbesar ukuran sel grid.`);
  let M;
  // 1.29: bila bisa, matriks dibuat di memori WebAssembly bersama agar kernel SIMD worker membacanya tanpa salinan
  V.wmem = CAN_SHARE && !fastOff() ? vkSharedMatrix(n, W, Pool.size + 1) : null;
  if (V.wmem) M = V.wmem.M;
  else try { M = CAN_SHARE ? new Uint32Array(new SharedArrayBuffer(bytes)) : new Uint32Array(n * W); }
  catch (e) { throw new Error(`Memori tidak cukup untuk graf ${fmtInt(n)} sel (± ${fmtBytes(bytes)}). Perbesar ukuran sel grid.`); }
  const walls = Geo.mergeCollinear(segsByRole('wall'), G.s * 1e-6);
  const data = { n, w: G.w, s: G.s, x0: G.x0, y0: G.y0, i0: V.bb.i0, j0: V.bb.j0, i1: V.bb.i1, j1: V.bb.j1, cellGrid: V.cellGrid, segs: walls, noCull: fastOff() };
  setProgress(0, label);
  let cull = false;
  await Pool.run('vis', data, n, { onResult: (a, b, res) => { M.set(res.rows, a * W); if (res.cull) cull = true; }, onProgress: p => setProgress(p, label) });
  V.matrix = M; V.W = W; V.matrixVersion = V.version; V.fastCull = cull;
}
/* data tambahan untuk kernel WebAssembly bila matriks ada di memori bersama; penghitung slot direset per pekerjaan */
function fastOff() { try { return localStorage.getItem('sr_fast') === 'off'; } catch (e) { return false; } }   // uji banding: cara lama
function vkTaskData(V) {
  if (fastOff()) return { wasm: false };
  const w = V.wmem;
  if (!w || w.M !== V.matrix) return {};
  Atomics.store(new Int32Array(w.mem.buffer), VK.BASE >> 2, 0);
  return { wmem: w.mem, mOff: w.mOff, slotBase: w.slotBase, slotBytes: w.slotBytes, slots: w.slots };
}
function matrixWorkers(V) {
  if (V.wmem && V.wmem.M === V.matrix) return 99;
  if (CAN_SHARE) return 99;
  const b = V.n * V.W * 4;
  return b > 400e6 ? 1 : b > 150e6 ? 2 : b > 50e6 ? 3 : 99;
}
async function runVGA() {
  if (S.busy && !BT.bench) { toast('Masih ada proses berjalan. Tunggu hingga selesai atau klik Batal.', 'warn'); return; }
  if (!S.layers.length) { toast('Buka denah terlebih dahulu (tombol "Buka file" atau menu "Contoh").'); return; }
  if (!segsByRole('wall').length) toast('Tidak ada layer berperan "Dinding" — semua sel akan saling terlihat.', 'warn');
  if (!S.vga || countFilled() < 2) { toast('Isi ruang dulu: alat "Isi ruang" sudah aktif — klik di dalam ruang pada denah, lalu klik "Jalankan VGA" lagi.', 'warn', 7000); setTool('fill'); return; }
  const V = S.vga;
  let opt = vgaOpts();
  const rad = parseRadii($('#vgaRadius').value, false)[0];
  if (!opt.global && !opt.local && !opt.iso && !opt.thru && !opt.metric && !opt.angular) { toast('Centang minimal satu kelompok ukuran (Global, Lokal, Through Vision, Isovist, Metrik, atau Sudut).', 'warn'); return; }
  if (!BT.bench && !(await checkVgaBudget(opt, 'VGA', runVGA))) return;
  opt = vgaOpts();   // pengguna bisa memilih "tanpa properti isovist" di dialog
  const n = countFilled();
  const estAll = BT.bench ? { t: 0, tIso: 0, tVis: 0 } : estimateVGA(n, opt), TK = BT.start(), tStart = performance.now();
  let tIsoReal = 0, tVisReal = 0, isoCheck = null;
  const phases = 2 + (opt.iso ? 1 : 0) + (opt.thru ? 1 : 0) + (opt.metric ? 1 : 0) + (opt.angular ? 1 : 0);
  const radM = vpRadius('#vgaMetricR'), radA = vpRadius('#vgaAngularR');
  let ph = 0;
  const lab = (t) => `Tahap ${++ph}/${phases}: ${t}`;
  const done = await withBusy('Menjalankan VGA', async () => {
    TK.phase('graf');
    { const tv = performance.now(), had = V.matrix && V.matrixVersion === V.version;
      await ensureMatrix(lab('membangun graf visibilitas')); tVisReal = had ? 0 : (performance.now() - tv) / 1000; }
    TK.phase('hitung');
    const N = V.n, W = V.W;
    {
      const keys = ['conn', 'fm', 'sm', 'nc', 'md', 'integ', 'integP', 'integT', 'ent', 'rent', 'control', 'ctrlab', 'clust'];
      const R = {}; keys.forEach(k => R[k] = new Float64Array(N));
      const L = (opt.global || opt.local) ? lab('menghitung ' + [opt.global && 'integrasi', opt.local && 'ukuran lokal'].filter(Boolean).join(' & ')) : lab('connectivity & momen titik');
      setProgress(0, L); V.fastVk = false;
      await Pool.run('vga', Object.assign({ matrix: V.matrix, n: N, W, radius: rad, local: opt.local, global: opt.global, px: V.px, py: V.py, merge: opt.global ? vgaMergeArray(V) : null }, vkTaskData(V)), N, {
        maxWorkers: matrixWorkers(V),
        onResult: (a, b, res) => { keys.forEach(k => R[k].set(res[k], a)); if (res.vk) V.fastVk = true; },
        onProgress: p => setProgress(p, L)
      });
      setAttr(V, 'Connectivity', R.conn);
      setAttr(V, 'Point First Moment', R.fm);
      setAttr(V, 'Point Second Moment', R.sm);
      if (opt.global) {
        const suf = rad > 0 ? ' R' + rad : '';
        setAttr(V, 'Visual Integration [HH]' + suf, R.integ);
        setAttr(V, 'Visual Integration [P-value]' + suf, R.integP);
        setAttr(V, 'Visual Integration [Tekl]' + suf, R.integT);
        setAttr(V, 'Visual Mean Depth' + suf, R.md);
        setAttr(V, 'Visual Node Count' + suf, R.nc);
        setAttr(V, 'Visual Entropy' + suf, R.ent);
        setAttr(V, 'Visual Relativised Entropy' + suf, R.rent);
      }
      if (opt.local) {
        setAttr(V, 'Visual Clustering Coefficient', R.clust);
        setAttr(V, 'Visual Control', R.control);
        setAttr(V, 'Visual Controllability', R.ctrlab);
      }
      S.disp.vga.attr = opt.global ? 'Visual Integration [HH]' + (rad > 0 ? ' R' + rad : '') : opt.local ? 'Visual Clustering Coefficient' : 'Connectivity';
    }
    if (opt.thru) {
      // Through Vision (depthmapX: VGAThroughVision): setiap worker mengembalikan jumlah sebagian, lalu dijumlah
      const thru = new Float64Array(N), L = lab('Through Vision');
      setProgress(0, L);
      await Pool.run('thru', { matrix: V.matrix, n: N, W, w: V.grid.w, h: V.grid.h, cellGrid: V.cellGrid }, N, {
        maxWorkers: matrixWorkers(V),
        onResult: (a, b, res) => { for (let i = 0; i < N; i++) thru[i] += res.thru[i]; },
        onProgress: p => setProgress(p, L)
      });
      setAttr(V, 'Through vision', thru);   // nama kolom sama dengan depthmapX
      if (!opt.global && !opt.local) S.disp.vga.attr = 'Through vision';
    }
    if (opt.iso) {
      const keys = ['area', 'perim', 'compact', 'maxr', 'minr', 'occ', 'drift', 'driftAng'];
      const R = {}; keys.forEach(k => R[k] = new Float64Array(N));
      const L = lab('properti isovist');
      setProgress(0, L);
      const tI = performance.now();
      await Pool.run('iso', { segs: segsByRole('wall'), bbox: planBBox(), px: V.px, py: V.py }, N, {
        onResult: (a, b, res) => keys.forEach(k => R[k].set(res[k], a)),
        onProgress: p => setProgress(p, L)
      });
      tIsoReal = (performance.now() - tI) / 1000;
      // validasi: beberapa sel dihitung ulang dengan metode lama (semua ujung dinding) dan dibandingkan
      TK.phase('lain');   // pemeriksaan ulang sel contoh bukan bagian hitungan ukuran
      setProgress(0.99, tr('Validasi: menghitung ulang sel contoh dengan metode lengkap'));
      isoCheck = isoValidate(R, N);
      TK.phase('hitung');
      setAttr(V, 'Isovist Area', R.area); setAttr(V, 'Isovist Compactness', R.compact);
      setAttr(V, 'Isovist Drift Angle', R.driftAng); setAttr(V, 'Isovist Drift Magnitude', R.drift);
      setAttr(V, 'Isovist Min Radial', R.minr); setAttr(V, 'Isovist Max Radial', R.maxr);
      setAttr(V, 'Isovist Occlusivity', R.occ); setAttr(V, 'Isovist Perimeter', R.perim);
      if (!opt.global && !opt.local && !opt.thru) S.disp.vga.attr = 'Isovist Area';
    }
    // 1.29: VGA metrik dan sudut (depthmapX VGAMetric / VGAAngular), app35_vgaplus.js
    if (opt.metric) { const col = await runVgaPath(V, 'metric', radM, lab('VGA metrik')); if (!opt.global && !opt.local && !opt.thru && !opt.iso) S.disp.vga.attr = col; }
    if (opt.angular) { const col = await runVgaPath(V, 'angular', radA, lab('VGA sudut')); if (!opt.global && !opt.local && !opt.thru && !opt.iso && !opt.metric) S.disp.vga.attr = col; }
    V.mergeStale = false;
    TK.phase('tampil');
    S.active = 'vga';
    setScatterDefaults('vga');
  }, { note: `${fmtInt(n)} sel · ukuran sel ${fmtDec(V.grid.s)} ${unitLabel()} · perkiraan ± ${fmtDur(estAll.t)}` });
  if (done && !BT.bench) {
    const tReal = (performance.now() - tStart) / 1000;
    V.isoCheck = isoCheck;
    logRun('vga', { cells: n, grid: V.grid.s, gw: V.grid.w, gh: V.grid.h, units: S.units || '', radius: rad, global: !!opt.global, local: !!opt.local, iso: !!opt.iso, thru: !!opt.thru,
      secs: +tReal.toFixed(2), estSecs: +estAll.t.toFixed(2), graphSecs: +tVisReal.toFixed(2), graphEstSecs: +estAll.tVis.toFixed(2), isoSecs: opt.iso ? +tIsoReal.toFixed(2) : null, isoEstSecs: opt.iso ? +estAll.tIso.toFixed(2) : null, isoCheck,
      fast: { cull: !!V.fastCull, wasm: !!V.fastVk }, metric: !!opt.metric, angular: !!opt.angular, radM: opt.metric ? radM : undefined, radA: opt.angular ? radA : undefined,
      merges: (S.vgaMerges || []).length || undefined, mergeUsed: V.mergeInfo ? V.mergeInfo.used : undefined });
    const took = await BT.done(TK);
    if (typeof jgAfterVGA === 'function') jgAfterVGA();
    toast(tr(`VGA selesai: ${fmtInt(n)} sel (perkiraan ± ${fmtDur(estAll.t)}).`) + ' ' + took + ' ' + tr('Pilih atribut lain di panel kanan "Tampilan". Saran berikutnya ada di panel 2: isovist titik, animasi isovist, dan J-graph.'), 'ok', 9000);
    if (isoCheck) setTimeout(() => toast(isoCheck.ok
      ? (isoCheck.fast ? tr(`Validasi isovist (metode cepat): ${isoCheck.n} sel contoh dihitung ulang dengan metode lengkap — selisih relatif maks. ${isoCheck.maxRel.toExponential(1)} (batas 10⁻⁴).`)
        : tr(`Validasi isovist: denah kecil dihitung langsung dengan metode lengkap; ${isoCheck.n} sel contoh dicek ulang — selisih ${isoCheck.maxRel.toExponential(1)}.`))
      : tr(`Validasi isovist: selisih ${isoCheck.maxRel.toExponential(1)} pada ${isoCheck.worst} melebihi batas 10⁻⁴. Hasil tetap disimpan; mohon laporkan denah ini.`), isoCheck.ok ? 'ok' : 'warn', 9000), 900);
    refreshAll();
  }
}
/* validasi properti isovist: ≤ 12 sel tersebar dihitung ulang dengan metode lama (sinar ke SEMUA ujung dinding)
   pada dinding yang sama, lalu kedelapan ukuran dibandingkan. Batas: selisih relatif 10⁻⁴ (seperti uji
   kesesuaian depthmapX); oklusivitas dibandingkan relatif terhadap keliling. */
function isoValidate(R, N) {
  const V = S.vga, { walls, bb } = isoWallsAndBox();
  const C = isoPrep(walls, bb), k = Math.min(12, N);
  const names = { area: 'Isovist Area', perim: 'Isovist Perimeter', maxr: 'Isovist Max Radial', minr: 'Isovist Min Radial', occ: 'Isovist Occlusivity', drift: 'Isovist Drift Magnitude' };
  let maxRel = 0, worst = '';
  const cells = [];
  for (let i = 0; i < k; i++) {
    const f = Math.floor((i + 0.5) * N / k);
    const r = isoRefMeasures(C, V.px[f], V.py[f]);
    const ref = { area: r.area, perim: r.per, maxr: r.maxr, minr: r.minr, occ: r.occ, drift: r.driftMag };
    for (const key in ref) {
      const scale = key === 'occ' || key === 'drift' ? Math.max(1, r.per) : Math.max(1e-9, Math.abs(ref[key]));
      const d = Math.abs(ref[key] - R[key][f]) / scale;
      if (d > maxRel) { maxRel = d; worst = names[key]; }
    }
    cells.push(f);
  }
  return { n: k, maxRel, worst, ok: maxRel <= 1e-4, cells, fast: C.nWallEnd >= ISO_FAST_MIN_ENDS, ends: C.nWallEnd };
}
function selectionList() {
  const arr = Array.from(S.sel);
  return arr;
}
async function vgaStepDepth(kind) {
  const V = S.vga;
  const name = kind === 'visual' ? 'Visual step depth' : kind === 'metric' ? 'Metric step depth' : 'Angular step depth';
  if (S.busy && !BT.bench) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (!V || countFilled() < 2) { toast('Isi ruang dan jalankan VGA dulu.', 'warn'); return; }
  if (S.active !== 'vga') { setActive('vga'); toast('Peta VGA dibuka. Klik sel (atau Shift+seret area) sebagai titik asal, lalu klik "' + name + '" lagi.', 'warn', 7000); return; }
  if (!V.cellIdx || !S.sel.size) { toast('Pilih titik asal dulu: alat Pilih (V), klik sel di peta VGA (Shift+seret untuk area), lalu klik "' + name + '" lagi.', 'warn', 7000); setTool('select'); return; }
  if (!BT.bench && (!V.matrix || V.matrixVersion !== V.version) && !(await checkVgaBudget({}, name, () => vgaStepDepth(kind)))) return;
  const nSel = S.sel.size, TK = BT.start();
  const ok = await withBusy(name, async () => {
    TK.phase('graf');
    await ensureMatrix();
    TK.phase('hitung');
    setProgress(null, 'Menghitung kedalaman dari ' + fmtInt(nSel) + ' sel…');
    await nextPaint();
    const n = V.n, W = V.W, M = V.matrix, G = V.grid;
    if (kind === 'visual') {
      // BFS langkah visual; pasangan gabung antarlantai mendapat langkah yang sama (VGAVisualGlobalDepth depthmapX, app35)
      const dep = vpVisualStep(V, selectionList());
      setAttr(V, 'Visual Step Depth', dep); TK.phase('tampil'); S.disp.vga.attr = 'Visual Step Depth';
      logRun('vgaStep', { kind, origins: nSel, col: 'Visual Step Depth' });
      return;
    }
    // metric / angular: Dijkstra pada graf visibilitas seperti depthmapX (VGAMetricDepth / VGAAngularDepth):
    // perluasan hanya dari titik asal dan dari sel di/dekat dinding; mesin vpSearch (worker.js), app35_vgaplus.js
    const roots = selectionList(), R = vpStepDepth(V, kind, roots);
    TK.phase('tampil');
    if (kind === 'metric') {
      setAttr(V, 'Metric Step Shortest-Path Angle', R.ang);
      setAttr(V, 'Metric Step Shortest-Path Length', R.len);
      if (R.sl) setAttr(V, 'Metric Straight-Line Distance', R.sl);
      S.disp.vga.attr = 'Metric Step Shortest-Path Length';
    } else {
      setAttr(V, 'Angular Step Depth', R.ang); S.disp.vga.attr = 'Angular Step Depth';
    }
  });
  if (ok && !BT.bench) { if (kind !== 'visual') logRun('vgaStep', { kind, origins: nSel, col: kind === 'metric' ? 'Metric Step Shortest-Path Length' : 'Angular Step Depth' }); const took = await BT.done(TK); toast(tr(`${name} dihitung dari ${fmtInt(nSel)} sel terpilih.`) + ' ' + took, 'ok'); }
}

/* ---------------- Isovist titik ---------------- */
function isovistAt(wx, wy) {
  const walls = segsByRole('wall');
  if (!S.layers.length) { toast('Buka denah terlebih dahulu.'); return; }
  if (!walls.length) { toast('Tidak ada layer berperan "Dinding" — isovist butuh dinding sebagai penghalang.', 'warn'); return; }
  const t0 = performance.now();
  const r = Geo.isovist(wx, wy, walls, planBBox());
  if (typeof ALOG !== 'undefined') ALOG.instant('iso', performance.now() - t0, { x: +wx.toFixed(3), y: +wy.toFixed(3), area: r.area, perimeter: r.perimeter });   // log aplikasi
  S.iso = Object.assign(r, { px: wx, py: wy }); S.isoHide = false;
  refreshSelection();
  status(`Isovist: luas ${fmt(r.area)}${S.units ? ' ' + S.units + '²' : ''}, keliling ${fmt(r.perimeter)}. Detail di panel kanan "Terpilih".`);
}

/* ---------------- Axial ---------------- */
async function runAxial() {
  const lines = segsByRole('axial');
  if (S.busy && !BT.bench) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (!S.layers.length) { toast('Buka denah atau contoh "Jaringan jalan" terlebih dahulu.'); return; }
  if (!lines.length) { toast('Belum ada garis axial. Ubah peran layer garis axial menjadi "Axial / As jalan" di panel kiri, atau gambar garis axial (tombol ✎).', 'err', 9000); openStep('stepPlan'); return; }
  const tol = readNum('axTol', { label: 'Toleransi sambungan', min: 0, example: '0 atau 0,05' });
  if (tol === null) return;
  // pemeriksaan kesiapan jaringan (app20_netcheck.js): data salah → hasil salah; keputusan tetap di tangan pengguna
  if (!BT.bench && typeof netGuard === 'function' && !(await netGuard('axial'))) return;
  const radii = parseRadii($('#axRadii').value, false);
  const choice = $('#axChoice').checked, mode = $('#axChoiceMode').value, local = $('#axLocal').checked, full = $('#axFull').checked, compat = $('#axCompat').checked;
  let resultMsg = null;
  const TK = BT.start();
  await withBusy('Analisis axial', async (prog) => {
    TK.phase('graf');
    const N = lines.length / 4;
    prog(null, `Mencari perpotongan ${fmtInt(N)} garis…`);
    await nextPaint();
    const LK = resolveLinks(lines);
    const G = Geo.axialGraph(lines, tol, LK);
    TK.phase('hitung');
    prog(0, `Menghitung kedalaman${choice ? ' & choice' : ''} (${radii.map(r => r > 0 ? 'R' + r : 'Rn').join(', ')})`);
    const nr = radii.length, keys = ['td', 'nc', 'ent', 'rent', 'harm', 'intens', 'maxd'];
    const A = {}; keys.forEach(k => A[k] = radii.map(() => new Float64Array(N)));
    const ctrlab = new Float64Array(N), ch = radii.map(() => new Float64Array(N));
    const official = choice && mode === 'official';
    await Pool.run('axial', { N, adjStart: G.st, adj: G.adj, radii, choice, choiceMode: mode }, N, {
      maxWorkers: official ? 1 : 99, chunksPerWorker: official ? 1 : 6,
      onResult: (a, b, res) => {
        for (let q = 0; q < nr; q++) keys.forEach(k => A[k][q].set(res[k][q], a));
        ctrlab.set(res.ctrlab, a);
        if (choice) for (let q = 0; q < nr; q++) { const src = res.choice[q], dst = ch[q]; for (let i = 0; i < N; i++) dst[i] += src[i]; }
      }, onProgress: prog
    });
    const sig = geomSig(lines, [tol, linkSignature()]);
    const reuse = S.axial && S.axial.sig === sig;
    const M = reuse ? Object.assign(S.axial, { stale: false, choiceMode: mode, st: G.st, adj: G.adj }) : { lines: Float64Array.from(lines), st: G.st, adj: G.adj, N, tol, attrs: new Map(), attrNames: [], stale: false, choiceMode: mode, sig };
    if (reuse && M.statCache) M.statCache.clear(); if (reuse && M.orderCache) M.orderCache.clear();
    const deg = new Float64Array(N), len = new Float64Array(N), ctl = new Float64Array(N).fill(NaN);
    for (let i = 0; i < N; i++) { deg[i] = G.st[i + 1] - G.st[i]; len[i] = Math.hypot(lines[4 * i + 2] - lines[4 * i], lines[4 * i + 3] - lines[4 * i + 1]); }
    for (let i = 0; i < N; i++) { if (!deg[i]) continue; let c = 0; for (let e = G.st[i]; e < G.st[i + 1]; e++) c += 1 / deg[G.adj[e]]; ctl[i] = c; }
    setAttr(M, 'Connectivity', deg); setAttr(M, 'Line Length', len);
    if (local) { setAttr(M, 'Control', ctl); setAttr(M, 'Controllability', ctrlab); }
    // urutan kolom per radius mengikuti depthmapX
    for (let q = 0; q < nr; q++) {
      const suf = radii[q] > 0 ? ' R' + radii[q] : '';
      const td = A.td[q], nc = A.nc[q];
      const mk = (fn) => { const o = new Float64Array(N); for (let i = 0; i < N; i++) o[i] = fn(td[i], nc[i], i); return o; };
      const ra = mk((t, n) => { const md = t / (n - 1); return n > 2 && md > 1 ? 2 * (md - 1) / (n - 2) : NaN; });
      // garis tanpa sambungan (Node Count = 1): depthmapX menulis "kosong" (−1) untuk Choice dan Total Depth;
      // di sini NaN (sel kosong di CSV), agar tidak terbaca sebagai nilai 0 yang sah (validasi Tahap B, 1.17.0)
      const iso = (arr) => { const o = Float64Array.from(arr); for (let i = 0; i < N; i++) if (nc[i] <= 1) o[i] = NaN; return o; };
      if (choice) {
        setAttr(M, 'Choice' + suf, iso(ch[q]));
        setAttr(M, 'Choice [Norm]' + suf, mk((t, n, i) => n > 2 ? 2 * ch[q][i] / ((n - 1) * (n - 2)) : NaN));
      }
      setAttr(M, 'Entropy' + suf, A.ent[q]);
      setAttr(M, 'Integration [HH]' + suf, mk((t, n, i) => isFinite(ra[i]) ? dValue(n) / ra[i] : NaN));
      // depthmapX 0.8.0: kolom P-value berisi nilai [HH] (bug yang sudah diperbaiki di kode sumber terbaru)
      setAttr(M, 'Integration [P-value]' + suf, mk((t, n, i) => isFinite(ra[i]) ? (compat ? dValue(n) : pValue(n)) / ra[i] : NaN));
      setAttr(M, 'Integration [Tekl]' + suf, mk((t, n, i) => isFinite(ra[i]) && t - n + 1 > 1 ? teklInteg(n, t) : NaN));
      setAttr(M, 'Intensity' + suf, A.intens[q]);
      setAttr(M, 'Harmonic Mean Depth' + suf, A.harm[q]);
      setAttr(M, 'Mean Depth' + suf, mk((t, n) => n > 1 ? t / (n - 1) : NaN));
      setAttr(M, 'Node Count' + suf, nc);
      setAttr(M, 'Relativised Entropy' + suf, A.rent[q]);
      if (full) {
        // master: kedalaman terdalam yang tercapai; 0.8.0: radius, atau kedalaman terdalam + 1 untuk radius n
        setAttr(M, 'RA [Penn]' + suf, mk((t, n, i) => { if (!isFinite(ra[i])) return NaN; const dmin = n - 1, dmax = palmtree(n, compat ? (radii[q] > 0 ? radii[q] : A.maxd[q][i] + 1) : A.maxd[q][i]); return dmax !== dmin ? (dmax - t) / (dmax - dmin) : NaN; }));
        setAttr(M, 'RA' + suf, ra);
        setAttr(M, 'RRA' + suf, mk((t, n, i) => isFinite(ra[i]) ? ra[i] / dValue(n) : NaN));
        setAttr(M, 'Total Depth' + suf, iso(td));
      }
    }
    const comp = components(N, G.st, G.adj);
    M.components = comp;
    const sufMain = radii[0] > 0 ? ' R' + radii[0] : '';
    M.intel = pearsonR2(deg, M.attrs.get('Integration [HH]' + sufMain));
    TK.phase('tampil');
    if (typeof pathTagModel === 'function') pathTagModel(M, 'axial');   // kolom "Added Line" (app21_sirkulasi.js)
    S.axial = M; S.sel.clear(); S.active = 'axial';
    S.disp.axial.attr = 'Integration [HH]' + sufMain;
    setScatterDefaults('axial');
    let msg = `Axial selesai: ${N} garis.`;
    if (comp > 1) msg += ` Perhatian: peta terpecah menjadi ${comp} kelompok yang tidak tersambung — cek garis yang tidak bersentuhan (naikkan toleransi bila perlu).`;
    logRun('axial', { lines: N, tol, radii: radii.slice(), choice, mode, local, full, compat, links: LK.links.length, unlinks: LK.unlinks.size, components: comp, intel: M.intel && M.intel.r2 });
    resultMsg = [msg, comp > 1 ? 'warn' : 'ok', comp > 1 ? 10000 : 5000];
    if (S.disp.axial.lw < 1.5) S.disp.axial.lw = 2;
  }, { note: tr(`${fmtInt(lines.length / 4)} garis`) + ' · radius ' + radii.map(r => r > 0 ? r : 'n').join(', ') + (choice ? ' · choice ' + tr(mode === 'official' ? 'seperti depthmapX' : 'eksak') : '') });
  if (resultMsg && !BT.bench) { const took = await BT.done(TK); toast(tr(resultMsg[0]) + ' ' + took, resultMsg[1], resultMsg[2]); }
  zoomFitIfEmptyView();
}
function components(N, st, adj) {
  const seen = new Uint8Array(N); let comp = 0;
  for (let s = 0; s < N; s++) {
    if (seen[s]) continue; comp++;
    const q = [s]; seen[s] = 1;
    while (q.length) { const u = q.pop(); for (let e = st[u]; e < st[u + 1]; e++) { const v = adj[e]; if (!seen[v]) { seen[v] = 1; q.push(v); } } }
  }
  return comp;
}
async function axialStepDepth() {
  const M = S.axial;
  if (!M) { toast('Jalankan analisis axial terlebih dahulu.', 'warn'); return; }
  if (S.active !== 'axial') { setActive('axial'); toast('Peta Axial dibuka. Klik garis asal, lalu klik "Step depth" lagi.', 'warn'); return; }
  if (!S.sel.size) { toast('Pilih garis asal dulu: klik garis di peta Axial (Shift+klik untuk beberapa), lalu klik "Step depth" lagi.', 'warn', 7000); setTool('select'); return; }
  const TK = BT.start(), nSel = S.sel.size; TK.phase('hitung');
  const dep = new Float64Array(M.N).fill(NaN);
  let fr = selectionList(); fr.forEach(i => dep[i] = 0);
  let d = 0;
  while (fr.length) { d++; const nx = []; for (const u of fr) for (let e = M.st[u]; e < M.st[u + 1]; e++) { const v = M.adj[e]; if (isNaN(dep[v])) { dep[v] = d; nx.push(v); } } fr = nx; }
  setAttr(M, 'Step Depth', dep); TK.phase('tampil'); S.disp.axial.attr = 'Step Depth'; refreshAll();
  if (!BT.bench) { const took = await BT.done(TK); toast(tr(`Step depth dihitung dari ${nSel} garis terpilih.`) + ' ' + took, 'ok'); }
}
function zoomFitIfEmptyView() { const bb = contentBBox(); if (bb && (S.view.k === 1 && S.view.cx === 0)) zoomFit(); }

/* ---------------- Segmen ---------------- */
function radiusText(type, r) {
  if (!(r > 0)) return '';
  if (type === 'steps') return ' R' + Math.round(r) + ' step';
  const f = r > 100 ? r.toFixed(0) : r < 0.1 ? r.toFixed(4) : r.toFixed(2);
  return ' R' + f + (type === 'metric' ? ' metric' : '');
}
const SEG_TYPES = { tulip: 'Tulip', angular: 'Sudut penuh', topological: 'Topologis', metric: 'Metrik' };
function segBaseWeights(M) {
  const out = new Map();
  if (M) for (const n of M.attrNames) out.set(n, M.attrs.get(n));
  return out;
}
function refreshSegWeightOptions() {
  const sel = $('#segWeightBy'); if (!sel) return;
  const cur = sel.value || 'Segment Length';
  const names = S.seg && !S.seg.stale ? S.seg.attrNames.slice() : ['Segment Length', 'Connectivity', 'Angular Connectivity'];
  if (!names.includes('Segment Length')) names.unshift('Segment Length');
  sel.innerHTML = names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  sel.value = names.includes(cur) ? cur : 'Segment Length';
}
function syncSegType() {
  const t = $('#segType').value, tulip = t === 'tulip';
  $('#segBinsRow').hidden = !tulip; $('#segRadTypeRow').hidden = !tulip;
  $('#segChoiceRow').hidden = !tulip; $('#segChoiceModeRow').hidden = !tulip;
  $('#segWRow').hidden = !tulip; $('#segWByRow').hidden = !tulip;
  $('#segRadNote').textContent = t === 'angular' ? 'satuan sudut (90° = 1), mis. n,1,2' : t === 'tulip' ? 'n = global' : 'meter; n = global (1 radius = 1 kali hitung)';
}
/* pengaturan pembentukan peta segmen dari panel 4 (null bila ada isian salah) */
function segMapOpts() {
  const src = $('#segSrc').value;
  let stub = 0;
  if (src === 'axial' && $('#segStubOn').checked) { const v = readNum('segStub', { label: 'Hapus stub', min: 0, max: 100, example: '40' }); if (v === null) return null; stub = v / 100; }
  const split = src === 'axial' ? true : $('#segSplit').checked;
  // as jalan: gabungkan potongan segaris (titik sambung semu + Douglas–Peucker, lihat Geo.mergeChains)
  let merge = null;
  if (src === 'centre' && $('#segMergeOn').checked) { const v = readNum('segMerge', { label: 'Simpangan maks. penggabungan', min: 0, example: '1' }); if (v === null) return null; merge = v; }
  const probe = src === 'centre' && merge === null ? (() => { const v = parseFloat(String($('#segMerge').value).replace(',', '.')); return v >= 0 ? v : 1; })() : null;
  const tol = readNum('axTol', { label: 'Toleransi sambungan', min: 0, example: '0 atau 0,05' });
  if (tol === null) return null;
  return { src, stub, split, merge, probe, tol };
}
/* garis → peta segmen; peta yang sama dipakai ulang bila garis dan pengaturannya tidak berubah */
function segMakeMap(lines, o, LK) {
  const { src, stub, split, merge, probe, tol } = o;
  const sig = geomSig(lines, [src, stub, split, tol, linkSignature(), 'orient-dmx'].concat(merge !== null ? ['merge', merge] : []));
  let M;
  if (S.seg && S.seg.sig === sig) {
    M = S.seg; M.stale = false; if (M.statCache) M.statCache.clear(); if (M.orderCache) M.orderCache.clear();
  } else {
    const SM = Geo.buildSegmentMap(lines, { tol, stubPct: stub, split, unlinks: LK.unlinks, merge, probe });
    if (!SM.N) throw new Error('Peta segmen kosong.');
    M = Object.assign(SM, { attrs: new Map(), attrNames: [], stale: false, src, stub, split, tol, sig, merge });
    const N0 = SM.N, angConn = new Float64Array(N0), conn = new Float64Array(N0);
    for (let i = 0; i < N0; i++) for (const st of [2 * i, 2 * i + 1]) for (let e = SM.outStart[st]; e < SM.outStart[st + 1]; e++) { conn[i]++; angConn[i] += SM.outX[e]; }
    setAttr(M, 'Angular Connectivity', angConn);
    setAttr(M, 'Axial Line Ref', Float64Array.from(SM.parent));
    setAttr(M, 'Connectivity', conn);
    setAttr(M, 'Segment Length', Float64Array.from(SM.len));
  }
  return M;
}
async function runSeg() {
  const lines = segsByRole('axial');
  if (S.busy && !BT.bench) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (!S.layers.length) { toast('Buka denah atau contoh "Jaringan jalan" terlebih dahulu.'); return; }
  if (!lines.length) { toast('Belum ada garis axial / as jalan. Ubah peran layer menjadi "Axial / As jalan" di panel kiri.', 'err', 9000); openStep('stepPlan'); return; }
  const at = $('#segType').value, mo = segMapOpts();
  if (!mo) return;
  if (!BT.bench && typeof netGuard === 'function' && !(await netGuard('seg'))) return;
  let bins = 1024;
  if (at === 'tulip') { const v = readNum('segBins', { label: 'Tulip bins', min: 4, max: 1024, int: true, example: '1024' }); if (v === null) return; bins = v; }
  const rtype = at === 'tulip' ? $('#segRadType').value : at === 'angular' ? 'angular' : 'metric';
  const radii = parseRadii($('#segRadii').value, true);
  const choice = at === 'tulip' ? $('#segChoice').checked : at !== 'angular', mode = $('#segChoiceMode').value;
  const weighted = at === 'tulip' && $('#segWeighted').checked, wName = weighted ? $('#segWeightBy').value : null;
  let resultMsg = null;
  const TK = BT.start();
  await withBusy('Analisis segmen', async (prog) => {
    TK.phase('graf');
    prog(null, `Memotong ${fmtInt(lines.length / 4)} garis menjadi segmen…`);
    await nextPaint();
    const LK = resolveLinks(lines);
    const M = segMakeMap(lines, mo, LK), { src, stub, split, merge, tol } = mo;
    TK.phase('hitung');
    const N = M.N, nr = radii.length;
    let weights = null;
    if (weighted) { weights = M.attrs.get(wName) || (BT.bench && BT.segWeights && BT.segWeights.length === N ? BT.segWeights : null); if (!weights) throw new Error(`Kolom bobot "${wName}" tidak ada di peta segmen ini.`); }
    prog(0, `${SEG_TYPES[at]}: ${fmtInt(N)} segmen (${radii.map(r => r > 0 ? 'R' + r : 'Rn').join(', ')})`);
    const data = { N, len: M.len, outStart: M.outStart, outTo: M.outTo, outX: M.outX, inStart: M.inStart, inFrom: M.inFrom, inX: M.inX, parent: M.parent,
      radii, choice, choiceMode: mode, radiusType: rtype, analysis: at, bins, weights };
    const R = {};
    const alloc = (k, n) => { R[k] = Array.from({ length: n }, () => new Float64Array(N)); };
    let first = null, order = radii;
    if (at === 'tulip') {
      ['td', 'nc', 'tw', 'twd', 'ch', 'chw'].forEach(k => alloc(k, nr));
      await Pool.run('seg', data, N, {
        onResult: (a, b, res) => {
          for (let q = 0; q < nr; q++) {
            R.td[q].set(res.td[q], a); R.nc[q].set(res.nc[q], a); R.tw[q].set(res.tw[q], a); R.twd[q].set(res.twd[q], a);
            if (choice) { const s1 = res.choice[q], d1 = R.ch[q]; for (let i = 0; i < N; i++) d1[i] += s1[i]; }
            if (choice && weighted) { const s2 = res.choiceW[q], d2 = R.chw[q]; for (let i = 0; i < N; i++) d2[i] += s2[i]; }
          }
        }, onProgress: prog
      });
      const T = 'T' + bins;
      for (let q = 0; q < nr; q++) {
        const suf = radiusText(rtype, radii[q]);
        const TD = R.td[q], NC = R.nc[q];
        const integ = new Float64Array(N), nain = new Float64Array(N), tdo = new Float64Array(N);
        for (let i = 0; i < N; i++) {
          tdo[i] = NC[i] > 1 ? TD[i] : NaN;
          integ[i] = TD[i] > 1e-9 ? NC[i] * NC[i] / TD[i] : NaN;
          // NAIN = NC^1.2 / (TD + 2) — Hillier, Yang & Turner (2012) Normalising least angle choice in
          // Depthmap. Journal of Space Syntax 3(2): 155–193
          nain[i] = Math.pow(NC[i], 1.2) / (TD[i] + 2);
        }
        if (choice) setAttr(M, T + ' Choice' + suf, R.ch[q]);
        setAttr(M, T + ' Integration' + suf, integ);
        setAttr(M, T + ' Node Count' + suf, NC);
        setAttr(M, T + ' Total Depth' + suf, tdo);
        if (weighted) {
          const tw = R.tw[q], twd = R.twd[q], wi = new Float64Array(N), wtd = new Float64Array(N), twt = new Float64Array(N);
          for (let i = 0; i < N; i++) {
            const ok = NC[i] > 1;
            wtd[i] = ok ? twd[i] : NaN; twt[i] = ok ? tw[i] : NaN;
            wi[i] = TD[i] > 1e-9 ? tw[i] * tw[i] / twd[i] : NaN;
          }
          if (choice) setAttr(M, `${T} Choice [${wName} Wgt]${suf}`, R.chw[q]);
          setAttr(M, `${T} Integration [${wName} Wgt]${suf}`, wi);
          setAttr(M, `${T} Total Depth [${wName} Wgt]${suf}`, wtd);
          setAttr(M, `${T} Total ${wName}${suf}`, twt);
        }
        if (choice) {
          const nach = new Float64Array(N);
          // NACH = log(CH + 1) / log(TD + 3) — Hillier, Yang & Turner (2012), JOSS 3(2): 155–193
          for (let i = 0; i < N; i++) nach[i] = Math.log(R.ch[q][i] + 1) / Math.log(TD[i] + 3);
          setAttr(M, 'NACH' + suf, nach);
          if (!first) first = 'NACH' + suf;
        }
        setAttr(M, 'NAIN' + suf, nain);
        if (!first) first = 'NAIN' + suf;
      }
    } else if (at === 'angular') {
      order = radii.filter(r => r > 0).sort((x, y) => x - y); if (radii.some(r => !(r > 0))) order.push(-1);
      const no = order.length;
      ['md', 'nc', 'tdep'].forEach(k => alloc(k, no));
      await Pool.run('seg', data, N, {
        onResult: (a, b, res) => { for (let q = 0; q < no; q++) { R.md[q].set(res.md[q], a); R.nc[q].set(res.nc[q], a); R.tdep[q].set(res.tdep[q], a); } },
        onProgress: prog
      });
      for (let q = 0; q < no; q++) {
        const suf = radiusText('angular', order[q]);
        setAttr(M, 'Angular Mean Depth' + suf, R.md[q]);
        setAttr(M, 'Angular Node Count' + suf, R.nc[q]);
        setAttr(M, 'Angular Total Depth' + suf, R.tdep[q]);
        first = 'Angular Mean Depth' + suf;
      }
    } else {
      ['md', 'wmd', 'td', 'total', 'wtotal', 'ch', 'chw'].forEach(k => alloc(k, nr));
      await Pool.run('seg', data, N, {
        onResult: (a, b, res) => {
          for (let q = 0; q < nr; q++) {
            for (const k of ['md', 'wmd', 'td', 'total', 'wtotal']) R[k][q].set(res[k][q], a);
            const c1 = res.choice[q], c2 = res.choiceW[q], d1 = R.ch[q], d2 = R.chw[q];
            for (let i = 0; i < N; i++) { d1[i] += c1[i]; d2[i] += c2[i]; }
          }
        }, onProgress: prog
      });
      const P = at === 'topological' ? 'Topological ' : 'Metric ';
      for (let q = 0; q < nr; q++) {
        const suf = radii[q] > 0 ? ' R' + radii[q].toFixed(0) + ' metric' : '';
        setAttr(M, P + 'Choice' + suf, R.ch[q]);
        setAttr(M, P + 'Choice [SLW]' + suf, R.chw[q]);
        setAttr(M, P + 'Mean Depth' + suf, R.md[q]);
        setAttr(M, P + 'Mean Depth [SLW]' + suf, R.wmd[q]);
        setAttr(M, P + 'Total Depth' + suf, R.td[q]);
        setAttr(M, P + 'Total Nodes' + suf, R.total[q]);
        setAttr(M, P + 'Total Length' + suf, R.wtotal[q]);
        if (!first) first = P + 'Choice' + suf;
      }
    }
    TK.phase('tampil');
    if (typeof pathTagModel === 'function') pathTagModel(M, 'seg');   // kolom "Added Line" (app21_sirkulasi.js)
    S.seg = M; S.sel.clear(); S.active = 'seg';
    S.disp.seg.attr = first;
    logRun('seg', { N, lines: lines.length / 4, src, stub, split, tol, merge, pieces: M.mergeInfo ? M.mergeInfo.pieces : null, at, bins, rtype, radii: radii.slice(), choice, mode, weighted, wName, unlinks: LK.unlinks.size });
    setScatterDefaults('seg');
    if (!BT.bench) refreshSegWeightOptions();
    resultMsg = tr(`Analisis segmen (${SEG_TYPES[at]}) selesai: ${fmtInt(N)} segmen. Atribut ditampilkan: ${first}.`) + (LK.unlinks.size ? ' ' + tr(`${LK.unlinks.size} unlink diterapkan.`) : '') + (LK.links.length ? ' ' + tr('Catatan: link manual hanya berlaku untuk peta axial, tidak untuk peta segmen.') : '');
  }, { note: [tr(`${fmtInt(lines.length / 4)} garis`), tr(SEG_TYPES[at]) + (at === 'tulip' ? ' ' + bins + ' bin' : ''), 'radius ' + tr(({ metric: 'metrik', steps: 'langkah', angular: 'sudut' })[rtype]) + ' ' + radii.map(r => r > 0 ? r : 'n').join(', '), at === 'tulip' && choice ? 'choice ' + tr(mode === 'official' ? 'seperti depthmapX' : 'eksak') : ''].filter(Boolean).join(' · ') });
  if (BT.bench) return;
  if (resultMsg) { const took = await BT.done(TK); toast(resultMsg + ' ' + took, 'ok', 6000); }
  const M2 = S.seg;
  if (resultMsg && M2 && M2.mergeInfo) status(tr(`Penggabungan: ${fmtInt(M2.mergeInfo.pieces)} potongan as jalan → ${fmtInt(M2.mergeInfo.segs)} segmen (${fmtInt(M2.mergeInfo.joined)} sambungan semu digabung, simpangan maks. ${fmt(M2.mergeInfo.eps)}).`));
  else if (resultMsg && M2 && M2.src === 'centre' && M2.probe > 0) setTimeout(() => toast(tr(`Ada ${fmtInt(M2.probe)} sambungan semu: satu jalan terpecah menjadi beberapa segmen walaupun tidak ada persimpangan. Centang "Gabungkan potongan jalan segaris" di panel 4, lalu jalankan ulang agar satu jalan lurus menjadi satu segmen.`), 'warn', 12000), 6200);
}
/* step depth segmen: port langsung dari depthmapX (lihat worker.js, segStepDepthOfficial) */
function segStepDepth(kind, colName) {
  kind = kind || 'angular';
  const M = S.seg;
  const name = { angular: 'Angular step depth', topological: 'Topological step depth', metric: 'Metric step depth' }[kind];
  if (!M) { toast('Jalankan analisis segmen terlebih dahulu.', 'warn'); return null; }
  if (S.active !== 'seg') { setActive('seg'); toast('Peta Segmen dibuka. Klik segmen asal, lalu klik "' + name + '" lagi.', 'warn'); return null; }
  if (!S.sel.size) { toast('Pilih segmen asal dulu: klik segmen di peta (Shift+klik untuk beberapa), lalu klik "' + name + '" lagi.', 'warn', 7000); setTool('select'); return null; }
  const TK = BT.start(); TK.phase('hitung');
  const dep = segStepDepthOfficial({ N: M.N, len: M.len, outStart: M.outStart, outTo: M.outTo, outX: M.outX, parent: M.parent }, Array.from(S.sel), kind);
  const col = colName || { angular: 'Angular Step Depth', topological: 'Topological Step Depth', metric: 'Metric Step Depth' }[kind];
  setAttr(M, col, dep); TK.phase('tampil'); S.disp.seg.attr = col;
  logRun('segStep', { kind, origins: S.sel.size, col });
  refreshAll();
  const unreached = dep.reduce((c, v) => c + (isFinite(v) ? 0 : 1), 0);
  const msg = (tr(`${name} dihitung dari ${S.sel.size} segmen terpilih → kolom "${col}".`) + (unreached ? ' ' + tr(`${fmtInt(unreached)} segmen tidak terjangkau (jaringan terpisah).`) : ''));
  if (!BT.bench) BT.done(TK).then(took => toast(msg + ' ' + took, 'ok', 6000));
  return col;
}

/* ---------------- Agen ---------------- */
/* isian panel agen → parameter simulasi (null bila ada isian salah) */
function agentParams() {
  const rate = readNum('agRate', { label: 'Laju pelepasan agen', min: 0.0001, max: 50, example: '0,1' }); if (rate === null) return null;
  const total = readNum('agSteps', { label: 'Total langkah waktu', min: 10, max: 1e6, int: true, example: '5000' }); if (total === null) return null;
  const life = readNum('agLife', { label: 'Umur agen', min: 5, max: 1e6, int: true, example: '1000' }); if (life === null) return null;
  const turn = readNum('agTurn', { label: 'Langkah sebelum belok', min: 1, max: 1000, int: true, example: '3' }); if (turn === null) return null;
  const bins = parseInt($('#agFov').value, 10) || 15;
  return { rate, total, life, steps: turn, vbin: bins >= 32 ? -1 : (bins - 1) / 2, speed: parseInt($('#agSpeed').value) };
}
/* keadaan awal simulasi; benih acak tetap, jadi pengaturan yang sama selalu memberi Gate Counts yang sama */
function agentInit(P, sources) {
  const V = S.vga;
  vgaIndex();
  if (!V.conn || V.conn.length !== V.n) { V.conn = new Int32Array(V.n); for (let u = 0; u < V.n; u++) { let c = 0; for (let x = 0; x < V.W; x++) c += popcnt(V.matrix[u * V.W + x]); V.conn[u] = c; } }
  if (!V.attrs.has('Connectivity')) setAttr(V, 'Connectivity', Float64Array.from(V.conn));
  return { P, t0: performance.now(), t: 0, list: [], gate: new Float64Array(V.n), rng: mulberry32(20240607), frames: 0, sources, cum: new Int32Array(V.W) };
}
async function startAgents() {
  if (S.agents) { toast('Simulasi agen sedang berjalan. Klik "Hentikan" untuk berhenti.', 'warn'); return; }
  if (S.busy && !BT.bench) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (!S.layers.length) { toast('Buka denah terlebih dahulu.'); return; }
  const V = S.vga;
  if (!V || countFilled() < 2) { toast('Simulasi agen butuh ruang yang sudah diisi: klik di dalam denah dengan alat "Isi ruang" (sudah aktif), lalu jalankan agen lagi.', 'warn', 8000); setTool('fill'); return; }
  const P = agentParams(); if (!P) return;
  let TK = null;   // pencatat durasi: graf / hitung (langkah agen) / tampil (animasi)
  if ((!V.matrix || V.matrixVersion !== V.version)) {
    if (!(await checkVgaBudget({}, 'Simulasi agen', startAgents))) return;
    TK = BT.start();
    const ok = await withBusy('Menyiapkan simulasi agen', () => { TK.phase('graf'); return ensureMatrix(); });
    if (!ok) return;
  }
  if (!TK) TK = BT.start();
  TK.phase('graf');
  const fromSel = S.sel.size && S.active === 'vga';
  const st = agentInit(P, fromSel ? Array.from(S.sel) : null);
  st.tk = TK; if (BT.cur === TK) BT.cur = null;   // simulasi berjalan di utas utama; worker analisis lain tidak ikut tercatat
  TK.phase('tampil');
  S.agents = st; S.active = 'vga';
  $('#btnAgents').disabled = true; $('#btnAgentsStop').disabled = false;
  $('#agentPill').hidden = false;
  toast(`Simulasi agen dimulai (${fmtInt(P.total)} langkah, dilepas dari ${fromSel ? S.sel.size + ' sel terpilih' : 'sel acak'}).`, 'ok');
  refreshAll();
  const loop = () => {
    if (S.agents !== st) return;
    const per = P.speed > 0 ? P.speed : 400;
    TK.phase('hitung');
    const t0 = performance.now();
    for (let k = 0; k < per && st.t < P.total; k++) { agentStep(st); if (P.speed === 0 && performance.now() - t0 > 30) break; }
    TK.phase('tampil');
    st.frames++;
    $('#agentTxt').textContent = `Simulasi agen · langkah ${fmtInt(st.t)} / ${fmtInt(P.total)} (${Math.floor(st.t / P.total * 100)}%) · ${st.list.length} agen aktif`;
    setProgress(st.t / P.total, tr('Agen'));
    if (st.frames % 40 === 0 || st.t >= P.total) { setAttr(V, 'Gate Counts', Float64Array.from(st.gate)); S.disp.vga.attr = 'Gate Counts'; refreshDisplay(); }
    requestDraw();
    if (st.t >= P.total) {
      stopAgents();
      BT.done(TK).then(took => toast(tr('Simulasi agen selesai. Atribut "Gate Counts" ditambahkan ke peta VGA.') + ' ' + took + ' ' + tr(`Hitungan agen saja ${BT.secs(TK.stages().hitung)} detik; selebihnya animasi dan persiapan.`), 'ok', 8000));
      return;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function stopAgents(silent) {
  const st = S.agents; if (!st) return;
  S.agents = null;
  if (silent !== true && S.vga) logRun('agents', { rate: st.P.rate, total: st.P.total, steps: st.t, life: st.P.life, turn: st.P.steps, fov: st.P.vbin < 0 ? 32 : st.P.vbin * 2 + 1, sources: st.sources ? st.sources.length : 0, ms: Math.round(performance.now() - (st.t0 || performance.now())), calcMs: st.tk ? +((st.tk.acc.hitung || 0).toFixed(1)) : null });   // ms = termasuk animasi; calcMs = hitungan saja
  if (!silent && S.vga && st.gate.length === S.vga.n) { setAttr(S.vga, 'Gate Counts', Float64Array.from(st.gate)); S.disp.vga.attr = 'Gate Counts'; }
  if (!silent && st.t < st.P.total) toast(`Simulasi agen dihentikan pada langkah ${fmtInt(st.t)}. Gate Counts sementara disimpan.`, 'warn');
  if (silent === true && st.t < st.P.total) toast('Simulasi agen dihentikan karena isian/denah berubah.', 'warn');
  $('#btnAgents').disabled = false; $('#btnAgentsStop').disabled = true;
  $('#agentPill').hidden = true;
  hideProgress(); refreshAll();
}
/* ---- aturan agen "standard" depthmapX ---- */
const binOf = (dx, dy) => { let a = Math.atan2(dy, dx); if (a < 0) a += 2 * Math.PI; return Math.floor(a / (Math.PI / 16)) & 31; };
function agentVisible(V, a, b) { return a === b || ((V.matrix[a * V.W + (b >>> 5)] >>> (b & 31)) & 1) === 1; }
function agentLook(st, ag, whole) {
  const V = S.vga, W = V.W, M = V.matrix, base = ag.f * W, rng = st.rng;
  const vbin = (whole || st.P.vbin < 0) ? 16 : st.P.vbin;
  const hb = binOf(ag.hx, ag.hy);
  const inFov = (v) => { if (vbin >= 16) return true; const d = (binOf(V.px[v] - V.px[ag.f], V.py[v] - V.py[ag.f]) - hb + 32) & 31; return d <= vbin || d >= 32 - vbin; };
  const k = V.conn[ag.f];
  if (k === 0) { ag.stuck = true; return; }
  // pilih sel terlihat secara acak seragam dalam medan pandang (sampel penolakan, lalu pindai penuh)
  const cum = st.cum; let acc = 0;
  for (let w = 0; w < W; w++) { acc += popcnt(M[base + w]); cum[w] = acc; }
  const nth = (r) => { let lo = 0, hi = W - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] > r) hi = mid; else lo = mid + 1; } let rr = r - (lo ? cum[lo - 1] : 0), b = M[base + lo]; while (rr-- > 0) b &= b - 1; return (lo << 5) + 31 - Math.clz32(b & -b); };
  let target = -1;
  for (let tries = 0; tries < 40 && target < 0; tries++) { const v = nth(Math.floor(rng() * k)); if (inFov(v)) target = v; }
  if (target < 0) {
    const cand = [];
    for (let w = 0; w < W; w++) { let b = M[base + w]; while (b) { const t = b & -b; const v = (w << 5) + 31 - Math.clz32(t); b ^= t; if (inFov(v)) cand.push(v); } }
    if (!cand.length) { if (!whole) return agentLook(st, ag, true); ag.stuck = true; return; }
    target = cand[Math.floor(rng() * cand.length)];
  }
  const dx = V.px[target] - ag.x, dy = V.py[target] - ag.y, L = Math.hypot(dx, dy) || 1;
  ag.hx = dx / L; ag.hy = dy / L;
}
function agentGood(V, from, to) {
  if (to < 0) return false;
  const G = V.grid, a = V.cellGrid[from], b = V.cellGrid[to];
  if (Math.abs((a % G.w) - (b % G.w)) > 1 || Math.abs(((a / G.w) | 0) - ((b / G.w) | 0)) > 1) return false;
  return agentVisible(V, from, to);
}
function poisson(rng, lambda) { // invcumpoisson(prandomr(), lambda) seperti depthmapX
  const p = rng(); let f = Math.exp(-lambda), c = f, x = 0;
  while (c < p && x < 1000) { x++; f *= lambda / x; c += f; }
  return x;
}
function agentStep(st) {
  const V = S.vga, G = V.grid, P = st.P, rng = st.rng, s = G.s;
  const q = poisson(rng, P.rate);
  for (let k = 0; k < q; k++) {
    const f = st.sources ? st.sources[Math.floor(rng() * st.sources.length)] : Math.floor(rng() * V.n);
    const ag = { x: V.px[f], y: V.py[f], f, hx: 1, hy: 0, frame: 0, stuck: false };
    agentLook(st, ag, true);
    st.list.push(ag);
  }
  for (let i = st.list.length - 1; i >= 0; i--) {
    const ag = st.list[i];
    ag.frame++;
    if (rng() < 1 / P.steps) agentLook(st, ag, false);
    if (!ag.stuck) {
      const nx = ag.x + s * ag.hx, ny = ag.y + s * ag.hy;
      const c = cellAt(nx, ny), nf = c >= 0 ? V.cellIdx[c] : -1;
      let moved = false;
      if (nf === ag.f) { ag.x = nx; ag.y = ny; }
      else if (agentGood(V, ag.f, nf)) { ag.x = nx; ag.y = ny; ag.f = nf; moved = true; }
      else {
        const tryRot = (ang) => { const ca = Math.cos(ang), sa = Math.sin(ang), vx = ag.hx * ca - ag.hy * sa, vy = ag.hx * sa + ag.hy * ca; const x2 = ag.x + s * vx, y2 = ag.y + s * vy, c2 = cellAt(x2, y2), f2 = c2 >= 0 ? V.cellIdx[c2] : -1; if (agentGood(V, ag.f, f2)) { ag.x = x2; ag.y = y2; ag.f = f2; return true; } return false; };
        const first = rng() < 0.5 ? Math.PI / 4 : -Math.PI / 4;
        moved = tryRot(first) || tryRot(-first);
      }
      if (moved) st.gate[ag.f]++;
    }
    if (ag.frame >= P.life) st.list.splice(i, 1);
  }
  st.t++;
}
function drawAgents(g, T) {
  const st = S.agents; if (!st) return;
  g.fillStyle = '#ffffff'; g.strokeStyle = '#111';
  const r = Math.max(2, Math.min(5, S.vga.grid.s * T.k * 0.35));
  for (const a of st.list) { g.beginPath(); g.arc(T.X(a.x), T.Y(a.y), r, 0, 7); g.fill(); g.lineWidth = 1; g.stroke(); }
}
