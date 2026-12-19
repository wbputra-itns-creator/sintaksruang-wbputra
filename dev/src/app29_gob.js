/* =====================================================================
 * bagian 29 (1.25.0): bangunan Google Open Buildings
 *  - pilihan "Bangunan Google Open Buildings" di jendela Sisipkan peta OSM
 *  - unduh langsung dari browser: berkas FlatGeobuf per negara (salinan VIDA di Source Cooperative),
 *    hanya potongan di dalam kotak area yang diambil (HTTP Range + indeks R-tree di dalam berkas)
 *  - per petak ≤ 2 km seperti unduh bertahap OSM; petak yang sudah berhasil disimpan sementara (ulang = sisanya saja)
 *  - mode "OSM dilengkapi Google": bangunan Google hanya di tempat yang belum ada bangunan OSM (Geo.gobDropOverlap)
 * Data: Google Open Buildings v3 © Google, CC BY 4.0 (Sirko dkk., 2021);
 *       berkas FlatGeobuf © VIDA, ODbL v1.0 (https://source.coop/vida/google-microsoft-open-buildings).
 * Library: flatgeobuf 4.8.0 (BSD-3-Clause), disimpan di public/lib/ dan baru dimuat saat dibutuhkan.
 * Rumus/algoritma geometri ada di geom.js (Geo.gobPolys, Geo.osmBuildingRings, Geo.gobDropOverlap, Geo.gobToLayer).
 * ===================================================================== */
var GOB = {
  lib: 'lib/flatgeobuf-geojson.min.js',
  cache: new Map(),   // kunci = negara + bbox petak → poligon Google (semua confidence ≥ 0,65), dikosongkan setelah sisip berhasil
  par: 2,             // petak yang diunduh bersamaan
  ver: 'Google Open Buildings v3 (VIDA google-microsoft-open-buildings 2.0)'
};
/* kode negara ISO 3166 alfa-2 → alfa-3 untuk wilayah yang dicakup Google Open Buildings v3
   (Asia Selatan & Tenggara, Afrika, Amerika Latin & Karibia). Indonesia = IDN. */
const GOB_ISO3 = { id: 'IDN', my: 'MYS', sg: 'SGP', bn: 'BRN', tl: 'TLS', ph: 'PHL', th: 'THA', vn: 'VNM', kh: 'KHM', la: 'LAO', mm: 'MMR',
  in: 'IND', bd: 'BGD', lk: 'LKA', np: 'NPL', bt: 'BTN', pk: 'PAK', mv: 'MDV', pg: 'PNG',
  ng: 'NGA', ke: 'KEN', et: 'ETH', tz: 'TZA', ug: 'UGA', gh: 'GHA', za: 'ZAF', eg: 'EGY', ma: 'MAR', sn: 'SEN', rw: 'RWA', cm: 'CMR', cd: 'COD', mz: 'MOZ', ao: 'AGO', zm: 'ZMB', zw: 'ZWE', mw: 'MWI', mg: 'MDG', ci: 'CIV', ml: 'MLI', bf: 'BFA', ne: 'NER', td: 'TCD', sd: 'SDN', so: 'SOM', dz: 'DZA', tn: 'TUN', ly: 'LBY',
  br: 'BRA', mx: 'MEX', co: 'COL', pe: 'PER', ar: 'ARG', cl: 'CHL', ec: 'ECU', bo: 'BOL', ve: 'VEN', py: 'PRY', uy: 'URY', gt: 'GTM', hn: 'HND', ni: 'NIC', sv: 'SLV', cr: 'CRI', pa: 'PAN', cu: 'CUB', do: 'DOM', ht: 'HTI', jm: 'JAM' };
/* Indonesia (kasar): dipakai bila pencarian negara lewat Nominatim gagal */
const GOB_IDN_BOX = [-11.2, 94.7, 6.3, 141.1];

function gobOn() { const c = $('#osmCats input[value="gob"]'); return !!(c && c.checked); }
function gobConf() { const v = parseFloat(($('#gobConf') || {}).value); return isFinite(v) ? v : Geo.GOB.confMin; }
function gobMode() { return (($('#gobMode') || {}).value) || 'fill'; }
/* layer Google sudah ada di denah? (dipakai atribusi peta, laporan, ekspor) */
function gobPresent() { return S.layers.some(l => l.name === Geo.GOB.layer || l.name.startsWith(Geo.GOB.layer + '_')); }
/* teks atribusi singkat untuk pojok peta / ekspor */
function gobAttr() { return Geo.GOB.attr; }

/* muat library FlatGeobuf sekali saja (berkas lokal, bukan CDN) */
let gobLibP = null;
function gobLoadLib() {
  if (window.flatgeobuf && window.flatgeobuf.deserialize) return Promise.resolve(window.flatgeobuf);
  if (!gobLibP) gobLibP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = GOB.lib; s.async = true;
    s.onload = () => window.flatgeobuf && window.flatgeobuf.deserialize ? res(window.flatgeobuf) : rej(new Error('library FlatGeobuf tidak lengkap'));
    s.onerror = () => { gobLibP = null; rej(new Error('library FlatGeobuf (lib/flatgeobuf-geojson.min.js) tidak bisa dimuat')); };
    document.head.appendChild(s);
  });
  return gobLibP;
}
/* negara (ISO alfa-3) di titik pusat area: Nominatim reverse (zoom 3 = tingkat negara), cadangan kotak Indonesia */
async function gobCountry(lon, lat) {
  try {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 12000);
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=3&lat=${lat}&lon=${lon}`, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    clearTimeout(tm);
    if (r.ok) { const js = await r.json(), cc = js && js.address && String(js.address.country_code || '').toLowerCase(); if (cc) return GOB_ISO3[cc] || null; }
  } catch (e) { /* lanjut ke cadangan */ }
  const b = GOB_IDN_BOX;
  return lat >= b[0] && lat <= b[2] && lon >= b[1] && lon <= b[3] ? 'IDN' : null;
}
/* unduh bangunan Google untuk bbox [s, w, n, e]; prog(p, teks) dengan p 0..1.
   Hasil: { polys (semua confidence ≥ 0,65, belum disaring), iso, tiles, tileM, cached, bytes } */
async function gobDownload(bb, prog, iso) {
  const fgb = await gobLoadLib();
  const url = Geo.GOB.url(iso);
  const nT = osmTileN(bboxSizeM(bb)[0]), parts = Geo.splitBBox(bb, nT);
  const keyOf = p => iso + '|' + p.map(v => (+v).toFixed(7)).join(',');
  { const keep = new Set(parts.map(keyOf)); for (const k of [...GOB.cache.keys()]) if (!keep.has(k)) GOB.cache.delete(k); }
  const ctl = new AbortController();
  Pool.cur = () => ctl.abort();
  const lists = new Array(parts.length);
  let k = 0, done = 0, cached = 0, nFeat = 0, err = null;
  const tick = () => prog(done / parts.length, tr(`Bangunan Google: petak ${done}/${parts.length} selesai`) + ' · ' + tr(`${fmtInt(nFeat)} bangunan`));
  const worker = async () => {
    while (!err && k < parts.length) {
      const i = k++, p = parts[i], key = keyOf(p);
      if (GOB.cache.has(key)) { lists[i] = GOB.cache.get(key); cached++; done++; nFeat += lists[i].length; tick(); continue; }
      const feats = [];
      try {
        const rect = { minX: p[1], minY: p[0], maxX: p[3], maxY: p[2] };
        let batch = [];
        for await (const f of fgb.deserialize(url, { rect, signal: ctl.signal })) {
          if (Pool.cancelled) throw new Error('dibatalkan');
          batch.push(f);
          if (batch.length >= 2000) { feats.push(...Geo.gobPolys(batch, Geo.GOB.confMin)); nFeat += batch.length; batch = []; tick(); }
        }
        feats.push(...Geo.gobPolys(batch, Geo.GOB.confMin)); nFeat += batch.length;
      } catch (e) {
        if (!err) err = e;
        ctl.abort();
        return;
      }
      lists[i] = feats; GOB.cache.set(key, feats); done++; tick();
    }
  };
  tick();
  try { await Promise.all(Array.from({ length: Math.min(GOB.par, parts.length) }, worker)); }
  finally { Pool.cur = null; }
  if (err) {
    if (Pool.cancelled || err.name === 'AbortError' || /dibatalkan/.test(err.message)) throw new Error('dibatalkan');
    const m = String(err.message || err);
    const e = new Error(/404|not found/i.test(m) ? tr(`Data Google Open Buildings untuk negara ${iso} tidak ditemukan di Source Cooperative.`)
      : tr('Unduh bangunan Google gagal') + ` (${m}). ` + tr(`${done} dari ${parts.length} petak sudah tersimpan sementara: klik "Sisipkan ke denah" lagi untuk melanjutkan (jangan muat ulang halaman).`));
    e.gob = true; throw e;
  }
  // gabung semua petak; bangunan yang melintasi tepi petak terambil oleh beberapa petak → disimpan sekali (id fitur)
  const seen = new Set(), polys = [];
  for (const L of lists) for (const g of L) { if (seen.has(g.id)) continue; seen.add(g.id); polys.push(g); }
  return { polys, iso, tiles: parts.length, tileM: bboxSizeM(bb)[0] / nT, cached };
}
/* langkah Google di dalam osmInsert (app7): unduh, saring confidence, buang yang tumpang tindih dengan OSM (bila dipilih),
   lalu jadikan layer GOOGLE_BANGUNAN. Mengubah res (layer & jumlah) dan mengembalikan catatan untuk log/laporan. */
async function gobAddToResult(res, bb, origin, osmElements, prog, wantFill) {
  prog(0, tr('Mencari negara area ini…'));
  const iso = await gobCountry((bb[1] + bb[3]) / 2, (bb[0] + bb[2]) / 2);
  if (!iso) throw new Error(tr('Area ini di luar cakupan Google Open Buildings v3 (Asia Selatan & Tenggara, Afrika, Amerika Latin & Karibia), atau negaranya tidak dikenali.'));
  const dl = await gobDownload(bb, prog, iso);
  const minC = gobConf();
  const byConf = dl.polys.filter(g => g.conf == null || g.conf >= minC - 1e-12);
  let kept = byConf, dropped = 0;
  const fill = wantFill && gobMode() === 'fill';
  if (fill) { const r = Geo.gobDropOverlap(byConf, Geo.osmBuildingRings(osmElements)); kept = r.kept; dropped = r.dropped; }
  const L = Geo.gobToLayer(kept, origin, bb);
  if (L.segs.length) res.layers.set(L.name, L);
  if (kept.length) res.counts.gob = kept.length;
  GOB.cache.clear();
  return { n: kept.length, inArea: dl.polys.length, lowConf: dl.polys.length - byConf.length, dropped, minConf: minC, mode: fill ? 'fill' : 'all',
    iso, tiles: dl.tiles, src: Geo.GOB.url(iso), ver: GOB.ver };
}
/* kalimat sumber data untuk laporan/ekspor (bahasa laporan lewat RL bila ada) */
function gobSourceText(g, en) {
  if (!g) return '';
  const nf = v => fmtInt(v), c = (+g.minConf).toFixed(2);
  return en
    ? `Building footprints from Google Open Buildings v3 (Sirko et al., 2021; © Google, CC BY 4.0), read from the VIDA FlatGeobuf copy on Source Cooperative (ODbL): ${nf(g.n)} buildings with confidence ≥ ${c}` + (g.mode === 'fill' ? `, placed only where no OSM building exists (${nf(g.dropped)} overlapping Google buildings removed: centroid of one inside the other)` : '') + `; country file ${g.iso}.`
    : `Jejak bangunan dari Google Open Buildings v3 (Sirko dkk., 2021; © Google, CC BY 4.0), dibaca dari salinan FlatGeobuf VIDA di Source Cooperative (ODbL): ${nf(g.n)} bangunan dengan confidence ≥ ${c.replace('.', ',')}` + (g.mode === 'fill' ? `, hanya di tempat yang belum ada bangunan OSM (${nf(g.dropped)} bangunan Google yang tumpang tindih dibuang: titik berat salah satu berada di dalam yang lain)` : '') + `; berkas negara ${g.iso}.`;
}
/* tampilkan/sembunyikan pilihan Google di jendela OSM */
function gobSyncUI() {
  const box = $('#gobOpts'); if (!box) return;
  box.hidden = !gobOn();
  const osmB = $('#osmCats input[value="building"]'), row = $('#gobModeRow');
  if (row) row.hidden = !(osmB && osmB.checked);
}
function gobInit() {
  const c = $('#osmCats input[value="gob"]');
  if (!c) return;
  $$('#osmCats input').forEach(x => x.addEventListener('change', gobSyncUI));
  gobSyncUI();
}
gobInit();
