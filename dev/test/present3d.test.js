// Uji geometri Mode Presentasi 3D (dev/src/present3d.js). Jalankan: node dev/test/present3d.test.js
const Geo = require('../src/present3d.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('GAGAL:', m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-9);
// cincin dari ruas berurutan + bangunan terpotong
const sq = (x, y, s) => [x, y, x + s, y, x + s, y, x + s, y + s, x + s, y + s, x, y + s, x, y + s, x, y];
const ch = Geo.p3Chain([...sq(0, 0, 10), ...sq(20, 0, 5), 50, 0, 60, 0, 60, 0, 60, 5]);
ok(ch.closed.length === 2 && ch.closed[0].length === 4 && ch.open.length === 1 && ch.open[0].length === 3, 'p3Chain');
// lubang: hanya cincin yang benar-benar di dalam
const H = Geo.p3Holes([[[0, 0], [10, 0], [10, 10], [0, 10]], [[3, 3], [6, 3], [6, 6], [3, 6]], [[9, 9], [15, 9], [15, 15], [9, 15]]]);
ok(H.length === 2 && H[0].holes.length === 1 && H[1].holes.length === 0, 'p3Holes');
// pemotongan lingkaran: ujung hasil potong tepat di lingkaran
const C = { cx: 5, cy: -3, R: 10, shape: 'circle' }, q = Geo.p3ClipCut(-20, -3, 30, 2, C);
ok(near(Math.hypot(q[0] - 5, q[1] + 3), 10) && near(Math.hypot(q[2] - 5, q[3] + 3), 10), 'p3ClipCut lingkaran');
ok(Geo.p3ClipCut(4, -3, 6, -3, C).join() === '4,-3,6,-3' && Geo.p3ClipCut(20, 20, 30, 20, C) === null, 'p3ClipCut di dalam / di luar');
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 500; i++) {   // panjang di dalam lingkaran vs pencacahan 20.000 titik
  const L = [rnd() * 40 - 15, rnd() * 40 - 23, rnd() * 40 - 15, rnd() * 40 - 23], r = Geo.p3ClipCut(...L, C), len = Math.hypot(L[2] - L[0], L[3] - L[1]);
  let n = 0; for (let k = 0; k < 2000; k++) { const t = (k + .5) / 2000; if (Geo.p3Inside(L[0] + (L[2] - L[0]) * t, L[1] + (L[3] - L[1]) * t, C)) n++; }
  if (!near(r ? Math.hypot(r[2] - r[0], r[3] - r[1]) : 0, n / 2000 * len, len / 900)) { ok(false, 'p3ClipCut acak ' + L); break; }
}
// data OSM
const o = [107.6, -6.9], P = (x, y) => { const l = Geo.localToLonLat(x, y, o); return { lon: l[0], lat: l[1] }; };
const X = Geo.osmContext([
  { type: 'way', id: 1, tags: { highway: 'primary', name: 'Jalan A' }, geometry: [P(0, 0), P(100, 0), P(200, 0)] },
  { type: 'way', id: 2, tags: { building: 'yes', 'building:levels': '3', shop: 'mall' }, geometry: [P(0, 0), P(10, 0), P(10, 10), P(0, 10), P(0, 0)] },
  { type: 'way', id: 3, tags: { building: 'yes', height: '12,5 m' }, geometry: [P(20, 0), P(30, 0), P(30, 10), P(20, 10), P(20, 0)] },
  { type: 'node', id: 4, tags: { natural: 'tree' }, ...P(5, 5) }, { type: 'node', id: 5, tags: { amenity: 'cafe' }, ...P(6, 5) }, { type: 'node', id: 6, tags: { amenity: 'bench' }, ...P(7, 5) },
  { type: 'way', id: 7, tags: { natural: 'tree_row' }, geometry: [P(0, 0), P(0, 40)] }], o);
ok(X.roads.length === 1 && X.roads[0][0] === 'Jalan A' && X.pois.length === 4 && X.trees.length === 12, 'osmContext ' + JSON.stringify(X));
ok(X.h.join() === '5,5,10.5,25,5,12.5', 'tinggi bangunan ' + X.h);
const Y = Geo.p3MergeCtx(X, X); ok(Y.roads.length === 1 && Y.trees.length === 12 && Y.pois.length === 4 && Y.h.length === 6, 'p3MergeCtx tanpa ganda');
const lb = Geo.p3RoadLabels([['B', [0, 0, 5, 0]], ['A', [0, 0, 3, 0]], ['A', [3, 0, 9, 0]], ['Luar', [99, 99, 120, 99]]], { cx: 0, cy: 0, R: 50, shape: 'square' });
ok(lb.length === 2 && lb[0].name === 'A' && lb[0].len === 9 && lb[0].x === 6, 'p3RoadLabels');
// elevasi: rumus Terrarium dan interpolasi pada bidang miring (bilinear harus eksak)
ok(Geo.terrariumH(128, 0, 0) === 0 && Geo.terrariumH(130, 203, 128) === 715.5, 'terrariumH');
const G = Geo.terrGrid([-300, -300, 300, 300], 65, o, 14, (i, j) => i * 0.5 - j * 0.25), p0 = Geo.terrPx(...Geo.localToLonLat(-300, -300, o), 14);
ok(near(G[0], (p0[0] - .5) * .5 - (p0[1] - .5) * .25, 0.006), 'terrGrid bidang miring');
const T = { N: 3, box: [0, 0, 20, 20], Z: [0, 1, 2, 10, 11, 12, 20, 21, 22] };
ok(near(Geo.p3Sample(T, 5, 15), 15.5) && near(Geo.p3Sample(T, 20, 20), 22, 1e-6) && Geo.p3Sample(T, -5, -5) === 0, 'p3Sample');
ok(/way\["highway"\]\["name"\]\(-6\.9100000,107\.6000000,-6\.9000000,107\.6100000\)/.test(Geo.p3Query([-6.91, 107.6, -6.9, 107.61])), 'p3Query');
console.log(fails ? `present3d: ${fails} UJI GAGAL` : 'present3d: potongan, bangunan, data OSM, elevasi OK'); if (fails) process.exit(1);
