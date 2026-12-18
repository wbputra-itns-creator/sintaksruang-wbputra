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
