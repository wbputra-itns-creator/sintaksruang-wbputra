/* =====================================================================
 * bagian 7: sisipkan peta dari OpenStreetMap
 *  - pemilih area (peta ubin OSM, cari tempat, kotak area)
 *  - unduh jalan/bangunan/air lewat Overpass API -> layer garis (meter)
 *  - peta latar OSM di kanvas utama
 * Data © kontributor OpenStreetMap, lisensi ODbL. Ubin: tile.openstreetmap.org.
 * ===================================================================== */
const OSM_TILE = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const OSM_OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const OSM_NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const OSM_ATTR = '© kontributor OpenStreetMap';

/* ---------- Web Mercator ---------- */
const merc = {
  x: (lon, z) => (lon + 180) / 360 * 256 * Math.pow(2, z),
  y: (lat, z) => { const s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * Math.pow(2, z); },
  lon: (x, z) => x / (256 * Math.pow(2, z)) * 360 - 180,
  lat: (y, z) => { const n = Math.PI - 2 * Math.PI * y / (256 * Math.pow(2, z)); return 180 / Math.PI * Math.atan(Math.sinh(n)); }
};

/* ---------- cache ubin (dipakai peta latar & pemilih) ---------- */
const tileCache = new Map();
function getTile(z, x, y, onload) {
  const key = z + '/' + x + '/' + y;
  let t = tileCache.get(key);
  if (!t) {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // wajib karena halaman memakai COEP require-corp; juga agar ekspor PNG tidak "tainted"
    t = { img, ok: false, bad: false, cbs: [] };
    img.onload = () => { t.ok = true; t.cbs.forEach(f => f()); t.cbs = []; };
    img.onerror = () => { t.bad = true; t.cbs = []; S.basemapErr = (S.basemapErr || 0) + 1; };
    img.src = OSM_TILE(z, x, y);
    tileCache.set(key, t);
    if (tileCache.size > 600) { const first = tileCache.keys().next().value; tileCache.delete(first); }
  }
  if (!t.ok && !t.bad && onload) t.cbs.push(onload);
  return t;
}

/* ---------- peta latar di kanvas utama ---------- */
function basemapReady() { return !!(S.geoRef && S.basemap && S.basemap.on); }
function drawBasemap(g, T, exporting) {
  if (!basemapReady()) return;
  const o = S.geoRef.origin, lat0 = o[1];
  const dpr = exporting ? 1 : (window.devicePixelRatio || 1);
  const want = Math.log2(T.k * dpr * 2 * Math.PI * Geo.R_EARTH * Math.cos(lat0 * Math.PI / 180) / 256);
  const z = Math.max(1, Math.min(19, Math.round(want)));
  const a = Geo.localToLonLat(T.wx0, T.wy0, o), b = Geo.localToLonLat(T.wx1, T.wy1, o);
  const n = Math.pow(2, z);
  const tx0 = Math.floor(merc.x(a[0], z) / 256), tx1 = Math.floor(merc.x(b[0], z) / 256);
  const ty0 = Math.max(0, Math.floor(merc.y(b[1], z) / 256)), ty1 = Math.min(n - 1, Math.floor(merc.y(a[1], z) / 256));
  if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 120) return;
  g.save();
  g.globalAlpha = S.basemap.opacity;
  if (S.bgDark && !exporting) g.filter = 'brightness(.62) contrast(1.15)';
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const xx = ((tx % n) + n) % n;
    const t = getTile(z, xx, ty, exporting ? null : requestDraw);
    if (!t.ok) continue;
    const p = Geo.lonLatToLocal(merc.lon(tx * 256, z), merc.lat(ty * 256, z), o);
    const q = Geo.lonLatToLocal(merc.lon((tx + 1) * 256, z), merc.lat((ty + 1) * 256, z), o);
    const X0 = T.X(p[0]), Y0 = T.Y(p[1]), X1 = T.X(q[0]), Y1 = T.Y(q[1]);
    g.drawImage(t.img, Math.floor(X0), Math.floor(Y0), Math.ceil(X1 - X0) + 1, Math.ceil(Y1 - Y0) + 1);
  }
  g.restore();
}
function drawOsmAttribution(g, W, H) {
  if (!(basemapReady() || S.layers.some(l => l.osm))) return;
  g.save();
  g.font = '11px ' + getComputedStyle(document.body).fontFamily;
  const w = g.measureText(OSM_ATTR).width + 10;
  g.fillStyle = 'rgba(255,255,255,.78)'; g.fillRect(W - w - 4, H - 20, w, 16);
  g.fillStyle = '#333'; g.textBaseline = 'middle'; g.fillText(OSM_ATTR, W - w + 1, H - 12);
  g.restore();
}
async function preloadBasemap(W, H, view) {
  // dipanggil sebelum ekspor PNG: tunggu ubin yang terlihat selesai dimuat (maks 6 detik)
  if (!basemapReady()) return;
  const T = makeT(W, H, view), o = S.geoRef.origin;
  const want = Math.log2(T.k * 2 * Math.PI * Geo.R_EARTH * Math.cos(o[1] * Math.PI / 180) / 256);
  const z = Math.max(1, Math.min(19, Math.round(want))), n = Math.pow(2, z);
  const a = Geo.localToLonLat(T.wx0, T.wy0, o), b = Geo.localToLonLat(T.wx1, T.wy1, o);
  const ps = [];
  for (let ty = Math.max(0, Math.floor(merc.y(b[1], z) / 256)); ty <= Math.min(n - 1, Math.floor(merc.y(a[1], z) / 256)); ty++)
    for (let tx = Math.floor(merc.x(a[0], z) / 256); tx <= Math.floor(merc.x(b[0], z) / 256); tx++) {
      const t = getTile(z, ((tx % n) + n) % n, ty, null);
      if (!t.ok && !t.bad) ps.push(new Promise(r => { t.img.addEventListener('load', r, { once: true }); t.img.addEventListener('error', r, { once: true }); }));
      if (ps.length > 150) break;
    }
  await Promise.race([Promise.all(ps), new Promise(r => setTimeout(r, 6000))]);
}
function toggleBasemap(on) {
  if (!S.geoRef) { toast('Peta latar OSM hanya tersedia untuk denah yang punya posisi geografis (dari "Sisipkan peta OSM" atau GeoJSON lintang/bujur).', 'warn', 8000); syncBasemapUI(); return; }
  S.basemap.on = on === undefined ? !S.basemap.on : !!on;
  syncBasemapUI(); requestDraw();
  status('Peta latar OSM ' + (S.basemap.on ? 'ditampilkan' : 'disembunyikan') + '.');
}
function syncBasemapUI() {
  const c = $('#basemapChk'); if (!c) return;
  c.checked = basemapReady(); c.disabled = !S.geoRef;
  $('#basemapOp').disabled = !basemapReady();
  $('#basemapRow').title = S.geoRef ? 'Peta latar dari OpenStreetMap' : 'Tersedia setelah "Sisipkan peta OSM" atau impor GeoJSON lintang/bujur';
}

/* ---------- jendela pemilih area ----------
   Area impor = kotak tetap L × L meter yang berpusat di satu titik (lintang, bujur),
   seperti cad.iclass.id: kotak oranye selalu terlihat, klik peta memindahkan pusat. */
const OSM_W_MIN = 50, OSM_W_MAX = 2000, OSM_W_DENSE = 1000;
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
function osmAreaBBox() {
  if (!OP.center) return null;
  const h = OP.width / 2, a = Geo.localToLonLat(-h, -h, OP.center), b = Geo.localToLonLat(h, h, OP.center);
  return [a[1], a[0], b[1], b[0]];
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
  if (+w > OSM_W_MAX) toast(`Lebar area maksimum ${fmtInt(OSM_W_MAX)} m per pengambilan.`, 'warn');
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
    $('#osmRectLbl').textContent = `${fmtInt(OP.width)} × ${fmtInt(OP.width)} m`;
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
  const w = OP.width, km2 = w * w / 1e6, nf = (v, d) => v.toLocaleString('id-ID', { maximumFractionDigits: d });
  info.innerHTML = `Kotak <b>${fmtInt(w)} × ${fmtInt(w)} m</b> (${nf(km2, km2 < 1 ? 2 : 1)} km²) · radius <b>${fmtInt(w / 2)} m</b> dari titik pusat.` +
    (cats.has('building') && w > OSM_W_DENSE ? `<br><span class="warn">Bangunan di pusat kota padat bisa puluhan ribu: pengambilan bisa lambat. Disarankan ≤ ${fmtInt(OSM_W_DENSE)} m bila bangunan ikut diambil.</span>` : '');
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

/* ---------- unduh & sisipkan ---------- */
async function osmFetchOverpass(query) {
  let lastErr = null;
  for (const ep of OSM_OVERPASS) {
    const ctl = new AbortController();
    Pool.cur = () => ctl.abort();
    const tm = setTimeout(() => ctl.abort('timeout'), 120000);
    try {
      const r = await fetch(ep, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
      clearTimeout(tm);
      if (r.status === 429) throw new Error('server OSM sedang sibuk (terlalu banyak permintaan). Coba lagi 1–2 menit lagi.');
      if (r.status === 504) throw new Error('server OSM kehabisan waktu. Pilih area yang lebih kecil.');
      if (!r.ok) throw new Error('server OSM menjawab HTTP ' + r.status);
      const txt = await r.text();
      let js; try { js = JSON.parse(txt); } catch (e) { throw new Error('jawaban server OSM tidak bisa dibaca' + (/runtime error|timeout/i.test(txt) ? ' (kehabisan waktu — pilih area lebih kecil)' : '')); }
      if (js.remark && /runtime error|out of memory|timed out/i.test(js.remark)) throw new Error('server OSM: ' + js.remark.slice(0, 120) + ' — pilih area lebih kecil.');
      return js;
    } catch (e) {
      clearTimeout(tm);
      if (Pool.cancelled) throw new Error('dibatalkan');
      lastErr = e.name === 'AbortError' ? new Error('waktu habis menunggu server OSM') : e;
      if (/HTTP 4\d\d/.test(String(lastErr.message)) && !/429/.test(lastErr.message)) break;
    } finally { Pool.cur = null; }
  }
  throw new Error('Gagal mengunduh data OSM: ' + (lastErr ? lastErr.message : 'tidak diketahui') + (/Failed to fetch|NetworkError|Load failed/i.test(String(lastErr && lastErr.message)) ? ' (tidak ada koneksi internet atau server diblokir jaringan)' : ''));
}
async function osmInsert() {
  const bb = osmAreaBBox(), cats = osmCats();
  if (!bb) { toast('Pilih titik pusat dulu: cari tempat, ketik koordinat, atau klik peta.', 'warn'); return; }
  if (!cats.size) { toast('Pilih minimal satu jenis data.', 'warn'); return; }
  // tentukan titik asal koordinat
  let mode = 'replace';
  if (S.layers.length) {
    const v = await ask('Sisipkan peta OSM', `Denah sekarang berisi ${S.layers.length} layer. Apa yang dilakukan dengan data OSM?` +
      (S.geoRef ? '' : '<br><small class="muted">Denah sekarang tidak punya posisi geografis, jadi data OSM yang ditambahkan tidak akan pas posisinya dengan denah lama.</small>'),
      [{ label: 'Batal', value: null }, { label: 'Tambahkan sebagai layer baru', value: 'add' }, { label: 'Ganti denah', value: 'replace', kind: 'primary' }]);
    if (!v) return;
    mode = v;
  }
  const origin = mode === 'add' && S.geoRef ? S.geoRef.origin : OP.center.slice();
  osmClose();
  let res = null;
  const ok = await withBusy('Mengunduh data OpenStreetMap', async (prog) => {
    prog(null, 'Meminta data dari Overpass API…');
    const js = await osmFetchOverpass(Geo.overpassQuery(cats, bb));
    prog(null, `Mengubah ${fmtInt((js.elements || []).length)} objek OSM menjadi garis…`);
    await nextPaint();
    res = Geo.parseOverpass(js, { origin, cats, bbox: bb });
  }, { note: `${fmtInt(OP.width)} × ${fmtInt(OP.width)} m · ` + Array.from(cats).map(c => Geo.OSM_CATS[c].label).join(', ') });
  if (!ok || !res) { osmOpen(); return; }
  if (!res.layers.size) { toast('Tidak ada data OSM untuk jenis yang dipilih di area ini. Coba area lain atau jenis data lain.', 'warn', 8000); osmOpen(); return; }
  try { localStorage.setItem('sr_osm_last', JSON.stringify({ lon: OP.center[0], lat: OP.center[1], w: OP.width })); } catch (e) { /* abaikan */ }
  if (mode === 'replace') resetAll();
  await importLayers(res, 'OpenStreetMap', mode === 'add' ? 'add' : null);
  if (S.geoRef) { S.basemap.on = true; }
  syncBasemapUI();
  const roads = ['major', 'minor', 'foot'].some(c => res.counts[c]);
  if (roads) {
    $('#segSrc').value = 'centre'; $('#segSrc').dispatchEvent(new Event('change'));
    $('#segSplit').checked = false;
  }
  const parts = Object.entries(res.counts).map(([k, v]) => `${Geo.OSM_CATS[k].label.toLowerCase()} ${fmtInt(v)}`);
  toast(`Data OSM disisipkan: ${parts.join(', ')}.` + (roads ? ' Jalan diberi peran "Axial / As jalan"; sumber analisis segmen diatur ke "As jalan" (sambungan di titik simpul OSM).' : '') + ' Peta latar OSM ditampilkan (Tampilan → Peta latar OSM).', 'ok', 12000);
  refreshAll(); requestDraw();
}
function osmInit() {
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
