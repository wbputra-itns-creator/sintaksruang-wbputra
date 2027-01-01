/* =====================================================================
 * SintaksRuang — mesin analisis (berjalan di Web Worker)
 * VGA (visibility graph), properti isovist, analisis axial, analisis
 * segmen sudut (tulip 1024), step depth.
 *
 * Sebagian algoritma diterjemahkan dari depthmapX/salalib (GPL-3.0):
 *   Copyright (C) 2000-2010 University College London, Alasdair Turner
 *   Copyright (C) 2011-2012 Tasos Varoudis
 *   Copyright (C) 2017-2018 Petros Koutsolampros
 * Program ini perangkat lunak bebas: Anda dapat mendistribusikan ulang
 * dan/atau mengubahnya di bawah GNU General Public License versi 3 atau
 * (sesuai pilihan Anda) versi yang lebih baru. Lihat file LICENSE.
 * ===================================================================== */
'use strict';

/* ---------- utilitas ---------- */
function popcnt(x) {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0F0F0F0F, 0x01010101) >>> 24;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function setRange(arr, base, lo, hi) {
  const wl = lo >>> 5, wh = hi >>> 5;
  const ml = (~0 << (lo & 31));
  const mh = (~0 >>> (31 - (hi & 31)));
  if (wl === wh) { arr[base + wl] |= (ml & mh); return; }
  arr[base + wl] |= ml;
  for (let w = wl + 1; w < wh; w++) arr[base + w] = 0xFFFFFFFF;
  arr[base + wh] |= mh;
}

/* =====================================================================
 * 1a) PENYISIHAN DINDING TERSEMBUNYI untuk graf visibilitas (sejak 1.29.0)
 *   Tanpa penyisihan, setiap sel sumber menggambar bayangan SEMUA dinding.
 *   Di kawasan kota sebagian besar dinding tertutup fasad yang lebih dekat,
 *   jadi bayangannya sudah termuat di bayangan fasad itu.
 *   Dari sumber S:
 *   - sudut di sekeliling S dibagi B bin. D[b] = jarak terjauh dinding
 *     "penutup" yang menutup SELURUH bin b (dengan margin sudut), sehingga
 *     setiap sinar di bin b pasti mengenai dinding pada jarak ≤ D[b];
 *   - sel grid dinding dikunjungi BFS dari sel S; sel grid yang seluruh
 *     titiknya lebih jauh dari D[b] + δ di semua bin rentangnya dilewati;
 *   - sebuah dinding disisihkan hanya bila di semua bin rentangnya
 *     (± margin) jaraknya > D[b] + δ. Dinding segaris dengan S, hampir
 *     menyinggung (sudut < 0,57°), atau sangat dekat S tidak pernah disisihkan.
 *   Margin: μ = 4·EPS/r + 1e-9 rad, δ = 200·EPS (EPS = 1e-7·ukuran sel,
 *   toleransi yang sama dengan gambar bayangan). Dengan margin ini setiap titik
 *   di bayangan dinding yang disisihkan (termasuk pita EPS-nya) terbukti
 *   ada di bayangan dinding lain yang tetap dipakai, sehingga matriks bit
 *   identik dengan cara lama. Diuji bit demi bit: dev/test/algo.test.js
 *   (Uji 1b) dan 104 peta uji (acak, ortogonal segaris, diagonal 45°, kota).
 * ===================================================================== */
const VIS_CULL_MIN = 48, VIS_CULL_B = 2048, TWO_PI = 2 * Math.PI;
function visSegRect(ax, ay, bx, by, x0, y0, x1, y1) { // ruas memotong persegi tertutup? (Liang–Barsky)
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  const P = [-dx, dx, -dy, dy], Q = [ax - x0, x1 - ax, ay - y0, y1 - ay];
  for (let i = 0; i < 4; i++) {
    if (P[i] === 0) { if (Q[i] < 0) return false; continue; }
    const r = Q[i] / P[i];
    if (P[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return true;
}
function visCullInit(c) {
  const { segs, m, s, bw, bh } = c;
  // kotak pusat sel (lokal) + margin s: dinding di luarnya tidak bisa membayangi sel mana pun
  const mx0 = -s, my0 = -s, mx1 = bw * s, my1 = bh * s;
  const keep = [];
  for (let k = 0; k < m; k++) if (visSegRect(segs[4 * k], segs[4 * k + 1], segs[4 * k + 2], segs[4 * k + 3], mx0, my0, mx1, my1)) keep.push(k);
  const mm = keep.length;
  const gs = Math.max(2 * s, Math.sqrt((mx1 - mx0) * (my1 - my0) / Math.max(16, mm)));
  const gw = Math.max(1, Math.ceil((mx1 - mx0) / gs)), gh = Math.max(1, Math.ceil((my1 - my0) / gs));
  const C = { gs, gw, gh, gx0: mx0, gy0: my0, B: VIS_CULL_B, dB: TWO_PI / VIS_CULL_B };
  const cnt = new Int32Array(gw * gh + 1), tmp = [], em = 1e-9 * gs;
  for (let q = 0; q < mm; q++) {
    const k = keep[q], ax = segs[4 * k], ay = segs[4 * k + 1], bx = segs[4 * k + 2], by = segs[4 * k + 3];
    let i0 = Math.floor((Math.min(ax, bx) - mx0 - em) / gs), i1 = Math.floor((Math.max(ax, bx) - mx0 + em) / gs);
    let j0 = Math.floor((Math.min(ay, by) - my0 - em) / gs), j1 = Math.floor((Math.max(ay, by) - my0 + em) / gs);
    if (i0 < 0) i0 = 0; if (j0 < 0) j0 = 0; if (i1 > gw - 1) i1 = gw - 1; if (j1 > gh - 1) j1 = gh - 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x0 = mx0 + i * gs - em, y0 = my0 + j * gs - em;
      if (visSegRect(ax, ay, bx, by, x0, y0, x0 + gs + 2 * em, y0 + gs + 2 * em)) { tmp.push(j * gw + i, k); cnt[j * gw + i + 1]++; }
    }
  }
  for (let i = 0; i < gw * gh; i++) cnt[i + 1] += cnt[i];
  const items = new Int32Array(tmp.length >> 1), pos = cnt.slice(0, gw * gh);
  for (let t = 0; t < tmp.length; t += 2) items[pos[tmp[t]]++] = tmp[t + 1];
  C.start = cnt; C.items = items; C.nIn = mm;
  C.D = new Float64Array(C.B); C.seen = new Int32Array(m); C.vis = new Int32Array(gw * gh); C.stamp = 0;
  C.queue = new Int32Array(gw * gh); C.out = new Int32Array(m);
  C.A = new Float64Array(6); // start, len, p, phi, rmin, ok
  return C;
}
/* Sudut dinding dari S → C.A = [awal, panjang (0,π), jarak tegak lurus p, sudut kaki tegak lurus (relatif), rmin, ok].
   ok = 0: jangan disisihkan dan bukan penutup (segaris, terlalu dekat, panjang 0). */
function visWallAng(C, ax, ay, bx, by, Sx, Sy, EPS) {
  const A = C.A;
  const dax = ax - Sx, day = ay - Sy, dbx = bx - Sx, dby = by - Sy;
  const la = Math.hypot(dax, day), lb = Math.hypot(dbx, dby);
  const cr = dax * dby - day * dbx, dot = dax * dbx + day * dby;
  const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
  if (la < 1e3 * EPS || lb < 1e3 * EPS || L2 === 0 || Math.abs(cr) <= 1e-9 * la * lb) { A[5] = 0; return A; }
  const len = Math.atan2(Math.abs(cr), dot);
  let st = cr > 0 ? Math.atan2(day, dax) : Math.atan2(dby, dbx);
  if (st < 0) st += TWO_PI;
  const t = -(dax * ex + day * ey) / L2, fx = dax + t * ex, fy = day + t * ey;
  let phi = Math.atan2(fy, fx) - st;
  while (phi > Math.PI) phi -= TWO_PI; while (phi <= -Math.PI) phi += TWO_PI;
  A[0] = st; A[1] = len; A[2] = Math.abs(cr) / Math.sqrt(L2); A[3] = phi;
  A[4] = t <= 0 ? la : t >= 1 ? lb : A[2]; A[5] = 1;
  return A;
}
function visCullCellHidden(C, i, j, Sx, Sy, EPS, DEL) {
  const { gs, gx0, gy0, D, B, dB } = C;
  const x0 = gx0 + i * gs, y0 = gy0 + j * gs, x1 = x0 + gs, y1 = y0 + gs;
  const dx = Sx < x0 ? x0 - Sx : Sx > x1 ? Sx - x1 : 0, dy = Sy < y0 ? y0 - Sy : Sy > y1 ? Sy - y1 : 0;
  const rmin = Math.hypot(dx, dy);
  if (rmin < 1e3 * EPS) return false;
  const th0 = Math.atan2((y0 + y1) / 2 - Sy, (x0 + x1) / 2 - Sx);
  let lo = 0, hi = 0;
  for (let q = 0; q < 4; q++) {
    let a = Math.atan2((q < 2 ? y0 : y1) - Sy, (q === 1 || q === 2 ? x1 : x0) - Sx) - th0;
    while (a > Math.PI) a -= TWO_PI; while (a <= -Math.PI) a += TWO_PI;
    if (a < lo) lo = a; if (a > hi) hi = a;
  }
  const mu = 4 * EPS / rmin + 1e-9, lim = rmin - DEL;
  const k0 = Math.floor((th0 + lo - mu) / dB), k1 = Math.floor((th0 + hi + mu) / dB);
  for (let kk = k0; kk <= k1; kk++) if (!(D[((kk % B) + B) % B] < lim)) return false;
  return true;
}
function visCullWallHidden(C, A, EPS, DEL) {
  const { D, B, dB } = C, LIM = Math.PI / 2 - 0.01;
  const st = A[0], len = A[1], p = A[2], phi = A[3], mu = 4 * EPS / A[4] + 1e-9;
  const uLo = -mu, uHi = len + mu;
  const k0 = Math.floor((st + uLo) / dB), k1 = Math.floor((st + uHi) / dB);
  for (let kk = k0; kk <= k1; kk++) {
    const b = ((kk % B) + B) % B;
    if (D[b] === Infinity) return false;
    let u0 = kk * dB - st, u1 = u0 + dB;
    if (u0 < uLo) u0 = uLo; if (u1 > uHi) u1 = uHi;
    if (Math.abs(u0 - phi) >= LIM || Math.abs(u1 - phi) >= LIM) return false;
    const us = phi < u0 ? u0 : phi > u1 ? u1 : phi;
    if (!(p / Math.cos(us - phi) - 100 * EPS > D[b] + DEL)) return false;
  }
  return true;
}
function visCullAddOcc(C, A, EPS) {
  const { D, B, dB } = C;
  const st = A[0], len = A[1], p = A[2], phi = A[3], mu = 4 * EPS / A[4] + 1e-9;
  if (len - mu <= mu) return;
  const k0 = Math.ceil((st + mu) / dB), k1 = Math.floor((st + len - mu) / dB) - 1;
  for (let kk = k0; kk <= k1; kk++) {
    const b = ((kk % B) + B) % B, u0 = kk * dB - st;
    // jarak ke garis = p / cos(u − phi), cembung → maksimum di salah satu tepi bin
    const r = Math.max(p / Math.cos(u0 - phi), p / Math.cos(u0 + dB - phi));
    if (r < D[b]) D[b] = r;
  }
}
/* Daftar dinding yang mungkin terlihat dari S → C.out[0..nk). */
function visCullList(c, C, Sx, Sy, EPS) {
  const { segs } = c, { gs, gw, gh, gx0, gy0, start, items, D, seen, vis, queue, out } = C;
  const DEL = 200 * EPS, st = ++C.stamp;
  D.fill(Infinity);
  let nk = 0, qh = 0, qt = 0;
  const si = Math.min(gw - 1, Math.max(0, Math.floor((Sx - gx0) / gs))), sj = Math.min(gh - 1, Math.max(0, Math.floor((Sy - gy0) / gs)));
  queue[qt++] = sj * gw + si; vis[sj * gw + si] = st;
  while (qh < qt) {
    const cell = queue[qh++], ci0 = cell % gw, cj0 = (cell / gw) | 0;
    if (Math.max(Math.abs(ci0 - si), Math.abs(cj0 - sj)) >= 2 && visCullCellHidden(C, ci0, cj0, Sx, Sy, EPS, DEL)) continue;
    for (let t = start[cell], te = start[cell + 1]; t < te; t++) {
      const k = items[t];
      if (seen[k] === st) continue;
      seen[k] = st;
      const A = visWallAng(C, segs[4 * k], segs[4 * k + 1], segs[4 * k + 2], segs[4 * k + 3], Sx, Sy, EPS);
      if (!A[5] || !visCullWallHidden(C, A, EPS, DEL)) out[nk++] = k;
      if (A[5]) visCullAddOcc(C, A, EPS);
    }
    for (let dj = -1; dj <= 1; dj++) {
      const j = cj0 + dj; if (j < 0 || j >= gh) continue;
      for (let di = -1; di <= 1; di++) {
        const i = ci0 + di; if (i < 0 || i >= gw) continue;
        const q = j * gw + i; if (vis[q] === st) continue;
        vis[q] = st; queue[qt++] = q;
      }
    }
  }
  return nk;
}

/* =====================================================================
 * 1) GRAF VISIBILITAS (VGA)
 *    Untuk tiap sel sumber S dan tiap dinding AB dihitung "bayangan"
 *    (himpunan titik P sehingga ruas SP memotong AB, batas inklusif)
 *    lalu sel yang pusatnya di dalam bayangan ditandai terhalang.
 *    Hasil: matriks bit n x W (W = ceil(n/32)).
 * ===================================================================== */
const VisTask = {
  init(d) {
    const n = d.n, w = d.w;
    const c = {
      n, s: d.s, W: (n + 31) >>> 5,
      i0: d.i0, j0: d.j0,
      bw: d.i1 - d.i0 + 1, bh: d.j1 - d.j0 + 1,
    };
    c.Wr = (c.bw + 31) >>> 5;
    c.mask = new Uint32Array(c.bh * c.Wr);
    c.ci = new Int32Array(n); c.cj = new Int32Array(n);
    for (let f = 0; f < n; f++) {
      const g = d.cellGrid[f];
      c.ci[f] = (g % w) - d.i0;
      c.cj[f] = ((g / w) | 0) - d.j0;
    }
    // koordinat lokal: pusat sel (c,r) = (X0 + c*s, Y0 + r*s)
    c.X0 = d.x0 + (d.i0 + 0.5) * d.s;
    c.Y0 = d.y0 + (d.j0 + 0.5) * d.s;
    const segs = d.segs, m = segs.length >> 2;
    c.m = m;
    c.segs = new Float64Array(segs.length);
    for (let k = 0; k < m; k++) { // geser ke koordinat lokal (presisi)
      c.segs[4 * k] = segs[4 * k] - c.X0; c.segs[4 * k + 1] = segs[4 * k + 1] - c.Y0;
      c.segs[4 * k + 2] = segs[4 * k + 2] - c.X0; c.segs[4 * k + 3] = segs[4 * k + 3] - c.Y0;
    }
    c.all = new Int32Array(m); for (let k = 0; k < m; k++) c.all[k] = k;
    // 1.29: penyisihan dinding tersembunyi (lihat visCull*). d.noCull = matikan (untuk uji banding).
    if (!d.noCull && m >= VIS_CULL_MIN) c.cull = visCullInit(c);
    return c;
  },
  run(c, from, to, progress) {
    const { n, W, s, bw, bh, Wr, mask, ci, cj, segs, m } = c;
    const out = new Uint32Array((to - from) * W);
    const EPS = 1e-7 * s;
    const L = new Float64Array(9); // 3 kendala: nx, ny, k
    let lastP = Date.now();
    for (let f = from; f < to; f++) {
      mask.fill(0);
      const Sx = ci[f] * s, Sy = cj[f] * s;
      // dinding yang dipakai: semua, atau hanya yang mungkin terlihat dari S (hasil identik, lihat visCullList)
      let list = c.all, nList = m;
      if (c.cull) { nList = visCullList(c, c.cull, Sx, Sy, EPS); list = c.cull.out; }
      for (let kk = 0; kk < nList; kk++) {
        const k = list[kk];
        const ax = segs[4 * k], ay = segs[4 * k + 1], bx = segs[4 * k + 2], by = segs[4 * k + 3];
        const dax = ax - Sx, day = ay - Sy, dbx = bx - Sx, dby = by - Sy;
        const cr = dax * dby - day * dbx;
        const la = Math.abs(dax) + Math.abs(day), lb = Math.abs(dbx) + Math.abs(dby);
        if (la === 0 || lb === 0) continue;
        if (Math.abs(cr) <= 1e-12 * la * lb) {
          // S segaris dengan dinding: yang terhalang hanya titik pada garis itu di balik ujung terdekat
          if (dax * dbx + day * dby < 0) continue; // S di antara A dan B (tak terjadi: sel terblokir)
          const dA = Math.hypot(dax, day), dB = Math.hypot(dbx, dby);
          const tn = Math.min(dA, dB), ux = (dA < dB ? dax : dbx) / tn, uy = (dA < dB ? day : dby) / tn;
          for (let r = 0; r < bh; r++) {
            const yc = r * s;
            if (Math.abs(uy) < 1e-12) {
              if (Math.abs(yc - Sy) > EPS) continue;
              const xs = Sx + ux * (tn - EPS);
              if (ux > 0) { const cLo = Math.max(0, Math.ceil(xs / s - 1e-9)); if (cLo <= bw - 1) setRange(mask, r * Wr, cLo, bw - 1); }
              else { const cHi = Math.min(bw - 1, Math.floor(xs / s + 1e-9)); if (cHi >= 0) setRange(mask, r * Wr, 0, cHi); }
            } else {
              const t = (yc - Sy) / uy;
              if (t < tn - EPS) continue;
              const x = Sx + ux * t, cc = Math.round(x / s);
              if (cc >= 0 && cc < bw && Math.abs(cc * s - x) <= EPS) mask[r * Wr + (cc >>> 5)] |= (1 << (cc & 31));
            }
          }
          continue;
        }
        const sg = cr > 0 ? 1 : -1;
        // H2: sisi garis S->A yang memuat B
        let nx = -day * sg, ny = dax * sg, nl = Math.hypot(nx, ny);
        nx /= nl; ny /= nl; L[0] = nx; L[1] = ny; L[2] = -(nx * Sx + ny * Sy);
        // H3: sisi garis S->B yang memuat A
        nx = dby * sg; ny = -dbx * sg; nl = Math.hypot(nx, ny);
        nx /= nl; ny /= nl; L[3] = nx; L[4] = ny; L[5] = -(nx * Sx + ny * Sy);
        // H1: di balik garis AB (berlawanan dengan S)
        nx = (by - ay) * sg; ny = -(bx - ax) * sg; nl = Math.hypot(nx, ny);
        nx /= nl; ny /= nl; L[6] = nx; L[7] = ny; L[8] = -(nx * ax + ny * ay);
        // rentang baris
        let ymin = (day < 0 || dby < 0) ? -Infinity : Math.min(ay, by);
        let ymax = (day > 0 || dby > 0) ? Infinity : Math.max(ay, by);
        let rLo = ymin === -Infinity ? 0 : Math.ceil(ymin / s - 1e-9);
        let rHi = ymax === Infinity ? bh - 1 : Math.floor(ymax / s + 1e-9);
        if (rLo < 0) rLo = 0; if (rHi > bh - 1) rHi = bh - 1;
        for (let r = rLo; r <= rHi; r++) {
          const yc = r * s;
          let xl = -Infinity, xh = Infinity, empty = false;
          for (let q = 0; q < 9; q += 3) {
            const qx = L[q];
            const R = -(L[q + 1] * yc + L[q + 2]) - EPS;
            if (qx > 1e-12) { const b = R / qx; if (b > xl) xl = b; }
            else if (qx < -1e-12) { const b = R / qx; if (b < xh) xh = b; }
            else if (R > 0) { empty = true; break; }
          }
          if (empty || xl > xh) continue;
          let cLo = xl === -Infinity ? 0 : Math.ceil(xl / s - 1e-9);
          let cHi = xh === Infinity ? bw - 1 : Math.floor(xh / s + 1e-9);
          if (cLo < 0) cLo = 0; if (cHi > bw - 1) cHi = bw - 1;
          if (cLo <= cHi) setRange(mask, r * Wr, cLo, cHi);
        }
      }
      const o = (f - from) * W;
      for (let g = 0; g < n; g++) {
        if (g === f) continue;
        const cc = ci[g];
        if (((mask[cj[g] * Wr + (cc >>> 5)] >>> (cc & 31)) & 1) === 0) out[o + (g >>> 5)] |= (1 << (g & 31));
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(f - from + 1); }
    }
    return { rows: out, cull: c.cull ? 1 : 0, _transfer: [out.buffer] };
  }
};

/* ---------- ukuran rumus ----------
 * Notasi: k = Node Count (jumlah simpul yang tercapai, termasuk simpul asal),
 *         TD = Total Depth = Σ d(i,j), MD = Mean Depth = TD / (k − 1).
 *
 * (1) Relative Asymmetry      RA  = 2 (MD − 1) / (k − 2)
 *     Hillier & Hanson (1984) The Social Logic of Space, Cambridge University Press, bab 3.
 * (2) D-value (RA graf "berlian" ukuran k)
 *     D_k = 2 { k [ log2((k + 2) / 3) − 1 ] + 1 } / ((k − 1)(k − 2))
 *     Hillier & Hanson (1984), bab 3 (tabel D-value); depthmapX salalib `dvalue()`.
 * (3) Real Relative Asymmetry RRA = RA / D_k;  Integration [HH] = 1 / RRA
 *     Hillier & Hanson (1984), bab 3; depthmapX: kolom "Integration [HH]".
 * (4) P-value (normalisasi pembanding versi depthmapX):
 *     P_k = 2 (k − log2 k − 1) / ((k − 1)(k − 2));  Integration [P-value] = 1 / (RA / P_k)
 *     depthmapX salalib `pvalue()`; Turner (2004) Depthmap 4: A Researcher's Handbook, UCL.
 *     Catatan: biner depthmapX 0.8.0 mengisi kolom ini sama dengan [HH] (bug) — lihat opsi
 *     "Samakan dengan depthmapX 0.8.0" dan docs/KESESUAIAN_DEPTHMAPX.md bagian 2.3.
 * (5) Integration [Tekl] = ln((k − 2) / 2) / ln(TD − k + 1)
 *     Teklenburg, Timmermans & van Wagenberg (1993) Space syntax: standardised integration
 *     measures and some simulations. Environment and Planning B 20(3): 347–357.
 * (6) palmtree(n, r): Total Depth graf "pohon palem" (dmax untuk RA [Penn]) — depthmapX salalib
 *     `pafmath::palmtree`. RA [Penn] = (MD − dmin) / (dmax − dmin), dihitung di app3_analysis.js.
 * Ukuran VGA lokal (lihat VgaTask.run di bawah):
 *   Visual Clustering Coefficient = (jumlah hubungan di antara tetangga) / (k (k − 1))
 *     Turner, Doxa, O'Sullivan & Penn (2001) From isovists to visibility graphs. EPB 28: 103–121.
 *   Visual Control = Σ_{v ∈ N(s)} 1 / k_v   (control value Hillier & Hanson 1984,
 *     diterapkan ke VGA oleh Turner dkk. 2001)
 *   Visual Controllability = k / |N₂(s)|  (N₂ = sel terlihat dalam ≤ 2 langkah) — Turner (2004).
 *   Visual Entropy / Relativised Entropy — Turner (2001) Depthmap: a program to perform
 *     visibility graph analysis. Proc. 3rd Int. Space Syntax Symposium, Atlanta, 31.1–31.9.
 *   Point First/Second Moment = Σ jarak / Σ jarak² ke sel terlihat — Turner (2004).
 * Tolok ukur angka: depthmapXcli 0.8.0 (docs/KESESUAIAN_DEPTHMAPX.md); validator independen
 * di validate.js (docs/VALIDASI.md).
 */
function dValue(k) {
  return 2 * (k * (Math.log2((k + 2) / 3) - 1) + 1) / ((k - 1) * (k - 2));
}
function pValue(k) { return 2 * (k - Math.log2(k) - 1) / ((k - 1) * (k - 2)); }
function teklInteg(nc, td) { return Math.log(0.5 * (nc - 2)) / Math.log(td - nc + 1); }
function palmtree(n, r) { if (n <= 1 || r <= 0) return 0; const rad = r < n - 1 ? r : n - 1; return rad * (n - 0.5 * (rad + 1)); }
/* RNG depthmapX (pafrand): LCG 64-bit, g = 0x71A7FA85*g + 0xF5E958B9, keluaran (g>>32)&0x0FFFFFFF */
function PafRand(seed) { this.hi = 0; this.lo = (seed === undefined ? 1 : seed) >>> 0; }
PafRand.prototype.next = function () {
  const M = 0x71A7FA85, lo = this.lo, hi = this.hi;
  const a0 = lo & 0xffff, a1 = lo >>> 16, m0 = M & 0xffff, m1 = M >>> 16;
  const mid = a0 * m1 + a1 * m0;
  let low = a0 * m0 + (mid % 65536) * 65536;
  let carry = Math.floor(low / 4294967296);
  low = low % 4294967296;
  let high = (a1 * m1 + Math.floor(mid / 65536) + carry + (Math.imul(M, hi) >>> 0)) % 4294967296;
  low += 0xF5E958B9; carry = Math.floor(low / 4294967296); low = low % 4294967296;
  high = (high + carry) % 4294967296;
  this.lo = low; this.hi = high;
  return high & 0x0FFFFFFF;
};
function integrationHH(td, nc) {
  if (nc < 3) return NaN;
  const md = td / (nc - 1);
  const ra = 2 * (md - 1) / (nc - 2);
  const rra = ra / dValue(nc);
  return rra > 0 ? 1 / rra : NaN;
}

/* =====================================================================
 * 2) UKURAN VGA dari matriks bit: BFS hibrid (top-down / bottom-up)
 * ===================================================================== */
const VgaTask = {
  init(d) {
    const n = d.n, W = d.W, M = d.matrix;
    const c = { n, W, M, radius: d.radius > 0 ? d.radius : Infinity, local: !!d.local, global: !!d.global, px: d.px, py: d.py };
    c.conn = new Int32Array(n); c.lo = new Int32Array(n); c.hi = new Int32Array(n);
    let spanSum = 0;
    for (let u = 0; u < n; u++) {
      const b = u * W; let cnt = 0, lo = W, hi = -1;
      for (let x = 0; x < W; x++) { const v = M[b + x]; if (v) { cnt += popcnt(v); if (lo === W) lo = x; hi = x; } }
      c.conn[u] = cnt; c.lo[u] = lo; c.hi[u] = hi; if (hi >= lo) spanSum += hi - lo + 1;
    }
    c.avgSpan = Math.max(1, spanSum / Math.max(1, n));
    c.vis = new Uint32Array(W); c.fa = new Uint32Array(W); c.fb = new Uint32Array(W); c.U = new Uint32Array(W);
    c.hist = new Float64Array(4096);
    c.lastMask = (n & 31) ? ((1 << (n & 31)) - 1) : -1;
    // 1.29: gabung titik antarlantai (merge). Hanya ukuran global yang terpengaruh (seperti depthmapX).
    if (d.merge) { c.merge = d.merge; c.mergeList = []; for (let u = 0; u < n; u++) if (d.merge[u] >= 0) c.mergeList.push(u); if (!c.mergeList.length) c.merge = null; }
    if (d.wasm !== false && (c.local || c.global) && !c.merge) vkAttach(c, d);   // 1.29: kernel WebAssembly SIMD (hasil identik)
    return c;
  },
  /* BFS dengan pasangan gabung — aturan VGAVisualGlobal depthmapX:
     sel yang diproses pada langkah L ikut "memancarkan" dari pasangannya; pasangan itu ditandai selesai
     tanpa dihitung. Bila kedua anggota pasangan ada pada langkah yang sama, hanya satu yang dihitung.
     Pada langkah = radius sel dihitung tetapi tidak memancarkan dan tidak menyerap pasangannya. hist[d] = jumlah sel terhitung pada langkah d. */
  bfsMerge(c, s, maxDepth) {
    const { n, W, M, lo, hi, hist, merge, mergeList } = c;
    const F = c.fa, N = c.fb, vis = c.vis, P = c.mP || (c.mP = new Uint32Array(W)), A = c.mA || (c.mA = new Uint32Array(W)), Cn = c.mC || (c.mC = new Uint32Array(W));
    const has = (B, u) => (B[u >>> 5] >>> (u & 31)) & 1, put = (B, u) => { B[u >>> 5] |= 1 << (u & 31); }, del = (B, u) => { B[u >>> 5] &= ~(1 << (u & 31)); };
    vis.fill(0); F.fill(0); P.fill(0);
    put(vis, s); put(F, s);
    let depth = 0, maxD = 0;
    for (;;) {
      // C = F tanpa salah satu anggota pasangan yang keduanya di F (yang bernomor lebih besar)
      // (pada langkah = radius sel hanya dihitung: tidak memancarkan dan tidak menyerap pasangannya)
      Cn.set(F); A.fill(0);
      if (depth < maxDepth) {
        for (const u of mergeList) { const p = merge[u]; if (p > u && has(F, u) && has(F, p)) del(Cn, p); }
        // A = pasangan sel terhitung yang belum diproses
        for (const u of mergeList) { const p = merge[u]; if (has(Cn, u) && !has(P, p) && !has(Cn, p)) put(A, p); }
      }
      let cnt = 0; for (let w = 0; w < W; w++) if (Cn[w]) cnt += popcnt(Cn[w]);
      if (depth > 0) { if (depth < hist.length) hist[depth] = cnt; if (cnt > 0) maxD = depth; }
      for (let w = 0; w < W; w++) P[w] |= F[w] | A[w];
      if (depth >= maxDepth) break;
      N.fill(0);
      for (let w = 0; w < W; w++) {
        let b = Cn[w] | A[w];
        while (b) {
          const t = b & -b; const u = (w << 5) + 31 - Math.clz32(t); b ^= t;
          const base = u * W, l = lo[u], h = hi[u];
          for (let x = l; x <= h; x++) N[x] |= M[base + x];
        }
      }
      let any = 0;
      for (let w = 0; w < W; w++) { const nb = N[w] & ~vis[w] & ~A[w]; F[w] = nb; vis[w] |= nb | A[w]; any |= nb; }
      depth++;
      if (!any) { if (depth < hist.length) hist[depth] = 0; break; }
    }
    return maxD;
  },
  bfs(c, s, maxDepth) {
    const { n, W, M, lo, hi, vis, hist, lastMask } = c;
    let F = c.fa, N = c.fb;
    vis.fill(0); F.fill(0);
    const sw = s >>> 5, sb = 1 << (s & 31);
    vis[sw] |= sb; F[sw] |= sb;
    let fCount = 1, fLo = sw, fHi = sw, unv = n - 1, depth = 0;
    while (fCount > 0 && depth < maxDepth && unv > 0) {
      depth++;
      N.fill(0);
      const top = fCount * c.avgSpan;
      const bottom = unv * Math.min(fHi - fLo + 1, c.avgSpan) * 0.3;
      if (top <= bottom) {
        for (let w = fLo; w <= fHi; w++) {
          let b = F[w];
          while (b) {
            const t = b & -b; const u = (w << 5) + 31 - Math.clz32(t); b ^= t;
            const base = u * W, l = lo[u], h = hi[u];
            for (let x = l; x <= h; x++) N[x] |= M[base + x] & ~vis[x];
          }
        }
      } else {
        for (let w = 0; w < W; w++) {
          let b = ~vis[w]; if (w === W - 1) b &= lastMask;
          while (b) {
            const t = b & -b; const v = (w << 5) + 31 - Math.clz32(t); b ^= t;
            const l = lo[v] > fLo ? lo[v] : fLo, h = hi[v] < fHi ? hi[v] : fHi, base = v * W;
            for (let x = l; x <= h; x++) if (M[base + x] & F[x]) { N[w] |= t; break; }
          }
        }
      }
      let cnt = 0, nLo = W, nHi = -1;
      for (let w = 0; w < W; w++) {
        const nb = N[w];
        if (nb) { vis[w] |= nb; cnt += popcnt(nb); if (nLo === W) nLo = w; nHi = w; }
      }
      if (depth < hist.length) hist[depth] = cnt;
      unv -= cnt; fCount = cnt; fLo = nLo; fHi = nHi;
      const tmp = F; F = N; N = tmp;
    }
    return fCount > 0 ? depth : depth - 1;
  },
  run(c, from, to, progress) {
    if (c.vk) return vkRun(c, from, to, progress);
    const len = to - from, { n, W, M, conn, lo, hi, hist, px, py, U } = c;
    const keys = ['conn', 'fm', 'sm', 'nc', 'md', 'integ', 'integP', 'integT', 'ent', 'rent', 'control', 'ctrlab', 'clust'];
    const R = {}; keys.forEach(k => R[k] = new Float64Array(len).fill(NaN));
    const radius = c.radius;
    let lastP = Date.now();
    for (let s = from; s < to; s++) {
      const i = s - from;
      R.conn[i] = conn[s];
      const base = s * W, l0 = lo[s], h0 = hi[s];
      const k = conn[s];
      // momen titik (jumlah jarak & kuadrat jarak ke sel terlihat) + ukuran lokal
      let fm = 0, sm = 0, ctl = 0, clus = 0;
      let uLo = W, uHi = -1;
      if (c.local) U.fill(0);
      for (let w = l0; w <= h0; w++) {
        let b = M[base + w];
        while (b) {
          const t = b & -b; const v = (w << 5) + 31 - Math.clz32(t); b ^= t;
          if (px) { const dd = Math.hypot(px[v] - px[s], py[v] - py[s]); fm += dd; sm += dd * dd; }
          if (!c.local) continue;
          ctl += 1 / conn[v];   // Visual Control: Σ 1/k_v (Hillier & Hanson 1984; Turner dkk. 2001)
          const vb = v * W, vl = lo[v], vh = hi[v];
          const l = vl > l0 ? vl : l0, h = vh < h0 ? vh : h0;
          let cc = 0;
          for (let x = l; x <= h; x++) { const a = M[base + x] & M[vb + x]; if (a) cc += popcnt(a); }
          clus += cc;
          for (let x = vl; x <= vh; x++) U[x] |= M[vb + x];
          if (vl < uLo) uLo = vl; if (vh > uHi) uHi = vh;
        }
      }
      if (px) { R.fm[i] = fm; R.sm[i] = sm; }
      if (c.local && k > 1) {
        let tot = 0; for (let x = uLo; x <= uHi; x++) if (U[x]) tot += popcnt(U[x]);
        // Clustering = hubungan antar-tetangga / k(k−1) (Turner dkk. 2001); Controllability = k / |N₂| (Turner 2004)
        R.clust[i] = clus / (k * (k - 1)); R.control[i] = ctl; R.ctrlab[i] = tot > 0 ? k / tot : NaN;
      }
      if (c.global) {
        const maxD = c.merge ? this.bfsMerge(c, s, radius) : this.bfs(c, s, radius);
        let td = 0, nc = 1;
        const lim = Math.min(maxD, radius, hist.length - 1);
        for (let d = 1; d <= lim; d++) { td += d * hist[d]; nc += hist[d]; }
        R.nc[i] = nc;
        if (nc > 1) {
          const md = td / (nc - 1);
          R.md[i] = md;
          if (nc > 2 && md > 1) {
            const ra = 2 * (md - 1) / (nc - 2);
            R.integ[i] = 1 / (ra / dValue(nc));
            R.integP[i] = 1 / (ra / pValue(nc));
            if (td - nc + 1 > 1) R.integT[i] = teklInteg(nc, td);
          }
          let ent = 0, rent = 0, fact = 1;
          for (let d = 1; d <= lim; d++) {
            if (hist[d] > 0) {
              const p = hist[d] / (nc - 1);
              ent -= p * Math.log2(p);
              fact *= (d + 1);
              const q = (Math.pow(md, d) / fact) * Math.exp(-md);
              rent += p * Math.log2(p / q);
            }
          }
          R.ent[i] = ent; R.rent[i] = rent;
        }
        for (let d = 0; d <= Math.min(maxD + 1, hist.length - 1); d++) hist[d] = 0;
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(i + 1); }
    }
    R._transfer = keys.map(k => R[k].buffer);
    return R;
  }
};

/* =====================================================================
 * 2a) KERNEL WEBASSEMBLY SIMD untuk ukuran VGA (sejak 1.29.0)
 *   Sumber C: dev/wasm/vgakernel.c (kompilasi ulang: sh dev/wasm/build.sh).
 *   Kernel hanya menghitung bilangan bulat: histogram kedalaman BFS dan
 *   jumlah hubungan antar-tetangga / sel dalam ≤ 2 langkah. 16 sel berurutan
 *   (bertetangga di peta) diproses bersama sehingga setiap baris matriks dibaca
 *   sekali untuk 16 sel. Semua rumus (MD, RA, Integration, Entropy, Clustering,
 *   Control, Controllability, momen titik) tetap dihitung di JavaScript dengan
 *   urutan yang sama, jadi nilainya identik dengan jalur JavaScript murni
 *   (diuji di dev/test/algo.test.js, Uji 1c). Bila browser tidak mendukung
 *   WebAssembly SIMD, jalur JavaScript dipakai.
 *   Memori: bila SharedArrayBuffer tersedia, matriks dibuat langsung di memori
 *   WebAssembly bersama (app3_analysis.js, vkSharedMatrix) sehingga tidak disalin;
 *   setiap worker mengambil satu "slot" ruang kerja lewat Atomics.
 * ===================================================================== */
const VK_B64 = '@@VK_WASM@@', VK_B64_SHARED = '@@VK_WASM_SHARED@@';
const VK = { K: 16, BASE: 131072, HL: 4096, PRIV_MAX: 6e8 };
function vkBytes(shared) {
  const b64 = shared ? VK_B64_SHARED : VK_B64;
  try {
    if (b64.charAt(0) !== '@') {
      const bin = atob(b64), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return u;
    }
    if (typeof require === 'function') return require('fs').readFileSync(require('path').join(__dirname, '..', 'wasm', shared ? 'vgakernel_shared.wasm' : 'vgakernel.wasm'));
  } catch (e) { /* tidak tersedia → jalur JavaScript */ }
  return null;
}
function vkModule(shared) {
  const key = shared ? 'modS' : 'modP';
  if (VK[key] !== undefined) return VK[key];
  VK[key] = null;
  try {
    if (typeof WebAssembly === 'undefined') return null;
    const b = vkBytes(shared);
    if (b && WebAssembly.validate(b)) VK[key] = new WebAssembly.Module(b);   // gagal di utas utama Chrome (> 4 KB) → JavaScript
  } catch (e) { VK[key] = null; }
  return VK[key];
}
/* ukuran ruang kerja satu worker (byte, kelipatan 64) dan posisi tiap larik di dalamnya */
function vkSlotLayout(n, W) {
  const K = VK.K, o = {}; let p = 0;
  const al = (name, b) => { o[name] = p; p = (p + b + 63) & ~63; };
  al('lo', n * 4); al('hi', n * 4); al('VIS', K * W * 4); al('F', K * W * 4); al('N', K * W * 4); al('U', K * W * 4);
  al('uLo', K * 4); al('uHi', K * 4); al('st', 8 * K * 4); al('maxD', K * 4); al('hist', K * VK.HL * 8); al('out', 2 * K * 8);
  o.bytes = p;
  return o;
}
function vkAttach(c, d) {
  const n = c.n, W = c.W;
  try {
    let mem, base, mOff;
    if (d.wmem && typeof Atomics !== 'undefined') {           // memori bersama dari utas utama
      const mod = vkModule(true); if (!mod) return;
      const i32 = new Int32Array(d.wmem.buffer);
      const slot = Atomics.add(i32, VK.BASE >> 2, 1);
      if (slot >= d.slots) return;
      mem = d.wmem; mOff = d.mOff; base = d.slotBase + slot * d.slotBytes;
      c.vkX = new WebAssembly.Instance(mod, { env: { memory: mem } }).exports;
    } else {                                                   // memori sendiri: salin matriks sekali
      if (n * W * 4 > VK.PRIV_MAX) return;
      const mod = vkModule(false); if (!mod) return;
      const L = vkSlotLayout(n, W);
      mOff = VK.BASE; base = (mOff + n * W * 4 + 63) & ~63;
      const pages = Math.ceil((base + L.bytes) / 65536);
      mem = new WebAssembly.Memory({ initial: pages, maximum: pages });
      c.vkX = new WebAssembly.Instance(mod, { env: { memory: mem } }).exports;
      new Uint32Array(mem.buffer, mOff, n * W).set(c.M);
      c.M = new Uint32Array(mem.buffer, mOff, n * W);
      d.matrix = null;                                         // salinan kiriman boleh dibuang
    }
    const L = vkSlotLayout(n, W), o = {};
    for (const k in L) o[k] = base + L[k];
    new Int32Array(mem.buffer, o.lo, n).set(c.lo); new Int32Array(mem.buffer, o.hi, n).set(c.hi);
    new Float64Array(mem.buffer, o.hist, VK.K * VK.HL).fill(0);   // slot mungkin bekas pekerjaan yang dibatalkan
    c.vkO = o; c.vkMem = mem; c.vkM = mOff;
    c.vkF64 = new Float64Array(mem.buffer); c.vkI32 = new Int32Array(mem.buffer);
    c.vk = true;
  } catch (e) { c.vk = false; c.vkX = null; }
}
/* Utas utama: matriks n × W kata langsung di memori WebAssembly bersama (+ slot ruang kerja untuk `slots` worker).
   null bila tidak didukung → app memakai SharedArrayBuffer biasa (jalur lama). */
function vkSharedMatrix(n, W, slots) {
  try {
    if (typeof WebAssembly === 'undefined' || typeof SharedArrayBuffer === 'undefined') return null;
    const b = vkBytes(true);
    if (!b || !WebAssembly.validate(b)) return null;
    const L = vkSlotLayout(n, W), mOff = VK.BASE + 64, slotBase = (mOff + n * W * 4 + 63) & ~63;
    const pages = Math.ceil((slotBase + slots * L.bytes) / 65536);
    if (pages > 65536) return null;
    const mem = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
    return { mem, M: new Uint32Array(mem.buffer, mOff, n * W), mOff, slotBase, slotBytes: L.bytes, slots };
  } catch (e) { return null; }
}
function vkRun(c, from, to, progress) {
  const len = to - from, { n, W, M, conn, px, py } = c, X = c.vkX, o = c.vkO, F64 = c.vkF64, I32 = c.vkI32, K = VK.K, HL = VK.HL;
  const keys = ['conn', 'fm', 'sm', 'nc', 'md', 'integ', 'integP', 'integT', 'ent', 'rent', 'control', 'ctrlab', 'clust'];
  const R = {}; keys.forEach(k => R[k] = new Float64Array(len).fill(NaN));
  const radius = c.radius, maxDepth = radius === Infinity ? 0x7fffffff : radius;
  const lastMask = c.lastMask >>> 0;
  let lastP = Date.now();
  for (let s0 = from; s0 < to; s0 += K) {
    const kN = Math.min(K, to - s0);
    // momen titik dan Visual Control: urutan penjumlahan sama dengan VgaTask.run
    for (let q = 0; q < kN; q++) {
      const s = s0 + q, i = s - from;
      R.conn[i] = conn[s];
      if (!px && !c.local) continue;
      const base = s * W, l0 = c.lo[s], h0 = c.hi[s];
      let fm = 0, sm = 0, ctl = 0;
      for (let w = l0; w <= h0; w++) {
        let b = M[base + w];
        while (b) {
          const t = b & -b; const v = (w << 5) + 31 - Math.clz32(t); b ^= t;
          if (px) { const dd = Math.hypot(px[v] - px[s], py[v] - py[s]); fm += dd; sm += dd * dd; }
          if (c.local) ctl += 1 / conn[v];
        }
      }
      if (px) { R.fm[i] = fm; R.sm[i] = sm; }
      if (c.local) R.control[i] = ctl;
    }
    if (c.local) {
      X.vk_local_batch(c.vkM, W, o.lo, o.hi, s0, kN, o.U, o.uLo, o.uHi, o.out);
      for (let q = 0; q < kN; q++) {
        const s = s0 + q, i = s - from, k = conn[s];
        if (k > 1) {
          const clus = F64[(o.out >> 3) + 2 * q], tot = F64[(o.out >> 3) + 2 * q + 1];
          R.clust[i] = clus / (k * (k - 1)); R.ctrlab[i] = tot > 0 ? k / tot : NaN;
        } else R.control[i] = NaN;
      }
    }
    if (c.global) {
      X.vk_bfs_batch(c.vkM, n, W, o.lo, o.hi, s0, kN, o.VIS, o.F, o.N, o.hist, HL, maxDepth, c.avgSpan, lastMask, o.st, o.maxD);
      for (let q = 0; q < kN; q++) {
        const s = s0 + q, i = s - from, hb = (o.hist >> 3) + q * HL, maxD = I32[(o.maxD >> 2) + q];
        let td = 0, nc = 1;
        const lim = Math.min(maxD, radius, HL - 1);
        for (let d = 1; d <= lim; d++) { td += d * F64[hb + d]; nc += F64[hb + d]; }
        R.nc[i] = nc;
        if (nc > 1) {
          const md = td / (nc - 1);
          R.md[i] = md;
          if (nc > 2 && md > 1) {
            const ra = 2 * (md - 1) / (nc - 2);
            R.integ[i] = 1 / (ra / dValue(nc));
            R.integP[i] = 1 / (ra / pValue(nc));
            if (td - nc + 1 > 1) R.integT[i] = teklInteg(nc, td);
          }
          let ent = 0, rent = 0, fact = 1;
          for (let d = 1; d <= lim; d++) {
            const h = F64[hb + d];
            if (h > 0) {
              const p = h / (nc - 1);
              ent -= p * Math.log2(p);
              fact *= (d + 1);
              const qq = (Math.pow(md, d) / fact) * Math.exp(-md);
              rent += p * Math.log2(p / qq);
            }
          }
          R.ent[i] = ent; R.rent[i] = rent;
        }
        for (let d = 0; d <= Math.min(maxD + 1, HL - 1); d++) F64[hb + d] = 0;
      }
    }
    if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(Math.min(to, s0 + kN) - from); }
  }
  R._transfer = keys.map(k => R[k].buffer);
  R.vk = 1;   // penanda: kernel WebAssembly dipakai (dicatat di log & laporan)
  return R;
}

/* =====================================================================
 * 2c) VGA METRIK & SUDUT, dan GABUNG TITIK ANTARLANTAI (sejak 1.29.0)
 *   Port VGAMetric, VGAAngular, VGAMetricDepth, VGAAngularDepth dan
 *   Node/Bin::extractMetric/extractAngular depthmapX (salalib/vgamodules,
 *   salalib/ngraph.cpp; GPL-3.0, © UCL, A. Turner; T. Varoudis; P. Koutsolampros).
 *   - Penelusuran Dijkstra pada graf visibilitas. Sebuah sel hanya
 *     "memancarkan" ke sel yang dilihatnya bila ia titik asal (jarak/sudut 0)
 *     atau berada di/di sebelah sel terhalang (aturan depthmapX: jalur
 *     terpendek hanya berbelok di dekat dinding).
 *   - Metrik: kunci = jarak (satuan sel, float 32-bit seperti depthmapX).
 *     Sudut belok 90° = 1. Kolom: Metric Mean Shortest-Path Angle/Distance,
 *     Metric Mean Straight-Line Distance, Metric Node Count. Radius dalam meter.
 *   - Sudut: kunci = jumlah sudut belok. Kolom: Angular Mean Depth, Angular
 *     Total Depth, Angular Node Count. Radius dalam satuan sudut (90° = 1).
 *   - Nilai seri dipecah menurut urutan piksel depthmapX (kolom, lalu baris).
 *   - Gabung titik (merge, untuk tangga/lift antarlantai yang digambar
 *     berdampingan): bila sel u diproses, pasangannya ikut memancarkan dengan
 *     jarak/sudut u, lalu ditandai selesai tanpa dihitung (perilaku depthmapX).
 * ===================================================================== */
const VP_HALF_PI = Math.PI * 0.5;
function vpCtx(d) {
  const n = d.n, w = d.w, gi = new Int32Array(n), gj = new Int32Array(n);
  for (let f = 0; f < n; f++) { gi[f] = d.cellGrid[f] % w; gj[f] = (d.cellGrid[f] / w) | 0; }
  const c = { n, W: d.W, M: d.matrix, gi, gj, corner: d.corner, merge: d.merge || null, s: d.s, kind: d.kind, radius: d.radius > 0 ? d.radius : -1 };
  c.dist = new Float32Array(n); c.cum = new Float32Array(n); c.done = new Uint8Array(n); c.pk = new Float32Array(n);
  c.hk = new Float32Array(1024); c.hp = new Int32Array(1024); c.hu = new Int32Array(1024); c.hl = new Int32Array(1024); c.hn = 0;
  return c;
}
/* antrean prioritas (kunci float, lalu urutan piksel x·65536 + y) */
function vpLess(c, a, b) { return c.hk[a] < c.hk[b] || (c.hk[a] === c.hk[b] && c.hp[a] < c.hp[b]); }
function vpPush(c, key, u, last) {
  if (c.hn === c.hk.length) { const g = (A, T) => { const B = new T(A.length * 2); B.set(A); return B; }; c.hk = g(c.hk, Float32Array); c.hp = g(c.hp, Int32Array); c.hu = g(c.hu, Int32Array); c.hl = g(c.hl, Int32Array); }
  let i = c.hn++;
  c.hk[i] = key; c.hp[i] = c.gi[u] * 65536 + c.gj[u]; c.hu[i] = u; c.hl[i] = last;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (!vpLess(c, i, p)) break;
    vpSwap(c, i, p); i = p;
  }
}
function vpSwap(c, a, b) {
  let t = c.hk[a]; c.hk[a] = c.hk[b]; c.hk[b] = t;
  t = c.hp[a]; c.hp[a] = c.hp[b]; c.hp[b] = t;
  t = c.hu[a]; c.hu[a] = c.hu[b]; c.hu[b] = t;
  t = c.hl[a]; c.hl[a] = c.hl[b]; c.hl[b] = t;
}
function vpPop(c) {   // elemen terkecil dipindah ke indeks c.hn (di luar heap) lalu dibaca pemanggil
  const last = --c.hn;
  vpSwap(c, 0, last);
  let i = 0;
  for (;;) {
    const l = 2 * i + 1, r = l + 1;
    let m = i;
    if (l < last && vpLess(c, l, m)) m = l;
    if (r < last && vpLess(c, r, m)) m = r;
    if (m === i) break;
    vpSwap(c, i, m); i = m;
  }
  return last;
}
/* sudut belok a–b–c (depthmapX pixelref.h angle()), dalam satuan 90° = 1, float */
function vpTurn(c, a, b, l) {
  if (l < 0) return 0;
  const ax = c.gi[a] - c.gi[b], ay = c.gj[a] - c.gj[b], bx = c.gi[b] - c.gi[l], by = c.gj[b] - c.gj[l];
  return Math.fround(Math.acos((ax * bx + ay * by) / (Math.sqrt(ax * ax + ay * ay) * Math.sqrt(bx * bx + by * by) + 1e-12)) / VP_HALF_PI);
}
/* pancarkan dari u (kunci here) ke sel yang dilihatnya — Node::extractMetric/extractAngular */
function vpExtract(c, u, here, last) {
  if (!(here === 0 || c.corner[u])) return;
  const { W, M, done, dist, cum, gi, gj } = c, base = u * W, metric = c.kind === 'metric';
  for (let w = 0; w < W; w++) {
    let bits = M[base + w];
    while (bits) {
      const t = bits & -bits; const v = (w << 5) + 31 - Math.clz32(t); bits ^= t;
      if (done[v]) continue;
      if (metric) {
        const dx = gi[v] - gi[u], dy = gj[v] - gj[u], dd = Math.sqrt(dx * dx + dy * dy);
        if (dist[v] === -1 || here + dd < dist[v]) {
          dist[v] = Math.fround(here + Math.fround(dd));
          cum[v] = Math.fround(cum[u] + vpTurn(c, v, u, last));
          // std::set depthmapX menolak (jarak, piksel) yang sudah ada: entri lama (dengan piksel sebelumnya) tetap dipakai
          if (c.pk[v] !== dist[v]) { vpPush(c, dist[v], v, u); c.pk[v] = dist[v]; }
        }
      } else {
        const ang = vpTurn(c, v, u, last);
        if (cum[v] === -1 || Math.fround(here + ang) < cum[v]) {
          cum[v] = Math.fround(cum[u] + ang);
          if (c.pk[v] !== cum[v]) { vpPush(c, cum[v], v, u); c.pk[v] = cum[v]; }
        }
      }
    }
  }
}
/* penelusuran dari roots. visit(u, key, viaMerge) dipanggil untuk setiap sel yang diproses (viaMerge: pasangan gabung). */
function vpSearch(c, roots, visit) {
  const { n, dist, cum, done, merge } = c, metric = c.kind === 'metric', R = c.radius;
  done.fill(0); c.hn = 0; c.pk.fill(NaN);
  if (metric) { dist.fill(-1); cum.fill(0); } else { dist.fill(0); cum.fill(-1); }
  for (const r of roots) { if (!metric) cum[r] = 0; if (c.pk[r] !== 0) { vpPush(c, 0, r, -1); c.pk[r] = 0; } }
  while (c.hn > 0) {
    const i = vpPop(c), here = c.hk[i], u = c.hu[i], last = c.hl[i];
    if (R !== -1 && (metric ? here * c.s > R : here > R)) break;
    if (done[u]) continue;
    vpExtract(c, u, here, last);
    done[u] = 1;
    visit(u, here, false);
    const p2 = merge ? merge[u] : -1;
    if (p2 >= 0 && !done[p2]) {
      cum[p2] = cum[u];
      visit(p2, here, true);
      vpExtract(c, p2, here, -1);
      done[p2] = 1;
    }
  }
}
const VgaPathTask = {
  init(d) { return vpCtx(d); },
  run(c, from, to, progress) {
    const len = to - from, metric = c.kind === 'metric', s = c.s, { gi, gj, cum } = c;
    const keys = metric ? ['mspa', 'mspl', 'msld', 'mnc', 'mpd'] : ['amd', 'atd', 'anc'];
    const R = {}; keys.forEach(k => R[k] = new Float64Array(len).fill(NaN));
    let lastP = Date.now();
    for (let f = from; f < to; f++) {
      let td = 0, ta = 0, eu = 0, nodes = 0;
      const ri = gi[f], rj = gj[f];
      vpSearch(c, [f], (u, here, viaMerge) => {
        if (viaMerge) return;   // pasangan gabung tidak dihitung (depthmapX)
        if (metric) {
          td = Math.fround(td + Math.fround(here * s));
          ta = Math.fround(ta + cum[u]);
          const dx = gi[u] - ri, dy = gj[u] - rj;
          eu = Math.fround(eu + Math.fround(s * Math.sqrt(dx * dx + dy * dy)));
        } else ta = Math.fround(ta + cum[u]);
        nodes++;
      });
      const i = f - from;
      if (metric) {
        R.mspa[i] = Math.fround(ta / nodes); R.mspl[i] = Math.fround(td / nodes); R.msld[i] = Math.fround(eu / nodes); R.mnc[i] = nodes;
        // Metric Mean Penn Distance (depthmapX vgametric.cpp): max(0, Σjarak jalan − Σjarak lurus) ÷ jumlah sel
        R.mpd[i] = Math.fround(Math.max(0, Math.fround(td - eu)) / nodes);
      } else {
        if (nodes > 0) R.amd[i] = Math.fround(ta / nodes);
        R.atd[i] = ta; R.anc[i] = nodes;
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(i + 1); }
    }
    R._transfer = keys.map(k => R[k].buffer);
    return R;
  }
};

/* =====================================================================
 * 2b) THROUGH VISION (sejak 1.28.0)
 *    Nilai sel c = berapa kali garis pandang antara dua sel yang saling terlihat MELEWATI c.
 *    Setiap pasangan (A, B) dihitung dua arah (A→B dan B→A); sel ujung tidak dihitung.
 *    Diadaptasi dari depthmapX (GPL-3.0), Turner (2007) & Varoudis:
 *      salalib/vgamodules/vgathroughvision.cpp  (VGAThroughVision::run)
 *      salalib/spacepix.cpp                     (PixelBase::quickPixelateLine)
 *    Garis dirasterkan langkah demi langkah menurut sumbu terpanjang. Bila garis tepat di batas dua
 *    sel, KEDUA sel dihitung. Dua sifat kode asli sengaja dipertahankan supaya nilainya sama:
 *      (a) garis tepat diagonal (|dx| = |dy|) tidak menambah nilai sel mana pun, karena
 *          quickPixelateLine memakai t = 0 untuk kasus itu;
 *      (b) posisi dijumlah bertahap (ppx += dx), jadi pembulatan bilangan pecahan ikut menentukan
 *          apakah garis dianggap tepat di batas. Karena itu kedua arah ditelusuri sendiri-sendiri.
 * ===================================================================== */
const ThruTask = {
  /* d: n, W, matrix (bit), w (lebar grid), h, cellGrid (nomor sel grid setiap simpul) */
  init(d) {
    const { n, w, h } = d, idx = new Int32Array(w * h).fill(-1), ci = new Int32Array(n), cj = new Int32Array(n);
    for (let f = 0; f < n; f++) { const c = d.cellGrid[f]; idx[c] = f; ci[f] = c % w; cj[f] = (c / w) | 0; }
    // Grid aplikasi punya satu baris dan satu kolom cadangan lebih banyak di kiri bawah daripada depthmapX.
    // Nomor baris/kolom digeser 1 supaya pembulatan pada sifat (b) sama dengan depthmapX.
    for (let f = 0; f < n; f++) { ci[f]--; cj[f]--; }
    const idx1 = new Int32Array(w * h).fill(-1);
    for (let c = w + 1; c < w * h; c++) if (idx[c] >= 0) idx1[c - w - 1] = idx[c];
    return { n, W: d.W, M: d.matrix, w, idx1, ci, cj };
  },
  /* tambah 1 ke setiap sel antara p dan q; list depthmapX tanpa elemen pertama dan terakhir */
  trace(c, px, py, qx, qy, out) {
    let dx = qx - px, dy = qy - py;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    if (ax === ay) return;                       // sifat (a)
    const { w } = c, idx = c.idx1, horiz = ax > ay, t = horiz ? ax : ay;
    dx /= t; dy /= t;
    let x = px + 0.5 + dx, y = py + 0.5 + dy;    // i = 1 (i = 0 adalah sel asal)
    for (let i = 1; i < t; i++) {
      const fx = Math.floor(x), fy = Math.floor(y);
      let f;
      if (horiz && y - fy < 1e-9) {              // tepat di batas dua baris
        f = idx[fy * w + fx]; if (f >= 0) out[f]++;
        f = idx[(fy - 1) * w + fx]; if (f >= 0) out[f]++;
      } else if (!horiz && x - fx < 1e-9) {      // tepat di batas dua kolom
        f = idx[fy * w + fx]; if (f >= 0) out[f]++;
        f = idx[fy * w + fx - 1]; if (f >= 0) out[f]++;
      } else { f = idx[fy * w + fx]; if (f >= 0) out[f]++; }
      x += dx; y += dy;
    }
  },
  run(c, from, to, progress) {
    const { n, W, M, ci, cj } = c, out = new Float64Array(n);
    let lastP = Date.now();
    for (let s = from; s < to; s++) {
      const base = s * W, sx = ci[s], sy = cj[s];
      for (let k = 0; k < W; k++) {
        let b = M[base + k];
        while (b) { const t = b & -b, v = (k << 5) + 31 - Math.clz32(t); b ^= t; this.trace(c, ci[v], cj[v], sx, sy, out); }
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(s - from + 1); }
    }
    return { thru: out, _transfer: [out.buffer] };
  }
};

/* =====================================================================
 * 3) PROPERTI ISOVIST per sel (poligon isovist eksak)
 * ===================================================================== */
function buildSegGrid(segs, bbox, target) {
  const m = segs.length >> 2;
  const W = bbox.x1 - bbox.x0, H = bbox.y1 - bbox.y0;
  const G = Math.max(4, Math.min(256, Math.ceil(Math.sqrt(m) * (target || 1.5))));
  const cs = Math.max(W, H) / G || 1;
  const gw = Math.max(1, Math.ceil(W / cs)), gh = Math.max(1, Math.ceil(H / cs));
  const counts = new Int32Array(gw * gh + 1);
  const cellsOf = (k, cb) => {
    const x1 = segs[4 * k], y1 = segs[4 * k + 1], x2 = segs[4 * k + 2], y2 = segs[4 * k + 3];
    let a = Math.floor((Math.min(x1, x2) - bbox.x0) / cs), b = Math.floor((Math.max(x1, x2) - bbox.x0) / cs);
    let c = Math.floor((Math.min(y1, y2) - bbox.y0) / cs), d = Math.floor((Math.max(y1, y2) - bbox.y0) / cs);
    // batasi KEDUA sisi ke dalam grid: dinding tepat di tepi kanan/atas (mis. kotak batas) dulu tidak terdaftar
    // di sel mana pun (a = gw), sehingga sinar ke arah tepi itu dianggap tidak mengenai apa pun (diperbaiki 1.9.0)
    a = Math.min(gw - 1, Math.max(0, a)); c = Math.min(gh - 1, Math.max(0, c)); b = Math.min(gw - 1, Math.max(0, b)); d = Math.min(gh - 1, Math.max(0, d));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) cb(j * gw + i);
  };
  for (let k = 0; k < m; k++) cellsOf(k, g => counts[g + 1]++);
  for (let g = 0; g < gw * gh; g++) counts[g + 1] += counts[g];
  const items = new Int32Array(counts[gw * gh]);
  const fillp = counts.slice(0, gw * gh);
  for (let k = 0; k < m; k++) cellsOf(k, g => { items[fillp[g]++] = k; });
  return { segs, m, x0: bbox.x0, y0: bbox.y0, x1: bbox.x1, y1: bbox.y1, cs, gw, gh, start: counts, items, mark: new Int32Array(m).fill(-1), rayId: 0 };
}
function castRay(G, ox, oy, dx, dy, tMax) {
  const { segs, cs, gw, gh, start, items, mark } = G;
  const rid = ++G.rayId;
  let best = tMax, bk = -1;
  let i = Math.floor((ox - G.x0) / cs), j = Math.floor((oy - G.y0) / cs);
  if (i < 0 || j < 0 || i >= gw || j >= gh) {
    // titik di luar grid: uji semua (jarang)
    for (let k = 0; k < G.m; k++) { const t = raySeg(segs, k, ox, oy, dx, dy); if (t < best) { best = t; bk = k; } }
    G.hitK = bk;
    return best;
  }
  const stepI = dx > 0 ? 1 : -1, stepJ = dy > 0 ? 1 : -1;
  const nx = G.x0 + (i + (dx > 0 ? 1 : 0)) * cs, ny = G.y0 + (j + (dy > 0 ? 1 : 0)) * cs;
  let tX = dx !== 0 ? (nx - ox) / dx : Infinity, tY = dy !== 0 ? (ny - oy) / dy : Infinity;
  const dtX = dx !== 0 ? cs / Math.abs(dx) : Infinity, dtY = dy !== 0 ? cs / Math.abs(dy) : Infinity;
  for (;;) {
    const g = j * gw + i;
    for (let p = start[g], e = start[g + 1]; p < e; p++) {
      const k = items[p];
      if (mark[k] === rid) continue;
      mark[k] = rid;
      const t = raySeg(segs, k, ox, oy, dx, dy);
      if (t < best) { best = t; bk = k; }
    }
    const tExit = Math.min(tX, tY);
    if (best <= tExit) break;
    if (tX < tY) { i += stepI; tX += dtX; } else { j += stepJ; tY += dtY; }
    if (i < 0 || j < 0 || i >= gw || j >= gh) break;
  }
  G.hitK = bk;   // dinding yang kena (dipakai isoFast)
  return best;
}
function raySeg(segs, k, ox, oy, dx, dy) {
  const px = segs[4 * k], py = segs[4 * k + 1];
  const ex = segs[4 * k + 2] - px, ey = segs[4 * k + 3] - py;
  const den = dx * ey - dy * ex;
  const qx = px - ox, qy = py - oy;
  const el = Math.abs(ex) + Math.abs(ey);
  if (Math.abs(den) <= 1e-12 * el) {
    // sejajar: bila segaris dengan sinar, dinding terlihat "dari ujung" -> berhenti di ujung terdekat
    if (Math.abs(qx * dy - qy * dx) > 1e-9 * (Math.abs(qx) + Math.abs(qy) + el)) return Infinity;
    const t1 = qx * dx + qy * dy, t2 = (qx + ex) * dx + (qy + ey) * dy;
    const tn = Math.min(t1, t2), tf = Math.max(t1, t2);
    if (tf <= 1e-9) return Infinity;
    return tn > 1e-9 ? tn : Infinity;
  }
  const t = (qx * ey - qy * ex) / den;
  const u = (qx * dy - qy * dx) / den;
  if (t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) return t;
  return Infinity;
}
/* poligon isovist eksak dari satu titik (sinar ke tiap ujung dinding ± eps) + ukuran ala depthmapX */
function isoPoly(G, angs, ox, oy, segs, nEnd, eps) {
  let k = 0;
  for (let e = 0; e < nEnd; e++) {
    const a = Math.atan2(segs[2 * e + 1] - oy, segs[2 * e] - ox);
    angs[k++] = a - eps; angs[k++] = a; angs[k++] = a + eps;
  }
  const A = angs.subarray(0, k); A.sort();
  return A;
}
function isoMeasures(G, A, ox, oy, xs, ys, ds, ks) {
  let m = 0, last = -Infinity;
  for (let q = 0; q < A.length; q++) {
    const a = A[q]; if (a - last < 1e-10) continue; last = a;
    const dx = Math.cos(a), dy = Math.sin(a);
    const t = castRay(G, ox, oy, dx, dy, Infinity);
    if (t === Infinity) continue;
    xs[m] = ox + dx * t; ys[m] = oy + dy * t; ds[m] = a; if (ks) ks[m] = G.hitK; m++;
  }
  return isoPolyMeasures(xs, ys, ds, m, ox, oy, ks, ks ? G.segs : null);
}
/* ukuran ala depthmapX dari poligon isovist (titik urut sudut: xs, ys, sudut ds) */
function isoPolyMeasures(xs, ys, ds, m, ox, oy, ks, segs) {
  // tepi di sepanjang dinding: titik tengahnya berada di dinding yang dikenai salah satu ujung tepi.
  // Dinding yang garisnya melewati titik pandang (terlihat tepat "dari samping", lebar sudut nol) BUKAN bidang
  // dinding yang terlihat: tepi di sepanjangnya tetap dihitung tersembunyi — sama seperti depthmapX (blok selebar
  // nol membelah celah). Sebelum 1.10.0 hasilnya bergantung pada dinding mana yang tercatat di sudut (ditemukan
  // oleh validator independen pada sel yang segaris dengan dinding).
  const onWall = (q, mx, my, tol) => {
    const k = ks[q]; if (k < 0) return false;
    const ax = segs[4 * k], ay = segs[4 * k + 1], ex = segs[4 * k + 2] - ax, ey = segs[4 * k + 3] - ay, L2 = ex * ex + ey * ey;
    const L = Math.sqrt(L2); if (Math.abs((ax - ox) * ey - (ay - oy) * ex) <= 1e-9 * L * (Math.hypot(ax - ox, ay - oy) + L)) return false;
    let t = L2 > 0 ? ((mx - ax) * ex + (my - ay) * ey) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(ax + ex * t - mx, ay + ey * t - my) <= tol;
  };
  let area = 0, per = 0, occ = 0, cx = 0, cy = 0, maxr = 0, minr = Infinity;
  for (let q = 0; q < m; q++) {
    const q2 = (q + 1) % m;
    const x1 = xs[q] - ox, y1 = ys[q] - oy, x2 = xs[q2] - ox, y2 = ys[q2] - oy;
    const cr = x1 * y2 - x2 * y1;
    area += cr; cx += (x1 + x2) * cr; cy += (y1 + y2) * cr;
    const el = Math.hypot(x2 - x1, y2 - y1);
    per += el;
    let da = ds[q2] - ds[q]; if (da < 0) da += 2 * Math.PI;
    const r1 = Math.hypot(x1, y1), r2 = Math.hypot(x2, y2);
    // oklusivitas = panjang tepi "radial" (hampir searah sinar) yang TIDAK berimpit dengan dinding
    if (da < 1e-5 && el > 1e-9 * (r1 + r2 + 1)) {
      const mx = (xs[q] + xs[q2]) / 2, my = (ys[q] + ys[q2]) / 2, tol = 1e-7 * (r1 + r2 + 1);
      if (!(ks && segs && (onWall(q, mx, my, tol) || onWall(q2, mx, my, tol)))) occ += el;
    }
    if (r1 > maxr) maxr = r1;
    // jarak titik ke ruas tepi poligon (min radial versi depthmapX)
    const ex = x2 - x1, ey = y2 - y1, L2 = ex * ex + ey * ey;
    let tt = L2 > 0 ? -(x1 * ex + y1 * ey) / L2 : 0; tt = tt < 0 ? 0 : tt > 1 ? 1 : tt;
    const dl = Math.hypot(x1 + ex * tt, y1 + ey * tt);
    if (dl < minr) minr = dl;
  }
  area /= 2;
  const aa = Math.abs(area);
  let driftMag = 0, driftAng = 0;
  if (area !== 0) {
    const gx = cx / (6 * area), gy = cy / (6 * area);
    driftMag = Math.hypot(gx, gy);
    driftAng = Math.atan2(gy, gx); if (driftAng < 0) driftAng += 2 * Math.PI; driftAng = driftAng * 180 / Math.PI;
    if (driftAng >= 360 - 1e-6) driftAng = 0;
  }
  return { area: aa, per, occ, maxr, minr, driftMag, driftAng, m };
}
/* ---------------------------------------------------------------------
 * ISOVIST CEPAT & EKSAK (sejak 1.9.0)
 * Metode lama (isoPoly + isoMeasures, tetap ada sebagai pembanding) menembakkan 3 sinar ke SETIAP ujung
 * dinding di seluruh peta. Pada peta OSM dengan ribuan bangunan itu berarti puluhan ribu sinar per sel.
 * Metode cepat menghasilkan poligon yang sama, tetapi sinar hanya ditembakkan ke ujung dinding yang
 * MUNGKIN terlihat:
 *   1. Dinding yang bersilangan dipecah di titik silangnya (isoSplitWalls), sehingga setiap sudut poligon
 *      isovist adalah ujung dinding (sebelumnya sudut silang dipotong oleh sinar terdekat).
 *   2. Mulai dari 4 sudut kotak batas, ujung dinding diperiksa per cincin sel grid dari titik pandang ke
 *      luar. Sinar disimpan urut sudut; setiap pasangan sinar berurutan membentuk baji (sektor).
 *   3. Bila kedua sinar sebuah baji mengenai dinding W yang SAMA, W menutup seluruh baji. Ujung dinding
 *      di dalam baji yang berada DI BELAKANG W pasti tertutup, sehingga sinarnya dilewati (sinar itu hanya
 *      akan menambah titik segaris di W, tidak mengubah poligon). Ujung lain (di baji terbuka atau di depan
 *      W) tetap ditembak 3 sinar (sudut − ε, sudut, sudut + ε), sama seperti metode lama.
 *   4. Pemeriksaan berhenti bila setiap baji tertutup oleh dinding yang lebih dekat daripada cincin
 *      berikutnya, atau hanya selebar ±ε di sekitar satu ujung dinding.
 * Ukuran dihitung dengan fungsi yang sama (isoPolyMeasures). Uji: dev/test/algo.test.js membandingkan
 * dengan metode lama pada denah acak dan denah padat; VGA juga memeriksa sampel sel acak setiap kali jalan.
 * --------------------------------------------------------------------- */
/* pecah dinding di setiap titik silang di tengah ruas (bukan di ujung) */
function isoSplitWalls(walls, bbox) {
  const m = walls.length >> 2; if (m < 2) return { segs: walls, splits: 0 };
  const G = buildSegGrid(walls, bbox, 1.5), cuts = Array.from({ length: m }, () => null);
  const seen = new Set(); let n = 0;
  for (let g = 0; g < G.gw * G.gh; g++) {
    const a0 = G.start[g], a1 = G.start[g + 1]; if (a1 - a0 < 2) continue;
    for (let p = a0; p < a1; p++) for (let q = p + 1; q < a1; q++) {
      const i = Math.min(G.items[p], G.items[q]), j = Math.max(G.items[p], G.items[q]);
      if (i === j) continue;
      const key = i * m + j; if (seen.has(key)) continue; seen.add(key);
      const ax = walls[4 * i], ay = walls[4 * i + 1], bx = walls[4 * i + 2], by = walls[4 * i + 3];
      const cx = walls[4 * j], cy = walls[4 * j + 1], dx = walls[4 * j + 2], dy = walls[4 * j + 3];
      const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy, den = rx * sy - ry * sx;
      if (Math.abs(den) <= 1e-12 * (Math.abs(rx) + Math.abs(ry)) * (Math.abs(sx) + Math.abs(sy))) continue;
      const t = ((cx - ax) * sy - (cy - ay) * sx) / den, u = ((cx - ax) * ry - (cy - ay) * rx) / den;
      const e = 1e-9;
      if (t > e && t < 1 - e && u > e && u < 1 - e) { (cuts[i] = cuts[i] || []).push(t); (cuts[j] = cuts[j] || []).push(u); n++; }
    }
  }
  if (!n) return { segs: walls, splits: 0 };
  const out = [];
  for (let k = 0; k < m; k++) {
    const ax = walls[4 * k], ay = walls[4 * k + 1], bx = walls[4 * k + 2], by = walls[4 * k + 3];
    if (!cuts[k]) { out.push(ax, ay, bx, by); continue; }
    const ts = [0].concat(cuts[k].sort((p, q) => p - q), [1]);
    for (let z = 0; z + 1 < ts.length; z++) if (ts[z + 1] - ts[z] > 1e-12) out.push(ax + (bx - ax) * ts[z], ay + (by - ay) * ts[z], ax + (bx - ax) * ts[z + 1], ay + (by - ay) * ts[z + 1]);
  }
  return { segs: new Float64Array(out), splits: n };
}
/* rentang sudut persegi [cx0,cx1]×[cy0,cy1] (koordinat relatif terhadap titik pandang, titik pandang di luar
   persegi → rentang < π): ISO_SPAN = [sudut awal, sudut akhir], akhir ≥ awal (akhir bisa > π).
   Dua sudut pembatas dipilih menurut letak persegi (9 daerah), sehingga cukup 2 kali atan2. */
const ISO_SPAN = new Float64Array(2);
function isoRectSpan(cx0, cx1, cy0, cy1) {
  let ix, iy, jx, jy;
  if (cx0 > 0) {            // persegi di kanan titik pandang
    if (cy0 > 0) { ix = cx1; iy = cy0; jx = cx0; jy = cy1; }        // kanan-atas
    else if (cy1 < 0) { ix = cx0; iy = cy0; jx = cx1; jy = cy1; }   // kanan-bawah
    else { ix = cx0; iy = cy0; jx = cx0; jy = cy1; }                // kanan
  } else if (cx1 < 0) {     // persegi di kiri
    if (cy0 > 0) { ix = cx1; iy = cy1; jx = cx0; jy = cy0; }        // kiri-atas
    else if (cy1 < 0) { ix = cx0; iy = cy1; jx = cx1; jy = cy0; }   // kiri-bawah
    else { ix = cx1; iy = cy1; jx = cx1; jy = cy0; }                // kiri (melewati ±π)
  } else if (cy0 > 0) { ix = cx1; iy = cy0; jx = cx0; jy = cy0; }   // atas
  else { ix = cx0; iy = cy1; jx = cx1; jy = cy1; }                  // bawah
  const a = Math.atan2(iy, ix); let b = Math.atan2(jy, jx);
  if (b < a) b += 2 * Math.PI;
  ISO_SPAN[0] = a; ISO_SPAN[1] = b;
  return ISO_SPAN;
}
/* persiapan sekali per peta: dinding dipecah di silangan + kotak batas, grid ruas, indeks ujung per sel grid */
function isoPrep(walls, bb) {
  const sp = isoSplitWalls(walls, bb);
  const w = sp.segs, m = w.length >> 2;
  const all = new Float64Array(w.length + 16);
  all.set(w);
  all.set([bb.x0, bb.y0, bb.x1, bb.y0, bb.x1, bb.y0, bb.x1, bb.y1, bb.x1, bb.y1, bb.x0, bb.y1, bb.x0, bb.y1, bb.x0, bb.y0], w.length);
  const nEnd = 2 * (m + 4);
  const G = buildSegGrid(all, bb, 2);
  const cellOf = (x, y) => { const i = Math.min(G.gw - 1, Math.max(0, Math.floor((x - G.x0) / G.cs))), j = Math.min(G.gh - 1, Math.max(0, Math.floor((y - G.y0) / G.cs))); return j * G.gw + i; };
  const eStart = new Int32Array(G.gw * G.gh + 1);
  for (let e = 0; e < 2 * m; e++) eStart[cellOf(all[2 * e], all[2 * e + 1]) + 1]++;
  for (let g = 0; g < G.gw * G.gh; g++) eStart[g + 1] += eStart[g];
  const eItems = new Int32Array(2 * m), fp = eStart.slice(0, G.gw * G.gh);
  for (let e = 0; e < 2 * m; e++) eItems[fp[cellOf(all[2 * e], all[2 * e + 1])]++] = e;
  const cap = 3 * nEnd + 8;
  return { G, all, nEnd, nWallEnd: 2 * m, eStart, eItems, splits: sp.splits, eps: 1e-6,
    bA: new Float64Array(768), nd: new Float64Array(0), nx: null, ny: null, nt: null, nk: null,
    K: 3, kw: Math.ceil(G.gw / 3), kh: Math.ceil(G.gh / 3), seen: new Int32Array(Math.ceil(G.gw / 3) * Math.ceil(G.gh / 3)), queue: new Int32Array(Math.ceil(G.gw / 3) * Math.ceil(G.gh / 3)), q: 0,
    angs: new Float64Array(3 * nEnd), xs: new Float64Array(cap), ys: new Float64Array(cap), ds: new Float64Array(cap), ts: new Float64Array(cap), ks: new Int32Array(cap),
    stats: { rays: 0, ends: 0, cells: 0, culled: 0, points: 0 } };
}
/* poligon isovist cepat: mengisi C.xs/ys/ds (urut sudut) dan mengembalikan jumlah titik */
function isoFast(C, ox, oy) {
  const { G, all, eps, xs, ys, ds, ts, ks } = C;
  let m = 0;
  const TWO = 2 * Math.PI;
  // sinar baru dikumpulkan per sel telusur, lalu diurutkan dan digabung sekaligus (O(m + b log b)). Menyisipkan satu
  // per satu menggeser O(m) data per sinar → O(m²) bila banyak ujung terlihat (mis. aula dengan ribuan kolom).
  // Sudut yang berjarak < 10⁻¹⁰ rad dari sinar sebelumnya dilewati, seperti metode lama (isoMeasures).
  let B = C.bA, nb = 0;
  const addEnd = (e) => {
    if (nb + 3 > B.length) { const nB = new Float64Array(2 * B.length); nB.set(B); B = C.bA = nB; }
    const a = Math.atan2(all[2 * e + 1] - oy, all[2 * e] - ox);
    B[nb++] = a - eps; B[nb++] = a; B[nb++] = a + eps;
  };
  const flush = () => {
    if (!nb) return;
    if (C.nd.length < nb) { const L = B.length; C.nd = new Float64Array(L); C.nx = new Float64Array(L); C.ny = new Float64Array(L); C.nt = new Float64Array(L); C.nk = new Int32Array(L); }
    const nd = C.nd, nx = C.nx, ny = C.ny, nt = C.nt, nk = C.nk;
    B.subarray(0, nb).sort();
    let k = 0, last = -Infinity;
    for (let q = 0; q < nb; q++) {
      const a = B[q]; if (a - last < 1e-10) continue; last = a;
      let lo = 0, hi = m;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (ds[mid] < a) lo = mid + 1; else hi = mid; }
      if ((lo < m && ds[lo] - a < 1e-10) || (lo > 0 && a - ds[lo - 1] < 1e-10)) continue;
      const dx = Math.cos(a), dy = Math.sin(a);
      const t = castRay(G, ox, oy, dx, dy, Infinity);
      C.stats.rays++;
      if (t === Infinity) continue;
      nd[k] = a; nx[k] = ox + dx * t; ny[k] = oy + dy * t; nt[k] = t; nk[k] = G.hitK; k++;
    }
    nb = 0;
    // gabung dari belakang (di tempat)
    let i = m - 1, j = k - 1, w = m + k - 1;
    while (j >= 0) {
      if (i >= 0 && ds[i] > nd[j]) { ds[w] = ds[i]; xs[w] = xs[i]; ys[w] = ys[i]; ts[w] = ts[i]; ks[w] = ks[i]; i--; }
      else { ds[w] = nd[j]; xs[w] = nx[j]; ys[w] = ny[j]; ts[w] = nt[j]; ks[w] = nk[j]; j--; }
      w--;
    }
    m += k;
  };
  // 4 sudut kotak batas selalu ditembak
  for (let e = C.nWallEnd; e < C.nEnd; e++) addEnd(e);
  flush();
  // apakah ujung e (sudut a) pasti tertutup? → baji tempat a berada ditutup dinding yang sama di kedua sisinya,
  // ketiga sinarnya (a ± ε) ada di dalam baji, dan ujung itu berada di belakang dinding tersebut
  const hidden = (e) => {
    if (m < 2) return false;
    const px = all[2 * e], py = all[2 * e + 1];
    const a = Math.atan2(py - oy, px - ox);
    let lo = 0, hi = m;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (ds[mid] <= a) lo = mid + 1; else hi = mid; }
    const q2 = lo % m, q1 = (lo - 1 + m) % m;
    if (ks[q1] < 0 || ks[q1] !== ks[q2]) return false;
    let a1 = ds[q1], a2 = ds[q2], aa = a;
    if (lo === 0 || lo === m) { a2 += TWO; if (aa < a1) aa += TWO; }   // baji melewati ±π
    if (!(aa - eps > a1 && aa + eps < a2)) return false;
    const hx = xs[q1], hy = ys[q1], wx = xs[q2] - hx, wy = ys[q2] - hy;
    const sP = wx * (py - hy) - wy * (px - hx), sO = wx * (oy - hy) - wy * (ox - hx);
    const tol = 1e-9 * (Math.abs(wx) + Math.abs(wy)) * (Math.abs(px - hx) + Math.abs(py - hy) + Math.abs(ox - hx) + Math.abs(oy - hy) + 1);
    return sO > tol ? sP < -tol : sO < -tol ? sP > tol : false;
  };
  // apakah persegi [x0,x1]×[y0,y1] (tidak memuat titik pandang) PASTI tak terlihat? → seluruh rentang sudutnya
  // (diperlebar 3ε agar sinar a ± ε setiap ujung di dalamnya ikut tercakup) terbagi atas baji yang masing-masing
  // ditutup satu dinding yang sama di kedua sisinya, dan semua titik kena dinding itu lebih dekat daripada
  // titik terdekat persegi. Dinding lurus di antara dua titik kena menghalangi semua yang lebih jauh dari keduanya.
  const blockHidden = (x0, y0, x1, y1) => {
    if (m < 2 || (ox >= x0 && ox <= x1 && oy >= y0 && oy <= y1)) return false;
    const dmin = Math.hypot(Math.max(x0 - ox, 0, ox - x1), Math.max(y0 - oy, 0, oy - y1));
    const lim = dmin - 1e-9 * (dmin + 1);
    isoRectSpan(x0 - ox, x1 - ox, y0 - oy, y1 - oy);
    const lo = ISO_SPAN[0] - 3 * eps, end = ISO_SPAN[1] + 3 * eps;
    let lo2 = lo; if (lo2 <= -Math.PI) lo2 += TWO; else if (lo2 > Math.PI) lo2 -= TWO;
    let a = 0, b = m;
    while (a < b) { const mid = (a + b) >> 1; if (ds[mid] <= lo2) a = mid + 1; else b = mid; }
    let q = (a - 1 + m) % m;
    let ang = lo + ((a === 0 ? ds[q] - TWO : ds[q]) - lo2);   // sudut sinar q (tak dibungkus), ≤ lo
    for (let cnt = 0; cnt <= m; cnt++) {
      const q2 = (q + 1) % m;
      if (ks[q] < 0 || ks[q] !== ks[q2] || ts[q] >= lim || ts[q2] >= lim) return false;
      let gap = ds[q2] - ds[q]; if (gap <= 0) gap += TWO;
      ang += gap;
      if (ang >= end) return true;
      q = q2;
    }
    return false;
  };
  // penelusuran sel grid dari sel titik pandang ke luar (BFS). Sel dibuka hanya bila TIDAK pasti tertutup; hanya
  // sel terbuka yang meneruskan ke tetangganya. Lengkap: daerah terlihat berbentuk bintang, sehingga ruas dari
  // titik pandang ke titik terlihat mana pun hanya melewati sel yang memuat titik terlihat — sel seperti itu
  // tidak pernah dianggap tertutup (uji blockHidden konservatif) — jadi setiap sel terlihat pasti tercapai.
  //  Sel telusur = K × K sel grid (K = 3 tercepat pada uji kota sintetis & bangunan acak; hasil tidak bergantung K).
  const K = C.K, gw = C.kw, gh = C.kh, cs = G.cs * K, seen = C.seen, queue = C.queue, qid = ++C.q;
  const ci = Math.min(gw - 1, Math.max(0, Math.floor((ox - G.x0) / cs))), cj = Math.min(gh - 1, Math.max(0, Math.floor((oy - G.y0) / cs)));
  let head = 0, tail = 0;
  const push = (g) => { if (seen[g] !== qid) { seen[g] = qid; queue[tail++] = g; } };
  push(cj * gw + ci);
  while (head < tail) {
    const g = queue[head++], i = g % gw, j = (g - i) / gw;
    const x0 = G.x0 + i * cs, y0 = G.y0 + j * cs;
    C.stats.cells++;
    if (blockHidden(x0, y0, x0 + cs, y0 + cs)) { C.stats.culled++; continue; }
    const jEnd = Math.min(G.gh, j * K + K), iEnd = Math.min(G.gw, i * K + K);
    for (let jj = j * K; jj < jEnd; jj++) for (let ii = i * K; ii < iEnd; ii++) {
      const gg = jj * G.gw + ii;
      for (let p = C.eStart[gg]; p < C.eStart[gg + 1]; p++) { const e = C.eItems[p]; C.stats.ends++; if (!hidden(e)) addEnd(e); }
    }
    // gabung bila antrean cukup besar terhadap m (biaya gabung teramortisasi O(m)); data yang belum digabung hanya
    // membuat uji "tertutup" kurang tajam (lebih sedikit yang dilewati), tidak pernah membuat hasil salah
    if (nb >= 24 + (m >> 2)) flush();
    if (i > 0) push(g - 1); if (i < gw - 1) push(g + 1); if (j > 0) push(g - gw); if (j < gh - 1) push(g + gw);
  }
  flush();
  C.stats.points++;
  return m;
}
/* isovist satu titik dengan metode cepat → ukuran (bentuk sama dengan isoMeasures) */
function isoFastMeasures(C, ox, oy) {
  const m = isoFast(C, ox, oy);
  return isoPolyMeasures(C.xs, C.ys, C.ds, m, ox, oy, C.ks, C.all);
}
/* pilihan otomatis: denah kecil (< 2000 ujung dinding) → metode lengkap langsung (lebih cepat karena tanpa
   overhead penelusuran); denah besar → metode cepat. Keduanya memberi hasil yang sama (diuji: selisih ≤ 10⁻¹²). */
const ISO_FAST_MIN_ENDS = 2000;
function isoAutoMeasures(C, ox, oy) {
  return C.nWallEnd < ISO_FAST_MIN_ENDS ? isoRefMeasures(C, ox, oy) : isoFastMeasures(C, ox, oy);
}
/* metode lama (semua ujung dinding) pada dinding yang sama — pembanding untuk validasi */
function isoRefMeasures(C, ox, oy) {
  const A = isoPoly(C.G, C.angs, ox, oy, C.all, C.nEnd, C.eps);
  return isoMeasures(C.G, A, ox, oy, C.xs, C.ys, C.ds, C.ks);
}
const IsoTask = {
  init(d) {
    const b = d.bbox, pad = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1e-3 + 1e-6;
    const bb = { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
    const c = isoPrep(d.segs, bb);
    c.px = d.px; c.py = d.py; c.ref = !!d.ref;
    return c;
  },
  run(c, from, to, progress) {
    const len = to - from, keys = ['area', 'perim', 'compact', 'maxr', 'minr', 'occ', 'drift', 'driftAng'];
    const R = {}; keys.forEach(k => R[k] = new Float64Array(len));
    let lastP = Date.now();
    for (let f = from; f < to; f++) {
      const ox = c.px[f], oy = c.py[f];
      const r = c.ref ? isoRefMeasures(c, ox, oy) : isoAutoMeasures(c, ox, oy);
      const i = f - from;
      R.area[i] = r.area; R.perim[i] = r.per; R.compact[i] = r.per > 0 ? 4 * Math.PI * r.area / (r.per * r.per) : NaN;
      R.maxr[i] = r.maxr; R.minr[i] = r.minr; R.occ[i] = r.occ; R.drift[i] = r.driftMag; R.driftAng[i] = r.driftAng;
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(i + 1); }
    }
    R._transfer = keys.map(k => R[k].buffer);
    return R;
  }
};

/* =====================================================================
 * 4) ANALISIS AXIAL: BFS + choice (Brandes), banyak radius
 * ===================================================================== */
const AxialTask = {
  init(d) {
    const N = d.N;
    // depthmapX menyimpan sambungan terurut naik
    const adj = Int32Array.from(d.adj);
    for (let i = 0; i < N; i++) adj.subarray(d.adjStart[i], d.adjStart[i + 1]).sort();
    return {
      N, st: d.adjStart, adj, radii: d.radii, choice: !!d.choice, mode: d.choiceMode || 'official',
      depth: new Int32Array(N), order: new Int32Array(N), sigma: new Float64Array(N), delta: new Float64Array(N),
      ch: d.choice ? d.radii.map(() => new Float64Array(N)) : null
    };
  },
  /* choice persis seperti depthmapX: satu jalur per pasangan, dipilih acak dengan RNG pafrand (seed 1).
     Harus dijalankan berurutan untuk semua akar (state RNG berlanjut antar akar). */
  officialChoice(c, progress) {
    const { N, st, adj } = c;
    const order = c.radii.map((r, q) => [r, q]).sort((a, b) => (a[0] < 0 ? Infinity : a[0]) - (b[0] < 0 ? Infinity : b[0]));
    const rnd = new PafRand(1);
    const acc = order.map(() => new Float64Array(N));
    const covered = new Uint8Array(N), prev = new Int32Array(N);
    let lastP = Date.now();
    for (let i = 0; i < N; i++) {
      covered.fill(0); prev.fill(-1);
      let a = [i], ap = [-1], b = [], bp = [];
      covered[i] = 1; let depth = 1;
      for (let r = 0; r < order.length; r++) {
        const radius = order[r][0], cr = acc[r];
        while (a.length) {
          const pos = rnd.next() % a.length;
          const index = a[pos], previous = ap[pos];
          prev[index] = previous;
          for (let e = st[index]; e < st[index + 1]; e++) {
            const v = adj[e];
            if (!covered[v]) {
              covered[v] = 1; b.push(v); bp.push(index);
              if (previous !== -1) { let here = index; while (here !== i) { cr[here] += 1; here = prev[here]; } }
            }
          }
          a.splice(pos, 1); ap.splice(pos, 1);
          if (!a.length) { a = b; ap = bp; b = []; bp = []; depth++; if (radius > 0 && depth > radius) break; }
        }
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(i + 1); }
    }
    for (let r = 1; r < order.length; r++) for (let k = 0; k < N; k++) acc[r][k] += acc[r - 1][k];
    const out = c.radii.map(() => null);
    order.forEach(([, q], r) => { out[q] = acc[r]; });
    return out;
  },
  run(c, from, to, progress) {
    const { N, st, adj, radii, depth, order, sigma, delta } = c;
    const len = to - from, nr = radii.length;
    const out = { td: [], nc: [], ent: [], rent: [], harm: [], intens: [], maxd: [] };
    for (let q = 0; q < nr; q++) for (const k of Object.keys(out)) out[k].push(new Float64Array(len).fill(NaN));
    const ctrlab = new Float64Array(len).fill(NaN);
    if (c.choice && c.mode === 'exact') for (const a of c.ch) a.fill(0);
    const hist = new Float64Array(N + 2);
    let lastP = Date.now();
    for (let s = from; s < to; s++) {
      depth.fill(-1); sigma.fill(0);
      depth[s] = 0; sigma[s] = 1; order[0] = s;
      let head = 0, tail = 1, maxD = 0;
      while (head < tail) {
        const u = order[head++], du = depth[u];
        for (let e = st[u]; e < st[u + 1]; e++) {
          const v = adj[e];
          if (depth[v] < 0) { depth[v] = du + 1; order[tail++] = v; if (du + 1 > maxD) maxD = du + 1; }
          if (depth[v] === du + 1) sigma[v] += sigma[u];
        }
      }
      for (let d = 0; d <= maxD + 1; d++) hist[d] = 0;
      for (let k = 1; k < tail; k++) hist[depth[order[k]]]++;
      const i = s - from;
      if (hist[1] > 0) ctrlab[i] = hist[1] / (hist[1] + (maxD >= 2 ? hist[2] : 0));
      for (let q = 0; q < nr; q++) {
        const r = radii[q] > 0 ? radii[q] : Infinity;
        let td = 0, nc = 1;
        const lim = Math.min(maxD, r);
        for (let d = 1; d <= lim; d++) { td += d * hist[d]; nc += hist[d]; }
        out.td[q][i] = td; out.nc[q][i] = nc; out.maxd[q][i] = lim;
        if (nc > 1) {
          // entropi, entropi relatif, harmonic mean depth, intensity — persis seperti depthmapX
          const md = td / (nc - 1);
          const size = Math.min(r + 1, maxD + 2);
          let ent = 0, rent = 0, fact = 1, harm = 0;
          for (let k = 0; k < size; k++) {
            const cnt = k + 1 <= lim ? hist[k + 1] : 0;
            if (cnt !== 0) {
              const p = cnt / nc;
              ent -= p * Math.log2(p);
              fact *= (k + 1);
              const qq = (Math.pow(md, k) / fact) * Math.exp(-md);
              rent += p * Math.log2(p / qq);
              harm += 1 / cnt;
            }
          }
          out.ent[q][i] = ent; out.rent[q][i] = rent; out.harm[q][i] = size / harm;
          out.intens[q][i] = td > nc ? nc * ent / (td - nc) : NaN;
        }
        if (c.choice && c.mode === 'exact') {
          const ch = c.ch[q];
          for (let k = 0; k < tail; k++) delta[order[k]] = 0;
          for (let k = tail - 1; k > 0; k--) {
            const w = order[k], dw = depth[w];
            if (dw > r) continue;
            const coef = (1 + delta[w]) / sigma[w];
            for (let e = st[w]; e < st[w + 1]; e++) {
              const v = adj[e];
              if (depth[v] === dw - 1) delta[v] += sigma[v] * coef;
            }
            ch[w] += delta[w];
          }
        }
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress((i + 1) * (c.choice && c.mode === 'official' ? 0.5 : 1)); }
    }
    const res = Object.assign({}, out, { ctrlab });
    if (c.choice) {
      res.choice = c.mode === 'official'
        ? this.officialChoice(c, progress && ((k) => progress(len * 0.5 + k * 0.5)))
        : c.ch.map(a => a.slice());
    }
    const tr = [ctrlab.buffer];
    for (const k of Object.keys(out)) out[k].forEach(a => tr.push(a.buffer));
    if (res.choice) res.choice.forEach(a => tr.push(a.buffer));
    res._transfer = tr;
    return res;
  }
};

/* =====================================================================
 * 5) ANALISIS SEGMEN (port depthmapX/salalib/segmmodules)
 *    - tulip (segmtulip.cpp): bin 4..1024, radius metrik/langkah/sudut,
 *      choice, ukuran berbobot
 *    - sudut penuh (segmangular.cpp)
 *    - topologis & metrik (segmtopological.cpp, segmmetric.cpp)
 *    State = 2*seg + sisi (0 = maju/forward, 1 = mundur/back).
 * ===================================================================== */
const fr = Math.fround;
/* antrean prioritas kunci float, seri diambil FIFO (seperti insert_sorted + begin()) */
class FHeap {
  constructor() { this.k = []; this.q = []; this.v = []; this.n = 0; this.seq = 0; }
  less(i, j) { return this.k[i] < this.k[j] || (this.k[i] === this.k[j] && this.q[i] < this.q[j]); }
  swap(i, j) { const k = this.k, q = this.q, v = this.v; [k[i], k[j]] = [k[j], k[i]]; [q[i], q[j]] = [q[j], q[i]]; [v[i], v[j]] = [v[j], v[i]]; }
  push(key, val) {
    let i = this.n++; this.k[i] = key; this.q[i] = this.seq++; this.v[i] = val;
    while (i > 0) { const p = (i - 1) >> 1; if (this.less(i, p)) { this.swap(i, p); i = p; } else break; }
  }
  pop() {
    const top = this.v[0]; this.lastKey = this.k[0];
    const last = --this.n;
    if (last > 0) {
      this.k[0] = this.k[last]; this.q[0] = this.q[last]; this.v[0] = this.v[last];
      let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < last && this.less(l, m)) m = l; if (r < last && this.less(r, m)) m = r; if (m === i) break; this.swap(i, m); i = m; }
    }
    return top;
  }
  clear() { this.n = 0; this.seq = 0; }
}
const SegTask = {
  init(d) {
    const N = d.N, S = 2 * N;
    const bins = Math.max(4, Math.min(1024, d.bins | 0 || 1024));
    const TB = Math.floor(bins / 2) + 1;
    const E = d.outTo.length;
    // bobot sudut ter-bin: floor(float(x * TB) * 0.5) seperti depthmapX (x disimpan float)
    const oW = new Int32Array(E), iW = new Int32Array(d.inFrom.length);
    for (let e = 0; e < E; e++) oW[e] = Math.floor(fr(fr(d.outX[e]) * TB) * 0.5);
    for (let e = 0; e < d.inFrom.length; e++) iW[e] = Math.floor(fr(fr(d.inX[e]) * TB) * 0.5);
    const seglen = Float64Array.from(d.len, v => fr(v));
    const c = {
      N, len: d.len, seglen, oS: d.outStart, oT: d.outTo, oW, oX: Float64Array.from(d.outX, v => fr(v)), iS: d.inStart, iF: d.inFrom, iW,
      radii: d.radii, choice: !!d.choice, analysis: d.analysis || 'tulip', bins, TB,
      parent: d.parent, weights: d.weights ? Float64Array.from(d.weights, v => fr(v)) : null,
      dist: new Int32Array(S), met: new Float64Array(S), sigma: new Float64Array(S), delta: new Float64Array(S), deltaW: new Float64Array(S),
      done: new Uint8Array(S), order: new Int32Array(S), tmp: new Int32Array(S), indeg: new Int32Array(S), stamp: new Int32Array(S), stampN: 0,
      dmin: new Int32Array(N), sigT: new Float64Array(N),
      buckets: Array.from({ length: 2 * TB + 2 }, () => []),
      ch: d.choice ? d.radii.map(() => new Float64Array(N)) : null,
      chw: d.choice && d.weights ? d.radii.map(() => new Float64Array(N)) : null,
      mode: d.choiceMode || 'official', rtype: d.radiusType || 'metric',
      unc: new Uint8Array(S), dep: new Int32Array(S), pRef: new Int32Array(S), pDir: new Int8Array(S), leaf: new Uint8Array(S), cc: new Uint8Array(S), chs: new Float64Array(S), wchs: new Float64Array(S),
      obins: Array.from({ length: TB }, () => []),
      ob: Array.from({ length: S }, (_, st) => { const l = []; for (let e = d.outStart[st]; e < d.outStart[st + 1]; e++) l.push(e); return l.sort((x, y) => (d.outTo[x] >> 1) - (d.outTo[y] >> 1)); }),
      heap: new FHeap(), covered: new Uint8Array(N),
      tPrev: new Int32Array(N), tDist: new Float64Array(N), tDone: new Uint8Array(N), seen: new Uint32Array(N)
    };
    if (c.analysis === 'topological' || c.analysis === 'metric') {
      let mx = 0; for (let i = 0; i < N; i++) if (seglen[i] > mx) mx = seglen[i];
      c.maxseg = fr(mx);
      c.lists = Array.from({ length: 512 }, () => []);
    }
    return c;
  },
  /* urutkan ulang state berjarak sama agar sisi berbobot 0 (lurus) diproses topologis */
  topoGroups(c, oc) {
    const { order, dist, done, oS, oT, oW, iS, iF, iW, tmp, indeg, stamp } = c;
    let a = 0;
    while (a < oc) {
      let b = a + 1; const d = dist[order[a]];
      while (b < oc && dist[order[b]] === d) b++;
      if (b - a > 1) {
        const id = ++c.stampN;
        for (let k = a; k < b; k++) { stamp[order[k]] = id; indeg[order[k]] = 0; }
        for (let k = a; k < b; k++) {
          const y = order[k];
          for (let e = iS[y]; e < iS[y + 1]; e++) if (iW[e] === 0 && stamp[iF[e]] === id && done[iF[e]]) indeg[y]++;
        }
        let head = a, tail = a;
        for (let k = a; k < b; k++) if (indeg[order[k]] === 0) tmp[tail++] = order[k];
        while (head < tail) {
          const u = tmp[head++];
          for (let e = oS[u]; e < oS[u + 1]; e++) {
            const v = oT[e];
            if (oW[e] === 0 && stamp[v] === id && --indeg[v] === 0) tmp[tail++] = v;
          }
        }
        if (tail === b) for (let k = a; k < b; k++) order[k] = tmp[k];
      }
      a = b;
    }
  },
  /* port segmtulip.cpp: satu pohon jalur terpendek per akar,
     tie-break: bin sudut, lalu jarak metrik terpendek (LIFO). Choice dihitung dari daun. */
  officialRoot(c, s, R, rtype) {
    const { N, oT, oW, ob, TB } = c, len = c.seglen;
    const unc = c.unc, dep = c.dep, pRef = c.pRef, pDir = c.pDir, leaf = c.leaf, cc = c.cc, chs = c.chs, wchs = c.wchs;
    const W = c.weights, rootw = W ? W[s] : 0;
    unc.fill(1); dep.fill(0); pRef.fill(-1); leaf.fill(1); cc.fill(0);
    const bins = c.obins; for (const b of bins) b.length = 0;
    const rBins = rtype === 'angular' && isFinite(R) ? Math.floor(R * TB * 0.5) : R;
    const ins = (arr, sd) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (sd.m > arr[mid].m) hi = mid; else lo = mid + 1; } arr.splice(lo, 0, sd); };
    bins[0].push({ ref: s, dir: 0, pref: -1, pdir: 0, sd: 0, m: fr(0.5 * len[s]) });
    let depthlevel = 0, open = 1, cur = 0;
    while (open) {
      while (!bins[cur].length) { depthlevel++; cur++; if (cur === TB) cur = 0; }
      const ld = bins[cur].pop(); open--;
      const ref = ld.ref, d = ld.dir === 1 ? 0 : 1;
      if (!unc[2 * ref + d]) continue;
      if (ld.pref !== -1) { unc[2 * ref + d] = 0; dep[2 * ref + d] = depthlevel; pRef[2 * ref + d] = ld.pref; pDir[2 * ref + d] = ld.pdir; leaf[2 * ld.pref + (ld.pdir === 1 ? 0 : 1)] = 0; }
      else { unc[2 * ref] = 0; unc[2 * ref + 1] = 0; }
      for (let side = 0; side < 2; side++) {
        if (side === 0 && ld.dir === -1) continue;
        if (side === 1 && ld.dir === 1) continue;
        const st = 2 * ref + side, lst = ob[st];
        for (let q = 0; q < lst.length; q++) {
          const e = lst[q], v = oT[e], cref = v >> 1, cdir = (v & 1) === 0 ? 1 : -1;
          if (!unc[2 * cref + (cdir === 1 ? 0 : 1)]) continue;
          const extra = oW[e], sl = len[cref];
          if (isFinite(R)) {
            if (rtype === 'angular' && depthlevel + extra > rBins) continue;
            if (rtype === 'metric' && ld.m + sl * 0.5 > R) continue;
            if (rtype === 'steps' && ld.sd >= R) continue;
          }
          ins(bins[(cur + TB + extra) % TB], { ref: cref, dir: cdir, pref: ref, pdir: side === 0 ? 1 : -1, sd: ld.sd + 1, m: fr(ld.m + sl) });
          open++;
        }
      }
    }
    let nc = 0, td = 0, tw = 0, twd = 0;
    for (let j = 0; j < N; j++) {
      const m0 = !unc[2 * j], m1 = !unc[2 * j + 1];
      if (!(m0 || m1)) continue;
      const dir = (m0 && m1) ? (dep[2 * j] < dep[2 * j + 1] ? 0 : 1) : (m0 ? 0 : 1);
      const dj = dep[2 * j + dir];
      nc++; td += dj;
      if (W) { tw += W[j]; twd += dj * W[j]; }
      if (c.choice && leaf[2 * j + dir] && j !== s) {
        let hr = j, hd = dir === 0 ? 1 : -1, count = 0, cw = 0;
        while (hr !== s && hr !== -1) {
          const k = 2 * hr + (hd === 1 ? 0 : 1);
          chs[k] += count;
          if (W) wchs[k] += cw;
          if (!cc[k]) {
            count++; cc[k] = 1;
            if (W) { cw += W[hr] * rootw; wchs[k] += (W[hr] * rootw) / 2; }
          }
          const nr = pRef[k]; hd = pDir[k]; hr = nr;
        }
        if (W && hr === s) wchs[2 * s + (hd === 1 ? 0 : 1)] += cw / 2;
      }
    }
    return { nc, td, tw, twd };
  },
  /* port segmangular.cpp: Dijkstra kunci float (sudut kumulatif, 90° = 1), satu kunjungan per segmen */
  angularRoot(c, s, radii) {
    const { N, oT, oX, ob } = c, H = c.heap, cov = c.covered;
    const nr = radii.length, tdep = new Float64Array(nr), ncnt = new Int32Array(nr);
    cov.fill(0); H.clear();
    H.push(0, [s, 0, 0]);
    while (H.n) {
      const it = H.pop(), key = H.lastKey;
      const ref = it[0], dir = it[1], rb0 = it[2];
      if (cov[ref]) continue;
      cov[ref] = 1;
      tdep[rb0] += key; ncnt[rb0] += 1;
      for (let side = 0; side < 2; side++) {
        if (side === 0 && dir === -1) continue;
        if (side === 1 && dir === 1) continue;
        const lst = ob[2 * ref + side];
        for (let q = 0; q < lst.length; q++) {
          const e = lst[q], v = oT[e], cref = v >> 1;
          if (cov[cref]) continue;
          const angle = key + oX[e];
          let rbin = rb0;
          while (rbin !== nr && radii[rbin] !== -1 && angle > radii[rbin]) rbin++;
          if (rbin !== nr) H.push(fr(angle), [cref, (v & 1) === 0 ? 1 : -1, rbin]);
        }
      }
    }
    return { tdep, ncnt };
  },
  /* port segmtopological.cpp / segmmetric.cpp */
  topoMetRoot(c, cursor, R, metric) {
    const { N, oT, oS } = c, len = c.seglen, axr = c.parent;
    const prev = c.tPrev, dist = c.tDist, done = c.tDone, seen = c.seen, lists = c.lists;
    const maxbin = metric ? 512 : 2;
    const ch = c.curCh, chw = c.curChw;
    seen.fill(0xffffffff);
    for (let k = 0; k < maxbin; k++) lists[k].length = 0;
    let bin = 0;
    lists[0].push(cursor);
    const rootlen = len[cursor];
    prev[cursor] = -1; dist[cursor] = rootlen * 0.5; done[cursor] = 0;
    let open = 1, segdepth = 0;
    let total = 0, wtotal = 0, wtotaldepth = 0, totalsegdepth = 0, totalmetdepth = 0;
    while (open !== 0) {
      while (lists[bin].length === 0) { bin++; segdepth++; if (bin === maxbin) bin = 0; }
      const h = lists[bin].pop(); open--;
      if (done[h]) continue;
      done[h] = 1;
      const L = len[h];
      totalsegdepth += segdepth;
      totalmetdepth += dist[h] - L * 0.5;
      wtotal += L;
      wtotaldepth += metric ? L * (dist[h] - L * 0.5) : L * segdepth;
      total += 1;
      // back_segconns lalu forward_segconns, masing-masing urut ref
      for (const side of [1, 0]) {
        const lst = c.ob[2 * h + side];
        for (let q = 0; q < lst.length; q++) {
          const cc2 = oT[lst[q]] >> 1;
          if (seen[cc2] > segdepth && cc2 !== cursor) {
            const seenalready = seen[cc2] !== 0xffffffff;
            const length = len[cc2];
            prev[cc2] = h; dist[cc2] = dist[h] + length; done[cc2] = 0;
            seen[cc2] = segdepth;
            if (!(R > 0) || dist[h] + length < R) {
              open++;
              if (metric) {
                lists[(bin + Math.floor(0.5 + fr(fr(511 * length) / c.maxseg))) % 512].push(cc2);
              } else if (axr[h] === axr[cc2]) lists[bin].push(cc2);
              else { lists[(bin + 1) % 2].push(cc2); seen[cc2] = segdepth + 1; }
            }
            if (ch && cc2 > cursor && !seenalready) {
              let sub = cc2;
              while (sub !== -1) { ch[sub] += 1; chw[sub] += rootlen * length; sub = prev[sub]; }
            }
          }
        }
      }
    }
    return { md: totalsegdepth / (total - 1), mdm: totalmetdepth / (total - 1), td: metric ? totalmetdepth : totalsegdepth,
      wmd: wtotaldepth / (wtotal - rootlen), total, wtotal };
  },
  run(c, from, to, progress) {
    const A = c.analysis;
    if (A === 'angular') return this.runAngular(c, from, to, progress);
    if (A === 'topological' || A === 'metric') return this.runTopoMet(c, from, to, progress);
    return this.runTulip(c, from, to, progress);
  },
  runAngular(c, from, to, progress) {
    // radius terurut naik, "n" (-1) di akhir — seperti depthmapX
    const rs = c.radii.filter(r => r > 0).sort((a, b) => a - b); if (c.radii.some(r => !(r > 0))) rs.push(-1);
    const nr = rs.length, L = to - from;
    const out = { radiiOrder: rs, md: rs.map(() => new Float64Array(L)), nc: rs.map(() => new Float64Array(L)), tdep: rs.map(() => new Float64Array(L)) };
    let lastP = Date.now();
    for (let s = from; s < to; s++) {
      const r = this.angularRoot(c, s, rs), i = s - from;
      let cn = 0, ct = 0;
      for (let q = 0; q < nr; q++) {
        cn += r.ncnt[q]; ct += r.tdep[q];
        out.nc[q][i] = cn;
        if (cn > 1) { out.md[q][i] = ct / (cn - 1); out.tdep[q][i] = ct; } else { out.md[q][i] = NaN; out.tdep[q][i] = NaN; }
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(s - from + 1); }
    }
    out._transfer = [].concat(out.md, out.nc, out.tdep).map(a => a.buffer);
    return out;
  },
  runTopoMet(c, from, to, progress) {
    const metric = c.analysis === 'metric', N = c.N, nr = c.radii.length, L = to - from;
    const keys = ['md', 'wmd', 'td', 'total', 'wtotal'];
    const out = {}; keys.forEach(k => out[k] = c.radii.map(() => new Float64Array(L)));
    const ch = c.radii.map(() => new Float64Array(N)), chw = c.radii.map(() => new Float64Array(N));
    let lastP = Date.now();
    for (let s = from; s < to; s++) {
      for (let q = 0; q < nr; q++) {
        c.curCh = ch[q]; c.curChw = chw[q];
        const R = c.radii[q] > 0 ? c.radii[q] : -1;
        const r = this.topoMetRoot(c, s, R, metric), i = s - from;
        out.md[q][i] = metric ? r.mdm : r.md; out.wmd[q][i] = r.wmd; out.td[q][i] = r.td; out.total[q][i] = r.total; out.wtotal[q][i] = r.wtotal;
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(s - from + 1); }
    }
    out.choice = ch; out.choiceW = chw;
    out._transfer = [].concat(...keys.map(k => out[k]), ch, chw).map(a => a.buffer);
    return out;
  },
  runTulip(c, from, to, progress) {
    const { N, len, oS, oT, oW, iS, iF, iW, radii, dist, met, sigma, delta, deltaW, done, order, dmin, sigT, buckets, TB } = c;
    const W = c.weights, conv = (TB - 1) * 0.5;
    const B = buckets.length, INF = 0x7fffffff;
    const nr = radii.length, L = to - from;
    const out = { td: [], nc: [], tl: [], tw: [], twd: [] };
    for (let q = 0; q < nr; q++) for (const k of ['td', 'nc', 'tl', 'tw', 'twd']) out[k].push(new Float64Array(L));
    if (c.choice) { for (const a of c.ch) a.fill(0); if (c.chw) for (const a of c.chw) a.fill(0); }
    let lastP = Date.now();
    const rtype = c.rtype;
    for (let s = from; s < to; s++) {
      for (let q = 0; q < nr; q++) {
        const R = radii[q] > 0 ? radii[q] : Infinity;
        const i = s - from;
        if (c.mode === 'official') {
          if (c.choice) { c.chs.fill(0); if (W) c.wchs.fill(0); }
          const r = this.officialRoot(c, s, R, rtype);
          out.td[q][i] = r.td / conv; out.nc[q][i] = r.nc; out.tw[q][i] = r.tw; out.twd[q][i] = r.twd / conv;
          if (c.choice) {
            const ch = c.ch[q], chs = c.chs; for (let j = 0; j < N; j++) ch[j] += chs[2 * j] + chs[2 * j + 1];
            if (W) { const cw = c.chw[q], w2 = c.wchs; for (let j = 0; j < N; j++) cw[j] += w2[2 * j] + w2[2 * j + 1]; }
          }
          continue;
        }
        const rB = rtype === 'angular' && isFinite(R) ? Math.floor(R * TB * 0.5) : Infinity;
        const segd = c.dep; if (rtype === 'steps') segd.fill(0);
        dist.fill(INF); done.fill(0);
        let pending = 0, oc = 0;
        for (const st0 of [2 * s, 2 * s + 1]) { dist[st0] = 0; met[st0] = 0; buckets[0].push(st0); pending++; }
        // 1) jarak sudut terpendek (Dial, bin tulip)
        let cur = 0;
        while (pending > 0) {
          const bk = buckets[cur % B];
          while (bk.length) {
            const u = bk.pop(); pending--;
            if (done[u] || dist[u] !== cur) continue;
            done[u] = 1; order[oc++] = u;
            const mu = met[u] + len[u >> 1] / 2;
            for (let e = oS[u]; e < oS[u + 1]; e++) {
              const v = oT[e];
              const nm = mu + len[v >> 1] / 2;
              const nd = cur + oW[e];
              if (rtype === 'metric' && nm > R) continue;
              if (rtype === 'angular' && nd > rB) continue;
              if (rtype === 'steps' && ((u >> 1) === s ? 0 : segd[u]) >= R) continue;
              if (nd < dist[v]) { dist[v] = nd; met[v] = nm; if (rtype === 'steps') segd[v] = ((u >> 1) === s ? 0 : segd[u]) + 1; buckets[nd % B].push(v); pending++; }
              else if (nd === dist[v] && nm < met[v]) met[v] = nm;
            }
          }
          cur++;
        }
        // 2) agregasi per segmen (arah dengan kedalaman terkecil)
        let td = 0, nc = 0, tl = 0, tw = 0, twd = 0;
        for (let k = 0; k < oc; k++) {
          const u = order[k], sg = u >> 1, other = u ^ 1;
          const dO = done[other] ? dist[other] : INF;
          if (dist[u] < dO || (dist[u] === dO && (u & 1) === 0)) {
            const dm = dist[u] < dO ? dist[u] : dO;
            dmin[sg] = dm; td += dm; nc++; tl += len[sg];
            if (W) { tw += W[sg]; twd += dm * W[sg]; }
          }
        }
        out.td[q][i] = td / conv; out.nc[q][i] = nc; out.tl[q][i] = tl; out.tw[q][i] = tw; out.twd[q][i] = twd / conv;
        if (c.choice) {
          // 3) jumlah lintasan terpendek (sigma) dalam urutan topologis yang benar
          this.topoGroups(c, oc);
          const okEdge = (x, y, w) => done[x] && dist[x] + w === dist[y] && (R === Infinity || rtype !== 'metric' || met[x] + len[x >> 1] / 2 + len[y >> 1] / 2 <= R + 1e-9);
          for (let k = 0; k < oc; k++) {
            const y = order[k];
            if ((y >> 1) === s) { sigma[y] = 1; continue; }
            let sg = 0;
            for (let e = iS[y]; e < iS[y + 1]; e++) { const x = iF[e]; if (okEdge(x, y, iW[e])) sg += sigma[x]; }
            sigma[y] = sg;
          }
          for (let k = 0; k < oc; k++) {
            const u = order[k], t = u >> 1;
            if (dist[u] === dmin[t]) sigT[t] = 0;
          }
          for (let k = 0; k < oc; k++) { const u = order[k], t = u >> 1; if (dist[u] === dmin[t]) sigT[t] += sigma[u]; }
          // 4) akumulasi dependensi (Brandes), pasangan berurutan seperti depthmapX
          const ch = c.ch[q], chw = W ? c.chw[q] : null, ws = W ? W[s] : 0;
          for (let k = 0; k < oc; k++) { delta[order[k]] = 0; deltaW[order[k]] = 0; }
          let rootW = 0;
          for (let k = oc - 1; k >= 0; k--) {
            const y = order[k], t = y >> 1, sy = sigma[y];
            if (sy === 0) continue;
            const share = (t !== s && dist[y] === dmin[t] && sigT[t] > 0) ? sy / sigT[t] : 0;
            const coef = (share + delta[y]) / sy;
            const coefW = W ? (share * W[t] + deltaW[y]) / sy : 0;
            if (coef !== 0 || coefW !== 0) {
              for (let e = iS[y]; e < iS[y + 1]; e++) {
                const x = iF[e];
                if ((x >> 1) === t) continue;
                if (okEdge(x, y, iW[e])) { delta[x] += sigma[x] * coef; if (W) deltaW[x] += sigma[x] * coefW; }
              }
            }
            if (t !== s) {
              ch[t] += delta[y];
              if (W) {
                chw[t] += ws * deltaW[y];
                if (share > 0) { chw[t] += share * ws * W[t] / 2; rootW += share * ws * W[t] / 2; }
              }
            }
          }
          if (W) chw[s] += rootW;
        }
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(s - from + 1); }
    }
    const res = { td: out.td, nc: out.nc, tl: out.tl, tw: out.tw, twd: out.twd };
    const tr = [];
    [].concat(out.td, out.nc, out.tl, out.tw, out.twd).forEach(a => tr.push(a.buffer));
    if (c.choice) {
      res.choice = c.ch.map(a => a.slice()); res.choice.forEach(a => tr.push(a.buffer));
      if (c.chw) { res.choiceW = c.chw.map(a => a.slice()); res.choiceW.forEach(a => tr.push(a.buffer)); }
    }
    res._transfer = tr;
    return res;
  }
};

/* =====================================================================
 * 6) STEP DEPTH SEGMEN (port segmtulipdepth.cpp, segmtopologicalpd.cpp, segmmetricpd.cpp)
 *    d = { N, len, outStart, outTo, outX, parent }, sel = indeks segmen asal
 *    kind = 'angular' | 'topological' | 'metric'
 * ===================================================================== */
function segStepDepthOfficial(d, sel, kind) {
  const N = d.N, oS = d.outStart, oT = d.outTo;
  const ob = new Array(2 * N);
  for (let st = 0; st < 2 * N; st++) { const l = []; for (let e = oS[st]; e < oS[st + 1]; e++) l.push(e); l.sort((x, y) => (oT[x] >> 1) - (oT[y] >> 1)); ob[st] = l; }
  const roots = Array.from(new Set(sel)).sort((a, b) => a - b);
  const out = new Float64Array(N).fill(NaN);
  const len = Float64Array.from(d.len, v => fr(v));
  if (kind === 'angular') {
    const TB = 513, bins = Array.from({ length: TB }, () => []), cov = new Uint8Array(N);
    let open = 0;
    for (const r of roots) { bins[0].push([r, 0]); open++; }
    let depthlevel = 0, cur = 0;
    while (open) {
      while (!bins[cur].length) { depthlevel++; cur++; if (cur === TB) cur = 0; }
      const [ref, dir] = bins[cur].pop(); open--;
      if (cov[ref]) continue;
      cov[ref] = 1;
      out[ref] = depthlevel / ((TB - 1) * 0.5);
      for (const side of [0, 1]) {
        if (side === 0 && dir === -1) continue;
        if (side === 1 && dir === 1) continue;
        for (const e of ob[2 * ref + side]) {
          const v = oT[e], c = v >> 1;
          if (cov[c]) continue;
          const extra = Math.floor(fr(fr(d.outX[e]) * TB) * 0.5);
          bins[(cur + TB + extra) % TB].push([c, (v & 1) === 0 ? 1 : -1]);
          open++;
        }
      }
    }
    return out;
  }
  const metric = kind === 'metric', maxbin = metric ? 512 : 2, axr = d.parent;
  let maxL = 0; for (let i = 0; i < N; i++) if (len[i] > maxL) maxL = len[i];
  maxL = fr(maxL);
  const seen = new Float64Array(N).fill(0xffffffff), dist = new Float64Array(N), done = new Uint8Array(N);
  const lists = Array.from({ length: 512 }, () => []);
  let open = 0;
  for (const r of roots) {
    seen[r] = 0; open++;
    dist[r] = len[r] * 0.5; done[r] = 0;
    if (metric) lists[Math.floor(0.5 + 511 * len[r] / maxL) % 512].push(r); else lists[0].push(r);
    out[r] = 0;
  }
  let segdepth = 0, bin = 0;
  while (open !== 0) {
    while (lists[bin].length === 0) { bin++; segdepth++; if (bin === maxbin) bin = 0; }
    const h = lists[bin].pop(); open--;
    if (done[h]) continue;
    done[h] = 1;
    for (const side of [1, 0]) {
      for (const e of ob[2 * h + side]) {
        const c = oT[e] >> 1;
        if (seen[c] > segdepth) {
          const L = len[c];
          seen[c] = segdepth;
          dist[c] = dist[h] + L; done[c] = 0;
          open++;
          if (metric) {
            lists[(bin + Math.floor(0.5 + fr(fr(511 * L) / maxL))) % 512].push(c);
            out[c] = dist[h] + L * 0.5;
          } else if (axr[h] === axr[c]) { lists[bin].push(c); out[c] = segdepth; }
          else { lists[(bin + 1) % 2].push(c); seen[c] = segdepth + 1; out[c] = segdepth + 1; }
        }
      }
    }
  }
  return out;
}

const Tasks = { vis: VisTask, vga: VgaTask, vpath: VgaPathTask, thru: ThruTask, iso: IsoTask, axial: AxialTask, seg: SegTask };

/* ---------- protokol pesan ---------- */
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
  let ctx = null, task = null, quiet = false;
  self.onmessage = (e) => {
    const m = e.data;   // isi pesan dibongkar di sini, SEBELUM jam dimulai: termasuk waktu kirim, bukan waktu hitung
    try {
      /* calc = lama hitungan murni di worker ini (ms, performance.now()), dipakai pencatat durasi (Trace, app1_core.js).
         quiet = true (mode benchmark): laporan kemajuan dimatikan. Bila tidak, lama mengirim laporan dikurangkan. */
      if (m.cmd === 'init') {
        const t0 = performance.now();
        quiet = !!m.quiet; task = Tasks[m.task]; ctx = task.init(m.data);
        self.postMessage({ cmd: 'ready', job: m.job, calc: performance.now() - t0 });
      } else if (m.cmd === 'run') {
        let rep = 0;
        const progress = quiet ? null : (done) => { const p0 = performance.now(); self.postMessage({ cmd: 'progress', job: m.job, from: m.from, done }); rep += performance.now() - p0; };
        const t0 = performance.now();
        const res = task.run(ctx, m.from, m.to, progress);
        const calc = performance.now() - t0 - rep;
        const tr = res._transfer || []; delete res._transfer;
        self.postMessage({ cmd: 'result', job: m.job, from: m.from, to: m.to, res, calc }, tr);
      }
    } catch (err) {
      self.postMessage({ cmd: 'error', job: m.job, message: String(err && err.stack || err) });
    }
  };
}
if (typeof module !== 'undefined') module.exports = { segStepDepthOfficial, vpCtx, vpSearch, Tasks, integrationHH, dValue, pValue, teklInteg, palmtree, PafRand, popcnt, buildSegGrid, castRay, raySeg, isoRectSpan, isoPoly, isoMeasures, isoPolyMeasures, isoSplitWalls, isoPrep, isoFast, isoFastMeasures, isoAutoMeasures, isoRefMeasures };
