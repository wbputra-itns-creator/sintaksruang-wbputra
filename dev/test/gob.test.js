// Uji fungsi Google Open Buildings (1.25.0): penyaringan sumber/confidence, cincin OSM, buang tumpang tindih, ubah ke garis.
// Validasi terhadap data asli Google ada di docs/BANGUNAN_GOOGLE.md (fixture dev/test/fixtures/gob_pontianak.json).
const Geo = require('../src/geom.js');
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('GAGAL:', msg); } else console.log('  ok', msg); };
const sq = (x, y, d) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]];
const F = (id, ring, src, conf) => ({ type: 'Feature', id, geometry: { type: 'Polygon', coordinates: [ring] }, properties: { bf_source: src, confidence: conf, area_in_meters: 100 } });
// 1. sumber & confidence
const feats = [F(1, sq(109, 0, 1e-4), 'google', 0.66), F(2, sq(109.001, 0, 1e-4), 'microsoft', null), F(3, sq(109.002, 0, 1e-4), 'google', 0.80),
  { type: 'Feature', id: 4, geometry: { type: 'MultiPolygon', coordinates: [[sq(109.003, 0, 1e-4)], [sq(109.004, 0, 1e-4)]] }, properties: { bf_source: 'google', confidence: 0.9 } }];
ok(Geo.gobPolys(feats).length === 3, 'hanya bf_source google (Microsoft dibuang)');
ok(Geo.gobPolys(feats, 0.75).map(g => g.id).join() === '3,4', 'confidence ≥ 0,75');
ok(Geo.gobPolys(feats)[2].rings.length === 2, 'MultiPolygon → 2 cincin');
ok(Geo.gobPolys(feats, 0.66).length === 3, 'batas confidence inklusif');
// 2. titik di dalam & titik berat
ok(Geo.pointInRing(0.5, 0.5, sq(0, 0, 1)) && !Geo.pointInRing(1.5, 0.5, sq(0, 0, 1)), 'pointInRing');
const c = Geo.ringCentroid([[0, 0], [4, 0], [4, 1], [1, 1], [1, 3], [0, 3], [0, 0]]);   // huruf L: persegi 4×1 (titik berat 2; 0,5) + 1×2 (0,5; 2) → (9/6; 6/6)
ok(Math.abs(c[0] - 1.5) < 1e-12 && Math.abs(c[1] - 1) < 1e-12, 'titik berat bentuk L = (1,5; 1) ' + c);
// 3. cincin bangunan OSM dari elemen Overpass
const g = r => r.map(p => ({ lon: p[0], lat: p[1] }));
const els = [{ type: 'way', id: 1, tags: { building: 'yes' }, geometry: g(sq(109, 0, 1e-4)) },
  { type: 'way', id: 2, tags: { highway: 'residential' }, geometry: g(sq(109.01, 0, 1e-4)) },
  { type: 'relation', id: 3, tags: { building: 'yes' }, members: [{ type: 'way', role: 'outer', geometry: g(sq(109.002, 0, 2e-4)) }, { type: 'way', role: 'inner', geometry: g(sq(109.00205, 0.00005, 5e-5)) }] }];
ok(Geo.osmBuildingRings(els).length === 2, 'cincin OSM: way + outer relation, tanpa jalan & inner');
// 4. buang tumpang tindih
const G = Geo.gobPolys([
  F(10, sq(109.00002, 0.00002, 1e-4), 'google', 0.9),          // bergeser sedikit dari OSM 1 → titik berat di dalam → dibuang
  F(11, sq(109.0005, 0, 1e-4), 'google', 0.9),                 // tidak ada OSM → tetap
  F(12, sq(109.00205, 0.00005, 2e-5), 'google', 0.9),          // kecil di dalam relasi OSM → dibuang
  F(13, sq(109.0019, -0.0001, 5e-4), 'google', 0.9)            // besar menutupi OSM relasi (titik berat OSM di dalamnya) → dibuang
]);
const R = Geo.gobDropOverlap(G, Geo.osmBuildingRings(els));
ok(R.kept.map(x => x.id).join() === '11' && R.dropped === 3, 'gobDropOverlap: tersisa id 11, dibuang 3');
ok(Geo.gobDropOverlap(G, []).kept.length === 4, 'tanpa OSM: semua tetap');
// 5. ke garis meter lokal + potong bbox
const o = [109, 0], L = Geo.gobToLayer(Geo.gobPolys([F(1, sq(109, 0, 1e-4), 'google', 0.9)]), o, [-1, 108, 1, 110]);
ok(L.name === 'GOOGLE_BANGUNAN' && L.role === 'wall' && L.segs.length === 16, 'persegi → 4 garis, layer GOOGLE_BANGUNAN peran dinding');
const side = Math.hypot(L.segs[2] - L.segs[0], L.segs[3] - L.segs[1]);
ok(Math.abs(side - 1e-4 * Math.PI / 180 * Geo.R_EARTH) < 1e-9, 'panjang sisi = 1e-4° × π/180 × R (' + side.toFixed(4) + ' m)');
const Lc = Geo.gobToLayer(Geo.gobPolys([F(1, sq(109, 0, 1e-4), 'google', 0.9)]), o, [-1, 108, 0.00005, 110]);
ok(Lc.segs.every((v, i) => i % 2 === 0 || v <= 0.00005 * Math.PI / 180 * Geo.R_EARTH + 1e-9), 'dipotong di batas utara bbox');
// 6. fixture data asli: poligon yang dibaca aplikasi (FlatGeobuf VIDA) vs CSV asli Google v3 (sel S2 2e1d, Pontianak)
const fx = path.join(__dirname, 'fixtures', 'gob_pontianak.json');
if (fs.existsSync(fx)) {
  const X = JSON.parse(fs.readFileSync(fx, 'utf8'));
  const P = Geo.gobPolys(X.fgb, 0.65);
  ok(P.length === X.google.length, `jumlah bangunan di kotak uji 200 × 200 m: FlatGeobuf ${P.length} = CSV Google ${X.google.length}`);
  // pasangkan per titik sudut (urutan bebas, dibulatkan 1e-7° ≈ 1 cm), lalu ukur selisih koordinat & confidence
  const k = r => r.slice(0, -1).map(p => p[0].toFixed(7) + ' ' + p[1].toFixed(7)).sort().join(';');
  const gm = new Map(X.google.map(g => [k(g.ring), g]));
  let match = 0, maxV = 0, maxC = 0;
  for (const p of P) {
    const g = gm.get(k(p.rings[0])); if (!g) continue;
    const a = p.rings[0].slice(0, -1).slice().sort((u, v) => u[0] - v[0] || u[1] - v[1]), b = g.ring.slice(0, -1).slice().sort((u, v) => u[0] - v[0] || u[1] - v[1]);
    a.forEach((u, i) => { maxV = Math.max(maxV, Math.abs(u[0] - b[i][0]), Math.abs(u[1] - b[i][1])); });
    maxC = Math.max(maxC, Math.abs(p.conf - g.conf));
    match++;
  }
  ok(match === P.length && maxV < 1e-12 && maxC === 0, `${match}/${P.length} poligon identik dengan CSV Google (selisih titik sudut maks ${maxV.toExponential(1)}°, confidence maks ${maxC})`);
} else console.log('  (fixture gob_pontianak.json tidak ada — lewati uji data asli)');
if (fails) { console.log(fails + ' uji Google Open Buildings GAGAL'); process.exit(1); } else console.log('Semua uji Google Open Buildings lulus');
