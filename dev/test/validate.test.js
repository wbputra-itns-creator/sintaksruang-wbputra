// Uji VALIDATOR (dev/src/validate.js): setiap validator independen dijalankan terhadap mesin aplikasi pada data
// acak. Verifikasi implementasi (definisi sama, kode berbeda) harus identik; perbandingan definisi eksak dicetak.
// Jalankan: node dev/test/validate.test.js
const W = require('../src/worker.js');
['buildSegGrid', 'castRay', 'isoPoly', 'isoMeasures', 'dValue', 'isoPolyMeasures', 'isoSplitWalls', 'isoPrep', 'isoFast', 'isoFastMeasures', 'isoAutoMeasures', 'isoRefMeasures', 'raySeg', 'isoRectSpan'].forEach(k => { global[k] = W[k]; });
const Geo = require('../src/geom.js');
const Val = require('../src/validate.js');
require('../src/allline.js');
const { Tasks } = W;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('GAGAL:', msg); } };
const rndGen = (seed) => { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };
const near = (a, b, e = 1e-9) => (isNaN(a) && isNaN(b)) || Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
const T = (label, fn) => { const t = Date.now(); fn(); console.log(`  (${label}: ${Date.now() - t} ms)`); };

// ---------- 0. statistik pembanding: kasus yang bisa dihitung tangan ----------
{
  const c = Val.compare('uji', [1, 2, 3, 5], [1, 2, 3, 4], [0, 1, 2, 3]);
  // e = [0,0,0,1] → ME = 0,25; MAE = 0,25; RMSE = 0,5; maks 1 (id 3); %: 25 % di elemen 3 → MAPE = 6,25
  ok(near(c.me, 0.25) && near(c.mae, 0.25) && near(c.rmse, 0.5) && c.maxAbs === 1 && c.maxId === 3, 'statistik dasar: ' + JSON.stringify([c.me, c.mae, c.rmse, c.maxAbs, c.maxId]));
  ok(near(c.mape, 6.25) && near(c.maxPct, 25) && c.ident === 3 && c.within === 3, 'MAPE/identik: ' + [c.mape, c.maxPct, c.ident, c.within]);
  // regresi app = a + b·ref pada (1,1)(2,2)(3,3)(4,5): b = 1,3; a = −0,5; r² = 0,9657…
  ok(near(c.slope, 1.3) && near(c.intercept, -0.5) && near(c.r2, 1.69 / 1.75, 1e-12), 'regresi: ' + [c.slope, c.intercept, c.r2]);
  const c2 = Val.compare('nan', [NaN, 1, NaN], [NaN, 1, 2], [0, 1, 2]);
  ok(c2.bothNaN === 1 && c2.nanMis === 1 && c2.n === 1 && !c2.allWithin, 'NaN: ' + JSON.stringify([c2.bothNaN, c2.nanMis, c2.n]));
  const sm = Val.sample(100, 10, Array.from({ length: 100 }, (_, i) => 100 - i));
  ok(sm.length === 10 && sm.includes(94) && sm.includes(4), 'sampel kuantil: ' + sm);
}

// ---------- 1. VGA: graf + ukuran ----------
console.log('VGA');
function setupVGA(walls, s, seedX, seedY) {
  const bb = Geo.bboxOf([walls]), g = Geo.makeGrid(bb, s), blocked = Geo.blockCells(g, walls), filled = new Uint8Array(g.w * g.h);
  Geo.floodFill(g, blocked, filled, Math.floor((seedX - g.x0) / s), Math.floor((seedY - g.y0) / s));
  const cellGrid = []; for (let k = 0; k < filled.length; k++) if (filled[k]) cellGrid.push(k);
  let i0 = 1e9, j0 = 1e9, i1 = -1, j1 = -1;
  for (const k of cellGrid) { const i = k % g.w, j = (k / g.w) | 0; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
  const px = Float64Array.from(cellGrid, k => g.x0 + ((k % g.w) + 0.5) * s), py = Float64Array.from(cellGrid, k => g.y0 + (((k / g.w) | 0) + 0.5) * s);
  return { g, cellGrid: Int32Array.from(cellGrid), n: cellGrid.length, i0, j0, i1, j1, px, py };
}
for (const [seed, s, nW] of [[7, 0.5, 6], [11, 0.4, 14], [23, 0.75, 30]]) {
  const rnd = rndGen(seed);
  const walls = [0, 0, 20, 0, 20, 0, 20, 15, 20, 15, 0, 15, 0, 15, 0, 0, 5, 5, 9, 5, 12, 3, 12, 11, 3, 10, 8, 13, 14.5, 8, 17, 9.5, 6, 2, 6, 3.5, 10, 10, 10, 10.5,
    // dinding yang ujungnya tepat di titik grid (kasus sentuh) dan dinding segaris
    4, 7, 4, 9, 4, 9, 4, 11, 15, 2, 15, 4];
  for (let k = 0; k < nW; k++) { const x = 1 + rnd() * 18, y = 1 + rnd() * 13, a = rnd() * Math.PI, L = 0.5 + rnd() * 3; walls.push(x, y, Math.min(19.9, Math.max(0.1, x + L * Math.cos(a))), Math.min(14.9, Math.max(0.1, y + L * Math.sin(a)))); }
  const segs = new Float64Array(walls), V = setupVGA(segs, s, 1.1, 1.1), { g, n } = V;
  const ctx = Tasks.vis.init({ n, w: g.w, s: g.s, x0: g.x0, y0: g.y0, i0: V.i0, j0: V.j0, i1: V.i1, j1: V.j1, cellGrid: V.cellGrid, segs: Geo.mergeCollinear(segs, s * 1e-6) });
  const { rows } = Tasks.vis.run(ctx, 0, n), Wd = (n + 31) >>> 5;
  const bit = (f, q) => (rows[f * Wd + (q >>> 5)] >>> (q & 31)) & 1;
  let G;
  T('graf', () => { G = Val.vgaGraph({ n, px: V.px, py: V.py, bit, walls: segs, s }, Array.from({ length: n }, (_, i) => i)); });
  console.log(`  rencana ${seed}: ${n} sel, ${walls.length / 4} dinding, ${G.pairs} pasangan diuji garis pandang (${G.method}), beda ${G.mism}`, G.ex.slice(0, 3));
  ok(G.mism === 0, `VGA graf ${seed}: ${G.mism} pasangan berbeda dari uji garis pandang`);
  // juga uji indeks grid (dipakai di peta besar) memberi hasil sama dengan brute force
  const Ig = Val.wallIndex(segs, 1e-7 * s); Ig.brute = false;
  if (!Ig.cells) { const I2 = Val.wallIndex(Float64Array.from([...segs, ...Array(260).fill(0).map((_, i) => 1000 + i)]), 1e-7 * s); ok(!!I2.cells, 'indeks grid tersedia untuk > 64 dinding'); }
  const big = Float64Array.from([...segs, ...Array.from({ length: 70 * 4 }, (_, i) => 500 + (i % 4) * 0.1 + Math.floor(i / 4))]);   // dinding jauh agar indeks grid aktif
  const Gg = Val.vgaGraph({ n, px: V.px, py: V.py, bit, walls: big, s }, Array.from({ length: n }, (_, i) => i).filter(i => i % 5 === 0));
  ok(Gg.method === 'grid' && Gg.mism === 0, `uji garis pandang dengan indeks grid: ${Gg.method}, beda ${Gg.mism}`);
  // ukuran
  const vctx = Tasks.vga.init({ matrix: rows, n, W: Wd, radius: -1, local: true, global: true, px: V.px, py: V.py });
  const R = Tasks.vga.run(vctx, 0, n);
  const nbCache = new Map(), nb = (u) => { let l = nbCache.get(u); if (!l) { l = []; for (let q = 0; q < n; q++) if (bit(u, q)) l.push(q); nbCache.set(u, l); } return l; };
  const roots = Val.sample(n, 60, R.integ);
  const VM = Val.vgaMeasures({ n, nb, px: V.px, py: V.py, radius: -1, local: true }, roots);
  // BFS pada baris bit harus sama dengan BFS pada daftar tetangga
  const VMb = Val.vgaMeasures({ n, nb, row: (u) => rows.subarray(u * Wd, u * Wd + Wd), W: Wd, px: V.px, py: V.py, radius: -1, local: true }, roots);
  ok(VMb.every((o, i) => o.td === VM[i].td && o.nc === VM[i].nc && o.hist.join() === VM[i].hist.join()), 'BFS bit-baris = BFS daftar tetangga');
  const keys = [['conn', 'conn'], ['nc', 'nc'], ['md', 'md'], ['integ', 'integ'], ['integP', 'integP'], ['integT', 'integT'], ['ent', 'ent'], ['rent', 'rent'], ['fm', 'fm'], ['sm', 'sm'], ['clust', 'clust'], ['control', 'control'], ['ctrlab', 'ctrlab']];
  for (const [ka, kv] of keys) {
    const c = Val.compare(ka, roots.map(r => R[ka][r]), VM.map(o => o[kv]), roots);
    ok(c.allIdent, `VGA ${ka} (rencana ${seed}): identik ${c.ident}/${c.n}, NaN beda ${c.nanMis}, maks |e| ${c.maxAbs}`);
  }
  // radius 3
  const R3 = Tasks.vga.run(Tasks.vga.init({ matrix: rows, n, W: Wd, radius: 3, local: false, global: true, px: V.px, py: V.py }), 0, n);
  const VM3 = Val.vgaMeasures({ n, nb, row: (u) => rows.subarray(u * Wd, u * Wd + Wd), W: Wd, px: V.px, py: V.py, radius: 3, local: false }, roots);
  for (const k of ['nc', 'md', 'integ', 'ent']) { const c = Val.compare(k, roots.map(r => R3[k][r]), VM3.map(o => o[k]), roots); ok(c.allIdent, `VGA R3 ${k}: ${c.ident}/${c.n}`); }
}

// ---------- 2. isovist: brute force vs aplikasi ----------
console.log('Isovist');
{
  const rnd = rndGen(5), rotBox = (cx, cy, w, h, a) => { const c = Math.cos(a), s = Math.sin(a), P = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]); const o = []; for (let i = 0; i < 4; i++) o.push(...P[i], ...P[(i + 1) % 4]); return o; };
  for (const [name, mk] of [
    ['bangunan acak + silangan', () => { const w = [0, 0, 60, 0, 60, 0, 60, 60, 60, 60, 0, 60, 0, 60, 0, 0]; for (let k = 0; k < 40; k++) w.push(...rotBox(rnd() * 60, rnd() * 60, 0.5 + rnd() * 4, 0.5 + rnd() * 4, rnd() * Math.PI)); return w; }],
    ['galeri ortogonal', () => [0, 0, 40, 0, 40, 0, 40, 24, 40, 24, 0, 24, 0, 24, 0, 0, 10, 0, 10, 10, 20, 24, 20, 12, 30, 0, 30, 8, 30, 12, 30, 24, 10, 14, 10, 24]]]) {
    const walls = Float64Array.from(mk()), bb0 = Geo.bboxOf([walls]), pad = Math.max(bb0.x1 - bb0.x0, bb0.y1 - bb0.y0) * 1e-3 + 1e-6;
    const bb = { x0: bb0.x0 - pad, y0: bb0.y0 - pad, x1: bb0.x1 + pad, y1: bb0.y1 + pad };
    const C = isoPrep(walls, bb), P = Val.isoPrepare(walls, bb);
    let worst = 0, n = 0;
    for (let k = 0; k < 80; k++) {
      const ox = bb0.x0 + 0.37 + rnd() * (bb0.x1 - bb0.x0 - 0.8), oy = bb0.y0 + 0.41 + rnd() * (bb0.y1 - bb0.y0 - 0.8);
      const a = isoAutoMeasures(C, ox, oy), v = Val.isovist(P, ox, oy);
      const rel = (x, y, sc) => Math.abs(x - y) / Math.max(sc || 1e-9, Math.abs(y));
      const e = Math.max(rel(a.area, v.area), rel(a.per, v.perimeter), rel(a.maxr, v.maxRadial), rel(a.minr, v.minRadial, 1e-6), rel(a.occ, v.occlusivity, Math.max(1, v.perimeter)), rel(a.driftMag, v.drift, Math.max(1, v.perimeter)));
      worst = Math.max(worst, e); n++;
    }
    // titik pandang tepat segaris dengan dinding (mis. sel di ambang pintu pada garis dinding luar, atau pada
    // perpanjangan dinding): kasus "duri" — dulu validator dan aplikasi berbeda di sini
    const W4 = walls.length / 4, coll = [];
    for (let k = 0; k < W4; k++) {
      const ax = walls[4 * k], ay = walls[4 * k + 1], bx = walls[4 * k + 2], by = walls[4 * k + 3];
      for (const t of [-0.37, 1.41, -0.06, 1.12]) { const x = ax + t * (bx - ax), y = ay + t * (by - ay); if (x > bb0.x0 && x < bb0.x1 && y > bb0.y0 && y < bb0.y1) coll.push([x, y]); }
    }
    let wc = 0;
    for (const [ox, oy] of coll) {
      const a = isoAutoMeasures(C, ox, oy), v = Val.isovist(P, ox, oy);
      wc = Math.max(wc, Math.abs(a.per - v.perimeter) / v.perimeter, Math.abs(a.occ - v.occlusivity) / Math.max(1, v.perimeter), Math.abs(a.area - v.area) / v.area);
    }
    ok(wc < 1e-8, `isovist titik segaris dinding (${name}, ${coll.length} titik): ${wc}`);
    console.log(`  ${name}: ${walls.length / 4} dinding, ${n} titik acak + ${coll.length} titik segaris dinding, selisih relatif maks ${Math.max(worst, wc).toExponential(1)}`);
    ok(worst < 1e-8, `isovist brute force vs aplikasi (${name}): ${worst}`);
  }
}

// ---------- 3. axial: graf, ukuran, choice ----------
console.log('Axial');
{
  const rnd = rndGen(31), lines = [];
  // grid jalan miring + garis acak, ada ujung yang tepat menyentuh garis lain (sambungan T)
  for (let k = 0; k < 9; k++) lines.push(0, k * 10 + rnd(), 100, k * 10 + rnd() * 3);
  for (let k = 0; k < 9; k++) lines.push(k * 11 + rnd() * 2, -2, k * 11 + rnd() * 4, 92);
  for (let k = 0; k < 25; k++) { const x = rnd() * 100, y = rnd() * 90, a = rnd() * Math.PI, L = 8 + rnd() * 30; lines.push(x, y, x + L * Math.cos(a), y + L * Math.sin(a)); }
  lines.push(50, 5.5, 50, 0);   // ujung tepat di garis lain?
  const L = Float64Array.from(lines), N = L.length / 4;
  const unl = new Set(['0,9']), links = [[3, 40]];
  const Ga = Geo.axialGraph(L, 0.05, { unlinks: unl, links });
  const nbA = Array.from({ length: N }, (_, i) => Array.from(Ga.adj.subarray(Ga.st[i], Ga.st[i + 1])).sort((a, b) => a - b));
  const nbV = Val.axialGraph(L, 0.05, unl, links);
  const ed = Val.edgeDiff(nbA, nbV);
  console.log(`  ${N} garis: sambungan sama ${ed.same}, hanya aplikasi ${ed.onlyA}, hanya validator ${ed.onlyV}`);
  ok(ed.onlyA === 0 && ed.onlyV === 0, 'graf axial: ' + JSON.stringify(ed.ex));
  const radii = [-1, 3];
  for (const mode of ['exact', 'official']) {
    const c = Tasks.axial.init({ N, adjStart: Ga.st, adj: Ga.adj, radii, choice: true, choiceMode: mode });
    const R = Tasks.axial.run(c, 0, N);
    const roots = Array.from({ length: N }, (_, i) => i);
    const VM = Val.axialMeasures(nbV, roots, radii);
    if (mode === 'exact') {
      for (let q = 0; q < radii.length; q++) {
        for (const [ka, kv] of [['td', 'td'], ['nc', 'nc'], ['ent', 'ent'], ['rent', 'rent'], ['harm', 'harm'], ['intens', 'intens']]) {
          const cc = Val.compare(ka, roots.map(i => R[ka][q][i]), VM.map(o => o.byR[q][kv]), roots);
          ok(cc.allIdent, `axial ${ka} R${radii[q]}: ${cc.ident}/${cc.n} nan ${cc.nanMis} maks ${cc.maxAbs}`);
        }
      }
      const cc = Val.compare('ctrlab', roots.map(i => R.ctrlab[i]), VM.map(o => o.ctrlab), roots);
      ok(cc.allIdent, 'axial controllability');
      for (let q = 0; q < radii.length; q++) {
        const ex = Val.axialChoiceExact(nbV, roots, radii[q]);
        const c2 = Val.compare('choice', Array.from(R.choice[q]), Array.from(ex), roots);
        ok(c2.allIdent, `choice eksak (jalur dihitung) vs Brandes R${radii[q]}: ${c2.ident}/${c2.n} maks ${c2.maxAbs}`);
      }
    } else {
      for (let q = 0; q < radii.length; q++) {
        const sumApp = R.choice[q].reduce((a, b) => a + b, 0), tot = Val.axialChoiceTotal(nbV, radii[q]);
        const ex = Val.axialChoiceExact(nbV, roots, radii[q]);
        const c2 = Val.compare('choice', Array.from(R.choice[q]), Array.from(ex), roots);
        console.log(`  choice seperti depthmapX R${radii[q]}: Σ aplikasi ${sumApp} vs Σ(d−1) ${tot}; vs eksak R² ${c2.r2.toFixed(4)}, MAPE ${c2.mape.toFixed(1)} %`);
        ok(Math.abs(sumApp - tot) < 1e-6, `kekekalan jumlah choice R${radii[q]}: ${sumApp} vs ${tot}`);
      }
    }
  }
}

// ---------- 4. segmen: sudut, tulip, sudut penuh, eksak, choice ----------
console.log('Segmen');
{
  const rnd = rndGen(77), lines = [];
  for (let k = 0; k < 7; k++) lines.push(0, k * 40 + rnd() * 6, 260, k * 40 + rnd() * 25);
  for (let k = 0; k < 7; k++) lines.push(k * 40 + rnd() * 8, -5, k * 40 + rnd() * 30, 250);
  for (let k = 0; k < 10; k++) { const x = rnd() * 250, y = rnd() * 240, a = rnd() * Math.PI, Lg = 30 + rnd() * 60; lines.push(x, y, x + Lg * Math.cos(a), y + Lg * Math.sin(a)); }
  const M = Geo.buildSegmentMap(Float64Array.from(lines), { tol: 0, stubPct: 0, split: true });
  const N = M.N, all = Array.from({ length: N }, (_, i) => i);
  const SA = Val.segAngles(M);
  console.log(`  ${N} segmen, ${SA.n} sambungan, sudut: selisih maks ${SA.maxDiff.toExponential(1)}`);
  ok(SA.bad === 0, 'sudut segmen: ' + JSON.stringify(SA.ex));
  const run = (o) => { const c = Tasks.seg.init(Object.assign({ N, len: M.len, outStart: M.outStart, outTo: M.outTo, outW: M.outW, inStart: M.inStart, inFrom: M.inFrom, inW: M.inW, outX: M.outX, inX: M.inX, parent: M.parent }, o)); return Tasks.seg.run(c, 0, N); };
  for (const [rtype, radii] of [['metric', [-1, 120, 300]], ['angular', [-1, 1, 2.5]], ['steps', [3]]]) {
    for (const bins of [1024, 8]) {
      const R = run({ radii, choice: true, radiusType: rtype, analysis: 'tulip', bins });
      for (let q = 0; q < radii.length; q++) {
        const VT = Val.segTulip(M, all, radii[q], rtype, bins);
        const c1 = Val.compare('nc', all.map(i => R.nc[q][i]), VT.map(o => o.nc), all), c2 = Val.compare('td', all.map(i => R.td[q][i]), VT.map(o => o.td), all);
        ok(c1.allIdent && c2.allIdent, `tulip ${bins} ${rtype} R${radii[q]}: NC ${c1.ident}/${c1.n}, TD ${c2.ident}/${c2.n} (maks ${c2.maxAbs})`);
      }
      if (rtype === 'metric') {
        const ex = Val.segChoiceExact(M, bins), c = Val.compare('ch', Array.from(R.choice[0]), Array.from(ex), all);
        const sa = R.choice[0].reduce((a, b) => a + b, 0), sv = ex.reduce((a, b) => a + b, 0);
        console.log(`  choice tulip ${bins} (satu pohon/akar) vs choice eksak: R² ${c.r2.toFixed(4)}, MAPE ${(c.mape || 0).toFixed(1)} %, Σ ${sa.toFixed(0)} vs ${sv.toFixed(1)}`);
        ok(c.r2 > 0.8, 'choice tulip vs eksak R² wajar: ' + c.r2);
      }
    }
  }
  // 1.29 (A4): tulip seperti depthmapX lengkap — choice berradius dan ukuran berbobot; topologis/metrik dengan choice & radius
  {
    const Wt = Float64Array.from(M.len, (v, i) => v * (1 + (i % 5) * 0.3));   // bobot: panjang × faktor
    let bad = 0, tests = 0, maxRel = 0;
    const rel = (a, b) => (isNaN(a) && isNaN(b)) ? 0 : Math.abs(a - b) / Math.max(1, Math.abs(a), Math.abs(b));
    for (const [rtype, radii] of [['metric', [-1, 120, 300]], ['angular', [-1, 1, 2.5]], ['steps', [-1, 3]]]) {
      for (const bins of [1024, 8]) {
        const R = run({ radii, choice: true, radiusType: rtype, analysis: 'tulip', bins, weights: Wt });
        for (let q = 0; q < radii.length; q++) {
          const V = Val.segTulipOfficial(M, all, radii[q], rtype, bins, Wt);
          for (let i = 0; i < N; i++) {
            const o = V.per[i]; tests++;
            const r = Math.max(rel(R.nc[q][i], o.nc), rel(R.td[q][i], o.td), rel(R.tw[q][i], o.tw), rel(R.twd[q][i], o.twd), rel(R.choice[q][i], V.ch[i]), rel(R.choiceW[q][i], V.chw[i]));
            if (r > maxRel) maxRel = r;
            if (r > 1e-9) { bad++; if (bad < 4) console.log('  beda tulip', rtype, bins, radii[q], i, [R.choice[q][i], V.ch[i], R.choiceW[q][i], V.chw[i]]); }
          }
        }
      }
    }
    console.log(`  tulip lengkap (choice berradius + berbobot): ${tests} nilai-segmen, beda ${bad}, selisih relatif maks ${maxRel.toExponential(1)}`);
    ok(bad === 0, 'tulip depthmapX lengkap: aplikasi = validator');
    let badT = 0, testsT = 0;
    for (const at of ['topological', 'metric']) {
      const radii = [-1, 150, 400];
      const R = run({ radii, choice: true, analysis: at });
      for (let q = 0; q < radii.length; q++) {
        const V = Val.segTopoMet(M, all, radii[q], at === 'metric');
        for (let i = 0; i < N; i++) {
          const o = V.per[i]; testsT++;
          const r = Math.max(rel(R.md[q][i], o.md), rel(R.td[q][i], o.td), rel(R.wmd[q][i], o.wmd), rel(R.total[q][i], o.total), rel(R.wtotal[q][i], o.wtotal), rel(R.choice[q][i], V.ch[i]), rel(R.choiceW[q][i], V.chw[i]));
          if (r > 1e-9) { badT++; if (badT < 4) console.log('  beda', at, radii[q], i, [R.md[q][i], o.md, R.choice[q][i], V.ch[i]]); }
        }
      }
    }
    console.log(`  topologis/metrik (choice, [SLW], radius): ${testsT} nilai-segmen, beda ${badT}`);
    ok(badT === 0, 'segmen topologis/metrik: aplikasi = validator');
  }
  // tulip pada salib & rantai lurus (dihitung tangan): choice eksak sama dengan aplikasi
  {
    const ch3 = Geo.segmentGraph(new Float64Array([0, 0, 1, 0, 1, 0, 2, 0, 2, 0, 3, 0]), new Int32Array([0, 1, 2]), 1e-9);
    const ex = Val.segChoiceExact(ch3, 1024);
    ok(near(ex[1], 2) && ex[0] === 0 && ex[2] === 0, 'choice eksak rantai lurus (berurutan): ' + Array.from(ex));
    const sq = Geo.buildSegmentMap(new Float64Array([0, 0, 10, 0, 10, 0, 10, 10, 10, 10, 0, 10, 0, 10, 0, 0]), { tol: 0, stubPct: 0, split: true });
    const exq = Val.segChoiceExact(sq, 1024);
    ok(Array.from(exq).every(v => near(v, 1)), 'choice eksak persegi: ' + Array.from(exq));
  }
  // sudut penuh
  const radA = [1.5, -1], RA = run({ radii: radA, analysis: 'angular', radiusType: 'angular' });
  const order = RA.radiiOrder;
  for (let q = 0; q < order.length; q++) {
    const VA = Val.segAngular(M, all, order[q]);
    const c1 = Val.compare('nc', all.map(i => RA.nc[q][i]), VA.map(o => o.nc), all), c2 = Val.compare('md', all.map(i => RA.md[q][i]), VA.map(o => o.md), all);
    ok(c1.allIdent && c2.allIdent, `sudut penuh R${order[q]}: NC ${c1.ident}/${c1.n}, MD ${c2.ident}/${c2.n} maks ${c2.maxAbs}`);
  }
  const VE = Val.segExact(M, all, 'angular'), cE = Val.compare('md', all.map(i => RA.md[order.length - 1][i]), VE.map(o => o.md), all);
  console.log(`  sudut penuh (kunjungan sekali per segmen) vs jarak sudut eksak per arah: MAPE ${cE.mape.toFixed(3)} %, maks ${cE.maxPct.toFixed(2)} %, R² ${cE.r2.toFixed(5)}`);
  // topologis & metrik vs eksak
  for (const at of ['topological', 'metric']) {
    const R = run({ radii: [-1], analysis: at, choice: true });
    const VX = Val.segExact(M, all, at);
    const c = Val.compare('md', all.map(i => R.md[0][i]), VX.map(o => o.md), all), cn = Val.compare('n', all.map(i => R.total[0][i]), VX.map(o => o.nc), all);
    console.log(`  ${at} (depthmapX) vs Dijkstra eksak: MD MAPE ${c.mape.toFixed(3)} %, maks ${c.maxPct.toFixed(2)} %, R² ${c.r2.toFixed(5)}; jumlah segmen identik ${cn.ident}/${cn.n}`);
    ok(cn.allIdent, at + ' jumlah segmen terjangkau');
    if (at === 'topological') ok(c.allIdent, 'topologis = 0-1 BFS eksak: ' + c.ident + '/' + c.n);
  }
}

// ---------- 5. J-graph ----------
console.log('J-graph');
{
  const rnd = rndGen(3), k = 30, edges = [];
  for (let i = 1; i < k; i++) edges.push({ a: i, b: Math.floor(rnd() * i) });
  for (let q = 0; q < 8; q++) { const a = Math.floor(rnd() * k), b = Math.floor(rnd() * k); if (a !== b && !edges.some(e => (e.a === a && e.b === b) || (e.a === b && e.b === a))) edges.push({ a, b }); }
  const G = Geo.jgraph(k, edges, 0), V = Val.jgraph(k, edges, 0);
  for (const [ka, kv] of [['conn', 'conn'], ['td', 'td'], ['nc', 'nc'], ['md', 'md'], ['ra', 'ra'], ['rra', 'rra'], ['integ', 'integ'], ['ctrl', 'control']]) {
    const c = Val.compare(ka, Array.from(G[ka]), V.rows.map(o => o[kv]), V.rows.map(o => o.id));
    ok(c.allIdent, `J-graph ${ka}: ${c.ident}/${c.n}`);
  }
  ok(Array.from(G.depth).every((d, i) => d === V.depth[i]) && G.rings === V.rings && G.comps === V.comps, 'J-graph kedalaman/cincin');
}

// ---------- 6. regresi OLS ----------
console.log('OLS');
{
  const rnd = rndGen(9), X = [], y = [];
  for (let i = 0; i < 60; i++) { const a = rnd() * 10, b = rnd() * 5 + a * 0.3; X.push([a, b]); y.push(1.5 + 0.8 * a - 0.4 * b + (rnd() - 0.5)); }
  const A = Geo.Stat.ols(X, y), V = Val.ols(X, y);
  const c = Val.compare('beta', Array.from(A.beta), Array.from(V.beta), [0, 1, 2], { tol: 1e-9 });
  const cse = Val.compare('se', Array.from(A.se), Array.from(V.se), [0, 1, 2], { tol: 1e-9 });
  ok(c.allIdent && cse.allIdent && near(A.r2, V.r2) && near(A.rmse, V.rmse), `OLS QR vs persamaan normal: β ${c.maxAbs}, SE ${cse.maxAbs}, R² ${A.r2} vs ${V.r2}`);
}


// ---------- 1.29: VGA metrik/sudut + gabung titik antarlantai ----------
console.log('VGA metrik, sudut, gabung lantai');
{
  // dua "lantai" berdampingan dengan dinding dalam; tangga di ujung kiri bawah tiap lantai
  const mk = (ox) => [ox, 0, ox + 16, 0, ox + 16, 0, ox + 16, 12, ox + 16, 12, ox, 12, ox, 12, ox, 0, ox + 6, 0, ox + 6, 7, ox + 10, 12, ox + 10, 5, ox + 3, 9, ox + 5, 9];
  let tot = 0, badG = 0, badP = 0, exStats = [];
  for (const [seed, s, merges] of [[3, 0.6, 2], [5, 0.9, 1], [9, 0.7, 0], [13, 0.8, 3]]) {
    const rnd = rndGen(seed), walls = mk(0).concat(mk(20));
    for (let k = 0; k < 4; k++) { const ox = rnd() < 0.5 ? 0 : 20, x = ox + 1 + rnd() * 14, y = 1 + rnd() * 10, a = rnd() * Math.PI, L = 0.5 + rnd() * 2; walls.push(x, y, x + L * Math.cos(a), y + L * Math.sin(a)); }
    const segs = new Float64Array(walls);
    // isi kedua lantai: grid sama, dua benih
    const bb = Geo.bboxOf([segs]), g = Geo.makeGrid(bb, s), blocked = Geo.blockCells(g, segs), filled = new Uint8Array(g.w * g.h);
    for (const [sx, sy] of [[1.2, 1.2], [21.2, 1.2]]) Geo.floodFill(g, blocked, filled, Math.floor((sx - g.x0) / s), Math.floor((sy - g.y0) / s));
    const cg = []; for (let k = 0; k < filled.length; k++) if (filled[k]) cg.push(k);
    const n = cg.length, Wd = (n + 31) >>> 5, cellGrid = Int32Array.from(cg);
    let i0 = 1e9, j0 = 1e9, i1 = -1, j1 = -1;
    for (const k of cg) { const i = k % g.w, j = (k / g.w) | 0; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    const M = Tasks.vis.run(Tasks.vis.init({ n, w: g.w, s, x0: g.x0, y0: g.y0, i0, j0, i1, j1, cellGrid, segs: Geo.mergeCollinear(segs, s * 1e-6) }), 0, n).rows;
    const nbs = Array.from({ length: n }, (_, u) => { const l = []; for (let w = 0; w < Wd; w++) { let b = M[u * Wd + w]; while (b) { const t = b & -b; l.push((w << 5) + 31 - Math.clz32(t)); b ^= t; } } return l; });
    const corner = new Uint8Array(n);
    for (let f = 0; f < n; f++) { const c = cg[f], i = c % g.w, j = (c / g.w) | 0; let b = blocked[c]; for (let dj = -1; dj <= 1 && !b; dj++) for (let di = -1; di <= 1 && !b; di++) { const ni = i + di, nj = j + dj; if (ni >= 0 && nj >= 0 && ni < g.w && nj < g.h && blocked[nj * g.w + ni]) b = 1; } corner[f] = b; }
    // pasangan gabung: sel kiri-bawah lantai 1 ↔ lantai 2 (dan beberapa acak)
    const merge = new Int32Array(n).fill(-1), idx = new Map(cg.map((c, f) => [c, f]));
    const cellOf = (x, y) => idx.get(Math.floor((y - g.y0) / s) * g.w + Math.floor((x - g.x0) / s));
    for (let q = 0; q < merges; q++) {
      const x = 1.3 + q * 1.1, y = 1.3 + q * 0.7, a = cellOf(x, y), b = cellOf(x + 20, y);
      if (a !== undefined && b !== undefined && merge[a] < 0 && merge[b] < 0) { merge[a] = b; merge[b] = a; }
    }
    const mg = merges ? merge : null;
    const gi = Int32Array.from(cg, c => c % g.w), gj = Int32Array.from(cg, c => (c / g.w) | 0);
    const all = Array.from({ length: n }, (_, i) => i);
    for (const radius of [-1, 3]) {
      // (a) ukuran global dengan gabungan: VgaTask (bitset) vs port langsung depthmapX
      const R = Tasks.vga.run(Tasks.vga.init({ matrix: M, n, W: Wd, radius, local: false, global: true, merge: mg }), 0, n);
      const Vv = Val.vgaMeasures({ n, nb: u => nbs[u], px: Float64Array.from(cg, () => 0), py: Float64Array.from(cg, () => 0), radius, merge: mg }, all);
      for (let f = 0; f < n; f++) if (R.nc[f] !== Vv[f].nc || !near(R.md[f], Vv[f].md, 1e-12) || !near(R.integ[f], Vv[f].integ, 1e-12)) badG++;
    }
    for (const kind of ['metric', 'angular']) for (const radius of [-1, kind === 'metric' ? 4 : 1]) {
      const c = Tasks.vpath.init({ n, w: g.w, W: Wd, cellGrid, matrix: M, corner, merge: mg, s, kind, radius });
      const sub = all.filter(i => i % 3 === 0), RA = {};
      for (const f of sub) { const r1 = Tasks.vpath.run(c, f, f + 1); for (const k in r1) if (k[0] !== '_') (RA[k] = RA[k] || new Float64Array(n).fill(NaN))[f] = r1[k][0]; }
      const RV = Val.vgaPath({ n, nb: u => nbs[u], gi, gj, corner, merge: mg, s }, sub, kind, radius);
      const keys = kind === 'metric' ? ['mspa', 'mspl', 'msld', 'mnc'] : ['amd', 'atd', 'anc'];
      for (let q = 0; q < sub.length; q++) for (const k of keys) { const f = sub[q], a = RA[k][f], v = RV[q][k]; if (!(a === v || (a !== a && v !== v))) { badP++; if (badP < 4) console.log('  beda', kind, radius, f, k, a, v); } }
      if (kind === 'metric' && radius === -1 && !mg) {
        const sub2 = all.filter(i => i % 3 === 0), EX = Val.vgaMetricExact({ n, nb: u => nbs[u], gi, gj, s }, sub2);
        exStats.push(Val.compare('MSPD', sub2.map(f => RA.mspl[f]), EX.map(e => e.mspl), sub2.map((_, i) => i)));
      }
    }
    tot += n;
  }
  console.log(`  ${tot} sel: global+gabung beda ${badG}, metrik/sudut beda ${badP}`);
  ok(badG === 0, 'VGA global dengan gabung lantai = port langsung depthmapX');
  ok(badP === 0, 'VGA metrik/sudut (antrean prioritas) = validator (pencarian linear), bit demi bit');
  for (const c of exStats) console.log(`  eksak vs aturan "belok di dekat dinding": MAPE ${c.mape.toFixed(4)} %, maks ${c.maxPct.toFixed(3)} %, R² ${c.r2.toFixed(6)}`);
  ok(exStats.length > 0 && exStats.every(c => c.maxPct < 5), 'pendekatan metrik depthmapX dekat dengan jalur eksak');
}

// ---------- 1.29: convex map otomatis ----------
console.log('Convex map');
{
  const plans = {
    L: [[[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]], [[1, 1]], 2],
    U: [[[0, 0], [12, 0], [12, 10], [8, 10], [8, 4], [4, 4], [4, 10], [0, 10]], [[1, 1]], 3],
    plus: [[[4, 0], [8, 0], [8, 4], [12, 4], [12, 8], [8, 8], [8, 12], [4, 12], [4, 8], [0, 8], [0, 4], [4, 4]], [[6, 6]], 3],
  };
  // denah rumah: koridor L + kamar dengan pintu 0,9 m
  const house = [0, 0, 20, 0, 20, 0, 20, 14, 20, 14, 0, 14, 0, 14, 0, 0,
    0, 8, 4.5, 8, 5.4, 8, 12, 8, 12, 8, 12, 14, 8, 0, 8, 3.5, 8, 4.4, 8, 8, 14, 0, 14, 5, 14, 5.9, 14, 8, 14, 8, 20, 8];
  const cases = Object.entries(plans).map(([nm, [poly, seeds, expect]]) => { const w = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; w.push(a[0], a[1], b[0], b[1]); } return { nm, w, seeds, expect }; });
  cases.push({ nm: 'rumah', w: house, seeds: [[1, 1], [10, 1], [16, 1], [16, 12], [3, 12], [9, 11]], expect: null });
  for (const C of cases) {
    const segs = new Float64Array(C.w), s = 0.5, bb = Geo.bboxOf([segs]), g = Geo.makeGrid(bb, s), blocked = Geo.blockCells(g, segs), filled = new Uint8Array(g.w * g.h);
    for (const [x, y] of C.seeds) Geo.floodFill(g, blocked, filled, Math.floor((x - g.x0) / s), Math.floor((y - g.y0) / s));
    const R0 = Geo.detectRooms(g, blocked, filled, segs, 1.2, []);
    const R = Geo.convexPartition(g, blocked, R0, { tau: 0.93, minCells: 4 });
    const V = Val.convexCheck({ w: g.w, h: g.h, s, x0: g.x0, y0: g.y0, filled, label: R.label, k: R.k, walls: segs, edges: R.edges });
    const below = V.conv.filter(v => !(v >= 0.93)).length;
    let cdiff = 0; R.rooms.forEach((r, i) => { if (Math.abs(r.conv - V.conv[i]) > 1e-9) cdiff++; });
    console.log(`  ${C.nm}: ${R0.k} ruang → ${R.k} ruang cembung, ${R.cuts.length} potong; kecembungan min ${Math.min(...V.conv).toFixed(3)}; hubungan aplikasi ${V.edgesApp}, validator ${V.edgesVal}`);
    ok(V.unlabeled === 0 && V.split === 0, `convex ${C.nm}: sel tanpa ruang ${V.unlabeled}, ruang terpecah ${V.split}`);
    ok(below === 0, `convex ${C.nm}: ${below} ruang belum cembung`);
    ok(cdiff === 0, `convex ${C.nm}: kecembungan aplikasi ≠ validator (${cdiff})`);
    ok(!V.onlyApp.length && !V.onlyVal.length, `convex ${C.nm}: hubungan berbeda ${V.onlyApp} | ${V.onlyVal}`);
    if (C.expect) ok(R.k === C.expect, `convex ${C.nm}: ${R.k} ruang, seharusnya ${C.expect}`);
  }
}

// ---------- 1.29: all-line map + fewest-line map ----------
console.log('All-line / fewest-line map');
{
  const polyW = (poly) => { const w = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; w.push(a[0], a[1], b[0], b[1]); } return w; };
  const cases = [
    ['L', polyW([[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]]), [1, 1]],
    ['plus', polyW([[4, 0], [8, 0], [8, 4], [12, 4], [12, 8], [8, 8], [8, 12], [4, 12], [4, 8], [0, 8], [0, 4], [4, 4]]), [6, 6]],
    ['kolom', polyW([[0, 0], [20, 0], [20, 14], [0, 14]]).concat(polyW([[6, 5], [8, 5], [8, 7], [6, 7]]), polyW([[12, 8], [14, 8], [14, 10], [12, 10]])), [1, 1]],
    ['blok kota', polyW([[0, 0], [60, 0], [60, 60], [0, 60]]).concat(polyW([[8, 8], [24, 8], [24, 22], [8, 22]]), polyW([[32, 6], [52, 6], [52, 20], [32, 20]]), polyW([[10, 32], [26, 32], [26, 52], [10, 52]]), polyW([[36, 30], [50, 30], [50, 50], [36, 50]])), [2, 2]],
  ];
  for (const [nm, w, seed] of cases) {
    const A = Geo.allLineMap(new Float64Array(w), seed), F = Geo.fewestLineMaps(A);
    const C = Val.allLineCheck({ lines: A.lines, vertices: A.vertices, walls: A.wallSegs, subsets: F.subsets, minimal: F.minimal, conn: F.conn });
    console.log(`  ${nm}: ${A.nVertex} sudut, all-line ${C.n}, subsets ${C.nS}, minimal ${C.nM}; radial ${A.radials.length}; kelompok ${C.compAll}/${C.compS}/${C.compM}`);
    ok(C.n > 0 && C.fewCorners === 0 && C.crossing === 0 && C.dups === 0, `all-line ${nm}: sudut<2 ${C.fewCorners}, menembus ${C.crossing}, kembar ${C.dups}`);
    ok(C.connDiff === 0, `all-line ${nm}: hubungan berbeda ${C.connDiff}`);
    ok(C.notSub === 0 && C.compAll === C.compS && C.compAll === C.compM, `fewest-line ${nm}: bukan bagian ${C.notSub}, kelompok ${C.compAll}/${C.compS}/${C.compM}`);
    ok(C.nM <= C.nS && C.nS <= C.n, `fewest-line ${nm}: jumlah garis tidak menurun`);
  }
}
// ---------- 1.29.1: Tahap C — all-line / fewest-line identik dengan depthmapXcli 0.10.0 ----------
console.log('Tahap C: all-line / fewest-line vs depthmapXcli 0.10.0');
{
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'fixtures', 'tahap_c');
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'kasus.json'), 'utf8'));
  const readCsv = f => { const t = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/), h = t[0].split(','), ix = n => h.indexOf(n);
    return t.slice(1).map(l => { const v = l.split(',').map(Number); return [v[ix('x1')], v[ix('y1')], v[ix('x2')], v[ix('y2')]]; }); };
  const toList = F => { const o = []; for (let i = 0; i < F.length; i += 4) o.push([F[i], F[i + 1], F[i + 2], F[i + 3]]); return o; };
  let tot = [0, 0, 0];
  for (const [nm, seed] of Object.entries(meta.benih)) {
    const r = Geo.parseDXF(fs.readFileSync(path.join(dir, nm, 'plan.dxf'), 'utf8')); let segs = [];
    for (const l of r.layers.values()) segs = segs.concat(Array.from(l.segs));
    const walls = Geo.mergeCollinear(new Float64Array(segs), 1e-9);
    const A = Geo.allLineMap(walls, seed), F = Geo.fewestLineMaps(A);
    const bb = Geo.bboxOf([walls]), tol = 1e-6 * Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0);
    const same = (app, dmx) => {   // pencocokan satu-satu, ujung tak berurutan
      if (app.length !== dmx.length) return false;
      const used = new Array(dmx.length).fill(false);
      return app.every(p => { const j = dmx.findIndex((q, k) => !used[k] && (Math.max(Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(p[2] - q[2], p[3] - q[3])) <= tol || Math.max(Math.hypot(p[0] - q[2], p[1] - q[3]), Math.hypot(p[2] - q[0], p[3] - q[1])) <= tol)); if (j < 0) return false; used[j] = true; return true; });
    };
    const res = [['all', A.lines], ['subsets', F.subsets], ['minimal', F.minimal]].map(([k, L]) => {
      const dm = readCsv(path.join(dir, nm, k === 'all' ? 'all.csv' : `few_${k}.csv`)); return [toList(L).length, dm.length, same(toList(L), dm)]; });
    console.log(`  ${nm}: all-line ${res[0][0]}/${res[0][1]}, subsets ${res[1][0]}/${res[1][1]}, minimal ${res[2][0]}/${res[2][1]}`);
    res.forEach((x, k) => { ok(x[2], `Tahap C ${nm}: ${['all-line', 'subsets', 'minimal'][k]} tidak identik dengan depthmapXcli (${x[0]} vs ${x[1]} garis)`); tot[k] += x[1]; });
  }
  ok(tot[0] === 1123 && tot[1] === 334 && tot[2] === 53, `Tahap C: jumlah garis acuan berubah ${tot}`);
  for (const sd of meta.gagal_di_depthmapx.kantor) {   // titik benih yang juga ditolak depthmapX
    const r = Geo.parseDXF(fs.readFileSync(path.join(dir, 'kantor', 'plan.dxf'), 'utf8')); let segs = [];
    for (const l of r.layers.values()) segs = segs.concat(Array.from(l.segs));
    let thrown = false; try { Geo.allLineMap(Geo.mergeCollinear(new Float64Array(segs), 1e-9), sd); } catch (e) { thrown = true; }
    ok(thrown, `Tahap C kantor: benih ${sd} ditolak depthmapX tetapi diterima aplikasi`);
  }
}
console.log(fails ? `${fails} uji validator GAGAL` : 'Semua uji validator lulus');
process.exitCode = fails ? 1 : 0;
