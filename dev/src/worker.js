/* =====================================================================
 * SintaksRuang — mesin analisis (berjalan di Web Worker)
 * VGA (visibility graph), properti isovist, analisis axial, analisis
 * segmen sudut (tulip 1024). Kode ditulis ulang dari nol; rumus mengikuti
 * literatur space syntax (Hillier & Hanson 1984; Turner dkk. 2001;
 * Hillier, Yang & Turner 2012).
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
    const c = { n, W, M, radius: d.radius > 0 ? d.radius : Infinity, local: !!d.local, global: !!d.global };
    c.conn = new Int32Array(n); c.lo = new Int32Array(n); c.hi = new Int32Array(n);
    let spanSum = 0;
    for (let u = 0; u < n; u++) {
      const b = u * W; let cnt = 0, lo = W, hi = -1;
      for (let x = 0; x < W; x++) { const v = M[b + x]; if (v) { cnt += popcnt(v); if (lo === W) lo = x; hi = x; } }
      c.conn[u] = cnt; c.lo[u] = lo; c.hi[u] = hi; if (hi >= lo) spanSum += hi - lo + 1;
    }
    c.avgSpan = Math.max(1, spanSum / Math.max(1, n));
    c.vis = new Uint32Array(W); c.fa = new Uint32Array(W); c.fb = new Uint32Array(W);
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
    const len = to - from, { n, W, M, conn, lo, hi, hist } = c;
    const R = {
      conn: new Float64Array(len), td: new Float64Array(len), nc: new Float64Array(len),
      md: new Float64Array(len), integ: new Float64Array(len), ent: new Float64Array(len),
      control: new Float64Array(len), ctrlab: new Float64Array(len), clust: new Float64Array(len)
    };
    const radius = c.radius;
    const need = c.global ? (c.local ? Math.max(radius, 2) : radius) : 2;
    let lastP = Date.now();
    for (let s = from; s < to; s++) {
      const i = s - from;
      R.conn[i] = conn[s];
      if (c.global || c.local) {
        const maxD = this.bfs(c, s, need);
        if (c.global) {
          let td = 0, nc = 1;
          const lim = Math.min(maxD, radius, hist.length - 1);
          for (let d = 1; d <= lim; d++) { td += d * hist[d]; nc += hist[d]; }
          let ent = 0;
          if (nc > 1) for (let d = 1; d <= lim; d++) { const p = hist[d] / (nc - 1); if (p > 0) ent -= p * Math.log2(p); }
          R.td[i] = td; R.nc[i] = nc; R.md[i] = nc > 1 ? td / (nc - 1) : NaN;
          R.integ[i] = integrationHH(td, nc); R.ent[i] = nc > 1 ? ent : NaN;
        }
        if (c.local) {
          const h1 = hist[1] || 0, h2 = maxD >= 2 ? hist[2] : 0;
          R.ctrlab[i] = (h1 + h2) > 0 ? h1 / (h1 + h2) : NaN;
        }
        for (let d = 0; d <= Math.min(maxD + 1, hist.length - 1); d++) hist[d] = 0;
      }
      if (c.local) {
        const k = conn[s];
        const base = s * W, l0 = lo[s], h0 = hi[s];
        const p = k <= 256 ? 1 : 256 / k;
        const rng = mulberry32((s * 2654435761) ^ 0x9e3779b9);
        let ctl = 0, sum = 0, cnt = 0;
        for (let w = l0; w <= h0; w++) {
          let b = M[base + w];
          while (b) {
            const t = b & -b; const v = (w << 5) + 31 - Math.clz32(t); b ^= t;
            ctl += 1 / conn[v];
            if (k < 2) continue;
            if (p < 1 && rng() >= p) continue;
            const vb = v * W, l = lo[v] > l0 ? lo[v] : l0, h = hi[v] < h0 ? hi[v] : h0;
            let cc = 0;
            for (let x = l; x <= h; x++) { const a = M[base + x] & M[vb + x]; if (a) cc += popcnt(a); }
            sum += cc; cnt++;
          }
        }
        R.control[i] = k > 0 ? ctl : NaN;
        R.clust[i] = (k >= 2 && cnt > 0) ? sum / cnt / (k - 1) : NaN;
      }
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(i + 1); }
    }
    R._transfer = Object.keys(R).filter(k => k[0] !== '_').map(k => R[k].buffer);
    return R;
  }
};

/* =====================================================================
 * 3) PROPERTI ISOVIST per sel (ray casting, 360 sinar default)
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
  if (Math.abs(den) < 1e-15) return Infinity;
  const qx = px - ox, qy = py - oy;
  const t = (qx * ey - qy * ex) / den;
  const u = (qx * dy - qy * dx) / den;
  if (t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) return t;
  return Infinity;
}
const IsoTask = {
  init(d) {
    const pad = Math.max(d.bbox.x1 - d.bbox.x0, d.bbox.y1 - d.bbox.y0) * 0.05 + 1e-6;
    const bb = { x0: d.bbox.x0 - pad, y0: d.bbox.y0 - pad, x1: d.bbox.x1 + pad, y1: d.bbox.y1 + pad };
    const c = { G: buildSegGrid(new Float64Array(d.segs), bb), bb, px: d.px, py: d.py, rays: d.rays || 360 };
    c.cos = new Float64Array(c.rays); c.sin = new Float64Array(c.rays);
    for (let r = 0; r < c.rays; r++) { const a = (r + 0.5) * 2 * Math.PI / c.rays; c.cos[r] = Math.cos(a); c.sin[r] = Math.sin(a); }
    c.hx = new Float64Array(c.rays); c.hy = new Float64Array(c.rays);
    return c;
  },
  run(c, from, to, progress) {
    const len = to - from, R = {
      area: new Float64Array(len), perim: new Float64Array(len), compact: new Float64Array(len),
      maxr: new Float64Array(len), minr: new Float64Array(len), drift: new Float64Array(len), meanr: new Float64Array(len)
    };
    const { G, bb, rays, hx, hy } = c;
    let lastP = Date.now();
    for (let f = from; f < to; f++) {
      const ox = c.px[f], oy = c.py[f];
      let maxr = 0, minr = Infinity, sumr = 0;
      for (let r = 0; r < rays; r++) {
        const dx = c.cos[r], dy = c.sin[r];
        // jarak ke batas kotak
        const tb = Math.min(dx > 0 ? (bb.x1 - ox) / dx : dx < 0 ? (bb.x0 - ox) / dx : Infinity,
          dy > 0 ? (bb.y1 - oy) / dy : dy < 0 ? (bb.y0 - oy) / dy : Infinity);
        const t = castRay(G, ox, oy, dx, dy, tb);
        hx[r] = ox + dx * t; hy[r] = oy + dy * t;
        if (t > maxr) maxr = t; if (t < minr) minr = t; sumr += t;
      }
      let A = 0, P = 0, cx = 0, cy = 0;
      for (let r = 0; r < rays; r++) {
        const r2 = (r + 1) % rays;
        const x1 = hx[r] - ox, y1 = hy[r] - oy, x2 = hx[r2] - ox, y2 = hy[r2] - oy;
        const cr = x1 * y2 - x2 * y1;
        A += cr; cx += (x1 + x2) * cr; cy += (y1 + y2) * cr;
        P += Math.hypot(x2 - x1, y2 - y1);
      }
      A /= 2;
      const i = f - from;
      R.area[i] = Math.abs(A); R.perim[i] = P;
      R.compact[i] = P > 0 ? 4 * Math.PI * Math.abs(A) / (P * P) : NaN;
      R.maxr[i] = maxr; R.minr[i] = minr; R.meanr[i] = sumr / rays;
      if (A !== 0) { cx /= (6 * A); cy /= (6 * A); R.drift[i] = Math.hypot(cx, cy); } else R.drift[i] = 0;
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(i + 1); }
    }
    R._transfer = Object.keys(R).filter(k => k[0] !== '_').map(k => R[k].buffer);
    return R;
  }
};

/* =====================================================================
 * 4) ANALISIS AXIAL: BFS + choice (Brandes), banyak radius
 * ===================================================================== */
const AxialTask = {
  init(d) {
    const N = d.N;
    return {
      N, st: d.adjStart, adj: d.adj, radii: d.radii, choice: !!d.choice,
      depth: new Int32Array(N), order: new Int32Array(N), sigma: new Float64Array(N), delta: new Float64Array(N),
      ch: d.choice ? d.radii.map(() => new Float64Array(N)) : null
    };
  },
  run(c, from, to, progress) {
    const { N, st, adj, radii, depth, order, sigma, delta } = c;
    const len = to - from, nr = radii.length;
    const out = { td: [], nc: [], ent: [] };
    for (let q = 0; q < nr; q++) { out.td.push(new Float64Array(len)); out.nc.push(new Float64Array(len)); out.ent.push(new Float64Array(len)); }
    if (c.choice) for (const a of c.ch) a.fill(0);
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
      for (let d = 0; d <= maxD; d++) hist[d] = 0;
      for (let k = 1; k < tail; k++) hist[depth[order[k]]]++;
      const i = s - from;
      for (let q = 0; q < nr; q++) {
        const r = radii[q] > 0 ? radii[q] : Infinity;
        let td = 0, nc = 1;
        const lim = Math.min(maxD, r);
        for (let d = 1; d <= lim; d++) { td += d * hist[d]; nc += hist[d]; }
        let ent = 0;
        if (nc > 1) for (let d = 1; d <= lim; d++) { const p = hist[d] / (nc - 1); if (p > 0) ent -= p * Math.log2(p); }
        out.td[q][i] = td; out.nc[q][i] = nc; out.ent[q][i] = nc > 1 ? ent : NaN;
        if (c.choice) {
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
      if (progress && Date.now() - lastP > 250) { lastP = Date.now(); progress(i + 1); }
    }
    const res = { td: out.td, nc: out.nc, ent: out.ent };
    const tr = [];
    out.td.concat(out.nc, out.ent).forEach(a => tr.push(a.buffer));
    if (c.choice) { res.choice = c.ch.map(a => a.slice()); res.choice.forEach(a => tr.push(a.buffer)); }
    res._transfer = tr;
    return res;
  }
};

/* =====================================================================
 * 5) ANALISIS SEGMEN SUDUT (tulip 1024 bin; 90 derajat = 512 bin = 1)
 *    State = 2*seg + arah. Dial's algorithm, radius metrik opsional.
 * ===================================================================== */
const SegTask = {
  init(d) {
    const N = d.N, S = 2 * N;
    return {
      N, len: d.len, oS: d.outStart, oT: d.outTo, oW: d.outW, iS: d.inStart, iF: d.inFrom, iW: d.inW,
      radii: d.radii, choice: !!d.choice,
      dist: new Int32Array(S), met: new Float64Array(S), sigma: new Float64Array(S), delta: new Float64Array(S),
      done: new Uint8Array(S), order: new Int32Array(S), dmin: new Int32Array(N), sigT: new Float64Array(N),
      buckets: Array.from({ length: 1025 }, () => []),
      ch: d.choice ? d.radii.map(() => new Float64Array(N)) : null
    };
  },
  run(c, from, to, progress) {
    const { N, len, oS, oT, oW, iS, iF, iW, radii, dist, met, sigma, delta, done, order, dmin, sigT, buckets } = c;
    const B = buckets.length, INF = 0x7fffffff;
    const nr = radii.length, L = to - from;
    const out = { td: [], nc: [], tl: [] };
    for (let q = 0; q < nr; q++) { out.td.push(new Float64Array(L)); out.nc.push(new Float64Array(L)); out.tl.push(new Float64Array(L)); }
    if (c.choice) for (const a of c.ch) a.fill(0);
    let lastP = Date.now();
    for (let s = from; s < to; s++) {
      for (let q = 0; q < nr; q++) {
        const R = radii[q] > 0 ? radii[q] : Infinity;
        dist.fill(INF); done.fill(0); sigma.fill(0);
        let pending = 0, oc = 0;
        for (const st0 of [2 * s, 2 * s + 1]) { dist[st0] = 0; met[st0] = 0; sigma[st0] = 1; buckets[0].push(st0); pending++; }
        let cur = 0;
        while (pending > 0) {
          const bk = buckets[cur % B];
          while (bk.length) {
            const u = bk.pop(); pending--;
            if (done[u] || dist[u] !== cur) continue;
            done[u] = 1; order[oc++] = u;
            const su = u >> 1, mu = met[u] + len[su] / 2;
            for (let e = oS[u]; e < oS[u + 1]; e++) {
              const v = oT[e];
              const nm = mu + len[v >> 1] / 2;
              if (nm > R) continue;
              const nd = cur + oW[e];
              if (nd < dist[v]) {
                dist[v] = nd; met[v] = nm; sigma[v] = sigma[u];
                buckets[nd % B].push(v); pending++;
              } else if (nd === dist[v]) {
                sigma[v] += sigma[u]; if (nm < met[v]) met[v] = nm;
              }
            }
          }
          cur++;
        }
        // agregasi per segmen
        let td = 0, nc = 0, tl = 0;
        for (let k = 0; k < oc; k++) {
          const u = order[k], sg = u >> 1;
          const other = u ^ 1;
          const dO = done[other] ? dist[other] : INF;
          if (dist[u] < dO || (dist[u] === dO && (u & 1) === 0)) {
            // hitung segmen sekali
            const dm = Math.min(dist[u], dO);
            dmin[sg] = dm;
            sigT[sg] = (dist[u] === dm ? sigma[u] : 0) + (dO === dm ? sigma[other] : 0);
            td += dm; nc++; tl += len[sg];
          }
        }
        const i = s - from;
        out.td[q][i] = td / 512; out.nc[q][i] = nc; out.tl[q][i] = tl;
        if (c.choice) {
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
                if (!done[x]) continue;
                if (dist[x] + iW[e] === dist[y]) delta[x] += sigma[x] * coef;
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
if (typeof module !== 'undefined') module.exports = { Tasks, integrationHH, dValue, popcnt, buildSegGrid, castRay };
