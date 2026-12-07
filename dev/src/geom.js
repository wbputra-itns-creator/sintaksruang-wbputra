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

/* graf axial (CSR) */
Geo.axialGraph = function (lines, tol) {
  const L = lines.length >> 2;
  const nb = Array.from({ length: L }, () => []);
  Geo.meetingPairs(lines, tol, (i, j) => { nb[i].push(j); nb[j].push(i); });
  const st = new Int32Array(L + 1);
  for (let i = 0; i < L; i++) st[i + 1] = st[i] + nb[i].length;
  const adj = new Int32Array(st[L]);
  for (let i = 0; i < L; i++) adj.set(nb[i], st[i]);
  return { st, adj };
};

/* ---------- peta segmen dari garis (axial atau as jalan) ---------- */
Geo.buildSegmentMap = function (lines, opt) {
  const tol = opt.tol || 0, stub = opt.stubPct || 0, split = opt.split !== false;
  const L = lines.length >> 2;
  const params = Array.from({ length: L }, () => []);
  if (split) Geo.meetingPairs(lines, tol, (i, j, ti, tj) => { params[i].push(ti); params[j].push(tj); });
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
  return Geo.segmentGraph(new Float64Array(segs), Int32Array.from(parent), jt);
};
/* sambungan di titik ujung yang berimpit (toleransi jt) */
Geo.segmentGraph = function (segs, parent, jt) {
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
      // arah keluar dari a melalui ujung ea
      let ux = segs[4 * a + 2] - segs[4 * a], uy = segs[4 * a + 3] - segs[4 * a + 1];
      if (ea === 0) { ux = -ux; uy = -uy; }
      let vx = segs[4 * b + 2] - segs[4 * b], vy = segs[4 * b + 3] - segs[4 * b + 1];
      if (eb === 1) { vx = -vx; vy = -vy; }
      const la = Math.hypot(ux, uy), lb = Math.hypot(vx, vy);
      let cs = (ux * vx + uy * vy) / (la * lb); cs = Math.max(-1, Math.min(1, cs));
      // sama dengan depthmapX (tulip 1024, setengah lingkaran 513 bin): x = sudut/90°, bin = floor(x * 256.5)
      const xw = 2 * Math.acos(cs) / Math.PI;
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
  const outTo = new Int32Array(Ecount), outW = new Int32Array(Ecount), outX = new Float64Array(Ecount), inFrom = new Int32Array(Ecount), inW = new Int32Array(Ecount);
  const po = outStart.slice(0, S), pi = inStart.slice(0, S);
  for (let e = 0; e < Ecount; e++) {
    const f = edges[3 * e], t = edges[3 * e + 1], w = edges[3 * e + 2];
    outTo[po[f]] = t; outX[po[f]] = edgeX[e]; outW[po[f]++] = w;
    inFrom[pi[t]] = f; inW[pi[t]++] = w;
  }
  return { segs, parent, N, len, conn, outStart, outTo, outW, outX, inStart, inFrom, inW };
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

if (typeof module !== 'undefined') module.exports = Geo;
