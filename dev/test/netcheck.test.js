// Uji pemeriksa & perapian jaringan (dev/src/netcheck.js) + validator independen (Val.netTopo)
// Jalankan: node dev/test/netcheck.test.js
const Geo = require('../src/netcheck.js');
const Val = require('../src/validate.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('GAGAL:', msg); } else console.log('  ok', msg); };
const F = a => new Float64Array(a.flat());
const cnt = (R, t) => R.counts[t] || 0;
const valCheck = (segs, R, model, tol, label) => {
  const V = Val.netTopo(segs, model, tol);
  ok(V.components === R.comps.length, `${label}: jumlah kelompok aplikasi ${R.comps.length} = validator ${V.components}`);
  ok(V.freeEnds === R.freeEnds, `${label}: ujung bebas aplikasi ${R.freeEnds} = validator ${V.freeEnds}`);
};

/* ---------- 1. model node (as jalan / OSM) ---------- */
console.log('Model node (as jalan)');
const road = [
  [0, 0, 50, 0], [50, 0, 100, 0],          // 0,1 jalan utama (2 potongan)
  [50, 0, 50, 50],                         // 2 cabang, ujung (50,50) buntu asli
  [50, 50, 52, 52], [52, 52, 54, 50], [54, 50, 53, 48], // 3-5 kait pendek: ujung (53,48) dekat garis 2 tetapi lewat jaringan dekat → BUKAN celah
  [80, 3, 80, 40],                         // 6 undershoot 3 m
  [20, 0, 20, -30],                        // 7 ujung di tengah garis 0 tanpa simpul (onLine)
  [35, 1.5, 35, -40],                      // 8 kebablasan 1,5 m (trim)
  [65, -30, 65, 30],                       // 9 bersilangan tanpa simpul
  [0, 0, 50, 0],                           // 10 garis ganda dari 0
  [10, 10, 10, 10],                        // 11 garis ≈ 0
  [300, 0, 320, 0], [320, 0, 320, 20],     // 12,13 pulau
  [90, -30, 90, 30]                        // 14 jembatan (level 1) melintas di atas jalan utama
];
const lev = new Int8Array(road.length); lev[14] = 1;
const segs = F(road);
const R = Geo.netCheck(segs, { model: 'node', tol: 0, snap: 5, level: lev });
ok(cnt(R, 'gap') === 3, 'tiga celah (undershoot, onLine, trim): ' + cnt(R, 'gap'));
const g = R.issues.filter(o => o.type === 'gap');
ok(g.some(o => o.lines[0] === 6 && o.how === 'extend' && Math.abs(o.d - 3) < 1e-9 && Math.abs(o.ty) < 1e-9), 'undershoot diperpanjang tepat 3 m ke y = 0');
ok(g.some(o => o.lines[0] === 7 && o.how === 'onLine'), 'ujung di tengah garis tanpa simpul');
ok(g.some(o => o.lines[0] === 8 && o.how === 'trim' && Math.abs(o.d - 1.5) < 1e-9), 'kebablasan dipangkas 1,5 m');
ok(!g.some(o => o.lines[0] === 5), 'kait pendek tidak dianggap celah');
ok(cnt(R, 'cross') === 1 && R.issues.find(o => o.type === 'cross').lines.includes(9), 'persilangan tanpa simpul (garis 9)');
ok(!R.issues.some(o => o.lines && o.lines.includes(14) && o.type === 'cross'), 'jembatan tidak dilaporkan sebagai persilangan');
ok(cnt(R, 'dup') === 1, 'satu garis ganda');
ok(cnt(R, 'tiny') === 1, 'satu garis ≈ 0');
ok(R.status === 'bad', 'status belum siap');
valCheck(segs, R, 'node', 0, 'sebelum');

const Rp = Geo.netRepair(segs, { model: 'node', tol: 0, snap: 5, level: lev }, { tiny: true, dup: true, overlap: true, gap: true, cross: true, bridge: true, comps: 'keep', merge: -1 });
const A = Rp.after;
ok(!A.issues.length, 'setelah dirapikan tidak ada temuan: ' + JSON.stringify(A.counts));
// kelompok: jaringan utama, pulau, jembatan (tanpa jalan pendekat) → 3
ok(A.comps.length === 3, 'kelompok setelah dirapikan = 3 (utama, pulau, jembatan): ' + A.comps.length);
valCheck(Rp.segs, A, 'node', 0, 'sesudah');
// mesin segmen aplikasi melihat sambungan yang sama
const SM = Geo.buildSegmentMap(Rp.segs, { tol: 0, split: false });
ok(SM && SM.segs, 'peta segmen bisa dibentuk dari hasil rapikan');
const Rr = Geo.netRepair(segs, { model: 'node', tol: 0, snap: 5, level: lev }, { tiny: true, dup: true, overlap: true, gap: true, cross: true, comps: 'remove', merge: -1 });
ok(Rr.after.comps.length === 1 && Rr.after.status === 'ok', 'opsi hapus kelompok kecil → 1 kelompok, status siap: ' + Rr.after.status);
// hasil yang sudah rapi tidak berubah bila dirapikan lagi
const R2 = Geo.netRepair(Rr.segs, { model: 'node', tol: 0, snap: 5, level: Rr.level }, { tiny: true, dup: true, overlap: true, gap: true, cross: true, comps: 'keep', merge: -1 });
ok(R2.changes.length === 0 && R2.segs.length === Rr.segs.length && R2.segs.every((v, k) => v === Rr.segs[k]), 'perapian kedua tidak mengubah apa pun (idempoten)');
// skip: temuan yang tidak dicentang tidak diperbaiki
const skipKey = g.find(o => o.lines[0] === 6).key;
const Rs = Geo.netRepair(segs, { model: 'node', tol: 0, snap: 5, level: lev }, { gap: true, skip: new Set([skipKey]) });
ok(Rs.after.issues.some(o => o.type === 'gap' && Math.abs(o.x - 80) < 1e-9), 'temuan yang dikecualikan tetap ada');

/* ---------- 2. model axial ---------- */
console.log('Model axial');
const ax = [
  [0, 0, 100, 0],        // 0
  [50, -50, 50, 50],     // 1 berpotongan dengan 0
  [80, 3, 80, 40],       // 2 undershoot 3
  [20, -30, 20, 30],     // 3 jembatan level 1 di atas 0
  [500, 0, 520, 0],      // 4 pulau jauh
  [0, 0, 100, 0]         // 5 ganda
];
const lv2 = new Int8Array(ax.length); lv2[3] = 1;
const s2 = F(ax);
const Ra = Geo.netCheck(s2, { model: 'axial', tol: 0, snap: 5, level: lv2 });
ok(cnt(Ra, 'gap') === 1 && cnt(Ra, 'bridge') >= 1 && cnt(Ra, 'dup') === 1, 'axial: celah 1, jembatan, ganda 1: ' + JSON.stringify(Ra.counts));
valCheck(s2, Ra, 'axial', 0, 'axial sebelum');
const Pa = Geo.netRepair(s2, { model: 'axial', tol: 0, snap: 5, level: lv2 }, { tiny: true, dup: true, overlap: true, gap: true, bridge: true, comps: 'keep', merge: -1 });
ok(!Pa.after.issues.length, 'axial: tidak ada temuan setelah dirapikan ' + JSON.stringify(Pa.after.counts));
ok(Pa.unlinks.length >= 1, 'axial: jembatan diberi unlink');
const un = new Set(Pa.unlinks.map(u => Geo.pairKey(u[0], u[1])));
const G = Geo.axialGraph(Pa.segs, 0, { unlinks: un });
const deg = i => G.st[i + 1] - G.st[i];
const bridgeIdx = Array.from(Pa.level).indexOf(1);
ok(deg(bridgeIdx) === 0, 'axial: jembatan tidak lagi tersambung ke jalan di bawahnya');
const unKeys = new Set(Pa.unlinks.map(u => Math.min(u[0], u[1]) + ',' + Math.max(u[0], u[1])));
const Va = Val.netTopo(Pa.segs, 'axial', 0, unKeys);
ok(Va.components === Pa.after.comps.length, `axial sesudah: kelompok aplikasi ${Pa.after.comps.length} = validator ${Va.components}`);

/* ---------- 3. data as jalan pada model axial: rasio titik semu ---------- */
const chain = []; for (let k = 0; k < 10; k++) chain.push([k * 10, Math.sin(k) * 2, (k + 1) * 10, Math.sin(k + 1) * 2]);
const Rc = Geo.netCheck(F(chain), { model: 'axial', tol: 0, snap: 5 });
ok(Rc.pseudoRatio > 0.8 && Rc.reasons.some(r => r.code === 'centre'), 'jalan berkelok terdeteksi sebagai data as jalan (rasio ' + Rc.pseudoRatio.toFixed(2) + ')');
const Pm = Geo.netRepair(F(chain), { model: 'axial', tol: 0, snap: 5 }, { merge: 3 });
ok(Pm.segs.length / 4 < chain.length, 'gabung potongan segaris mengurangi garis: ' + chain.length + ' → ' + Pm.segs.length / 4);

/* ---------- 4. jaringan acak besar: aplikasi vs validator ---------- */
console.log('Jaringan acak');
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const model of ['axial', 'node']) {
  const L = [];
  for (let k = 0; k < 400; k++) { const x = rnd() * 500, y = rnd() * 500, a = rnd() * Math.PI, r = 5 + rnd() * 40; L.push([x, y, x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  // sebagian ujung menempel persis di ujung garis lain (simpul)
  for (let k = 1; k < 400; k += 3) { L[k][0] = L[k - 1][2]; L[k][1] = L[k - 1][3]; }
  const sr = F(L);
  const Rr2 = Geo.netCheck(sr, { model, tol: 0, snap: 3 });
  valCheck(sr, Rr2, model, 0, 'acak ' + model);
  const Pr = Geo.netRepair(sr, { model, tol: 0, snap: 3 }, { tiny: true, dup: true, overlap: true, gap: true, cross: true, bridge: true, comps: 'keep', merge: -1 });
  ok((Pr.after.counts.gap || 0) === 0, `acak ${model}: celah ${Rr2.counts.gap || 0} → ${Pr.after.counts.gap || 0}`);
  ok(Pr.after.comps.length <= Rr2.comps.length, `acak ${model}: kelompok ${Rr2.comps.length} → ${Pr.after.comps.length}`);
  valCheck(Pr.segs, Pr.after, model, 0, 'acak ' + model + ' sesudah');
}

/* ---- 1.23.0: kelas jalan OSM, tag width, simpangan per garis ---- */
{
  const o = [110.3658, -7.7926], d = 1 / 111320, c = Math.cos(o[1] * Math.PI / 180);
  const W = (id, tags, pts) => ({ type: 'way', id, tags, geometry: pts.map(p => ({ lat: o[1] + p[1] * d, lon: o[0] + p[0] * d / c })) });
  const json = { elements: [W(1, { highway: 'primary' }, [[0, 0], [100, 0]]), W(2, { highway: 'secondary', width: '9 m' }, [[0, 50], [100, 50], [200, 50]]),
    W(3, { highway: 'tertiary' }, [[0, 90], [50, 90]]), W(4, { highway: 'residential', width: '5,5' }, [[0, 100], [100, 100]]), W(5, { highway: 'service' }, [[0, 120], [10, 120]]),
    W(6, { highway: 'footway', width: '3ft' }, [[0, 200], [50, 200]])] };
  const r = Geo.parseOverpass(json, { origin: o, cats: new Set(['major', 'minor', 'foot']), bbox: [o[1] - 300 * d, o[0] - 300 * d, o[1] + 300 * d, o[0] + 300 * d] });
  const names = [...r.layers.keys()].sort().join(',');
  ok(names === 'OSM_JALAN_KOLEKTOR,OSM_JALAN_LINGKUNGAN,OSM_JALAN_LOKAL,OSM_JALAN_SERVIS,OSM_JALAN_UTAMA,OSM_JALUR_PEJALAN', 'layer per kelas jalan: ' + names);
  const K = r.layers.get('OSM_JALAN_KOLEKTOR');
  ok(K.cls === 'kolektor' && K.wid.length === 2 && K.wid[0] === 9 && K.wid[1] === 9, 'tag width 9 m per garis');
  ok(r.layers.get('OSM_JALAN_LINGKUNGAN').wid[0] === 5.5 && isNaN(r.layers.get('OSM_JALUR_PEJALAN').wid[0]) && isNaN(r.layers.get('OSM_JALAN_UTAMA').wid[0]), 'width 5,5 dibaca; 3ft (bukan meter) diabaikan');
  ok(Geo.layerClass({ name: 'OSM_JALAN_LINGKUNGAN (rapi)' }) === 'lingkungan' && Geo.layerClass({ name: 'OSM_JALAN_UTAMA_JEMBATAN' }) === 'arteri' && Geo.layerClass({ name: 'DINDING' }) === null, 'kelas dari nama layer (proyek lama, rapi, jembatan)');
  ok(Geo.ROAD_CLASSES.every(c => c.eps > 0) && Geo.roadClassOfHw('living_street').k === 'lingkungan', 'tabel kelas');
  // simpangan per garis: dua jalan bertikungan 2,5 m; jalan A (eps 3) diluruskan, jalan B (eps 1) tidak
  const segs = new Float64Array([0, 0, 100, 2.5, 100, 2.5, 200, 0, 0, 100, 100, 102.5, 100, 102.5, 200, 100]);
  const par = Int32Array.from([0, 1, 2, 3]);
  const m1 = Geo.mergeChains(segs, par, 1e-6, Float64Array.from([3, 3, 1, 1]), null);
  ok(m1.joined === 1 && m1.parent.length === 3, 'mergeChains per garis: hanya jalan berkelas lebar digabung');
  const m2 = Geo.mergeChains(segs, par, 1e-6, Float64Array.from([3, 1, 3, 3]), null);
  ok(m2.joined === 1, 'rantai campuran memakai simpangan terkecil (tidak digabung): ' + m2.joined);
  const P = Geo.netRepair(segs, { model: 'axial', tol: 0, snap: 1 }, Object.assign({ merge: 1, skip: new Set(), comps: 'keep' }, { mergeEps: Float64Array.from([3, 3, -1, -1]) }));
  ok(P.mergeInfo && P.mergeInfo.joined === 1 && P.segs.length / 4 === 3, 'netRepair mergeEps (−1 = nilai umum)');
}

console.log(fails ? `${fails} uji GAGAL` : 'Semua uji pemeriksa jaringan lulus');
process.exit(fails ? 1 : 0);
