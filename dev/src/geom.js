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

/* sambungan antar-sel grid: true bila garis antar pusat sel memotong dinding (aturan isian ala depthmapX) */
Geo.linkBlocked = function (g, blocked) {
  const { w, x0, y0, s } = g, L = blocked.lines, eps = s * 1e-9;
  const cx = (c) => x0 + ((c % w) + 0.5) * s, cy = (c) => y0 + (((c / w) | 0) + 0.5) * s;
  return (a, b) => {
    if (!blocked[a] && !blocked[b]) return false;
    if (!L) return true;
    const x1 = cx(a), y1 = cy(a), x2 = cx(b), y2 = cy(b);
    for (const c of [a, b]) for (let p = L.start[c]; p < L.start[c + 1]; p++) if (segTouch(L.segs, L.items[p], x1, y1, x2, y2, eps)) return true;
    return false;
  };
};

/* =====================================================================
 * J-GRAPH (Hillier & Hanson, 1984) — RUANG DIKENALI OTOMATIS DARI ISIAN GRID VGA
 * Semua langkah terbuka di sini dan diuji di dev/test/algo.test.js.
 *
 * Geo.detectRooms(grid, blocked, filled, walls, doorW)
 *   1. Jarak bebas setiap sel terisi = jarak pusat sel ke dinding terdekat, atau ke tepi isian
 *      (sel kosong: jarak pusat-ke-pusat − ½ sel). Hanya perlu dihitung sampai r = ½ lebar pintu maks.
 *   2. Sel INTI = jarak bebas > r. Di bukaan yang lebarnya ≤ lebar pintu maks., tidak ada sel inti,
 *      sehingga inti ruang di kedua sisi pintu terpisah. Bukaan yang lebih lebar menyatukan ruang.
 *   3. Inti = komponen terhubung sel inti (8 tetangga, tidak menembus dinding). Inti yang terlalu
 *      dangkal dibuang: kurang dari 2 sel, atau sel terdalamnya kurang dari ½ sel di atas r
 *      (biasanya hanya pelebaran kecil koridor).
 *   4. Setiap sel terisi lain diberi nomor inti terdekat menurut langkah grid (BFS dari semua inti
 *      sekaligus). Sel yang tidak terjangkau inti mana pun (ruang sangat kecil) menjadi ruang sendiri.
 *   5. Dua ruang BERHUBUNGAN bila ada sepasang sel bertetangga (tidak menembus dinding) yang
 *      nomornya berbeda; lebar kontak ≈ jumlah pasangan tegak/datar × ukuran sel.
 *   6. Nomor ruang: diurutkan dari atas ke bawah, lalu kiri ke kanan (titik label ruang).
 * ===================================================================== */
/* pemisah ruang buatan pengguna (1.28.0): true bila langkah sel a→b menyeberangi salah satu garis pemisah.
   Sel yang pusatnya tepat di garis selalu masuk sisi yang sama (tanda >= 0), jadi tidak ada sel terasing. */
Geo.splitCut = function (g, splits) {
  if (!splits || !splits.length) return () => false;
  const cx = c => g.x0 + ((c % g.w) + 0.5) * g.s, cy = c => g.y0 + (((c / g.w) | 0) + 0.5) * g.s;
  return (a, b) => {
    const ax = cx(a), ay = cy(a), bx = cx(b), by = cy(b);
    for (const [p, q] of splits) {
      const dx = q[0] - p[0], dy = q[1] - p[1];
      const da = dx * (ay - p[1]) - dy * (ax - p[0]), db = dx * (by - p[1]) - dy * (bx - p[0]);
      if ((da >= 0) === (db >= 0)) continue;
      const t = da / (da - db), x = ax + t * (bx - ax), y = ay + t * (by - ay), L2 = dx * dx + dy * dy;
      const u = L2 > 0 ? ((x - p[0]) * dx + (y - p[1]) * dy) / L2 : -1;
      if (u >= 0 && u <= 1) return true;
    }
    return false;
  };
};
/* titik sambungan antarruang (tanda pintu di convex map). Pasangan sel bertetangga yang nomor ruangnya berbeda
   dikelompokkan bila berdekatan (≤ 1,5 sel); setiap kelompok = satu pintu/bukaan.
   Hasil: [{a, b, x, y, dx, dy, width}] dengan (dx, dy) = arah melintasi batas. */
Geo.roomContacts = function (g, blocked, label) {
  const { w, h, x0, y0, s } = g, cut = Geo.linkBlocked(g, blocked), M = new Map();
  for (let c = 0; c < w * h; c++) {
    const a = label[c]; if (a < 0) continue;
    const i = c % w, j = (c / w) | 0;
    for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const ni = i + di, nj = j + dj; if (ni < 0 || ni >= w || nj >= h) continue;
      const nc = nj * w + ni, b = label[nc]; if (b < 0 || b === a || cut(c, nc)) continue;
      const key = Math.min(a, b) + '|' + Math.max(a, b); let L = M.get(key); if (!L) M.set(key, L = []);
      L.push({ x: x0 + (i + 0.5 + di / 2) * s, y: y0 + (j + 0.5 + dj / 2) * s, di, dj, diag: !!(di && dj), g: -1 });
    }
  }
  const out = [];
  for (const [key, all] of M) {
    const [a, b] = key.split('|').map(Number), L = all.some(p => !p.diag) ? all.filter(p => !p.diag) : all;
    for (const p of L) {
      if (p.g >= 0) continue;
      const q = [p]; p.g = 1;
      for (let k = 0; k < q.length; k++) for (const r of L) if (r.g < 0 && Math.hypot(r.x - q[k].x, r.y - q[k].y) <= 1.5 * s + 1e-9) { r.g = 1; q.push(r); }
      const mx = q.reduce((t, r) => t + r.x, 0) / q.length, my = q.reduce((t, r) => t + r.y, 0) / q.length;
      const m = q.reduce((t, r) => (Math.hypot(r.x - mx, r.y - my) < Math.hypot(t.x - mx, t.y - my) ? r : t), q[0]);
      const nx = q.filter(r => r.di && !r.dj).length, ny = q.filter(r => r.dj && !r.di).length;
      out.push({ a, b, x: m.x, y: m.y, dx: nx >= ny ? 1 : 0, dy: nx >= ny ? 0 : 1, width: q.length * s });
    }
  }
  return out;
};
/* garis tepi setiap ruang mengikuti tepi sel grid: [[x1, y1, x2, y2], …]; potongan segaris disatukan */
Geo.roomOutlines = function (g, label) {
  const { w, h, x0, y0, s } = g, out = [], at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? -1 : label[j * w + i]);
  for (const side of [-1, 1]) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w;) {   // tepi mendatar
      const a = at(i, j); if (a < 0 || at(i, j + side) === a) { i++; continue; }
      let e = i + 1; while (e < w && at(e, j) === a && at(e, j + side) !== a) e++;
      const y = y0 + (j + (side > 0 ? 1 : 0)) * s; out.push([x0 + i * s, y, x0 + e * s, y]); i = e;
    }
    for (let i = 0; i < w; i++) for (let j = 0; j < h;) {   // tepi tegak
      const a = at(i, j); if (a < 0 || at(i + side, j) === a) { j++; continue; }
      let e = j + 1; while (e < h && at(i, e) === a && at(i + side, e) !== a) e++;
      const x = x0 + (i + (side > 0 ? 1 : 0)) * s; out.push([x, y0 + j * s, x, y0 + e * s]); j = e;
    }
  }
  return out;
};
/* kecembungan ruang = luas sel ÷ luas selubung cembung (1 = cembung). Ruang convex map yang benar mendekati 1. */
Geo.roomConvexity = function (g, label, k) {
  const { w, h } = g, P = Array.from({ length: k }, () => []), n = new Int32Array(k);
  for (let j = 0; j < h; j++) {
    const lo = new Map(), hi = new Map();
    for (let i = 0; i < w; i++) { const a = label[j * w + i]; if (a < 0) continue; n[a]++; if (!lo.has(a)) lo.set(a, i); hi.set(a, i + 1); }
    for (const [a, l] of lo) { const r = hi.get(a); P[a].push([l, j], [l, j + 1], [r, j], [r, j + 1]); }
  }
  return P.map((p, a) => {
    if (!p.length) return NaN;
    p.sort((u, v) => u[0] - v[0] || u[1] - v[1]);
    const half = L => { const o = []; for (const q of L) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (q[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (q[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(q); } o.pop(); return o; };
    const H = half(p).concat(half(p.slice().reverse()));
    let A = 0; for (let i = 0; i < H.length; i++) { const q = H[(i + 1) % H.length]; A += H[i][0] * q[1] - q[0] * H[i][1]; }
    return n[a] / (Math.abs(A) / 2);
  });
};
Geo.detectRooms = function (g, blocked, filled, walls, doorW, splits) {
  const { w, h, x0, y0, s } = g, n = w * h, r = doorW / 2;
  const cut = Geo.linkBlocked(g, blocked), sp = Geo.splitCut(g, splits);
  const cx = (c) => x0 + ((c % w) + 0.5) * s, cy = (c) => y0 + (((c / w) | 0) + 0.5) * s;
  // indeks dinding per kotak (ukuran kotak B) agar pencarian jarak cepat
  const B = Math.max(2 * r, s, 1e-9), wb = new Map();
  const nW = walls.length >> 2;
  for (let k = 0; k < nW; k++) {
    const ax = walls[4 * k], ay = walls[4 * k + 1], bx = walls[4 * k + 2], by = walls[4 * k + 3];
    const i0 = Math.floor(Math.min(ax, bx) / B), i1 = Math.floor(Math.max(ax, bx) / B), j0 = Math.floor(Math.min(ay, by) / B), j1 = Math.floor(Math.max(ay, by) / B);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4e5) continue;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = i + ',' + j; let a = wb.get(key); if (!a) wb.set(key, a = []); a.push(k); }
  }
  const stamp = new Int32Array(nW).fill(-1);
  const clear = new Float32Array(n).fill(-1);
  const R = Math.ceil((r + s / 2) / s);
  for (let c = 0; c < n; c++) {
    if (!filled[c]) continue;
    const px = cx(c), py = cy(c);
    let d = Infinity;
    const bi = Math.floor(px / B), bj = Math.floor(py / B);
    for (let i = bi - 1; i <= bi + 1; i++) for (let j = bj - 1; j <= bj + 1; j++) {
      const a = wb.get(i + ',' + j); if (!a) continue;
      for (const k of a) { if (stamp[k] === c) continue; stamp[k] = c; const dd = ptSegDist(px, py, walls[4 * k], walls[4 * k + 1], walls[4 * k + 2], walls[4 * k + 3])[0]; if (dd < d) d = dd; }
    }
    const ci = c % w, cj = (c / w) | 0;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (ni >= 0 && nj >= 0 && ni < w && nj < h && filled[nj * w + ni]) continue;
      const dd = Math.hypot(di, dj) * s - s / 2; if (dd < d) d = dd;
    }
    clear[c] = d;
  }
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const nbrs = (c, cb) => {
    const i = c % w, j = (c / w) | 0;
    for (const [di, dj] of N8) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const nc = nj * w + ni;
      if (filled[nc] && !cut(c, nc) && !sp(c, nc)) cb(nc);   // garis pemisah membagi ruang, tetapi kedua sisinya tetap berhubungan (langkah 5)
    }
  };
  // 2–3. inti ruang
  const core = new Int32Array(n).fill(-1);
  const q = new Int32Array(n);
  let nCore = 0;
  for (let c = 0; c < n; c++) {
    if (!filled[c] || clear[c] <= r || core[c] >= 0) continue;
    let head = 0, tail = 0, deep = 0; q[tail++] = c; core[c] = nCore;
    while (head < tail) { const a = q[head++]; if (clear[a] > deep) deep = clear[a]; nbrs(a, (b) => { if (core[b] < 0 && clear[b] > r) { core[b] = nCore; q[tail++] = b; } }); }
    if (tail < 2 || deep < r + s / 2) { for (let t = 0; t < tail; t++) core[q[t]] = -2; } else nCore++;
  }
  // 4. sel lain → inti terdekat (BFS serentak)
  const lab = new Int32Array(n).fill(-1);
  let head = 0, tail = 0;
  for (let c = 0; c < n; c++) if (core[c] >= 0) { lab[c] = core[c]; q[tail++] = c; }
  while (head < tail) { const a = q[head++]; nbrs(a, (b) => { if (lab[b] < 0) { lab[b] = lab[a]; q[tail++] = b; } }); }
  let k = nCore;
  for (let c = 0; c < n; c++) {
    if (!filled[c] || lab[c] >= 0) continue;
    head = 0; tail = 0; q[tail++] = c; lab[c] = k;
    while (head < tail) { const a = q[head++]; nbrs(a, (b) => { if (lab[b] < 0) { lab[b] = k; q[tail++] = b; } }); }
    k++;
  }
  // ringkasan setiap ruang; titik label = sel dengan jarak bebas terbesar (selalu di dalam ruang)
  const rooms = Array.from({ length: k }, () => ({ cells: 0, sx: 0, sy: 0, lc: -1, best: -Infinity }));
  for (let c = 0; c < n; c++) {
    const L0 = lab[c]; if (L0 < 0) continue;
    const R0 = rooms[L0]; R0.cells++; R0.sx += cx(c); R0.sy += cy(c);
    let cl = clear[c];
    if (splits) for (const [p, q2] of splits) { const dd = ptSegDist(cx(c), cy(c), p[0], p[1], q2[0], q2[1])[0]; if (dd < cl) cl = dd; }   // label tidak menempel di garis pemisah
    const sc = cl + (core[c] >= 0 ? 1e6 : 0);
    if (sc > R0.best) { R0.best = sc; R0.lc = c; }
  }
  // 6. penomoran: atas → bawah, kiri → kanan
  const order = rooms.map((R0, i) => i).sort((a, b) => {
    const ya = cy(rooms[a].lc), yb = cy(rooms[b].lc);
    if (Math.abs(ya - yb) > s / 2) return yb - ya;
    return cx(rooms[a].lc) - cx(rooms[b].lc);
  });
  const remap = new Int32Array(k); order.forEach((old, i) => { remap[old] = i; });
  for (let c = 0; c < n; c++) if (lab[c] >= 0) lab[c] = remap[lab[c]];
  const out = order.map((old, i) => { const R0 = rooms[old]; return { id: i, cells: R0.cells, area: R0.cells * s * s, cx: R0.sx / R0.cells, cy: R0.sy / R0.cells, lx: cx(R0.lc), ly: cy(R0.lc), core: old < nCore }; });
  // 5. hubungan antarruang
  const em = new Map();
  for (let c = 0; c < n; c++) {
    const a = lab[c]; if (a < 0) continue;
    const i = c % w, j = (c / w) | 0;
    for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const nc = nj * w + ni, b = lab[nc];
      if (b < 0 || b === a || cut(c, nc)) continue;
      const key = a < b ? a * k + b : b * k + a;
      let e = em.get(key); if (!e) em.set(key, e = [Math.min(a, b), Math.max(a, b), 0, 0]);
      e[2]++; if (!di || !dj) e[3]++;
    }
  }
  const edges = Array.from(em.values()).sort((p, q2) => p[0] - q2[0] || p[1] - q2[1]).map(e => ({ a: e[0], b: e[1], links: e[2], width: e[3] * s }));
  return { label: lab, rooms: out, edges, k, doorW, clear };
};

/* ---------- CONVEX MAP OTOMATIS (sejak 1.29.0) ----------
   Hillier & Hanson (1984, The Social Logic of Space, bab 3): convex map = ruang cembung "paling sedikit dan paling
   gemuk" (fewest and fattest) yang menutup seluruh ruang. Mencari yang benar-benar minimal adalah masalah sulit
   (NP-hard), jadi aplikasi memakai heuristik yang bisa diperiksa:
   1. Setiap ruang hasil Geo.detectRooms diuji kecembungannya = luas sel ÷ luas selubung cembung kotak-kotak sel.
      Ruang dengan kecembungan ≥ tau (bawaan 0,93) diterima apa adanya.
   2. Bila belum cembung, kandidat potongan = perpanjangan tepi grid dari setiap SUDUT CEKUNG (titik grid yang
      dikelilingi tepat 3 dari 4 sel ruang itu), ke dua arah menjauhi sel yang hilang, sampai keluar dari ruang.
   3. Setiap kandidat membagi ruang menjadi bagian-bagian (BFS sel; langkah tidak boleh menembus dinding atau
      memotong garis potong). Kandidat terbaik = yang menghasilkan bagian CEMBUNG (≥ tau) paling luas ("paling
      gemuk dulu"); seri → kecembungan bagian terkecil yang lebih tinggi → bagian lebih sedikit. Bagian di bawah
      minCells sel ditolak (tidak membuat irisan tipis).
   4. Diulang pada setiap bagian sampai semua cembung atau tidak ada kandidat.
   Dua sisi garis potong tetap berhubungan (tidak ada dinding di sana), sama seperti "Pisahkan ruang" manual.
   R0 = hasil Geo.detectRooms. Hasil: objek berbentuk sama + cuts [[x1,y1,x2,y2]], conv (kecembungan per ruang). */
Geo.cellsConvexity = function (g, cells) {
  // selubung cembung titik sudut sel (rantai monoton), luas sel ÷ luas selubung
  const w = g.w, P = [], rows = new Map();
  for (const c of cells) { const i = c % w, j = (c / w) | 0; const r = rows.get(j); if (!r) rows.set(j, [i, i + 1]); else { if (i < r[0]) r[0] = i; if (i + 1 > r[1]) r[1] = i + 1; } }
  for (const [j, [l, r]] of rows) P.push([l, j], [l, j + 1], [r, j], [r, j + 1]);
  if (P.length < 3) return NaN;
  P.sort((u, v) => u[0] - v[0] || u[1] - v[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = L => { const o = []; for (const q of L) { while (o.length > 1 && cr(o[o.length - 2], o[o.length - 1], q) <= 0) o.pop(); o.push(q); } o.pop(); return o; };
  const H = half(P).concat(half(P.slice().reverse()));
  let A = 0; for (let i = 0; i < H.length; i++) { const q = H[(i + 1) % H.length]; A += H[i][0] * q[1] - q[0] * H[i][1]; }
  return cells.length / (Math.abs(A) / 2);
};
Geo.convexPartition = function (g, blocked, R0, opt) {
  opt = opt || {};
  const { w, h, x0, y0, s } = g, tau = opt.tau || 0.93, minCells = Math.max(2, opt.minCells || 4), maxCuts = opt.maxCuts || 400;
  const cut = Geo.linkBlocked(g, blocked), lab0 = R0.label;
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const cuts = [], parts = [];
  // pisahkan sekumpulan sel dengan garis potong (dan dinding): komponen terhubung
  const comps = (cells, seg) => {
    const inP = new Map(); cells.forEach((c, i) => inP.set(c, i));
    const sp = seg ? Geo.splitCut(g, [seg]) : null, mark = new Int8Array(cells.length).fill(-1), out = [];
    for (let i = 0; i < cells.length; i++) {
      if (mark[i] >= 0) continue;
      const comp = [cells[i]], id = out.length; mark[i] = id;
      for (let t = 0; t < comp.length; t++) {
        const c = comp[t], ci = c % w, cj = (c / w) | 0;
        for (const [di, dj] of N8) {
          const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
          const nc = nj * w + ni, k = inP.get(nc); if (k === undefined || mark[k] >= 0) continue;
          if (cut(c, nc) || (sp && sp(c, nc))) continue;
          mark[k] = id; comp.push(nc);
        }
      }
      out.push(comp);
    }
    return out;
  };
  // kandidat potongan dari sudut cekung
  const candidates = (cells) => {
    const set = new Set(cells), inn = (i, j) => i >= 0 && j >= 0 && i < w && j < h && set.has(j * w + i), out = [], seen = new Set();
    for (const c of cells) {
      const ci = c % w, cj = (c / w) | 0;
      for (const [vi, vj] of [[ci, cj], [ci + 1, cj], [ci, cj + 1], [ci + 1, cj + 1]]) {
        const key = vi + ',' + vj; if (seen.has(key)) continue; seen.add(key);
        const q = [inn(vi - 1, vj - 1), inn(vi, vj - 1), inn(vi - 1, vj), inn(vi, vj)];   // kiri-bawah, kanan-bawah, kiri-atas, kanan-atas
        if (q.filter(Boolean).length !== 3) continue;
        const miss = q.indexOf(false), mx = (miss === 1 || miss === 3) ? 1 : -1, my = miss >= 2 ? 1 : -1;
        // mendatar: menjauhi sisi x sel yang hilang, di sepanjang garis y = vj
        { let x = vi; const dx = -mx; for (;;) { const cx0 = dx > 0 ? x : x - 1; if (!inn(cx0, vj - 1) || !inn(cx0, vj)) break; x += dx; }
          if (x !== vi) out.push([vi, vj, x, vj]); }
        { let y = vj; const dy = -my; for (;;) { const cy0 = dy > 0 ? y : y - 1; if (!inn(vi - 1, cy0) || !inn(vi, cy0)) break; y += dy; }
          if (y !== vj) out.push([vi, vj, vi, y]); }
      }
    }
    return out;
  };
  const toWorld = (a) => { const e = 1e-3 * s, dx = Math.sign(a[2] - a[0]), dy = Math.sign(a[3] - a[1]);
    return [[x0 + a[0] * s - dx * e, y0 + a[1] * s - dy * e], [x0 + a[2] * s + dx * e, y0 + a[3] * s + dy * e]]; };
  const k0 = R0.k, byRoom = Array.from({ length: k0 }, () => []);
  for (let c = 0; c < lab0.length; c++) if (lab0[c] >= 0) byRoom[lab0[c]].push(c);
  for (let r = 0; r < k0; r++) {
    const stack = [byRoom[r]];
    while (stack.length) {
      const P = stack.pop(), conv = Geo.cellsConvexity(g, P);
      if (!(conv < tau) || P.length < 2 * minCells || cuts.length >= maxCuts) { parts.push({ cells: P, room: r, conv }); continue; }
      let best = null;
      for (const cd of candidates(P)) {
        const seg = toWorld(cd), sub = comps(P, seg);
        if (sub.length < 2 || sub.some(q => q.length < minCells)) continue;
        const cv = sub.map(q => Geo.cellsConvexity(g, q));
        const fat = Math.max(0, ...sub.map((q, i) => (cv[i] >= tau ? q.length : 0))), mn = Math.min(...cv);
        const sc = [fat, mn, -sub.length];
        if (!best || sc[0] > best.sc[0] || (sc[0] === best.sc[0] && (sc[1] > best.sc[1] + 1e-12 || (Math.abs(sc[1] - best.sc[1]) <= 1e-12 && sc[2] > best.sc[2])))) best = { sc, seg, sub, cd };
      }
      if (!best) { parts.push({ cells: P, room: r, conv }); continue; }
      cuts.push([best.seg[0][0], best.seg[0][1], best.seg[1][0], best.seg[1][1]]);
      for (const q of best.sub) stack.push(q);
    }
  }
  // label baru, ringkasan, hubungan (aturan sama dengan Geo.detectRooms langkah 5)
  const cx = (c) => x0 + ((c % w) + 0.5) * s, cy = (c) => y0 + (((c / w) | 0) + 0.5) * s;
  const k = parts.length, lab = new Int32Array(lab0.length).fill(-1), clear = R0.clear;
  const segAll = cuts.map(c => [[c[0], c[1]], [c[2], c[3]]]);
  parts.forEach((p, i) => { for (const c of p.cells) lab[c] = i; });
  const rooms = parts.map((p, i) => {
    let sx = 0, sy = 0, best = -Infinity, lc = p.cells[0];
    for (const c of p.cells) {
      sx += cx(c); sy += cy(c);
      let cl = clear ? clear[c] : 0;
      for (const [a, b] of segAll) { const dd = ptSegDist(cx(c), cy(c), a[0], a[1], b[0], b[1])[0]; if (dd < cl) cl = dd; }
      if (cl > best) { best = cl; lc = c; }
    }
    return { cells: p.cells.length, area: p.cells.length * s * s, cx: sx / p.cells.length, cy: sy / p.cells.length, lx: cx(lc), ly: cy(lc), conv: p.conv, room0: p.room };
  });
  // penomoran: atas → bawah, kiri → kanan (titik label), sama seperti detectRooms
  const order = rooms.map((_, i) => i).sort((a, b) => { const ya = rooms[a].ly, yb = rooms[b].ly; if (Math.abs(ya - yb) > s / 2) return yb - ya; return rooms[a].lx - rooms[b].lx; });
  const remap = new Int32Array(k); order.forEach((old, i) => { remap[old] = i; });
  for (let c = 0; c < lab.length; c++) if (lab[c] >= 0) lab[c] = remap[lab[c]];
  const out = order.map((old, i) => Object.assign({ id: i }, rooms[old]));
  const em = new Map();
  for (let c = 0; c < lab.length; c++) {
    const a = lab[c]; if (a < 0) continue;
    const i = c % w, j = (c / w) | 0;
    for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const nc = nj * w + ni, b = lab[nc];
      if (b < 0 || b === a || cut(c, nc)) continue;
      const key = a < b ? a * k + b : b * k + a;
      let e = em.get(key); if (!e) em.set(key, e = [Math.min(a, b), Math.max(a, b), 0, 0]);
      e[2]++; if (!di || !dj) e[3]++;
    }
  }
  const edges = Array.from(em.values()).sort((p, q) => p[0] - q[0] || p[1] - q[1]).map(e => ({ a: e[0], b: e[1], links: e[2], width: e[3] * s }));
  return { label: lab, rooms: out, edges, k, doorW: R0.doorW, clear, cuts, tau, minCells, convex: true, rooms0: k0 };
};

/* ---------- ukuran J-graph (Hillier & Hanson, 1984; Hillier, 1996) ----------
   k ruang, sisi = hubungan; root = ruang nomor 1 yang dipilih pengguna.
   Per ruang i: Depth dari root (langkah), Connectivity = jumlah tetangga, TD = Σ jarak langkah ke semua
   ruang lain yang terjangkau, MD = TD/(k−1), RA = 2(MD−1)/(k−2), RRA = RA/D_k dengan
   D_k = 2{k[log2((k+2)/3) − 1] + 1}/((k−1)(k−2)), Integration [HH] = 1/RRA, Control = Σ 1/conn(tetangga).
   Tipe ruang (Hillier 1996): a = satu sambungan (ujung buntu); b = ≥ 2 sambungan tetapi tidak di cincin;
   c = tepat di satu cincin (2 sambungan di cincin itu); d = di lebih dari satu cincin.
   Cincin dikenali dengan komponen dwi-terhubung (Tarjan): blok berisi ≥ 3 ruang selalu memuat cincin. */
Geo.jgraph = function (k, edges, root) {
  const adj = Array.from({ length: k }, () => []);
  for (const e of edges) { adj[e.a].push(e.b); adj[e.b].push(e.a); }
  const bfs = (src) => {
    const d = new Int32Array(k).fill(-1), q = [src]; d[src] = 0;
    for (let h = 0; h < q.length; h++) { const a = q[h]; for (const b of adj[a]) if (d[b] < 0) { d[b] = d[a] + 1; q.push(b); } }
    return d;
  };
  const conn = adj.map(a => a.length);
  const td = new Float64Array(k), nc = new Int32Array(k), md = new Float64Array(k), ra = new Float64Array(k), rra = new Float64Array(k), integ = new Float64Array(k), ctrl = new Float64Array(k);
  for (let i = 0; i < k; i++) {
    const d = bfs(i); let t = 0, m = 0;
    for (let j = 0; j < k; j++) if (d[j] >= 0) { t += d[j]; m++; }
    td[i] = t; nc[i] = m;
    md[i] = m > 1 ? t / (m - 1) : NaN;
    ra[i] = m > 2 ? 2 * (md[i] - 1) / (m - 2) : NaN;
    rra[i] = m > 2 ? ra[i] / dValue(m) : NaN;
    integ[i] = m > 2 ? (rra[i] > 0 ? 1 / rra[i] : Infinity) : NaN;   // RA = 0 (ruang terhubung langsung ke semua ruang) → integrasi tak hingga
    let cv = 0; for (const b of adj[i]) cv += 1 / conn[b]; ctrl[i] = cv;
  }
  // blok dwi-terhubung (Tarjan, iteratif)
  const disc = new Int32Array(k).fill(-1), low = new Int32Array(k), blocksOf = Array.from({ length: k }, () => []), degIn = new Int32Array(k);
  let time = 0, nBlocks = 0;
  const estack = [];
  for (let st = 0; st < k; st++) {
    if (disc[st] >= 0) continue;
    disc[st] = low[st] = time++;
    const stack = [[st, -1, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1], [v, parent] = top;
      if (top[2] < adj[v].length) {
        const u = adj[v][top[2]++];
        if (disc[u] < 0) { estack.push([v, u]); disc[u] = low[u] = time++; stack.push([u, v, 0]); }
        else if (u !== parent && disc[u] < disc[v]) { estack.push([v, u]); low[v] = Math.min(low[v], disc[u]); }
      } else {
        stack.pop();
        if (stack.length) {
          const p = stack[stack.length - 1][0];
          low[p] = Math.min(low[p], low[v]);
          if (low[v] >= disc[p]) {
            const nodes = new Set(), es = [];
            for (;;) { const e = estack.pop(); es.push(e); nodes.add(e[0]); nodes.add(e[1]); if ((e[0] === p && e[1] === v) || (e[0] === v && e[1] === p)) break; }
            if (nodes.size >= 3) { for (const x of nodes) blocksOf[x].push(nBlocks); for (const e of es) { degIn[e[0]]++; degIn[e[1]]++; } }
            nBlocks++;
          }
        }
      }
    }
  }
  const type = Array.from({ length: k }, (_, i) => conn[i] === 0 ? '–' : conn[i] === 1 ? 'a' : !blocksOf[i].length ? 'b' : (blocksOf[i].length === 1 && degIn[i] === 2) ? 'c' : 'd');
  const depth = root != null && root >= 0 ? bfs(root) : null;
  let comps = 0; { const seen = new Uint8Array(k); for (let i = 0; i < k; i++) if (!seen[i]) { comps++; const q = [i]; seen[i] = 1; for (let h = 0; h < q.length; h++) for (const b of adj[q[h]]) if (!seen[b]) { seen[b] = 1; q.push(b); } } }
  const E = edges.length, rings = E - k + comps;
  const G = { k, E, comps, rings, ringiness: k >= 3 ? rings / (2 * k - 5) : 0, conn, td, nc, md, ra, rra, integ, ctrl, type, depth, root: depth ? root : -1 };
  if (depth) {
    let maxD = 0, unreach = 0; const levels = [];
    for (let i = 0; i < k; i++) { if (depth[i] < 0) { unreach++; continue; } maxD = Math.max(maxD, depth[i]); levels[depth[i]] = (levels[depth[i]] || 0) + 1; }
    G.maxDepth = maxD; G.unreach = unreach; G.levels = levels;
  }
  G.types = { a: 0, b: 0, c: 0, d: 0 }; for (const t of type) if (G.types[t] != null) G.types[t]++;
  return G;
};

/* tata letak J-graph: baris = kedalaman dari root (root di bawah, seperti Hillier & Hanson);
   urutan dalam baris memakai metode barycenter (rata-rata posisi tetangga di baris sebelumnya) agar
   garis sedikit bersilangan. Ruang yang tidak terjangkau dari root diletakkan di baris tersendiri. */
Geo.jgraphLayout = function (k, edges, depth) {
  const adj = Array.from({ length: k }, () => []);
  for (const e of edges) { adj[e.a].push(e.b); adj[e.b].push(e.a); }
  const rows = [];
  let unreach = [];
  for (let i = 0; i < k; i++) { const d = depth[i]; if (d < 0) unreach.push(i); else (rows[d] = rows[d] || []).push(i); }
  const pos = new Float64Array(k);
  const place = (row) => row.forEach((v, i) => { pos[v] = (i + 1) / (row.length + 1); });
  rows.forEach(r => place(r));
  const bary = (v, ref) => { let s = 0, m = 0; for (const u of adj[v]) if (ref(u)) { s += pos[u]; m++; } return m ? s / m : pos[v]; };
  for (let sweep = 0; sweep < 6; sweep++) {
    for (let d = 1; d < rows.length; d++) { rows[d].sort((a, b) => bary(a, u => depth[u] === d - 1) - bary(b, u => depth[u] === d - 1) || a - b); place(rows[d]); }
    for (let d = rows.length - 2; d >= 1; d--) { rows[d].sort((a, b) => bary(a, u => depth[u] === d + 1) - bary(b, u => depth[u] === d + 1) || a - b); place(rows[d]); }
  }
  if (unreach.length) { unreach.sort((a, b) => a - b); place(unreach); }
  return { rows, unreach, pos };
};

/* =====================================================================
 * PERBAIKAN JALUR (animasi isovist): titik di dalam dinding/kolom dan ruas yang menembus dinding.
 * Memakai isian grid VGA sebagai "lantai yang bisa dilalui". Semua langkah terbuka dan diuji.
 * ===================================================================== */
/* ruas a–b menyentuh/menembus salah satu dinding? (menyentuh ujung dinding juga dihitung) */
Geo.segHitsWalls = function (ax, ay, bx, by, walls, eps) {
  const e = eps == null ? 1e-9 : eps;
  for (let k = 0, n = walls.length >> 2; k < n; k++) if (segTouch(walls, k, ax, ay, bx, by, e)) return true;
  return false;
};
/* pusat sel terisi terdekat dari titik (x, y), dicari sampai radius maxR (satuan gambar) */
Geo.nearestFilled = function (g, filled, x, y, maxR) {
  const { w, h, x0, y0, s } = g;
  const ci = Math.floor((x - x0) / s), cj = Math.floor((y - y0) / s), R = Math.ceil(maxR / s);
  let best = -1, bd = Infinity;
  for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
    const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= w || j >= h) continue;
    const c = j * w + i; if (!filled[c]) continue;
    const d = Math.hypot(x0 + (i + 0.5) * s - x, y0 + (j + 0.5) * s - y);
    if (d < bd && d <= maxR) { bd = d; best = c; }
  }
  return best < 0 ? null : { c: best, x: x0 + ((best % w) + 0.5) * s, y: y0 + (((best / w) | 0) + 0.5) * s, d: bd };
};
/* rute terpendek antar dua sel terisi: A* pada sel terisi, 8 tetangga, sambungan tidak boleh menyentuh
   dinding (aturan isian VGA), biaya = jarak antarpusat sel, heuristik = jarak oktil. Hasil: daftar sel. */
Geo.gridRoute = function (g, blocked, filled, c0, c1) {
  const { w, h } = g, n = w * h;
  if (!filled[c0] || !filled[c1]) return null;
  if (c0 === c1) return [c0];
  const cut = Geo.linkBlocked(g, blocked);
  const gs = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const i1 = c1 % w, j1 = (c1 / w) | 0, R2 = Math.SQRT2;
  const hfun = (c) => { const dx = Math.abs(c % w - i1), dy = Math.abs(((c / w) | 0) - j1); return Math.max(dx, dy) + (R2 - 1) * Math.min(dx, dy); };
  // antrean prioritas (binary heap)
  const hc = [], hf = [];
  const push = (c, f) => { hc.push(c); hf.push(f); let i = hc.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= hf[i]) break; [hc[p], hc[i]] = [hc[i], hc[p]]; [hf[p], hf[i]] = [hf[i], hf[p]]; i = p; } };
  const pop = () => { const top = hc[0], lc = hc.pop(), lf = hf.pop(); if (hc.length) { hc[0] = lc; hf[0] = lf; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hc.length && hf[l] < hf[m]) m = l; if (r < hc.length && hf[r] < hf[m]) m = r; if (m === i) break; [hc[m], hc[i]] = [hc[i], hc[m]]; [hf[m], hf[i]] = [hf[i], hf[m]]; i = m; } } return top; };
  gs[c0] = 0; push(c0, hfun(c0));
  while (hc.length) {
    const c = pop(); if (done[c]) continue; done[c] = 1;
    if (c === c1) break;
    const i = c % w, j = (c / w) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const nc = nj * w + ni; if (!filled[nc] || done[nc] || cut(c, nc)) continue;
      const ng = gs[c] + (di && dj ? R2 : 1);
      if (ng < gs[nc]) { gs[nc] = ng; from[nc] = c; push(nc, ng + hfun(nc)); }
    }
  }
  if (!done[c1]) return null;
  const path = []; for (let c = c1; c >= 0; c = from[c]) { path.push(c); if (c === c0) break; }
  return path.reverse();
};
/* meluruskan rute sel ("string pulling"): dari titik sekarang, lompat ke titik rute terjauh yang bisa
   dicapai lurus tanpa menyentuh dinding. Hasil: titik belok (tanpa titik awal dan akhir). */
Geo.pullString = function (pts, walls) {
  const out = []; let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && Geo.segHitsWalls(pts[i][0], pts[i][1], pts[j][0], pts[j][1], walls)) j--;
    if (j < pts.length - 1) out.push(pts[j]);
    i = j;
  }
  return out;
};
/* perbaiki jalur: (1) titik yang tidak berada di sel terisi (mis. di dalam kolom/dinding) dipindah ke pusat
   sel terisi terdekat (≤ maxMove); (2) ruas yang menembus dinding diganti rute lewat sel terisi yang sudah
   diluruskan. Ruas yang tidak bisa diperbaiki (tak ada rute) dilaporkan. */
Geo.fixPath = function (P, g, blocked, filled, walls, maxMove) {
  const { w, x0, y0, s } = g;
  const cellOf = (p) => { const i = Math.floor((p[0] - x0) / s), j = Math.floor((p[1] - y0) / s); return i < 0 || j < 0 || i >= w || j >= g.h ? -1 : j * w + i; };
  const pts = P.map(p => [p[0], p[1]]), moved = [], failed = [], fixed = [];
  pts.forEach((p, k) => {
    const c = cellOf(p);
    if (c >= 0 && filled[c]) return;
    const q = Geo.nearestFilled(g, filled, p[0], p[1], maxMove);
    if (q) { p[0] = q.x; p[1] = q.y; moved.push(k); }
  });
  const crosses = (a, b) => {
    for (let k = 0, n = walls.length >> 2; k < n; k++) {
      const o = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      const cx = walls[4 * k], cy = walls[4 * k + 1], dx = walls[4 * k + 2], dy = walls[4 * k + 3];
      const d1 = o(a[0], a[1], b[0], b[1], cx, cy), d2 = o(a[0], a[1], b[0], b[1], dx, dy), d3 = o(cx, cy, dx, dy, a[0], a[1]), d4 = o(cx, cy, dx, dy, b[0], b[1]);
      if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    }
    return false;
  };
  const out = [pts[0]], added = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    if (crosses(a, b)) {
      const ca = cellOf(a), cb = cellOf(b);
      const route = ca >= 0 && cb >= 0 ? Geo.gridRoute(g, blocked, filled, ca, cb) : null;
      if (route) {
        const cen = route.map(c => [x0 + ((c % w) + 0.5) * s, y0 + (((c / w) | 0) + 0.5) * s]);
        const way = Geo.pullString([a].concat(cen.slice(1, -1), [b]), walls);
        for (const q of way) { out.push([q[0], q[1]]); added.push(out.length - 1); }
        fixed.push(i);
      } else failed.push(i);
    }
    out.push(b);
  }
  return { pts: out, moved, fixed, failed, added };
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
  // Orientasi garis seperti depthmapX (genlib/p2dpoly.cpp, konstruktor Line): titik awal = ujung dengan x lebih kecil,
  // bila x sama = ujung dengan y lebih kecil. Segmen dinomori dari titik awal itu, dan arah maju/mundur segmen
  // mengikutinya. Penelusuran jalur mengunjungi tetangga menurut nomor segmen, sehingga pada jalur kembar
  // (Tulip bin sedikit, topologis, peta besar) urutan ini menentukan jalur mana yang mendapat hitungan Choice.
  // Sebelum 1.17.0 segmen dinomori dari titik awal gambar → Choice bisa berbeda dari depthmapX (validasi Tahap B).
  lines = Geo.orientLinesLikeDepthmap(lines);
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
    // depthmapX makeSegmentMap: garis tanpa sambungan tidak menghasilkan segmen (dipakai all-line map)
    if (opt.dropIsolated && !tp.length) continue;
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
  let S1 = new Float64Array(segs), P1 = Int32Array.from(parent), info = null;
  // garis yang ikut unlink tidak digabung, agar pemutusan sambungan tetap merujuk garis yang sama
  const fixed = un && un.size ? new Set([...un].flatMap(k => k.split(',').map(Number))) : null;
  const mergeOn = opt.merge != null && opt.merge >= 0;
  if (mergeOn) {
    const r = Geo.mergeChains(S1, P1, jt, opt.merge, fixed);
    info = { eps: opt.merge, pieces: S1.length >> 2, segs: r.segs.length >> 2, joined: r.joined, chains: r.chains };
    S1 = r.segs; P1 = r.parent;
  }
  const G = Geo.segmentGraph(S1, P1, jt, un);
  G.mergeInfo = info;
  // berapa sambungan yang BISA digabung bila opsi gabung belum dipakai (untuk petunjuk ke pengguna)
  if (!mergeOn && opt.probe != null && opt.probe >= 0) G.probe = Geo.mergeChains(S1, P1, jt, opt.probe, fixed).joined;
  return G;
};

/* salinan garis dengan ujung ditukar bila perlu: (x1 < x2) atau (x1 = x2 dan y1 <= y2), seperti depthmapX */
Geo.orientLinesLikeDepthmap = function (lines) {
  const L = Float64Array.from(lines);
  for (let i = 0; i < L.length; i += 4) {
    const ax = L[i], ay = L[i + 1], bx = L[i + 2], by = L[i + 3];
    if (ax > bx || (ax === bx && ay > by)) { L[i] = bx; L[i + 1] = by; L[i + 2] = ax; L[i + 3] = ay; }
  }
  return L;
};

/* ---------- simpul ujung ruas ----------
   Ujung-ujung ruas yang berjarak <= jt (per sumbu) dianggap satu simpul. Dipakai bersama oleh graf
   segmen dan penggabungan potongan, sehingga keduanya melihat sambungan yang persis sama. */
Geo.endpointNodes = function (segs, jt) {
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
  for (let s = 0; s < N; s++) for (let e = 0; e < 2; e++) {
    const id = findNode(segs[4 * s + 2 * e], segs[4 * s + 2 * e + 1]);
    endNode[2 * s + e] = id; nodes[id].ends.push(2 * s + e);
  }
  return { nodes, endNode };
};

/* ---------- Douglas–Peucker (1973) ----------
   Menandai (keep[i] = 1) titik i0..i1 yang dipertahankan. Untuk setiap rentang a..b dicari titik di
   antaranya yang terjauh dari ruas a–b; bila jaraknya > eps, titik itu dipertahankan dan rentang
   dibelah dua. Jaminan: setiap titik yang dibuang berjarak <= eps dari ruas yang menggantikannya. */
Geo.dpKeep = function (xs, ys, i0, i1, eps, keep) {
  keep[i0] = 1; keep[i1] = 1;
  const stack = [i0, i1];
  while (stack.length) {
    const b = stack.pop(), a = stack.pop();
    let dmax = -1, k = -1;
    for (let i = a + 1; i < b; i++) {
      const d = ptSegDist(xs[i], ys[i], xs[a], ys[a], xs[b], ys[b])[0];
      if (d > dmax) { dmax = d; k = i; }
    }
    if (k >= 0 && dmax > eps) { keep[k] = 1; stack.push(a, k, k, b); }
  }
  return keep;
};

/* ---------- gabungkan potongan garis yang bersambung lurus ----------
   Data as jalan (mis. OpenStreetMap) sering memecah satu jalan lurus menjadi beberapa potongan:
   jalan OSM dibagi di setiap titik (node) — tempat label/jembatan berubah, ujung jalan setapak, dsb.
   Setiap potongan lalu menjadi segmen sendiri, padahal tidak ada persimpangan di sana.
   1. Titik sambung SEMU = simpul tempat tepat 2 ujung potongan bertemu (tidak ada garis lain).
      Persimpangan (>= 3 ujung) dan ujung buntu (1 ujung) tidak pernah digabung.
   2. Potongan yang tersambung lewat titik semu dirangkai menjadi satu rantai (polyline).
   3. Rantai disederhanakan dengan Douglas–Peucker, simpangan maks. eps (satuan gambar):
      titik belok yang menyimpang <= eps dibuang, belokan nyata (> eps) tetap menjadi batas segmen.
   4. Rantai tertutup (lingkaran) dibelah di titik terjauh dari titik awal; bila hasilnya < 3 ruas,
      lingkaran dibiarkan apa adanya.
   Kolom "Axial Line Ref" segmen gabungan = nomor garis potongan pertamanya.
   fixed: Set nomor garis induk yang tidak boleh digabung. eps < 0: hanya hitung titik semu.
   eps boleh berupa larik per potongan (sejak 1.23.0, simpangan per kelas jalan): satu rantai memakai nilai terkecil
   di antara potongannya, sehingga jalan sempit yang tersambung ke jalan lebar tidak ikut diluruskan berlebihan. */
Geo.mergeChains = function (segs, parent, jt, eps, fixed) {
  const N = segs.length >> 2;
  const { nodes, endNode } = Geo.endpointNodes(segs, jt);
  const mate = new Int32Array(2 * N).fill(-1);
  let pseudo = 0;
  for (const nd of nodes) {
    if (nd.ends.length !== 2) continue;
    const e1 = nd.ends[0], e2 = nd.ends[1], a = e1 >> 1, b = e2 >> 1;
    if (a === b) continue;
    if (fixed && (fixed.has(parent[a]) || fixed.has(parent[b]))) continue;
    mate[e1] = e2; mate[e2] = e1; pseudo++;
  }
  const epsArr = eps != null && typeof eps === 'object' ? eps : null;
  if (!epsArr && (eps == null || eps < 0)) return { pseudo };
  const tol0 = epsArr ? 0 : Math.max(eps, jt);
  const visited = new Uint8Array(N);
  const out = [], outP = [];
  let chains = 0, joined = 0;
  const px = e => segs[4 * (e >> 1) + 2 * (e & 1)], py = e => segs[4 * (e >> 1) + 2 * (e & 1) + 1];
  const walk = (e0) => {
    const xs = [px(e0)], ys = [py(e0)], ps = [], sIdx = [];
    let e = e0, f;
    for (;;) {
      const s = e >> 1; visited[s] = 1;
      f = e ^ 1; xs.push(px(f)); ys.push(py(f)); ps.push(parent[s]); sIdx.push(s);
      const nx = mate[f];
      if (nx < 0 || visited[nx >> 1]) break;
      e = nx;
    }
    const m = ps.length, keep = new Uint8Array(m + 1);
    let tolE = tol0;
    if (epsArr) { let mn = Infinity; for (const s of sIdx) mn = Math.min(mn, epsArr[s] >= 0 ? epsArr[s] : 0); tolE = Math.max(mn, jt); }
    const closed = m >= 2 && endNode[e0] === endNode[f];
    if (closed) {
      let k = 1, dm = -1;
      for (let i = 1; i < m; i++) { const d = Math.hypot(xs[i] - xs[0], ys[i] - ys[0]); if (d > dm) { dm = d; k = i; } }
      Geo.dpKeep(xs, ys, 0, k, tolE, keep); Geo.dpKeep(xs, ys, k, m, tolE, keep);
      let c = 0; for (let i = 0; i <= m; i++) c += keep[i];
      if (c < 4) keep.fill(1);
    } else Geo.dpKeep(xs, ys, 0, m, tolE, keep);
    let a = 0, n = 0;
    for (let i = 1; i <= m; i++) if (keep[i]) { out.push(xs[a], ys[a], xs[i], ys[i]); outP.push(ps[a]); a = i; n++; }
    joined += m - n; if (m > 1) chains++;
  };
  // rantai terbuka dimulai dari ujung yang bukan titik semu (persimpangan atau ujung buntu)
  for (let s = 0; s < N; s++) for (let e = 2 * s; e <= 2 * s + 1; e++) if (!visited[s] && mate[e] < 0) walk(e);
  // sisanya lingkaran tertutup yang semua simpulnya titik semu
  for (let s = 0; s < N; s++) if (!visited[s]) walk(2 * s);
  return { segs: new Float64Array(out), parent: Int32Array.from(outP), pseudo, joined, chains };
};
/* sambungan di titik ujung yang berimpit (toleransi jt) */
Geo.segmentGraph = function (segs, parent, jt, unlinks) {
  const N = segs.length >> 2;
  const { nodes } = Geo.endpointNodes(segs, jt);
  const len = new Float64Array(N);
  for (let s = 0; s < N; s++) len[s] = Math.hypot(segs[4 * s + 2] - segs[4 * s], segs[4 * s + 3] - segs[4 * s + 1]);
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

/* ---------- isovist eksak dari satu titik ----------
   Algoritma (sama persis dengan properti isovist per sel VGA di worker.js, isoPoly + isoMeasures):
   1. Kotak batas = kotak denah (diperluas bila titik di luar), ditambah 4 garis tepi kotak sebagai
      penghalang, sehingga sinar yang tidak mengenai dinding berhenti di tepi kotak (seperti depthmapX).
   2. Dari titik, sinar ditembakkan ke setiap ujung dinding dengan sudut a − ε, a, a + ε (ε = 10⁻⁶ rad),
      lalu diurutkan menurut sudut. Titik tumbukan sinar terdekat (castRay) menjadi simpul poligon isovist.
   3. Ukuran: luas & titik berat (rumus shoelace), keliling, kekompakan 4πA/P², oklusivitas (panjang tepi
      "radial" yang tidak berimpit dengan dinding), radial maks (jarak simpul terjauh), radial min (jarak
      terdekat ke tepi poligon), drift (jarak & arah dari titik ke titik berat, derajat berlawanan jarum jam
      dari sumbu x).
   cache (opsional): objek kosong untuk menyimpan grid dinding antar-pemanggilan (animasi isovist). */
Geo.isovist = function (px, py, segs, bbox, cache) {
  const x0 = Math.min(bbox.x0, px), y0 = Math.min(bbox.y0, py), x1 = Math.max(bbox.x1, px), y1 = Math.max(bbox.y1, py);
  const pad = Math.max(x1 - x0, y1 - y0) * 1e-3 + 1e-6;
  const bb = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  const key = bb.x0 + ',' + bb.y0 + ',' + bb.x1 + ',' + bb.y1 + ',' + segs.length;
  let C = cache && cache.segs === segs && cache.key === key ? cache.C : null;
  if (!C) {
    C = isoPrep(segs, bb);   // dinding dipecah di silangan + indeks ujung (worker.js)
    if (cache) { cache.segs = segs; cache.key = key; cache.C = C; }
  }
  const r = isoAutoMeasures(C, px, py);   // metode sama dengan properti isovist sel VGA (cepat untuk denah besar)
  const pts = new Array(r.m);
  for (let i = 0; i < r.m; i++) pts[i] = [C.xs[i], C.ys[i]];
  const ang = r.driftAng * Math.PI / 180;
  return {
    pts, area: r.area, perimeter: r.per, compactness: r.per > 0 ? 4 * Math.PI * r.area / (r.per * r.per) : NaN,
    occlusivity: r.occ, maxRadial: r.maxr, minRadial: r.minr, drift: r.driftMag, driftAngle: r.driftAng,
    centroid: [px + r.driftMag * Math.cos(ang), py + r.driftMag * Math.sin(ang)]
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
/* ---------- koordinat lokasi untuk laporan (1.16.0) ----------
   Geo.toUTM: lintang/bujur WGS 84 → UTM (zona, belahan, easting, northing dalam meter).
   Rumus deret Transverse Mercator: Snyder, J. P. (1987). Map Projections — A Working Manual.
   USGS Professional Paper 1395, hlm. 60–64 (pers. 8-9 s.d. 8-10, 3-21). k0 = 0,9996, false easting
   500.000 m, false northing 10.000.000 m di belahan selatan. Elipsoid WGS 84: a = 6.378.137 m,
   f = 1/298,257223563. Ketelitian < 1 mm di dalam zona (diuji terhadap PROJ/pyproj). Pengecualian zona
   Norwegia/Svalbard ikut ditangani. */
Geo.utmZone = function (lon, lat) {
  let z = Math.floor((lon + 180) / 6) + 1;
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;
  if (lat >= 72 && lat < 84) { if (lon >= 0 && lon < 9) z = 31; else if (lon >= 9 && lon < 21) z = 33; else if (lon >= 21 && lon < 33) z = 35; else if (lon >= 33 && lon < 42) z = 37; }
  return Math.min(60, Math.max(1, z));
};
Geo.toUTM = function (lon, lat, zone) {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const z = zone || Geo.utmZone(lon, lat), lon0 = (z - 1) * 6 - 180 + 3, d = Math.PI / 180;
  const ph = lat * d, sn = Math.sin(ph), cs = Math.cos(ph), tn = Math.tan(ph);
  const N = a / Math.sqrt(1 - e2 * sn * sn), T = tn * tn, C = ep2 * cs * cs, A = cs * (lon - lon0) * d;
  const e4 = e2 * e2, e6 = e4 * e2;
  const M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * ph - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * ph)
    + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * ph) - (35 * e6 / 3072) * Math.sin(6 * ph));
  const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let y = k0 * (M + N * tn * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) y += 10000000;
  return { zone: z, hemi: lat < 0 ? 'S' : 'N', easting: x, northing: y, epsg: (lat < 0 ? 32700 : 32600) + z };
};
/* derajat desimal → derajat-menit-detik, mis. 7°47′33,36″ LS / S (lat = true untuk lintang) */
Geo.dms = function (v, isLat, en, dec) {
  const h = isLat ? (v < 0 ? (en ? 'S' : 'LS') : (en ? 'N' : 'LU')) : (v < 0 ? (en ? 'W' : 'BB') : (en ? 'E' : 'BT'));
  const p = Math.pow(10, dec == null ? 2 : dec);
  let t = Math.round(Math.abs(v) * 3600 * p) / p;
  const D = Math.floor(t / 3600); t -= D * 3600; const Mi = Math.floor(t / 60); const Sx = t - Mi * 60;
  const sec = Sx.toFixed(dec == null ? 2 : dec); return `${D}°${String(Mi).padStart(2, '0')}′${(Sx < 10 ? '0' : '') + (en ? sec : sec.replace('.', ','))}″ ${h}`;
};
// rentang parameter t ∈ [0, 1] ruas yang berada di dalam kotak b = [x0, y0, x1, y1] (Liang–Barsky); [t0, t1] atau null
Geo.clipT = function (x1, y1, x2, y2, b) {
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  const P = [-dx, dx, -dy, dy], Q = [x1 - b[0], b[2] - x1, y1 - b[1], b[3] - y1];
  for (let i = 0; i < 4; i++) {
    if (P[i] === 0) { if (Q[i] < 0) return null; continue; }
    const r = Q[i] / P[i];
    if (P[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [t0, t1];
};
// potong ruas ke kotak (Liang–Barsky); kembalikan [x1,y1,x2,y2] atau null
Geo.clipSeg = function (x1, y1, x2, y2, b) {
  const t = Geo.clipT(x1, y1, x2, y2, b); if (!t) return null;
  const dx = x2 - x1, dy = y2 - y1;
  return [x1 + t[0] * dx, y1 + t[0] * dy, x1 + t[1] * dx, y1 + t[1] * dy];
};
/* 1.21.0 — "Lengkapi peta OSM yang ada": bagian ruas yang berada di LUAR semua kotak rects ([x0,y0,x1,y1]).
   Ruas di dalam area lama dibuang agar gambar lama tidak ditimpa dan tidak ada garis ganda; potongan < minLen
   (bawaan 1 mm) diabaikan. Titik potong memakai rumus Liang–Barsky yang sama dengan pemotongan impor OSM. */
Geo.clipOutsideRects = function (segs, rects, minLen) {
  minLen = minLen == null ? 1e-3 : minLen;
  const out = [];
  for (let k = 0; k + 3 < segs.length; k += 4) {
    const x1 = segs[k], y1 = segs[k + 1], x2 = segs[k + 2], y2 = segs[k + 3], dx = x2 - x1, dy = y2 - y1;
    const iv = [];
    for (const b of rects) { const t = Geo.clipT(x1, y1, x2, y2, b); if (t && t[1] > t[0]) iv.push(t); }
    if (!iv.length) { out.push(x1, y1, x2, y2); continue; }
    iv.sort((a, b) => a[0] - b[0]);
    const keep = []; let t = 0;
    for (const [a, b] of iv) { if (a > t) keep.push([t, a]); if (b > t) t = b; }
    if (t < 1) keep.push([t, 1]);
    const L = Math.hypot(dx, dy);
    for (const [a, b] of keep) if ((b - a) * L >= minLen)
      out.push(a === 0 ? x1 : x1 + a * dx, a === 0 ? y1 : y1 + a * dy, b === 1 ? x2 : x1 + b * dx, b === 1 ? y2 : y1 + b * dy);
  }
  return out;
};
/* 1.21.0 — tempelkan ujung ruas segs ke ujung ruas ref yang berjarak ≤ tol (grid hash), agar jalan yang
   melintasi batas area lama/baru tersambung persis (selisih pembulatan ±1e-9 m antar-kotak lintang/bujur).
   Mengubah segs di tempat; hasil = jumlah titik yang ditempelkan. */
Geo.snapEnds = function (segs, ref, tol) {
  tol = tol || 5e-3;
  const cell = tol * 2, H = new Map(), key = (i, j) => i + ',' + j;
  for (let k = 0; k + 1 < ref.length; k += 2) {
    const i = Math.floor(ref[k] / cell), j = Math.floor(ref[k + 1] / cell), kk = key(i, j);
    if (!H.has(kk)) H.set(kk, []); H.get(kk).push(k);
  }
  let n = 0;
  for (let k = 0; k + 1 < segs.length; k += 2) {
    const x = segs[k], y = segs[k + 1], i = Math.floor(x / cell), j = Math.floor(y / cell);
    let best = -1, bd = tol;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const r of H.get(key(i + a, j + b)) || []) {
      const d = Math.hypot(ref[r] - x, ref[r + 1] - y); if (d <= bd) { bd = d; best = r; }
    }
    if (best >= 0 && (ref[best] !== x || ref[best + 1] !== y)) { segs[k] = ref[best]; segs[k + 1] = ref[best + 1]; n++; }
  }
  return n;
};
/* kategori: fungsi tag -> kunci kategori (atau null) */
Geo.OSM_CATS = {
  major: { layer: 'OSM_JALAN_UTAMA', role: 'axial', color: 1, label: 'Jalan utama: arteri, kolektor, lokal (OSM primary, secondary, tertiary)' },
  minor: { layer: 'OSM_JALAN_LINGKUNGAN', role: 'axial', color: 2, label: 'Jalan lingkungan & servis (OSM residential, service)' },
  foot: { layer: 'OSM_JALUR_PEJALAN', role: 'axial', color: 3, label: 'Jalur pejalan kaki & sepeda' },
  building: { layer: 'OSM_BANGUNAN', role: 'wall', color: 8, label: 'Bangunan' },
  water: { layer: 'OSM_AIR', role: 'ignore', color: 5, label: 'Sungai & badan air' },
  rail: { layer: 'OSM_REL', role: 'ignore', color: 9, label: 'Rel kereta' },
  green: { layer: 'OSM_TAMAN', role: 'ignore', color: 3, label: 'Taman & ruang hijau' },
  /* 1.25.0: bukan data OSM — bangunan Google Open Buildings (Geo.GOB); diunduh terpisah, tidak lewat Overpass */
  gob: { layer: 'GOOGLE_BANGUNAN', role: 'wall', color: 30, label: 'Bangunan Google Open Buildings' }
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
/* level jalan OSM: +1 jembatan/jalan layang, −1 terowongan/underpass, 0 di muka tanah.
   Tag bridge=* / tunnel=* (selain "no") atau layer=* (wiki.openstreetmap.org/wiki/Key:layer). Hanya untuk jalan. */
Geo.osmLevel = function (cat, t) {
  if (!t || !['major', 'minor', 'foot'].includes(cat)) return 0;
  if (t.bridge && t.bridge !== 'no') return 1;
  if (t.tunnel && t.tunnel !== 'no' && t.tunnel !== 'building_passage') return -1;
  const l = parseInt(t.layer, 10);
  return isFinite(l) && l !== 0 ? Math.sign(l) : 0;
};
/* level layer untuk pemeriksa jaringan: properti level (impor OSM) atau dari nama layer */
/* kelas jalan OSM (sejak 1.23.0). Tag highway=* di OSM menyatakan FUNGSI jalan, bukan lebarnya.
   Padanan fungsi jalan Indonesia dan lebar tipikal di bawah adalah PERKIRAAN aplikasi (bisa diubah pengguna di panel
   Periksa & rapikan); "eps" = simpangan gabung bawaan ≈ setengah lebar tipikal, supaya garis lurus hasil gabungan tetap
   berada di dalam badan jalan. Bila jalan punya tag width=* (lebar terukur) di OSM, setengah nilai itu yang dipakai. */
Geo.ROAD_CLASSES = [
  { k: 'arteri', layer: 'OSM_JALAN_UTAMA', color: '#ff4d4d', label: 'Jalan arteri', osm: 'motorway, trunk, primary', hw: ['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link'], width: '10–14', eps: 6 },
  { k: 'kolektor', layer: 'OSM_JALAN_KOLEKTOR', color: '#c77dff', label: 'Jalan kolektor', osm: 'secondary', hw: ['secondary', 'secondary_link'], width: '8–10', eps: 5 },
  { k: 'lokal', layer: 'OSM_JALAN_LOKAL', color: '#4dabf7', label: 'Jalan lokal', osm: 'tertiary', hw: ['tertiary', 'tertiary_link'], width: '7–8', eps: 4 },
  { k: 'lingkungan', layer: 'OSM_JALAN_LINGKUNGAN', color: '#ffe14d', label: 'Jalan lingkungan', osm: 'residential, unclassified, living_street, road', hw: ['residential', 'unclassified', 'living_street', 'road'], width: '5–7', eps: 3 },
  { k: 'servis', layer: 'OSM_JALAN_SERVIS', color: '#e8eef7', label: 'Jalan servis / akses', osm: 'service', hw: ['service'], width: '3–5', eps: 2 },
  { k: 'pejalan', layer: 'OSM_JALUR_PEJALAN', color: '#4dff6a', label: 'Jalur pejalan kaki, sepeda & gang', osm: 'footway, path, pedestrian, steps, cycleway, track, corridor', hw: ['pedestrian', 'footway', 'path', 'steps', 'cycleway', 'corridor', 'track'], width: '1,5–3', eps: 1 }
];
Geo.roadClassOfHw = function (hw) { return Geo.ROAD_CLASSES.find(c => c.hw.includes(hw)) || null; };
Geo.roadClass = function (k) { return Geo.ROAD_CLASSES.find(c => c.k === k) || null; };
/* kelas jalan sebuah layer: properti L.cls (OSM sejak 1.23.0), atau dari nama layer OSM lama */
Geo.layerClass = function (L) {
  if (!L) return null;
  if (L.cls && Geo.roadClass(L.cls)) return L.cls;
  const n = String(L.name || '').toUpperCase().replace(/ \(RAPI\)$/, '').replace(/_(JEMBATAN|TEROWONGAN)$/, '');
  const c = Geo.ROAD_CLASSES.find(c => c.layer === n);
  return c ? c.k : null;
};
/* lebar terukur dari tag OSM width=* / est_width=* dalam meter (NaN bila tidak ada atau bukan meter) */
Geo.osmWidth = function (t) {
  for (const key of ['width', 'est_width']) {
    const v = t && t[key]; if (!v) continue;
    const m = String(v).trim().replace(',', '.').match(/^([0-9]+(?:\.[0-9]+)?)\s*(m|meter|meters)?$/i);
    if (m) { const w = parseFloat(m[1]); if (w > 0 && w <= 100) return w; }
  }
  return NaN;
};
Geo.layerLevel = function (L) {
  if (L && (L.level === 1 || L.level === -1)) return L.level;
  const n = String((L && L.name) || '').toUpperCase();
  if (/JEMBATAN|BRIDGE|LAYANG|FLYOVER|VIADU/.test(n)) return 1;
  if (/TEROWONGAN|TUNNEL|UNDERPASS/.test(n)) return -1;
  return 0;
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
  const add = (cat, geom, lv, tags) => {
    if (!geom || geom.length < 2) return;
    const C = Geo.OSM_CATS[cat];
    // jalan: satu layer per kelas jalan (tag highway), lihat Geo.ROAD_CLASSES
    const RC = ['major', 'minor', 'foot'].includes(cat) && tags ? Geo.roadClassOfHw(tags.highway) : null;
    // jembatan/terowongan disimpan di layer sendiri (…_JEMBATAN / …_TEROWONGAN) agar pemeriksa jaringan
    // tahu bahwa persilangannya dengan jalan lain BUKAN simpang (lihat netcheck.js, Geo.layerLevel)
    const name = (RC ? RC.layer : C.layer) + (lv > 0 ? '_JEMBATAN' : lv < 0 ? '_TEROWONGAN' : '');
    if (!layers.has(name)) layers.set(name, Object.assign({ name, segs: [], color: RC ? RC.color : C.color, role: C.role, level: lv || 0 }, RC ? { cls: RC.k, wid: [] } : {}));
    const LL = layers.get(name), out = LL.segs;
    const w = RC ? Geo.osmWidth(tags) : NaN;
    let prev = null;
    for (const p of geom) {
      if (!p || !isFinite(p.lat) || !isFinite(p.lon)) { prev = null; continue; }
      const q = Geo.lonLatToLocal(p.lon, p.lat, o);
      if (prev && (prev[0] !== q[0] || prev[1] !== q[1])) {
        const c = Geo.clipSeg(prev[0], prev[1], q[0], q[1], box);
        if (c && (c[0] !== c[2] || c[1] !== c[3])) { out.push(c[0], c[1], c[2], c[3]); if (LL.wid) LL.wid.push(w); }
      }
      prev = q;
    }
  };
  for (const el of (json && json.elements) || []) {
    const cat = Geo.osmCategory(el.tags);
    if (!cat || !cats.has(cat)) continue;
    if (el.type === 'way') { add(cat, el.geometry, Geo.osmLevel(cat, el.tags), el.tags); counts[cat] = (counts[cat] || 0) + 1; }
    else if (el.type === 'relation' && Array.isArray(el.members)) {
      for (const m of el.members) if (m.type === 'way' && m.geometry) add(cat, m.geometry, 0, el.tags);
      counts[cat] = (counts[cat] || 0) + 1;
    }
  }
  for (const [k, L] of layers) if (!L.segs.length) layers.delete(k);
  return { layers, geographic: true, origin: o, counts, osm: true, units: 6,
    ctx: Geo.osmContext ? Geo.osmContext(json && json.elements, o, bb) : null };   // 1.27.0: nama jalan & tinggi bangunan untuk Presentasi 3D (present3d.js)
};

/* ---------- 1.25.0: Google Open Buildings (bangunan hasil deteksi citra satelit) ----------
   Sumber: Google Open Buildings v3 (Sirko dkk., 2021; https://sites.research.google/open-buildings/), lisensi CC BY 4.0.
   Aplikasi membacanya dari salinan berformat FlatGeobuf yang disusun VIDA di Source Cooperative
   (https://source.coop/vida/google-microsoft-open-buildings, lisensi ODbL v1.0): berkas per negara dengan indeks
   ruang (packed Hilbert R-tree), sehingga browser cukup mengambil potongan berkas di dalam kotak area (HTTP Range),
   tanpa server perantara. Server Google sendiri tidak mengizinkan akses langsung dari browser (tanpa CORS) dan
   berkasnya berupa CSV gzip ratusan MB per sel S2. */
Geo.GOB = {
  layer: 'GOOGLE_BANGUNAN', role: 'wall', color: 30,
  /* berkas per negara (kode ISO 3 huruf); IDN = Indonesia */
  url: iso => `https://data.source.coop/vida/google-microsoft-open-buildings/flatgeobuf/by_country/country_iso=${iso}/${iso}.fgb`,
  confMin: 0.65,   // ambang terendah yang dirilis Google v3 (presisi ±80%); 0,70 ±85%, 0,75 ±90% (lihat FAQ Open Buildings)
  attr: 'Google Open Buildings (CC BY 4.0) via VIDA/Source Cooperative (ODbL)'
};
/* fitur GeoJSON (Polygon/MultiPolygon, [bujur, lintang]) → poligon bangunan Google.
   Hanya bf_source = "google" (berkas VIDA juga memuat bangunan Microsoft) dan confidence ≥ minConf.
   Hasil: [{ id, rings: [[[lon, lat], …], …], conf, area }] */
Geo.gobPolys = function (features, minConf) {
  const out = [], mc = minConf == null ? Geo.GOB.confMin : minConf;
  for (const f of features || []) {
    const p = f && f.properties || {};
    if (p.bf_source && p.bf_source !== 'google') continue;
    const c = p.confidence == null ? null : +p.confidence;
    if (c != null && c < mc - 1e-12) continue;
    const g = f.geometry; if (!g) continue;
    const rings = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? [].concat(...g.coordinates) : null;
    if (!rings || !rings.length) continue;
    out.push({ id: f.id, rings, conf: c, area: p.area_in_meters == null ? null : +p.area_in_meters });
  }
  return out;
};
/* cincin poligon bangunan OSM ([[lon, lat], …]) dari elemen Overpass "out geom" (way & relation building) */
Geo.osmBuildingRings = function (elements) {
  const out = [];
  const ring = geom => { const r = (geom || []).filter(p => p && isFinite(p.lat) && isFinite(p.lon)).map(p => [p.lon, p.lat]); if (r.length >= 3) out.push(r); };
  for (const el of elements || []) {
    if (Geo.osmCategory(el.tags) !== 'building') continue;
    if (el.type === 'way') ring(el.geometry);
    else if (el.type === 'relation' && Array.isArray(el.members)) for (const m of el.members) if (m.type === 'way' && m.role !== 'inner') ring(m.geometry);
  }
  return out;
};
/* titik di dalam cincin (ray casting, aturan genap-ganjil) */
Geo.pointInRing = function (x, y, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
/* titik berat luas cincin (rumus shoelace); cincin tanpa luas → rata-rata titik */
Geo.ringCentroid = function (r) {
  let a = 0, cx = 0, cy = 0;
  const x0 = r[0][0], y0 = r[0][1];   // digeser ke titik pertama agar presisi lintang/bujur terjaga
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0] - x0, yi = r[i][1] - y0, xj = r[j][0] - x0, yj = r[j][1] - y0, f = xj * yi - xi * yj;
    a += f; cx += (xj + xi) * f; cy += (yj + yi) * f;
  }
  if (Math.abs(a) < 1e-30) { let sx = 0, sy = 0; for (const p of r) { sx += p[0]; sy += p[1]; } return [sx / r.length, sy / r.length]; }
  return [x0 + cx / (3 * a), y0 + cy / (3 * a)];
};
/* mode "OSM dilengkapi Google": bangunan Google dibuang bila tumpang tindih dengan bangunan OSM, yaitu
   titik berat bangunan Google ada di dalam bangunan OSM, ATAU titik berat bangunan OSM ada di dalam bangunan Google.
   Pencarian dipercepat dengan kisi ±0,0005° (±55 m). Hasil: { kept, dropped } */
Geo.gobDropOverlap = function (gPolys, osmRings) {
  if (!osmRings || !osmRings.length) return { kept: gPolys.slice(), dropped: 0 };
  const C = 0.0005, key = (i, j) => i + ',' + j, grid = new Map();
  const put = (bx0, by0, bx1, by1, v) => {
    for (let i = Math.floor(bx0 / C); i <= Math.floor(bx1 / C); i++) for (let j = Math.floor(by0 / C); j <= Math.floor(by1 / C); j++) {
      const k = key(i, j); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(v);
    }
  };
  const bbox = r => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of r) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return [x0, y0, x1, y1]; };
  const O = osmRings.map(r => ({ r, b: bbox(r), c: Geo.ringCentroid(r) }));
  O.forEach(o => put(o.b[0], o.b[1], o.b[2], o.b[3], o));
  const kept = []; let dropped = 0;
  for (const g of gPolys) {
    const outer = g.rings[0], gb = bbox(outer), gc = Geo.ringCentroid(outer), seen = new Set();
    let hit = false;
    for (let i = Math.floor(gb[0] / C); i <= Math.floor(gb[2] / C) && !hit; i++) for (let j = Math.floor(gb[1] / C); j <= Math.floor(gb[3] / C) && !hit; j++) {
      for (const o of grid.get(key(i, j)) || []) {
        if (seen.has(o)) continue; seen.add(o);
        if (o.b[2] < gb[0] || o.b[0] > gb[2] || o.b[3] < gb[1] || o.b[1] > gb[3]) continue;
        if (Geo.pointInRing(gc[0], gc[1], o.r) || Geo.pointInRing(o.c[0], o.c[1], outer)) { hit = true; break; }
      }
    }
    if (hit) dropped++; else kept.push(g);
  }
  return { kept, dropped };
};
/* poligon Google → layer garis (meter lokal, titik asal o), dipotong ke bbox [s, w, n, e] seperti data OSM */
Geo.gobToLayer = function (polys, o, bb) {
  const sw = Geo.lonLatToLocal(bb[1], bb[0], o), ne = Geo.lonLatToLocal(bb[3], bb[2], o), box = [sw[0], sw[1], ne[0], ne[1]];
  const segs = [];
  for (const g of polys) for (const r of g.rings) {
    let prev = null;
    for (const p of r) {
      const q = Geo.lonLatToLocal(p[0], p[1], o);
      if (prev && (prev[0] !== q[0] || prev[1] !== q[1])) {
        const c = Geo.clipSeg(prev[0], prev[1], q[0], q[1], box);
        if (c && (c[0] !== c[2] || c[1] !== c[3])) segs.push(c[0], c[1], c[2], c[3]);
      }
      prev = q;
    }
  }
  return { name: Geo.GOB.layer, segs, color: Geo.GOB.color, role: Geo.GOB.role, level: 0 };
};

/* ---------- teks / CSV: x1,y1,x2,y2 per baris ---------- */
Geo.parseLinesText = function (text, fname) {
  const segs = [];
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;   // baris komentar (mis. parameter analisis)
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

/* =====================================================================
 * GIF ANIMASI (GIF89a) — untuk animasi isovist. Semua langkah terbuka di sini:
 * 1. Palet: median cut (Heckbert 1982) pada histogram warna 15 bit (5 bit per kanal R, G, B) dari
 *    piksel contoh beberapa bingkai → paling banyak 256 warna; warna palet = rata-rata berbobot kotak.
 * 2. Pemetaan: tiap piksel → warna palet terdekat (jarak Euclid RGB), hasilnya di-cache per kotak 15 bit.
 * 3. Bingkai ke-2 dst. hanya menyimpan persegi yang berubah dari bingkai sebelumnya (disposal = biarkan).
 * 4. Kompresi LZW standar GIF (kode variabel 3–12 bit, kode clear saat tabel 4096 kode penuh).
 * ===================================================================== */
Geo.gifPalette = function (samples, maxColors, stride) {
  maxColors = Math.max(2, Math.min(256, maxColors || 256)); stride = Math.max(1, stride || 1);
  const cnt = new Float64Array(32768), sr = new Float64Array(32768), sg = new Float64Array(32768), sb = new Float64Array(32768);
  for (const px of samples) {
    for (let i = 0; i < px.length; i += 4 * stride) {
      const r = px[i], g = px[i + 1], b = px[i + 2], k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      cnt[k]++; sr[k] += r; sg[k] += g; sb[k] += b;
    }
  }
  const bins = []; for (let k = 0; k < 32768; k++) if (cnt[k] > 0) bins.push(k);
  if (!bins.length) bins.push(0), cnt[0] = 1;
  const ch = (k, c) => (c === 0 ? k >> 10 : c === 1 ? (k >> 5) & 31 : k & 31);
  const boxInfo = list => {
    let lo = [31, 31, 31], hi = [0, 0, 0], n = 0;
    for (const k of list) { for (let c = 0; c < 3; c++) { const v = ch(k, c); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } n += cnt[k]; }
    const rng = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], axis = rng[0] >= rng[1] && rng[0] >= rng[2] ? 0 : rng[1] >= rng[2] ? 1 : 2;
    return { list, n, axis, range: rng[axis] };
  };
  const boxes = [boxInfo(bins)];
  while (boxes.length < maxColors) {
    // kotak yang dipecah: rentang terlebar × banyak piksel (bisa dipecah = berisi > 1 kotak warna)
    let bi = -1, best = -1;
    for (let i = 0; i < boxes.length; i++) { const B = boxes[i]; if (B.list.length < 2 || B.range === 0) continue; const sc = B.range * Math.sqrt(B.n); if (sc > best) { best = sc; bi = i; } }
    if (bi < 0) break;
    const B = boxes[bi], ax = B.axis;
    B.list.sort((a, b) => ch(a, ax) - ch(b, ax));
    let half = B.n / 2, acc = 0, cut = 1;
    for (let i = 0; i < B.list.length - 1; i++) { acc += cnt[B.list[i]]; if (acc >= half) { cut = i + 1; break; } cut = i + 1; }
    boxes.splice(bi, 1, boxInfo(B.list.slice(0, cut)), boxInfo(B.list.slice(cut)));
  }
  const n = boxes.length, pal = new Uint8Array(n * 3);
  boxes.forEach((B, i) => {
    let r = 0, g = 0, b = 0, w = 0;
    for (const k of B.list) { r += sr[k]; g += sg[k]; b += sb[k]; w += cnt[k]; }
    pal[3 * i] = Math.round(r / w); pal[3 * i + 1] = Math.round(g / w); pal[3 * i + 2] = Math.round(b / w);
  });
  return { pal, n };
};
/* pemeta RGBA → indeks palet (cache per kotak 15 bit; jarak dihitung dari pusat kotak) */
Geo.gifIndexer = function (pal, n) {
  const lut = new Int16Array(32768).fill(-1);
  return function (rgba, out) {
    for (let i = 0, j = 0; j < out.length; i += 4, j++) {
      const k = ((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3);
      let c = lut[k];
      if (c < 0) {
        const r = ((k >> 10) << 3) + 4, g = (((k >> 5) & 31) << 3) + 4, b = ((k & 31) << 3) + 4;
        let bd = Infinity;
        for (let q = 0; q < n; q++) { const dr = pal[3 * q] - r, dg = pal[3 * q + 1] - g, db = pal[3 * q + 2] - b, d = dr * dr + dg * dg + db * db; if (d < bd) { bd = d; c = q; } }
        lut[k] = c;
      }
      out[j] = c;
    }
    return out;
  };
};
/* persegi terkecil yang memuat semua piksel yang berubah (null bila sama persis) */
Geo.gifDiffRect = function (prev, cur, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const o = y * w; let rowHit = false;
    for (let x = 0; x < w; x++) if (prev[o + x] !== cur[o + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; rowHit = true; }
    if (rowHit) { if (y < y0) y0 = y; y1 = y; }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
};
/* LZW GIF: keluaran = byte "ukuran kode minimum" + sub-blok ≤ 255 byte + terminator 0 */
Geo.gifLZW = function (idx, minCode) {
  const clear = 1 << minCode, eoi = clear + 1;
  let codeSize = minCode + 1, next = eoi + 1;
  // tabel kode dipakai ulang antar-bingkai; "stamp" menandai entri yang berlaku (tanpa perlu dikosongkan)
  const T = Geo._lzw || (Geo._lzw = { tab: new Int32Array(4096 << 8), stamp: new Int32Array(4096 << 8), gen: 0 });
  const tab = T.tab, stamp = T.stamp;
  let gen = ++T.gen;
  let buf = new Uint8Array(Math.max(1024, idx.length + 64)), p = 0, cur = 0, shift = 0;
  const put = byte => { if (p >= buf.length) { const nb = new Uint8Array(buf.length * 2); nb.set(buf); buf = nb; } buf[p++] = byte; };
  const emit = c => { cur |= c << shift; shift += codeSize; while (shift >= 8) { put(cur & 255); cur >>>= 8; shift -= 8; } };
  emit(clear);
  let pre = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i], key = (pre << 8) | k;
    if (stamp[key] === gen) { pre = tab[key]; continue; }
    emit(pre);
    if (next === 4096) { emit(clear); gen = ++T.gen; next = eoi + 1; codeSize = minCode + 1; }
    else { if (next >= (1 << codeSize)) codeSize++; tab[key] = next++; stamp[key] = gen; }
    pre = k;
  }
  emit(pre); emit(eoi);
  if (shift > 0) put(cur & 255);
  const nBlk = Math.ceil(p / 255), out = new Uint8Array(1 + p + nBlk + 1);
  let o = 0; out[o++] = minCode;
  for (let s = 0; s < p; s += 255) { const len = Math.min(255, p - s); out[o++] = len; out.set(buf.subarray(s, s + len), o); o += len; }
  out[o++] = 0;
  return out;
};
/* penulis GIF: frame(indeks bingkai penuh w×h, jeda dalam 1/100 detik) → bagian berkas (array Uint8Array) */
Geo.GifWriter = function (w, h, pal, n, opt) {
  opt = opt || {};
  const bits = Math.max(1, Math.ceil(Math.log2(Math.max(2, n)))), size = 1 << bits;
  const parts = []; let total = 0, prev = null, frames = 0;
  const push = a => { parts.push(a); total += a.length; };
  const u16 = v => [v & 255, (v >> 8) & 255];
  push(new Uint8Array([71, 73, 70, 56, 57, 97, ...u16(w), ...u16(h), 0xF0 | (bits - 1), 0, 0]));
  const gct = new Uint8Array(size * 3); gct.set(pal.subarray(0, n * 3)); push(gct);
  if (opt.loop !== false) push(new Uint8Array([0x21, 0xFF, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, ...u16(opt.repeat || 0), 0]));
  const minCode = Math.max(2, bits);
  return {
    frame(idx, delay) {
      let r = prev ? Geo.gifDiffRect(prev, idx, w, h) : { x: 0, y: 0, w, h };
      if (!r) r = { x: 0, y: 0, w: 1, h: 1 };
      let sub = idx;
      if (r.w !== w || r.h !== h) { sub = new Uint8Array(r.w * r.h); for (let y = 0; y < r.h; y++) sub.set(idx.subarray((r.y + y) * w + r.x, (r.y + y) * w + r.x + r.w), y * r.w); }
      push(new Uint8Array([0x21, 0xF9, 4, 1 << 2, ...u16(Math.max(2, Math.round(delay || 10))), 0, 0]));
      push(new Uint8Array([0x2C, ...u16(r.x), ...u16(r.y), ...u16(r.w), ...u16(r.h), 0]));
      push(Geo.gifLZW(sub, minCode));
      prev = Uint8Array.from(idx); frames++;
      return r;
    },
    finish() { push(new Uint8Array([0x3B])); return parts; },
    get size() { return total; },
    get frames() { return frames; }
  };
};

if (typeof module !== 'undefined') { module.exports = Geo; Geo.Stat = Stat; }   // Node (uji): statistik ikut diekspor
