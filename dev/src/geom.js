/* SintaksRuang — geometri. Aturan isi ruang & kuantisasi sudut segmen
 * diterjemahkan dari depthmapX/salalib (GPL-3.0, © UCL, A. Turner, T. Varoudis,
 * P. Koutsolampros). Dirilis di bawah GPL-3.0 — lihat file LICENSE. */
/* =====================================================================
 * SintaksRuang — geometri, impor/ekspor, warna
 * ===================================================================== */
'use strict';

const Geo = {};

/* ---------- bounding box ---------- */
Geo.bboxOf = function (segArrays) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of segArrays) {
    for (let k = 0; k < s.length; k += 4) {
      const a = s[k], b = s[k + 1], c = s[k + 2], d = s[k + 3];
      if (a < x0) x0 = a; if (c < x0) x0 = c; if (a > x1) x1 = a; if (c > x1) x1 = c;
      if (b < y0) y0 = b; if (d < y0) y0 = d; if (b > y1) y1 = b; if (d > y1) y1 = d;
    }
  }
  if (x0 === Infinity) return null;
  return { x0, y0, x1, y1 };
};

/* ---------- gabung ruas segaris yang bersambung (mempercepat VGA) ---------- */
Geo.mergeCollinear = function (segs, tol) {
  const m = segs.length >> 2;
  const groups = new Map();
  const out = [];
  for (let k = 0; k < m; k++) {
    let x1 = segs[4 * k], y1 = segs[4 * k + 1], x2 = segs[4 * k + 2], y2 = segs[4 * k + 3];
    const L = Math.hypot(x2 - x1, y2 - y1);
    if (L <= tol) continue;
    let ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    if (uy < 0 || (uy === 0 && ux < 0)) { ux = -ux; uy = -uy; }
    const ang = Math.round(Math.atan2(uy, ux) * 1e6);
    const nx = -uy, ny = ux;
    const off = nx * x1 + ny * y1;
    const key = ang + ':' + Math.round(off / tol);
    let g = groups.get(key);
    if (!g) { g = { ux, uy, nx, ny, off, iv: [] }; groups.set(key, g); }
    const t1 = ux * x1 + uy * y1, t2 = ux * x2 + uy * y2;
    g.iv.push([Math.min(t1, t2), Math.max(t1, t2), k]);
  }
  for (const g of groups.values()) {
    g.iv.sort((a, b) => a[0] - b[0]);
    let cur = null;
    const flush = () => {
      if (!cur) return;
      if (cur.ks.length === 1) { const k = cur.ks[0]; out.push(segs[4 * k], segs[4 * k + 1], segs[4 * k + 2], segs[4 * k + 3]); }
      else out.push(g.nx * g.off + g.ux * cur.a, g.ny * g.off + g.uy * cur.a, g.nx * g.off + g.ux * cur.b, g.ny * g.off + g.uy * cur.b);
    };
    for (const [a, b, k] of g.iv) {
      if (cur && a <= cur.b + tol) { if (b > cur.b) cur.b = b; cur.ks.push(k); }
      else { flush(); cur = { a, b, ks: [k] }; }
    }
    flush();
  }
  return new Float64Array(out);
};

/* ---------- grid VGA ---------- */
Geo.makeGrid = function (bbox, s) {
  const x0 = Math.floor(bbox.x0 / s) * s - s / 2 - s;
  const y0 = Math.floor(bbox.y0 / s) * s - s / 2 - s;
  const w = Math.ceil((bbox.x1 - x0) / s) + 1;
  const h = Math.ceil((bbox.y1 - y0) / s) + 1;
  return { x0, y0, s, w, h };
};
Geo.blockCells = function (g, segs) {
  // sel yang disentuh dinding (untuk tampilan) + daftar dinding per sel (untuk aturan isian ala depthmapX)
  const { x0, y0, s, w, h } = g;
  const blocked = new Uint8Array(w * h);
  const e = 1e-7;
  const touch = (cb) => {
    for (let k = 0; k < segs.length; k += 4) {
      const ax = segs[k], ay = segs[k + 1], bx = segs[k + 2], by = segs[k + 3];
      let j0 = Math.floor((Math.min(ay, by) - y0) / s - e), j1 = Math.floor((Math.max(ay, by) - y0) / s + e);
      j0 = Math.max(0, j0); j1 = Math.min(h - 1, j1);
      for (let j = j0; j <= j1; j++) {
        const yb0 = y0 + j * s - e * s, yb1 = y0 + (j + 1) * s + e * s;
        let xa, xb;
        if (Math.abs(by - ay) < 1e-12) { xa = Math.min(ax, bx); xb = Math.max(ax, bx); }
        else {
          let t0 = (yb0 - ay) / (by - ay), t1 = (yb1 - ay) / (by - ay);
          if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
          t0 = Math.max(0, t0); t1 = Math.min(1, t1);
          if (t0 > t1) continue;
          const p = ax + (bx - ax) * t0, q = ax + (bx - ax) * t1;
          xa = Math.min(p, q); xb = Math.max(p, q);
        }
        let i0 = Math.floor((xa - x0) / s - e), i1 = Math.floor((xb - x0) / s + e);
        i0 = Math.max(0, i0); i1 = Math.min(w - 1, i1);
        for (let i = i0; i <= i1; i++) cb(j * w + i, k >> 2);
      }
    }
  };
  const cnt = new Int32Array(w * h + 1);
  touch((c) => { blocked[c] = 1; cnt[c + 1]++; });
  for (let c = 0; c < w * h; c++) cnt[c + 1] += cnt[c];
  const items = new Int32Array(cnt[w * h]), fp = cnt.slice(0, w * h);
  touch((c, k) => { items[fp[c]++] = k; });
  blocked.lines = { start: cnt, items, segs };
  return blocked;
};
/* ruas tertutup p1-p2 menyentuh/memotong dinding k (toleransi kecil) */
function segTouch(segs, k, x1, y1, x2, y2, eps) {
  const ax = segs[4 * k], ay = segs[4 * k + 1], bx = segs[4 * k + 2], by = segs[4 * k + 3];
  const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = o(ax, ay, bx, by, x1, y1), d2 = o(ax, ay, bx, by, x2, y2), d3 = o(x1, y1, x2, y2, ax, ay), d4 = o(x1, y1, x2, y2, bx, by);
  const la = Math.hypot(bx - ax, by - ay), lb = Math.hypot(x2 - x1, y2 - y1);
  const sg = (v, L) => (v > eps * L ? 1 : v < -eps * L ? -1 : 0);
  const s1 = sg(d1, la), s2 = sg(d2, la), s3 = sg(d3, lb), s4 = sg(d4, lb);
  if (s1 * s2 < 0 && s3 * s4 < 0) return true;
  const on = (px, py, qx, qy, rx, ry) => Math.min(px, qx) - eps <= rx && rx <= Math.max(px, qx) + eps && Math.min(py, qy) - eps <= ry && ry <= Math.max(py, qy) + eps;
  if (s1 === 0 && on(ax, ay, bx, by, x1, y1)) return true;
  if (s2 === 0 && on(ax, ay, bx, by, x2, y2)) return true;
  if (s3 === 0 && on(x1, y1, x2, y2, ax, ay)) return true;
  if (s4 === 0 && on(x1, y1, x2, y2, bx, by)) return true;
  return false;
}
Geo.segTouch = segTouch;
/* isian (flood fill) 8-arah seperti depthmapX: pindah ke sel tetangga diizinkan bila
   garis pusat-ke-pusat tidak menyentuh dinding yang melewati salah satu sel */
Geo.floodFill = function (g, blocked, filled, si, sj) {
  const { w, h, x0, y0, s } = g;
  if (si < 0 || sj < 0 || si >= w || sj >= h) return 0;
  const start = sj * w + si;
  if (filled[start]) return 0;
  const L = blocked.lines, eps = s * 1e-9;
  const cx = (c) => x0 + ((c % w) + 0.5) * s, cy = (c) => y0 + (((c / w) | 0) + 0.5) * s;
  const crosses = (a, b) => {
    if (!L) return !!(blocked[a] || blocked[b]);
    const x1 = cx(a), y1 = cy(a), x2 = cx(b), y2 = cy(b);
    for (const c of [a, b]) for (let p = L.start[c]; p < L.start[c + 1]; p++) if (segTouch(L.segs, L.items[p], x1, y1, x2, y2, eps)) return true;
    return false;
  };
  const q = new Int32Array(w * h);
  let head = 0, tail = 0, added = 0;
  q[tail++] = start; filled[start] = 1; added++;
  while (head < tail) {
    const c = q[head++], i = c % w, j = (c / w) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const nc = nj * w + ni;
      if (filled[nc]) continue;
      if ((blocked[nc] || blocked[c]) && crosses(c, nc)) continue;
      filled[nc] = 1; q[tail++] = nc; added++;
    }
  }
  return added;
};

/* ---------- jarak & perpotongan ruas ---------- */
function ptSegDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return [Math.hypot(px - ax - t * dx, py - ay - t * dy), t];
}
Geo.ptSegDist = ptSegDist;
/* kembalikan [ti, tj] jika dua ruas berpotongan / berjarak <= tol, atau null */
Geo.segMeet = function (a, b, tol) {
  const [ax, ay, bx, by] = a, [cx, cy, dx, dy] = b;
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  const qx = cx - ax, qy = cy - ay;
  const La = Math.hypot(rx, ry), Lb = Math.hypot(sx, sy);
  const eps = 1e-9;
  if (Math.abs(den) > 1e-12 * La * Lb) {
    const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
    if (t >= -eps && t <= 1 + eps && u >= -eps && u <= 1 + eps) return [Math.max(0, Math.min(1, t)), Math.max(0, Math.min(1, u))];
  }
  // tidak berpotongan tegas: cek jarak minimum (ujung ke ruas) terhadap toleransi
  const cand = [];
  let r = ptSegDist(ax, ay, cx, cy, dx, dy); cand.push([r[0], 0, r[1]]);
  r = ptSegDist(bx, by, cx, cy, dx, dy); cand.push([r[0], 1, r[1]]);
  r = ptSegDist(cx, cy, ax, ay, bx, by); cand.push([r[0], r[1], 0]);
  r = ptSegDist(dx, dy, ax, ay, bx, by); cand.push([r[0], r[1], 1]);
  cand.sort((p, q) => p[0] - q[0]);
  const lim = Math.max(tol, 1e-9 * Math.max(La, Lb, 1));
  if (cand[0][0] <= lim) return [cand[0][1], cand[0][2]];
  return null;
};

/* pasangan ruas yang bertemu (sweep pada sumbu x) */
Geo.meetingPairs = function (lines, tol, cb) {
  const L = lines.length >> 2;
  const idx = Array.from({ length: L }, (_, i) => i);
  const mnx = new Float64Array(L), mxx = new Float64Array(L), mny = new Float64Array(L), mxy = new Float64Array(L);
  for (let i = 0; i < L; i++) {
    const a = lines[4 * i], b = lines[4 * i + 1], c = lines[4 * i + 2], d = lines[4 * i + 3];
    mnx[i] = Math.min(a, c) - tol; mxx[i] = Math.max(a, c) + tol; mny[i] = Math.min(b, d) - tol; mxy[i] = Math.max(b, d) + tol;
  }
  idx.sort((p, q) => mnx[p] - mnx[q]);
  const seg = (i) => [lines[4 * i], lines[4 * i + 1], lines[4 * i + 2], lines[4 * i + 3]];
  for (let a = 0; a < L; a++) {
    const i = idx[a];
    for (let b = a + 1; b < L; b++) {
      const j = idx[b];
      if (mnx[j] > mxx[i]) break;
      if (mny[j] > mxy[i] || mxy[j] < mny[i]) continue;
      const r = Geo.segMeet(seg(i), seg(j), tol);
      if (r) cb(i, j, r[0], r[1]);
    }
  }
};

/* kunci pasangan garis tak berurutan */
Geo.pairKey = (i, j) => i < j ? i + ',' + j : j + ',' + i;
/* graf axial (CSR). opt.unlinks: Set kunci pasangan yang diputus; opt.links: [[i,j],...] sambungan manual */
Geo.axialGraph = function (lines, tol, opt) {
  const L = lines.length >> 2;
  const un = opt && opt.unlinks, lk = opt && opt.links;
  const nb = Array.from({ length: L }, () => []);
  Geo.meetingPairs(lines, tol, (i, j) => { if (un && un.has(Geo.pairKey(i, j))) return; nb[i].push(j); nb[j].push(i); });
  if (lk) for (const [i, j] of lk) if (i !== j && i < L && j < L && !nb[i].includes(j)) { nb[i].push(j); nb[j].push(i); }
  const st = new Int32Array(L + 1);
  for (let i = 0; i < L; i++) st[i + 1] = st[i] + nb[i].length;
  const adj = new Int32Array(st[L]);
  for (let i = 0; i < L; i++) adj.set(nb[i], st[i]);
  return { st, adj };
};

/* ---------- peta segmen dari garis (axial atau as jalan) ---------- */
Geo.buildSegmentMap = function (lines, opt) {
  const tol = opt.tol || 0, stub = opt.stubPct || 0, split = opt.split !== false, un = opt.unlinks || null;
  const L = lines.length >> 2;
  const params = Array.from({ length: L }, () => []);
  if (split) Geo.meetingPairs(lines, tol, (i, j, ti, tj) => { if (un && un.has(Geo.pairKey(i, j))) return; params[i].push(ti); params[j].push(tj); });
  const segs = [], parent = [];
  let diag = 0;
  { const bb = Geo.bboxOf([lines]); if (bb) diag = Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0); }
  const jt = Math.max(tol, 1e-7 * (diag || 1));
  for (let i = 0; i < L; i++) {
    const ax = lines[4 * i], ay = lines[4 * i + 1], bx = lines[4 * i + 2], by = lines[4 * i + 3];
    const len = Math.hypot(bx - ax, by - ay);
    if (len <= jt) continue;
    const tp = params[i].slice().sort((a, b) => a - b);
    const ts = [0];
    for (const t of tp) if ((t - ts[ts.length - 1]) * len > jt) ts.push(t);
    if ((1 - ts[ts.length - 1]) * len > jt) ts.push(1); else ts[ts.length - 1] = 1;
    const hasStart = tp.length && tp[0] * len <= jt;
    const hasEnd = tp.length && (1 - tp[tp.length - 1]) * len <= jt;
    const n = ts.length - 1;
    for (let k = 0; k < n; k++) {
      const pl = (ts[k + 1] - ts[k]) * len;
      if (split && stub > 0 && n > 1) {
        if (k === 0 && !hasStart && pl < stub * len) continue;
        if (k === n - 1 && !hasEnd && pl < stub * len) continue;
      }
      segs.push(ax + (bx - ax) * ts[k], ay + (by - ay) * ts[k], ax + (bx - ax) * ts[k + 1], ay + (by - ay) * ts[k + 1]);
      parent.push(i);
    }
  }
  return Geo.segmentGraph(new Float64Array(segs), Int32Array.from(parent), jt, un);
};
/* sambungan di titik ujung yang berimpit (toleransi jt) */
Geo.segmentGraph = function (segs, parent, jt, unlinks) {
  const N = segs.length >> 2;
  const cell = jt * 4;
  const hash = new Map();
  const nodes = []; // {x,y,ends:[]}
  const findNode = (x, y) => {
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const arr = hash.get((gx + dx) + ',' + (gy + dy));
      if (!arr) continue;
      for (const id of arr) { const nd = nodes[id]; if (Math.abs(nd.x - x) <= jt && Math.abs(nd.y - y) <= jt) return id; }
    }
    const id = nodes.length; nodes.push({ x, y, ends: [] });
    const key = gx + ',' + gy; if (!hash.has(key)) hash.set(key, []); hash.get(key).push(id);
    return id;
  };
  const endNode = new Int32Array(2 * N);
  const len = new Float64Array(N);
  for (let s = 0; s < N; s++) {
    len[s] = Math.hypot(segs[4 * s + 2] - segs[4 * s], segs[4 * s + 3] - segs[4 * s + 1]);
    for (let e = 0; e < 2; e++) {
      const id = findNode(segs[4 * s + 2 * e], segs[4 * s + 2 * e + 1]);
      endNode[2 * s + e] = id; nodes[id].ends.push(2 * s + e);
    }
  }
  // edge: state (a, keluar di ujung ea) -> state (b, masuk di ujung eb)
  const edges = [], edgeX = []; // [from, to, bins], sudut/90°
  const conn = new Int32Array(N);
  const nbSets = Array.from({ length: N }, () => new Set());
  for (const nd of nodes) {
    const E = nd.ends;
    for (let p = 0; p < E.length; p++) for (let q = 0; q < E.length; q++) {
      if (p === q) continue;
      const a = E[p] >> 1, ea = E[p] & 1, b = E[q] >> 1, eb = E[q] & 1;
      if (a === b) continue;
      if (unlinks && parent[a] !== parent[b] && unlinks.has(Geo.pairKey(parent[a], parent[b]))) continue;
      // arah keluar dari a melalui ujung ea
      let ux = segs[4 * a + 2] - segs[4 * a], uy = segs[4 * a + 3] - segs[4 * a + 1];
      if (ea === 0) { ux = -ux; uy = -uy; }
      let vx = segs[4 * b + 2] - segs[4 * b], vy = segs[4 * b + 3] - segs[4 * b + 1];
      if (eb === 1) { vx = -vx; vy = -vy; }
      const la = Math.hypot(ux, uy), lb = Math.hypot(vx, vy);
      let cs = (ux * vx + uy * vy) / (la * lb); cs = Math.max(-1, Math.min(1, cs));
      // sama dengan depthmapX (tulip 1024, setengah lingkaran 513 bin): x = sudut/90°, bin = floor(x * 256.5)
      const xw = Math.fround(2 * Math.acos(cs) / Math.PI);
      const bins = Math.floor(xw * 256.5);
      const from = 2 * a + (ea === 1 ? 0 : 1), to = 2 * b + (eb === 0 ? 0 : 1);
      edges.push(from, to, bins); edgeX.push(xw);
      nbSets[a].add(b);
    }
  }
  for (let s = 0; s < N; s++) conn[s] = nbSets[s].size;
  const S = 2 * N, Ecount = edges.length / 3;
  const outStart = new Int32Array(S + 1), inStart = new Int32Array(S + 1);
  for (let e = 0; e < Ecount; e++) { outStart[edges[3 * e] + 1]++; inStart[edges[3 * e + 1] + 1]++; }
  for (let i = 0; i < S; i++) { outStart[i + 1] += outStart[i]; inStart[i + 1] += inStart[i]; }
  const outTo = new Int32Array(Ecount), outW = new Int32Array(Ecount), outX = new Float64Array(Ecount), inFrom = new Int32Array(Ecount), inW = new Int32Array(Ecount), inX = new Float64Array(Ecount);
  const po = outStart.slice(0, S), pi = inStart.slice(0, S);
  for (let e = 0; e < Ecount; e++) {
    const f = edges[3 * e], t = edges[3 * e + 1], w = edges[3 * e + 2];
    outTo[po[f]] = t; outX[po[f]] = edgeX[e]; outW[po[f]++] = w;
    inFrom[pi[t]] = f; inX[pi[t]] = edgeX[e]; inW[pi[t]++] = w;
  }
  return { segs, parent, N, len, conn, outStart, outTo, outW, outX, inStart, inFrom, inW, inX };
};

/* ---------- isovist eksak dari satu titik ---------- */
Geo.isovist = function (px, py, segs, bbox) {
  const pad = Math.max(bbox.x1 - bbox.x0, bbox.y1 - bbox.y0) * 0.5 + 1;
  const bx0 = Math.min(bbox.x0, px) - pad, by0 = Math.min(bbox.y0, py) - pad, bx1 = Math.max(bbox.x1, px) + pad, by1 = Math.max(bbox.y1, py) + pad;
  const all = new Float64Array(segs.length + 16);
  all.set(segs);
  all.set([bx0, by0, bx1, by0, bx1, by0, bx1, by1, bx1, by1, bx0, by1, bx0, by1, bx0, by0], segs.length);
  const bb = { x0: bx0, y0: by0, x1: bx1, y1: by1 };
  const G = buildSegGrid(all, bb, 2);
  const angs = [];
  const m = all.length >> 2;
  const d = 1e-6;
  for (let k = 0; k < m; k++) for (let e = 0; e < 2; e++) {
    const a = Math.atan2(all[4 * k + 2 * e + 1] - py, all[4 * k + 2 * e] - px);
    angs.push(a - d, a, a + d);
  }
  angs.sort((a, b) => a - b);
  const pts = [];
  let last = -Infinity;
  for (const a of angs) {
    if (a - last < 1e-9) continue; last = a;
    const dx = Math.cos(a), dy = Math.sin(a);
    const t = castRay(G, px, py, dx, dy, Infinity);
    if (t === Infinity) continue;
    pts.push([px + dx * t, py + dy * t, a, t]);
  }
  // statistik
  let A = 0, P = 0, occ = 0, cx = 0, cy = 0, maxr = 0, minr = Infinity, nOcc = 0;
  const n = pts.length;
  const tolR = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) * 1e-6;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const x1 = p[0] - px, y1 = p[1] - py, x2 = q[0] - px, y2 = q[1] - py;
    const cr = x1 * y2 - x2 * y1;
    A += cr; cx += (x1 + x2) * cr; cy += (y1 + y2) * cr;
    const el = Math.hypot(x2 - x1, y2 - y1);
    P += el;
    let da = q[2] - p[2]; if (da < 0) da += 2 * Math.PI;
    if (da < 3e-6 && Math.abs(q[3] - p[3]) > tolR) { occ += el; nOcc++; }
    if (p[3] > maxr) maxr = p[3]; if (p[3] < minr) minr = p[3];
  }
  A /= 2;
  const area = Math.abs(A);
  return {
    pts, area, perimeter: P, compactness: P > 0 ? 4 * Math.PI * area / (P * P) : 0,
    occlusivity: occ, occludingEdges: nOcc, maxRadial: maxr, minRadial: minr,
    drift: A !== 0 ? Math.hypot(cx / (6 * A), cy / (6 * A)) : 0,
    centroid: A !== 0 ? [px + cx / (6 * A), py + cy / (6 * A)] : [px, py]
  };
};

/* =====================================================================
 * IMPOR DXF (ASCII) — LINE, LWPOLYLINE, POLYLINE, ARC, CIRCLE, ELLIPSE,
 * SPLINE (perkiraan), INSERT/BLOCK (bersarang).
 * ===================================================================== */
Geo.parseDXF = function (text) {
  const raw = text.split(/\r\n|\r|\n/);
  const P = []; // pasangan [kode, nilai]
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const c = parseInt(raw[i].trim(), 10);
    if (isNaN(c)) { i -= 1; continue; }
    P.push([c, raw[i + 1].trim()]);
  }
  const res = { layers: new Map(), units: 0, warnings: [], counts: {} };
  const layerColor = new Map();
  const blocks = new Map();
  // pecah entitas
  function readEntities(i, endMarks) {
    const ents = [];
    while (i < P.length) {
      const [c, v] = P[i];
      if (c === 0 && endMarks.includes(v)) break;
      if (c === 0) {
        const ent = { type: v, g: [] };
        i++;
        while (i < P.length && P[i][0] !== 0) { ent.g.push(P[i]); i++; }
        ents.push(ent);
        continue;
      }
      i++;
    }
    return [ents, i];
  }
  let i = 0;
  while (i < P.length) {
    if (P[i][0] === 0 && P[i][1] === 'SECTION' && P[i + 1] && P[i + 1][0] === 2) {
      const name = P[i + 1][1];
      i += 2;
      if (name === 'HEADER') {
        while (i < P.length && !(P[i][0] === 0 && P[i][1] === 'ENDSEC')) {
          if (P[i][0] === 9 && P[i][1] === '$INSUNITS' && P[i + 1]) res.units = parseInt(P[i + 1][1], 10) || 0;
          i++;
        }
      } else if (name === 'TABLES') {
        while (i < P.length && !(P[i][0] === 0 && P[i][1] === 'ENDSEC')) {
          if (P[i][0] === 0 && P[i][1] === 'LAYER') {
            let nm = null, col = 7; i++;
            while (i < P.length && P[i][0] !== 0) { if (P[i][0] === 2) nm = P[i][1]; if (P[i][0] === 62) col = parseInt(P[i][1], 10); i++; }
            if (nm !== null) layerColor.set(nm, col);
            continue;
          }
          i++;
        }
      } else if (name === 'BLOCKS') {
        while (i < P.length && !(P[i][0] === 0 && P[i][1] === 'ENDSEC')) {
          if (P[i][0] === 0 && P[i][1] === 'BLOCK') {
            const g = []; i++;
            while (i < P.length && P[i][0] !== 0) { g.push(P[i]); i++; }
            const nm = (g.find(p => p[0] === 2) || g.find(p => p[0] === 3) || [0, ''])[1];
            const bx = num(g, 10, 0), by = num(g, 20, 0);
            const [ents, ni] = readEntities(i, ['ENDBLK']);
            i = ni;
            blocks.set(nm, { base: [bx, by], ents: groupPolylines(ents) });
            continue;
          }
          i++;
        }
      } else if (name === 'ENTITIES') {
        const [ents, ni] = readEntities(i, ['ENDSEC']);
        i = ni;
        res.entities = groupPolylines(ents);
      } else {
        while (i < P.length && !(P[i][0] === 0 && P[i][1] === 'ENDSEC')) i++;
      }
    }
    i++;
  }
  function num(g, code, def) { const p = g.find(q => q[0] === code); return p ? parseFloat(p[1]) : def; }
  function str(g, code, def) { const p = g.find(q => q[0] === code); return p ? p[1] : def; }
  function groupPolylines(ents) {
    const out = [];
    for (let k = 0; k < ents.length; k++) {
      const e = ents[k];
      if (e.type === 'POLYLINE') {
        e.vertices = [];
        k++;
        while (k < ents.length && ents[k].type !== 'SEQEND') { if (ents[k].type === 'VERTEX') e.vertices.push(ents[k]); k++; }
      }
      out.push(e);
    }
    return out;
  }
  const add = (layer, x1, y1, x2, y2) => {
    if (!isFinite(x1 + y1 + x2 + y2)) return;
    if (x1 === x2 && y1 === y2) return;
    let L = res.layers.get(layer);
    if (!L) { L = { name: layer, color: layerColor.get(layer) || 7, segs: [] }; res.layers.set(layer, L); }
    L.segs.push(x1, y1, x2, y2);
  };
  const tf = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
  const mul = (A, B) => [ // A∘B
    A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1],
    A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
    A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  const ID = [1, 0, 0, 1, 0, 0];
  const ocs = (g) => (num(g, 230, 1) < 0 ? [-1, 0, 0, 1, 0, 0] : ID);
  const poly = (M, layer, pts, closed) => {
    const n = pts.length;
    for (let k = 0; k + 1 < n + (closed ? 1 : 0); k++) {
      const a = pts[k], b = pts[(k + 1) % n];
      const bulge = a[2] || 0;
      if (Math.abs(bulge) > 1e-9) {
        const th = 4 * Math.atan(bulge);
        const ch = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (ch < 1e-12) continue;
        const r = ch / (2 * Math.sin(Math.abs(th) / 2));
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const dd = r * Math.cos(Math.abs(th) / 2);
        const nx = -(b[1] - a[1]) / ch, ny = (b[0] - a[0]) / ch;
        const sgn = (bulge > 0) === (Math.abs(th) < Math.PI) ? 1 : -1;
        const cx = mx + nx * dd * sgn, cy = my + ny * dd * sgn;
        const a0 = Math.atan2(a[1] - cy, a[0] - cx);
        const steps = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 16)));
        let px = a[0], py = a[1];
        for (let s = 1; s <= steps; s++) {
          const an = a0 + th * s / steps;
          const qx = s === steps ? b[0] : cx + r * Math.cos(an), qy = s === steps ? b[1] : cy + r * Math.sin(an);
          const p1 = tf(M, px, py), p2 = tf(M, qx, qy);
          add(layer, p1[0], p1[1], p2[0], p2[1]);
          px = qx; py = qy;
        }
      } else {
        const p1 = tf(M, a[0], a[1]), p2 = tf(M, b[0], b[1]);
        add(layer, p1[0], p1[1], p2[0], p2[1]);
      }
    }
  };
  const arc = (M, layer, cx, cy, r, a0, a1, full) => {
    let sweep = full ? 2 * Math.PI : a1 - a0;
    if (!full) { while (sweep <= 0) sweep += 2 * Math.PI; }
    const steps = Math.max(4, Math.ceil(sweep / (Math.PI / 16)));
    const pts = [];
    for (let s = 0; s <= steps; s++) { const a = a0 + sweep * s / steps; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    poly(M, layer, pts, false);
  };
  const counts = res.counts;
  function emit(ents, M, inheritLayer, depth) {
    if (depth > 10) return;
    for (const e of ents) {
      const g = e.g;
      if (num(g, 67, 0) === 1) continue; // paper space
      let layer = str(g, 8, '0');
      if (layer === '0' && inheritLayer) layer = inheritLayer;
      counts[e.type] = (counts[e.type] || 0) + 1;
      switch (e.type) {
        case 'LINE': {
          const p1 = tf(M, num(g, 10, 0), num(g, 20, 0)), p2 = tf(M, num(g, 11, 0), num(g, 21, 0));
          add(layer, p1[0], p1[1], p2[0], p2[1]); break;
        }
        case 'LWPOLYLINE': {
          const pts = []; let cur = null;
          for (const [c, v] of g) {
            if (c === 10) { cur = [parseFloat(v), 0, 0]; pts.push(cur); }
            else if (c === 20 && cur) cur[1] = parseFloat(v);
            else if (c === 42 && cur) cur[2] = parseFloat(v);
          }
          poly(mul(M, ocs(g)), layer, pts, (num(g, 70, 0) & 1) === 1); break;
        }
        case 'POLYLINE': {
          const fl = num(g, 70, 0);
          if (fl & 16 || fl & 64) break; // mesh
          const pts = (e.vertices || []).filter(v => !(num(v.g, 70, 0) & 16)).map(v => [num(v.g, 10, 0), num(v.g, 20, 0), num(v.g, 42, 0)]);
          poly((fl & 8) ? M : mul(M, ocs(g)), layer, pts, (fl & 1) === 1); break;
        }
        case 'ARC': {
          arc(mul(M, ocs(g)), layer, num(g, 10, 0), num(g, 20, 0), num(g, 40, 0), num(g, 50, 0) * Math.PI / 180, num(g, 51, 360) * Math.PI / 180, false); break;
        }
        case 'CIRCLE': {
          arc(mul(M, ocs(g)), layer, num(g, 10, 0), num(g, 20, 0), num(g, 40, 0), 0, 0, true); break;
        }
        case 'ELLIPSE': {
          const cx = num(g, 10, 0), cy = num(g, 20, 0), mx = num(g, 11, 1), my = num(g, 21, 0), ra = num(g, 40, 1);
          let t0 = num(g, 41, 0), t1 = num(g, 42, 2 * Math.PI);
          let sw = t1 - t0; while (sw <= 0) sw += 2 * Math.PI;
          const steps = Math.max(8, Math.ceil(sw / (Math.PI / 24)));
          const pts = [];
          for (let s = 0; s <= steps; s++) {
            const t = t0 + sw * s / steps;
            pts.push([cx + mx * Math.cos(t) - my * ra * Math.sin(t), cy + my * Math.cos(t) + mx * ra * Math.sin(t)]);
          }
          poly(M, layer, pts, false); break;
        }
        case 'SPLINE': {
          let xs = g.filter(p => p[0] === 11).map(p => parseFloat(p[1])), ys = g.filter(p => p[0] === 21).map(p => parseFloat(p[1]));
          if (xs.length < 2) { xs = g.filter(p => p[0] === 10).map(p => parseFloat(p[1])); ys = g.filter(p => p[0] === 20).map(p => parseFloat(p[1])); }
          const pts = xs.map((x, k) => [x, ys[k] || 0]);
          if (pts.length >= 2) poly(M, layer, pts, (num(g, 70, 0) & 1) === 1);
          break;
        }
        case 'INSERT': {
          const name = str(g, 2, '');
          const b = blocks.get(name);
          if (!b) break;
          const sx = num(g, 41, 1), sy = num(g, 42, 1), rot = num(g, 50, 0) * Math.PI / 180;
          const ix = num(g, 10, 0), iy = num(g, 20, 0);
          const cols = Math.max(1, num(g, 70, 1)), rows = Math.max(1, num(g, 71, 1));
          const csp = num(g, 44, 0), rsp = num(g, 45, 0);
          const cr = Math.cos(rot), sr = Math.sin(rot);
          for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) {
            const ox = cc * csp, oy = rr * rsp;
            // p' = ins + R * (S*(p - base) + offset)
            const T = [cr * sx, sr * sx, -sr * sy, cr * sy,
              ix + cr * (ox - sx * b.base[0]) - sr * (oy - sy * b.base[1]),
              iy + sr * (ox - sx * b.base[0]) + cr * (oy - sy * b.base[1])];
            emit(b.ents, mul(M, mul(ocs(g), T)), layer, depth + 1);
          }
          break;
        }
        default: break;
      }
    }
  }
  if (!res.entities) { res.warnings.push('Bagian ENTITIES tidak ditemukan. Pastikan file adalah DXF ASCII.'); return res; }
  emit(res.entities, ID, null, 0);
  delete res.entities;
  return res;
};
Geo.UNIT_NAMES = { 0: 'tanpa satuan', 1: 'inci', 2: 'kaki', 4: 'mm', 5: 'cm', 6: 'meter', 14: 'dm' };

/* ---------- GeoJSON ---------- */
Geo.parseGeoJSON = function (obj, fname) {
  const layers = new Map();
  const feats = obj.type === 'FeatureCollection' ? obj.features : obj.type === 'Feature' ? [obj] : [{ type: 'Feature', geometry: obj, properties: {} }];
  const raw = [];
  for (const f of feats) {
    if (!f || !f.geometry) continue;
    const props = f.properties || {};
    const lname = String(props.layer || props.Layer || props.LAYER || fname || 'geojson');
    const pushLine = (cs) => { for (let k = 0; k + 1 < cs.length; k++) raw.push([lname, cs[k][0], cs[k][1], cs[k + 1][0], cs[k + 1][1]]); };
    const geom = (g) => {
      if (!g) return;
      switch (g.type) {
        case 'LineString': pushLine(g.coordinates); break;
        case 'MultiLineString': g.coordinates.forEach(pushLine); break;
        case 'Polygon': g.coordinates.forEach(pushLine); break;
        case 'MultiPolygon': g.coordinates.forEach(p => p.forEach(pushLine)); break;
        case 'GeometryCollection': g.geometries.forEach(geom); break;
      }
    };
    geom(f.geometry);
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const r of raw) { x0 = Math.min(x0, r[1], r[3]); x1 = Math.max(x1, r[1], r[3]); y0 = Math.min(y0, r[2], r[4]); y1 = Math.max(y1, r[2], r[4]); }
  const geographic = raw.length && x0 >= -180 && x1 <= 180 && y0 >= -90 && y1 <= 90 && (x1 - x0) < 5 && (y1 - y0) < 5;
  const lat0 = (y0 + y1) / 2, lon0 = (x0 + x1) / 2;
  const R = 6371008.8, k = Math.PI / 180, cl = Math.cos(lat0 * k);
  for (const r of raw) {
    let [ln, a, b, c, d] = r;
    if (geographic) { a = (a - lon0) * k * R * cl; c = (c - lon0) * k * R * cl; b = (b - lat0) * k * R; d = (d - lat0) * k * R; }
    if (a === c && b === d) continue;
    if (!layers.has(ln)) layers.set(ln, { name: ln, color: 7, segs: [] });
    layers.get(ln).segs.push(a, b, c, d);
  }
  return { layers, geographic, origin: geographic ? [lon0, lat0] : null };
};

/* ---------- OpenStreetMap (respons Overpass API "out geom") ---------- */
// proyeksi lokal ekuirektangular (meter) dengan titik asal [lon0, lat0]
Geo.R_EARTH = 6371008.8;
Geo.lonLatToLocal = function (lon, lat, o) { const k = Math.PI / 180; return [(lon - o[0]) * k * Geo.R_EARTH * Math.cos(o[1] * k), (lat - o[1]) * k * Geo.R_EARTH]; };
Geo.localToLonLat = function (x, y, o) { const k = Math.PI / 180; return [o[0] + x / (k * Geo.R_EARTH * Math.cos(o[1] * k)), o[1] + y / (k * Geo.R_EARTH)]; };
// potong ruas ke kotak (Liang–Barsky); kembalikan [x1,y1,x2,y2] atau null
Geo.clipSeg = function (x1, y1, x2, y2, b) {
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  const P = [-dx, dx, -dy, dy], Q = [x1 - b[0], b[2] - x1, y1 - b[1], b[3] - y1];
  for (let i = 0; i < 4; i++) {
    if (P[i] === 0) { if (Q[i] < 0) return null; continue; }
    const r = Q[i] / P[i];
    if (P[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
};
/* kategori: fungsi tag -> kunci kategori (atau null) */
Geo.OSM_CATS = {
  major: { layer: 'OSM_JALAN_UTAMA', role: 'axial', color: 1, label: 'Jalan utama (arteri, kolektor)' },
  minor: { layer: 'OSM_JALAN_LINGKUNGAN', role: 'axial', color: 2, label: 'Jalan lokal & lingkungan' },
  foot: { layer: 'OSM_JALUR_PEJALAN', role: 'axial', color: 3, label: 'Jalur pejalan kaki & sepeda' },
  building: { layer: 'OSM_BANGUNAN', role: 'wall', color: 8, label: 'Bangunan' },
  water: { layer: 'OSM_AIR', role: 'ignore', color: 5, label: 'Sungai & badan air' },
  rail: { layer: 'OSM_REL', role: 'ignore', color: 9, label: 'Rel kereta' },
  green: { layer: 'OSM_TAMAN', role: 'ignore', color: 3, label: 'Taman & ruang hijau' }
};
Geo.OSM_HW = {
  major: ['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link'],
  minor: ['residential', 'unclassified', 'living_street', 'service', 'road'],
  foot: ['pedestrian', 'footway', 'path', 'steps', 'cycleway', 'corridor', 'track']
};
Geo.osmCategory = function (t) {
  if (!t) return null;
  if (t.highway && t.area !== 'yes') { for (const k of ['major', 'minor', 'foot']) if (Geo.OSM_HW[k].includes(t.highway)) return k; }
  if (t.building && t.building !== 'no') return 'building';
  if (t.natural === 'water' || t.waterway === 'riverbank' || /^(river|canal|stream|drain)$/.test(t.waterway || '')) return 'water';
  if (/^(rail|light_rail|subway|tram|narrow_gauge)$/.test(t.railway || '')) return 'rail';
  if (/^(park|garden|playground|pitch)$/.test(t.leisure || '') || /^(grass|forest|recreation_ground|village_green)$/.test(t.landuse || '')) return 'green';
  return null;
};
/* kueri Overpass QL untuk kategori terpilih; bbox = [selatan, barat, utara, timur] */
Geo.overpassQuery = function (cats, bb, timeoutSec) {
  const B = '(' + bb.map(v => (+v).toFixed(7)).join(',') + ')';
  const q = [];
  const hw = []; for (const k of ['major', 'minor', 'foot']) if (cats.has(k)) hw.push(...Geo.OSM_HW[k]);
  if (hw.length) q.push(`way["highway"~"^(${hw.join('|')})$"]${B};`);
  if (cats.has('building')) q.push(`way["building"]${B};`, `relation["building"]${B};`);
  if (cats.has('water')) q.push(`way["natural"="water"]${B};`, `relation["natural"="water"]${B};`, `way["waterway"~"^(river|canal|stream|drain|riverbank)$"]${B};`);
  if (cats.has('rail')) q.push(`way["railway"~"^(rail|light_rail|subway|tram|narrow_gauge)$"]${B};`);
  if (cats.has('green')) q.push(`way["leisure"~"^(park|garden|playground|pitch)$"]${B};`, `way["landuse"~"^(grass|forest|recreation_ground|village_green)$"]${B};`);
  return `[out:json][timeout:${timeoutSec || 90}];\n(\n  ${q.join('\n  ')}\n);\nout geom qt;`;
};
/* bagi bbox [s,w,n,e] menjadi n × n petak sama besar */
Geo.splitBBox = function (bb, n) {
  const out = [], dl = (bb[2] - bb[0]) / n, dw = (bb[3] - bb[1]) / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    out.push([bb[0] + i * dl, bb[1] + j * dw, i === n - 1 ? bb[2] : bb[0] + (i + 1) * dl, j === n - 1 ? bb[3] : bb[1] + (j + 1) * dw]);
  }
  return out;
};
/* gabungkan elemen dari beberapa petak/server; elemen yang sama (tipe + id) hanya disimpan sekali */
Geo.mergeOsmElements = function (lists) {
  const seen = new Map();
  const anon = [];
  for (const L of lists) for (const el of L || []) {
    if (el.id === undefined || el.id === null) { anon.push(el); continue; }
    const k = el.type + '/' + el.id;
    if (!seen.has(k)) seen.set(k, el);
  }
  return [...seen.values()].concat(anon);
};
/* XML API OSM 0.6 (/api/0.6/map) → elemen bergaya Overpass "out geom" */
Geo.osmXmlToElements = function (xml) {
  const ent = v => v.replace(/&(lt|gt|quot|apos|amp|#x[0-9a-f]+|#\d+);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k === 'lt') return '<'; if (k === 'gt') return '>'; if (k === 'quot') return '"'; if (k === 'apos') return "'"; if (k === 'amp') return '&';
    return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
  });
  const attrs = t => { const a = {}; t.replace(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g, (m, k, q, v1, v2) => { a[k] = ent(v1 !== undefined ? v1 : v2); return m; }); return a; };
  const tagsOf = body => { const t = {}; body.replace(/<tag\b([^>]*?)\/?>/g, (m, at) => { const a = attrs(at); if (a.k !== undefined) t[a.k] = a.v; return m; }); return t; };
  const nodes = new Map();
  xml.replace(/<node\b([^>]*?)(\/>|>)/g, (m, at) => { const a = attrs(at); if (a.id && a.lat !== undefined) nodes.set(a.id, { lat: +a.lat, lon: +a.lon }); return m; });
  const ways = new Map(), out = [];
  xml.replace(/<way\b([^>]*?)>([\s\S]*?)<\/way>/g, (m, at, body) => {
    const a = attrs(at), geom = [];
    body.replace(/<nd\b([^>]*?)\/?>/g, (mm, nat) => { const n = nodes.get(attrs(nat).ref); geom.push(n ? { lat: n.lat, lon: n.lon } : null); return mm; });
    const w = { type: 'way', id: +a.id, tags: tagsOf(body), geometry: geom };
    ways.set(a.id, w); out.push(w); return m;
  });
  xml.replace(/<relation\b([^>]*?)>([\s\S]*?)<\/relation>/g, (m, at, body) => {
    const a = attrs(at), members = [];
    body.replace(/<member\b([^>]*?)\/?>/g, (mm, mat) => {
      const b = attrs(mat);
      if (b.type === 'way' && ways.has(b.ref)) members.push({ type: 'way', ref: +b.ref, role: b.role || '', geometry: ways.get(b.ref).geometry });
      return mm;
    });
    out.push({ type: 'relation', id: +a.id, tags: tagsOf(body), members }); return m;
  });
  return out;
};
/* ubah respons Overpass menjadi layer garis (meter lokal), dipotong ke bbox */
Geo.parseOverpass = function (json, opt) {
  const o = opt.origin, cats = opt.cats, bb = opt.bbox; // bb = [s,w,n,e]
  const sw = Geo.lonLatToLocal(bb[1], bb[0], o), ne = Geo.lonLatToLocal(bb[3], bb[2], o);
  const box = [sw[0], sw[1], ne[0], ne[1]];
  const layers = new Map(), counts = {};
  const add = (cat, geom) => {
    if (!geom || geom.length < 2) return;
    const C = Geo.OSM_CATS[cat];
    if (!layers.has(C.layer)) layers.set(C.layer, { name: C.layer, segs: [], color: C.color, role: C.role });
    const out = layers.get(C.layer).segs;
    let prev = null;
    for (const p of geom) {
      if (!p || !isFinite(p.lat) || !isFinite(p.lon)) { prev = null; continue; }
      const q = Geo.lonLatToLocal(p.lon, p.lat, o);
      if (prev && (prev[0] !== q[0] || prev[1] !== q[1])) {
        const c = Geo.clipSeg(prev[0], prev[1], q[0], q[1], box);
        if (c && (c[0] !== c[2] || c[1] !== c[3])) out.push(c[0], c[1], c[2], c[3]);
      }
      prev = q;
    }
  };
  for (const el of (json && json.elements) || []) {
    const cat = Geo.osmCategory(el.tags);
    if (!cat || !cats.has(cat)) continue;
    if (el.type === 'way') { add(cat, el.geometry); counts[cat] = (counts[cat] || 0) + 1; }
    else if (el.type === 'relation' && Array.isArray(el.members)) {
      for (const m of el.members) if (m.type === 'way' && m.geometry) add(cat, m.geometry);
      counts[cat] = (counts[cat] || 0) + 1;
    }
  }
  for (const [k, L] of layers) if (!L.segs.length) layers.delete(k);
  return { layers, geographic: true, origin: o, counts, osm: true, units: 6 };
};

/* ---------- teks / CSV: x1,y1,x2,y2 per baris ---------- */
Geo.parseLinesText = function (text, fname) {
  const segs = [];
  for (const line of text.split(/\r?\n/)) {
    const nums = line.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (nums.length >= 4 && nums.slice(0, 4).every(isFinite)) segs.push(nums[0], nums[1], nums[2], nums[3]);
  }
  const layers = new Map();
  if (segs.length) layers.set(fname || 'teks', { name: fname || 'teks', color: 7, segs });
  return { layers };
};

/* ---------- ekspor DXF R12 sederhana ---------- */
Geo.writeDXF = function (layerList) {
  const o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(layerList.length)];
  for (const L of layerList) o.push('0', 'LAYER', '2', L.name, '70', '0', '62', String(L.color || 7), '6', 'CONTINUOUS');
  o.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  for (const L of layerList) {
    const s = L.segs;
    for (let k = 0; k < s.length; k += 4) {
      o.push('0', 'LINE', '8', L.name, '10', fmt(s[k]), '20', fmt(s[k + 1]), '30', '0', '11', fmt(s[k + 2]), '21', fmt(s[k + 3]), '31', '0');
    }
  }
  o.push('0', 'ENDSEC', '0', 'EOF');
  return o.join('\n') + '\n';
  function fmt(v) { return (Math.round(v * 1e6) / 1e6).toString(); }
};

/* =====================================================================
 * STATISTIK: regresi OLS (seperti JMP "Fit Model"), distribusi t & F,
 * natural breaks (Jenks)
 * ===================================================================== */
const Stat = {};
Stat.lgamma = function (x) { // Lanczos
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - Stat.lgamma(1 - x);
  x -= 1; let a = c[0]; const t = x + g + 0.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
};
Stat.betacf = function (a, b, x) {
  const MAXIT = 300, EPS = 3e-16, FPMIN = 1e-300;
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < EPS) break;
  }
  return h;
};
Stat.ibeta = function (x, a, b) { // I_x(a,b) teregulasi
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(Stat.lgamma(a + b) - Stat.lgamma(a) - Stat.lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * Stat.betacf(a, b, x) / a : 1 - bt * Stat.betacf(b, a, 1 - x) / b;
};
Stat.pT2 = (t, df) => df > 0 && isFinite(t) ? Stat.ibeta(df / (df + t * t), df / 2, 0.5) : NaN;   // P(|T| > |t|)
Stat.pF = (F, d1, d2) => d1 > 0 && d2 > 0 && isFinite(F) && F >= 0 ? Stat.ibeta(d2 / (d2 + d1 * F), d2 / 2, d1 / 2) : NaN; // P(F' > F)
/* OLS dengan dekomposisi QR (Householder). X: array baris (tanpa kolom konstanta), y: array */
Stat.ols = function (X, y) {
  const n = y.length, k = X.length ? X[0].length : 0, p = k + 1;
  if (n <= p) throw new Error(`Data terlalu sedikit: ${n} baris untuk ${p} parameter (perlu > ${p}).`);
  // matriks kolom-mayor A (n×p) dengan kolom 1 = konstanta
  const A = Array.from({ length: p }, (_, j) => Float64Array.from({ length: n }, (_, i) => j === 0 ? 1 : X[i][j - 1]));
  const b = Float64Array.from(y);
  const Rm = Array.from({ length: p }, () => new Float64Array(p));
  for (let j = 0; j < p; j++) {
    let nrm = 0; for (let i = j; i < n; i++) nrm += A[j][i] * A[j][i]; nrm = Math.sqrt(nrm);
    const scale = Math.max(1, Math.sqrt(A[j].reduce((s, v) => s + v * v, 0)));
    if (nrm < 1e-10 * scale) {
      throw new Error('Variabel saling bergantung sempurna (kolinear) atau konstan. Hapus salah satu variabel X yang sama/berkorelasi sempurna.');
    }
    const alpha = A[j][j] > 0 ? -nrm : nrm;
    const v = new Float64Array(n); for (let i = j; i < n; i++) v[i] = A[j][i]; v[j] -= alpha;
    let vv = 0; for (let i = j; i < n; i++) vv += v[i] * v[i];
    for (let c = j; c < p; c++) { let d = 0; for (let i = j; i < n; i++) d += v[i] * A[c][i]; d = 2 * d / vv; for (let i = j; i < n; i++) A[c][i] -= d * v[i]; }
    { let d = 0; for (let i = j; i < n; i++) d += v[i] * b[i]; d = 2 * d / vv; for (let i = j; i < n; i++) b[i] -= d * v[i]; }
    for (let c = j; c < p; c++) Rm[j][c] = A[c][j];
  }
  // beta = R^-1 Q'y
  const beta = new Float64Array(p);
  for (let j = p - 1; j >= 0; j--) { let s = b[j]; for (let c = j + 1; c < p; c++) s -= Rm[j][c] * beta[c]; beta[j] = s / Rm[j][j]; }
  // R^-1 untuk (X'X)^-1 = R^-1 R^-T
  const Ri = Array.from({ length: p }, () => new Float64Array(p));
  for (let j = 0; j < p; j++) { Ri[j][j] = 1 / Rm[j][j]; for (let i = j - 1; i >= 0; i--) { let s = 0; for (let c = i + 1; c <= j; c++) s += Rm[i][c] * Ri[c][j]; Ri[i][j] = -s / Rm[i][i]; } }
  const fitted = new Float64Array(n), resid = new Float64Array(n);
  let ybar = 0; for (let i = 0; i < n; i++) ybar += y[i]; ybar /= n;
  let sse = 0, sst = 0;
  for (let i = 0; i < n; i++) {
    let f = beta[0]; for (let j = 0; j < k; j++) f += beta[j + 1] * X[i][j];
    fitted[i] = f; resid[i] = y[i] - f; sse += resid[i] * resid[i]; sst += (y[i] - ybar) * (y[i] - ybar);
  }
  const dfE = n - p, dfM = p - 1, mse = sse / dfE, ssm = sst - sse;
  const se = new Float64Array(p), t = new Float64Array(p), pv = new Float64Array(p);
  for (let j = 0; j < p; j++) { let s = 0; for (let c = j; c < p; c++) s += Ri[j][c] * Ri[j][c]; se[j] = Math.sqrt(s * mse); t[j] = beta[j] / se[j]; pv[j] = Stat.pT2(t[j], dfE); }
  const r2 = sst > 0 ? 1 - sse / sst : NaN;
  const F = dfM > 0 ? (ssm / dfM) / mse : NaN;
  // leverage h_ii = ||x_i R^-1||² (diagonal matriks topi), untuk PRESS/LOOCV dan jarak Cook
  const lev = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let h = 0;
    for (let c = 0; c < p; c++) { let z = Ri[0][c]; for (let j = 1; j <= c; j++) z += X[i][j - 1] * Ri[j][c]; h += z * z; }
    lev[i] = h;
  }
  return { n, p, beta, se, t, p: pv, r2, r2adj: 1 - (1 - r2) * (n - 1) / dfE, rmse: Math.sqrt(mse), ybar, sse, sst, ssm, dfM, dfE, F, pF: Stat.pF(F, dfM, dfE), fitted, resid, lev };
};
/* fungsi gamma tak lengkap teregulasi Q(a, x) = 1 − P(a, x) (Numerical Recipes: deret / pecahan berlanjut) */
Stat.gammq = function (a, x) {
  if (!(x >= 0) || !(a > 0)) return NaN;
  if (x === 0) return 1;
  const gln = Stat.lgamma(a);
  if (x < a + 1) {
    let ap = a, sum = 1 / a, del = sum;
    for (let n = 0; n < 500; n++) { ap += 1; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; }
    return Math.max(0, 1 - sum * Math.exp(-x + a * Math.log(x) - gln));
  }
  let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break;
  }
  return Math.exp(-x + a * Math.log(x) - gln) * h;
};
Stat.chi2sf = (x, k) => Stat.gammq(k / 2, x / 2);   // P(χ²_k > x)
/* diagnostik & validasi regresi: LOOCV (PRESS), normalitas residual (Jarque–Bera),
   heteroskedastisitas (Breusch–Pagan versi Koenker), pengamatan berpengaruh (jarak Cook) */
Stat.diagnostics = function (X, y, fit) {
  const n = fit.n, p = fit.beta.length, e = fit.resid, h = fit.lev;   // (fit.p berisi nilai p, bukan jumlah parameter)
  let press = 0, cookMax = 0, cookN = 0, maxLev = 0;
  const mse = fit.sse / fit.dfE;
  for (let i = 0; i < n; i++) {
    const d = 1 - h[i];
    press += d > 1e-12 ? (e[i] / d) * (e[i] / d) : Infinity;
    const D = d > 1e-12 ? e[i] * e[i] * h[i] / (p * mse * d * d) : Infinity;
    if (D > cookMax) cookMax = D;
    if (D > 4 / n) cookN++;
    if (h[i] > maxLev) maxLev = h[i];
  }
  const r2pred = fit.sst > 0 ? 1 - press / fit.sst : NaN;
  // Jarque–Bera
  let m2 = 0, m3 = 0, m4 = 0;
  for (let i = 0; i < n; i++) { const v = e[i]; m2 += v * v; m3 += v * v * v; m4 += v * v * v * v; }
  m2 /= n; m3 /= n; m4 /= n;
  const skew = m2 > 0 ? m3 / Math.pow(m2, 1.5) : 0, kurt = m2 > 0 ? m4 / (m2 * m2) : 3;
  const jb = n / 6 * (skew * skew + (kurt - 3) * (kurt - 3) / 4), jbP = Math.exp(-jb / 2);
  // Breusch–Pagan (Koenker): n·R² dari regresi e² terhadap X, χ² dengan k derajat bebas
  let bp = NaN, bpP = NaN;
  const k = p - 1;
  if (k > 0 && n > p + 1) {
    try { const e2 = Array.from(e, v => v * v); const aux = Stat.ols(X, e2); bp = n * (isFinite(aux.r2) ? aux.r2 : 0); bpP = Stat.chi2sf(bp, k); } catch (er) { bp = NaN; }
  }
  return { press, r2pred, skew, kurt, jb, jbP, bp, bpP, cookMax, cookN, maxLev };
};
Stat.vif = function (X) {
  const k = X[0].length; if (k < 2) return [1];
  const out = [];
  for (let j = 0; j < k; j++) {
    const Xo = X.map(r => r.filter((_, c) => c !== j)), yj = X.map(r => r[j]);
    try { const m = Stat.ols(Xo, yj); out.push(m.r2 < 1 ? 1 / (1 - m.r2) : Infinity); } catch (e) { out.push(Infinity); }
  }
  return out;
};
Stat.pearson = function (x, y) {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < x.length; i++) { const a = x[i], b = y[i]; if (!isFinite(a) || !isFinite(b)) continue; n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b; }
  const cov = sxy - sx * sy / n, vx = sxx - sx * sx / n, vy = syy - sy * sy / n;
  return { r: cov / Math.sqrt(vx * vy), n };
};
/* Natural breaks (Jenks). vals: angka berhingga; k kelas. Mengembalikan batas atas tiap kelas (k nilai). */
Stat.jenks = function (vals, k) {
  let v = vals.filter(isFinite).sort((a, b) => a - b);
  if (!v.length) return [];
  if (v.length > 4000) { const m = 4000, s = []; for (let i = 0; i < m; i++) s.push(v[Math.round(i * (v.length - 1) / (m - 1))]); v = s; }
  const n = v.length;
  let uniq = 1; for (let i = 1; i < n; i++) if (v[i] !== v[i - 1]) uniq++;
  k = Math.max(1, Math.min(k, uniq));
  if (k === 1) return [v[n - 1]];
  const lower = Array.from({ length: n + 1 }, () => new Int32Array(k + 1));
  const varc = Array.from({ length: n + 1 }, () => new Float64Array(k + 1).fill(Infinity));
  for (let j = 1; j <= k; j++) { lower[1][j] = 1; varc[1][j] = 0; }
  for (let l = 2; l <= n; l++) {
    let s1 = 0, s2 = 0, w = 0, vr = 0;
    for (let m = 1; m <= l; m++) {
      const i3 = l - m + 1, val = v[i3 - 1];
      s2 += val * val; s1 += val; w++; vr = s2 - s1 * s1 / w;
      const i4 = i3 - 1;
      if (i4 !== 0) for (let j = 2; j <= k; j++) if (varc[l][j] >= vr + varc[i4][j - 1]) { lower[l][j] = i3; varc[l][j] = vr + varc[i4][j - 1]; }
    }
    lower[l][1] = 1; varc[l][1] = vr;
  }
  const br = new Array(k); br[k - 1] = v[n - 1];
  let kk = n;
  for (let j = k; j >= 2; j--) {
    if (kk < 1 || !lower[kk] || lower[kk][j] < 1) { for (let q = j - 2; q >= 0; q--) br[q] = v[0]; break; }
    const id = lower[kk][j] - 2; br[j - 2] = v[Math.max(0, id)]; kk = lower[kk][j] - 1;
  }
  // buang batas ganda (data dengan banyak nilai sama)
  const out = []; for (const x of br) if (!out.length || x > out[out.length - 1]) out.push(x);
  if (out[out.length - 1] !== v[n - 1]) out.push(v[n - 1]);
  return out;
};
Geo.Stat = Stat;

/* ---------- skema warna ---------- */
Geo.SCHEMES = {
  spectral: { name: 'Spektral (depthmap)', stops: ['#3a2bbf', '#2f7fe0', '#23c3d9', '#36c24a', '#e8e13a', '#f08c24', '#e3262a'] },
  axman: { name: 'Axmanesque (7)', stops: ['#3a2bbf', '#2f7fe0', '#23c3d9', '#36c24a', '#e8e13a', '#f08c24', '#e3262a'], bands: 7 },
  viridis: { name: 'Viridis', stops: ['#440154', '#46327e', '#365c8d', '#277f8e', '#1fa187', '#4ac16d', '#a0da39', '#fde725'] },
  purpor: { name: 'Ungu–Oranye', stops: ['#5e3c99', '#b2abd2', '#f2f0f7', '#fdb863', '#e66101'] },
  heat: { name: 'Panas', stops: ['#1b0c41', '#6a176e', '#bc3754', '#f37819', '#fcffa4'] },
  grey: { name: 'Abu-abu', stops: ['#1e1e1e', '#f2f2f2'] }
};
const _hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
Geo.rampLUT = function (schemeKey, invert, size) {
  const sc = Geo.SCHEMES[schemeKey] || Geo.SCHEMES.spectral;
  const st = sc.stops.map(_hex);
  const N = size || 256, lut = new Uint8Array(N * 3);
  for (let i = 0; i < N; i++) {
    let t = i / (N - 1); if (invert) t = 1 - t;
    const x = t * (st.length - 1), k = Math.min(st.length - 2, Math.floor(x)), f = x - k;
    for (let c = 0; c < 3; c++) lut[3 * i + c] = Math.round(st[k][c] + (st[k + 1][c] - st[k][c]) * f);
  }
  return lut;
};

if (typeof module !== 'undefined') { module.exports = Geo; Geo.Stat = Stat; }   // Node (uji): statistik ikut diekspor
