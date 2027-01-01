// Uji mesin analisis di Node
const W = require('../src/worker.js');
global.buildSegGrid = W.buildSegGrid; global.castRay = W.castRay; global.isoPoly = W.isoPoly; global.isoMeasures = W.isoMeasures; global.dValue = W.dValue;
['isoPolyMeasures', 'isoSplitWalls', 'isoPrep', 'isoFast', 'isoFastMeasures', 'isoAutoMeasures', 'isoRefMeasures', 'raySeg'].forEach(k => { global[k] = W[k]; });
const Geo = require('../src/geom.js');
const { Tasks, integrationHH } = W;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('GAGAL:', msg); } };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));

// ---------- helper: brute force LOS ----------
function segInter(ax, ay, bx, by, cx, cy, dx, dy) {
  const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const o1 = o(ax, ay, bx, by, cx, cy), o2 = o(ax, ay, bx, by, dx, dy), o3 = o(cx, cy, dx, dy, ax, ay), o4 = o(cx, cy, dx, dy, bx, by);
  const e = 1e-12;
  const sgn = v => (v > e ? 1 : v < -e ? -1 : 0);
  if (sgn(o1) * sgn(o2) < 0 && sgn(o3) * sgn(o4) < 0) return true;
  const onSeg = (px, py, qx, qy, rx, ry) => Math.min(px, qx) - 1e-12 <= rx && rx <= Math.max(px, qx) + 1e-12 && Math.min(py, qy) - 1e-12 <= ry && ry <= Math.max(py, qy) + 1e-12;
  if (sgn(o1) === 0 && onSeg(ax, ay, bx, by, cx, cy)) return true;
  if (sgn(o2) === 0 && onSeg(ax, ay, bx, by, dx, dy)) return true;
  if (sgn(o3) === 0 && onSeg(cx, cy, dx, dy, ax, ay)) return true;
  if (sgn(o4) === 0 && onSeg(cx, cy, dx, dy, bx, by)) return true;
  return false;
}

function setupVGA(walls, s, seedX, seedY) {
  const bb = Geo.bboxOf([walls]);
  const g = Geo.makeGrid(bb, s);
  const blocked = Geo.blockCells(g, walls);
  const filled = new Uint8Array(g.w * g.h);
  Geo.floodFill(g, blocked, filled, Math.floor((seedX - g.x0) / s), Math.floor((seedY - g.y0) / s));
  const cellGrid = []; for (let k = 0; k < filled.length; k++) if (filled[k]) cellGrid.push(k);
  let i0 = 1e9, j0 = 1e9, i1 = -1, j1 = -1;
  for (const k of cellGrid) { const i = k % g.w, j = (k / g.w) | 0; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
  return { g, blocked, filled, cellGrid: Int32Array.from(cellGrid), n: cellGrid.length, i0, j0, i1, j1 };
}

// ---------- Uji 1: matriks visibilitas vs brute force ----------
{
  const rnd = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const walls = [0, 0, 20, 0, 20, 0, 20, 15, 20, 15, 0, 15, 0, 15, 0, 0,
    5, 5, 9, 5, 12, 3, 12, 11, 3, 10, 8, 13, 14.5, 8, 17, 9.5, 6, 2, 6, 3.5, 10, 10, 10, 10.5];
  // beberapa dinding acak tambahan
  for (let k = 0; k < 6; k++) { const x = 1 + rnd() * 18, y = 1 + rnd() * 13, a = rnd() * Math.PI, L = 0.5 + rnd() * 3; walls.push(x, y, Math.min(19.9, Math.max(0.1, x + L * Math.cos(a))), Math.min(14.9, Math.max(0.1, y + L * Math.sin(a)))); }
  const segs = new Float64Array(walls);
  const V = setupVGA(segs, 0.5, 1.1, 1.1);
  const { g, n } = V;
  const ctx = Tasks.vis.init({ n, w: g.w, s: g.s, x0: g.x0, y0: g.y0, i0: V.i0, j0: V.j0, i1: V.i1, j1: V.j1, cellGrid: V.cellGrid, segs });
  const t0 = Date.now();
  const { rows } = Tasks.vis.run(ctx, 0, n);
  console.log(`vis: n=${n}, ${Date.now() - t0} ms`);
  const Wd = (n + 31) >>> 5;
  let mism = 0, total = 0;
  const cx = f => g.x0 + ((V.cellGrid[f] % g.w) + 0.5) * g.s, cy = f => g.y0 + (((V.cellGrid[f] / g.w) | 0) + 0.5) * g.s;
  for (let a = 0; a < n; a += 3) for (let b = 0; b < n; b++) {
    if (a === b) continue;
    let blocked = false;
    for (let k = 0; k < segs.length; k += 4) if (segInter(cx(a), cy(a), cx(b), cy(b), segs[k], segs[k + 1], segs[k + 2], segs[k + 3])) { blocked = true; break; }
    const bit = (rows[a * Wd + (b >>> 5)] >>> (b & 31)) & 1;
    total++;
    if (bit !== (blocked ? 0 : 1)) mism++;
  }
  console.log(`vis brute-force: ${mism} beda dari ${total} pasangan`);
  ok(mism === 0, 'matriks visibilitas harus sama dengan brute force');
  // simetri
  let asym = 0;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const x = (rows[a * Wd + (b >>> 5)] >>> (b & 31)) & 1, y = (rows[b * Wd + (a >>> 5)] >>> (a & 31)) & 1;
    if (x !== y) asym++;
  }
  ok(asym === 0, 'matriks harus simetris, asym=' + asym);

  // ---------- Uji 2: ukuran VGA vs BFS naif ----------
  const vctx = Tasks.vga.init({ matrix: rows, n, W: Wd, radius: -1, local: true, global: true });
  const t1 = Date.now();
  const R = Tasks.vga.run(vctx, 0, n);
  console.log(`vga measures: ${Date.now() - t1} ms`);
  const adj = Array.from({ length: n }, (_, a) => { const l = []; for (let b = 0; b < n; b++) if ((rows[a * Wd + (b >>> 5)] >>> (b & 31)) & 1) l.push(b); return l; });
  let bad = 0;
  for (let s = 0; s < n; s += 7) {
    const d = new Int32Array(n).fill(-1); d[s] = 0; const q = [s];
    for (let h = 0; h < q.length; h++) for (const v of adj[q[h]]) if (d[v] < 0) { d[v] = d[q[h]] + 1; q.push(v); }
    let td = 0, nc = 0; for (const v of q) { td += d[v]; nc++; }
    if (Math.abs(R.md[s] * (R.nc[s] - 1) - td) > 1e-6 || R.nc[s] !== nc) bad++;
    if (!(isNaN(R.integ[s]) && isNaN(integrationHH(td, nc))) && !near(R.integ[s], integrationHH(td, nc))) bad++;
    // clustering exact
    const k = adj[s].length; let sum = 0;
    const set = new Set(adj[s]);
    for (const v of adj[s]) for (const w of adj[v]) if (set.has(w)) sum++;
    const cc = k > 1 ? sum / (k * (k - 1)) : NaN;
    if (!(isNaN(cc) && isNaN(R.clust[s])) && !near(cc, R.clust[s], 1e-9)) { bad++; if (bad < 5) console.log('clust', s, cc, R.clust[s]); }
    if (k > 256 && !near(cc, R.clust[s], 1e-9)) { bad++; console.log('clust', cc, R.clust[s]); }
    let ctl = 0; for (const v of adj[s]) ctl += 1 / adj[v].length;
    if (!near(ctl, R.control[s], 1e-9)) bad++;
    const uni = new Set(); for (const v of adj[s]) for (const w of adj[v]) uni.add(w);
    if (k > 1 && !near(R.ctrlab[s], k / uni.size, 1e-9)) bad++;
  }
  ok(bad === 0, 'ukuran VGA cocok dengan BFS naif, bad=' + bad);

  // radius 2
  const vctx2 = Tasks.vga.init({ matrix: rows, n, W: Wd, radius: 2, local: false, global: true });
  const R2 = Tasks.vga.run(vctx2, 0, n);
  let bad2 = 0;
  for (let s = 0; s < n; s += 11) {
    const d = new Int32Array(n).fill(-1); d[s] = 0; const q = [s];
    for (let h = 0; h < q.length; h++) for (const v of adj[q[h]]) if (d[v] < 0) { d[v] = d[q[h]] + 1; q.push(v); }
    let td = 0, nc = 0; for (const v of q) if (d[v] <= 2) { td += d[v]; nc++; }
    if (Math.abs(R2.md[s] * (R2.nc[s] - 1) - td) > 1e-6 || R2.nc[s] !== nc) bad2++;
  }
  ok(bad2 === 0, 'VGA radius 2');

  // isovist props sanity: sel di ruang kosong
  const px = new Float64Array(n), py = new Float64Array(n);
  for (let f = 0; f < n; f++) { px[f] = cx(f); py[f] = cy(f); }
  const ictx = Tasks.iso.init({ segs, bbox: Geo.bboxOf([segs]), px, py });
  const I = Tasks.iso.run(ictx, 0, n);
  ok(I.area.every(a => a > 0 && a <= 300.01), 'luas isovist dalam batas ruang 20x15');
  // bandingkan dengan isovist eksak di beberapa titik
  let maxErr = 0;
  for (let f = 0; f < n; f += 37) {
    const ex = Geo.isovist(px[f], py[f], segs, Geo.bboxOf([segs]));
    maxErr = Math.max(maxErr, Math.abs(ex.area - I.area[f]) / ex.area);
  }
  console.log('isovist sel vs titik eksak max rel err:', maxErr.toFixed(6));
  ok(maxErr < 1e-12, 'isovist per sel = isovist eksak');
  // semua ukuran alat isovist titik identik dengan properti isovist per sel VGA (algoritma sama)
  let badIso = 0; const cacheIso = {};
  for (let f = 0; f < n; f += 7) {
    const ex = Geo.isovist(px[f], py[f], segs, Geo.bboxOf([segs]), f % 2 ? cacheIso : undefined);
    const pairs = [[ex.area, I.area[f]], [ex.perimeter, I.perim[f]], [ex.compactness, I.compact[f]], [ex.maxRadial, I.maxr[f]], [ex.minRadial, I.minr[f]], [ex.occlusivity, I.occ[f]], [ex.drift, I.drift[f]], [ex.driftAngle, I.driftAng[f]]];
    if (pairs.some(([a, b]) => !near(a, b, 1e-12))) { badIso++; if (badIso < 3) console.log('iso beda', f, pairs); }
  }
  ok(badIso === 0, 'alat isovist titik = properti isovist sel VGA (semua ukuran), beda=' + badIso);
  // radial min = jarak terdekat ke tepi poligon (bukan ke simpul): periksa dengan brute force
  { const ex = Geo.isovist(px[100], py[100], segs, Geo.bboxOf([segs]));
    let dmin = Infinity; const P = ex.pts;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; dmin = Math.min(dmin, Geo.ptSegDist(px[100], py[100], a[0], a[1], b[0], b[1])[0]); }
    ok(near(ex.minRadial, dmin, 1e-9), 'radial min = jarak ke tepi isovist'); }
}

// ---------- Uji 3: axial rantai 5 garis ----------
{
  // A-B-C-D-E berantai (zigzag)
  const lines = new Float64Array([0, 0, 10, 0, 9, -1, 9, 10, 8, 9, 20, 9, 19, 10, 19, -5, 18, -4, 30, -4]);
  const { st, adj } = Geo.axialGraph(lines, 0);
  ok(st[5] === 8, 'chain edges 8 (4 pasang), got ' + st[5]);
  const c = Tasks.axial.init({ N: 5, adjStart: st, adj, radii: [-1, 1], choice: true, choiceMode: 'exact' });
  const R = Tasks.axial.run(c, 0, 5);
  // TD dari C (indeks 2): 1+1+2+2 = 6
  ok(R.td[0][2] === 6 && R.nc[0][2] === 5, 'TD C');
  ok(R.td[0][0] === 10, 'TD A = 1+2+3+4');
  const ch = R.choice[0].map(v => v / 2); // exact = pasangan berurutan; /2 = tak berurutan
  ok(ch[2] === 4 && ch[1] === 3 && ch[0] === 0, 'choice rantai: ' + Array.from(ch));
  ok(R.nc[1][2] === 3 && R.td[1][2] === 2, 'radius 1');
  // HH integration A: md = 2.5, ra = 2*(1.5)/3=1, D5
  const k = 5, D = 2 * (k * (Math.log2((k + 2) / 3) - 1) + 1) / ((k - 1) * (k - 2));
  ok(near(integrationHH(10, 5), D / 1), 'integrasi HH');
}

// ---------- Uji 4: segmen ----------
{
  // salib: dua garis berpotongan -> 4 segmen
  const sm = Geo.buildSegmentMap(new Float64Array([-10, 0, 10, 0, 0, -10, 0, 10]), { tol: 0, stubPct: 0, split: true });
  ok(sm.N === 4, 'salib 4 segmen, got ' + sm.N);
  const c = Tasks.seg.init({ N: sm.N, len: sm.len, outStart: sm.outStart, outTo: sm.outTo, outW: sm.outW, inStart: sm.inStart, inFrom: sm.inFrom, inW: sm.inW, outX: sm.outX, inX: sm.inX, parent: sm.parent, radii: [-1], choice: true });
  const R = Tasks.seg.run(c, 0, sm.N);
  for (let s = 0; s < 4; s++) ok(near(R.td[0][s], 2) && R.nc[0][s] === 4, 'salib TD=2 NC=4 seg ' + s + ' td=' + R.td[0][s]);
  ok(R.choice[0].every(v => v === 0), 'salib choice 0');

  // stub: garis menjulur sedikit melewati persimpangan -> dihapus
  const sm2 = Geo.buildSegmentMap(new Float64Array([-1, 0, 10, 0, 0, -1, 0, 10]), { tol: 0, stubPct: 0.4, split: true });
  ok(sm2.N === 2, 'stub dihapus: ' + sm2.N);

  // persegi (loop 4 sisi)
  const sq = Geo.buildSegmentMap(new Float64Array([0, 0, 10, 0, 10, 0, 10, 10, 10, 10, 0, 10, 0, 10, 0, 0]), { tol: 0, stubPct: 0, split: true });
  ok(sq.N === 4, 'persegi 4');
  const c2 = Tasks.seg.init({ N: sq.N, len: sq.len, outStart: sq.outStart, outTo: sq.outTo, outW: sq.outW, inStart: sq.inStart, inFrom: sq.inFrom, inW: sq.inW, outX: sq.outX, inX: sq.inX, parent: sq.parent, radii: [-1, 15], choice: true, choiceMode: 'exact' });
  const R2 = Tasks.seg.run(c2, 0, sq.N);
  for (let s = 0; s < 4; s++) {
    ok(near(R2.td[0][s], 1 + 1 + 2), 'persegi TD=4: ' + R2.td[0][s]);
    ok(near(R2.choice[0][s] / 2, 0.5), 'persegi choice 0.5: ' + R2.choice[0][s] / 2);
    // radius metrik 15: tetangga (jarak 5+5=10) masuk, seberang (5+10+5=20) tidak
    ok(R2.nc[1][s] === 3 && near(R2.td[1][s], 2), 'persegi R15 NC=3: ' + R2.nc[1][s]);
  }
  // rantai lurus 3 segmen: choice tengah = 1
  const ch3 = Geo.segmentGraph(new Float64Array([0, 0, 1, 0, 1, 0, 2, 0, 2, 0, 3, 0]), new Int32Array([0, 1, 2]), 1e-9);
  const c3 = Tasks.seg.init({ N: 3, len: ch3.len, outStart: ch3.outStart, outTo: ch3.outTo, outW: ch3.outW, inStart: ch3.inStart, inFrom: ch3.inFrom, inW: ch3.inW, outX: ch3.outX, inX: ch3.inX, parent: ch3.parent, radii: [-1], choice: true, choiceMode: 'exact' });
  const R3 = Tasks.seg.run(c3, 0, 3);
  ok(near(R3.choice[0][1] / 2, 1) && R3.choice[0][0] === 0, 'rantai lurus choice: ' + Array.from(R3.choice[0]));
  ok(near(R3.td[0][0], 0), 'rantai lurus TD 0');
  // grid 3x3 jalan: dua rute setara -> pembagian choice
}

// ---------- Uji 4b: gabungkan potongan as jalan segaris (Douglas–Peucker) ----------
{
  const runSeg = (sm) => { const c = Tasks.seg.init({ N: sm.N, len: sm.len, outStart: sm.outStart, outTo: sm.outTo, outW: sm.outW, inStart: sm.inStart, inFrom: sm.inFrom, inW: sm.inW, outX: sm.outX, inX: sm.inX, parent: sm.parent, radii: [-1, 60], choice: true }); return Tasks.seg.run(c, 0, sm.N); };
  const sorted = a => Array.from(a).map(v => Math.round(v * 1e9) / 1e9).sort((x, y) => x - y);
  // kasus dari lapangan: jalan buntu lurus 126 m terpecah 3 potongan (7,5 m; 0,8 m; 118 m) dekat persimpangan
  const main = [0, -50, 0, 0, 0, 0, 0, 50];
  const split3 = main.concat([0, 0, -7.5, 0, -7.5, 0, -8.3, 0.01, -8.3, 0.01, -126, 0.2]);
  const clean = main.concat([0, 0, -126, 0.2]);
  const raw = Geo.buildSegmentMap(new Float64Array(split3), { tol: 0, split: false, probe: 1 });
  const mg = Geo.buildSegmentMap(new Float64Array(split3), { tol: 0, split: false, merge: 1 });
  const cl = Geo.buildSegmentMap(new Float64Array(clean), { tol: 0, split: false });
  ok(raw.N === 5 && raw.probe === 2, 'tanpa gabung 5 segmen, 2 sambungan bisa digabung: ' + raw.N + ' / ' + raw.probe);
  ok(mg.N === 3 && mg.mergeInfo.joined === 2 && mg.mergeInfo.pieces === 5, 'gabung → 3 segmen: ' + mg.N);
  const Rr = runSeg(raw), Rm = runSeg(mg), Rc = runSeg(cl);
  ok(Math.max(...Rr.choice[0]) > 0 && Rr.choice[0].filter(v => v > 0).length >= 2, 'tanpa gabung: potongan dekat persimpangan mendapat choice > 0');
  for (const k of ['td', 'nc', 'choice']) for (const r of [0, 1]) ok(JSON.stringify(sorted(Rm[k][r])) === JSON.stringify(sorted(Rc[k][r])), `gabung = garis utuh (${k}, radius ${r})`);
  const side = [...Array(mg.N).keys()].find(i => Math.abs(mg.segs[4 * i + 2] + 126) < 1e-9 || Math.abs(mg.segs[4 * i] + 126) < 1e-9);
  ok(side >= 0 && Rm.choice[0][side] === 0 && near(mg.len[side], Math.hypot(126, 0.2)), 'jalan buntu gabungan: satu segmen, choice 0');
  ok(mg.conn[side] === 2, 'jalan buntu tersambung ke 2 potongan jalan utama: ' + mg.conn[side]);

  // tidak ada yang bisa digabung → hasil identik dengan tanpa gabung (salib dipecah di perpotongan)
  const cross = new Float64Array([-10, 0, 10, 0, 0, -10, 0, 10]);
  const a0 = Geo.buildSegmentMap(cross, { tol: 0, split: true }), a1 = Geo.buildSegmentMap(cross, { tol: 0, split: true, merge: 1 });
  ok(JSON.stringify(Array.from(a0.segs)) === JSON.stringify(Array.from(a1.segs)) && JSON.stringify(Array.from(a0.outTo)) === JSON.stringify(Array.from(a1.outTo)), 'tanpa titik semu: identik');

  // busur 90° (r = 50 m) dari 30 potongan + jalan di kedua ujung: belokan nyata dipertahankan
  const arc = [];
  for (let i = 0; i < 30; i++) { const t0 = i / 30 * Math.PI / 2, t1 = (i + 1) / 30 * Math.PI / 2; arc.push(50 * Math.cos(t0), 50 * Math.sin(t0), 50 * Math.cos(t1), 50 * Math.sin(t1)); }
  const arcL = arc.concat([50, 0, 80, 0, 50, 0, 50, -30, 0, 50, 0, 80, 0, 50, -30, 50]);
  for (const eps of [0.2, 1, 5]) {
    const m = Geo.buildSegmentMap(new Float64Array(arcL), { tol: 0, split: false, merge: eps });
    const nArc = m.N - 4;
    // jaminan Douglas–Peucker: setiap titik asli berjarak <= eps dari segmen gabungan
    let worst = 0;
    for (let k = 0; k < arc.length; k += 2) { let d = Infinity; for (let s2 = 0; s2 < m.N; s2++) d = Math.min(d, Geo.ptSegDist(arc[k], arc[k + 1], m.segs[4 * s2], m.segs[4 * s2 + 1], m.segs[4 * s2 + 2], m.segs[4 * s2 + 3])[0]); worst = Math.max(worst, d); }
    ok(worst <= eps + 1e-9 && nArc > 1 && nArc < 30, `busur eps ${eps}: ${nArc} segmen, simpangan maks ${worst.toFixed(3)}`);
    // persimpangan di kedua ujung busur tetap (3 ujung bertemu)
    const ends = Geo.endpointNodes(m.segs, 1e-7).nodes;
    ok(ends.filter(nd => nd.ends.length === 3).length === 2, 'persimpangan ujung busur tetap 2');
    // idempoten: digabung lagi tidak berubah
    const again = Geo.mergeChains(m.segs, m.parent, 1e-7, eps, null);
    ok(again.joined === 0 && again.segs.length === m.segs.length, 'gabung kedua kali tidak mengubah apa pun');
  }
  const m0 = Geo.buildSegmentMap(new Float64Array(arcL), { tol: 0, split: false, merge: 0 });
  ok(m0.N === 34, 'eps 0: busur tidak digabung (34): ' + m0.N);

  // garis yang ikut unlink tidak digabung
  const lk = Geo.buildSegmentMap(new Float64Array(split3), { tol: 0, split: false, merge: 1, unlinks: new Set([Geo.pairKey(4, 0)]) });
  ok(lk.N === 4, 'potongan yang ikut unlink tetap terpisah: ' + lk.N);

  // persegi 8 potongan tanpa garis lain (lingkaran tertutup): sudut-sudut tetap → 4 segmen
  const sq8 = [0, 0, 5, 0, 5, 0, 10, 0, 10, 0, 10, 5, 10, 5, 10, 10, 10, 10, 5, 10, 5, 10, 0, 10, 0, 10, 0, 5, 0, 5, 0, 0];
  const q = Geo.buildSegmentMap(new Float64Array(sq8), { tol: 0, split: false, merge: 1 });
  ok(q.N === 4 && Array.from(q.conn).every(v => v === 2), 'lingkaran persegi → 4 segmen: ' + q.N);
  // segitiga kecil tertutup yang bisa runtuh < 3 ruas dibiarkan apa adanya
  const tri = Geo.buildSegmentMap(new Float64Array([0, 0, 1, 0, 1, 0, 0.5, 0.1, 0.5, 0.1, 0, 0]), { tol: 0, split: false, merge: 5 });
  ok(tri.N === 3, 'lingkaran kecil tidak runtuh: ' + tri.N);
  // "lollipop": batang + lingkaran kembali ke simpul yang sama
  const lol = [0, 0, 10, 0, 10, 0, 20, 0, 20, 0, 20, 10, 20, 10, 15, 10, 15, 10, 10, 10, 10, 10, 10, 0];
  const L1 = Geo.buildSegmentMap(new Float64Array(lol), { tol: 0, split: false, merge: 1 });
  ok(L1.N === 5 && Geo.endpointNodes(L1.segs, 1e-7).nodes.some(nd => nd.ends.length === 3), 'lollipop: simpul pertemuan tetap, 5 segmen: ' + L1.N);
  console.log(`gabung potongan: kasus lapangan 5 → 3 segmen = garis utuh; busur, persegi, unlink, idempoten OK`);
}

// ---------- Uji 4c: J-graph — ruang otomatis dari isian grid + ukuran Hillier ----------
{
  const plan = (gap2) => {
    const W = [0, 0, 15, 0, 0, 5, 15, 5, 0, 0, 0, 5, 15, 0, 15, 5, 5, 0, 5, 2, 5, 3, 5, 5];
    if (gap2 === 1) W.push(10, 0, 10, 2, 10, 3, 10, 5); else W.push(10, 0, 10, 1, 10, 4, 10, 5);
    const walls = new Float64Array(W), g = Geo.makeGrid({ x0: 0, y0: 0, x1: 15, y1: 5 }, 0.25);
    const blocked = Geo.blockCells(g, walls), filled = new Uint8Array(g.w * g.h);
    Geo.floodFill(g, blocked, filled, Math.floor((2.4 - g.x0) / g.s), Math.floor((2.4 - g.y0) / g.s));
    return { walls, g, blocked, filled };
  };
  const P1 = plan(1);
  const R1 = Geo.detectRooms(P1.g, P1.blocked, P1.filled, P1.walls, 1.2);
  const nFill = P1.filled.reduce((a, b) => a + b, 0);
  ok(R1.k === 3, 'tiga ruang dengan pintu 1 m dikenali: ' + R1.k);
  ok(R1.rooms.reduce((a, r) => a + r.cells, 0) === nFill, 'semua sel terisi punya nomor ruang');
  ok(R1.rooms.every(r => r.area > 20 && r.area < 27), 'luas ruang ± 25 m²: ' + R1.rooms.map(r => r.area.toFixed(1)).join(', '));
  ok(R1.rooms[0].lx < R1.rooms[1].lx && R1.rooms[1].lx < R1.rooms[2].lx, 'penomoran kiri → kanan');
  ok(JSON.stringify(R1.edges.map(e => [e.a, e.b])) === '[[0,1],[1,2]]', 'hubungan 1–2 dan 2–3: ' + JSON.stringify(R1.edges.map(e => [e.a, e.b])));
  ok(R1.edges.every(e => e.width >= 0.5 && e.width <= 1.5), 'lebar kontak ≈ lebar pintu: ' + R1.edges.map(e => e.width).join(', '));
  for (let c = 0; c < R1.label.length; c++) if (R1.label[c] >= 0) { const x = P1.g.x0 + ((c % P1.g.w) + 0.5) * P1.g.s; if ((x < 4.5 && R1.label[c] !== 0) || (x > 5.5 && x < 9.5 && R1.label[c] !== 1) || (x > 10.5 && R1.label[c] !== 2)) { ok(false, 'sel di ruang yang salah pada x = ' + x); break; } }
  // bukaan 3 m lebih lebar dari pintu maks. 1,2 m → ruang 2 dan 3 menyatu; dengan pintu maks. 3,5 m terpisah lagi
  const P3 = plan(3);
  ok(Geo.detectRooms(P3.g, P3.blocked, P3.filled, P3.walls, 1.2).k === 2, 'bukaan lebar menyatukan ruang');
  ok(Geo.detectRooms(P3.g, P3.blocked, P3.filled, P3.walls, 3.5).k === 3, 'pintu maks. 3,5 m memisahkan bukaan 3 m');

  // ukuran J-graph pada graf yang bisa dihitung tangan
  const E = (...p) => p.map(([a, b]) => ({ a, b }));
  const path = Geo.jgraph(4, E([0, 1], [1, 2], [2, 3]), 0);
  ok(JSON.stringify(Array.from(path.depth)) === '[0,1,2,3]', 'kedalaman lintasan 0,1,2,3');
  ok(path.td[0] === 6 && near(path.md[0], 2) && near(path.ra[0], 1) && near(dValue(4), 1 / 3) && near(path.rra[0], 3) && near(path.integ[0], 1 / 3), 'TD, MD, RA, RRA, integrasi root lintasan');
  ok(near(path.integ[1], integrationHH(path.td[1], 4)), 'integrasi = rumus HH VGA');
  ok(path.type.join('') === 'abba' && path.rings === 0 && path.maxDepth === 3, 'tipe a/b pada pohon: ' + path.type.join(''));
  const star = Geo.jgraph(4, E([0, 1], [0, 2], [0, 3]), 0);
  ok(near(star.ctrl[0], 3) && near(star.ctrl[1], 1 / 3), 'control value bintang');
  const ring = Geo.jgraph(4, E([0, 1], [1, 2], [2, 3], [3, 0]), 0);
  ok(ring.type.join('') === 'cccc' && ring.rings === 1 && JSON.stringify(Array.from(ring.depth)) === '[0,1,2,1]', 'cincin: tipe c, satu cincin');
  const bow = Geo.jgraph(5, E([0, 1], [1, 2], [2, 0], [0, 3], [3, 4], [4, 0]), 0);
  ok(bow.type.join('') === 'dcccc' && bow.rings === 2, 'dua cincin bersinggungan: pusat tipe d: ' + bow.type.join(''));
  const k4 = Geo.jgraph(4, E([0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]), 2);
  ok(k4.type.join('') === 'dddd' && k4.rings === 3 && near(k4.ringiness, 1), 'K4: semua tipe d, 3 cincin');
  const mix = Geo.jgraph(6, E([0, 1], [1, 2], [2, 0], [2, 3], [3, 4]), 0);
  ok(mix.type.join('') === 'cccba–' && mix.unreach === 1 && mix.comps === 2, 'cincin + ekor + ruang terpisah: ' + mix.type.join(''));
  const L = Geo.jgraphLayout(6, E([0, 1], [1, 2], [2, 0], [2, 3], [3, 4]), mix.depth);
  ok(L.rows.length === 4 && L.rows[0][0] === 0 && L.unreach[0] === 5, 'tata letak per kedalaman');
  console.log(`J-graph: 3 ruang dari isian grid, bukaan lebar menyatu, ukuran HH, tipe a/b/c/d, control OK`);
}

// ---------- Uji 4e: Through Vision, pemisah ruang, convex map, RA (1.28.0) ----------
{
  const fs = require('fs'), path = require('path'), Val = require('../src/validate.js');
  // (1) Through Vision = keluaran depthmapX asli (galeri, sel 1 m)
  const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/dmx_v1_thru_sel1m.json'), 'utf8')).p;
  const dxf = Geo.parseDXF(fs.readFileSync(path.join(__dirname, '../../public/validasi/galeri_dinding.dxf'), 'utf8'));
  const segs = Float64Array.from([].concat(...[...dxf.layers.values()].map(l => Array.from(l.segs || l))));
  const V = setupVGA(segs, 1, 20, 12), { g, n } = V, Wd = (n + 31) >>> 5;
  const { rows } = Tasks.vis.run(Tasks.vis.init({ n, w: g.w, s: g.s, x0: g.x0, y0: g.y0, i0: V.i0, j0: V.j0, i1: V.i1, j1: V.j1, cellGrid: V.cellGrid, segs }), 0, n);
  const T = Tasks.thru.init({ matrix: rows, n, W: Wd, w: g.w, h: g.h, cellGrid: V.cellGrid }), full = Tasks.thru.run(T, 0, n).thru;
  const dm = new Map(F.map(([x, y, v]) => [Math.round(x * 1000) + ',' + Math.round(y * 1000), v]));
  let diff = 0, miss = 0;
  for (let f = 0; f < n; f++) { const c = V.cellGrid[f], v = dm.get(Math.round((g.x0 + (c % g.w + 0.5) * g.s) * 1000) + ',' + Math.round((g.y0 + (((c / g.w) | 0) + 0.5) * g.s) * 1000)); if (v === undefined) miss++; else if (v !== full[f]) diff++; }
  ok(n === F.length && miss === 0 && diff === 0, `Through Vision = depthmapX: ${n} sel, tak cocok ${miss}, beda ${diff}`);
  // dibagi ke beberapa worker lalu dijumlah = sekaligus
  const parts = new Float64Array(n); for (const [a, b] of [[0, 100], [100, 500], [500, n]]) Tasks.thru.run(T, a, b).thru.forEach((v, i) => { parts[i] += v; });
  ok(parts.every((v, i) => v === full[i]), 'Through Vision: jumlah potongan = hasil penuh');
  // validator yang ditulis terpisah
  const nb = u => { const o = []; for (let q = 0; q < n; q++) if ((rows[u * Wd + (q >>> 5)] >>> (q & 31)) & 1) o.push(q); return o; };
  const VT = Val.throughVision({ n, nb, gi: u => V.cellGrid[u] % g.w - 1, gj: u => ((V.cellGrid[u] / g.w) | 0) - 1 });
  ok(VT.every((v, i) => v === full[i]), 'Through Vision: validator independen sama');

  // (2) satu ruang L 6 × 6 m (tanpa kuadran kanan atas), dipisah di x = 3
  const LW = new Float64Array([0, 0, 6, 0, 6, 0, 6, 3, 6, 3, 3, 3, 3, 3, 3, 6, 3, 6, 0, 6, 0, 6, 0, 0]);
  const LV = setupVGA(LW, 0.25, 1.1, 1.1);
  const A = Geo.detectRooms(LV.g, LV.blocked, LV.filled, LW, 1), B = Geo.detectRooms(LV.g, LV.blocked, LV.filled, LW, 1, [[[3, 3.1], [3, -0.1]]]);
  ok(A.k === 1 && B.k === 2 && B.edges.length === 1, `pemisah: ${A.k} → ${B.k} ruang, ${B.edges.length} hubungan`);
  ok(B.rooms.reduce((t, r) => t + r.cells, 0) === A.rooms[0].cells, 'pemisah: jumlah sel tetap');
  ok(Geo.detectRooms(LV.g, LV.blocked, LV.filled, LW, 1, [[[1, 1], [2, 1]]]).k === 1, 'pemisah yang tidak melintasi ruang tidak memisahkan');
  const cv = Geo.roomConvexity(LV.g, A.label, 1)[0], cv2 = Geo.roomConvexity(LV.g, B.label, 2);
  ok(cv > 0.8 && cv < 0.9 && cv2.every(v => near(v, 1)), `kecembungan: L ${cv.toFixed(3)} (hitung tangan 27/31,5 = 0,857), dua persegi ${cv2.map(v => v.toFixed(3))}`);
  const ct = Geo.roomContacts(LV.g, LV.blocked, B.label);
  ok(ct.length === 1 && Math.abs(ct[0].x - 3) <= 0.125 + 1e-9 && ct[0].dx === 1 && near(ct[0].width, 3, 0.1), 'satu bukaan selebar ± 3 m: ' + JSON.stringify(ct));
  const per = Geo.roomOutlines(LV.g, A.label).reduce((t, q) => t + Math.hypot(q[2] - q[0], q[3] - q[1]), 0);
  ok(Math.abs(per - 24) <= 8 * 0.25 + 1e-9, 'keliling garis tepi ± 24 m: ' + per);
  // (3) gambar denah kantor: AB, AC, BD, DE, EF, akar A
  const J = Geo.jgraph(6, [[0, 1], [0, 2], [1, 3], [3, 4], [4, 5]].map(([a, b]) => ({ a, b })), 0);
  ok(Array.from(J.depth).join() === '0,1,1,2,3,4' && near(J.ra[0], 2 * (11 / 5 - 1) / 4), 'contoh kantor: kedalaman dan RA = 2(MD − 1)/(k − 2)');
  console.log(`Through Vision: ${n} sel sama dengan depthmapX; pemisah, kecembungan, bukaan, RA OK`);
}

// ---------- Uji 4d: perbaikan jalur isovist (titik di dalam kolom, ruas menembus dinding) ----------
{
  // dua ruang 5 × 5 m, dinding x = 5 dengan pintu y 2–3; kolom 1 × 1 m di ruang kanan; ruang ketiga tertutup (x 10–15)
  const W = [0, 0, 15, 0, 0, 5, 15, 5, 0, 0, 0, 5, 15, 0, 15, 5, 5, 0, 5, 2, 5, 3, 5, 5, 10, 0, 10, 5,
    7, 3.5, 8, 3.5, 8, 3.5, 8, 4.5, 8, 4.5, 7, 4.5, 7, 4.5, 7, 3.5];
  const walls = new Float64Array(W), g = Geo.makeGrid({ x0: 0, y0: 0, x1: 15, y1: 5 }, 0.25);
  const blocked = Geo.blockCells(g, walls), filled = new Uint8Array(g.w * g.h);
  Geo.floodFill(g, blocked, filled, Math.floor((2.4 - g.x0) / g.s), Math.floor((2.4 - g.y0) / g.s));
  Geo.floodFill(g, blocked, filled, Math.floor((12.4 - g.x0) / g.s), Math.floor((2.4 - g.y0) / g.s));
  const cellOf = (p) => Math.floor((p[1] - g.y0) / g.s) * g.w + Math.floor((p[0] - g.x0) / g.s);
  const crossAny = (P) => { for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < walls.length; k += 4) { const o = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); const [a, b] = [P[i], P[i + 1]]; const d1 = o(a[0], a[1], b[0], b[1], W[k], W[k + 1]), d2 = o(a[0], a[1], b[0], b[1], W[k + 2], W[k + 3]), d3 = o(W[k], W[k + 1], W[k + 2], W[k + 3], a[0], a[1]), d4 = o(W[k], W[k + 1], W[k + 2], W[k + 3], b[0], b[1]); if (d1 * d2 < 0 && d3 * d4 < 0) return i; } return -1; };
  // ruas 1–2 menembus dinding x = 5
  const P = [[2.4, 4.6], [6.2, 4.4]];
  ok(crossAny(P) === 0, 'kasus uji: ruas menembus dinding');
  const F = Geo.fixPath(P, g, blocked, filled, walls, 2);
  ok(F.fixed.length === 1 && !F.failed.length && crossAny(F.pts) < 0, 'ruas diperbaiki lewat pintu: ' + JSON.stringify(F.pts.map(p => p.map(v => +v.toFixed(2)))));
  ok(F.pts.length >= 3 && F.pts.length <= 5 && F.pts[0][0] === 2.4 && F.pts[F.pts.length - 1][0] === 6.2, 'titik awal & akhir tetap, 1–3 titik belok');
  ok(F.pts.slice(1, -1).every(p => filled[cellOf(p)] && p[1] > 1.5 && p[1] < 3.5), 'titik belok di sel terisi dekat pintu');
  ok(F.pts.slice(1, -1).every((p, i, A) => i === A.length - 1 || !Geo.segHitsWalls(p[0], p[1], A[i + 1][0], A[i + 1][1], walls)), 'ruas antartitik belok tidak menyentuh dinding');
  // titik di dalam kolom → pindah ke sel terisi terdekat; jalur lurus tanpa masalah tidak berubah
  const Q = Geo.fixPath([[6, 1], [7.5, 4]], g, blocked, filled, walls, 2);
  ok(Q.moved.length === 1 && Q.moved[0] === 1 && filled[cellOf(Q.pts[1])] && Math.hypot(Q.pts[1][0] - 7.5, Q.pts[1][1] - 4) <= 1.2, 'titik di dalam kolom dipindah: ' + JSON.stringify(Q.pts[1]));
  const ok0 = Geo.fixPath([[1, 1], [4, 4]], g, blocked, filled, walls, 2);
  ok(!ok0.moved.length && !ok0.fixed.length && ok0.pts.length === 2, 'jalur tanpa masalah tidak berubah');
  // ruang tertutup tanpa pintu → dilaporkan, tidak dipaksa
  const X = Geo.fixPath([[7.5, 1], [12.5, 1]], g, blocked, filled, walls, 2);
  ok(X.failed.length === 1 && X.failed[0] === 0, 'ruas ke ruang tertutup dilaporkan gagal');
  // A*: rute sel tidak pernah menembus dinding dan panjangnya minimal (bandingkan Dijkstra brute force)
  const c0 = cellOf([1.1, 4.1]), c1 = cellOf([8.9, 4.4]);
  const R = Geo.gridRoute(g, blocked, filled, c0, c1);
  const cut = Geo.linkBlocked(g, blocked);
  ok(R && R[0] === c0 && R[R.length - 1] === c1 && R.every((c, i) => i === 0 || !cut(R[i - 1], c)), 'rute A* bersambung tanpa menembus dinding');
  const cost = (A) => A.reduce((t, c, i) => i ? t + Math.hypot(c % g.w - A[i - 1] % g.w, ((c / g.w) | 0) - ((A[i - 1] / g.w) | 0)) : 0, 0);
  const dist = new Float64Array(g.w * g.h).fill(Infinity); dist[c0] = 0; const seen = new Uint8Array(g.w * g.h);
  for (;;) { let u = -1, bu = Infinity; for (let c = 0; c < dist.length; c++) if (!seen[c] && dist[c] < bu) { bu = dist[c]; u = c; } if (u < 0 || u === c1) break; seen[u] = 1; const i = u % g.w, j = (u / g.w) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= g.w || nj >= g.h) continue; const v = nj * g.w + ni; if (!filled[v] || cut(u, v)) continue; const nd = bu + (di && dj ? Math.SQRT2 : 1); if (nd < dist[v]) dist[v] = nd; } }
  ok(near(cost(R), dist[c1], 1e-9), `rute A* terpendek: ${cost(R).toFixed(4)} = ${dist[c1].toFixed(4)}`);
  ok(Geo.pullString([[1, 1], [2, 1], [3, 1], [4, 1]], walls).length === 0, 'rute lurus tanpa titik belok');
  console.log('perbaikan jalur: ruas lewat pintu, titik keluar dari kolom, ruang tertutup dilaporkan, A* terpendek OK');
}

// ---------- Uji 4e: isovist cepat (1.9.0) = isovist lengkap, + kasus analitik & regresi ----------
{
  const rnd = (() => { let a = 12345; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const pad = (b) => { const p = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1e-3 + 1e-6; return { x0: b.x0 - p, y0: b.y0 - p, x1: b.x1 + p, y1: b.y1 + p }; };
  const relErr = (a, b, sc) => Math.abs(a - b) / Math.max(sc || 1e-9, Math.abs(b));
  // panjang tepi tersembunyi sejati (brute force): tepi poligon isovist yang TIDAK terletak pada garis dinding mana pun
  const trueOcc = (xs, ys, m, segs) => {
    let occ = 0;
    for (let q = 0; q < m; q++) {
      const q2 = (q + 1) % m, x1 = xs[q], y1 = ys[q], x2 = xs[q2], y2 = ys[q2], L = Math.hypot(x2 - x1, y2 - y1);
      if (L < 1e-9) continue;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; let on = false;
      for (let k = 0; k < segs.length && !on; k += 4) {
        const ax = segs[k], ay = segs[k + 1], ex = segs[k + 2] - ax, ey = segs[k + 3] - ay, l2 = ex * ex + ey * ey; if (l2 < 1e-18) continue;
        const t = ((mx - ax) * ex + (my - ay) * ey) / l2; if (t < -1e-9 || t > 1 + 1e-9) continue;
        if (Math.hypot(ax + t * ex - mx, ay + t * ey - my) < 1e-7 * (1 + Math.hypot(mx, my))) on = true;
      }
      if (!on) occ += L;
    }
    return occ;
  };
  const rotBox = (cx, cy, w, h, a) => { const c = Math.cos(a), s = Math.sin(a), P = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]); const o = []; for (let i = 0; i < 4; i++) o.push(...P[i], ...P[(i + 1) % 4]); return o; };
  const plans = [
    ['bangunan acak tidak bertumpuk', () => { const w = []; for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) if (rnd() < 0.7) w.push(...rotBox(i * 12 + 6, j * 12 + 6, 2 + rnd() * 2.5, 2 + rnd() * 2.5, rnd() * Math.PI)); w.push(0, 0, 120, 0, 120, 0, 120, 120, 120, 120, 0, 120, 0, 120, 0, 0); return w; }],
    ['bangunan bertumpuk (silangan, ala OSM)', () => { const w = []; for (let k = 0; k < 160; k++) w.push(...rotBox(rnd() * 150, rnd() * 150, 1 + rnd() * 6, 1 + rnd() * 6, rnd() * Math.PI)); return w; }],
    // aula besar dengan kolom kecil jarang: kolom jauh berada di dalam baji yang ditutup dinding aula —
    // menguji bahwa sel DI DEPAN dinding penutup tidak pernah dilewati
    ['aula 200 m berkolom kecil jarang', () => { const w = [0, 0, 200, 0, 200, 0, 200, 200, 200, 200, 0, 200, 0, 200, 0, 0]; for (let k = 0; k < 60; k++) w.push(...rotBox(5 + rnd() * 190, 5 + rnd() * 190, 0.15 + rnd() * 0.3, 0.15 + rnd() * 0.3, rnd() * Math.PI)); return w; }]
  ];
  for (const [name, mk] of plans) {
    const walls = Float64Array.from(mk()), bb = pad(Geo.bboxOf([walls])), C = isoPrep(walls, bb);
    let worst = 0, worstOcc = 0, n = 0, tF = 0, tR = 0;
    for (let k = 0; k < 120; k++) {
      const ox = bb.x0 + rnd() * (bb.x1 - bb.x0), oy = bb.y0 + rnd() * (bb.y1 - bb.y0);
      const t0 = process.hrtime.bigint(); const f = isoFastMeasures(C, ox, oy); const fx = Array.from(C.xs.subarray(0, f.m)), fy = Array.from(C.ys.subarray(0, f.m));
      const t1 = process.hrtime.bigint(); const r = isoRefMeasures(C, ox, oy); const t2 = process.hrtime.bigint();
      tF += Number(t1 - t0); tR += Number(t2 - t1); n++;
      const e = Math.max(relErr(f.area, r.area), relErr(f.per, r.per), relErr(f.maxr, r.maxr), relErr(f.minr, r.minr), relErr(f.driftMag, r.driftMag, Math.max(1, r.per)), relErr(f.occ, r.occ, Math.max(1, r.per)));
      worst = Math.max(worst, e);
      worstOcc = Math.max(worstOcc, Math.abs(f.occ - trueOcc(fx, fy, f.m, C.all)));
    }
    console.log(`isovist cepat vs lengkap (${name}, ${walls.length / 4} dinding, ${C.splits} silangan): selisih relatif maks ${worst.toExponential(1)}, oklusivitas vs brute force ${worstOcc.toExponential(1)} m, ${(tR / tF).toFixed(1)}× lebih cepat`);
    ok(worst < 1e-5, `isovist cepat = lengkap (${name}), selisih ${worst}`);
    ok(worstOcc < 1e-6, `oklusivitas = panjang tepi tersembunyi sejati (${name}), selisih ${worstOcc} m`);
  }
  // analitik: ruang 10×10 dengan kolom 2×2 di tengah, titik (2,5)
  {
    const w = [0, 0, 10, 0, 10, 0, 10, 10, 10, 10, 0, 10, 0, 10, 0, 0, 4, 4, 6, 4, 6, 4, 6, 6, 6, 6, 4, 6, 4, 6, 4, 4];
    const g = Geo.isovist(2, 5, w, Geo.bboxOf([w]));
    // bayangan kolom: trapesium dari tepi belakang kolom (x=6, y 4..6) ke dinding x=10: y = 5 ± 4·(1/2)·... lewat sudut (4,4)/(4,6)
    // sinar dari (2,5) lewat (4,4) mengenai x=10 di y = 5 − 4 = 1; lewat (4,6) di y = 9. Bayangan = poligon (4,4)(4,6)… dipotong kolom:
    // daerah tak terlihat = kolom + trapesium (6,4)-(6,6) … (10,9)-(10,1) dengan sisi miring; luasnya = trapesium (4,4)(4,6)(10,9)(10,1) − 0 (kolom sendiri bagian darinya)
    const shadow = 0.5 * (2 + 8) * 6;   // trapesium x 4→10, tinggi bawah 2 dan atas 8
    // toleransi 10⁻⁵ relatif: seperti depthmapX, sinar diarahkan ε = 10⁻⁶ rad di samping setiap sudut, sehingga
    // sudut bayangan bergeser ≈ ε·r (di sini ≈ 10⁻⁵ m) — sifat metode, sama pada metode cepat dan lengkap
    ok(near(g.area, 100 - shadow, 1e-5), `isovist analitik ruang berkolom: luas ${g.area} = ${100 - shadow}`);
    // oklusivitas = dua tepi radial dari sudut kolom (4,4)→(10,1) dan (4,6)→(10,9)
    ok(near(g.occlusivity, 2 * Math.hypot(6, 3), 1e-5), `isovist analitik: oklusivitas ${g.occlusivity} = 2·√45`);
    ok(near(g.maxRadial, Math.hypot(8, 5), 1e-12) && near(g.minRadial, 2, 1e-12), 'isovist analitik: radial maks/min');
  }
  // rentang sudut persegi dari 2 sudut pembatas = rentang dari keempat sudut (atan2 penuh), 50 000 persegi acak
  {
    let bad = 0, n = 0;
    for (let k = 0; k < 50000; k++) {
      const x0 = rnd() * 10 - 5, y0 = rnd() * 10 - 5, x1 = x0 + rnd() * 3 + 0.01, y1 = y0 + rnd() * 3 + 0.01, ox = rnd() * 14 - 7, oy = rnd() * 14 - 7;
      if (ox >= x0 && ox <= x1 && oy >= y0 && oy <= y1) continue; n++;
      const ac = Math.atan2((y0 + y1) / 2 - oy, (x0 + x1) / 2 - ox); let dlo = 0, dhi = 0;
      for (let q = 0; q < 4; q++) { let d = Math.atan2((q < 2 ? y0 : y1) - oy, (q & 1 ? x1 : x0) - ox) - ac; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; dlo = Math.min(dlo, d); dhi = Math.max(dhi, d); }
      const sp = W.isoRectSpan(x0 - ox, x1 - ox, y0 - oy, y1 - oy);
      let dl = sp[0] - (ac + dlo); dl = ((dl % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
      if (Math.abs((sp[1] - sp[0]) - (dhi - dlo)) > 1e-12 || Math.abs(dl) > 1e-12) bad++;
    }
    ok(bad === 0, `rentang sudut persegi (2 sudut pembatas) = 4 sudut: ${bad} beda dari ${n}`);
  }
  // regresi: dinding tepat di tepi kanan/atas kotak grid dulu tidak terdaftar (sinar menembus ruang)
  {
    const w = new Float64Array([0, 0, 40, 0, 40, 0, 40, 40, 40, 40, 0, 40, 0, 40, 0, 0]);
    const G = buildSegGrid(w, { x0: 0, y0: 0, x1: 40, y1: 40 }, 10);
    const hitR = castRay(G, 20, 20, 1, 0, 1e9), hitT = castRay(G, 20, 20, 0, 1, 1e9);
    ok(near(hitR, 20, 1e-12) && near(hitT, 20, 1e-12), `sinar ke dinding tepi kanan/atas kotak grid mengenai dinding (${hitR}, ${hitT})`);
  }
  // dinding yang bersilangan dipecah: titik silang menjadi sudut poligon yang tepat
  {
    const w = new Float64Array([0, 0, 10, 0, 10, 0, 10, 10, 10, 10, 0, 10, 0, 10, 0, 0, 2, 2, 8, 8, 2, 8, 8, 2]);
    const S2 = isoSplitWalls(w, { x0: -1, y0: -1, x1: 11, y1: 11 });
    ok(S2.splits === 1 && S2.segs.length === (4 + 4) * 4, 'silang X dipecah di (5,5) menjadi 4 ruas');
    // dari (5,1) lengan bawah X membentuk huruf V: poligon tepat = (10,0)(10,8/3)(8,2)(5,5)(2,2)(0,8/3)(0,0)
    // luas = persegi 10×2 + segitiga V 9 + dua serpih 2/3 = 30,333…; titik silang (5,5) HARUS menjadi sudut poligon
    const g = Geo.isovist(5, 1, w, Geo.bboxOf([w]));
    ok(near(g.area, 20 + 9 + 4 / 3, 1e-5), `silang X: luas isovist ${g.area} = 30,333…`);
    ok(g.pts.some(p => Math.hypot(p[0] - 5, p[1] - 5) < 1e-9), 'silang X: titik silang (5,5) menjadi sudut poligon');
    ok(near(g.occlusivity, 2 * Math.hypot(2, 2 / 3), 1e-5), `silang X: oklusivitas ${g.occlusivity} = 2·√(4+4/9)`);
  }
}

// ---------- Uji 5: DXF roundtrip ----------
{
  const txt = Geo.writeDXF([{ name: 'DINDING', segs: [0, 0, 10, 0, 10, 0, 10, 5] }, { name: 'AXIAL', segs: [1, 1, 9, 4] }]);
  const r = Geo.parseDXF(txt);
  ok(r.layers.get('DINDING').segs.length === 8 && r.layers.get('AXIAL').segs.length === 4, 'DXF roundtrip');
  // LWPOLYLINE + INSERT
  const dxf = ['0', 'SECTION', '2', 'BLOCKS', '0', 'BLOCK', '8', '0', '2', 'KOTAK', '70', '0', '10', '0', '20', '0', '0', 'LWPOLYLINE', '8', '0', '90', '4', '70', '1', '10', '0', '20', '0', '10', '1', '20', '0', '10', '1', '20', '1', '10', '0', '20', '1', '0', 'ENDBLK', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES', '0', 'INSERT', '8', 'PERABOT', '2', 'KOTAK', '10', '5', '20', '5', '41', '2', '42', '2', '50', '90', '0', 'ARC', '8', 'PINTU', '10', '0', '20', '0', '40', '1', '50', '0', '51', '90', '0', 'ENDSEC', '0', 'EOF'].join('\n');
  const r2 = Geo.parseDXF(dxf);
  const k = r2.layers.get('PERABOT');
  ok(k && k.segs.length === 16, 'INSERT 4 ruas pada layer induk');
  const bb = Geo.bboxOf([k.segs]);
  ok(near(bb.x0, 3, 1e-9) && near(bb.x1, 5, 1e-9) && near(bb.y0, 5, 1e-9) && near(bb.y1, 7, 1e-9), 'transformasi INSERT rotasi 90 skala 2: ' + JSON.stringify(bb));
  ok(r2.layers.get('PINTU').segs.length >= 16, 'ARC ditesselasi');
}

// ---------- Uji 6: merge collinear ----------
{
  const m = Geo.mergeCollinear(new Float64Array([0, 0, 1, 0, 1, 0, 2, 0, 3, 0, 4, 0, 0, 1, 0, 2]), 1e-6);
  ok(m.length === 12, 'merge collinear -> 3 ruas, got ' + m.length / 4);
}

// ---------- Uji 7: kecocokan dengan depthmapX resmi (nilai rujukan dari depthmapXcli 0.8.0) ----------
{
  // RNG pafrand
  let g = 1n; const M = 0x71A7FA85n, C = 0xF5E958B9n, MASK = (1n << 64n) - 1n;
  const r = new W.PafRand(1); let okR = true;
  for (let k = 0; k < 2000; k++) { g = (M * g + C) & MASK; if (Number((g >> 32n) & 0x0FFFFFFFn) !== r.next()) { okR = false; break; } }
  ok(okR, 'PafRand sama dengan LCG depthmapX');
  // grid 4x4 garis: T1024 Choice resmi
  const gl = []; for (let i = 0; i < 4; i++) { gl.push(-5, i * 100, 305, i * 100); gl.push(i * 100, -5, i * 100, 305); }
  const SM = Geo.buildSegmentMap(new Float64Array(gl), { tol: 0, stubPct: 0.4, split: true });
  const R = Tasks.seg.run(Tasks.seg.init({ N: SM.N, len: SM.len, outStart: SM.outStart, outTo: SM.outTo, outW: SM.outW, inStart: SM.inStart, inFrom: SM.inFrom, inW: SM.inW, outX: SM.outX, inX: SM.inX, parent: SM.parent, radii: [-1], choice: true, choiceMode: 'official', radiusType: 'metric' }), 0, SM.N);
  const expect = { '50,0': 0, '150,0': 13, '250,0': 12, '50,300': 16, '150,300': 37, '250,300': 28, '150,200': 25, '200,150': 25 };
  let bad = 0;
  for (let i = 0; i < SM.N; i++) { const k = ((SM.segs[4 * i] + SM.segs[4 * i + 2]) / 2) + ',' + ((SM.segs[4 * i + 1] + SM.segs[4 * i + 3]) / 2); if (k in expect && R.choice[0][i] !== expect[k]) bad++; }
  ok(bad === 0 && R.td[0].every(v => v === 30), 'tulip choice resmi pada grid');
  const RE = Tasks.seg.run(Tasks.seg.init({ N: SM.N, len: SM.len, outStart: SM.outStart, outTo: SM.outTo, outW: SM.outW, inStart: SM.inStart, inFrom: SM.inFrom, inW: SM.inW, outX: SM.outX, inX: SM.inX, parent: SM.parent, radii: [-1], choice: true, choiceMode: 'exact' }), 0, SM.N);
  ok(Math.abs(RE.choice[0].reduce((a, b) => a + b) - 1048) < 1e-9, 'choice eksak grid = brute force (1048)');
}


// ---------- 8) OSM: proyeksi, potong ke bbox, kategori ----------
{
  const o = [110.365, -7.79];
  const p = Geo.lonLatToLocal(110.366, -7.789, o);
  ok(Math.abs(p[1] - 111.195) < 0.01, 'OSM: 0,001° lintang ≈ 111,2 m');
  ok(Math.abs(p[0] - 111.195 * Math.cos(-7.79 * Math.PI / 180)) < 0.01, 'OSM: 0,001° bujur ≈ 111,2·cos φ m');
  const back = Geo.localToLonLat(p[0], p[1], o);
  ok(Math.abs(back[0] - 110.366) < 1e-12 && Math.abs(back[1] + 7.789) < 1e-12, 'OSM: proyeksi balik');
  const bb = [-7.792, 110.362, -7.788, 110.368]; // s,w,n,e
  const js = { elements: [
    { type: 'way', tags: { highway: 'primary' }, geometry: [{ lat: -7.79, lon: 110.355 }, { lat: -7.79, lon: 110.365 }, { lat: -7.79, lon: 110.375 }] },
    { type: 'way', tags: { highway: 'footway' }, geometry: [{ lat: -7.791, lon: 110.364 }, { lat: -7.789, lon: 110.364 }] },
    { type: 'way', tags: { highway: 'pedestrian', area: 'yes' }, geometry: [{ lat: -7.791, lon: 110.363 }, { lat: -7.789, lon: 110.363 }] },
    { type: 'way', tags: { building: 'yes' }, geometry: [{ lat: -7.7895, lon: 110.366 }, { lat: -7.7895, lon: 110.3665 }, { lat: -7.789, lon: 110.3665 }, { lat: -7.789, lon: 110.366 }, { lat: -7.7895, lon: 110.366 }] },
    { type: 'relation', tags: { building: 'yes', type: 'multipolygon' }, members: [{ type: 'way', role: 'outer', geometry: [{ lat: -7.791, lon: 110.366 }, { lat: -7.791, lon: 110.367 }, { lat: -7.7905, lon: 110.367 }] }] },
    { type: 'way', tags: { waterway: 'river' }, geometry: [{ lat: -7.8, lon: 110.3 }, { lat: -7.7, lon: 110.3 }] }
  ] };
  const r = Geo.parseOverpass(js, { origin: o, cats: new Set(['major', 'foot', 'building', 'water']), bbox: bb });
  const maj = r.layers.get('OSM_JALAN_UTAMA'), foot = r.layers.get('OSM_JALUR_PEJALAN'), bld = r.layers.get('OSM_BANGUNAN');
  ok(maj && maj.role === 'axial' && maj.segs.length === 8, 'OSM: jalan utama dipotong ke bbox (2 ruas)');
  const w = Geo.lonLatToLocal(110.362, -7.79, o), e = Geo.lonLatToLocal(110.368, -7.79, o);
  ok(Math.abs(maj.segs[0] - w[0]) < 1e-9 && Math.abs(maj.segs[6] - e[0]) < 1e-9, 'OSM: titik potong tepat di tepi bbox');
  ok(maj.segs[2] === maj.segs[4] && maj.segs[3] === maj.segs[5], 'OSM: simpul bersama tetap berimpit (sambungan as jalan)');
  ok(foot && foot.segs.length === 4, 'OSM: plaza pejalan kaki (area=yes) diabaikan');
  ok(bld && bld.role === 'wall' && bld.segs.length === (4 + 2) * 4, 'OSM: bangunan way + relasi');
  ok(!r.layers.has('OSM_AIR'), 'OSM: sungai di luar bbox tidak menghasilkan garis');
  ok(r.counts.major === 1 && r.counts.building === 2, 'OSM: hitungan objek');
  const q = Geo.overpassQuery(new Set(['major', 'building']), bb);
  ok(/way\["highway"~"\^\(motorway\|/.test(q) && /relation\["building"\]/.test(q) && /out geom qt;/.test(q) && /\[timeout:90\]/.test(q) && /\[timeout:45\]/.test(Geo.overpassQuery(new Set(['building']), [-7.792, 110.362, -7.788, 110.368], 45)) && q.includes('(-7.7920000,110.3620000,-7.7880000,110.3680000)'), 'OSM: kueri Overpass');
  // petak: 3 × 3 menutup bbox tanpa celah
  {
    const bb = [-6.93, 107.60, -6.91, 107.62], P = Geo.splitBBox(bb, 3);
    const area = P.reduce((a, p) => a + (p[2] - p[0]) * (p[3] - p[1]), 0);
    ok(P.length === 9 && Math.abs(area - 0.02 * 0.02) < 1e-15 && P[8][2] === bb[2] && P[8][3] === bb[3] && P[0][0] === bb[0], 'OSM: pecah petak');
    // elemen kembar dari beberapa petak/server hanya disimpan sekali
    const a = [{ type: 'way', id: 5, tags: {} }, { type: 'way', id: 6 }], b = [{ type: 'way', id: 5 }, { type: 'relation', id: 5 }];
    const M = Geo.mergeOsmElements([a, b, null]);
    ok(M.length === 3 && M[0] === a[0], 'OSM: gabung elemen tanpa kembar');
    // XML API 0.6 → elemen ala Overpass "out geom"
    const xml = `<?xml version="1.0"?><osm version="0.6"><bounds minlat="-6.92" minlon="107.6" maxlat="-6.91" maxlon="107.61"/>
      <node id="1" visible="true" lat="-6.9150000" lon="107.6050000"/><node id="2" lat="-6.9151" lon="107.6060"><tag k="amenity" v="cafe"/></node>
      <node id='3' lon='107.6061' lat='-6.9160'/><node id="4" lat="-6.9149" lon="107.6049"/>
      <way id="10" visible="true"><nd ref="1"/><nd ref="2"/><nd ref="3"/><tag k="highway" v="residential"/><tag k="name" v="Jl. A &amp; B &#8211; &quot;x&quot;"/></way>
      <way id="11"><nd ref="1"/><nd ref="4"/><nd ref="2"/><nd ref="1"/><tag k="building" v="yes"/></way>
      <way id="12"><nd ref="4"/><nd ref="99"/><nd ref="3"/></way>
      <relation id="20"><member type="way" ref="12" role="outer"/><member type="way" ref="777" role="inner"/><member type="node" ref="1" role=""/><tag k="type" v="multipolygon"/><tag k="building" v="yes"/></relation>
    </osm>`;
    const E = Geo.osmXmlToElements(xml), w10 = E.find(e => e.id === 10), r20 = E.find(e => e.id === 20), w12 = E.find(e => e.id === 12);
    ok(E.length === 4 && w10.type === 'way' && w10.tags.highway === 'residential' && w10.tags.name === 'Jl. A & B – "x"' && w10.geometry.length === 3 && w10.geometry[2].lat === -6.916 && w10.geometry[2].lon === 107.6061, 'OSM XML: way + tag + entitas');
    ok(w12.geometry[1] === null && r20.type === 'relation' && r20.members.length === 1 && r20.members[0].geometry === w12.geometry && r20.tags.building === 'yes', 'OSM XML: relasi multipolygon & titik hilang');
    const R = Geo.parseOverpass({ elements: E }, { origin: [107.605, -6.915], cats: new Set(['minor', 'building']), bbox: [-6.92, 107.60, -6.91, 107.61] });
    ok(R.counts.minor === 1 && R.counts.building === 2 && R.layers.get('OSM_JALAN_LINGKUNGAN').segs.length === 8 && R.layers.get('OSM_BANGUNAN').segs.length === 12, 'OSM XML → layer');
  }
  console.log('osm: proyeksi, potong bbox, kategori OK');
}
// ---------- GIF: kodekan lalu baca ulang dengan pembaca GIF terpisah (round-trip) ----------
{
  function gifDecode(bytes) {
    let p = 0; const u8 = () => bytes[p++], u16 = () => bytes[p++] | (bytes[p++] << 8);
    const sig = String.fromCharCode(...bytes.subarray(0, 6)); p = 6;
    const W = u16(), H = u16(), pk = u8(); p += 2;
    const gsz = pk & 0x80 ? 3 * (1 << ((pk & 7) + 1)) : 0, pal = bytes.subarray(p, p + gsz); p += gsz;
    const canvas = new Uint8Array(W * H), frames = []; let delay = 0, loop = null;
    while (p < bytes.length) {
      const b = u8();
      if (b === 0x3B) break;
      if (b === 0x21) {
        const label = u8();
        if (label === 0xF9) { u8(); u8(); delay = u16(); u8(); u8(); }
        else { while (true) { const n = u8(); if (!n) break; if (label === 0xFF && n === 3) loop = bytes[p + 1] | (bytes[p + 2] << 8); p += n; } }
        continue;
      }
      if (b !== 0x2C) throw new Error('blok tak dikenal ' + b);
      const x = u16(), y = u16(), w = u16(), h = u16(); u8();
      const minCode = u8(); const data = [];
      while (true) { const n = u8(); if (!n) break; for (let i = 0; i < n; i++) data.push(bytes[p + i]); p += n; }
      // dekoder LZW baku
      const clear = 1 << minCode, eoi = clear + 1; let size = minCode + 1, next = eoi + 1, prev = -1;
      const pre = new Int32Array(4096), suf = new Uint8Array(4096), len = new Int32Array(4096);
      for (let i = 0; i < clear; i++) { pre[i] = -1; suf[i] = i; len[i] = 1; }
      const out = []; let bit = 0;
      const str = c => { const s = new Array(len[c]); for (let i = len[c] - 1; i >= 0; i--) { s[i] = suf[c]; c = pre[c]; } return s; };
      while (true) {
        let c = 0; for (let i = 0; i < size; i++, bit++) c |= ((data[bit >> 3] >> (bit & 7)) & 1) << i;
        if (c === clear) { size = minCode + 1; next = eoi + 1; prev = -1; continue; }
        if (c === eoi) break;
        if (prev < 0) { out.push(...str(c)); prev = c; continue; }
        let e;
        if (c < next) { e = str(c); if (next < 4096) { pre[next] = prev; suf[next] = e[0]; len[next] = len[prev] + 1; next++; } }
        else { const ps = str(prev); e = ps.concat([ps[0]]); pre[next] = prev; suf[next] = ps[0]; len[next] = len[prev] + 1; next++; }
        out.push(...e); prev = c;
        if (next === (1 << size) && size < 12) size++;
      }
      if (out.length !== w * h) throw new Error('jumlah piksel ' + out.length + ' ≠ ' + w * h);
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) canvas[(y + yy) * W + x + xx] = out[yy * w + xx];
      frames.push({ idx: Uint8Array.from(canvas), delay });
    }
    return { sig, W, H, pal, frames, loop };
  }
  // bingkai uji: latar berpola + persegi bergerak + derau (memaksa tabel LZW penuh → kode clear)
  const W = 97, H = 61, nCol = 200;
  let sd = 3; const rnd = () => ((sd = (sd * 48271) % 2147483647) / 2147483647);
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const a = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) a[i] = ((i % W) >> 3) + ((i / W | 0) >> 3) * 13;
    for (let y = 10; y < 30; y++) for (let x = 5 + f * 9; x < 25 + f * 9; x++) a[y * W + x] = 150 + f;
    if (f === 3) for (let i = 0; i < W * H; i++) a[i] = Math.floor(rnd() * nCol);
    frames.push(a);
  }
  frames.push(Uint8Array.from(frames[5]));   // bingkai sama persis → persegi 1×1
  const pal = new Uint8Array(nCol * 3); for (let i = 0; i < pal.length; i++) pal[i] = (i * 37) & 255;
  const GW = Geo.GifWriter(W, H, pal, nCol, { loop: true });
  frames.forEach((a, i) => GW.frame(a, 10 + i));
  const parts = GW.finish(), bytes = new Uint8Array(parts.reduce((s, a) => s + a.length, 0));
  { let o = 0; for (const a of parts) { bytes.set(a, o); o += a.length; } }
  const D = gifDecode(bytes);
  ok(D.sig === 'GIF89a' && D.W === W && D.H === H && D.loop === 0, 'GIF: header/loop');
  ok(D.frames.length === frames.length, 'GIF: jumlah bingkai ' + D.frames.length);
  ok(D.frames.every((fr, i) => fr.delay === 10 + i && fr.idx.every((v, j) => v === frames[i][j])), 'GIF: semua piksel semua bingkai kembali persis');
  ok(D.pal.length === 256 * 3 && pal.every((v, i) => D.pal[i] === v), 'GIF: palet');
  // palet median cut: warna yang sedikit tetap persis; ≤ 256 warna
  const px = new Uint8ClampedArray(4 * 1000);
  const cols = [[255, 0, 0], [0, 128, 255], [20, 20, 20], [250, 250, 250], [255, 179, 64]];
  for (let i = 0; i < 1000; i++) { const c = cols[i % cols.length]; px.set([c[0], c[1], c[2], 255], 4 * i); }
  const P = Geo.gifPalette([px], 256);
  ok(P.n === cols.length, 'palet: jumlah warna ' + P.n);
  const ix = Geo.gifIndexer(P.pal, P.n)(px, new Uint8Array(1000));
  let pe = 0; for (let i = 0; i < 1000; i++) { const c = cols[i % cols.length]; for (let k = 0; k < 3; k++) pe = Math.max(pe, Math.abs(P.pal[3 * ix[i] + k] - c[k])); }
  ok(pe === 0, 'palet: warna sedikit dipetakan persis, galat ' + pe);
  const grad = new Uint8ClampedArray(4 * 256 * 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) grad.set([x, y, (x + y) >> 1, 255], 4 * (y * 256 + x));
  const P2 = Geo.gifPalette([grad], 256), ix2 = Geo.gifIndexer(P2.pal, P2.n)(grad, new Uint8Array(65536));
  let err = 0; for (let i = 0; i < 65536; i++) for (let k = 0; k < 3; k++) err += Math.abs(P2.pal[3 * ix2[i] + k] - grad[4 * i + k]);
  ok(P2.n === 256 && err / (65536 * 3) < 8, 'palet gradien: 256 warna, galat rata-rata ' + (err / 65536 / 3).toFixed(2));
  console.log(`GIF: ${frames.length} bingkai, ${bytes.length} byte, dibaca ulang persis; palet gradien galat ${(err / 65536 / 3).toFixed(2)}`);
}
// ---------- statistik: distribusi χ², diagnostik regresi (laporan) ----------
{
  const St = Geo.Stat;
  ok(near(St.chi2sf(3.841459, 1), 0.05, 1e-5), 'chi2sf(3.84, 1) ≠ 0,05: ' + St.chi2sf(3.841459, 1));
  ok(near(St.chi2sf(5.991465, 2), 0.05, 1e-5), 'chi2sf(5.99, 2) ≠ 0,05');
  ok(near(St.chi2sf(11.0705, 5), 0.05, 1e-4), 'chi2sf(11.07, 5) ≠ 0,05');
  ok(St.chi2sf(0, 3) === 1 || near(St.chi2sf(0, 3), 1, 1e-12), 'chi2sf(0) ≠ 1');
  // data sintetis deterministik
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = 60, X = [], y = [];
  for (let i = 0; i < n; i++) { const a = rnd() * 10, b = rnd() * 5; X.push([a, b]); y.push(2 + 0.8 * a - 1.5 * b + (rnd() - 0.5) * (1 + a * 0.4)); }
  const fit = St.ols(X, y), D = St.diagnostics(X, y, fit);
  // PRESS & R² prediksi = validasi silang leave-one-out sungguhan (fit ulang n kali)
  let press = 0;
  for (let i = 0; i < n; i++) {
    const Xi = X.filter((_, j) => j !== i), yi = y.filter((_, j) => j !== i), f = St.ols(Xi, yi);
    const pred = f.beta[0] + f.beta[1] * X[i][0] + f.beta[2] * X[i][1];
    press += (y[i] - pred) ** 2;
  }
  ok(near(D.press, press, 1e-8), `PRESS ${D.press} ≠ LOOCV ${press}`);
  ok(near(D.r2pred, 1 - press / fit.sst, 1e-8), 'R² prediksi salah');
  // Jarque–Bera dari momen residual
  const e = fit.resid; let m2 = 0, m3 = 0, m4 = 0; for (const v of e) { m2 += v * v / n; m3 += v ** 3 / n; m4 += v ** 4 / n; }
  const S3 = m3 / m2 ** 1.5, K = m4 / m2 ** 2, jb = n / 6 * (S3 * S3 + (K - 3) ** 2 / 4);
  ok(near(D.jb, jb, 1e-9) && near(D.jbP, Math.exp(-jb / 2), 1e-9), 'Jarque–Bera salah');
  // Breusch–Pagan (Koenker) = n·R² regresi e² terhadap X; varians naik dengan a → harus signifikan
  const aux = St.ols(X, e.map(v => v * v));
  ok(near(D.bp, n * aux.r2, 1e-9) && near(D.bpP, St.chi2sf(n * aux.r2, 2), 1e-9), 'Breusch–Pagan salah');
  ok(D.bpP < 0.05, 'Breusch–Pagan tidak mendeteksi heteroskedastisitas buatan: p = ' + D.bpP);
  // jarak Cook maksimum: hitung langsung dari definisi (perubahan prediksi saat satu titik dibuang)
  let cmax = 0; const mse = fit.sse / fit.dfE;
  for (let i = 0; i < n; i++) {
    const f = St.ols(X.filter((_, j) => j !== i), y.filter((_, j) => j !== i));
    let s = 0; for (let j = 0; j < n; j++) { const a = fit.beta[0] + fit.beta[1] * X[j][0] + fit.beta[2] * X[j][1], b = f.beta[0] + f.beta[1] * X[j][0] + f.beta[2] * X[j][1]; s += (a - b) ** 2; }
    cmax = Math.max(cmax, s / (3 * mse));
  }
  ok(near(D.cookMax, cmax, 1e-7), `jarak Cook ${D.cookMax} ≠ ${cmax}`);
  console.log(`statistik: χ², PRESS/LOOCV, JB, BP, Cook OK (R²pred ${D.r2pred.toFixed(3)}, BP p ${D.bpP.toExponential(2)})`);
}
// ---------- bahasa: sidik teks aplikasi = sidik alat kamus; penerjemah EN ----------
{
  const fs = require('fs'), path = require('path');
  const H = require('../i18n/hash.js');
  const src = fs.readFileSync(path.join(__dirname, '../src/app0_i18n.js'), 'utf8');
  const fnSrc = src.match(/function i18nHash\(s\) \{[\s\S]*?\n\}/)[0];
  const appHash = new Function(fnSrc + '; return i18nHash;')();
  for (const t of ['Buka file', 'Jalankan analisis segmen', 'Ukuran sel {0} m', 'ä€😀 — ±', '', 'x'.repeat(5000)]) ok(appHash(t) === H.i18nHash(t), 'sidik berbeda untuk: ' + t.slice(0, 30));
  const { data } = require('../i18n/dict.js').buildDict();
  const make = lang => {
    const sandbox = { getItem: () => lang, setItem() {} };
    const code = src.replace(/\ni18nInit\(\);\s*$/, '\n') + '\ni18nLoad(DATA); return { tr, trEN, setLang: l => { LANG = l; } };';
    return new Function('localStorage', 'DATA', 'document', 'window', 'status', code)(sandbox, data, {}, {}, () => {});
  };
  const EN = make('en'), ID = make('id');
  const cases = [['Buka file', 'Open file'], ['Gate G3 dihapus.', 'Gate G3 removed.'], ['Proses dibatalkan.', 'Process cancelled.'],
    ['Menjalankan VGA…', 'Running VGA…'], ['Jenis analisis segmen: Sudut penuh.', 'Segment analysis type: Full angular.'],
    ['Data OSM disisipkan: bangunan 20 (server: overpass-api.de).', null]];
  for (const [id, en] of cases) {
    const v = EN.tr(id);
    ok(en === null ? v !== id : v === en, `EN: "${id}" → "${v}"`);
    ok(ID.tr(id) === id, `ID harus apa adanya: "${id}"`);
  }
  ok(EN.tr('T1024 Choice R800 metric') === 'T1024 Choice R800 metric', 'nama kolom ikut diterjemahkan');
  ok(EN.tr('  Buka file  ') === '  Open file  ', 'spasi tepi tidak dipertahankan');
  console.log(`bahasa: sidik sama, ${Object.keys(data.x).length} teks + ${data.r.length} templat, terjemahan contoh OK`);
}

// ---------- Uji: urutan segmen seperti depthmapX (1.17.0, validasi Tahap B) ----------
// Choice segmen bergantung pada urutan kunjungan tetangga bila ada jalur kembar. depthmapX menomori segmen
// dari ujung garis yang x-nya lebih kecil. Acuan: ekspor depthmapXcli 0.8.0 (dev/test/fixtures/dmx_a2_tulip8.json).
{
  const F = require('./fixtures/dmx_a2_tulip8.json');
  const runT8 = (lines) => {
    const un = new Set(F.unlinks.map(([i, j]) => Geo.pairKey(i, j)));
    const sm = Geo.buildSegmentMap(new Float64Array(lines), { tol: 0, stubPct: 0, split: true, unlinks: un });
    const R = Tasks.seg.run(Tasks.seg.init({ N: sm.N, len: sm.len, outStart: sm.outStart, outTo: sm.outTo, outW: sm.outW, inStart: sm.inStart, inFrom: sm.inFrom, inW: sm.inW,
      outX: sm.outX, inX: sm.inX, parent: sm.parent, radii: [-1, 3], choice: true, choiceMode: 'official', radiusType: 'steps', analysis: 'tulip', bins: 8 }), 0, sm.N);
    const m = [];
    for (let i = 0; i < sm.N; i++) m.push([sm.segs[4 * i], sm.segs[4 * i + 1], sm.segs[4 * i + 2], sm.segs[4 * i + 3], R.choice[0][i], R.choice[1][i], R.td[0][i]]);
    return m;
  };
  const cmp = (m, label) => {
    let same = 0, miss = 0;
    for (const r of F.segs) {
      // cocokkan lewat kedua ujung (arah bebas), toleransi 1 cm: koordinat depthmapX disimpan float
      const d = (p, q) => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2]), Math.abs(p[3] - q[3]));
      const v = m.find(q => Math.min(d(q, r), d(q, [r[2], r[3], r[0], r[1]])) < 0.01);
      if (!v) { miss++; continue; }
      if (v[4] === r[4] && v[5] === r[5] && Math.abs(v[6] - r[6]) <= 1e-6 * Math.max(1, r[6])) same++;
    }
    ok(miss === 0 && same === F.segs.length, `${label}: T8 Choice/TD sama dengan depthmapX ${same}/${F.segs.length} (tak ditemukan ${miss})`);
    return same;
  };
  const s1 = cmp(runT8(F.lines), 'urutan segmen (garis apa adanya)');
  // arah gambar garis tidak boleh mengubah hasil
  const flipped = F.lines.slice(); for (let i = 0; i < flipped.length; i += 4) { const a = flipped[i], b = flipped[i + 1]; flipped[i] = flipped[i + 2]; flipped[i + 1] = flipped[i + 3]; flipped[i + 2] = a; flipped[i + 3] = b; }
  const s2 = cmp(runT8(flipped), 'urutan segmen (semua garis dibalik)');
  console.log(`urutan segmen seperti depthmapX: ${s1} dan ${s2} dari ${F.segs.length} segmen identik (Tulip 8, n dan R3 langkah)`);
}
// ---- 1.21.0: lengkapi peta OSM — potong di luar area lama + tempel ujung ----
{
  const old = [0, 0, 100, 100];
  // ruas melintasi tepi kanan (x = 100), ruas di dalam, ruas di luar, ruas melewati kotak dari kiri ke kanan
  const segs = [50, 50, 150, 50, 10, 10, 20, 20, 120, 0, 130, 10, -50, 20, 150, 20];
  const out = Geo.clipOutsideRects(segs, [old]);
  ok(out.length === 16, 'clipOutsideRects: jumlah potongan ' + out.length / 4);
  ok(out[0] === 100 && out[1] === 50 && out[2] === 150 && out[3] === 50, 'clipOutsideRects: potongan di luar dimulai tepat di tepi x = 100');
  ok(out[4] === 120 && out[7] === 10, 'clipOutsideRects: ruas di luar utuh');
  ok(out[8] === -50 && out[10] === 0 && out[12] === 100 && out[14] === 150, 'clipOutsideRects: ruas menembus kotak terbelah dua');
  // potongan bagian dalam (seperti impor lama) dan bagian luar bertemu di titik yang sama persis
  const inside = Geo.clipSeg(50, 50, 150, 50, old);
  ok(inside[2] === out[0] && inside[3] === out[1], 'clipOutsideRects: titik sambung = titik potong impor lama');
  // dua kotak: bagian di antara keduanya tersisa
  const two = Geo.clipOutsideRects([-10, 5, 310, 5], [[0, 0, 100, 10], [200, 0, 300, 10]]);
  ok(two.length === 12 && two[4] === 100 && two[6] === 200, 'clipOutsideRects: dua kotak');
  ok(Geo.clipOutsideRects([0, 0, 100.0005, 0], [[0, -1, 100, 1]]).length === 0, 'clipOutsideRects: sisa < 1 mm dibuang');
  const ns = [100 + 1e-9, 50 - 2e-9, 150, 50], ref = [50, 50, 100, 50];
  const n = Geo.snapEnds(ns, ref, 5e-3);
  ok(n === 1 && ns[0] === 100 && ns[1] === 50 && ns[2] === 150, 'snapEnds: ujung ditempel ke titik lama, ujung lain tetap');
  console.log('lengkapi peta OSM: potong di luar area lama & tempel ujung OK');
}

// ---------- Uji 1b/1c (1.29): graf visibilitas dengan penyisihan & kernel WebAssembly = cara lama, bit demi bit ----------
{
  const rng = (seed) => { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };
  const maps = [];
  for (let t = 0; t < 6; t++) {   // dinding acak bersilangan
    const r = rng(100 + t), w = [0, 0, 40, 0, 40, 0, 40, 40, 40, 40, 0, 40, 0, 40, 0, 0];
    for (let i = 0; i < 70; i++) { const x = r() * 40, y = r() * 40, a = r() * 6.283, l = 1 + r() * 10; w.push(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l); }
    maps.push({ w, s: 1, name: 'acak' + t });
  }
  for (let t = 0; t < 6; t++) {   // dinding ortogonal di kelipatan 0,5 (segaris dengan pusat sel) + kolom
    const r = rng(500 + t), w = [0, 0, 40, 0, 40, 0, 40, 40, 40, 40, 0, 40, 0, 40, 0, 0];
    for (let i = 0; i < 90; i++) {
      const x = Math.round(r() * 80) / 2, y = Math.round(r() * 80) / 2, l = Math.round(1 + r() * 14) / 2;
      if (r() < 0.5) w.push(x, y, Math.min(40, x + l), y); else w.push(x, y, x, Math.min(40, y + l));
    }
    for (let i = 0; i < 6; i++) { const x = Math.round(r() * 76) / 2 + 0.5, y = Math.round(r() * 76) / 2 + 0.5; w.push(x, y, x + 0.5, y, x + 0.5, y, x + 0.5, y + 0.5, x + 0.5, y + 0.5, x, y + 0.5, x, y + 0.5, x, y); }
    maps.push({ w, s: 1, name: 'ortogonal' + t });
  }
  for (let t = 0; t < 3; t++) {   // diagonal 45° tepat melalui pusat sel
    const r = rng(900 + t), w = [0, 0, 30, 0, 30, 0, 30, 30, 30, 30, 0, 30, 0, 30, 0, 0];
    for (let i = 0; i < 30; i++) { const x = Math.floor(r() * 28) + 0.5, y = Math.floor(r() * 28) + 0.5, l = 1 + Math.floor(r() * 5), sg = r() < 0.5 ? 1 : -1; w.push(x, y, x + l, y + sg * l); }
    maps.push({ w, s: 1, name: 'diagonal' + t });
  }
  {   // kota kecil: blok bangunan
    const r = rng(77), w = [0, 0, 160, 0, 160, 0, 160, 160, 160, 160, 0, 160, 0, 160, 0, 0];
    for (let bx = 8; bx + 30 <= 160; bx += 38) for (let by = 8; by + 30 <= 160; by += 38)
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        if (r() < 0.2) continue;
        const x0 = bx + i * 10 + 1 + r(), y0 = by + j * 10 + 1 + r(), x1 = bx + (i + 1) * 10 - 1, y1 = by + (j + 1) * 10 - 1;
        w.push(x0, y0, x1, y0, x1, y0, x1, y1, x1, y1, x0, y1, x0, y1, x0, y0);
      }
    maps.push({ w, s: 2, name: 'kota' });
  }
  let nMap = 0, nSrc = 0, badVis = 0, badVga = 0, culled = 0, wasmUsed = 0;
  for (const mp of maps) {
    const segs = Geo.mergeCollinear(new Float64Array(mp.w), mp.s * 1e-6);
    let V = setupVGA(segs, mp.s, 0.6, 0.6);
    for (let q = 1; V.n < 30 && q < 30; q++) V = setupVGA(segs, mp.s, 40 * ((q * 0.618) % 1), 40 * ((q * 0.382 + 0.1) % 1));
    if (V.n < 30) continue;
    const { g, n } = V, Wd = (n + 31) >>> 5;
    const d = { n, w: g.w, s: g.s, x0: g.x0, y0: g.y0, i0: V.i0, j0: V.j0, i1: V.i1, j1: V.j1, cellGrid: V.cellGrid, segs };
    const cA = Tasks.vis.init(Object.assign({}, d, { noCull: true })), cB = Tasks.vis.init(d);
    if (cB.cull) culled++;
    const A = Tasks.vis.run(cA, 0, n).rows, B = Tasks.vis.run(cB, 0, n).rows;
    let dv = 0; for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) dv++;
    if (dv) { badVis++; console.log('GAGAL penyisihan', mp.name, dv, 'kata'); }
    const px = new Float64Array(n), py = new Float64Array(n);
    for (let f = 0; f < n; f++) { px[f] = g.x0 + ((V.cellGrid[f] % g.w) + 0.5) * g.s; py[f] = g.y0 + (((V.cellGrid[f] / g.w) | 0) + 0.5) * g.s; }
    for (const radius of [-1, 3]) {
      const base = { matrix: A, n, W: Wd, radius, local: true, global: true, px, py };
      const vJ = Tasks.vga.init(Object.assign({}, base, { wasm: false })), vW = Tasks.vga.init(Object.assign({}, base, { matrix: A.slice() }));
      if (vW.vk) wasmUsed++;
      // potongan tak sejajar 16 untuk menguji kelompok sisa
      const RJ = Tasks.vga.run(vJ, 3, n), RW = Tasks.vga.run(vW, 3, n);
      let dd = 0;
      for (const k of Object.keys(RJ)) { if (k[0] === '_') continue; for (let i = 0; i < RJ[k].length; i++) { const x = RJ[k][i], y = RW[k][i]; if (!(x === y || (x !== x && y !== y))) dd++; } }
      if (dd) { badVga++; console.log('GAGAL kernel WASM', mp.name, 'radius', radius, dd, 'nilai'); }
    }
    nMap++; nSrc += n;
  }
  console.log(`graf visibilitas 1.29: ${nMap} peta, ${nSrc} sel sumber; penyisihan aktif di ${culled} peta, kernel WASM dipakai ${wasmUsed}×`);
  ok(nMap >= 14, 'peta uji penyisihan terbentuk');
  ok(badVis === 0, 'penyisihan dinding: matriks identik bit demi bit');
  ok(badVga === 0, 'kernel WebAssembly: semua ukuran VGA identik dengan jalur JavaScript');
  ok(wasmUsed > 0 || typeof WebAssembly === 'undefined', 'kernel WebAssembly terpasang di Node');
}
console.log(fails ? `\n${fails} UJI GAGAL` : '\nSemua uji lulus');
process.exit(fails ? 1 : 0);
