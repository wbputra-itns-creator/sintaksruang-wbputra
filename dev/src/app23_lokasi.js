/* =====================================================================
 * bagian 23: koordinat lokasi penelitian di laporan (1.16.0)
 *
 * Supaya lokus penelitian bisa dicantumkan di artikel jurnal:
 *  - titik pusat (WGS 84, derajat desimal dan derajat-menit-detik)
 *  - koordinat UTM (zona, easting, northing; Geo.toUTM, Snyder 1987)
 *  - batas area yang dianalisis (sudut barat daya & timur laut), ukuran dan luas
 *  - sistem koordinat yang dipakai aplikasi (proyeksi lokal ekuirektangular)
 *  - peta lokasi: konteks wilayah + area studi (ubin OpenStreetMap)
 *
 * Sumber posisi:
 *  1. Denah bergeoreferensi (S.geoRef: "Sisipkan peta OSM" atau GeoJSON lintang/bujur):
 *     dihitung otomatis dari batas semua layer yang tampil.
 *  2. Denah tanpa koordinat (DXF bangunan, dll.): pengguna mengetik titik lokasi di dialog
 *     Laporan → "Koordinat lokasi" (S.locManual, ikut tersimpan di file proyek).
 *
 * Proyeksi lokal aplikasi (Geo.lonLatToLocal): x = Δλ·R·cos φ0, y = Δφ·R, R = 6.371.008,8 m
 * (jari-jari rata-rata IUGG), berpusat di titik asal φ0, λ0. Untuk area ≤ 2 km, galat jarak
 * terhadap jarak geodesik < 0,01 %.
 * ===================================================================== */

/* informasi lokasi saat ini, atau null bila belum ada */
function locInfo() {
  if (S.geoRef && Array.isArray(S.geoRef.origin)) {
    const o = S.geoRef.origin, bb = planBBox();
    if (!bb) return null;
    const sw = Geo.localToLonLat(bb.x0, bb.y0, o), ne = Geo.localToLonLat(bb.x1, bb.y1, o);
    const c = Geo.localToLonLat((bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2, o);
    const osm = typeof rpLastRun === 'function' ? rpLastRun('osm') : null;
    return { kind: 'geo', lon: c[0], lat: c[1], sw, ne, w: bb.x1 - bb.x0, h: bb.y1 - bb.y0, origin: o.slice(),
      source: S.geoRef.source === 'osm' ? 'osm' : 'geojson', osm };
  }
  const m = S.locManual;
  if (m && isFinite(m.lat) && isFinite(m.lon)) {
    const bb = planBBox();
    return { kind: 'manual', lon: +m.lon, lat: +m.lat, w: bb && S.units === 'm' ? bb.x1 - bb.x0 : null, h: bb && S.units === 'm' ? bb.y1 - bb.y0 : null };
  }
  return null;
}
/* "-0,0263, 109,3425" · "-0.0263, 109.3425" · "-0.0263 109.3425" · "-0,0263; 109,3425" → [lat, lon] */
function locParse(txt) {
  const t = String(txt || '').trim().replace(/[−–]/g, '-').replace(/°/g, ' ');
  if (!t) return null;
  let parts;
  if (t.includes(';')) parts = t.split(';');
  else if (/,\s/.test(t)) parts = t.split(/,\s+/);
  else if ((t.match(/,/g) || []).length === 1 && /\./.test(t)) parts = t.split(',');
  else parts = t.split(/\s+/);
  parts = parts.map(s => s.trim()).filter(Boolean);
  if (parts.length !== 2) return null;
  const v = parts.map(s => parseFloat(s.replace(',', '.')));
  if (!v.every(isFinite) || Math.abs(v[0]) > 90 || Math.abs(v[1]) > 180) return null;
  return v;
}
const locN = (v, d) => (+v).toFixed(d);
/* meter dengan 1 desimal dan pemisah ribuan sesuai bahasa laporan (rpN membulatkan ke angka penting) */
const locM = v => (+v).toLocaleString(typeof rpLoc === 'function' ? rpLoc() : 'id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function locOsmUrl(L, z) { return `https://www.openstreetmap.org/?mlat=${locN(L.lat, 6)}&mlon=${locN(L.lon, 6)}#map=${z || 17}/${locN(L.lat, 6)}/${locN(L.lon, 6)}`; }

/* satu baris teks lokasi (untuk sampul, CSV, PNG) */
function locLine(en) {
  const L = locInfo(); if (!L) return '';
  const u = Geo.toUTM(L.lon, L.lat);
  return (en ? 'Location: ' : 'Lokasi: ') + `${locN(L.lat, 6)}, ${locN(L.lon, 6)} (WGS 84; ${Geo.dms(L.lat, true, en)}, ${Geo.dms(L.lon, false, en)}); UTM ${u.zone}${u.hemi} E ${Math.round(u.easting)} N ${Math.round(u.northing)}`
    + (L.kind === 'manual' ? (en ? ' [entered by user]' : ' [dimasukkan pengguna]') : '');
}

/* ---------- peta lokasi (dua panel: wilayah + area studi) ---------- */
async function locMapImage() {
  const L = locInfo(); if (!L) return null;
  const W = 900, H = 400, pw = (W - 12) / 2, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const span = Math.max(L.w || 0, L.h || 0, 150);   // meter
  const mPerPx0 = 2 * Math.PI * Geo.R_EARTH * Math.cos(L.lat * Math.PI / 180) / 256;   // pada zoom 0
  const zSite = Math.max(3, Math.min(18, Math.floor(Math.log2(mPerPx0 * pw * 0.6 / span))));
  const zReg = Math.max(3, Math.min(zSite - 4, 12));
  let got = 0;
  for (const [p, z] of [[0, zReg], [1, zSite]]) {
    const ox = p * (pw + 12), cx = merc.x(L.lon, z), cy = merc.y(L.lat, z);
    const x0 = cx - pw / 2, y0 = cy - H / 2, n = Math.pow(2, z);
    const jobs = [];
    for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + H) / 256); ty++) for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + pw) / 256); tx++) {
      if (ty < 0 || ty >= n) continue;
      const t = getTile(z, ((tx % n) + n) % n, ty, null);
      jobs.push({ t, tx, ty });
    }
    const wait = jobs.filter(j => !j.t.ok && !j.t.bad).map(j => new Promise(r => { j.t.img.addEventListener('load', r, { once: true }); j.t.img.addEventListener('error', r, { once: true }); }));
    await Promise.race([Promise.all(wait), new Promise(r => setTimeout(r, 6000))]);
    g.save(); g.beginPath(); g.rect(ox, 0, pw, H); g.clip();
    g.fillStyle = '#eef0f3'; g.fillRect(ox, 0, pw, H);
    for (const j of jobs) if (j.t.ok) { g.drawImage(j.t.img, ox + j.tx * 256 - x0, j.ty * 256 - y0, 256, 256); got++; }
    const X = lon => ox + merc.x(lon, z) - x0, Y = lat => merc.y(lat, z) - y0;
    g.lineWidth = 2.5; g.strokeStyle = '#d62828';
    if (L.sw && p === 1) { g.setLineDash([8, 4]); g.strokeRect(X(L.sw[0]), Y(L.ne[1]), X(L.ne[0]) - X(L.sw[0]), Y(L.sw[1]) - Y(L.ne[1])); g.setLineDash([]); }
    if (p === 0) {
      // konteks wilayah: kotak = jangkauan panel kanan
      const k = Math.pow(2, zSite - zReg), bw = pw / k, bh = H / k;
      g.strokeRect(pw / 2 + ox - bw / 2, H / 2 - bh / 2, Math.max(bw, 6), Math.max(bh, 6));
    }
    g.fillStyle = '#d62828'; g.beginPath(); g.arc(X(L.lon), Y(L.lat), 5, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    // skala sederhana
    const mpp = mPerPx0 / Math.pow(2, z), nice = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    const len = nice.find(v => v / mpp > 70) || 50000, px = len / mpp;
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(ox + 8, H - 30, px + 70, 22);
    g.fillStyle = '#111'; g.fillRect(ox + 14, H - 16, px, 3);
    g.font = '12px sans-serif'; g.textBaseline = 'middle'; g.fillText(len >= 1000 ? len / 1000 + ' km' : len + ' m', ox + 20 + px, H - 17);
    // panah utara
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(ox + pw - 34, 8, 26, 34);
    g.fillStyle = '#111'; g.beginPath(); g.moveTo(ox + pw - 21, 12); g.lineTo(ox + pw - 27, 28); g.lineTo(ox + pw - 15, 28); g.closePath(); g.fill();
    g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText(RP.lang === 'en' ? 'N' : 'U', ox + pw - 21, 36); g.textAlign = 'left';
    g.restore();
  }
  g.font = '11px sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)';
  const attr = tr(OSM_ATTR), aw = g.measureText(attr).width + 8; g.fillRect(W - aw - 2, H - 16, aw, 14);
  g.fillStyle = '#333'; g.textBaseline = 'middle'; g.fillText(attr, W - aw + 2, H - 9);
  if (!got) return null;   // offline / ubin gagal: laporan cukup memuat tabel
  try { return { url: c.toDataURL('image/png'), zReg, zSite }; } catch (e) { return null; }
}

/* ---------- bagian laporan ---------- */
function locReportSection() {
  const L = locInfo();
  const en = RP.lang === 'en';
  let h = rpH2(RL('Lokasi penelitian', 'Study location'));
  if (!L) {
    return h + `<p class="note">${RL('Denah ini tidak memiliki posisi geografis. Ketik koordinat titik lokasi (lintang, bujur) di dialog Laporan → <i>Koordinat lokasi</i> agar lokus penelitian tercatat di laporan.', 'This plan has no geographic position. Enter the location coordinates (latitude, longitude) in the Report dialog → <i>Location coordinates</i> so that the study location is recorded.')}</p>`;
  }
  const u = Geo.toUTM(L.lon, L.lat);
  const dd = (lat, lon) => `${locN(lat, 6)}, ${locN(lon, 6)}`;
  const rows = [
    [RL('Titik pusat (derajat desimal)', 'Centre point (decimal degrees)'), `${dd(L.lat, L.lon)}<br><small>${RL('lintang, bujur', 'latitude, longitude')}</small>`],
    [RL('Titik pusat (derajat-menit-detik)', 'Centre point (degrees-minutes-seconds)'), `${Geo.dms(L.lat, true, en)}, ${Geo.dms(L.lon, false, en)}`],
    [RL('UTM (WGS 84)', 'UTM (WGS 84)'), `${RL('zona', 'zone')} ${u.zone}${u.hemi} (EPSG:${u.epsg})<br>E ${locM(u.easting)} m, N ${locM(u.northing)} m`]
  ];
  if (L.sw) {
    rows.push([RL('Batas area dianalisis', 'Extent of the analysed area'), `${RL('barat daya', 'south-west')}: ${dd(L.sw[1], L.sw[0])}<br>${RL('timur laut', 'north-east')}: ${dd(L.ne[1], L.ne[0])}`]);
  }
  if (L.w) rows.push([RL('Ukuran dan luas cakupan', 'Size and area'), `${rpN(L.w, 1)} × ${rpN(L.h, 1)} m (${rpN(L.w * L.h / 10000, 2)} ha)`]);
  if (L.osm) rows.push([RL('Area unduhan OpenStreetMap', 'OpenStreetMap download area'), `${rpInt(L.osm.width)} × ${rpInt(L.osm.width)} m ${RL('berpusat di', 'centred at')} ${dd(L.osm.center[1], L.osm.center[0])}`]);
  rows.push([RL('Sistem koordinat', 'Coordinate system'), L.kind === 'geo'
    ? RL(`Data: WGS 84 (EPSG:4326). Perhitungan: meter pada proyeksi lokal ekuirektangular berpusat di ${dd(L.origin[1], L.origin[0])} (x = Δλ·R·cos φ₀, y = Δφ·R; R = 6.371.008,8 m).`, `Data: WGS 84 (EPSG:4326). Computation: metres on a local equirectangular projection centred at ${dd(L.origin[1], L.origin[0])} (x = Δλ·R·cos φ₀, y = Δφ·R; R = 6,371,008.8 m).`)
    : RL(`Denah dalam koordinat lokal (${rpE(S.units || 'satuan gambar')}); titik lokasi WGS 84 dimasukkan pengguna sehingga batas area tidak dihitung.`, `Plan in local coordinates (${rpE(S.units || 'drawing units')}); the WGS 84 location point was entered by the user, so the area extent is not computed.`)]);
  rows.push([RL('Sumber posisi', 'Position source'), L.kind === 'manual' ? RL('dimasukkan pengguna', 'entered by the user') : L.source === 'osm' ? RL('Sisipkan peta OpenStreetMap', 'Insert OpenStreetMap map') : RL('GeoJSON lintang/bujur', 'GeoJSON longitude/latitude')]);
  rows.push([RL('Tautan peta', 'Map link'), `<a href="${locOsmUrl(L)}">${rpE(locOsmUrl(L))}</a>`]);
  h += `<p>${RL(`Lokasi penelitian berpusat di ${Geo.dms(L.lat, true)}, ${Geo.dms(L.lon, false)} (${dd(L.lat, L.lon)}; UTM zona ${u.zone}${u.hemi}). Koordinat ini dapat dicantumkan di bagian <i>Lokasi dan data</i> artikel.`,
    `The study area is centred at ${Geo.dms(L.lat, true, true)}, ${Geo.dms(L.lon, false, true)} (${dd(L.lat, L.lon)}; UTM zone ${u.zone}${u.hemi}). These coordinates can be quoted in the <i>Study area and data</i> section of an article.`)}</p>`;
  h += rpTable([RL('Keterangan', 'Item'), RL('Nilai', 'Value')], rows, RL('Koordinat lokasi penelitian.', 'Coordinates of the study location.'), { cls: 'small' });
  if (RP.locImg) h += rpFig(`<img src="${RP.locImg.url}" alt="" style="width:100%">`, RL(`Peta lokasi: kiri = konteks wilayah (kotak merah = cakupan panel kanan), kanan = area yang dianalisis${L.sw ? ' (garis putus-putus)' : ''}; titik merah = titik pusat. Ubin © kontributor OpenStreetMap.`, `Location map: left = regional context (red box = extent of the right panel), right = analysed area${L.sw ? ' (dashed outline)' : ''}; red dot = centre point. Tiles © OpenStreetMap contributors.`));
  h += locExtraFigures();   // 1.20.0: peta bertingkat + citra satelit
  return h;
}
/* kalimat untuk bagian Metode */
function locMethodText() {
  const L = locInfo(); if (!L) return '';
  const u = Geo.toUTM(L.lon, L.lat);
  return RL(`Lokasi penelitian berpusat di ${Geo.dms(L.lat, true)}, ${Geo.dms(L.lon, false)} (WGS 84; UTM zona ${u.zone}${u.hemi}, E ${locM(u.easting)} m, N ${locM(u.northing)} m)${L.w && L.sw ? `, dengan cakupan ${rpN(L.w, 0)} × ${rpN(L.h, 0)} m` : ''}.`,
    `The study area is centred at ${Geo.dms(L.lat, true, true)}, ${Geo.dms(L.lon, false, true)} (WGS 84; UTM zone ${u.zone}${u.hemi}, E ${locM(u.easting)} m, N ${locM(u.northing)} m)${L.w && L.sw ? `, covering ${rpN(L.w, 0)} × ${rpN(L.h, 0)} m` : ''}.`);
}

/* ---------- isian di dialog laporan ---------- */
function locSyncUI() {
  const inp = $('#rpCoord'), note = $('#rpCoordNote'); if (!inp) return;
  const L = locInfo();
  if (S.geoRef && L) {
    inp.value = `${locN(L.lat, 6)}, ${locN(L.lon, 6)}`; inp.disabled = true;
    if (note) note.textContent = tr('Otomatis dari posisi geografis peta.');
  } else {
    inp.disabled = false;
    inp.value = S.locManual ? `${locN(S.locManual.lat, 6)}, ${locN(S.locManual.lon, 6)}` : '';
    if (note) note.textContent = tr('Denah tanpa koordinat: ketik lintang, bujur titik lokasi (bisa disalin dari Google Maps).');
  }
}
function locSetManual(txt) {
  if (!String(txt || '').trim()) { S.locManual = null; return true; }
  const v = locParse(txt);
  if (!v) { toast('Format koordinat tidak dikenali. Tulis lintang, bujur, mis. -0.0263, 109.3425 (lintang −90…90, bujur −180…180).', 'warn', 8000); return false; }
  S.locManual = { lat: v[0], lon: v[1] };
  status(`Koordinat lokasi: ${locN(v[0], 6)}, ${locN(v[1], 6)}.`);
  return true;
}
(function locInit() {
  const inp = $('#rpCoord'); if (!inp) return;
  inp.addEventListener('change', () => { if (locSetManual(inp.value)) { locSyncUI(); if (typeof reportRefresh === 'function' && !$('#reportModal').hidden) reportRefresh(); } });
})();

/* =====================================================================
 * 1.20.0 — peta lokasi bertingkat (pulau → provinsi → lokasi) dan citra satelit
 *
 * Untuk artikel internasional: pembaca yang tidak mengenal daerahnya bisa melihat letak lokasi
 * dari skala pulau, provinsi, sampai area yang dianalisis.
 *  - Provinsi: Nominatim reverse geocoding zoom=5 (tingkat "state" = provinsi di Indonesia), dengan
 *    batas poligon (polygon_geojson, disederhanakan polygon_threshold 0,005°).
 *  - Pulau: Overpass is_in → way/relation place=island|islet yang memuat titik pusat (nama + bbox).
 *    Bila tidak ada (daratan benua) panel pertama menjadi "konteks regional".
 *  - Ubin: OpenStreetMap (panel bertingkat), Esri World Imagery (citra satelit).
 * Hasil permintaan disimpan per titik & bahasa (LOCX.cache), jadi mengganti bahasa tidak mengunduh ulang
 * poligon. Semua permintaan hanya berisi koordinat titik pusat (tanpa data denah).
 * ===================================================================== */
var LOCX = { cache: new Map(), NOMI_REV: 'https://nominatim.openstreetmap.org/reverse' };
const locTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
/* { prov: { name, bbox:[s,n,w,e], rings:[[[lon,lat],…],…] } | null, island: { name, bbox } | null } */
async function locAdmin(L) {
  const lang = RP.lang === 'en' ? 'en' : 'id', key = `${locN(L.lat, 4)},${locN(L.lon, 4)},${lang}`;
  if (LOCX.cache.has(key)) return LOCX.cache.get(key);
  const out = { prov: null, island: null };
  const provP = (async () => {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(`${LOCX.NOMI_REV}?format=jsonv2&lat=${locN(L.lat, 6)}&lon=${locN(L.lon, 6)}&zoom=5&polygon_geojson=1&polygon_threshold=0.005&accept-language=${lang},${lang === 'en' ? 'id' : 'en'}`, { signal: ctl.signal, headers: { Accept: 'application/json' } });
      clearTimeout(t);
      if (!r.ok) return;
      const js = await r.json();
      if (!js || Array.isArray(js) || !Array.isArray(js.boundingbox)) return;
      const bb = js.boundingbox.map(Number), gj = js.geojson || {}, rings = [];
      if (gj.type === 'Polygon') rings.push(...gj.coordinates);
      else if (gj.type === 'MultiPolygon') gj.coordinates.forEach(p => rings.push(...p));
      out.prov = { name: js.name || (js.address && js.address.state) || '', bbox: bb, rings };
    } catch (e) { /* offline / diblokir: panel provinsi tanpa batas */ }
  })();
  const islP = (async () => {
    try {
      const q = `[out:json][timeout:25];is_in(${locN(L.lat, 6)},${locN(L.lon, 6)})->.a;(way(pivot.a)[place~"^(island|islet)$"];rel(pivot.a)[place~"^(island|islet)$"];);out tags bb;`;
      const js = await locTimeout(osmFetchOverpass(q), 30000);
      const els = ((js && js.elements) || []).filter(e => e.bounds && e.tags);
      if (!els.length) return;
      const area = e => (e.bounds.maxlat - e.bounds.minlat) * (e.bounds.maxlon - e.bounds.minlon);
      const e = els.sort((a, b) => area(a) - area(b))[0];   // pulau terkecil yang memuat titik
      out.island = { name: e.tags['name:' + lang] || e.tags.name || '', bbox: [e.bounds.minlat, e.bounds.maxlat, e.bounds.minlon, e.bounds.maxlon] };
    } catch (e) { /* tanpa nama pulau: panel konteks regional */ }
  })();
  await Promise.all([provP, islP]);
  if (out.prov || out.island) LOCX.cache.set(key, out);
  return out;
}
/* zoom ubin terbesar agar bbox [s,n,w,e] muat di kotak pw × ph piksel (dengan margin) */
function locFitZoom(bb, pw, ph, margin, zmax) {
  const dx = merc.x(bb[3], 0) - merc.x(bb[2], 0), dy = merc.y(bb[0], 0) - merc.y(bb[1], 0);
  const z = Math.floor(Math.log2(Math.min(pw * margin / Math.max(dx, 1e-9), ph * margin / Math.max(dy, 1e-9))));
  return Math.max(2, Math.min(zmax || 18, z));
}
/* gambar ubin satu panel (pusat lon/lat, zoom z) ke kanvas; hasil = { X, Y, got } (fungsi koordinat → piksel) */
async function locPanelTiles(g, ox, oy, pw, ph, z, lon, lat, src) {
  const cx = merc.x(lon, z), cy = merc.y(lat, z), x0 = cx - pw / 2, y0 = cy - ph / 2, n = Math.pow(2, z), jobs = [];
  for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + ph) / 256); ty++) for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + pw) / 256); tx++) {
    if (ty < 0 || ty >= n) continue;
    jobs.push({ t: getTile(z, ((tx % n) + n) % n, ty, null, src || null), tx, ty });
  }
  const wait = jobs.filter(j => !j.t.ok && !j.t.bad).map(j => new Promise(r => { j.t.img.addEventListener('load', r, { once: true }); j.t.img.addEventListener('error', r, { once: true }); }));
  await Promise.race([Promise.all(wait), new Promise(r => setTimeout(r, 8000))]);
  g.save(); g.beginPath(); g.rect(ox, oy, pw, ph); g.clip();
  g.fillStyle = '#eef0f3'; g.fillRect(ox, oy, pw, ph);
  let got = 0;
  for (const j of jobs) if (j.t.ok) { g.drawImage(j.t.img, ox + j.tx * 256 - x0, oy + j.ty * 256 - y0, 256, 256); got++; }
  return { X: lo => ox + merc.x(lo, z) - x0, Y: la => oy + merc.y(la, z) - y0, got };
}
/* skala, panah utara, label panel (dipanggil di dalam clip panel; diakhiri g.restore()) */
function locPanelDeco(g, ox, oy, pw, ph, z, lat, label, dark) {
  const mPerPx = 2 * Math.PI * Geo.R_EARTH * Math.cos(lat * Math.PI / 180) / 256 / Math.pow(2, z);
  const nice = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000];
  const len = nice.find(v => v / mPerPx > 55) || 1000000, px = len / mPerPx;
  g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(ox + 6, oy + ph - 28, px + 62, 22);
  g.fillStyle = '#111'; g.fillRect(ox + 11, oy + ph - 15, px, 3);
  g.font = '11px sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(len >= 1000 ? fmtInt(len / 1000) + ' km' : len + ' m', ox + 16 + px, oy + ph - 16);
  g.fillStyle = 'rgba(255,255,255,.88)'; g.fillRect(ox + pw - 30, oy + 6, 24, 32);
  g.fillStyle = '#111'; g.beginPath(); g.moveTo(ox + pw - 18, oy + 9); g.lineTo(ox + pw - 24, oy + 24); g.lineTo(ox + pw - 12, oy + 24); g.closePath(); g.fill();
  g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillText(RP.lang === 'en' ? 'N' : 'U', ox + pw - 18, oy + 32); g.textAlign = 'left';
  if (label) {
    g.font = 'bold 12px sans-serif'; const w = Math.min(pw - 44, g.measureText(label).width + 12);
    g.fillStyle = dark ? 'rgba(0,0,0,.6)' : 'rgba(255,255,255,.9)'; g.fillRect(ox + 6, oy + 6, w, 20);
    g.fillStyle = dark ? '#fff' : '#111'; g.fillText(label, ox + 12, oy + 16, w - 12);
  }
  g.restore();
  g.strokeStyle = '#9aa3b2'; g.lineWidth = 1; g.strokeRect(ox + 0.5, oy + 0.5, pw - 1, ph - 1);
}
function locDot(g, x, y) { g.fillStyle = '#d62828'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
function locRings(g, P, rings) { g.beginPath(); for (const r of rings) r.forEach((p, i) => i ? g.lineTo(P.X(p[0]), P.Y(p[1])) : g.moveTo(P.X(p[0]), P.Y(p[1]))); }
/* panel (c)/satelit: zoom agar area studi ±60 % lebar panel */
function locSiteZoom(L, pw, zmax) {
  const span = Math.max(L.w || 0, L.h || 0, 150), mPerPx0 = 2 * Math.PI * Geo.R_EARTH * Math.cos(L.lat * Math.PI / 180) / 256;
  return Math.max(3, Math.min(zmax || 18, Math.floor(Math.log2(mPerPx0 * pw * 0.6 / span))));
}
/* peta bertingkat tiga panel: (a) pulau, (b) provinsi, (c) lokasi */
async function locMultiImage() {
  const L = locInfo(); if (!L) return null;
  const A = await locAdmin(L);
  const W = 900, H = 320, gap = 12, pw = Math.floor((W - 2 * gap) / 3), c = document.createElement('canvas');
  c.width = W; c.height = H + 18;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  const zC = locSiteZoom(L, pw, 18);
  const zB = A.prov ? Math.min(locFitZoom(A.prov.bbox, pw, H, 0.92, 12), zC - 2) : Math.max(3, zC - 5);
  const zA = A.island ? Math.min(locFitZoom(A.island.bbox, pw, H, 0.92, 10), zB - 1) : Math.max(2, zB - 3);
  const ctr = bb => [(bb[2] + bb[3]) / 2, (bb[0] + bb[1]) / 2];
  const cA = A.island ? ctr(A.island.bbox) : [L.lon, L.lat], cB = A.prov ? ctr(A.prov.bbox) : [L.lon, L.lat];
  const en = RP.lang === 'en';
  let got = 0;
  // (a) pulau: provinsi diarsir merah
  let P = await locPanelTiles(g, 0, 0, pw, H, zA, cA[0], cA[1]); got += P.got;
  if (A.prov && A.prov.rings.length) { locRings(g, P, A.prov.rings); g.fillStyle = 'rgba(214,40,40,.28)'; g.fill('evenodd'); g.strokeStyle = '#d62828'; g.lineWidth = 1.5; g.stroke(); }
  locDot(g, P.X(L.lon), P.Y(L.lat));
  locPanelDeco(g, 0, 0, pw, H, zA, cA[1], '(a) ' + (A.island ? (en ? '' : 'Pulau ') + A.island.name + (en ? ' Island' : '') : (en ? 'Regional context' : 'Konteks regional')));
  // (b) provinsi: batas provinsi + kotak = cakupan panel (c)
  const ob = pw + gap;
  P = await locPanelTiles(g, ob, 0, pw, H, zB, cB[0], cB[1]); got += P.got;
  if (A.prov && A.prov.rings.length) { locRings(g, P, A.prov.rings); g.strokeStyle = '#d62828'; g.lineWidth = 2; g.setLineDash([6, 3]); g.stroke(); g.setLineDash([]); }
  { const k = Math.pow(2, zC - zB), bw = Math.max(pw / k, 12), bh = Math.max(H / k, 12); /* min. 12 px agar terlihat di sekeliling titik */ g.strokeStyle = '#d62828'; g.lineWidth = 2; g.strokeRect(P.X(L.lon) - bw / 2, P.Y(L.lat) - bh / 2, bw, bh); }
  locDot(g, P.X(L.lon), P.Y(L.lat));
  locPanelDeco(g, ob, 0, pw, H, zB, cB[1], '(b) ' + (A.prov && A.prov.name ? (en ? '' : 'Provinsi ') + A.prov.name : (en ? 'Province' : 'Provinsi')));
  // (c) lokasi
  const oc = 2 * (pw + gap);
  P = await locPanelTiles(g, oc, 0, pw, H, zC, L.lon, L.lat); got += P.got;
  if (L.sw) { g.strokeStyle = '#d62828'; g.lineWidth = 2.5; g.setLineDash([7, 4]); g.strokeRect(P.X(L.sw[0]), P.Y(L.ne[1]), P.X(L.ne[0]) - P.X(L.sw[0]), P.Y(L.sw[1]) - P.Y(L.ne[1])); g.setLineDash([]); }
  locDot(g, P.X(L.lon), P.Y(L.lat));
  locPanelDeco(g, oc, 0, pw, H, zC, L.lat, en ? '(c) Study area' : '(c) Area penelitian');
  g.font = '10.5px sans-serif'; g.fillStyle = '#444'; g.textBaseline = 'middle'; g.textAlign = 'right';
  g.fillText(en ? 'Tiles & boundaries © OpenStreetMap contributors' : 'Ubin & batas © kontributor OpenStreetMap', W - 2, H + 10); g.textAlign = 'left';
  if (!got) return null;
  try { return { url: c.toDataURL('image/png'), island: A.island ? A.island.name : '', prov: A.prov ? A.prov.name : '', provPoly: !!(A.prov && A.prov.rings.length) }; } catch (e) { return null; }
}
/* citra satelit area penelitian (Esri World Imagery) */
async function locSatImage() {
  const L = locInfo(); if (!L || typeof BASEMAPS === 'undefined') return null;
  const W = 900, H = 460, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const z = locSiteZoom(L, Math.min(W, H * 1.6), 19);
  const P = await locPanelTiles(g, 0, 0, W, H, z, L.lon, L.lat, BASEMAPS.sat.layers[0]);
  if (L.sw) { g.strokeStyle = '#ffd60a'; g.lineWidth = 3; g.setLineDash([9, 5]); g.strokeRect(P.X(L.sw[0]), P.Y(L.ne[1]), P.X(L.ne[0]) - P.X(L.sw[0]), P.Y(L.sw[1]) - P.Y(L.ne[1])); g.setLineDash([]); }
  locDot(g, P.X(L.lon), P.Y(L.lat));
  const en = RP.lang === 'en';
  const attr = en ? 'Imagery © Esri, Maxar, Earthstar Geographics' : 'Citra © Esri, Maxar, Earthstar Geographics';
  g.font = '11px sans-serif'; const aw = g.measureText(attr).width + 10;
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(W - aw - 4, H - 20, aw, 16); g.fillStyle = '#222'; g.textBaseline = 'middle'; g.fillText(attr, W - aw + 1, H - 12);
  locPanelDeco(g, 0, 0, W, H, z, L.lat, en ? 'Satellite imagery of the study area' : 'Citra satelit area penelitian');
  if (!P.got) return null;
  try { return { url: c.toDataURL('image/jpeg', 0.88), z }; } catch (e) { return null; }
}
/* gambar tambahan di bagian Lokasi penelitian */
function locExtraFigures() {
  let h = '';
  const M = RP.locMulti, I = RP.satImg, L = locInfo();
  if (M) h += rpFig(`<img src="${M.url}" alt="" style="width:100%">`, RL(
    `Peta lokasi bertingkat: (a) ${M.island ? 'Pulau ' + rpE(M.island) : 'konteks regional'}${M.prov && M.provPoly ? `, Provinsi ${rpE(M.prov)} diarsir merah` : ''}; (b) ${M.prov ? 'Provinsi ' + rpE(M.prov) + (M.provPoly ? ' (garis putus-putus = batas provinsi)' : '') : 'tingkat provinsi'}, kotak merah = cakupan panel (c); (c) area yang dianalisis${L && L.sw ? ' (garis putus-putus)' : ''}. Titik merah = titik pusat. Ubin dan batas administrasi © kontributor OpenStreetMap (Nominatim/Overpass API).`,
    `Multi-scale location map: (a) ${M.island ? rpE(M.island) + ' Island' : 'regional context'}${M.prov && M.provPoly ? `, with ${rpE(M.prov)} Province shaded red` : ''}; (b) ${M.prov ? rpE(M.prov) + ' Province' + (M.provPoly ? ' (dashed line = provincial boundary)' : '') : 'provincial level'}, red box = extent of panel (c); (c) analysed area${L && L.sw ? ' (dashed outline)' : ''}. Red dot = centre point. Tiles and administrative boundaries © OpenStreetMap contributors (Nominatim/Overpass API).`));
  if (I) h += rpFig(`<img src="${I.url}" alt="" style="width:100%">`, RL(
    `Citra satelit area penelitian${L && L.sw ? ' (garis putus-putus kuning = area yang dianalisis)' : ''}; titik merah = titik pusat. Citra © Esri, Maxar, Earthstar Geographics (World Imagery), diakses ${new Date().toLocaleDateString('id-ID')}; tanggal perekaman citra dapat berbeda antarlokasi.`,
    `Satellite imagery of the study area${L && L.sw ? ' (yellow dashed line = analysed area)' : ''}; red dot = centre point. Imagery © Esri, Maxar, Earthstar Geographics (World Imagery), accessed ${new Date().toLocaleDateString('en-GB')}; acquisition dates may vary by location.`));
  return h;
}
