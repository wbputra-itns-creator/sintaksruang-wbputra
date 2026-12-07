/* =====================================================================
 * bagian 3: analisis (VGA, isovist, axial, segmen, step depth, agen)
 * ===================================================================== */
function setAttr(M, name, arr) {
  M.attrs.set(name, arr);
  if (!M.attrNames.includes(name)) M.attrNames.push(name);
  if (M.statCache) M.statCache.delete(name);
  if (M.orderCache) M.orderCache.delete(name);
  if (M === S.vga) M.imgKey = null;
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
const VGA_K = { vis: 5e-9, glob: 4.2e-12, loc: 4.6e-12, iso: 4e-5 };
function workersEff() { return Pool.inline ? 1 : Pool.size > 1 ? Pool.size * 0.85 : 1; }
function maxCells() { return CAN_SHARE ? 70000 : 50000; }
function vgaOpts() { return { global: $('#vgaGlobal').checked, local: $('#vgaLocal').checked, iso: $('#vgaIso').checked }; }
function estimateVGA(n, opt) {
  let t = VGA_K.vis * n * n;
  if (opt.global) t += VGA_K.glob * n * n * n;
  if (opt.local) t += VGA_K.loc * n * n * n;
  if (opt.iso) t += VGA_K.iso * n;
  t /= workersEff();
  const mat = n * Math.ceil(n / 32) * 4;
  const copies = CAN_SHARE ? 1 : 1 + Math.min(Pool.size, mat > 400e6 ? 1 : mat > 150e6 ? 2 : mat > 50e6 ? 3 : 99);
  return { t, mat, mem: mat * copies };
}
function niceUp(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  for (const f of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (f * e >= x * 0.999) return +(f * e).toPrecision(3);
  return x;
}
function targetCells(opt) {
  const k = (opt && (opt.global || opt.local)) ? ((opt.global ? VGA_K.glob : 0) + (opt.local ? VGA_K.loc : 0)) : 0;
  const t = k > 0 ? Math.cbrt(20 * workersEff() / k) : 20000;
  return Math.max(3000, Math.min(20000, Math.round(t)));
}
function suggestCellSize(n, s, opt) { return niceUp(s * Math.sqrt(n / targetCells(opt || vgaOpts()))); }
function warnCellCount() {
  const V = S.vga; if (!V) return;
  const n = countFilled(); if (n < 2) return;
  const opt = vgaOpts(), est = estimateVGA(n, opt), s = V.grid.s;
  if (n > maxCells()) toast(`${fmtInt(n)} sel terisi — terlalu banyak untuk VGA di browser (batas ${fmtInt(maxCells())}). Disarankan ukuran sel ${fmtDec(suggestCellSize(n, s))} ${unitLabel()}.`, 'err', 10000);
  else if (est.t > 30) toast(`${fmtInt(n)} sel terisi. Perkiraan waktu VGA ± ${fmtDur(est.t)}. Agar lebih cepat, gunakan ukuran sel ${fmtDec(suggestCellSize(n, s))} ${unitLabel()}.`, 'warn', 9000);
}
function estTable(n, opt) {
  const e = estimateVGA(n, opt);
  return `<table><tr><td>Jumlah sel</td><td>${fmtInt(n)}</td></tr><tr><td>Perkiraan memori</td><td>± ${fmtBytes(e.mem)}</td></tr><tr><td>Perkiraan waktu</td><td>± ${fmtDur(e.t)}</td></tr></table>`;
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
    const v = await ask('Perhitungan akan lama',
      `${what} dengan ukuran sel <b>${fmtDec(s)} ${u}</b> diperkirakan cukup berat:${estTable(n, opt)}
       Perkiraan ini kasar dan tergantung kecepatan komputer. Selama berjalan, pop-up kemajuan tampil dan Anda bisa membatalkan kapan saja.<br><br>
       Alternatif lebih cepat: sel <b>${fmtDec(s2)} ${u}</b> → ± ${fmtInt(n2)} sel, ± ${fmtDur(e2.t)}.`,
      [{ label: 'Batal', value: null }, { label: `Pakai sel ${fmtDec(s2)} ${u}`, value: 'use' }, { label: `Tetap jalankan (± ${fmtDur(est.t)})`, value: 'run', kind: 'primary' }]);
    if (v === 'use') { if (changeGrid(s2)) await retry(); return false; }
    if (v !== 'run') { toast(`${what} dibatalkan.`, 'warn'); return false; }
  }
  return true;
}
function vgaResetResults() {
  const V = S.vga; if (!V) return;
  V.version++; V.cellGrid = null; V.cellIdx = null; V.matrix = null; V.n = 0;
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
  try { M = CAN_SHARE ? new Uint32Array(new SharedArrayBuffer(bytes)) : new Uint32Array(n * W); }
  catch (e) { throw new Error(`Memori tidak cukup untuk graf ${fmtInt(n)} sel (± ${fmtBytes(bytes)}). Perbesar ukuran sel grid.`); }
  const walls = Geo.mergeCollinear(segsByRole('wall'), G.s * 1e-6);
  const data = { n, w: G.w, s: G.s, x0: G.x0, y0: G.y0, i0: V.bb.i0, j0: V.bb.j0, i1: V.bb.i1, j1: V.bb.j1, cellGrid: V.cellGrid, segs: walls };
  setProgress(0, label);
  await Pool.run('vis', data, n, { onResult: (a, b, res) => M.set(res.rows, a * W), onProgress: p => setProgress(p, label) });
  V.matrix = M; V.W = W; V.matrixVersion = V.version;
}
function matrixWorkers(V) {
  if (CAN_SHARE) return 99;
  const b = V.n * V.W * 4;
  return b > 400e6 ? 1 : b > 150e6 ? 2 : b > 50e6 ? 3 : 99;
}
async function runVGA() {
  if (S.busy) { toast('Masih ada proses berjalan. Tunggu hingga selesai atau klik Batal.', 'warn'); return; }
  if (!S.layers.length) { toast('Buka denah terlebih dahulu (tombol "Buka file" atau menu "Contoh").'); return; }
  if (!segsByRole('wall').length) toast('Tidak ada layer berperan "Dinding" — semua sel akan saling terlihat.', 'warn');
  if (!S.vga || countFilled() < 2) { toast('Isi ruang dulu: alat "Isi ruang" sudah aktif — klik di dalam ruang pada denah, lalu klik "Jalankan VGA" lagi.', 'warn', 7000); setTool('fill'); return; }
  const V = S.vga;
  const opt = vgaOpts();
  const rad = parseRadii($('#vgaRadius').value, false)[0];
  if (!opt.global && !opt.local && !opt.iso) { toast('Centang minimal satu kelompok ukuran (Global, Lokal, atau Isovist).', 'warn'); return; }
  const needGraph = opt.global || opt.local || !V.matrix || V.matrixVersion !== V.version;
  if (needGraph && !(await checkVgaBudget(opt, 'VGA', runVGA))) return;
  const n = countFilled();
  const phases = 1 + ((opt.global || opt.local) ? 1 : 0) + (opt.iso ? 1 : 0);
  let ph = 0;
  const lab = (t) => `Tahap ${++ph}/${phases}: ${t}`;
  const done = await withBusy('Menjalankan VGA', async () => {
    await ensureMatrix(lab('membangun graf visibilitas'));
    const N = V.n, W = V.W;
    if (opt.global || opt.local) {
      const keys = ['conn', 'td', 'nc', 'md', 'integ', 'ent', 'control', 'ctrlab', 'clust'];
      const R = {}; keys.forEach(k => R[k] = new Float64Array(N));
      const L = lab('menghitung ' + [opt.global && 'integrasi', opt.local && 'ukuran lokal'].filter(Boolean).join(' & '));
      setProgress(0, L);
      await Pool.run('vga', { matrix: V.matrix, n: N, W, radius: rad, local: opt.local, global: opt.global }, N, {
        maxWorkers: matrixWorkers(V),
        onResult: (a, b, res) => keys.forEach(k => R[k].set(res[k], a)),
        onProgress: p => setProgress(p, L)
      });
      setAttr(V, 'Connectivity', R.conn);
      if (opt.global) {
        const suf = rad > 0 ? ' R' + rad : '';
        setAttr(V, 'Visual Integration [HH]' + suf, R.integ);
        setAttr(V, 'Visual Mean Depth' + suf, R.md);
        setAttr(V, 'Visual Node Count' + suf, R.nc);
        setAttr(V, 'Visual Total Depth' + suf, R.td);
        setAttr(V, 'Visual Entropy' + suf, R.ent);
      }
      if (opt.local) {
        setAttr(V, 'Visual Clustering Coefficient', R.clust);
        setAttr(V, 'Visual Control', R.control);
        setAttr(V, 'Visual Controllability', R.ctrlab);
      }
      S.disp.vga.attr = opt.global ? 'Visual Integration [HH]' + (rad > 0 ? ' R' + rad : '') : 'Connectivity';
    } else {
      const conn = new Float64Array(N);
      for (let u = 0; u < N; u++) { let c = 0; for (let x = 0; x < W; x++) c += popcnt(V.matrix[u * W + x]); conn[u] = c; }
      setAttr(V, 'Connectivity', conn);
    }
    if (opt.iso) {
      const keys = ['area', 'perim', 'compact', 'maxr', 'minr', 'meanr', 'drift'];
      const R = {}; keys.forEach(k => R[k] = new Float64Array(N));
      const L = lab('properti isovist');
      setProgress(0, L);
      await Pool.run('iso', { segs: segsByRole('wall'), bbox: planBBox(), px: V.px, py: V.py, rays: 360 }, N, {
        onResult: (a, b, res) => keys.forEach(k => R[k].set(res[k], a)),
        onProgress: p => setProgress(p, L)
      });
      setAttr(V, 'Isovist Area', R.area); setAttr(V, 'Isovist Perimeter', R.perim); setAttr(V, 'Isovist Compactness', R.compact);
      setAttr(V, 'Isovist Max Radial', R.maxr); setAttr(V, 'Isovist Min Radial', R.minr); setAttr(V, 'Isovist Mean Radial', R.meanr);
      setAttr(V, 'Isovist Drift Magnitude', R.drift);
      if (!opt.global && !opt.local) S.disp.vga.attr = 'Isovist Area';
    }
    S.active = 'vga';
    setScatterDefaults('vga');
  }, { note: `${fmtInt(n)} sel · ukuran sel ${fmtDec(V.grid.s)} ${unitLabel()} · perkiraan ± ${fmtDur(estimateVGA(n, opt).t)}` });
  if (done) toast(`VGA selesai: ${fmtInt(n)} sel. Pilih atribut lain di panel kanan "Tampilan".`, 'ok', 6000);
}
function selectionList() {
  const arr = Array.from(S.sel);
  return arr;
}
async function vgaStepDepth(kind) {
  const V = S.vga;
  const name = kind === 'visual' ? 'Visual step depth' : 'Metric step depth';
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (!V || countFilled() < 2) { toast('Isi ruang dan jalankan VGA dulu.', 'warn'); return; }
  if (S.active !== 'vga') { setActive('vga'); toast('Peta VGA dibuka. Klik sel (atau Shift+seret area) sebagai titik asal, lalu klik "' + name + '" lagi.', 'warn', 7000); return; }
  if (!V.cellIdx || !S.sel.size) { toast('Pilih titik asal dulu: alat Pilih (V), klik sel di peta VGA (Shift+seret untuk area), lalu klik "' + name + '" lagi.', 'warn', 7000); setTool('select'); return; }
  if ((!V.matrix || V.matrixVersion !== V.version) && !(await checkVgaBudget({}, name, () => vgaStepDepth(kind)))) return;
  const nSel = S.sel.size;
  const ok = await withBusy(name, async () => {
    await ensureMatrix();
    setProgress(null, 'Menghitung kedalaman dari ' + fmtInt(nSel) + ' sel…');
    await nextPaint();
    const n = V.n, W = V.W, M = V.matrix, G = V.grid;
    const dep = new Float64Array(n).fill(NaN);
    if (kind === 'visual') {
      let fr = selectionList(); fr.forEach(f => dep[f] = 0);
      let d = 0;
      while (fr.length) {
        d++; const nx = [];
        for (const u of fr) {
          const b = u * W;
          for (let w = 0; w < W; w++) {
            let bits = M[b + w];
            while (bits) { const t = bits & -bits; const v = (w << 5) + 31 - Math.clz32(t); bits ^= t; if (isNaN(dep[v])) { dep[v] = d; nx.push(v); } }
          }
        }
        fr = nx;
      }
      setAttr(V, 'Visual Step Depth', dep); S.disp.vga.attr = 'Visual Step Depth';
    } else {
      const moves = [];
      const gcd = (a, b) => b ? gcd(b, a % b) : a;
      for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) {
        if ((!di && !dj) || gcd(Math.abs(di), Math.abs(dj)) !== 1) continue;
        moves.push([di, dj, Math.hypot(di, dj) * G.s]);
      }
      const H = new MinHeap();
      for (const f of S.sel) { dep[f] = 0; H.push(0, f); }
      const done = new Uint8Array(n);
      while (H.size) {
        const u = H.pop(), du = H.lastKey;
        if (done[u]) continue; done[u] = 1;
        const c = V.cellGrid[u], i = c % G.w, j = (c / G.w) | 0;
        for (const [di, dj, w] of moves) {
          const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= G.w || nj >= G.h) continue;
          const v = V.cellIdx[nj * G.w + ni]; if (v < 0 || done[v]) continue;
          if (!((M[u * W + (v >>> 5)] >>> (v & 31)) & 1)) continue;
          const nd = du + w;
          if (!(nd >= dep[v])) { dep[v] = nd; H.push(nd, v); }
        }
      }
      setAttr(V, 'Metric Step Depth', dep); S.disp.vga.attr = 'Metric Step Depth';
    }
  });
  if (ok) toast(`${name} dihitung dari ${fmtInt(nSel)} sel terpilih.`, 'ok');
}

/* ---------------- Isovist titik ---------------- */
function isovistAt(wx, wy) {
  const walls = segsByRole('wall');
  if (!S.layers.length) { toast('Buka denah terlebih dahulu.'); return; }
  if (!walls.length) { toast('Tidak ada layer berperan "Dinding" — isovist butuh dinding sebagai penghalang.', 'warn'); return; }
  const r = Geo.isovist(wx, wy, walls, planBBox());
  S.iso = Object.assign(r, { px: wx, py: wy });
  refreshSelection();
  status(`Isovist: luas ${fmt(r.area)}${S.units ? ' ' + S.units + '²' : ''}, keliling ${fmt(r.perimeter)}. Detail di panel kanan "Terpilih".`);
}

/* ---------------- Axial ---------------- */
async function runAxial() {
  const lines = segsByRole('axial');
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (!S.layers.length) { toast('Buka denah atau contoh "Jaringan jalan" terlebih dahulu.'); return; }
  if (!lines.length) { toast('Belum ada garis axial. Ubah peran layer garis axial menjadi "Axial / As jalan" di panel kiri, atau gambar garis axial (tombol ✎).', 'err', 9000); openStep('stepPlan'); return; }
  const tol = readNum('axTol', { label: 'Toleransi sambungan', min: 0, example: '0 atau 0,05' });
  if (tol === null) return;
  const radii = parseRadii($('#axRadii').value, false);
  const choice = $('#axChoice').checked;
  let resultMsg = null;
  await withBusy('Analisis axial', async (prog) => {
    const N = lines.length / 4;
    prog(null, `Mencari perpotongan ${fmtInt(N)} garis…`);
    await nextPaint();
    const G = Geo.axialGraph(lines, tol);
    prog(0, `Menghitung kedalaman & choice (${radii.map(r => r > 0 ? 'R' + r : 'Rn').join(', ')})`);
    const nr = radii.length;
    const td = radii.map(() => new Float64Array(N)), nc = radii.map(() => new Float64Array(N)), ent = radii.map(() => new Float64Array(N)), ch = radii.map(() => new Float64Array(N));
    await Pool.run('axial', { N, adjStart: G.st, adj: G.adj, radii, choice }, N, {
      onResult: (a, b, res) => {
        for (let q = 0; q < nr; q++) {
          td[q].set(res.td[q], a); nc[q].set(res.nc[q], a); ent[q].set(res.ent[q], a);
          if (choice) { const src = res.choice[q], dst = ch[q]; for (let i = 0; i < N; i++) dst[i] += src[i]; }
        }
      }, onProgress: prog
    });
    const M = { lines, st: G.st, adj: G.adj, N, tol, attrs: new Map(), attrNames: [], stale: false };
    const deg = new Float64Array(N), len = new Float64Array(N), ctl = new Float64Array(N);
    for (let i = 0; i < N; i++) { deg[i] = G.st[i + 1] - G.st[i]; len[i] = Math.hypot(lines[4 * i + 2] - lines[4 * i], lines[4 * i + 3] - lines[4 * i + 1]); }
    for (let i = 0; i < N; i++) { let c = 0; for (let e = G.st[i]; e < G.st[i + 1]; e++) c += 1 / deg[G.adj[e]]; ctl[i] = deg[i] ? c : NaN; }
    setAttr(M, 'Connectivity', deg); setAttr(M, 'Line Length', len); setAttr(M, 'Control', ctl);
    for (let q = 0; q < nr; q++) {
      const suf = radii[q] > 0 ? ' R' + radii[q] : '';
      const integ = new Float64Array(N), md = new Float64Array(N);
      for (let i = 0; i < N; i++) { integ[i] = integrationHH(td[q][i], nc[q][i]); md[i] = nc[q][i] > 1 ? td[q][i] / (nc[q][i] - 1) : NaN; }
      setAttr(M, 'Integration [HH]' + suf, integ);
      setAttr(M, 'Mean Depth' + suf, md);
      setAttr(M, 'Node Count' + suf, nc[q]);
      setAttr(M, 'Total Depth' + suf, td[q]);
      setAttr(M, 'Entropy' + suf, ent[q]);
      if (choice) {
        const c = ch[q].map(v => v / 2), cn = new Float64Array(N);
        for (let i = 0; i < N; i++) { const k = nc[q][i]; cn[i] = k > 2 ? c[i] / ((k - 1) * (k - 2) / 2) : NaN; }
        setAttr(M, 'Choice' + suf, c); setAttr(M, 'Choice [Norm]' + suf, cn);
      }
    }
    const comp = components(N, G.st, G.adj);
    M.components = comp;
    const sufMain = radii[0] > 0 ? ' R' + radii[0] : '';
    M.intel = pearsonR2(deg, M.attrs.get('Integration [HH]' + sufMain));
    S.axial = M; S.sel.clear(); S.active = 'axial';
    S.disp.axial.attr = 'Integration [HH]' + sufMain;
    setScatterDefaults('axial');
    let msg = `Axial selesai: ${N} garis.`;
    if (comp > 1) msg += ` Perhatian: peta terpecah menjadi ${comp} kelompok yang tidak tersambung — cek garis yang tidak bersentuhan (naikkan toleransi bila perlu).`;
    resultMsg = [msg, comp > 1 ? 'warn' : 'ok', comp > 1 ? 10000 : 5000];
    if (S.disp.axial.lw < 1.5) S.disp.axial.lw = 2;
  }, { note: `${fmtInt(lines.length / 4)} garis · radius ${radii.map(r => r > 0 ? r : 'n').join(', ')}` });
  if (resultMsg) toast(...resultMsg);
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
function axialStepDepth() {
  const M = S.axial;
  if (!M) { toast('Jalankan analisis axial terlebih dahulu.', 'warn'); return; }
  if (S.active !== 'axial') { setActive('axial'); toast('Peta Axial dibuka. Klik garis asal, lalu klik "Step depth" lagi.', 'warn'); return; }
  if (!S.sel.size) { toast('Pilih garis asal dulu: klik garis di peta Axial (Shift+klik untuk beberapa), lalu klik "Step depth" lagi.', 'warn', 7000); setTool('select'); return; }
  const dep = new Float64Array(M.N).fill(NaN);
  let fr = selectionList(); fr.forEach(i => dep[i] = 0);
  let d = 0;
  while (fr.length) { d++; const nx = []; for (const u of fr) for (let e = M.st[u]; e < M.st[u + 1]; e++) { const v = M.adj[e]; if (isNaN(dep[v])) { dep[v] = d; nx.push(v); } } fr = nx; }
  setAttr(M, 'Step Depth', dep); S.disp.axial.attr = 'Step Depth'; refreshAll();
  toast(`Step depth dihitung dari ${S.sel.size} garis terpilih.`, 'ok');
}
function zoomFitIfEmptyView() { const bb = contentBBox(); if (bb && (S.view.k === 1 && S.view.cx === 0)) zoomFit(); }

/* ---------------- Segmen ---------------- */
async function runSeg() {
  const lines = segsByRole('axial');
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (!S.layers.length) { toast('Buka denah atau contoh "Jaringan jalan" terlebih dahulu.'); return; }
  if (!lines.length) { toast('Belum ada garis axial / as jalan. Ubah peran layer menjadi "Axial / As jalan" di panel kiri.', 'err', 9000); openStep('stepPlan'); return; }
  const src = $('#segSrc').value;
  let stub = 0;
  if (src === 'axial') { const v = readNum('segStub', { label: 'Hapus stub', min: 0, max: 100, example: '40' }); if (v === null) return; stub = v / 100; }
  const split = src === 'axial' ? true : $('#segSplit').checked;
  const tol = readNum('axTol', { label: 'Toleransi sambungan', min: 0, example: '0 atau 0,05' });
  if (tol === null) return;
  const radii = parseRadii($('#segRadii').value, true);
  const choice = $('#segChoice').checked;
  let resultMsg = null;
  await withBusy('Analisis segmen', async (prog) => {
    prog(null, `Memotong ${fmtInt(lines.length / 4)} garis menjadi segmen…`);
    await nextPaint();
    const SM = Geo.buildSegmentMap(lines, { tol, stubPct: stub, split });
    prog(0, `Menghitung sudut terpendek untuk ${fmtInt(SM.N)} segmen (${radii.map(r => r > 0 ? 'R' + r : 'Rn').join(', ')})`);
    const N = SM.N, nr = radii.length;
    if (!N) throw new Error('Peta segmen kosong.');
    const td = radii.map(() => new Float64Array(N)), nc = radii.map(() => new Float64Array(N)), tl = radii.map(() => new Float64Array(N)), ch = radii.map(() => new Float64Array(N));
    await Pool.run('seg', { N, len: SM.len, outStart: SM.outStart, outTo: SM.outTo, outW: SM.outW, inStart: SM.inStart, inFrom: SM.inFrom, inW: SM.inW, radii, choice }, N, {
      onResult: (a, b, res) => {
        for (let q = 0; q < nr; q++) {
          td[q].set(res.td[q], a); nc[q].set(res.nc[q], a); tl[q].set(res.tl[q], a);
          if (choice) { const s = res.choice[q], d = ch[q]; for (let i = 0; i < N; i++) d[i] += s[i]; }
        }
      }, onProgress: prog
    });
    const M = Object.assign(SM, { attrs: new Map(), attrNames: [], stale: false, src, stub, split, tol });
    setAttr(M, 'Segment Length', Float64Array.from(SM.len));
    setAttr(M, 'Connectivity', Float64Array.from(SM.conn));
    setAttr(M, 'Axial Line Ref', Float64Array.from(SM.parent));
    let first = null;
    for (let q = 0; q < nr; q++) {
      const suf = radii[q] > 0 ? ' R' + radii[q] + ' metric' : '';
      const TD = td[q], NC = nc[q];
      const md = new Float64Array(N), integ = new Float64Array(N), nain = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        md[i] = NC[i] > 1 ? TD[i] / (NC[i] - 1) : NaN;
        integ[i] = TD[i] > 0 ? NC[i] * NC[i] / TD[i] : NaN;
        nain[i] = Math.pow(NC[i], 1.2) / (TD[i] + 2);
      }
      setAttr(M, 'T1024 Total Depth' + suf, TD);
      setAttr(M, 'T1024 Mean Depth' + suf, md);
      setAttr(M, 'T1024 Node Count' + suf, NC);
      setAttr(M, 'T1024 Total Length' + suf, tl[q]);
      setAttr(M, 'T1024 Integration' + suf, integ);
      setAttr(M, 'NAIN' + suf, nain);
      if (choice) {
        const c = ch[q].map(v => v / 2), nach = new Float64Array(N);
        for (let i = 0; i < N; i++) nach[i] = Math.log(c[i] + 1) / Math.log(TD[i] + 3);
        setAttr(M, 'T1024 Choice' + suf, c); setAttr(M, 'NACH' + suf, nach);
        if (!first) first = 'NACH' + suf;
      } else if (!first) first = 'NAIN' + suf;
    }
    S.seg = M; S.sel.clear(); S.active = 'seg';
    S.disp.seg.attr = first;
    setScatterDefaults('seg');
    resultMsg = `Analisis segmen selesai: ${fmtInt(N)} segmen. Atribut ditampilkan: ${first}.`;
  }, { note: `${fmtInt(lines.length / 4)} garis · radius ${radii.map(r => r > 0 ? r + ' ' + unitLabel() : 'n').join(', ')}` });
  if (resultMsg) toast(resultMsg, 'ok', 5000);
}
function segStepDepth() {
  const M = S.seg;
  if (!M) { toast('Jalankan analisis segmen terlebih dahulu.', 'warn'); return; }
  if (S.active !== 'seg') { setActive('seg'); toast('Peta Segmen dibuka. Klik segmen asal, lalu klik "Angular step depth" lagi.', 'warn'); return; }
  if (!S.sel.size) { toast('Pilih segmen asal dulu: klik segmen di peta (Shift+klik untuk beberapa), lalu klik "Angular step depth" lagi.', 'warn', 7000); setTool('select'); return; }
  const N = M.N, INF = 1e18;
  const dist = new Float64Array(2 * N).fill(INF);
  const H = new MinHeap();
  for (const s of S.sel) { dist[2 * s] = 0; dist[2 * s + 1] = 0; H.push(0, 2 * s); H.push(0, 2 * s + 1); }
  while (H.size) {
    const u = H.pop(), du = H.lastKey;
    if (du > dist[u]) continue;
    for (let e = M.outStart[u]; e < M.outStart[u + 1]; e++) {
      const v = M.outTo[e], nd = du + M.outW[e] / 512;
      if (nd < dist[v]) { dist[v] = nd; H.push(nd, v); }
    }
  }
  const dep = new Float64Array(N);
  for (let i = 0; i < N; i++) { const d = Math.min(dist[2 * i], dist[2 * i + 1]); dep[i] = d >= INF ? NaN : d; }
  setAttr(M, 'Angular Step Depth', dep); S.disp.seg.attr = 'Angular Step Depth'; refreshAll();
  toast(`Angular step depth dihitung dari ${S.sel.size} segmen terpilih.`, 'ok');
}

/* ---------------- Agen ---------------- */
async function startAgents() {
  if (S.agents) { toast('Simulasi agen sedang berjalan. Klik "Hentikan" untuk berhenti.', 'warn'); return; }
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  if (!S.layers.length) { toast('Buka denah terlebih dahulu.'); return; }
  const V = S.vga;
  if (!V || countFilled() < 2) { toast('Simulasi agen butuh ruang yang sudah diisi: klik di dalam denah dengan alat "Isi ruang" (sudah aktif), lalu jalankan agen lagi.', 'warn', 8000); setTool('fill'); return; }
  const rate = readNum('agRate', { label: 'Agen dilepas / langkah', min: 0.001, max: 50, example: '0,2' }); if (rate === null) return;
  const total = readNum('agSteps', { label: 'Total langkah waktu', min: 10, max: 1e6, int: true, example: '3000' }); if (total === null) return;
  const life = readNum('agLife', { label: 'Umur agen', min: 5, max: 1e6, int: true, example: '500' }); if (life === null) return;
  const fov = readNum('agFov', { label: 'Medan pandang', min: 10, max: 360, example: '170' }); if (fov === null) return;
  const turn = readNum('agTurn', { label: 'Langkah sebelum belok', min: 1, max: 1000, int: true, example: '3' }); if (turn === null) return;
  if ((!V.matrix || V.matrixVersion !== V.version)) {
    if (!(await checkVgaBudget({}, 'Simulasi agen', startAgents))) return;
    const ok = await withBusy('Menyiapkan simulasi agen', () => ensureMatrix());
    if (!ok) return;
  }
  vgaIndex();
  const P = { rate, total, life, fov: fov * Math.PI / 180, turn, speed: parseInt($('#agSpeed').value) };
  const fromSel = S.sel.size && S.active === 'vga';
  const st = { P, t: 0, acc: 0, list: [], gate: new Float64Array(V.n), rng: mulberry32(20240607), frames: 0, sources: fromSel ? Array.from(S.sel) : null, t0: performance.now() };
  S.agents = st; S.active = 'vga';
  $('#btnAgents').disabled = true; $('#btnAgentsStop').disabled = false;
  $('#agentPill').hidden = false;
  toast(`Simulasi agen dimulai (${fmtInt(total)} langkah, dilepas dari ${fromSel ? S.sel.size + ' sel terpilih' : 'sel acak'}).`, 'ok');
  refreshAll();
  const loop = () => {
    if (S.agents !== st) return;
    const per = P.speed > 0 ? P.speed : 400;
    const t0 = performance.now();
    for (let k = 0; k < per && st.t < P.total; k++) { agentStep(st); if (P.speed === 0 && performance.now() - t0 > 30) break; }
    st.frames++;
    $('#agentTxt').textContent = `Simulasi agen · langkah ${fmtInt(st.t)} / ${fmtInt(P.total)} (${Math.floor(st.t / P.total * 100)}%) · ${st.list.length} agen aktif`;
    setProgress(st.t / P.total, 'Agen');
    if (st.frames % 40 === 0 || st.t >= P.total) { setAttr(V, 'Gate Counts', Float64Array.from(st.gate)); S.disp.vga.attr = 'Gate Counts'; refreshDisplay(); }
    requestDraw();
    if (st.t >= P.total) { stopAgents(); toast('Simulasi agen selesai. Atribut "Gate Counts" ditambahkan ke peta VGA.', 'ok', 6000); return; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function stopAgents(silent) {
  const st = S.agents; if (!st) return;
  S.agents = null;
  if (!silent && S.vga && st.gate.length === S.vga.n) { setAttr(S.vga, 'Gate Counts', Float64Array.from(st.gate)); S.disp.vga.attr = 'Gate Counts'; }
  if (!silent && st.t < st.P.total) toast(`Simulasi agen dihentikan pada langkah ${fmtInt(st.t)}. Gate Counts sementara disimpan.`, 'warn');
  if (silent === true && st.t < st.P.total) toast('Simulasi agen dihentikan karena isian/denah berubah.', 'warn');
  $('#btnAgents').disabled = false; $('#btnAgentsStop').disabled = true;
  $('#agentPill').hidden = true;
  hideProgress(); refreshAll();
}
function agentVisible(V, a, b) { return a === b || ((V.matrix[a * V.W + (b >>> 5)] >>> (b & 31)) & 1) === 1; }
function agentStep(st) {
  const V = S.vga, G = V.grid, P = st.P, rng = st.rng;
  st.acc += P.rate;
  while (st.acc >= 1) {
    st.acc -= 1;
    const f = st.sources ? st.sources[Math.floor(rng() * st.sources.length)] : Math.floor(rng() * V.n);
    const a = rng() * 2 * Math.PI;
    st.list.push({ x: V.px[f], y: V.py[f], f, hx: Math.cos(a), hy: Math.sin(a), steps: 0, age: 0, fresh: true });
    st.gate[f]++;
  }
  const maxD = Math.hypot(G.w, G.h) * G.s;
  const step = G.s;
  for (let q = st.list.length - 1; q >= 0; q--) {
    const ag = st.list[q];
    if (ag.steps <= 0) {
      // lihat: sampel 12 arah dalam medan pandang, bobot ~ panjang^2 (≈ luas terlihat)
      const fov = ag.fresh ? 2 * Math.PI : P.fov, h = Math.atan2(ag.hy, ag.hx);
      const K = 12, ang = new Float64Array(K), wts = new Float64Array(K);
      let tot = 0;
      for (let k = 0; k < K; k++) {
        const a = h + (rng() - 0.5) * fov, dx = Math.cos(a), dy = Math.sin(a);
        let t = step * 0.5;
        for (; t < maxD; t += step * 0.5) {
          const c = cellAt(ag.x + dx * t, ag.y + dy * t), f2 = c >= 0 ? V.cellIdx[c] : -1;
          if (f2 < 0 || !agentVisible(V, ag.f, f2)) break;
        }
        const L = t - step * 0.5;
        ang[k] = a; wts[k] = L * L; tot += wts[k];
      }
      ag.fresh = false;
      if (tot <= 0) { ag.hx = -ag.hx; ag.hy = -ag.hy; ag.steps = 1; }
      else {
        let r = rng() * tot, k = 0; while (k < K - 1 && r > wts[k]) { r -= wts[k]; k++; }
        ag.hx = Math.cos(ang[k]); ag.hy = Math.sin(ang[k]); ag.steps = P.turn;
      }
    }
    const nx = ag.x + ag.hx * step, ny = ag.y + ag.hy * step;
    const c = cellAt(nx, ny), f2 = c >= 0 ? V.cellIdx[c] : -1;
    if (f2 < 0 || !agentVisible(V, ag.f, f2)) { ag.steps = 0; }
    else { ag.x = nx; ag.y = ny; if (f2 !== ag.f) { st.gate[f2]++; ag.f = f2; } ag.steps--; }
    ag.age++;
    if (ag.age >= P.life) st.list.splice(q, 1);
  }
  st.t++;
}
function drawAgents(g, T) {
  const st = S.agents; if (!st) return;
  g.fillStyle = '#ffffff'; g.strokeStyle = '#111';
  const r = Math.max(2, Math.min(5, S.vga.grid.s * T.k * 0.35));
  for (const a of st.list) { g.beginPath(); g.arc(T.X(a.x), T.Y(a.y), r, 0, 7); g.fill(); g.lineWidth = 1; g.stroke(); }
}
