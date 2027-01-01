/* =====================================================================
 * validate.js — VALIDATOR INDEPENDEN untuk setiap hasil analisis (sejak 1.10.0)
 *
 * Prinsip: setiap ukuran dihitung ULANG dengan kode terpisah yang sengaja sederhana (brute force, BFS dan
 * Dijkstra biasa, rumus ditulis ulang dari pustaka). Modul ini TIDAK memanggil fungsi analisis aplikasi
 * (VisTask, VgaTask, AxialTask, SegTask, isoFast, castRay, dValue, Geo.Stat.ols, …). Hasilnya dibandingkan
 * per elemen dan diringkas dengan statistik ketelitian (Val.compare), lalu dilampirkan di laporan.
 *
 * Dua jenis pemeriksaan:
 *   (1) VERIFIKASI IMPLEMENTASI — definisi sama, kode berbeda → hasil harus identik (selisih pembulatan).
 *   (2) PERBANDINGAN DEFINISI EKSAK — depthmapX memakai pendekatan (choice satu jalur acak, bin sudut/metrik,
 *       kunjungan sekali per segmen); dibandingkan dengan definisi matematis eksak → selisih diukur & dijelaskan.
 *
 * Modul murni (tanpa DOM): bisa diuji di Node (dev/test/algo.test.js).
 * ===================================================================== */
const Val = {};

/* ---------- rumus (ditulis ulang dari pustaka, bukan memanggil fungsi aplikasi) ---------- */
// D-value graf berlian (Hillier & Hanson 1984; Krüger 1989): D_k = 2{k[log2((k+2)/3) − 1] + 1} / [(k−1)(k−2)]
Val.D = (k) => 2 * (k * (Math.log((k + 2) / 3) / Math.LN2 - 1) + 1) / ((k - 1) * (k - 2));
// P-value (depthmapX): P_k = 2(k − log2 k − 1) / [(k−1)(k−2)]
Val.P = (k) => 2 * (k - Math.log(k) / Math.LN2 - 1) / ((k - 1) * (k - 2));
// integrasi Teklenburg (1993): ln(½(k−2)) / ln(TD − k + 1)
Val.tekl = (k, td) => Math.log(0.5 * (k - 2)) / Math.log(td - k + 1);

/* ---------- statistik pembanding ---------- */
/* app[i] = nilai aplikasi, ref[i] = nilai validator, ids[i] = nomor elemen.
   e = app − ref; ME = rata-rata e; MAE = rata-rata |e|; RMSE = √(rata-rata e²); %selisih = |e|/|ref| × 100;
   identik: |e| ≤ tol·max(1,|ref|) (tol bawaan 10⁻⁹ = selisih pembulatan angka komputer);
   sesuai: |e| ≤ 10⁻⁴·|ref| (≤ 0,01 %) atau |e| ≤ 10⁻⁹ bila ref = 0;
   regresi OLS app = a + b·ref (harapan: b = 1, a = 0, R² = 1). NaN di kedua sisi dihitung "sesuai". */
Val.compare = function (label, app, ref, ids, opt) {
  opt = opt || {};
  const tol = opt.tol != null ? opt.tol : 1e-9;
  const rows = [];
  let n = 0, both = 0, nanMis = 0, ident = 0, within = 0, np = 0, sp = 0, mxp = 0, mx = 0, mxId = null;
  const A = [], R = [];
  for (let i = 0; i < ids.length; i++) {
    const a = +app[i], v = +ref[i], fa = isFinite(a), fv = isFinite(v);
    if (!fa && !fv) { both++; rows.push({ id: ids[i], a, v, e: NaN, pct: NaN, ok: true }); continue; }
    if (fa !== fv) { nanMis++; rows.push({ id: ids[i], a, v, e: NaN, pct: NaN, ok: false }); continue; }
    const e = a - v, ae = Math.abs(e);
    n++; A.push(a); R.push(v);
    if (mxId === null || ae > mx) { mx = ae; mxId = ids[i]; }
    let pct = NaN;
    if (v !== 0) { pct = ae / Math.abs(v) * 100; sp += pct; np++; if (pct > mxp) mxp = pct; }
    const isId = ae <= tol * Math.max(1, Math.abs(v)), isW = v !== 0 ? ae <= 1e-4 * Math.abs(v) : ae <= 1e-9;
    if (isId) ident++; if (isW || isId) within++;
    rows.push({ id: ids[i], a, v, e, pct, ok: isW || isId });
  }
  // statistik dua tahap (rata-rata dulu) agar tidak kehilangan presisi pada nilai besar
  let me = 0, mae = 0, mse = 0;
  for (let i = 0; i < n; i++) { const e = A[i] - R[i]; me += e; mae += Math.abs(e); mse += e * e; }
  me = n ? me / n : NaN; mae = n ? mae / n : NaN; const rmse = n ? Math.sqrt(mse / n) : NaN;
  let mA = 0, mR = 0; for (let i = 0; i < n; i++) { mA += A[i]; mR += R[i]; } mA /= n || 1; mR /= n || 1;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) { const dx = R[i] - mR, dy = A[i] - mA; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  let slope = NaN, icpt = NaN, r2 = NaN, r = NaN;
  if (n >= 2 && sxx > 0) { slope = sxy / sxx; icpt = mA - slope * mR; if (syy > 0) { r = sxy / Math.sqrt(sxx * syy); r2 = r * r; } }
  const total = ids.length;
  return {
    label, n, total, bothNaN: both, nanMis, ident, within, me, mae, rmse, maxAbs: n ? mx : NaN, maxId: mxId,
    mape: np ? sp / np : NaN, maxPct: np ? mxp : NaN, nPct: np, slope, intercept: icpt, r, r2,
    constant: n >= 2 && sxx === 0, tol, rows,
    allIdent: nanMis === 0 && ident === n, allWithin: nanMis === 0 && within === n,
    pctOk: total ? 100 * (within + both) / total : NaN, pctIdent: total ? 100 * (ident + both) / total : NaN,
    expected: opt.expected || null, unit: opt.unit || ''
  };
};

/* sampel deterministik: elemen diurutkan menurut kunci (ukuran utama), lalu diambil pada kuantil (j + ½)/K.
   Semua elemen dipakai bila n ≤ K. Elemen tanpa nilai kunci diletakkan di akhir urutan. */
Val.sample = function (n, K, key) {
  const all = Array.from({ length: n }, (_, i) => i);
  if (n <= K) return all;
  const kv = (i) => (key && isFinite(key[i]) ? key[i] : Infinity);
  all.sort((a, b) => kv(a) - kv(b) || a - b);
  const out = [];
  for (let j = 0; j < K; j++) out.push(all[Math.floor((j + 0.5) * n / K)]);
  return Array.from(new Set(out)).sort((a, b) => a - b);
};

/* ---------- geometri dasar ---------- */
const vOrient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
function vPtSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(ax + t * dx - px, ay + t * dy - py);
}
/* jarak terdekat antara dua ruas (0 bila berpotongan) */
Val.segDist = function (ax, ay, bx, by, cx, cy, dx, dy) {
  const o1 = vOrient(ax, ay, bx, by, cx, cy), o2 = vOrient(ax, ay, bx, by, dx, dy);
  const o3 = vOrient(cx, cy, dx, dy, ax, ay), o4 = vOrient(cx, cy, dx, dy, bx, by);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return 0;
  return Math.min(vPtSeg(ax, ay, cx, cy, dx, dy), vPtSeg(bx, by, cx, cy, dx, dy), vPtSeg(cx, cy, ax, ay, bx, by), vPtSeg(dx, dy, ax, ay, bx, by));
};
/* titik potong sejati dua ruas (parameter di dalam (0,1)) atau null */
function vCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy, den = rx * sy - ry * sx;
  if (Math.abs(den) <= 1e-12 * Math.hypot(rx, ry) * Math.hypot(sx, sy)) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den, u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? [ax + t * rx, ay + t * ry] : null;
}

/* indeks dinding (grid seragam) untuk uji garis pandang di peta besar. Setiap dinding didaftarkan di semua sel
   yang disentuh kotak pembatasnya (diperlebar eps), lalu ruas uji menelusuri sel dengan DDA (Amanatides & Woo).
   Ini algoritma yang berbeda dari raster bayangan VisTask. */
Val.wallIndex = function (walls, eps) {
  const m = walls.length >> 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < walls.length; i += 2) { x0 = Math.min(x0, walls[i]); x1 = Math.max(x1, walls[i]); y0 = Math.min(y0, walls[i + 1]); y1 = Math.max(y1, walls[i + 1]); }
  const brute = m <= 64;
  const I = { walls, m, eps, brute };
  if (brute || !isFinite(x0)) return I;
  const pad = Math.max(x1 - x0, y1 - y0) * 1e-6 + eps * 2;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const n = Math.max(4, Math.min(512, Math.round(Math.sqrt(m) * 1.5)));
  const cs = Math.max(x1 - x0, y1 - y0) / n, gw = Math.max(1, Math.ceil((x1 - x0) / cs)), gh = Math.max(1, Math.ceil((y1 - y0) / cs));
  const cells = Array.from({ length: gw * gh }, () => []);
  for (let k = 0; k < m; k++) {
    const ax = walls[4 * k], ay = walls[4 * k + 1], bx = walls[4 * k + 2], by = walls[4 * k + 3];
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - eps - x0) / cs)), i1 = Math.min(gw - 1, Math.floor((Math.max(ax, bx) + eps - x0) / cs));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by) - eps - y0) / cs)), j1 = Math.min(gh - 1, Math.floor((Math.max(ay, by) + eps - y0) / cs));
    // hanya sel yang benar-benar dekat ruas (bukan seluruh kotak) agar dinding diagonal panjang tidak memenuhi grid
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = x0 + (i + 0.5) * cs, cy = y0 + (j + 0.5) * cs;
      if (vPtSeg(cx, cy, ax, ay, bx, by) <= cs * 0.7072 + eps) cells[j * gw + i].push(k);
    }
  }
  Object.assign(I, { x0, y0, cs, gw, gh, cells, stamp: new Int32Array(m), tick: 0 });
  return I;
};
/* true bila ruas (x1,y1)–(x2,y2) menyentuh/memotong dinding mana pun (jarak ruas–dinding ≤ eps) */
Val.losBlocked = function (I, xa, ya, xb, yb) {
  const W = I.walls, eps = I.eps;
  const test = (k) => Val.segDist(xa, ya, xb, yb, W[4 * k], W[4 * k + 1], W[4 * k + 2], W[4 * k + 3]) <= eps;
  if (I.brute) { for (let k = 0; k < I.m; k++) if (test(k)) return true; return false; }
  const tk = ++I.tick, cs = I.cs;
  // sel yang dilalui ruas. Cukup sel itu saja: dinding didaftarkan di setiap sel yang pusatnya berjarak ≤ jari-jari
  // lingkaran luar sel + eps dari dinding, jadi dinding yang berjarak ≤ eps dari titik mana pun di sel pasti tercatat.
  let i = Math.floor((xa - I.x0) / cs), j = Math.floor((ya - I.y0) / cs);
  const ie = Math.floor((xb - I.x0) / cs), je = Math.floor((yb - I.y0) / cs);
  const dx = xb - xa, dy = yb - ya, si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1;
  let tMx = dx !== 0 ? ((si > 0 ? (i + 1) * cs + I.x0 : i * cs + I.x0) - xa) / dx : Infinity;
  let tMy = dy !== 0 ? ((sj > 0 ? (j + 1) * cs + I.y0 : j * cs + I.y0) - ya) / dy : Infinity;
  const tDx = dx !== 0 ? cs / Math.abs(dx) : Infinity, tDy = dy !== 0 ? cs / Math.abs(dy) : Infinity;
  for (let guard = 0; guard < 4 * (I.gw + I.gh) + 8; guard++) {
    if (i >= 0 && j >= 0 && i < I.gw && j < I.gh) {
      const L = I.cells[j * I.gw + i];
      for (let q = 0; q < L.length; q++) { const k = L[q]; if (I.stamp[k] === tk) continue; I.stamp[k] = tk; if (test(k)) return true; }
    }
    if (i === ie && j === je) break;
    if (Math.min(tMx, tMy) > 1 + 1e-12) break;   // ruas sudah habis
    if (tMx < tMy) { tMx += tDx; i += si; } else { tMy += tDy; j += sj; }
  }
  return false;
};

/* ---------- VGA: (1) graf visibilitas dengan uji garis pandang langsung ---------- */
/* d: { n, px, py, bit(f, g) → 0/1 dari matriks aplikasi, walls, s }. sources = sel asal yang barisnya diperiksa
   penuh (terhadap semua sel lain). eps = 10⁻⁷·s (toleransi sentuh, sama seperti aplikasi). */
Val.vgaGraph = function (d, sources, tick) {
  const eps = 1e-7 * d.s, I = Val.wallIndex(d.walls, eps);
  const per = []; let pairs = 0, mism = 0; const ex = [];
  for (const f of sources) {
    let ca = 0, cv = 0, fp = 0, fn = 0;
    for (let g = 0; g < d.n; g++) {
      if (g === f) continue;
      const vis = !Val.losBlocked(I, d.px[f], d.py[f], d.px[g], d.py[g]) ? 1 : 0, app = d.bit(f, g);
      ca += app; cv += vis; pairs++;
      if (vis !== app) { mism++; if (app) fp++; else fn++; if (ex.length < 12) ex.push([f, g, app, vis]); }
    }
    per.push({ f, connApp: ca, connVal: cv, fp, fn });
    if (tick) tick();
  }
  return { per, pairs, mism, ex, eps, method: I.brute ? 'brute' : 'grid' };
};

/* ---------- VGA: (1) ukuran dari graf, BFS sederhana ---------- */
/* d: { n, nb(u) → array tetangga u (dari matriks aplikasi, yang sudah diperiksa Val.vgaGraph), px, py, radius,
   local, [row(u) → baris bit u, W] }. Bila row diberikan, BFS berjalan langsung pada baris bit (lebih cepat). Mengembalikan ukuran untuk setiap akar, termasuk histogram kedalaman (untuk contoh hitung manual). */
Val.vgaMeasures = function (d, roots, tick) {
  const n = d.n, R = d.radius > 0 ? d.radius : Infinity, out = [];
  const depth = new Int32Array(n), mark = new Uint8Array(n), uni = new Uint8Array(n);
  const Wd = d.row ? d.W : 0, vis = d.row ? new Uint32Array(Wd) : null;
  const st = d.merge ? new Uint8Array(n) : null;
  for (const s of roots) {
    depth.fill(-1); depth[s] = 0;
    let q = [s], hist = [1];
    if (d.merge) {
      // gabung titik antarlantai: port langsung VGAVisualGlobal depthmapX — daftar per langkah diproses dari
      // belakang; 0 = belum, 1 = sudah masuk daftar, 2 = selesai. Pasangan sel yang diproses ikut memancarkan
      // pada langkah yang sama lalu ditandai selesai tanpa dihitung.
      st.fill(0); st[s] = 1; hist = [];
      let lv = [s], L = 0;
      while (lv.length) {
        const nx = []; let cnt = 0;
        for (let i = lv.length - 1; i >= 0; i--) {
          const u = lv[i]; if (st[u] === 2) continue;
          cnt++;
          if (L < R) {
            for (const v of d.nb(u)) if (st[v] === 0) { st[v] = 1; nx.push(v); }
            st[u] = 2;
            const p = d.merge[u];
            if (p >= 0 && st[p] !== 2) { for (const v of d.nb(p)) if (st[v] === 0) { st[v] = 1; nx.push(v); } st[p] = 2; }
          } else st[u] = 2;
        }
        hist[L] = cnt; lv = nx; L++;
      }
    } else if (d.row) {
      // BFS lapis demi lapis langsung pada baris bit graf (tanpa mengurai baris menjadi daftar)
      vis.fill(0); vis[s >>> 5] |= 1 << (s & 31);
      for (let h = 0; h < q.length; h++) {
        const u = q[h]; if (depth[u] >= R) continue;
        const r = d.row(u), du = depth[u] + 1;
        for (let w = 0; w < Wd; w++) {
          let b = r[w] & ~vis[w]; if (!b) continue;
          vis[w] |= b;
          while (b) { const t = b & -b, v = (w << 5) + 31 - Math.clz32(t); b ^= t; depth[v] = du; q.push(v); hist[du] = (hist[du] || 0) + 1; }
        }
      }
    } else {
      for (let h = 0; h < q.length; h++) {
        const u = q[h]; if (depth[u] >= R) continue;
        for (const v of d.nb(u)) if (depth[v] < 0) { depth[v] = depth[u] + 1; q.push(v); hist[depth[v]] = (hist[depth[v]] || 0) + 1; }
      }
    }
    let nc = 0, td = 0; for (let k = 0; k < hist.length; k++) { nc += hist[k] || 0; td += k * (hist[k] || 0); }
    const o = { id: s, hist, nc, td };
    const N = d.nb(s); o.conn = N.length;
    o.md = nc > 1 ? td / (nc - 1) : NaN;
    o.ra = nc > 2 ? 2 * (o.md - 1) / (nc - 2) : NaN;
    o.D = nc > 2 ? Val.D(nc) : NaN;
    o.rra = o.ra / o.D;
    o.integ = nc > 2 && o.md > 1 ? o.D / o.ra : NaN;
    o.integP = nc > 2 && o.md > 1 ? Val.P(nc) / o.ra : NaN;
    o.integT = nc > 2 && o.md > 1 && td - nc + 1 > 1 ? Val.tekl(nc, td) : NaN;
    // entropi visual (Turner 2001): p_d = n_d/(k−1), d ≥ 1; entropi relatif terhadap q_d = L̄^d e^(−L̄) / (d+1)!
    let ent = NaN, rent = NaN;
    if (nc > 1) {
      ent = 0; rent = 0; let fact = 1;
      for (let k = 1; k < hist.length; k++) {
        const c = hist[k] || 0; if (!c) continue;
        const p = c / (nc - 1); ent -= p * Math.log2(p);
        fact *= (k + 1);
        rent += p * Math.log2(p / (Math.pow(o.md, k) / fact * Math.exp(-o.md)));
      }
    }
    o.ent = ent; o.rent = rent;
    // momen titik: jumlah jarak dan jarak kuadrat ke semua sel yang terlihat
    let fm = 0, sm = 0; for (const v of N) { const dd = Math.hypot(d.px[v] - d.px[s], d.py[v] - d.py[s]); fm += dd; sm += dd * dd; }
    o.fm = fm; o.sm = sm;
    if (d.local) {
      const k = N.length;
      for (const v of N) mark[v] = 1;
      let e = 0, ctl = 0, u = 0;
      for (const v of N) {
        const Nv = d.nb(v); ctl += 1 / Nv.length;
        for (const w of Nv) { if (mark[w]) e++; if (!uni[w]) { uni[w] = 1; u++; } }
      }
      o.clust = k > 1 ? e / (k * (k - 1)) : NaN;
      o.control = k > 1 ? ctl : NaN;
      o.ctrlab = k > 1 && u > 0 ? k / u : NaN;
      for (const v of N) { mark[v] = 0; for (const w of d.nb(v)) uni[w] = 0; }
    }
    out.push(o);
    if (tick) tick();
  }
  return out;
};

/* ---------- VGA metrik & sudut (VGAMetric / VGAAngular depthmapX), ditulis ulang tanpa antrean prioritas:
   setiap langkah memilih entri terbuka terkecil (kunci float, lalu piksel kolom·65536 + baris) dengan pencarian
   linear. Aturan: sel memancar hanya bila kuncinya 0 atau sel itu "pojok" (di/dekat sel terhalang); entri
   (kunci, piksel) yang sama tidak dimasukkan dua kali (std::set). d: { n, nb(u), gi, gj, corner, merge, s }.
   Hasil per akar: { mspa, mspl, msld, mnc, mpd } (metrik) atau { amd, atd, anc } (sudut). ---------- */
Val.vgaPath = function (d, roots, kind, radius, tick) {
  const n = d.n, metric = kind === 'metric', R = radius > 0 ? radius : -1, f32 = Math.fround, out = [];
  const dist = new Float64Array(n), cum = new Float64Array(n), done = new Uint8Array(n), lastKey = new Float64Array(n);
  const turn = (a, b, c) => {
    if (c < 0) return 0;
    const ax = d.gi[a] - d.gi[b], ay = d.gj[a] - d.gj[b], bx = d.gi[b] - d.gi[c], by = d.gj[b] - d.gj[c];
    return f32(Math.acos((ax * bx + ay * by) / (Math.sqrt(ax * ax + ay * ay) * Math.sqrt(bx * bx + by * by) + 1e-12)) / (Math.PI / 2));
  };
  for (const r of roots) {
    dist.fill(metric ? -1 : 0); cum.fill(metric ? 0 : -1); done.fill(0); lastKey.fill(NaN);
    if (!metric) cum[r] = 0;
    const K = [], P = [], U = [], Ls = [];   // daftar entri terbuka
    const add = (key, u, last) => { if (lastKey[u] === key) return; lastKey[u] = key; K.push(key); P.push(d.gi[u] * 65536 + d.gj[u]); U.push(u); Ls.push(last); };
    const emit = (u, here, last) => {
      if (!(here === 0 || d.corner[u])) return;
      for (const v of d.nb(u)) {
        if (done[v]) continue;
        if (metric) {
          const dx = d.gi[v] - d.gi[u], dy = d.gj[v] - d.gj[u], dd = Math.sqrt(dx * dx + dy * dy);
          if (dist[v] === -1 || here + dd < dist[v]) { dist[v] = f32(here + f32(dd)); cum[v] = f32(cum[u] + turn(v, u, last)); add(dist[v], v, u); }
        } else {
          const a = turn(v, u, last);
          if (cum[v] === -1 || f32(here + a) < cum[v]) { cum[v] = f32(cum[u] + a); add(cum[v], v, u); }
        }
      }
    };
    add(0, r, -1);
    let td = 0, ta = 0, eu = 0, nodes = 0;
    while (K.length) {
      let m = 0;
      for (let i = 1; i < K.length; i++) if (K[i] < K[m] || (K[i] === K[m] && P[i] < P[m])) m = i;
      const here = K[m], u = U[m], last = Ls[m];
      const e = K.length - 1; K[m] = K[e]; P[m] = P[e]; U[m] = U[e]; Ls[m] = Ls[e]; K.pop(); P.pop(); U.pop(); Ls.pop();
      if (R !== -1 && (metric ? here * d.s > R : here > R)) break;
      if (done[u]) continue;
      emit(u, here, last); done[u] = 1;
      if (metric) {
        td = f32(td + f32(here * d.s)); ta = f32(ta + cum[u]);
        const dx = d.gi[u] - d.gi[r], dy = d.gj[u] - d.gj[r]; eu = f32(eu + f32(d.s * Math.sqrt(dx * dx + dy * dy)));
      } else ta = f32(ta + cum[u]);
      nodes++;
      const p = d.merge ? d.merge[u] : -1;
      if (p >= 0 && !done[p]) { cum[p] = cum[u]; emit(p, here, -1); done[p] = 1; }
    }
    out.push(metric ? { id: r, mspa: f32(ta / nodes), mspl: f32(td / nodes), msld: f32(eu / nodes), mnc: nodes, mpd: f32(Math.max(0, f32(td - eu)) / nodes) }
      : { id: r, amd: nodes > 0 ? f32(ta / nodes) : NaN, atd: ta, anc: nodes });
    if (tick) tick();
  }
  return out;
};
/* Jarak jalan terpendek EKSAK pada graf visibilitas (boleh berbelok di sel mana pun), presisi ganda,
   tanpa pasangan gabung. Untuk mengukur besar pendekatan "belok hanya di dekat dinding" depthmapX. */
Val.vgaMetricExact = function (d, roots, radius) {
  const n = d.n, out = [], dist = new Float64Array(n), done = new Uint8Array(n), R = radius > 0 ? radius : Infinity;
  for (const r of roots) {
    dist.fill(Infinity); done.fill(0); dist[r] = 0;
    let td = 0, nodes = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || best * d.s > R) break;
      done[u] = 1; td += best * d.s; nodes++;
      for (const v of d.nb(u)) {
        if (done[v]) continue;
        const dx = d.gi[v] - d.gi[u], dy = d.gj[v] - d.gj[u], nd = best + Math.sqrt(dx * dx + dy * dy);
        if (nd < dist[v]) dist[v] = nd;
      }
    }
    out.push({ id: r, mspl: td / nodes, mnc: nodes });
  }
  return out;
};

/* ---------- Through Vision: ditulis ulang dari definisi quickPixelateLine (daftar piksel lengkap, elemen pertama
   dan terakhir dibuang), dihitung untuk SEMUA pasangan. d: { n, nb(u), gi(u), gj(u) } dengan gi/gj = kolom/baris depthmapX. */
Val.throughVision = function (d, tick) {
  const at = new Map(), out = new Float64Array(d.n);
  for (let u = 0; u < d.n; u++) at.set(d.gi(u) + ',' + d.gj(u), u);
  const line = (p, q) => {
    let dx = q[0] - p[0], dy = q[1] - p[1]; const L = [], n = Math.max(Math.abs(dx), Math.abs(dy));
    if (Math.abs(dx) === Math.abs(dy)) return L;
    const flat = Math.abs(dx) > Math.abs(dy); dx /= n; dy /= n;
    let x = p[0] + 0.5, y = p[1] + 0.5;
    for (let k = 0; k <= n; k++, x += dx, y += dy) {
      const s = flat ? y : x;
      if (Math.abs(Math.floor(s) - s) < 1e-9) { L.push(flat ? [Math.floor(x), Math.floor(y + 0.5)] : [Math.floor(x + 0.5), Math.floor(y)], flat ? [Math.floor(x), Math.floor(y - 0.5)] : [Math.floor(x - 0.5), Math.floor(y)]); }
      else L.push([Math.floor(x), Math.floor(y)]);
    }
    return L.slice(1, -1);
  };
  for (let u = 0; u < d.n; u++) {
    for (const v of d.nb(u)) for (const [i, j] of line([d.gi(v), d.gj(v)], [d.gi(u), d.gj(u)])) { const c = at.get(i + ',' + j); if (c !== undefined) out[c]++; }
    if (tick) tick(u);
  }
  return out;
};

/* ---------- isovist: (1) poligon dengan sinar brute force + rumus ukuran ditulis ulang ---------- */
/* walls: dinding asli; bb: kotak batas (4 sisinya ikut menjadi penghalang, seperti aplikasi/depthmapX).
   Sudut kritis = setiap ujung dinding, setiap titik silang dua dinding, dan 4 sudut kotak; sinar ke a − ε, a, a + ε
   (ε = 10⁻⁶ rad); titik kena = perpotongan terdekat terhadap SEMUA dinding (tanpa grid). Dinding yang tepat segaris
   dengan sinar menghentikan sinar di ujung terdekatnya (definisi depthmapX; titik pandang segaris dinding → "duri"). */
Val.isoPrepare = function (walls, bb) {
  const W = Array.from(walls);
  W.push(bb.x0, bb.y0, bb.x1, bb.y0, bb.x1, bb.y0, bb.x1, bb.y1, bb.x1, bb.y1, bb.x0, bb.y1, bb.x0, bb.y1, bb.x0, bb.y0);
  const m = W.length >> 2, pts = [];
  for (let k = 0; k < m; k++) pts.push(W[4 * k], W[4 * k + 1], W[4 * k + 2], W[4 * k + 3]);
  for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) {
    const p = vCross(W[4 * a], W[4 * a + 1], W[4 * a + 2], W[4 * a + 3], W[4 * b], W[4 * b + 1], W[4 * b + 2], W[4 * b + 3]);
    if (p) pts.push(p[0], p[1]);
  }
  let sz = 0; for (let k = 0; k < W.length; k += 2) sz = Math.max(sz, Math.abs(W[k]), Math.abs(W[k + 1]));
  return { W, m, pts, I: m > 64 ? Val.wallIndex(W, 1e-7 * (1 + 8 * sz)) : null };
};
Val.isovist = function (P, ox, oy) {
  const W = P.W, m = P.m, eps = 1e-6, A = [];
  for (let i = 0; i < P.pts.length; i += 2) { const a = Math.atan2(P.pts[i + 1] - oy, P.pts[i] - ox); A.push(a - eps, a, a + eps); }
  A.sort((x, y) => x - y);
  const xs = [], ys = [], ang = [], hitK = [];
  let last = -Infinity;
  for (const a of A) {
    if (a - last < 1e-10) continue; last = a;
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = Infinity, bk = -1;
    for (let k = 0; k < m; k++) {
      const ax = W[4 * k], ay = W[4 * k + 1], ex = W[4 * k + 2] - ax, ey = W[4 * k + 3] - ay, L = Math.hypot(ex, ey);
      const qx = ax - ox, qy = ay - oy, den = dx * ey - dy * ex;
      if (Math.abs(den) <= 1e-12 * L) {
        // dinding sejajar sinar. Bila terletak PADA garis sinar, dinding itu terlihat "dari ujung": sinar berhenti di
        // ujung terdekat (definisi depthmapX — blok selebar nol, intersection_point garis sejajar → ujung dinding)
        if (Math.abs(qx * dy - qy * dx) > 1e-9 * (Math.hypot(qx, qy) + L)) continue;
        const t1 = qx * dx + qy * dy, t2 = (qx + ex) * dx + (qy + ey) * dy, tn = Math.min(t1, t2);
        if (tn > 1e-9 && tn < best) { best = tn; bk = k; }
        continue;
      }
      const t = (qx * ey - qy * ex) / den, u = (qx * dy - qy * dx) / den;
      if (t > 1e-12 && u >= -1e-12 && u <= 1 + 1e-12 && t < best) { best = t; bk = k; }
    }
    if (bk < 0) continue;
    xs.push(ox + dx * best); ys.push(oy + dy * best); ang.push(a); hitK.push(bk);
  }
  return Val.isoMeasures(xs, ys, ox, oy, W, P.I);
};
/* ukuran dari poligon (rumus ditulis ulang): luas & titik berat shoelace, keliling, kekompakan 4πA/P²,
   radial maks (simpul terjauh), radial min (jarak ke tepi terdekat), drift (jarak & arah ke titik berat),
   oklusivitas = jumlah panjang tepi poligon yang TIDAK terletak pada dinding mana pun (brute force); dinding yang garisnya
   melewati titik pandang (terlihat tepat dari samping) tidak dihitung sebagai bidang dinding (definisi depthmapX). */
Val.isoMeasures = function (xs, ys, ox, oy, W, I) {
  const m = xs.length; let a2 = 0, cx = 0, cy = 0, per = 0, maxr = 0, minr = Infinity, occ = 0;
  // indeks grid dinding untuk uji "tepi di dinding" (peta besar); toleransi indeks ≥ toleransi uji
  if (!I && W.length / 4 > 64) {
    let sz = 0; for (let k = 0; k < W.length; k += 2) sz = Math.max(sz, Math.abs(W[k] - ox), Math.abs(W[k + 1] - oy));
    I = Val.wallIndex(W, 1e-7 * (1 + 4 * sz));
  }
  const cand = (x, y) => {
    if (!I || I.brute || !I.cells) return null;
    const i = Math.floor((x - I.x0) / I.cs), j = Math.floor((y - I.y0) / I.cs);
    return i >= 0 && j >= 0 && i < I.gw && j < I.gh ? I.cells[j * I.gw + i] : [];
  };
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m, x1 = xs[i], y1 = ys[i], x2 = xs[j], y2 = ys[j];
    const c = (x1 - ox) * (y2 - oy) - (x2 - ox) * (y1 - oy);
    a2 += c; cx += (x1 + x2 - 2 * ox) * c; cy += (y1 + y2 - 2 * oy) * c;
    const L = Math.hypot(x2 - x1, y2 - y1); per += L;
    maxr = Math.max(maxr, Math.hypot(x1 - ox, y1 - oy));
    minr = Math.min(minr, vPtSeg(ox, oy, x1, y1, x2, y2));
    if (L > 1e-9) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, tol = 1e-7 * (1 + Math.hypot(mx - ox, my - oy));
      let on = false;
      const onK = (k4) => {
        // dinding yang garisnya melewati titik pandang terlihat "dari samping" (lebar sudut nol): bukan bidang terlihat
        const ex = W[k4 + 2] - W[k4], ey = W[k4 + 3] - W[k4 + 1], L = Math.hypot(ex, ey);
        if (Math.abs((W[k4] - ox) * ey - (W[k4 + 1] - oy) * ex) <= 1e-9 * L * (Math.hypot(W[k4] - ox, W[k4 + 1] - oy) + L)) return false;
        return vPtSeg(mx, my, W[k4], W[k4 + 1], W[k4 + 2], W[k4 + 3]) <= tol;
      };
      const cl = cand(mx, my);
      if (cl) { for (let q = 0; q < cl.length && !on; q++) on = onK(4 * cl[q]); }
      else for (let k = 0; k < W.length && !on; k += 4) on = onK(k);
      if (!on) occ += L;
    }
  }
  const area = Math.abs(a2) / 2;
  const gx = a2 !== 0 ? ox + cx / (3 * a2) : ox, gy = a2 !== 0 ? oy + cy / (3 * a2) : oy;
  const drift = Math.hypot(gx - ox, gy - oy);
  let dang = Math.atan2(gy - oy, gx - ox) * 180 / Math.PI; if (dang < 0) dang += 360;
  return { m, xs, ys, area, perimeter: per, compactness: per > 0 ? 4 * Math.PI * area / (per * per) : NaN, maxRadial: maxr, minRadial: minr, occlusivity: occ, drift, driftAngle: dang, centroid: [gx, gy] };
};

/* ---------- axial: (1) graf dari perpotongan garis, brute force semua pasangan ---------- */
/* dua garis tersambung bila jarak terdekat kedua ruas ≤ max(toleransi, 10⁻⁹·panjang terpanjang); lalu unlink
   dibuang dan link manual ditambahkan (data masukan pengguna, sama seperti aplikasi). */
Val.axialGraph = function (lines, tol, unlinkKeys, links) {
  const L = lines.length >> 2, nb = Array.from({ length: L }, () => new Set());
  const len = (i) => Math.hypot(lines[4 * i + 2] - lines[4 * i], lines[4 * i + 3] - lines[4 * i + 1]);
  for (let i = 0; i < L; i++) for (let j = i + 1; j < L; j++) {
    const lim = Math.max(tol, 1e-9 * Math.max(len(i), len(j), 1));
    const dd = Val.segDist(lines[4 * i], lines[4 * i + 1], lines[4 * i + 2], lines[4 * i + 3], lines[4 * j], lines[4 * j + 1], lines[4 * j + 2], lines[4 * j + 3]);
    if (dd <= lim && !(unlinkKeys && unlinkKeys.has(i + ',' + j))) { nb[i].add(j); nb[j].add(i); }
  }
  for (const [i, j] of links || []) if (i !== j && i < L && j < L) { nb[i].add(j); nb[j].add(i); }
  return nb.map(s => Array.from(s).sort((a, b) => a - b));
};
/* membandingkan dua daftar ketetanggaan: jumlah sambungan yang sama, hanya di aplikasi, hanya di validator */
Val.edgeDiff = function (nbA, nbV) {
  let same = 0, onlyA = 0, onlyV = 0; const ex = [];
  for (let i = 0; i < nbA.length; i++) {
    const a = new Set(nbA[i]), v = new Set(nbV[i] || []);
    for (const j of a) if (j > i) { if (v.has(j)) same++; else { onlyA++; if (ex.length < 12) ex.push([i, j, 'app']); } }
    for (const j of v) if (j > i && !a.has(j)) { onlyV++; if (ex.length < 12) ex.push([i, j, 'val']); }
  }
  return { same, onlyA, onlyV, ex };
};
/* ukuran axial per akar dan per radius (definisi depthmapX, ditulis ulang) */
Val.axialMeasures = function (nb, roots, radii, tick) {
  const n = nb.length, out = [], depth = new Int32Array(n);
  for (const s of roots) {
    depth.fill(-1); depth[s] = 0; const q = [s], hist = [1];
    for (let h = 0; h < q.length; h++) { const u = q[h]; for (const v of nb[u]) if (depth[v] < 0) { depth[v] = depth[u] + 1; q.push(v); hist[depth[v]] = (hist[depth[v]] || 0) + 1; } }
    const maxD = hist.length - 1;
    const o = { id: s, conn: nb[s].length, hist, byR: [] };
    let ctl = 0; for (const v of nb[s]) ctl += 1 / nb[v].length; o.control = nb[s].length ? ctl : NaN;
    o.ctrlab = (hist[1] || 0) > 0 ? hist[1] / (hist[1] + (hist[2] || 0)) : NaN;
    for (const r0 of radii) {
      const r = r0 > 0 ? r0 : Infinity, lim = Math.min(maxD, r);
      let td = 0, nc = 1; for (let k = 1; k <= lim; k++) { td += k * (hist[k] || 0); nc += hist[k] || 0; }
      const z = { r: r0, td, nc };
      z.md = nc > 1 ? td / (nc - 1) : NaN;
      z.ra = nc > 2 && z.md > 1 ? 2 * (z.md - 1) / (nc - 2) : NaN;
      z.D = nc > 2 ? Val.D(nc) : NaN;
      z.rra = z.ra / z.D;
      z.integ = isFinite(z.ra) ? z.D / z.ra : NaN;
      z.integT = isFinite(z.ra) && td - nc + 1 > 1 ? Val.tekl(nc, td) : NaN;
      // entropi axial (depthmapX): p = n_d / k (k termasuk akar); entropi relatif terhadap L̄^(d−1) e^(−L̄) / d!
      // harmonic mean depth = s / Σ(1/n_d) dengan s = min(r+1, kedalaman maks + 2); intensity = k·E/(TD − k)
      if (nc > 1) {
        const size = Math.min(r + 1, maxD + 2);
        let ent = 0, rent = 0, fact = 1, harm = 0;
        for (let kk = 0; kk < size; kk++) {
          const c = kk + 1 <= lim ? (hist[kk + 1] || 0) : 0;
          if (!c) continue;
          const p = c / nc; ent -= p * Math.log2(p);
          fact *= (kk + 1);
          rent += p * Math.log2(p / (Math.pow(z.md, kk) / fact * Math.exp(-z.md)));
          harm += 1 / c;
        }
        z.ent = ent; z.rent = rent; z.harm = size / harm; z.intens = td > nc ? nc * ent / (td - nc) : NaN;
      } else { z.ent = z.rent = z.harm = z.intens = NaN; }
      o.byR.push(z);
    }
    out.push(o);
    if (tick) tick();
  }
  return out;
};
/* BFS dengan jumlah jalur terpendek σ */
function vBfsSigma(nb, s, dist, sig) {
  dist.fill(-1); sig.fill(0); dist[s] = 0; sig[s] = 1; const q = [s];
  for (let h = 0; h < q.length; h++) { const u = q[h]; for (const v of nb[u]) { if (dist[v] < 0) { dist[v] = dist[u] + 1; q.push(v); } if (dist[v] === dist[u] + 1) sig[v] += sig[u]; } }
}
/* (2) choice eksak dengan cara MENGHITUNG JALUR (berbeda dari akumulasi Brandes):
   CH(v) = Σ_{s≠t, s≠v≠t, d(s,t) ≤ r} σ_sv·σ_vt / σ_st bila d(s,v) + d(v,t) = d(s,t) — pasangan berurutan. */
Val.axialChoiceExact = function (nb, targets, radius, tick) {
  const n = nb.length, r = radius > 0 ? radius : Infinity;
  const dv = targets.map(() => new Int32Array(n)), sv = targets.map(() => new Float64Array(n));
  targets.forEach((v, q) => vBfsSigma(nb, v, dv[q], sv[q]));
  const ds = new Int32Array(n), ss = new Float64Array(n), ch = new Float64Array(targets.length);
  for (let s = 0; s < n; s++) {
    vBfsSigma(nb, s, ds, ss);
    for (let q = 0; q < targets.length; q++) {
      const v = targets[q], D = dv[q], Sg = sv[q]; if (v === s || D[s] < 0) continue;
      const dsv = D[s];
      for (let t = 0; t < n; t++) {
        if (t === s || t === v || ds[t] < 0 || ds[t] > r) continue;
        if (D[t] >= 0 && dsv + D[t] === ds[t]) ch[q] += Sg[s] * Sg[t] / ss[t];
      }
    }
    if (tick && (s & 63) === 0) tick();
  }
  return ch;
};
/* (1) kekekalan jumlah choice: setiap pasangan berurutan (s,t) dengan d(s,t) ≤ r menyumbang (d − 1) garis
   perantara, apa pun jalur yang dipilih → Σ_v CH(v) = Σ_{s≠t, d ≤ r} (d(s,t) − 1). Berlaku juga untuk choice
   "seperti depthmapX" yang memilih satu jalur acak per pasangan. */
Val.axialChoiceTotal = function (nb, radius) {
  const n = nb.length, r = radius > 0 ? radius : Infinity, dist = new Int32Array(n), sig = new Float64Array(n);
  let tot = 0;
  for (let s = 0; s < n; s++) { vBfsSigma(nb, s, dist, sig); for (let t = 0; t < n; t++) if (t !== s && dist[t] > 0 && dist[t] <= r) tot += dist[t] - 1; }
  return tot;
};

/* ---------- segmen ---------- */
/* (1) sudut belok setiap sambungan dihitung ulang dari koordinat: x = sudut/90° antara arah keluar segmen a
   (melalui ujung yang bertemu) dan arah masuk segmen b. State = 2·segmen + sisi (lihat Geo.segmentGraph). */
Val.segAngles = function (M) {
  const segs = M.segs, N = M.N; let n = 0, maxDiff = 0, bad = 0; const ex = [];
  const endXY = (s, e) => [segs[4 * s + 2 * e], segs[4 * s + 2 * e + 1]];
  for (let f = 0; f < 2 * N; f++) for (let e = M.outStart[f]; e < M.outStart[f + 1]; e++) {
    const t = M.outTo[e], a = f >> 1, b = t >> 1;
    const ea = (f & 1) === 0 ? 1 : 0, eb = (t & 1) === 0 ? 0 : 1;          // ujung a yang dilewati keluar, ujung b tempat masuk
    const [pax, pay] = endXY(a, ea), [qax, qay] = endXY(a, 1 - ea), [pbx, pby] = endXY(b, eb), [qbx, qby] = endXY(b, 1 - eb);
    const ux = pax - qax, uy = pay - qay, vx = qbx - pbx, vy = qby - pby;
    let c = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy)); c = Math.max(-1, Math.min(1, c));
    const x = 2 * Math.acos(c) / Math.PI, gap = Math.hypot(pax - pbx, pay - pby);
    const dif = Math.abs(x - M.outX[e]); n++;
    if (dif > maxDiff) maxDiff = dif;
    if (dif > 1e-6) { bad++; if (ex.length < 10) ex.push([a, b, M.outX[e], x, gap]); }
  }
  return { n, maxDiff, bad, ex };
};
/* antrean prioritas biner sederhana dengan kunci [k1, k2, urutan] (urutan masuk memecah seri: FIFO) */
function VHeap() { this.a = []; this.seq = 0; }
VHeap.prototype.less = function (x, y) { return x[0] < y[0] || (x[0] === y[0] && (x[1] < y[1] || (x[1] === y[1] && x[2] < y[2]))); };
VHeap.prototype.push = function (k1, k2, val) {
  const a = this.a, it = [k1, k2, this.seq++, val]; a.push(it); let i = a.length - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (this.less(a[i], a[p])) { [a[i], a[p]] = [a[p], a[i]]; i = p; } else break; }
};
VHeap.prototype.pop = function () {
  const a = this.a, top = a[0], last = a.pop();
  if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && this.less(a[l], a[m])) m = l; if (r < a.length && this.less(a[r], a[m])) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } }
  return top;
};
/* (1) tulip: Dijkstra pada state dengan bobot bin bulat w = ⌊fl32(fl32(x)·TB)·½⌋, TB = ⌊B/2⌋ + 1 (definisi
   depthmapX segmtulip). Akar = kedua state segmen s (kedalaman 0). Kedalaman segmen = min dua state-nya.
   Radius: sudut → jarak bin ≤ ⌊R·TB·½⌋; metrik → panjang jalur (titik tengah akar → titik tengah induk) +
   ½ panjang segmen ≤ R, memakai jalur dengan bin terkecil lalu panjang terkecil; langkah → jumlah segmen ≤ R.
   TD dalam satuan sudut (jumlah bin ÷ ((TB−1)/2), 90° = 1), sama seperti kolom "T… Total Depth". */
Val.segTulip = function (M, roots, radius, rtype, bins, tick) {
  const N = M.N, TB = Math.floor(bins / 2) + 1, f32 = Math.fround;
  const w = new Int32Array(M.outTo.length);
  for (let e = 0; e < w.length; e++) w[e] = Math.floor(f32(f32(M.outX[e]) * TB) * 0.5);
  const len = Float64Array.from(M.len, v => f32(v));
  const R = radius > 0 ? radius : Infinity, rBins = rtype === 'angular' && isFinite(R) ? Math.floor(R * TB * 0.5) : Infinity;
  const dist = new Float64Array(2 * N), met = new Float64Array(2 * N), steps = new Int32Array(2 * N), done = new Uint8Array(2 * N);
  const out = [];
  for (const s of roots) {
    dist.fill(Infinity); met.fill(Infinity); done.fill(0);
    const H = new VHeap();
    for (const st of [2 * s, 2 * s + 1]) { dist[st] = 0; met[st] = f32(0.5 * len[s]); steps[st] = 0; H.push(0, met[st], st); }
    while (H.a.length) {
      const it = H.pop(), u = it[3]; if (done[u]) continue; done[u] = 1;
      for (let e = M.outStart[u]; e < M.outStart[u + 1]; e++) {
        const v = M.outTo[e], b = v >> 1, nd = dist[u] + w[e];
        if (isFinite(R)) {
          if (rtype === 'angular' && nd > rBins) continue;
          if (rtype === 'metric' && met[u] + len[b] * 0.5 > R) continue;
          if (rtype === 'steps' && steps[u] >= R) continue;
        }
        const nm = f32(met[u] + len[b]);
        if (!done[v] && (nd < dist[v] || (nd === dist[v] && nm < met[v]))) { dist[v] = nd; met[v] = nm; steps[v] = steps[u] + 1; H.push(nd, nm, v); }
      }
    }
    let nc = 0, tdb = 0;
    for (let j = 0; j < N; j++) { const d = j === s ? 0 : Math.min(dist[2 * j], dist[2 * j + 1]); if (isFinite(d)) { nc++; tdb += d; } }
    // TD dilaporkan dalam satuan sudut (90° = 1): jumlah bin ÷ ((TB − 1)/2)
    out.push({ id: s, nc, tdBins: tdb, td: tdb / ((TB - 1) * 0.5) });
    if (tick) tick();
  }
  return out;
};
/* (1) sudut penuh (definisi depthmapX segmangular): Dijkstra per SEGMEN dengan kunci sudut kumulatif float 32-bit;
   segmen dikunjungi sekali (arah masuk pertama yang menentukan sisi lanjutannya), seri diambil sesuai urutan masuk. */
Val.segAngular = function (M, roots, radius, tick) {
  const N = M.N, f32 = Math.fround, R = radius > 0 ? radius : Infinity, cov = new Uint8Array(N), out = [];
  const ob = (st) => { const l = []; for (let e = M.outStart[st]; e < M.outStart[st + 1]; e++) l.push(e); return l.sort((x, y) => (M.outTo[x] >> 1) - (M.outTo[y] >> 1)); };
  const lists = Array.from({ length: 2 * N }, (_, st) => ob(st));
  const X = Float64Array.from(M.outX, v => f32(v));
  for (const s of roots) {
    cov.fill(0); const H = new VHeap(); H.push(0, 0, [s, 0]);
    let nc = 0, td = 0;
    while (H.a.length) {
      const it = H.pop(), key = it[0], ref = it[3][0], dir = it[3][1];
      if (cov[ref]) continue; cov[ref] = 1; nc++; td += key;
      for (let side = 0; side < 2; side++) {
        if ((side === 0 && dir === -1) || (side === 1 && dir === 1)) continue;
        for (const e of lists[2 * ref + side]) {
          const v = M.outTo[e], c = v >> 1; if (cov[c]) continue;
          const ang = key + X[e]; if (ang > R) continue;
          H.push(f32(ang), 0, [c, (v & 1) === 0 ? 1 : -1]);
        }
      }
    }
    out.push({ id: s, nc, td, md: nc > 1 ? td / (nc - 1) : NaN });
    if (tick) tick();
  }
  return out;
};
/* (2) jarak eksak per STATE (tanpa pembulatan/bin, setiap arah dijelajahi): sudut (x), topologis (0 di garis yang
   sama, 1 bila berganti garis) atau metrik (titik tengah ke titik tengah). Untuk membandingkan definisi depthmapX
   (bin, kunjungan sekali per segmen) dengan jarak terpendek matematis. */
/* ---------- tulip "seperti depthmapX" lengkap (segmtulip.cpp): pohon satu jalur per akar, choice, ukuran berbobot.
   Ditulis ulang tanpa antrean terurut: setiap langkah memindai keranjang aktif mencari m terkecil (seri: yang terakhir
   dimasukkan), dan choice dihitung dari UKURAN SUBPOHON (aplikasi: penelusuran dari daun).
   M: peta segmen aplikasi (outStart/outTo/outX/len), roots: semua akar yang ikut dijumlah ke choice,
   W: bobot per segmen (Float32) atau null. Hasil: { per: [{id, nc, td, tw, twd}], ch, chw } (td/twd dalam satuan sudut). */
Val.segTulipOfficial = function (M, roots, radius, rtype, bins, W, tick) {
  const N = M.N, f32 = Math.fround, TB = Math.floor(bins / 2) + 1, conv = (TB - 1) * 0.5;
  const len = Float64Array.from(M.len, v => f32(v)), Wf = W ? Float64Array.from(W, v => f32(v)) : null;
  const S2 = 2 * N, edges = [];   // daftar keluar per state, urut nomor segmen tujuan
  for (let st = 0; st < S2; st++) {
    const l = []; for (let e = M.outStart[st]; e < M.outStart[st + 1]; e++) l.push([M.outTo[e], Math.floor(f32(f32(M.outX[e]) * TB) * 0.5)]);
    l.sort((a, b) => (a[0] >> 1) - (b[0] >> 1)); edges.push(l);
  }
  const R = radius > 0 ? radius : Infinity, rB = rtype === 'angular' && isFinite(R) ? Math.floor(R * TB * 0.5) : R;
  const ch = new Float64Array(N), chw = new Float64Array(N), per = [];
  const reached = new Uint8Array(S2), dep = new Int32Array(S2), par = new Int32Array(S2), hasChild = new Uint8Array(S2);
  for (const s of roots) {
    reached.fill(0); par.fill(-1); hasChild.fill(0); dep.fill(0);
    const bk = Array.from({ length: TB }, () => []);   // isi: [ref, dir, pref, pdir, sd, m, urutan masuk]
    let seq = 0, open = 1, cur = 0, level = 0;
    bk[0].push([s, 0, -1, 0, 0, f32(0.5 * len[s]), seq++]);
    while (open > 0) {
      while (!bk[cur].length) { level++; cur = (cur + 1) % TB; }
      let bi = 0; const B = bk[cur];
      for (let i = 1; i < B.length; i++) if (B[i][5] < B[bi][5] || (B[i][5] === B[bi][5] && B[i][6] > B[bi][6])) bi = i;
      const it = B[bi]; B.splice(bi, 1); open--;
      const [ref, dir, pref, pdir, sd, m] = it, me = 2 * ref + (dir === 1 ? 0 : 1);
      if (reached[me]) continue;
      if (pref !== -1) { reached[me] = 1; dep[me] = level; par[me] = 2 * pref + (pdir === 1 ? 0 : 1); hasChild[par[me]] = 1; }
      else { reached[2 * ref] = 1; reached[2 * ref + 1] = 1; }
      for (let side = 0; side < 2; side++) {
        if ((side === 0 && dir === -1) || (side === 1 && dir === 1)) continue;
        for (const [v, x] of edges[2 * ref + side]) {
          if (reached[v]) continue;
          const cref = v >> 1, sl = len[cref];
          if (isFinite(R)) {
            if (rtype === 'angular' && level + x > rB) continue;
            if (rtype === 'metric' && m + sl * 0.5 > R) continue;
            if (rtype === 'steps' && sd >= R) continue;
          }
          bk[(cur + x) % TB].push([cref, (v & 1) === 0 ? 1 : -1, ref, side === 0 ? 1 : -1, sd + 1, f32(m + sl), seq++]);
          open++;
        }
      }
    }
    let nc = 0, td = 0, tw = 0, twd = 0;
    const chosen = new Int32Array(N).fill(-1);
    for (let j = 0; j < N; j++) {
      const a = reached[2 * j], b = reached[2 * j + 1]; if (!a && !b) continue;
      const st = a && b ? (dep[2 * j] < dep[2 * j + 1] ? 2 * j : 2 * j + 1) : (a ? 2 * j : 2 * j + 1);
      chosen[j] = st; nc++; td += dep[st];
      if (Wf) { tw += Wf[j]; twd += dep[st] * Wf[j]; }
    }
    // choice: T = rantai induk dari setiap state terpilih yang tidak punya anak (selain akar), berhenti sebelum akar
    const inT = new Uint8Array(S2), Tlist = [];
    for (let j = 0; j < N; j++) {
      const st = chosen[j]; if (st < 0 || j === s || hasChild[st]) continue;
      for (let k = st; k >= 0 && (k >> 1) !== s && !inT[k]; k = par[k]) { inT[k] = 1; Tlist.push(k); }
    }
    const below = new Float64Array(S2), wbelow = new Float64Array(S2), rootGets = new Float64Array(S2), ws = Wf ? Wf[s] : 0;
    for (const k of Tlist) {   // tambahkan k ke setiap leluhurnya di T; leluhur teratas menunjuk state akar
      let a = par[k];
      while (a >= 0 && inT[a]) { below[a] += 1; if (Wf) wbelow[a] += Wf[k >> 1] * ws; a = par[a]; }
      if (Wf && a >= 0) rootGets[a] += Wf[k >> 1] * ws / 2;
    }
    for (const k of Tlist) { ch[k >> 1] += below[k]; if (Wf) chw[k >> 1] += wbelow[k] + Wf[k >> 1] * ws / 2; }
    if (Wf) for (let k = 0; k < S2; k++) if (rootGets[k]) chw[k >> 1] += rootGets[k];
    per.push({ id: s, nc, td: td / conv, tw, twd: twd / conv });
    if (tick) tick();
  }
  return { per, ch, chw };
};
/* ---------- analisis segmen topologis / metrik depthmapX (segmtopological.cpp, segmmetric.cpp), ditulis ulang.
   Keranjang: 2 (topologis) atau 512 (metrik, berdasar panjang); keranjang diambil dari belakang (LIFO).
   Choice: saat segmen c pertama kali terlihat dari akar dengan c > akar, setiap segmen di rantai prev dari c
   mendapat +1 (dan +panjang akar × panjang c untuk [SLW]). Hasil per akar + choice dijumlah atas roots. */
Val.segTopoMet = function (M, roots, radius, metric, tick) {
  const N = M.N, f32 = Math.fround, len = Float64Array.from(M.len, v => f32(v)), axr = M.parent;
  const nbr = [];   // tetangga per segmen: sisi belakang lalu depan, masing-masing urut nomor segmen
  for (let j = 0; j < N; j++) {
    const l = [];
    for (const side of [1, 0]) { const t = []; for (let e = M.outStart[2 * j + side]; e < M.outStart[2 * j + side + 1]; e++) t.push(M.outTo[e] >> 1); t.sort((a, b) => a - b); l.push(...t); }
    nbr.push(l);
  }
  let mx = 0; for (let i = 0; i < N; i++) if (len[i] > mx) mx = len[i];
  const maxseg = f32(mx), nb = metric ? 512 : 2, R = radius > 0 ? radius : -1, NEVER = 4294967295;
  const ch = new Float64Array(N), chw = new Float64Array(N), per = [];
  const prev = new Int32Array(N), dist = new Float64Array(N), done = new Uint8Array(N), seen = new Float64Array(N);
  for (const s of roots) {
    seen.fill(NEVER); done.fill(0);
    const bins = Array.from({ length: nb }, () => []);
    let bin = 0, depth = 0, open = 1;
    const rl = len[s];
    bins[0].push(s); prev[s] = -1; dist[s] = rl * 0.5;
    let tot = 0, wt = 0, wtd = 0, tsd = 0, tmd = 0;
    while (open) {
      while (!bins[bin].length) { bin = (bin + 1) % nb; depth++; }
      const h = bins[bin].pop(); open--;
      if (done[h]) continue;
      done[h] = 1;
      const L = len[h];
      tsd += depth; tmd += dist[h] - L * 0.5; wt += L; wtd += metric ? L * (dist[h] - L * 0.5) : L * depth; tot++;
      for (const c of nbr[h]) {
        if (!(seen[c] > depth) || c === s) continue;
        const already = seen[c] !== NEVER, lc = len[c];
        prev[c] = h; dist[c] = dist[h] + lc; done[c] = 0; seen[c] = depth;
        if (!(R > 0) || dist[h] + lc < R) {
          open++;
          if (metric) bins[(bin + Math.floor(0.5 + f32(f32(511 * lc) / maxseg))) % 512].push(c);
          else if (axr[h] === axr[c]) bins[bin].push(c);
          else { bins[(bin + 1) % 2].push(c); seen[c] = depth + 1; }
        }
        if (c > s && !already) for (let x = c; x !== -1; x = prev[x]) { ch[x] += 1; chw[x] += rl * lc; }
      }
    }
    per.push({ id: s, md: (metric ? tmd : tsd) / (tot - 1), td: metric ? tmd : tsd, wmd: wtd / (wt - rl), total: tot, wtotal: wt });
    if (tick) tick();
  }
  return { per, ch, chw };
};

Val.segExact = function (M, roots, kind, tick) {
  const N = M.N, dist = new Float64Array(2 * N), done = new Uint8Array(2 * N), out = [];
  const cost = (e, u, v) => kind === 'angular' ? M.outX[e] : kind === 'topological' ? (M.parent[u >> 1] === M.parent[v >> 1] ? 0 : 1) : 0.5 * (M.len[u >> 1] + M.len[v >> 1]);
  for (const s of roots) {
    dist.fill(Infinity); done.fill(0); const H = new VHeap();
    for (const st of [2 * s, 2 * s + 1]) { dist[st] = 0; H.push(0, 0, st); }
    while (H.a.length) {
      const u = H.pop()[3]; if (done[u]) continue; done[u] = 1;
      for (let e = M.outStart[u]; e < M.outStart[u + 1]; e++) { const v = M.outTo[e], nd = dist[u] + cost(e, u, v); if (nd < dist[v]) { dist[v] = nd; H.push(nd, 0, v); } }
    }
    let nc = 0, td = 0;
    for (let j = 0; j < N; j++) { const d = j === s ? 0 : Math.min(dist[2 * j], dist[2 * j + 1]); if (isFinite(d)) { nc++; td += d; } }
    out.push({ id: s, nc, td, md: nc > 1 ? td / (nc - 1) : NaN });
    if (tick) tick();
  }
  return out;
};
/* (2) choice segmen eksak (betweenness dengan pembagian jalur): Dijkstra state berbobot bin tulip dengan jumlah
   jalur σ; setiap pasangan berurutan (s, t) berbobot total 1 dibagi rata ke semua jalur terpendek ke state
   terdekat segmen t; aliran yang MELEWATI segmen v (bukan berakhir) dijumlahkan. */
Val.segChoiceExact = function (M, bins, tick) {
  const N = M.N, S2 = 2 * N, TB = Math.floor(bins / 2) + 1, f32 = Math.fround;
  const w = new Int32Array(M.outTo.length); for (let e = 0; e < w.length; e++) w[e] = Math.floor(f32(f32(M.outX[e]) * TB) * 0.5);
  const ch = new Float64Array(N), dist = new Float64Array(S2), sig = new Float64Array(S2), flow = new Float64Array(S2), done = new Uint8Array(S2), indeg = new Int32Array(S2), end = new Float64Array(S2);
  for (let s = 0; s < N; s++) {
    // 1) jarak terpendek (Dijkstra biasa); state segmen akar tidak dimasuki lagi
    dist.fill(Infinity); done.fill(0);
    const H = new VHeap();
    for (const st of [2 * s, 2 * s + 1]) { dist[st] = 0; H.push(0, 0, st); }
    while (H.a.length) {
      const u = H.pop()[3]; if (done[u]) continue; done[u] = 1;
      for (let e = M.outStart[u]; e < M.outStart[u + 1]; e++) { const v = M.outTo[e]; if ((v >> 1) === s) continue; const nd = dist[u] + w[e]; if (nd < dist[v]) { dist[v] = nd; H.push(nd, 0, v); } }
    }
    // 2) DAG jalur terpendek (sisi "ketat": dist[u] + w = dist[v]), diurutkan topologis (Kahn) — benar juga untuk
    //    sisi berbobot 0 (segmen lurus) yang menghubungkan state dengan jarak sama
    indeg.fill(0);
    const tight = (u, e) => { const v = M.outTo[e]; return (v >> 1) !== s && isFinite(dist[u]) && dist[u] + w[e] === dist[v]; };
    for (let u = 0; u < S2; u++) if (isFinite(dist[u])) for (let e = M.outStart[u]; e < M.outStart[u + 1]; e++) if (tight(u, e)) indeg[M.outTo[e]]++;
    const order = [2 * s, 2 * s + 1];
    for (let h = 0; h < order.length; h++) { const u = order[h]; for (let e = M.outStart[u]; e < M.outStart[u + 1]; e++) if (tight(u, e) && --indeg[M.outTo[e]] === 0) order.push(M.outTo[e]); }
    // 3) jumlah jalur σ maju
    sig.fill(0); sig[2 * s] = 1; sig[2 * s + 1] = 1;
    for (const u of order) for (let e = M.outStart[u]; e < M.outStart[u + 1]; e++) if (tight(u, e)) sig[M.outTo[e]] += sig[u];
    // 4) bobot akhir: pasangan (s, t) berbobot 1, dibagi ke jalur yang berakhir di state terdekat segmen t
    end.fill(0);
    for (let t = 0; t < N; t++) {
      if (t === s) continue;
      const d = Math.min(dist[2 * t], dist[2 * t + 1]); if (!isFinite(d)) continue;
      const tot = (dist[2 * t] === d ? sig[2 * t] : 0) + (dist[2 * t + 1] === d ? sig[2 * t + 1] : 0); if (!(tot > 0)) continue;
      if (dist[2 * t] === d) end[2 * t] = sig[2 * t] / tot;
      if (dist[2 * t + 1] === d) end[2 * t + 1] = sig[2 * t + 1] / tot;
    }
    // 5) aliran mundur: F(u) = Σ_{u→v ketat} σ(u)/σ(v)·(F(v) + akhir(v)) = bagian pasangan yang MELEWATI u
    flow.fill(0);
    for (let k = order.length - 1; k >= 0; k--) {
      const u = order[k]; let F = 0;
      for (let e = M.outStart[u]; e < M.outStart[u + 1]; e++) if (tight(u, e)) { const v = M.outTo[e]; if (sig[v] > 0) F += sig[u] / sig[v] * (flow[v] + end[v]); }
      flow[u] = F;
      if ((u >> 1) !== s) ch[u >> 1] += F;
    }
    if (tick && (s & 31) === 0) tick();
  }
  return ch;
};

/* ---------- J-graph: (1) BFS antarruang + rumus ---------- */
/* ---------- convex map: d = { w, h, s, x0, y0, filled, label, k, walls, edges } ----------
   (1) setiap sel terisi tepat satu ruang; (2) kecembungan = jumlah sel ÷ luas selubung (gift wrapping / Jarvis
   pada titik sudut sel, luas shoelace — algoritma berbeda dari aplikasi); (3) setiap ruang utuh (BFS 8-tetangga);
   (4) hubungan antarruang dihitung ulang: dua ruang berhubungan bila ada pasangan sel bertetangga (8 arah) di
   kedua ruang yang ruas pusat–pusatnya tidak memotong dinding (uji garis pandang langsung, Val.losBlocked). */
Val.convexCheck = function (d) {
  const { w, h, s, x0, y0, label, k } = d, cells = Array.from({ length: k }, () => []);
  let unl = 0;
  for (let c = 0; c < w * h; c++) { if (!d.filled[c]) continue; const l = label[c]; if (!(l >= 0 && l < k)) unl++; else cells[l].push(c); }
  const conv = cells.map(C => {
    if (!C.length) return NaN;
    const key = new Set(), P = [];
    for (const c of C) { const i = c % w, j = (c / w) | 0; for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) { const q = a + ',' + b; if (!key.has(q)) { key.add(q); P.push([a, b]); } } }
    let st = 0; for (let i = 1; i < P.length; i++) if (P[i][0] < P[st][0] || (P[i][0] === P[st][0] && P[i][1] < P[st][1])) st = i;
    const H = []; let p = st;
    do {
      H.push(P[p]); let q = (p + 1) % P.length;
      for (let r = 0; r < P.length; r++) {
        const cr = (P[q][0] - P[p][0]) * (P[r][1] - P[p][1]) - (P[q][1] - P[p][1]) * (P[r][0] - P[p][0]);
        const far = (P[r][0] - P[p][0]) ** 2 + (P[r][1] - P[p][1]) ** 2 > (P[q][0] - P[p][0]) ** 2 + (P[q][1] - P[p][1]) ** 2;
        if (cr < 0 || (cr === 0 && far)) q = r;
      }
      p = q;
    } while (p !== st && H.length <= P.length);
    let A = 0; for (let i = 0; i < H.length; i++) { const q = H[(i + 1) % H.length]; A += H[i][0] * q[1] - q[0] * H[i][1]; }
    return C.length / (Math.abs(A) / 2);
  });
  const I = Val.wallIndex(d.walls, 1e-7 * s), cx = c => x0 + ((c % w) + 0.5) * s, cy = c => y0 + (((c / w) | 0) + 0.5) * s;
  const open = (a, b) => !Val.losBlocked(I, cx(a), cy(a), cx(b), cy(b));
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let split = 0;
  for (let r = 0; r < k; r++) {
    const C = cells[r]; if (!C.length) continue;
    const seen = new Set([C[0]]), q = [C[0]];
    for (let t = 0; t < q.length; t++) {
      const c = q[t], i = c % w, j = (c / w) | 0;
      for (const [di, dj] of N8) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue; const nc = nj * w + ni; if (label[nc] === r && !seen.has(nc) && open(c, nc)) { seen.add(nc); q.push(nc); } }
    }
    if (seen.size < C.length) split++;
  }
  const E = new Set();
  for (let c = 0; c < w * h; c++) {
    const a = label[c]; if (!(a >= 0) || !d.filled[c]) continue;
    const i = c % w, j = (c / w) | 0;
    for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const nc = nj * w + ni, b = label[nc]; if (!(b >= 0) || b === a) continue;
      if (open(c, nc)) E.add(Math.min(a, b) + '|' + Math.max(a, b));
    }
  }
  const A = new Set(d.edges.map(e => Math.min(e.a, e.b) + '|' + Math.max(e.a, e.b)));
  const onlyApp = [...A].filter(x => !E.has(x)), onlyVal = [...E].filter(x => !A.has(x));
  return { conv, unlabeled: unl, split, edgesVal: E.size, edgesApp: A.size, onlyApp, onlyVal };
};

/* ---------- all-line / fewest-line map (sifat peta, Turner, Penn & Hillier 2005) ----------
   d = { lines, vertices [[x,y]], walls (ruas), subsets, minimal, conn (hubungan aplikasi) }. */
Val.allLineCheck = function (d) {
  const L = d.lines, n = L.length >> 2, g = i => [L[4 * i], L[4 * i + 1], L[4 * i + 2], L[4 * i + 3]];
  const W = d.walls, nw = W.length >> 2;
  let fewCorners = 0, crossing = 0, dups = 0, connDiff = 0, notSub = 0;
  for (let i = 0; i < n; i++) {
    const [ax, ay, bx, by] = g(i), len = Math.hypot(bx - ax, by - ay), tol = 1e-7 * Math.max(1, len);
    let c = 0;
    for (const [x, y] of d.vertices) { const t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (len * len); if (t < -1e-9 || t > 1 + 1e-9) continue; if (Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / len <= tol) c++; }
    if (c < 2) fewCorners++;
    // perpotongan sejati (kedua ruas saling melintasi di bagian dalam)
    for (let k = 0; k < nw; k++) {
      const cx = W[4 * k], cy = W[4 * k + 1], dx = W[4 * k + 2], dy = W[4 * k + 3];
      const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
      const e = 1e-9 * Math.max(1, len) * Math.max(1, Math.hypot(dx - cx, dy - cy));
      const o1 = o(ax, ay, bx, by, cx, cy), o2 = o(ax, ay, bx, by, dx, dy), o3 = o(cx, cy, dx, dy, ax, ay), o4 = o(cx, cy, dx, dy, bx, by);
      if (((o1 > e && o2 < -e) || (o1 < -e && o2 > e)) && ((o3 > e && o4 < -e) || (o3 < -e && o4 > e))) { crossing++; break; }
    }
  }
  const key = (a) => { const p = a[0] < a[2] || (a[0] === a[2] && a[1] <= a[3]) ? a : [a[2], a[3], a[0], a[1]]; return p.map(v => v.toFixed(9)).join(','); };
  const keys = new Map(); for (let i = 0; i < n; i++) { const k = key(g(i)); if (keys.has(k)) dups++; else keys.set(k, i); }
  // hubungan: jarak terdekat dua ruas ≤ toleransi kecil
  const close = (a, b) => Val.segDist(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]) <= 1e-9 * Math.max(1, Math.hypot(a[2] - a[0], a[3] - a[1]), Math.hypot(b[2] - b[0], b[3] - b[1]));
  for (let i = 0; i < n; i++) {
    const mine = new Set(d.conn[i]);
    for (let j = 0; j < n; j++) { if (j === i) continue; if (close(g(i), g(j)) !== mine.has(j)) connDiff++; }
  }
  const sub = (F) => { const m = F.length >> 2, ids = []; for (let i = 0; i < m; i++) { const k = key([F[4 * i], F[4 * i + 1], F[4 * i + 2], F[4 * i + 3]]); if (!keys.has(k)) notSub++; else ids.push(keys.get(k)); } return ids; };
  const comps = (ids) => {
    const par = new Map(ids.map(i => [i, i])), find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
    for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) if (close(g(ids[a]), g(ids[b]))) { const ra = find(ids[a]), rb = find(ids[b]); if (ra !== rb) par.set(ra, rb); }
    return new Set(ids.map(find)).size;
  };
  const idsS = sub(d.subsets), idsM = sub(d.minimal);
  return { n, fewCorners, crossing, dups, connDiff, notSub, compAll: comps(Array.from({ length: n }, (_, i) => i)), compS: comps(idsS), compM: comps(idsM), nS: idsS.length, nM: idsM.length };
};

Val.jgraph = function (k, edges, root) {
  const nb = Array.from({ length: k }, () => []);
  for (const e of edges) { nb[e.a].push(e.b); nb[e.b].push(e.a); }
  const bfs = (s) => { const d = new Int32Array(k).fill(-1), q = [s]; d[s] = 0; for (let h = 0; h < q.length; h++) for (const v of nb[q[h]]) if (d[v] < 0) { d[v] = d[q[h]] + 1; q.push(v); } return d; };
  const rows = [];
  for (let i = 0; i < k; i++) {
    const d = bfs(i); let td = 0, nc = 0; const hist = [];
    for (let j = 0; j < k; j++) if (d[j] >= 0) { td += d[j]; nc++; hist[d[j]] = (hist[d[j]] || 0) + 1; }
    const md = nc > 1 ? td / (nc - 1) : NaN, ra = nc > 2 ? 2 * (md - 1) / (nc - 2) : NaN, D = nc > 2 ? Val.D(nc) : NaN, rra = ra / D;
    let ctl = 0; for (const v of nb[i]) ctl += 1 / nb[v].length;
    rows.push({ id: i, conn: nb[i].length, td, nc, md, ra, D, rra, integ: nc > 2 ? (rra > 0 ? 1 / rra : Infinity) : NaN, control: ctl, hist });
  }
  const depth = root != null && root >= 0 ? bfs(root) : null;
  // jumlah komponen (union-find) → cincin = E − k + C
  const par = Array.from({ length: k }, (_, i) => i), find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (const e of edges) { const a = find(e.a), b = find(e.b); if (a !== b) par[a] = b; }
  let comps = 0; for (let i = 0; i < k; i++) if (find(i) === i) comps++;
  return { rows, depth, comps, rings: edges.length - k + comps };
};

/* ---------- regresi: (1) OLS dengan persamaan normal + eliminasi Gauss–Jordan (aplikasi: QR Householder) ---------- */
Val.ols = function (X, y) {
  const n = y.length, p = X[0].length + 1;
  const A = Array.from({ length: p }, () => new Float64Array(2 * p)), b = new Float64Array(p);
  for (let i = 0; i < n; i++) {
    const r = [1].concat(Array.from(X[i]));
    for (let a = 0; a < p; a++) { b[a] += r[a] * y[i]; for (let c = 0; c < p; c++) A[a][c] += r[a] * r[c]; }
  }
  for (let a = 0; a < p; a++) A[a][p + a] = 1;
  // Gauss–Jordan dengan pivot parsial → (XᵀX)⁻¹
  for (let c = 0; c < p; c++) {
    let piv = c; for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) < 1e-300) throw new Error('matriks XᵀX singular');
    [A[c], A[piv]] = [A[piv], A[c]];
    const d = A[c][c]; for (let k = 0; k < 2 * p; k++) A[c][k] /= d;
    for (let r = 0; r < p; r++) if (r !== c) { const f = A[r][c]; if (f) for (let k = 0; k < 2 * p; k++) A[r][k] -= f * A[c][k]; }
  }
  const inv = A.map(r => r.slice(p));
  const beta = new Float64Array(p); for (let a = 0; a < p; a++) for (let c = 0; c < p; c++) beta[a] += inv[a][c] * b[c];
  let ybar = 0; for (const v of y) ybar += v; ybar /= n;
  const fitted = new Float64Array(n), resid = new Float64Array(n); let sse = 0, sst = 0;
  for (let i = 0; i < n; i++) { let f = beta[0]; for (let a = 1; a < p; a++) f += beta[a] * X[i][a - 1]; fitted[i] = f; resid[i] = y[i] - f; sse += resid[i] * resid[i]; sst += (y[i] - ybar) ** 2; }
  const s2 = sse / (n - p), se = beta.map((_, a) => Math.sqrt(s2 * inv[a][a])), t = beta.map((bb, a) => bb / se[a]);
  const r2 = 1 - sse / sst;
  return { beta, se, t, r2, r2adj: 1 - (1 - r2) * (n - 1) / (n - p), rmse: Math.sqrt(s2), fitted, resid, n, p, sse, sst };
};

/* ---------- topologi jaringan garis (pemeriksa kesiapan data, sejak 1.11.0) ----------
   Dihitung ulang dengan brute force semua pasangan (O(N²)), tanpa indeks grid dan tanpa Geo.netCheck:
   - model 'axial': tersambung bila jarak antar-ruas <= max(tol, 1e-9·panjang) (Val.axialGraph);
   - model 'node' : tersambung bila ada ujung kedua garis yang berjarak <= jt per sumbu (gabungan transitif).
   Hasil: jumlah kelompok (komponen), ukuran tiap kelompok (urut menurun), jumlah ujung bebas. */
Val.netTopo = function (lines, model, tol, unlinkKeys, links) {
  const L = lines.length >> 2;
  const len = i => Math.hypot(lines[4 * i + 2] - lines[4 * i], lines[4 * i + 3] - lines[4 * i + 1]);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < lines.length; k += 2) { x0 = Math.min(x0, lines[k]); x1 = Math.max(x1, lines[k]); y0 = Math.min(y0, lines[k + 1]); y1 = Math.max(y1, lines[k + 1]); }
  const jt = Math.max(tol || 0, 1e-7 * (L ? Math.hypot(x1 - x0, y1 - y0) || 1 : 1));
  const tiny = i => len(i) <= jt;
  let nb, freeEnds = 0;
  if (model === 'node') {
    // gabungan transitif ujung-ujung yang berimpit
    const par = Array.from({ length: 2 * L }, (_, k) => k);
    const f = k => { while (par[k] !== k) { par[k] = par[par[k]]; k = par[k]; } return k; };
    const ex = k => lines[4 * (k >> 1) + 2 * (k & 1)], ey = k => lines[4 * (k >> 1) + 2 * (k & 1) + 1];
    for (let a = 0; a < 2 * L; a++) for (let b = a + 1; b < 2 * L; b++) if (Math.abs(ex(a) - ex(b)) <= jt && Math.abs(ey(a) - ey(b)) <= jt) par[f(a)] = f(b);
    const groups = new Map(); for (let k = 0; k < 2 * L; k++) { const r = f(k); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(k); }
    const S = Array.from({ length: L }, () => new Set());
    for (const g of groups.values()) {
      const ls = [...new Set(g.map(k => k >> 1))].filter(i => !tiny(i));
      if (ls.length === 1) for (const k of g) if (!tiny(k >> 1)) freeEnds++;
      for (const a of ls) for (const b of ls) if (a < b && !(unlinkKeys && unlinkKeys.has(a + ',' + b))) { S[a].add(b); S[b].add(a); }
    }
    for (const [a, b] of links || []) { S[a].add(b); S[b].add(a); }
    nb = S.map(s => [...s]);
  } else {
    nb = Val.axialGraph(lines, tol || 0, unlinkKeys, links);
    for (let i = 0; i < L; i++) {
      if (tiny(i)) continue;
      for (let e = 0; e < 2; e++) {
        const px = lines[4 * i + 2 * e], py = lines[4 * i + 2 * e + 1];
        let t = false;
        for (let j = 0; j < L && !t; j++) if (j !== i && !tiny(j) && vPtSeg(px, py, lines[4 * j], lines[4 * j + 1], lines[4 * j + 2], lines[4 * j + 3]) <= Math.max(tol || 0, 1e-9 * Math.max(len(i), len(j), 1))) t = true;
        if (!t) freeEnds++;
      }
    }
  }
  const seen = new Int32Array(L).fill(-1), sizes = [];
  for (let s0 = 0; s0 < L; s0++) {
    if (seen[s0] >= 0) continue;
    const q = [s0]; seen[s0] = sizes.length; let n = 0;
    for (let h = 0; h < q.length; h++) { n++; for (const v of nb[q[h]]) if (seen[v] < 0) { seen[v] = sizes.length; q.push(v); } }
    sizes.push(n);
  }
  sizes.sort((a, b) => b - a);
  return { components: sizes.length, sizes, freeEnds };
};

if (typeof module !== 'undefined') module.exports = Val;
