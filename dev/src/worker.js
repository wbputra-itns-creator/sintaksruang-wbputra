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
      for (let k = 0; k < m; k++) {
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
    return { rows: out, _transfer: [out.buffer] };
  }
};

/* ---------- ukuran rumus ---------- */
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
    return c;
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
          ctl += 1 / conn[v];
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
        R.clust[i] = clus / (k * (k - 1)); R.control[i] = ctl; R.ctrlab[i] = tot > 0 ? k / tot : NaN;
      }
      if (c.global) {
        const maxD = this.bfs(c, s, radius);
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
    a = Math.max(0, a); c = Math.max(0, c); b = Math.min(gw - 1, b); d = Math.min(gh - 1, d);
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
  let best = tMax;
  let i = Math.floor((ox - G.x0) / cs), j = Math.floor((oy - G.y0) / cs);
  if (i < 0 || j < 0 || i >= gw || j >= gh) {
    // titik di luar grid: uji semua (jarang)
    for (let k = 0; k < G.m; k++) { const t = raySeg(segs, k, ox, oy, dx, dy); if (t < best) best = t; }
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
      if (t < best) best = t;
    }
    const tExit = Math.min(tX, tY);
    if (best <= tExit) break;
    if (tX < tY) { i += stepI; tX += dtX; } else { j += stepJ; tY += dtY; }
    if (i < 0 || j < 0 || i >= gw || j >= gh) break;
  }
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
function isoMeasures(G, A, ox, oy, xs, ys, ds) {
  let m = 0, last = -Infinity;
  for (let q = 0; q < A.length; q++) {
    const a = A[q]; if (a - last < 1e-10) continue; last = a;
    const dx = Math.cos(a), dy = Math.sin(a);
    const t = castRay(G, ox, oy, dx, dy, Infinity);
    if (t === Infinity) continue;
    xs[m] = ox + dx * t; ys[m] = oy + dy * t; ds[m] = a; m++;
  }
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
    if (da < 1e-5 && el > 1e-9 * (r1 + r2 + 1)) occ += el;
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
const IsoTask = {
  init(d) {
    const b = d.bbox, pad = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1e-3 + 1e-6;
    const bb = { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
    const walls = d.segs, m = walls.length >> 2;
    const all = new Float64Array(walls.length + 16);
    all.set(walls);
    all.set([bb.x0, bb.y0, bb.x1, bb.y0, bb.x1, bb.y0, bb.x1, bb.y1, bb.x1, bb.y1, bb.x0, bb.y1, bb.x0, bb.y1, bb.x0, bb.y0], walls.length);
    const nEnd = 2 * (m + 4);
    const c = { G: buildSegGrid(all, bb, 2), all, nEnd, px: d.px, py: d.py, eps: 1e-6 };
    c.angs = new Float64Array(3 * nEnd);
    c.xs = new Float64Array(3 * nEnd); c.ys = new Float64Array(3 * nEnd); c.ds = new Float64Array(3 * nEnd);
    return c;
  },
  run(c, from, to, progress) {
    const len = to - from, keys = ['area', 'perim', 'compact', 'maxr', 'minr', 'occ', 'drift', 'driftAng'];
    const R = {}; keys.forEach(k => R[k] = new Float64Array(len));
    let lastP = Date.now();
    for (let f = from; f < to; f++) {
      const ox = c.px[f], oy = c.py[f];
      const A = isoPoly(c.G, c.angs, ox, oy, c.all, c.nEnd, c.eps);
      const r = isoMeasures(c.G, A, ox, oy, c.xs, c.ys, c.ds);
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
 * 5) ANALISIS SEGMEN SUDUT (tulip 1024 seperti depthmapX: 90 derajat = 256 bin = 1)
 *    State = 2*seg + arah. Dial's algorithm, radius metrik opsional.
 * ===================================================================== */
const SegTask = {
  init(d) {
    const N = d.N, S = 2 * N;
    return {
      N, len: d.len, oS: d.outStart, oT: d.outTo, oW: d.outW, iS: d.inStart, iF: d.inFrom, iW: d.inW,
      radii: d.radii, choice: !!d.choice,
      dist: new Int32Array(S), met: new Float64Array(S), sigma: new Float64Array(S), delta: new Float64Array(S),
      done: new Uint8Array(S), order: new Int32Array(S), tmp: new Int32Array(S), indeg: new Int32Array(S), stamp: new Int32Array(S), stampN: 0,
      dmin: new Int32Array(N), sigT: new Float64Array(N),
      buckets: Array.from({ length: 1025 }, () => []),
      ch: d.choice ? d.radii.map(() => new Float64Array(N)) : null,
      mode: d.choiceMode || 'official', rtype: d.radiusType || 'metric',
      unc: new Uint8Array(S), dep: new Int32Array(S), pRef: new Int32Array(S), pDir: new Int8Array(S), leaf: new Uint8Array(S), cc: new Uint8Array(S), chs: new Float64Array(S),
      obins: Array.from({ length: 513 }, () => []),
      ob: Array.from({ length: S }, (_, st) => { const l = []; for (let e = d.outStart[st]; e < d.outStart[st + 1]; e++) l.push(e); return l.sort((x, y) => (d.outTo[x] >> 1) - (d.outTo[y] >> 1)); })
    };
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
  /* port algoritma tulip depthmapX (segmtulip.cpp): satu pohon jalur terpendek per akar,
     tie-break: bin sudut, lalu jarak metrik terpendek (LIFO). Choice dihitung dari daun. */
  officialRoot(c, s, R, rtype) {
    const { N, len, oS, oT, oW, ob } = c;
    const TB = 513, unc = c.unc, dep = c.dep, pRef = c.pRef, pDir = c.pDir, leaf = c.leaf, cc = c.cc, chs = c.chs;
    unc.fill(1); dep.fill(0); pRef.fill(-1); leaf.fill(1); cc.fill(0);
    const bins = c.obins; for (const b of bins) b.length = 0;
    const rBins = rtype === 'angular' && isFinite(R) ? Math.floor(R * TB * 0.5) : R;
    const ins = (arr, sd) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (sd.m > arr[mid].m) hi = mid; else lo = mid + 1; } arr.splice(lo, 0, sd); };
    bins[0].push({ ref: s, dir: 0, pref: -1, pdir: 0, sd: 0, m: Math.fround(0.5 * len[s]) });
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
          ins(bins[(cur + TB + extra) % TB], { ref: cref, dir: cdir, pref: ref, pdir: side === 0 ? 1 : -1, sd: ld.sd + 1, m: Math.fround(ld.m + sl) });
          open++;
        }
      }
    }
    let nc = 0, td = 0;
    for (let j = 0; j < N; j++) {
      const m0 = !unc[2 * j], m1 = !unc[2 * j + 1];
      if (!(m0 || m1)) continue;
      const dir = (m0 && m1) ? (dep[2 * j] < dep[2 * j + 1] ? 0 : 1) : (m0 ? 0 : 1);
      nc++; td += dep[2 * j + dir];
      if (c.choice && leaf[2 * j + dir] && j !== s) {
        let hr = j, hd = dir === 0 ? 1 : -1, count = 0;
        while (hr !== s && hr !== -1) {
          const k = 2 * hr + (hd === 1 ? 0 : 1);
          chs[k] += count;
          if (!cc[k]) { count++; cc[k] = 1; }
          const nr = pRef[k]; hd = pDir[k]; hr = nr;
        }
      }
    }
    return { nc, td };
  },
  run(c, from, to, progress) {
    const { N, len, oS, oT, oW, iS, iF, iW, radii, dist, met, sigma, delta, done, order, dmin, sigT, buckets } = c;
    const B = buckets.length, INF = 0x7fffffff;
    const nr = radii.length, L = to - from;
    const out = { td: [], nc: [], tl: [] };
    for (let q = 0; q < nr; q++) { out.td.push(new Float64Array(L)); out.nc.push(new Float64Array(L)); out.tl.push(new Float64Array(L)); }
    if (c.choice) for (const a of c.ch) a.fill(0);
    let lastP = Date.now();
    const rtype = c.rtype;
    for (let s = from; s < to; s++) {
      for (let q = 0; q < nr; q++) {
        const R = radii[q] > 0 ? radii[q] : Infinity;
        if (c.mode === 'official') {
          if (c.choice) c.chs.fill(0);
          const r = this.officialRoot(c, s, R, rtype);
          const i = s - from;
          out.td[q][i] = r.td / 256; out.nc[q][i] = r.nc;
          if (c.choice) { const ch = c.ch[q], chs = c.chs; for (let j = 0; j < N; j++) ch[j] += chs[2 * j] + chs[2 * j + 1]; }
          continue;
        }
        const rB = rtype === 'angular' && isFinite(R) ? Math.floor(R * 513 * 0.5) : Infinity;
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
        let td = 0, nc = 0, tl = 0;
        for (let k = 0; k < oc; k++) {
          const u = order[k], sg = u >> 1, other = u ^ 1;
          const dO = done[other] ? dist[other] : INF;
          if (dist[u] < dO || (dist[u] === dO && (u & 1) === 0)) {
            const dm = dist[u] < dO ? dist[u] : dO;
            dmin[sg] = dm; td += dm; nc++; tl += len[sg];
          }
        }
        const i = s - from;
        out.td[q][i] = td / 256; out.nc[q][i] = nc; out.tl[q][i] = tl;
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
          const ch = c.ch[q];
          for (let k = 0; k < oc; k++) delta[order[k]] = 0;
          for (let k = oc - 1; k >= 0; k--) {
            const y = order[k], t = y >> 1, sy = sigma[y];
            if (sy === 0) continue;
            const share = (t !== s && dist[y] === dmin[t] && sigT[t] > 0) ? sy / sigT[t] : 0;
            const coef = (share + delta[y]) / sy;
            if (coef !== 0) {
              for (let e = iS[y]; e < iS[y + 1]; e++) {
                const x = iF[e];
                if ((x >> 1) === t) continue;
                if (okEdge(x, y, iW[e])) delta[x] += sigma[x] * coef;
              }
            }
            if (t !== s) ch[t] += delta[y];
          }
        }
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(s - from + 1); }
    }
    const res = { td: out.td, nc: out.nc, tl: out.tl };
    const tr = [];
    out.td.concat(out.nc, out.tl).forEach(a => tr.push(a.buffer));
    if (c.choice) { res.choice = c.ch.map(a => a.slice()); res.choice.forEach(a => tr.push(a.buffer)); }
    res._transfer = tr;
    return res;
  }
};

const Tasks = { vis: VisTask, vga: VgaTask, iso: IsoTask, axial: AxialTask, seg: SegTask };

/* ---------- protokol pesan ---------- */
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
  let ctx = null, task = null;
  self.onmessage = (e) => {
    const m = e.data;
    try {
      if (m.cmd === 'init') {
        task = Tasks[m.task]; ctx = task.init(m.data);
        self.postMessage({ cmd: 'ready', job: m.job });
      } else if (m.cmd === 'run') {
        const res = task.run(ctx, m.from, m.to, (done) => self.postMessage({ cmd: 'progress', job: m.job, from: m.from, done }));
        const tr = res._transfer || []; delete res._transfer;
        self.postMessage({ cmd: 'result', job: m.job, from: m.from, to: m.to, res }, tr);
      }
    } catch (err) {
      self.postMessage({ cmd: 'error', job: m.job, message: String(err && err.stack || err) });
    }
  };
}
if (typeof module !== 'undefined') module.exports = { Tasks, integrationHH, dValue, pValue, teklInteg, palmtree, PafRand, popcnt, buildSegGrid, castRay };
