/* =====================================================================
 * bagian 7: sisipkan peta dari OpenStreetMap
 *  - pemilih area (peta ubin OSM, cari tempat, kotak area)
 *  - unduh jalan/bangunan/air lewat Overpass API -> layer garis (meter)
 *  - peta latar OSM di kanvas utama
 * Data © kontributor OpenStreetMap, lisensi ODbL. Ubin: tile.openstreetmap.org.
 * ===================================================================== */
const OSM_TILE = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
/* Server Overpass publik (data seluruh dunia). Bila satu sibuk/lambat/mati, aplikasi otomatis pindah ke server lain. */
const OSM_OVERPASS = [
  { url: 'https://overpass-api.de/api/interpreter', name: 'overpass-api.de' },
  { url: 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', name: 'maps.mail.ru (VK)' },
  { url: 'https://overpass.private.coffee/api/interpreter', name: 'overpass.private.coffee' },
  { url: 'https://overpass.kumi.systems/api/interpreter', name: 'overpass.kumi.systems' },
  { url: 'https://z.overpass-api.de/api/interpreter', name: 'z.overpass-api.de' },
  { url: 'https://lz4.overpass-api.de/api/interpreter', name: 'lz4.overpass-api.de' }
];
/* cadangan terakhir: API utama OpenStreetMap (XML), hanya untuk petak kecil */
const OSM_API_MAP = 'https://api.openstreetmap.org/api/0.6/map';
const OSM_NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const OSM_ATTR = '© kontributor OpenStreetMap';

/* ---------- Web Mercator ---------- */
const merc = {
  x: (lon, z) => (lon + 180) / 360 * 256 * Math.pow(2, z),
  y: (lat, z) => { const s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * Math.pow(2, z); },
  lon: (x, z) => x / (256 * Math.pow(2, z)) * 360 - 180,
  lat: (y, z) => { const n = Math.PI - 2 * Math.PI * y / (256 * Math.pow(2, z)); return 180 / Math.PI * Math.atan(Math.sinh(n)); }
};

/* ---------- cache ubin (dipakai peta latar & pemilih) ----------
   src = sumber ubin { key, url(z,x,y) } dari BASEMAPS (app21_sirkulasi.js); tanpa src = ubin OSM. */
const tileCache = new Map();
function getTile(z, x, y, onload, src) {
  const key = (src ? src.key : 'osm') + '/' + z + '/' + x + '/' + y;
  let t = tileCache.get(key);
  if (!t) {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // wajib karena halaman memakai COEP require-corp; juga agar ekspor PNG tidak "tainted"
    t = { img, ok: false, bad: false, cbs: [] };
    img.onload = () => { t.ok = true; t.cbs.forEach(f => f()); t.cbs = []; };
    img.onerror = () => { t.bad = true; t.cbs = []; S.basemapErr = (S.basemapErr || 0) + 1; if (typeof basemapTileError === 'function') basemapTileError(src); };
    img.src = src ? src.url(z, x, y) : OSM_TILE(z, x, y);
    tileCache.set(key, t);
    if (tileCache.size > 900) { const first = tileCache.keys().next().value; tileCache.delete(first); }
  }
  if (!t.ok && !t.bad && onload) t.cbs.push(onload);
  return t;
}

/* ---------- peta latar di kanvas utama ---------- */
function basemapReady() { return !!(S.geoRef && S.basemap && S.basemap.on); }
/* lapisan ubin peta latar yang aktif: OSM, Satelit, atau Satelit + label (lihat BASEMAPS di app21_sirkulasi.js) */
function basemapLayers() {
  const B = typeof BASEMAPS !== 'undefined' ? (BASEMAPS[S.basemap.src] || BASEMAPS.osm) : null;
  return B ? B.layers : [{ key: 'osm', url: OSM_TILE, max: 19 }];
}
/* rentang ubin yang menutup layar pada zoom ubin z (Web Mercator) */
function basemapTileRange(T, o, z) {
  const n = Math.pow(2, z);
  const a = Geo.localToLonLat(T.wx0, T.wy0, o), b = Geo.localToLonLat(T.wx1, T.wy1, o);
  return { n, tx0: Math.floor(merc.x(a[0], z) / 256), tx1: Math.floor(merc.x(b[0], z) / 256),
    ty0: Math.max(0, Math.floor(merc.y(b[1], z) / 256)), ty1: Math.min(n - 1, Math.floor(merc.y(a[1], z) / 256)) };
}
function basemapZoom(T, o, dpr, max) {
  const want = Math.log2(T.k * dpr * 2 * Math.PI * Geo.R_EARTH * Math.cos(o[1] * Math.PI / 180) / 256);
  return Math.max(1, Math.min(max || 19, Math.round(want)));
}
function drawBasemap(g, T, exporting) {
  if (!basemapReady()) return;
  const o = S.geoRef.origin;
  const dpr = exporting ? 1 : (window.devicePixelRatio || 1);
  const sat = S.basemap.src && S.basemap.src !== 'osm';
  g.save();
  g.globalAlpha = S.basemap.opacity;
  // peta jalan diredupkan pada latar gelap; foto satelit dibiarkan apa adanya
  if (S.bgDark && !exporting && !sat) g.filter = 'brightness(.62) contrast(1.15)';
  for (const src of basemapLayers()) {
    const z = basemapZoom(T, o, dpr, src.max), R = basemapTileRange(T, o, z);
    if ((R.tx1 - R.tx0 + 1) * (R.ty1 - R.ty0 + 1) > 120) continue;
    for (let ty = R.ty0; ty <= R.ty1; ty++) for (let tx = R.tx0; tx <= R.tx1; tx++) {
      const xx = ((tx % R.n) + R.n) % R.n;
      const t = getTile(z, xx, ty, exporting ? null : requestDraw, src);
      if (!t.ok) continue;
      const p = Geo.lonLatToLocal(merc.lon(tx * 256, z), merc.lat(ty * 256, z), o);
      const q = Geo.lonLatToLocal(merc.lon((tx + 1) * 256, z), merc.lat((ty + 1) * 256, z), o);
      const X0 = T.X(p[0]), Y0 = T.Y(p[1]), X1 = T.X(q[0]), Y1 = T.Y(q[1]);
      g.drawImage(t.img, Math.floor(X0), Math.floor(Y0), Math.ceil(X1 - X0) + 1, Math.ceil(Y1 - Y0) + 1);
    }
  }
  g.restore();
}
/* teks atribusi di pojok kanan bawah: sumber peta latar + data OSM (wajib menurut lisensi masing-masing) */
function basemapAttribution() {
  const parts = [];
  if (basemapReady() && typeof BASEMAPS !== 'undefined' && S.basemap.src !== 'osm') parts.push(tr((BASEMAPS[S.basemap.src] || BASEMAPS.osm).attr));
  const gob = typeof gobPresent === 'function' && gobPresent();
  if ((basemapReady() && (!S.basemap.src || S.basemap.src === 'osm')) || S.layers.some(l => l.osm && !(gob && l.name.startsWith(Geo.GOB.layer)))) parts.push(tr(OSM_ATTR));
  if (gob) parts.push(gobAttr());   // 1.25.0: bangunan Google Open Buildings (CC BY 4.0 / ODbL) — wajib dicantumkan
  return parts.join(' · ');
}
function drawOsmAttribution(g, W, H) {
  const txt = basemapAttribution();
  if (!txt) return;
  g.save();
  g.font = '11px ' + getComputedStyle(document.body).fontFamily;
  const w = g.measureText(txt).width + 10;
  g.fillStyle = 'rgba(255,255,255,.78)'; g.fillRect(W - w - 4, H - 20, w, 16);
  g.fillStyle = '#333'; g.textBaseline = 'middle'; g.fillText(txt, W - w + 1, H - 12);
  g.restore();
}
async function preloadBasemap(W, H, view) {
  // dipanggil sebelum ekspor PNG: tunggu ubin yang terlihat selesai dimuat (maks 6 detik)
  if (!basemapReady()) return;
  const T = makeT(W, H, view), o = S.geoRef.origin;
  const ps = [];
  for (const src of basemapLayers()) {
    const z = basemapZoom(T, o, 1, src.max), R = basemapTileRange(T, o, z);
    for (let ty = R.ty0; ty <= R.ty1; ty++)
      for (let tx = R.tx0; tx <= R.tx1; tx++) {
        const t = getTile(z, ((tx % R.n) + R.n) % R.n, ty, null, src);
        if (!t.ok && !t.bad) ps.push(new Promise(r => { t.img.addEventListener('load', r, { once: true }); t.img.addEventListener('error', r, { once: true }); }));
        if (ps.length > 300) break;
      }
  }
  await Promise.race([Promise.all(ps), new Promise(r => setTimeout(r, 6000))]);
}
function toggleBasemap(on) {
  if (!S.geoRef) { toast('Peta latar hanya tersedia untuk denah yang punya posisi geografis (dari "Sisipkan peta OSM" atau GeoJSON lintang/bujur).', 'warn', 8000); syncBasemapUI(); return; }
  S.basemap.on = on === undefined ? !S.basemap.on : !!on;
  syncBasemapUI(); requestDraw();
  status('Peta latar ' + (S.basemap.on ? 'ditampilkan' : 'disembunyikan') + '.');
}
function syncBasemapUI() {
  const c = $('#basemapChk'); if (!c) return;
  c.checked = basemapReady(); c.disabled = !S.geoRef;
  $('#basemapOp').disabled = !basemapReady();
  const sel = $('#basemapSrc'); if (sel) { sel.value = S.basemap.src || 'osm'; sel.disabled = !S.geoRef; }
  $('#basemapRow').title = S.geoRef ? 'Peta latar: peta jalan OpenStreetMap atau citra satelit' : 'Tersedia setelah "Sisipkan peta OSM" atau impor GeoJSON lintang/bujur';
}

/* ---------- jendela pemilih area ----------
   Area impor = kotak tetap L × L meter yang berpusat di satu titik (lintang, bujur),
   seperti cad.iclass.id: kotak oranye selalu terlihat, klik peta memindahkan pusat. */
const OSM_W_MIN = 50, OSM_W_MAX = 10000, OSM_W_DENSE = 1000;
/* 1.20.0 — unduh bertahap: area yang lebih lebar dari OVP.tileM (2.000 m) dipecah menjadi n × n petak sama besar
   (10.000 m → 5 × 5 = 25 petak ±2.000 m) dan diunduh satu per satu. Bangunan di atas OSM_W_BLD_MAX tetap boleh
   diambil (keputusan pengguna), tetapi diberi peringatan risiko browser lambat/macet. */
const OSM_W_BLD_MAX = 4000;
/* jumlah petak per sisi untuk lebar w meter (1 = tanpa pemecahan, sama seperti sebelum 1.20.0) */
function osmTileN(w) { return Math.max(1, Math.ceil(w / OVP.tileM - 1e-9)); }
/* perkiraan kasar lama unduh (detik): ±6 s per kueri jalan, ±12 s per kueri bangunan, 2 kueri sekaligus, + jeda antarpetak */
function osmEstimateSec(cats, w) {
  const gob = cats.has('gob'); cats = osmOvpCats(cats);
  const nT = osmTileN(w), heavy = [...cats].some(c => !['major', 'minor', 'foot', 'rail'].includes(c));
  const light = [...cats].some(c => ['major', 'minor', 'foot', 'rail'].includes(c));
  const sub = heavy ? Math.pow(Math.max(1, Math.ceil(w / nT / OVP_TILE_BLD - 1e-9)), 2) : 0;
  const jobs = nT * nT * ((light ? 1 : 0) + sub);
  return (nT * nT * ((light ? 6 : 0) + sub * 12) + (nT > 1 ? jobs * OVP.gap / 1000 : 0)) / OVP_PAR + (gob ? nT * nT * 3 : 0);
}
/* 1.25.0: kategori yang diambil lewat Overpass (tanpa "gob" = Google Open Buildings, yang diunduh terpisah) */
function osmOvpCats(cats) { return new Set([...cats].filter(c => c !== 'gob')); }
function osmFmtEst(sec) {
  return sec < 60 ? 'kurang dari 1 menit' : sec < 3600 ? `±${fmtInt(Math.ceil(sec / 60))} menit` : `±${(sec / 3600).toLocaleString(LOC(), { maximumFractionDigits: 1 })} jam`;
}
const OP = { z: 5, cx: 0, cy: 0, W: 0, H: 0, center: null, width: 1000, drag: null, imgs: new Map(), ptrs: new Map() };
function osmCenter(lon, lat, z) { OP.z = z; OP.cx = merc.x(lon, z); OP.cy = merc.y(lat, z); }
function osmLoadLast() {
  try { return JSON.parse(localStorage.getItem('sr_osm_last') || 'null'); } catch (e) { return null; }
}
function osmOpen() {
  if (S.busy) { toast('Masih ada proses berjalan.', 'warn'); return; }
  const m = $('#osmModal'); m.hidden = false;
  const box = $('#osmMap'); OP.W = box.clientWidth; OP.H = box.clientHeight;
  const last = osmLoadLast();
  if (!OP.inited && last && isFinite(last.w)) OP.width = osmClampW(last.w);
  if (S.geoRef) {
    const bb = planBBox(), o = S.geoRef.origin;
    const c = bb ? Geo.localToLonLat((bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2, o) : o;
    osmSetCenter(c[0], c[1], true);
  } else if (!OP.inited) {
    if (last && isFinite(last.lon) && isFinite(last.lat)) osmSetCenter(last.lon, last.lat, true);
    else { OP.center = null; osmCenter(118, -2.5, 5); osmSyncFields(); } // Indonesia, pusat belum dipilih
  }
  OP.inited = true;
  osmRender(); osmUpdateInfo();
  setTimeout(() => $('#osmQ').focus(), 50);
}
function osmClose() { $('#osmModal').hidden = true; }
const osmClampW = w => Math.max(OSM_W_MIN, Math.min(OSM_W_MAX, Math.round(+w || 0)));
/* [s, w, n, e] dari pusat & lebar */
function osmBBoxOf(center, width) {
  const h = width / 2, a = Geo.localToLonLat(-h, -h, center), b = Geo.localToLonLat(h, h, center);
  return [a[1], a[0], b[1], b[0]];
}
function osmAreaBBox() { return OP.center ? osmBBoxOf(OP.center, OP.width) : null; }
/* 1.21.0: area OSM yang sudah ada di denah, sebagai kotak meter lokal [x0, y0, x1, y1] (titik asal S.geoRef).
   Diambil dari catatan unduhan (S.runs, ikut tersimpan di proyek); kosong bila denah tidak bergeoreferensi. */
function osmAreas() {
  if (!S.geoRef || !S.layers.some(l => l.osm)) return [];
  const o = S.geoRef.origin;
  return (S.runs || []).filter(r => r.type === 'osm' && Array.isArray(r.center) && r.width > 0).map(r => {
    const bb = Array.isArray(r.bbox) && r.bbox.length === 4 ? r.bbox : osmBBoxOf(r.center, r.width);
    const a = Geo.lonLatToLocal(bb[1], bb[0], o), b = Geo.lonLatToLocal(bb[3], bb[2], o);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  });
}
/* tombol "Sambung ke peta yang ada": pusat area baru tepat bersebelahan dengan gabungan area lama, lebar = lebar sekarang */
function osmExtendDir(dir) {
  const R = osmAreas(); if (!R.length) return;
  const U = R.reduce((u, r) => [Math.min(u[0], r[0]), Math.min(u[1], r[1]), Math.max(u[2], r[2]), Math.max(u[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const h = OP.width / 2, cx = (U[0] + U[2]) / 2, cy = (U[1] + U[3]) / 2;
  const c = { n: [cx, U[3] + h], s: [cx, U[1] - h], e: [U[2] + h, cy], w: [U[0] - h, cy] }[dir];
  const ll = Geo.localToLonLat(c[0], c[1], S.geoRef.origin);
  osmSetCenter(ll[0], ll[1], false);
  // tampilkan area lama dan baru sekaligus
  const bb = osmAreaBBox(), o = S.geoRef.origin, a = Geo.localToLonLat(U[0], U[1], o), b = Geo.localToLonLat(U[2], U[3], o);
  const all = [Math.min(bb[0], a[1]), Math.min(bb[1], a[0]), Math.max(bb[2], b[1]), Math.max(bb[3], b[0])];
  let z = 18; while (z > 2 && (merc.x(all[3], z) - merc.x(all[1], z) > OP.W * 0.8 || merc.y(all[0], z) - merc.y(all[2], z) > OP.H * 0.8)) z--;
  osmCenter((all[1] + all[3]) / 2, (all[0] + all[2]) / 2, z); osmRender();
  status(tr({ n: 'Area baru di utara peta yang ada.', s: 'Area baru di selatan peta yang ada.', e: 'Area baru di timur peta yang ada.', w: 'Area baru di barat peta yang ada.' }[dir]) + ' ' + tr('Klik "Sisipkan ke denah", lalu pilih "Lengkapi peta yang ada".'));
}
function bboxSizeM(bb) {
  const o = [(bb[1] + bb[3]) / 2, (bb[0] + bb[2]) / 2];
  const a = Geo.lonLatToLocal(bb[1], bb[0], o), b = Geo.lonLatToLocal(bb[3], bb[2], o);
  return [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
}
/* pindahkan titik pusat; fit = perbesar/perkecil peta agar kotak terlihat utuh */
function osmSetCenter(lon, lat, fit) {
  OP.center = [lon, lat];
  if (fit) osmFitArea(); else osmRender();
  osmSyncFields(); osmUpdateInfo();
}
function osmFitArea() {
  const bb = osmAreaBBox(); if (!bb) return;
  let z = 18;
  while (z > 2 && (merc.x(bb[3], z) - merc.x(bb[1], z) > OP.W * 0.72 || merc.y(bb[0], z) - merc.y(bb[2], z) > OP.H * 0.72)) z--;
  osmCenter(OP.center[0], OP.center[1], z);
  osmRender();
}
function osmSetWidth(w, fit) {
  const v = osmClampW(w);
  if (+w > OSM_W_MAX) toast(`Lebar area maksimum ${fmtInt(OSM_W_MAX)} m (area di atas ${fmtInt(OVP.tileM)} m diunduh bertahap per petak).`, 'warn');
  OP.width = v;
  if (fit && OP.center) osmFitArea(); else osmRender();
  osmSyncFields(); osmUpdateInfo();
}
function osmSyncFields() {
  const f6 = v => (Math.round(v * 1e6) / 1e6).toFixed(6);
  const la = $('#osmLat'), lo = $('#osmLon'), w = $('#osmW');
  if (document.activeElement !== la) la.value = OP.center ? f6(OP.center[1]) : '';
  if (document.activeElement !== lo) lo.value = OP.center ? f6(OP.center[0]) : '';
  if (document.activeElement !== w) w.value = OP.width;
  $$('#osmWChips button').forEach(b => b.classList.toggle('on', +b.dataset.w === OP.width));
}
function osmRender() {
  const layer = $('#osmTiles'), n = Math.pow(2, OP.z);
  const x0 = OP.cx - OP.W / 2, y0 = OP.cy - OP.H / 2;
  const need = new Set();
  for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + OP.H) / 256); ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + OP.W) / 256); tx++) {
      const xx = ((tx % n) + n) % n, key = OP.z + '/' + tx + '/' + ty;
      need.add(key);
      let img = OP.imgs.get(key);
      if (!img) {
        img = document.createElement('img'); img.crossOrigin = 'anonymous'; img.alt = ''; img.draggable = false;
        img.src = OSM_TILE(OP.z, xx, ty); layer.appendChild(img); OP.imgs.set(key, img);
        img.onerror = () => { img.classList.add('bad'); osmNet(false); };
        img.onload = () => osmNet(true);
      }
      img.style.transform = `translate(${Math.round(tx * 256 - x0)}px,${Math.round(ty * 256 - y0)}px)`;
    }
  }
  for (const [k, img] of OP.imgs) if (!need.has(k)) { img.remove(); OP.imgs.delete(k); }
  // kotak area impor + titik pusat
  const r = $('#osmRect'), pin = $('#osmPin'), bb = osmAreaBBox();
  if (bb) {
    const X0 = merc.x(bb[1], OP.z) - x0, X1 = merc.x(bb[3], OP.z) - x0, Y0 = merc.y(bb[2], OP.z) - y0, Y1 = merc.y(bb[0], OP.z) - y0;
    Object.assign(r.style, { left: X0 + 'px', top: Y0 + 'px', width: Math.max(1, X1 - X0) + 'px', height: Math.max(1, Y1 - Y0) + 'px' });
    r.hidden = false;
    Object.assign(pin.style, { left: (X0 + X1) / 2 + 'px', top: (Y0 + Y1) / 2 + 'px' });
    pin.hidden = false;
    // area besar: garis petak unduhan di dalam kotak oranye (latar CSS berulang selebar satu petak)
    const nT = osmTileN(OP.width);
    r.classList.toggle('tiled', nT > 1);
    r.style.backgroundSize = nT > 1 ? `${(X1 - X0) / nT}px ${(Y1 - Y0) / nT}px` : '';
    $('#osmRectLbl').textContent = `${fmtInt(OP.width)} × ${fmtInt(OP.width)} m` + (nT > 1 ? tr(` · ${nT * nT} petak`) : '');
  } else { r.hidden = true; pin.hidden = true; }
  // denah yang sudah ada (bila bergeoreferensi)
  const ex = $('#osmExisting');
  if (S.geoRef && planBBox()) {
    const pb = planBBox(), o = S.geoRef.origin, a = Geo.localToLonLat(pb.x0, pb.y0, o), b = Geo.localToLonLat(pb.x1, pb.y1, o);
    const X0 = merc.x(a[0], OP.z) - x0, X1 = merc.x(b[0], OP.z) - x0, Y0 = merc.y(b[1], OP.z) - y0, Y1 = merc.y(a[1], OP.z) - y0;
    Object.assign(ex.style, { left: X0 + 'px', top: Y0 + 'px', width: Math.max(1, X1 - X0) + 'px', height: Math.max(1, Y1 - Y0) + 'px' });
    ex.hidden = false;
  } else ex.hidden = true;
  $('#osmZoom').textContent = 'zoom ' + OP.z;
}
let osmNetOk = null;
function osmNet(ok) {
  if (ok === osmNetOk) return;
  osmNetOk = ok;
  if (!ok && !OP.warned) { OP.warned = true; toast('Sebagian ubin peta OSM tidak termuat. Periksa koneksi internet; impor data tetap bisa dicoba.', 'warn', 7000); }
}
function osmUpdateInfo() {
  const cats = osmCats(), info = $('#osmInfo');
  if (!OP.center) {
    info.innerHTML = '<span class="warn">Titik pusat belum dipilih.</span> Cari tempat, ketik koordinat, klik <b>Lokasi saya</b>, atau klik peta.';
    $('#osmGo').disabled = true; return;
  }
  const w = OP.width, km2 = w * w / 1e6, nf = (v, d) => v.toLocaleString(LOC(), { maximumFractionDigits: d });
  const nT = osmTileN(w), bld = cats.has('building') || cats.has('gob');
  let h = trHTML(`Kotak <b>${fmtInt(w)} × ${fmtInt(w)} m</b> (${nf(km2, km2 < 1 ? 2 : 1)} km²) · radius <b>${fmtInt(w / 2)} m</b> dari titik pusat.`);
  if (nT > 1 && cats.size) h += '<br>' + trHTML(`Area besar: diunduh bertahap dalam <b>${nT} × ${nT} = ${nT * nT} petak</b> ±${fmtInt(w / nT)} m (garis tipis di kotak oranye). Perkiraan kasar: ${tr(osmFmtEst(osmEstimateSec(cats, w)))}, tergantung kesibukan server.`);
  if (bld && w > OSM_W_BLD_MAX) h += '<br>' + trHTML(`<span class="err">⚠ Bangunan untuk area lebih dari ${fmtInt(OSM_W_BLD_MAX)} × ${fmtInt(OSM_W_BLD_MAX)} m tidak disarankan: bisa ratusan ribu poligon, sehingga unduhan sangat lama dan browser berisiko nge-lag atau hang (macet) karena kehabisan memori. Hilangkan centang <b>Bangunan</b> (OSM maupun Google) bila hanya perlu jaringan jalan, atau perkecil area.</span>`);
  else if (bld && w > OSM_W_DENSE) h += trHTML(`<br><span class="warn">Bangunan di pusat kota padat bisa puluhan ribu: pengambilan bisa lambat. Disarankan ≤ ${fmtInt(OSM_W_DENSE)} m bila bangunan ikut diambil.</span>`);
  const kept = nT > 1 && osmOvpCats(cats).size ? osmCachedJobs(osmOvpCats(cats), osmAreaBBox()) : 0;
  if (kept) h += '<br>' + trHTML(`<span class="ok">${fmtInt(kept[0])} dari ${fmtInt(kept[1])} bagian dari unduhan sebelumnya sudah tersimpan: klik <b>Sisipkan ke denah</b> untuk mengunduh sisanya saja.</span>`);
  info.innerHTML = h;
  const ext = $('#osmExt'); if (ext) ext.hidden = !osmAreas().length;
  $('#osmGo').disabled = !cats.size;
}
function osmCats() { return new Set($$('#osmCats input:checked').map(c => c.value)); }
function osmZoomAt(mx, my, dz) {
  const nz = Math.max(2, Math.min(19, OP.z + dz)); if (nz === OP.z) return;
  const f = Math.pow(2, nz - OP.z);
  const wx = OP.cx + (mx - OP.W / 2), wy = OP.cy + (my - OP.H / 2);
  OP.cx = wx * f - (mx - OP.W / 2); OP.cy = wy * f - (my - OP.H / 2); OP.z = nz;
  osmRender();
}
function parseLatLon(q) {
  const t = q.trim();
  let m = /^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/.exec(t);          // -6.2088, 106.8456
  if (!m) { m = /^(-?\d+(?:,\d+)?)\s*[;\s]\s*(-?\d+(?:,\d+)?)$/.exec(t); if (m) m = [m[0], m[1].replace(',', '.'), m[2].replace(',', '.')]; } // -6,2088 106,8456
  if (!m) return null;
  const lat = parseFloat(m[1]), lon = parseFloat(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}
/* satu angka koordinat; koma atau titik desimal */
function parseCoord(v, lim) {
  const t = String(v).trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const x = parseFloat(t); return Math.abs(x) <= lim ? x : null;
}
function osmPickResult(it, btn) {
  $$('#osmResults .osmres').forEach(b => b.classList.toggle('on', b === btn));
  osmSetCenter(+it.lon, +it.lat, true);
  status('Titik pusat: ' + it.display_name.split(',').slice(0, 2).join(',') + '. Atur lebar area bila perlu, lalu klik "Sisipkan ke denah".');
}
async function osmSearch() {
  const q = $('#osmQ').value.trim();
  const out = $('#osmResults'); out.innerHTML = '';
  if (!q) { toast('Ketik nama tempat, alamat, atau koordinat "lintang, bujur".', 'warn'); return; }
  const ll = parseLatLon(q);
  if (ll) { osmSetCenter(ll[1], ll[0], true); status('Titik pusat: ' + ll[0] + ', ' + ll[1] + '.'); return; }
  $('#osmSearchBtn').disabled = true; out.innerHTML = '<div class="muted small">Mencari…</div>';
  try {
    const url = `${OSM_NOMINATIM}?format=jsonv2&limit=6&accept-language=id&q=${encodeURIComponent(q)}`;
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    clearTimeout(tm);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const js = await r.json();
    out.innerHTML = '';
    if (!js.length) { out.innerHTML = '<div class="muted small">Tidak ditemukan. Coba nama lain (mis. "Malioboro, Yogyakarta") atau ketik koordinat.</div>'; return; }
    js.forEach((it, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'osmres';
      b.textContent = it.display_name; b.title = 'Jadikan titik pusat area';
      b.onclick = () => osmPickResult(it, b);
      out.appendChild(b);
      if (k === 0) osmPickResult(it, b); // hasil pertama langsung dipakai; klik hasil lain untuk mengganti
    });
  } catch (e) {
    out.innerHTML = '';
    toast('Pencarian tempat gagal (' + (e.name === 'AbortError' ? 'waktu habis' : e.message) + '). Periksa koneksi internet, ketik koordinat, atau klik peta untuk memilih titik pusat.', 'err', 8000);
  } finally { $('#osmSearchBtn').disabled = false; }
}
function osmLocate() {
  if (!navigator.geolocation) { toast('Browser ini tidak mendukung lokasi.', 'warn'); return; }
  status('Mencari lokasi Anda…');
  navigator.geolocation.getCurrentPosition(p => { osmSetCenter(p.coords.longitude, p.coords.latitude, true); status('Titik pusat = lokasi Anda.'); },
    e => toast('Lokasi tidak bisa diambil (' + (e.code === 1 ? 'izin ditolak' : 'tidak tersedia') + ').', 'warn'), { enableHighAccuracy: true, timeout: 10000 });
}
function osmBindMap() {
  const box = $('#osmMap');
  const pos = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('.osmzoom, .osmattr')) return;
    box.setPointerCapture(e.pointerId);
    const [x, y] = pos(e); OP.ptrs.set(e.pointerId, [x, y]);
    if (OP.ptrs.size === 2) { const [a, b] = [...OP.ptrs.values()]; OP.drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]) }; return; }
    OP.drag = { x0: x, y0: y, cx: OP.cx, cy: OP.cy, moved: false };
  });
  box.addEventListener('pointermove', e => {
    if (!OP.drag) return;
    const [x, y] = pos(e);
    if (OP.ptrs.has(e.pointerId)) OP.ptrs.set(e.pointerId, [x, y]);
    if (OP.drag.pinch && OP.ptrs.size === 2) {
      const [a, b] = [...OP.ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d / OP.drag.pinch > 1.6) { osmZoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1); OP.drag.pinch = d; }
      else if (d / OP.drag.pinch < 0.62) { osmZoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -1); OP.drag.pinch = d; }
      return;
    }
    if (OP.drag.pinch) return;
    if (!OP.drag.moved && Math.hypot(x - OP.drag.x0, y - OP.drag.y0) < 5) return;
    OP.drag.moved = true;
    OP.cx = OP.drag.cx - (x - OP.drag.x0); OP.cy = OP.drag.cy - (y - OP.drag.y0);
    box.style.cursor = 'grabbing'; osmRender();
  });
  const end = e => {
    const d = OP.drag;
    OP.ptrs.delete(e.pointerId);
    // klik tanpa geser = pindahkan titik pusat ke titik yang diklik
    if (d && !d.pinch && !d.moved && e.type === 'pointerup') {
      const [x, y] = pos(e), wx = OP.cx - OP.W / 2 + x, wy = OP.cy - OP.H / 2 + y;
      const lon = merc.lon(wx, OP.z), lat = merc.lat(wy, OP.z);
      OP.center = [lon, lat];
      // kotak terlalu kecil di layar (peta masih jauh) → perbesar otomatis
      const bb = osmAreaBBox();
      if (merc.x(bb[3], OP.z) - merc.x(bb[1], OP.z) < 40) osmFitArea(); else osmRender();
      osmSyncFields(); osmUpdateInfo();
      status('Titik pusat dipindahkan. Klik "Sisipkan ke denah" bila area sudah tepat.');
    }
    if (OP.ptrs.size === 0) OP.drag = null;
    box.style.cursor = 'crosshair';
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = pos(e); osmZoomAt(x, y, e.deltaY < 0 ? 1 : -1); }, { passive: false });
  window.addEventListener('resize', () => { if (!$('#osmModal').hidden) { OP.W = box.clientWidth; OP.H = box.clientHeight; osmRender(); } });
}

/* ---------- unduh & sisipkan ----------
   Ketahanan unduhan (seperti cad.iclass.id):
   1. beberapa server Overpass; urutan menyesuaikan diri (server yang terakhir berhasil dicoba dulu,
      server yang sibuk/mati diistirahatkan sebentar);
   2. "hedging": bila server pertama belum menjawab dalam OVP.hedge ms, server berikutnya ikut dicoba;
      jawaban pertama yang sah dipakai, sisanya dibatalkan;
   3. area dipecah menjadi petak (bangunan ≤ ±700 m); petak yang gagal di semua server dipecah lagi;
   4. petak kecil yang tetap gagal diambil dari API utama OpenStreetMap. */
const OVP_MAX_HEAVY = 2, OVP_TILE_BLD = 700, OVP_MIN_TILE = 160, OVP_PAR = 2;
/* waktu (ms): hedge = tunggu sebelum server cadangan ikut dicoba; timeout per permintaan; busyWait = jeda bila semua sibuk */
const OVP = { active: new Set(), cool: new Map(), order: null, hedge: 20000, timeout: 75000, timeoutTile: 45000, busyWait: 10000, apiTimeout: 60000,
  tileM: 2000,       // 1.20.0: ukuran petak maksimum unduh bertahap (m)
  gap: 1000,         // jeda (ms) sebelum setiap kueri pada unduh bertahap, agar sopan terhadap server gratis
  cache: new Map()   // bagian unduh bertahap yang sudah berhasil (kunci = jenis data + bbox); dikosongkan setelah sisip berhasil
};
function ovpOrder() {
  if (!OVP.order) {
    let saved = []; try { saved = JSON.parse(localStorage.getItem('sr_overpass_order') || '[]'); } catch (e) { saved = []; }
    const known = OSM_OVERPASS.map(s => s.url);
    OVP.order = saved.filter(u => known.includes(u)).concat(known.filter(u => !saved.includes(u)));
  }
  const now = Date.now(), ok = [], resting = [];
  for (const u of OVP.order) ((OVP.cool.get(u) || 0) > now ? resting : ok).push(u);
  return ok.concat(resting);
}
function ovpGood(url) {
  OVP.cool.delete(url);
  OVP.order = [url].concat(ovpOrder().filter(u => u !== url));
  try { localStorage.setItem('sr_overpass_order', JSON.stringify(OVP.order)); } catch (e) { /* abaikan */ }
}
function ovpBad(url, kind) {
  const rest = { busy: 60e3, net: 300e3, heavy: 20e3, bad: 120e3 }[kind] || 30e3;
  OVP.cool.set(url, Date.now() + rest);
  OVP.order = ovpOrder().filter(u => u !== url).concat([url]);
}
const ovpName = url => (OSM_OVERPASS.find(s => s.url === url) || { name: url.replace(/^https:\/\/([^/]+).*/, '$1') }).name;
function ovpErr(kind, msg) { const e = new Error(msg); e.kind = kind; return e; }
function ovpCancelErr() { const e = new Error('dibatalkan'); e.cancel = true; return e; }
/* satu permintaan ke satu server; galat diberi jenis: busy | heavy | net | bad */
async function ovpFetchOne(url, query, ctl, tmoMs) {
  let r;
  try {
    r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
  } catch (e) {
    if (ctl.timedOut) throw ovpErr('heavy', 'tidak menjawab dalam ' + Math.round(tmoMs / 1000) + ' detik');
    if (ctl.signal.aborted) throw ovpCancelErr();
    throw ovpErr('net', 'tidak bisa dihubungi');
  }
  if (r.status === 429) throw ovpErr('busy', 'sibuk (terlalu banyak permintaan)');
  if (r.status === 504 || r.status === 503 || r.status === 502) throw ovpErr('heavy', 'kehabisan waktu/kelebihan beban (HTTP ' + r.status + ')');
  if (!r.ok) throw ovpErr('bad', 'menjawab HTTP ' + r.status);
  let txt;
  try { txt = await r.text(); } catch (e) {
    if (ctl.timedOut) throw ovpErr('heavy', 'tidak selesai mengirim data dalam ' + Math.round(tmoMs / 1000) + ' detik');
    if (ctl.signal.aborted) throw ovpCancelErr();
    throw ovpErr('net', 'sambungan terputus');
  }
  let js = null; try { js = JSON.parse(txt); } catch (e) { js = null; }
  if (!js) {
    if (/rate_limited|too many requests/i.test(txt)) throw ovpErr('busy', 'sibuk (antrean penuh)');
    if (/timed? ?out|timeout|out of memory|runtime error/i.test(txt)) throw ovpErr('heavy', 'kehabisan waktu');
    throw ovpErr('bad', 'jawaban tidak bisa dibaca');
  }
  if (js.remark && /runtime error|out of memory|timed out|timeout/i.test(js.remark)) throw ovpErr('heavy', js.remark.slice(0, 100));
  if (!Array.isArray(js.elements)) throw ovpErr('bad', 'jawaban tanpa data');
  return js;
}
/* satu kueri ke beberapa server dengan hedging; hasil = { js, url }.
   Setelah OVP_MAX_HEAVY server kehabisan waktu, berhenti (area akan dipecah oleh pemanggil). */
function ovpRace(query, onTry, tmoMs) {
  const urls = ovpOrder();
  tmoMs = tmoMs || OVP.timeout;
  return new Promise((resolve, reject) => {
    let next = 0, running = 0, settled = false, heavy = 0;
    const errs = [], mine = new Set();
    const finishFail = () => { if (!settled && running === 0 && (next >= urls.length || heavy >= OVP_MAX_HEAVY)) { settled = true; const e = ovpErr('all', 'semua server gagal'); e.errs = errs; reject(e); } };
    const launch = () => {
      if (settled || next >= urls.length || heavy >= OVP_MAX_HEAVY) return false;
      if (Pool.cancelled) { settled = true; mine.forEach(c => c.abort()); reject(ovpCancelErr()); return false; }
      const url = urls[next++]; running++;
      const ctl = new AbortController(); mine.add(ctl); OVP.active.add(ctl);
      const tmo = setTimeout(() => { ctl.timedOut = true; ctl.abort(); }, tmoMs);
      const hedge = setTimeout(() => { if (!settled && running < 2) launch(); }, Math.min(OVP.hedge, tmoMs / 2));
      if (onTry) onTry(url);
      const done = () => { clearTimeout(tmo); clearTimeout(hedge); mine.delete(ctl); OVP.active.delete(ctl); running--; };
      ovpFetchOne(url, query, ctl, tmoMs).then(js => {
        done();
        if (settled) return;
        settled = true; mine.forEach(c => c.abort()); ovpGood(url); resolve({ js, url });
      }, e => {
        done();
        if (settled) return;
        if (e.cancel || Pool.cancelled) { settled = true; mine.forEach(c => c.abort()); reject(ovpCancelErr()); return; }
        errs.push({ url, kind: e.kind || 'bad', msg: e.message });
        ovpBad(url, e.kind || 'bad');
        if (e.kind === 'heavy') heavy++;
        if (!launch()) finishFail();
      });
      return true;
    };
    launch();
  });
}
const ovpSleep = ms => new Promise((res, rej) => {
  const t0 = Date.now();
  const tick = () => { if (Pool.cancelled) rej(ovpCancelErr()); else if (Date.now() - t0 >= ms) res(); else setTimeout(tick, 200); };
  tick();
});
/* cadangan: API utama OSM untuk petak kecil */
async function osmApiMap(bb) {
  const ctl = new AbortController(); OVP.active.add(ctl);
  const tmo = setTimeout(() => { ctl.timedOut = true; ctl.abort(); }, OVP.apiTimeout);
  try {
    let r;
    try { r = await fetch(`${OSM_API_MAP}?bbox=${[bb[1], bb[0], bb[3], bb[2]].map(v => v.toFixed(7)).join(',')}`, { signal: ctl.signal }); }
    catch (e) { if (ctl.timedOut) throw ovpErr('heavy', 'API OSM tidak menjawab'); if (ctl.signal.aborted) throw ovpCancelErr(); throw ovpErr('net', 'API OSM tidak bisa dihubungi'); }
    if (r.status === 400) throw ovpErr('heavy', 'API OSM: terlalu banyak titik di petak ini');
    if (r.status === 429 || r.status === 509) throw ovpErr('busy', 'API OSM sibuk');
    if (!r.ok) throw ovpErr('bad', 'API OSM menjawab HTTP ' + r.status);
    const txt = await r.text();
    if (!/<osm\b/.test(txt)) throw ovpErr('bad', 'jawaban API OSM tidak bisa dibaca');
    return Geo.osmXmlToElements(txt);
  } finally { clearTimeout(tmo); OVP.active.delete(ctl); }
}
/* ambil satu area (rekursif): server Overpass → API OSM (petak kecil) → pecah petak */
async function ovpFetchArea(cats, bb, ctx, depth) {
  depth = depth || 0;
  const w = bboxSizeM(bb)[0];
  const q = Geo.overpassQuery(cats, bb, depth ? 45 : 75);
  let busyTries = 0;
  for (;;) {
    if (ctx.stop) throw ovpCancelErr();
    try {
      const { js, url } = await ovpRace(q, url => ctx.status(url), depth ? OVP.timeoutTile : OVP.timeout);
      ctx.servers.add(ovpName(url));
      return js.elements;
    } catch (e) {
      if (e.cancel) throw e;
      const errs = e.errs || [], kinds = new Set(errs.map(x => x.kind));
      ctx.errs.push(...errs);
      // semua server hanya "sibuk": tunggu sebentar lalu ulangi
      if (kinds.size === 1 && kinds.has('busy') && busyTries < 2) {
        busyTries++; ctx.note(`Semua server OSM sedang sibuk — mencoba lagi dalam ${Math.round(busyTries * OVP.busyWait / 1000)} detik`);
        await ovpSleep(busyTries * OVP.busyWait); ctx.note(''); continue;
      }
      const allNet = kinds.size === 1 && kinds.has('net');
      // petak kecil: API utama OpenStreetMap (infrastruktur terpisah dari Overpass)
      if (w <= 600) {
        try {
          ctx.note('Server Overpass gagal — mencoba API utama OpenStreetMap');
          const els = await osmApiMap(bb); ctx.servers.add('api.openstreetmap.org'); ctx.note(''); return els;
        } catch (e2) {
          if (e2.cancel) throw e2;
          ctx.errs.push({ url: OSM_API_MAP, kind: e2.kind, msg: e2.message });
          if (allNet && e2.kind === 'net') { const n = ovpErr('net', 'tanpa koneksi'); n.errs = errs.concat([{ url: OSM_API_MAP, kind: 'net', msg: e2.message }]); throw n; }
        }
      }
      // pecah menjadi 4 petak lalu gabungkan
      if (w / 2 >= OVP_MIN_TILE && depth < 4) {
        ctx.note(`Bagian ${fmtInt(w)} m terlalu berat — dipecah menjadi 4 petak ${fmtInt(w / 2)} m`);
        const parts = Geo.splitBBox(bb, 2);
        ctx.total += parts.length - 1;
        const lists = [];
        for (const p of parts) { lists.push(await ovpFetchArea(cats, p, ctx, depth + 1)); ctx.done++; ctx.tick(); }
        ctx.done--; // bagian induk dihitung oleh pemanggil
        ctx.note('');
        return Geo.mergeOsmElements(lists);
      }
      e.errs = ctx.errs.slice(-12);
      throw e;
    }
  }
}
/* rencana petak: jalan/rel (ringan) satu kueri; bangunan/air/taman (berat) per petak ≤ OVP_TILE_BLD m */
function ovpPlanOne(cats, bb) {
  const light = new Set([...cats].filter(c => ['major', 'minor', 'foot', 'rail'].includes(c)));
  const heavy = new Set([...cats].filter(c => !light.has(c)));
  const jobs = [];
  if (light.size) jobs.push({ cats: light, bb, label: 'jalan' });
  if (heavy.size) {
    const n = Math.max(1, Math.ceil(bboxSizeM(bb)[0] / OVP_TILE_BLD - 1e-9));
    Geo.splitBBox(bb, n).forEach((p, k, all) => jobs.push({ cats: heavy, bb: p, label: all.length > 1 ? `bangunan petak ${k + 1}/${all.length}` : 'bangunan' }));
  }
  return jobs;
}
/* 1.20.0: area > OVP.tileM dipecah menjadi n × n petak; setiap petak diurus seperti satu area biasa (ovpPlanOne).
   Urutan pekerjaan = per petak (jalan lalu bangunan), petak k = baris i (dari selatan) × n + kolom j (dari barat). */
function ovpPlan(cats, bb) {
  const nT = osmTileN(bboxSizeM(bb)[0]);
  if (nT === 1) return ovpPlanOne(cats, bb);
  const jobs = [];
  Geo.splitBBox(bb, nT).forEach((t, k) => ovpPlanOne(cats, t).forEach(j => { j.tile = k; jobs.push(j); }));
  return jobs;
}
const ovpJobKey = j => [...j.cats].sort().join(',') + '|' + j.bb.map(v => (+v).toFixed(7)).join(',');
/* [tersimpan, total] bagian unduh bertahap untuk area ini, atau 0 bila belum ada yang tersimpan */
function osmCachedJobs(cats, bb) {
  if (!bb || !OVP.cache.size) return 0;
  const jobs = ovpPlan(cats, bb), n = jobs.filter(j => OVP.cache.has(ovpJobKey(j))).length;
  return n ? [n, jobs.length] : 0;
}
/* kisi status petak di jendela proses: abu = antre, kuning = diunduh, hijau = selesai, merah = gagal */
function osmTileGrid(nT, st) {
  let el = $('#ldTiles');
  if (!el) { el = document.createElement('div'); el.id = 'ldTiles'; el.className = 'ldtiles'; $('#ldNote').before(el); }
  el.style.gridTemplateColumns = `repeat(${nT}, 1fr)`;
  let h = '';
  for (let i = nT - 1; i >= 0; i--) for (let j = 0; j < nT; j++) {   // baris atas = utara
    const k = i * nT + j, s = st[k];
    const c = s.fail ? 'bad' : s.done >= s.n ? 'ok' : s.act || s.done ? 'act' : '';
    h += `<i class="${c}" title="${tr('Petak')} ${k + 1}: ${s.done}/${s.n}"></i>`;
  }
  el.innerHTML = h;
}
async function osmDownload(cats, bb, prog) {
  const jobs = ovpPlan(cats, bb);
  const tiled = jobs.some(j => j.tile !== undefined), nT = tiled ? osmTileN(bboxSizeM(bb)[0]) : 1;
  // status per petak (unduh bertahap)
  const tst = Array.from({ length: nT * nT }, () => ({ n: 0, done: 0, act: 0, fail: 0 }));
  if (tiled) jobs.forEach(j => tst[j.tile].n++);
  const tilesDone = () => tst.filter(t => !t.fail && t.done >= t.n).length;
  if (tiled) { const keep = new Set(jobs.map(ovpJobKey)); for (const key of [...OVP.cache.keys()]) if (!keep.has(key)) OVP.cache.delete(key); }
  const ctx = {
    total: jobs.length, done: 0, servers: new Set(), errs: [], cur: '', lastNote: '',
    status(url) { this.cur = ovpName(url); this.tick(); },
    note(t) { this.lastNote = t; this.tick(); },
    tick() {
      if (tiled) osmTileGrid(nT, tst);
      prog(Math.min(0.95, this.done / Math.max(1, this.total)), (tiled ? tr(`Petak ${tilesDone()}/${nT * nT} selesai`) + ' · ' : '') + `${this.lastNote ? tr(this.lastNote) + ' · ' : ''}Server: ${this.cur || '…'} · ` + tr(`${this.done}/${this.total} bagian selesai`));
    }
  };
  const lists = new Array(jobs.length), failed = [];
  let k = 0, fetched = 0;
  const worker = async () => {
    while (!ctx.stop && k < jobs.length) {
      const i = k++, j = jobs[i], key = tiled ? ovpJobKey(j) : null, t = tiled ? tst[j.tile] : null;
      if (tiled && OVP.cache.has(key)) {   // sudah berhasil pada percobaan sebelumnya
        lists[i] = OVP.cache.get(key); t.done++; ctx.done++; ctx.cached = (ctx.cached || 0) + 1; ctx.tick(); continue;
      }
      if (tiled && fetched++ && OVP.gap) await ovpSleep(OVP.gap);   // jeda sopan antarkueri
      if (t) { t.act++; ctx.tick(); }
      try {
        lists[i] = await ovpFetchArea(j.cats, j.bb, ctx, 0);
        if (tiled) OVP.cache.set(key, lists[i]);
        if (t) { t.act--; t.done++; }
      } catch (e) {
        if (t) t.act--;
        // unduh bertahap: satu bagian gagal → catat, lanjutkan bagian lain (kecuali dibatalkan / tanpa koneksi)
        if (tiled && !e.cancel && !ctx.stop && e.kind !== 'net') { t.fail++; failed.push({ i, tile: j.tile }); ctx.done++; ctx.lastNote = ''; ctx.tick(); continue; }
        if (!ctx.stop) { ctx.stop = true; OVP.active.forEach(c => c.abort()); }
        throw e;
      }
      ctx.done++; ctx.lastNote = ''; ctx.tick();
    }
  };
  Pool.cur = () => { OVP.active.forEach(c => c.abort()); };
  let firstErr = null;
  try {
    if (tiled) ctx.tick();
    await Promise.all(Array.from({ length: Math.min(OVP_PAR, jobs.length) }, () => worker().catch(e => { if (!firstErr || (firstErr.cancel && !e.cancel)) firstErr = e; })));
  } finally {
    Pool.cur = null;
    const g = $('#ldTiles'); if (g) g.remove();
  }
  if (firstErr) throw firstErr;
  if (failed.length) {
    const e = ovpErr('partial', 'sebagian petak gagal');
    e.partial = { failed: failed.length, total: jobs.length, tiles: [...new Set(failed.map(f => f.tile + 1))].sort((a, b) => a - b), nTiles: nT * nT };
    e.errs = ctx.errs.slice(-12);
    throw e;
  }
  // gabungkan semua bagian; jalan yang melintasi tepi petak dikirim utuh oleh setiap petak ("out geom"),
  // jadi elemen yang sama (tipe + id) cukup disimpan sekali — tidak ada garis ganda maupun celah di tepi petak
  return { elements: Geo.mergeOsmElements(lists), servers: [...ctx.servers], errs: ctx.errs, tiles: nT * nT, tileM: bboxSizeM(bb)[0] / nT, cached: ctx.cached || 0 };
}
/* satu kueri bebas (mis. halte/stasiun) dengan pindah server otomatis */
async function osmFetchOverpass(query) {
  Pool.cur = () => { OVP.active.forEach(c => c.abort()); };
  try {
    for (let tries = 0; ; tries++) {
      try { return (await ovpRace(query)).js; }
      catch (e) {
        if (e.cancel) throw new Error('dibatalkan');
        const kinds = new Set((e.errs || []).map(x => x.kind));
        if (kinds.size === 1 && kinds.has('busy') && tries < 2) { await ovpSleep((tries + 1) * OVP.busyWait); continue; }
        throw new Error('Gagal mengunduh data OSM: ' + ovpErrText(e));
      }
    }
  } finally { Pool.cur = null; }
}
function ovpErrText(e) {
  if (e.cancel) return 'dibatalkan';
  if (e.partial) {
    const P = e.partial, per = new Map(); for (const x of e.errs || []) per.set(ovpName(x.url), x.msg);
    return tr(`${fmtInt(P.failed)} dari ${fmtInt(P.total)} bagian gagal diunduh (petak ${P.tiles.join(', ')} dari ${P.nTiles}). Bagian yang berhasil sudah disimpan sementara di browser ini: klik "Sisipkan ke denah" lagi untuk mengunduh bagian yang gagal saja (jangan muat ulang halaman).`) +
      (per.size ? ' ' + tr('Penyebab: ') + [...per].map(([n, m]) => n + ': ' + tr(m)).join('; ') + '.' : '');
  }
  if (e.kind === 'net' || (e.errs && e.errs.length && e.errs.every(x => x.kind === 'net'))) return 'tidak ada server OSM yang bisa dihubungi (periksa koneksi internet, atau jaringan memblokir server peta).';
  const per = new Map(); for (const x of e.errs || []) per.set(ovpName(x.url), x.msg);
  return 'semua server OSM gagal' + (per.size ? ' — ' + [...per].map(([n, m]) => n + ': ' + tr(m)).join('; ') : '') + '. Coba lagi beberapa menit lagi, atau perkecil lebar area.';
}
async function osmInsert() {
  const bb = osmAreaBBox(), cats = osmCats();
  if (!bb) { toast('Pilih titik pusat dulu: cari tempat, ketik koordinat, atau klik peta.', 'warn'); return; }
  if (!cats.size) { toast('Pilih minimal satu jenis data.', 'warn'); return; }
  // 1.20.0: bangunan untuk area > 4.000 m → peringatan risiko lag/hang; keputusan tetap di tangan pengguna
  if ((cats.has('building') || cats.has('gob')) && OP.width > OSM_W_BLD_MAX) {
    const v = await ask('Bangunan untuk area luas', trHTML(`<p>Anda akan mengunduh <b>bangunan</b> untuk area <b>${fmtInt(OP.width)} × ${fmtInt(OP.width)} m</b>, lebih dari batas yang disarankan (${fmtInt(OSM_W_BLD_MAX)} × ${fmtInt(OSM_W_BLD_MAX)} m).</p><ul><li>Di kota padat jumlahnya bisa <b>ratusan ribu poligon</b>; unduhan bisa memakan waktu ${tr(osmFmtEst(osmEstimateSec(cats, OP.width)))} atau lebih.</li><li><b>Risiko browser nge-lag atau hang (macet)</b>, bahkan tab bisa tertutup karena kehabisan memori. Simpan proyek yang sedang terbuka lebih dulu.</li><li>VGA dan isovist pada area seluas ini juga tidak praktis. Untuk analisis segmen/axial skala kota, jaringan jalan saja sudah cukup.</li></ul>`),
      [{ label: 'Batal', value: null }, { label: 'Tetap unduh bangunan', value: 'keep' }, { label: 'Unduh tanpa bangunan', value: 'drop', kind: 'primary' }]);
    if (!v) return;
    if (v === 'drop') {
      for (const k of ['building', 'gob']) { cats.delete(k); const cb = $('#osmCats input[value="' + k + '"]'); if (cb) cb.checked = false; }
      if (typeof gobSyncUI === 'function') gobSyncUI(); osmUpdateInfo();
      if (!cats.size) { toast('Pilih minimal satu jenis data.', 'warn'); return; }
    }
  }
  // tentukan titik asal koordinat
  let mode = 'replace';
  if (S.layers.length) {
    const canExt = osmAreas().length > 0;
    const v = await ask('Sisipkan peta OSM', `Denah sekarang berisi ${S.layers.length} layer. Apa yang dilakukan dengan data OSM?` +
      (canExt ? '<ul class="small"><li><b>Lengkapi peta yang ada</b>: hanya bagian di luar area lama yang ditambahkan ke layer OSM yang sama; gambar lama (termasuk garis yang Anda ubah) tidak ditimpa, dan jalan di batas area disambung otomatis.</li><li><b>Tambahkan sebagai layer baru</b>: seluruh area baru masuk layer terpisah (bisa tumpang-tindih dengan yang lama).</li><li><b>Ganti denah</b>: denah dan hasil analisis sekarang dihapus.</li></ul>' : '') +
      (S.geoRef ? '' : '<br><small class="muted">Denah sekarang tidak punya posisi geografis, jadi data OSM yang ditambahkan tidak akan pas posisinya dengan denah lama.</small>'),
      [{ label: 'Batal', value: null }, { label: 'Tambahkan sebagai layer baru', value: 'add' },
        canExt ? { label: 'Ganti denah', value: 'replace' } : { label: 'Ganti denah', value: 'replace', kind: 'primary' }]
        .concat(canExt ? [{ label: 'Lengkapi peta yang ada', value: 'extend', kind: 'primary' }] : []));
    if (!v) return;
    mode = v;
  }
  const origin = (mode === 'add' || mode === 'extend') && S.geoRef ? S.geoRef.origin : OP.center.slice();
  osmClose();
  let res = null, servers = [], tiles = 1, tileM = null, gobRun = null;
  // 1.25.0: "gob" (Google Open Buildings) tidak lewat Overpass; diunduh sesudah data OSM (app29_gob.js)
  const ocats = osmOvpCats(cats), wantGob = cats.has('gob');
  const ok = await withBusy(ocats.size ? 'Mengunduh data OpenStreetMap' : 'Mengunduh bangunan Google Open Buildings', async (prog) => {
    const pOsm = wantGob && ocats.size ? (p, t) => prog(p * 0.6, t) : prog;
    let dl = { elements: [], servers: [], tiles: osmTileN(OP.width) * osmTileN(OP.width), tileM: bboxSizeM(bb)[0] / osmTileN(OP.width) };
    if (ocats.size) {
      pOsm(0, 'Menghubungi server OpenStreetMap…');
      try { dl = await osmDownload(ocats, bb, pOsm); }
      catch (e) { throw e.cancel ? new Error('dibatalkan') : new Error(ovpErrText(e)); }
    }
    servers = dl.servers; tiles = dl.tiles; tileM = dl.tiles > 1 ? dl.tileM : null;
    prog(wantGob ? (ocats.size ? 0.6 : 0) : 0.97, `Mengubah ${fmtInt(dl.elements.length)} objek OSM menjadi garis…`);
    await nextPaint();
    res = Geo.parseOverpass({ elements: dl.elements }, { origin, cats: ocats, bbox: bb });
    if (wantGob) {
      const p0 = ocats.size ? 0.6 : 0;
      gobRun = await gobAddToResult(res, bb, origin, dl.elements, (p, t) => prog(p0 + p * (0.97 - p0), t), ocats.has('building'));
    }
  }, { note: `${fmtInt(OP.width)} × ${fmtInt(OP.width)} m · ` + Array.from(cats).map(c => tr(Geo.OSM_CATS[c].label)).join(', ') + (osmTileN(OP.width) > 1 ? tr(` · unduh bertahap ${Math.pow(osmTileN(OP.width), 2)} petak`) : '') });
  if (!ok || !res) { osmOpen(); return; }
  if (!res.layers.size) { toast(wantGob && !ocats.size ? 'Tidak ada bangunan Google Open Buildings di area ini (dengan confidence yang dipilih). Coba area lain atau turunkan batas confidence.' : 'Tidak ada data OSM untuk jenis yang dipilih di area ini. Coba area lain atau jenis data lain.', 'warn', 8000); osmOpen(); return; }
  OVP.cache.clear();   // unduh bertahap selesai: bagian sementara tidak diperlukan lagi
  try { localStorage.setItem('sr_osm_last', JSON.stringify({ lon: OP.center[0], lat: OP.center[1], w: OP.width })); } catch (e) { /* abaikan */ }
  const runInfo = Object.assign({ center: OP.center.slice(), width: OP.width, bbox: bb.map(v => +(+v).toFixed(9)), cats: [...cats], counts: res.counts, servers }, tiles > 1 ? { tiles, tileM: Math.round(tileM * 10) / 10 } : {}, gobRun ? { gob: gobRun } : {});
  if (mode === 'extend') { osmExtendApply(res, runInfo); return; }
  if (mode === 'replace') resetAll();
  await importLayers(res, 'OpenStreetMap', mode === 'add' ? 'add' : null);
  logRun('osm', Object.assign(runInfo, mode === 'add' ? { mode: 'add' } : {}));
  if (S.geoRef) { S.basemap.on = true; }
  syncBasemapUI();
  const roads = ['major', 'minor', 'foot'].some(c => res.counts[c]);
  if (roads) {
    $('#segSrc').value = 'centre'; $('#segSrc').dispatchEvent(new Event('change'));
    $('#segSplit').checked = false;
    $('#segMergeOn').checked = true; $('#segMergeOn').dispatchEvent(new Event('change'));
  }
  // kawasan kota: properti isovist per sel bisa lama (ribuan dinding). Centang TIDAK diubah — mahasiswa yang memutuskan
  // (mis. studi jalur evakuasi justru membutuhkannya); cukup diberi tahu bila sedang tercentang.
  const isoOn = !!res.counts.building && $('#vgaIso').checked;
  const parts = Object.entries(res.counts).map(([k, v]) => `${k === 'gob' ? 'bangunan Google' : tr(Geo.OSM_CATS[k].label).toLowerCase()} ${fmtInt(v)}`);
  toast((ocats.size ? tr(`Data OSM disisipkan: ${parts.join(', ')} (server: ${servers.join(', ') || '–'}).`) : '')
    + (gobRun ? (ocats.size ? ' ' : '') + tr(`Bangunan Google: ${fmtInt(gobRun.n)} di layer GOOGLE_BANGUNAN (confidence ≥ ${gobRun.minConf.toFixed(2)})${gobRun.mode === 'fill' ? `; ${fmtInt(gobRun.dropped)} dibuang karena sudah ada bangunan OSM` : ''}. Cantumkan atribusi Google Open Buildings (CC BY 4.0) di laporan.`) : '') + (roads ? tr(' Jalan diberi peran "Axial / As jalan"; sumber analisis segmen diatur ke "As jalan" (sambungan di titik simpul OSM).') : '') + tr(' Peta latar OSM ditampilkan (Tampilan → Peta latar OSM).')
    + (isoOn ? tr(' "Properti isovist" (VGA) tercentang: untuk kawasan kota perhitungannya bisa lama; perkiraan waktunya ditampilkan sebelum VGA berjalan.') : ''), 'ok', 14000);
  refreshAll(); requestDraw();
  if (roads && typeof netAfterOsm === 'function') netAfterOsm();
}
/* 1.21.0 — "Lengkapi peta yang ada": tambahkan hanya bagian di luar area OSM lama ke layer dengan nama yang sama.
   Garis lama tidak diubah sedikit pun. Ujung garis baru yang berjarak ≤ 5 mm dari ujung garis lama (di batas area)
   ditempelkan ke titik lama, agar jalan yang melintasi batas tersambung. Satu langkah Undo (Ctrl+Z). */
function osmExtendApply(res, runInfo) {
  const rects = osmAreas(), before = [], added = [];
  let nNew = 0, nSnap = 0;
  const per = [];
  for (const l of res.layers.values()) {
    osmStoreWidths(l.segs, l.wid);   // garis yang terpotong batas area kehilangan lebarnya (kunci koordinat berubah)
    const segs = Geo.clipOutsideRects(l.segs, rects);
    if (!segs.length) continue;
    const old = S.layers.find(L => L.name === l.name);
    if (old) nSnap += Geo.snapEnds(segs, old.segs, 5e-3);
    per.push({ l, segs, old });
  }
  if (!per.length) { toast('Area baru sudah seluruhnya tercakup peta yang ada; tidak ada garis yang ditambahkan. Geser kotak keluar dari area lama (atau pakai tombol Sambung ↑ ↓ ← →).', 'warn', 10000); osmOpen(); return; }
  for (const { l, segs, old } of per) {
    if (old) { before.push({ id: old.id, n: old.segs.length }); for (let i = 0; i < segs.length; i++) old.segs.push(segs[i]); }
    else {
      const L = addLayer(l.name, segs, l.role);
      if (l.color && l.color >= 1 && l.color <= 255) L.color = aciColor(l.color);
      else if (typeof l.color === 'string' && /^#[0-9a-f]{6}$/i.test(l.color)) L.color = l.color;
      L.osm = true; if (l.level) L.level = l.level; if (l.cls) L.cls = l.cls;
      added.push(L.id);
    }
    nNew += segs.length / 4;
  }
  if (res.ctx) S.osmX = Geo.p3MergeCtx(S.osmX, res.ctx);
  S.undo.push({ type: 'osmext', before, added, runs: (S.runs || []).length });
  logRun('osm', Object.assign(runInfo, { mode: 'extend', added: nNew, snapped: nSnap }));
  OVP.cache.clear();
  try { localStorage.setItem('sr_osm_last', JSON.stringify({ lon: OP.center[0], lat: OP.center[1], w: OP.width })); } catch (e) { /* abaikan */ }
  geometryChanged('all', true);
  syncBasemapUI(); zoomFit(); refreshAll(); requestDraw();
  toast(tr(`Peta dilengkapi: ${fmtInt(nNew)} garis baru di luar area lama ditambahkan ke ${per.length} layer; gambar lama tidak diubah${nSnap ? `, ${fmtInt(nSnap)} ujung jalan disambung di batas area` : ''}. Hasil analisis perlu dijalankan ulang. Ctrl+Z untuk membatalkan.`), 'ok', 12000);
  if (per.some(p => p.l.role === 'axial') && typeof netAfterOsm === 'function') netAfterOsm();
}
/* Undo "Lengkapi peta yang ada" (dipanggil undo() di app2) */
function osmExtendUndo(u) {
  for (const b of u.before) { const L = S.layers.find(l => l.id === b.id); if (L) L.segs.length = b.n; }
  S.layers = S.layers.filter(l => !u.added.includes(l.id));
  if (Array.isArray(S.runs) && S.runs.length > u.runs) S.runs.length = u.runs;
  geometryChanged('all', true);
}
function osmInit() {
  // informasi saat "Properti isovist" dicentang pada denah berisi bangunan OSM (keputusan tetap di tangan pengguna)
  $('#vgaIso').addEventListener('change', () => {
    if ($('#vgaIso').checked && S.layers.some(l => l.osm && l.role === 'wall'))
      toast('Properti isovist pada kawasan kota butuh waktu lebih lama (banyak dinding), tetapi penting bila bidang pandang adalah inti studi Anda, mis. jalur evakuasi. Perkiraan waktunya ditampilkan sebelum VGA berjalan.', 'ok', 9000);
  });
  $('#btnOsm').onclick = osmOpen;
  $('#osmClose').onclick = osmClose;
  $('#osmCancel').onclick = osmClose;
  $('#osmGo').onclick = osmInsert;
  $('#osmSearchBtn').onclick = osmSearch;
  $('#osmQ').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); osmSearch(); } if (e.key === 'Escape') { e.stopPropagation(); osmClose(); } });
  $('#osmLocate').onclick = osmLocate;
  const coordChange = () => {
    const lat = parseCoord($('#osmLat').value, 90), lon = parseCoord($('#osmLon').value, 180);
    if (lat === null || lon === null) { if ($('#osmLat').value.trim() && $('#osmLon').value.trim()) toast('Koordinat tidak valid. Contoh: lintang -6.921846, bujur 107.607083.', 'warn'); return; }
    osmSetCenter(lon, lat, true);
  };
  $('#osmLat').addEventListener('change', coordChange);
  $('#osmLon').addEventListener('change', coordChange);
  $('#osmW').addEventListener('change', e => osmSetWidth(e.target.value, true));
  $$('#osmWChips button').forEach(b => b.addEventListener('click', () => osmSetWidth(+b.dataset.w, true)));
  $('#osmFitBtn').onclick = () => { if (OP.center) osmFitArea(); };
  $$('#osmExt button').forEach(b => b.addEventListener('click', () => osmExtendDir(b.dataset.dir)));
  $('#osmZin').onclick = () => osmZoomAt(OP.W / 2, OP.H / 2, 1);
  $('#osmZout').onclick = () => osmZoomAt(OP.W / 2, OP.H / 2, -1);
  $$('#osmCats input').forEach(c => c.addEventListener('change', osmUpdateInfo));
  $('#osmModal').addEventListener('keydown', e => { if (e.key === 'Escape') osmClose(); });
  $('#basemapChk').addEventListener('change', e => toggleBasemap(e.target.checked));
  $('#basemapOp').addEventListener('input', e => { S.basemap.opacity = +e.target.value; requestDraw(); });
  osmBindMap();
  syncBasemapUI();
}
osmInit();
