// Uji mesin analisis di Node
const W = require('../src/worker.js');
global.buildSegGrid = W.buildSegGrid; global.castRay = W.castRay;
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
  ok(maxErr < 1e-4, 'isovist per sel = isovist eksak');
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
console.log(fails ? `\n${fails} UJI GAGAL` : '\nSemua uji lulus');
process.exit(fails ? 1 : 0);
