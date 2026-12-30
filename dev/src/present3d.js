/* =====================================================================
 * present3d.js — GEOMETRI MODE PRESENTASI 3D (sejak 1.27.0)
 * Fungsi murni tanpa DOM (bisa diuji di Node: dev/test/present3d.test.js):
 *   Geo.p3Chain       ruas-ruas berurutan → cincin tertutup & garis terbuka
 *   Geo.p3Holes       cincin di dalam cincin lain → lubang (halaman dalam)
 *   Geo.p3ClipCut     potong ruas garis ke potongan lingkaran / kotak
 *   Geo.osmContext    nama jalan, tinggi bangunan, pohon, tempat aktivitas dari data OSM
 *   Geo.terrarium*    ubin elevasi "Terrarium" → tinggi dalam meter
 * Tidak ada perhitungan space syntax di sini: mode presentasi hanya MENAMPILKAN hasil yang sudah ada.
 * ===================================================================== */
(function (Geo) {
/* Layer denah menyimpan bangunan sebagai ruas lepas yang berurutan. Ruas disambung selama ujungnya bertemu;
   bila kembali ke titik awal → cincin tertutup. Bangunan yang terpotong tepi area unduhan menjadi garis terbuka. */
Geo.p3Chain = function (segs, tol) {
  const closed = [], open = [], e = tol || 1e-6, same = (ax, ay, bx, by) => Math.abs(ax - bx) <= e && Math.abs(ay - by) <= e;
  let cur = null;
  const end = () => { if (cur && cur.length > 1) open.push(cur); cur = null; };
  for (let i = 0; i + 3 < segs.length; i += 4) {
    const x0 = segs[i], y0 = segs[i + 1], x1 = segs[i + 2], y1 = segs[i + 3];
    if (cur && !same(cur[cur.length - 1][0], cur[cur.length - 1][1], x0, y0)) end();
    if (!cur) cur = [[x0, y0]];
    if (cur.length >= 3 && same(cur[0][0], cur[0][1], x1, y1)) { closed.push(cur); cur = null; } else cur.push([x1, y1]);
  }
  end();
  return { closed, open };
};
Geo.p3Area = function (r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a / 2); };
/* cincin yang seluruh titiknya di dalam cincin lain yang lebih besar = lubang (mis. halaman dalam pada relasi OSM).
   Hasil: [{ ring, holes: [ring, …] }] */
Geo.p3Holes = function (rings) {
  const R = rings.map(r => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of r) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return { ring: r, holes: [], x0, y0, x1, y1, a: Geo.p3Area(r), inn: false }; });
  // kisi pencarian: hanya cincin besar yang bisa memuat cincin lain
  let cell = 0; for (const o of R) cell += Math.max(o.x1 - o.x0, o.y1 - o.y0); cell = Math.max(1e-9, 2 * cell / Math.max(1, R.length));
  const grid = new Map(), key = (i, j) => i + ',' + j;
  for (const o of R) for (let i = Math.floor(o.x0 / cell); i <= Math.floor(o.x1 / cell); i++) for (let j = Math.floor(o.y0 / cell); j <= Math.floor(o.y1 / cell); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); }
  for (const c of R.slice().sort((a, b) => b.a - a.a)) {
    for (const p of grid.get(key(Math.floor(c.x0 / cell), Math.floor(c.y0 / cell))) || []) {
      if (p === c || p.inn || p.a <= c.a || c.x0 < p.x0 || c.x1 > p.x1 || c.y0 < p.y0 || c.y1 > p.y1) continue;
      if (c.ring.every(q => Geo.pointInRing(q[0], q[1], p.ring))) { p.holes.push(c.ring); c.inn = true; break; }
    }
  }
  return R.filter(o => !o.inn).map(o => ({ ring: o.ring, holes: o.holes }));
};
/* potongan: { cx, cy, R, shape: 'circle' | 'square' } (R = setengah ukuran) */
Geo.p3Inside = function (x, y, C) { const dx = x - C.cx, dy = y - C.cy; return C.shape === 'square' ? Math.abs(dx) <= C.R && Math.abs(dy) <= C.R : dx * dx + dy * dy <= C.R * C.R; };
Geo.p3ClipCut = function (x1, y1, x2, y2, C) {
  if (C.shape === 'square') return Geo.clipSeg(x1, y1, x2, y2, [C.cx - C.R, C.cy - C.R, C.cx + C.R, C.cy + C.R]);
  // lingkaran: |P1 + t·d − c|² = R² → persamaan kuadrat dalam t
  const dx = x2 - x1, dy = y2 - y1, fx = x1 - C.cx, fy = y1 - C.cy, a = dx * dx + dy * dy;
  if (a === 0) return null;
  const b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - C.R * C.R, D = b * b - 4 * a * c;
  if (D <= 0) return null;
  const s = Math.sqrt(D), t0 = Math.max(0, (-b - s) / (2 * a)), t1 = Math.min(1, (-b + s) / (2 * a));
  return t1 > t0 ? [x1 + dx * t0, y1 + dy * t0, x1 + dx * t1, y1 + dy * t1] : null;
};
/* "tempat aktivitas" = toko, kantor, layanan, wisata, fasilitas umum. Perabot jalan dan parkir tidak dihitung. */
Geo.P3_NOT_POI = ['bench', 'waste_basket', 'waste_disposal', 'recycling', 'parking', 'parking_space', 'parking_entrance', 'bicycle_parking', 'motorcycle_parking', 'street_lamp', 'telephone', 'post_box', 'vending_machine', 'drinking_water', 'fountain', 'shelter', 'hunting_stand', 'grit_bin', 'clock', 'loading_dock', 'charging_station', 'water_point', 'toilets', 'atm'];
Geo.osmIsPoi = function (t) {
  if (!t) return false;
  if (t.shop && !/^(no|vacant)$/.test(t.shop)) return true;
  if (t.office || t.craft || t.healthcare) return true;
  if (t.amenity && !Geo.P3_NOT_POI.includes(t.amenity)) return true;
  if (t.tourism && !/^(information|artwork|viewpoint)$/.test(t.tourism)) return true;
  return /^(sports_centre|fitness_centre|stadium|water_park)$/.test(t.leisure || '');
};
/* tinggi bangunan (m) dari tag height, atau building:levels × 3,5 m; 0 = tidak diketahui */
Geo.P3_LEVEL_M = 3.5;
Geo.osmHeight = function (t) {
  const m = t && t.height && /^\s*(\d+(?:[.,]\d+)?)\s*(m|meter)?\s*$/i.exec(t.height);
  if (m) return +m[1].replace(',', '.');
  const l = t ? parseFloat(t['building:levels']) : NaN;
  return l > 0 && l < 200 ? l * Geo.P3_LEVEL_M : 0;
};
Geo.p3EmptyCtx = () => ({ roads: [], trees: [], pois: [], h: [], areas: [] });
/* elemen Overpass ("out geom") → data pelengkap presentasi, koordinat meter lokal (dibulatkan 0,1 m) */
Geo.osmContext = function (elements, o, bb) {
  const X = Geo.p3EmptyCtx(), r1 = v => Math.round(v * 10) / 10;
  const inn = p => p && isFinite(p.lat) && isFinite(p.lon) && (!bb || (p.lat >= bb[0] && p.lat <= bb[2] && p.lon >= bb[1] && p.lon <= bb[3]));
  const loc = p => Geo.lonLatToLocal(p.lon, p.lat, o).map(r1);
  for (const el of elements || []) {
    const t = el.tags || {}, g = el.geometry;
    if (el.type === 'node') {
      if (!inn(el)) continue;
      if (t.natural === 'tree') X.trees.push(...loc(el)); else if (Geo.osmIsPoi(t)) X.pois.push(...loc(el));
      continue;
    }
    if (el.type !== 'way' || !Array.isArray(g)) continue;
    if (t.highway && t.name && t.area !== 'yes') {
      const q = g.filter(inn); if (q.length < 2) continue;
      const n = Math.min(6, q.length), pts = [];   // cukup beberapa titik: hanya untuk menempatkan nama
      for (let i = 0; i < n; i++) pts.push(...loc(q[Math.round(i * (q.length - 1) / (n - 1))]));
      X.roads.push([String(t.name).slice(0, 80), pts]);
      continue;
    }
    if (t.natural === 'tree_row') {   // barisan pohon: satu pohon tiap ±8 m
      const q = g.filter(inn).map(p => Geo.lonLatToLocal(p.lon, p.lat, o));
      for (let i = 1; i < q.length; i++) { const d = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); for (let s = 0; s < d - 0.01; s += 8) X.trees.push(r1(q[i - 1][0] + (q[i][0] - q[i - 1][0]) * s / d), r1(q[i - 1][1] + (q[i][1] - q[i - 1][1]) * s / d)); }
      continue;
    }
    const isB = t.building && t.building !== 'no', poi = Geo.osmIsPoi(t);
    if (!isB && !poi) continue;
    const ring = g.filter(p => p && isFinite(p.lat)).map(p => Geo.lonLatToLocal(p.lon, p.lat, o));
    if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
    if (ring.length < 3) continue;
    const c = Geo.ringCentroid(ring).map(r1), h = isB ? Geo.osmHeight(t) : 0;
    if (h) X.h.push(c[0], c[1], h);
    if (poi) X.pois.push(c[0], c[1]);
  }
  return X;
};
/* gabungkan dua data pelengkap tanpa pengulangan */
Geo.p3MergeCtx = function (a, b) {
  const X = Geo.p3EmptyCtx(); a = a || {}; b = b || {};
  const seen = new Set();
  for (const r of (a.roads || []).concat(b.roads || [])) { const k = r[0] + '|' + r[1].join(','); if (!seen.has(k)) { seen.add(k); X.roads.push(r); } }
  for (const [f, n] of [['trees', 2], ['pois', 2], ['h', 3]]) { const s = new Set(), L = (a[f] || []).concat(b[f] || []); for (let i = 0; i + n - 1 < L.length; i += n) { const k = L[i] + ',' + L[i + 1]; if (!s.has(k)) { s.add(k); for (let j = 0; j < n; j++) X[f].push(L[i + j]); } } }
  X.areas = (a.areas || []).concat(b.areas || []);
  return X;
};
/* kueri data pelengkap (nama jalan, tinggi bangunan, pohon, tempat aktivitas); bb = [s, w, n, e] */
Geo.p3Query = function (bb) {
  const b = '(' + bb.map(v => v.toFixed(7)).join(',') + ')', k = ['amenity', 'shop', 'office', 'tourism', 'craft', 'healthcare'];
  return '[out:json][timeout:60];(way["highway"]["name"]' + b + ';way["building"]["building:levels"]' + b + ';way["building"]["height"]' + b + ';node["natural"="tree"]' + b + ';way["natural"="tree_row"]' + b + ';'
    + k.map(t => `node["${t}"]${b};way["${t}"]${b};`).join('') + `way["leisure"~"^(sports_centre|fitness_centre|stadium|water_park)$"]${b};);out geom;`;
};
/* ---------- elevasi: ubin Terrarium (Terrain Tiles, Mapzen/Tilezen di AWS Open Data) ----------
   tinggi (m) = R × 256 + G + B / 256 − 32768  (https://github.com/tilezen/joerd/blob/master/docs/formats.md) */
Geo.TERR = {
  url: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
  zmax: 14, attr: 'Terrain Tiles (Mapzen/AWS): SRTM & GMTED2010 (USGS), ETOPO1 (NOAA)'
};
Geo.terrariumH = (r, g, b) => r * 256 + g + b / 256 - 32768;
Geo.terrPx = function (lon, lat, z) { const n = Math.pow(2, z), s = lat * Math.PI / 180; return [(lon + 180) / 360 * n * 256, (1 - Math.asinh(Math.tan(s)) / Math.PI) / 2 * n * 256]; };
/* kisi tinggi N × N pada kotak [x0, y0, x1, y1] (meter lokal); px(i, j, z) = tinggi piksel global.
   Interpolasi bilinear; pusat piksel berada di +0,5. Baris pertama = selatan. */
Geo.terrGrid = function (box, N, o, z, px) {
  const Z = new Array(N * N);
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
    const ll = Geo.localToLonLat(box[0] + (box[2] - box[0]) * b / (N - 1), box[1] + (box[3] - box[1]) * a / (N - 1), o), p = Geo.terrPx(ll[0], ll[1], z);
    const u = p[0] - 0.5, v = p[1] - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    Z[a * N + b] = Math.round(((px(i, j) * (1 - f) + px(i + 1, j) * f) * (1 - g) + (px(i, j + 1) * (1 - f) + px(i + 1, j + 1) * f) * g) * 100) / 100;
  }
  return Z;
};
/* nilai kisi di titik mana pun (bilinear; di luar kisi = tepi) */
Geo.p3Sample = function (T, x, y) {
  const n = T.N - 1, c = v => Math.max(0, Math.min(n - 1e-9, v)), u = c((x - T.box[0]) / (T.box[2] - T.box[0]) * n), v = c((y - T.box[1]) / (T.box[3] - T.box[1]) * n);
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, Z = T.Z, k = j * T.N + i;
  return (Z[k] * (1 - f) + Z[k + 1] * f) * (1 - g) + (Z[k + T.N] * (1 - f) + Z[k + T.N + 1] * f) * g;
};
/* nama jalan di dalam potongan: panjang tiap nama dijumlahkan; label di tengah potongan jalan terpanjangnya */
Geo.p3RoadLabels = function (roads, C, max) {
  const M = new Map();
  for (const [nm, p] of roads || []) {
    let len = 0, best = null, bl = -1;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const c = Geo.p3ClipCut(p[i], p[i + 1], p[i + 2], p[i + 3], C); if (!c) continue;
      const l = Math.hypot(c[2] - c[0], c[3] - c[1]); len += l;
      if (l > bl) { bl = l; best = [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]; }
    }
    if (!best) continue;
    const e = M.get(nm) || { name: nm, len: 0, bl: -1, x: 0, y: 0 };
    e.len += len; if (bl > e.bl) { e.bl = bl; e.x = best[0]; e.y = best[1]; }
    M.set(nm, e);
  }
  return [...M.values()].sort((a, b) => b.len - a.len || (a.name < b.name ? -1 : 1)).slice(0, max || 14);
};
if (typeof module !== 'undefined') module.exports = Geo;
})(typeof Geo !== 'undefined' ? Geo : require('./geom.js'));
