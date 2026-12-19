/* =====================================================================
 * bagian 21: peta latar satelit + gambar garis sirkulasi tambahan
 *
 *  A. Pilihan peta latar (dipakai drawBasemap di app7_osm.js):
 *     - Peta jalan (OSM)     : tile.openstreetmap.org — © kontributor OpenStreetMap (ODbL)
 *     - Satelit              : Esri World Imagery — "Citra © Esri, Maxar, Earthstar Geographics"
 *     - Satelit + label      : World Imagery + lapisan rujukan Esri (jalan, nama tempat)
 *     Ubin Esri mengirim header CORS (Access-Control-Allow-Origin: *), jadi aman dengan
 *     COEP require-corp dan tidak membuat kanvas "tainted" saat ekspor PNG.
 *     Esri mengizinkan citra World Imagery dipakai untuk menelusuri (digitasi) jalan, termasuk
 *     untuk OpenStreetMap; atribusi wajib dicantumkan.
 *
 *  B. Alat "Gambar garis sirkulasi" (tombol G): garis as jalan tambahan (gang, jalan setapak,
 *     jalan lingkungan, dsb.) yang belum ada di data OSM/DXF.
 *     - polyline: klik titik demi titik, klik ganda / Enter = selesai, Backspace = hapus titik
 *       terakhir, Esc = batal.
 *     - snap ke ujung garis jalan (simpul) atau ke badan garis jalan. Bila menempel di badan
 *       garis, garis jalan itu DIBELAH di titik tersebut sehingga terbentuk simpul bersama.
 *       Ini penting untuk model "As jalan" (segmen tersambung hanya di simpul bersama;
 *       Turner 2007, depthmapX "road-centre line" segment map).
 *     - "Sambungkan di persilangan": garis baru yang memotong jalan lain diberi simpul
 *       bersama di titik potong (kedua garis dibelah). Layer jembatan/terowongan (level ≠ 0)
 *       tidak disambungkan.
 *     - hasil masuk layer "Tambahan – <jenis>" berperan Axial/As jalan, sehingga ikut
 *       analisis axial & segmen. Matikan layer = analisis tanpa garis tambahan.
 *     - satu goresan = satu langkah Undo (Ctrl+Z).
 *
 *  C. Pencatatan: kolom "Added Line" (1 = garis tambahan) di peta axial/segmen, ringkasan
 *     di laporan dan bagian Metode (jumlah & panjang per jenis, sumber citra).
 * ===================================================================== */

var ESRI_TILE = (svc) => (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/${svc}/MapServer/tile/${z}/${y}/${x}`;
var BASEMAPS = {
  osm: { label: 'Peta jalan (OSM)', attr: '© kontributor OpenStreetMap',
    layers: [{ key: 'osm', url: (z, x, y) => OSM_TILE(z, x, y), max: 19 }] },
  sat: { label: 'Satelit', attr: 'Citra © Esri, Maxar, Earthstar Geographics',
    layers: [{ key: 'esri-img', url: ESRI_TILE('World_Imagery'), max: 19 }] },
  satlabel: { label: 'Satelit + label', attr: 'Citra & label © Esri, Maxar, Earthstar Geographics',
    layers: [{ key: 'esri-img', url: ESRI_TILE('World_Imagery'), max: 19 },
      { key: 'esri-trans', url: ESRI_TILE('Reference/World_Transportation'), max: 19 },
      { key: 'esri-place', url: ESRI_TILE('Reference/World_Boundaries_and_Places'), max: 19 }] }
};
function basemapIsSat() { return basemapReady() && S.basemap.src !== 'osm' && !!BASEMAPS[S.basemap.src]; }
function setBasemapSrc(src) {
  if (!BASEMAPS[src]) src = 'osm';
  S.basemap.src = src;
  if (!S.geoRef) { toggleBasemap(true); return; }   // memberi pesan "hanya untuk denah bergeoreferensi"
  if (!S.basemap.on) S.basemap.on = true;
  // foto satelit gelap: naikkan kecerahan bawaan agar jalan terlihat
  if (src !== 'osm' && S.basemap.opacity < 0.8) { S.basemap.opacity = 0.9; const op = $('#basemapOp'); if (op) op.value = 0.9; }
  S.basemapErrShown = false;
  syncBasemapUI(); requestDraw();
  status(`Peta latar: ${BASEMAPS[src].label}.`);
}
/* ubin gagal dimuat (offline, diblokir jaringan kampus, dll.) → beri tahu sekali */
function basemapTileError(src) {
  if (!src || src.key === 'osm' || S.basemapErrShown) return;
  S.basemapErrShown = true;
  setTimeout(() => toast('Sebagian ubin citra satelit tidak bisa dimuat. Periksa koneksi internet; bila jaringan memblokir server.arcgisonline.com, pakai "Peta jalan (OSM)".', 'warn', 9000), 0);
}

/* ---------- jenis sirkulasi ---------- */
/* osm/width/eps (sejak 1.23.0): padanan kelas jalan OSM, lebar tipikal (perkiraan) dan simpangan gabung bawaan
   (± setengah lebar) — dipakai panel Periksa & rapikan dan ditampilkan di alat gambar / panel Terpilih */
var PATH_KINDS = {
  gang: { label: 'Gang', color: '#ff9f1c', osm: 'footway / path', width: '1,5–3', eps: 1, desc: 'lorong sempit antar-rumah, umumnya hanya pejalan kaki & motor' },
  setapak: { label: 'Jalan setapak', color: '#f15bb5', osm: 'footway / path', width: '1–2', eps: 1, desc: 'jalur pejalan kaki (taman, kampus, pematang)' },
  lingkungan: { label: 'Jalan lingkungan', color: '#00f5d4', osm: 'residential', width: '5–7', eps: 3, desc: 'jalan di permukiman, bisa dilalui mobil' },
  kendaraan: { label: 'Jalan kendaraan', color: '#fee440', osm: 'tertiary', width: '7–8', eps: 4, desc: 'jalan penghubung antar-kawasan (setara jalan lokal)' },
  lain: { label: 'Sirkulasi lain', color: '#00bbf9', desc: 'jenis lain (mis. koridor, jembatan penyeberangan); simpangan gabung memakai nilai umum' }
};
/* teks penjelasan kelas jalan (untuk title/tooltip & baris keterangan) */
function pathKindText(k) {
  const K = PATH_KINDS[k]; if (!K) return '';
  return tr(K.label) + (K.desc ? ': ' + tr(K.desc) : '') + (K.width ? '. ' + tr('Lebar tipikal') + ' ± ' + K.width + ' m' : '') + (K.osm ? ' (' + tr('setara OSM') + ' ' + K.osm + ')' : '') + '.';
}
function roadClassText(c) {
  const C = Geo.roadClass(c); if (!C) return '';
  return tr(C.label) + ' — OSM highway=' + C.osm.split(', ').join(' / ') + '. ' + tr('Lebar tipikal') + ' ± ' + C.width + ' m (' + tr('perkiraan') + ').';
}
var PATH = { kind: 'gang', cross: true };
var PATH_EPS = 1e-9;
function pathLayerName(kind) { return 'Tambahan – ' + PATH_KINDS[kind].label; }
/* catatan: BASEMAPS, PATH_KINDS, PATH memakai var (bukan const) karena modul lain (app4, app7)
   bisa memanggil fungsi di sini sebelum baris ini dijalankan saat aplikasi dimuat. */
function pathLayers(visibleOnly) { return S.layers.filter(L => L.added && (!visibleOnly || (L.visible && L.role === 'axial'))); }

/* ---------- snap ----------
   Prioritas: (1) simpul (ujung garis) jalan, (2) titik pada badan garis jalan.
   Hanya layer berperan Axial/As jalan yang terlihat — tidak menempel ke bangunan/sungai. */
function pathSnap(wx, wy) {
  const r = 10 / S.view.k;
  let best = null, bd = r;
  const D = S.draft && S.draft.kind === 'path' ? S.draft.pts : [];
  for (const p of D) { const d = Math.hypot(p[0] - wx, p[1] - wy); if (d < bd) { bd = d; best = { x: p[0], y: p[1], type: 'node' }; } }
  for (const L of S.layers) {
    if (!L.visible || L.role !== 'axial') continue;
    const s = L.segs;
    for (let k = 0; k < s.length; k += 2) {
      const d = Math.hypot(s[k] - wx, s[k + 1] - wy);
      if (d < bd) { bd = d; best = { x: s[k], y: s[k + 1], type: 'node' }; }
    }
  }
  if (best) return best;
  bd = r;
  for (const L of S.layers) {
    if (!L.visible || L.role !== 'axial') continue;
    const s = L.segs;
    for (let k = 0; k < s.length; k += 4) {
      const ax = s[k], ay = s[k + 1], dx = s[k + 2] - ax, dy = s[k + 3] - ay, l2 = dx * dx + dy * dy;
      if (l2 < PATH_EPS) continue;
      const t = ((wx - ax) * dx + (wy - ay) * dy) / l2;
      if (t <= 0 || t >= 1) continue;
      const px = ax + t * dx, py = ay + t * dy, d = Math.hypot(px - wx, py - wy);
      if (d < bd) { bd = d; best = { x: px, y: py, type: 'line' }; }
    }
  }
  return best;
}
function pathPoint() {
  const sn = mouse.snap;
  let p = sn ? [sn.x, sn.y] : [mouse.wx, mouse.wy];
  const D = S.draft;
  if (D && D.pts.length && mouse.shift && !sn) {
    const q = D.pts[D.pts.length - 1], dx = p[0] - q[0], dy = p[1] - q[1];
    const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), r = Math.hypot(dx, dy);
    p = [q[0] + r * Math.cos(a), q[1] + r * Math.sin(a)];
  }
  return p;
}
function pathClick() {
  const p = pathPoint();
  if (!S.draft || S.draft.kind !== 'path') S.draft = { kind: 'path', pts: [], snaps: [] };
  const D = S.draft;
  if (D.pts.length) {
    const q = D.pts[D.pts.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) * S.view.k < 2) return;
  }
  D.pts.push(p); D.snaps.push(mouse.snap ? mouse.snap.type : null);
  status(D.pts.length === 1 ? (mouse.snap ? 'Titik awal dipilih (menempel pada jalan). Klik titik berikutnya; klik ganda / Enter = selesai.' : 'Titik awal dipilih. Klik titik berikutnya; klik ganda / Enter = selesai.')
    : `${D.pts.length} titik · panjang ${fmt(pathLen(D.pts))}${S.units ? ' ' + S.units : ''}. Klik ganda / Enter = selesai · Backspace = hapus titik terakhir · Esc = batal.`);
  requestDraw();
}
function pathLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; }
function pathBackspace() {
  const D = S.draft; if (!D || D.kind !== 'path') return false;
  D.pts.pop(); D.snaps.pop();
  if (!D.pts.length) { S.draft = null; status('Gambar dibatalkan.'); }
  else status(`Titik terakhir dihapus (${D.pts.length} titik).`);
  requestDraw(); return true;
}
function pathCancel() { if (S.draft && S.draft.kind === 'path') { S.draft = null; status('Gambar garis sirkulasi dibatalkan.'); requestDraw(); return true; } return false; }

/* ---------- geometri: belah garis jalan & cari persilangan ---------- */
/* Belah ruas (a→b) di titik p yang terletak di atasnya: ruas diganti a→p dan p→b.
   Dicari di semua layer Axial terlihat; mengembalikan true bila ada yang dibelah. */
function pathSplitAt(px, py, touched, onlyData) {
  const tol = 1e-7 * Math.max(1, Math.abs(px), Math.abs(py));
  for (const L of S.layers) {
    if (!L.visible || L.role !== 'axial' || (onlyData && L.added)) continue;
    const s = L.segs;
    for (let k = 0; k < s.length; k += 4) {
      const ax = s[k], ay = s[k + 1], bx = s[k + 2], by = s[k + 3];
      if ((Math.abs(ax - px) <= tol && Math.abs(ay - py) <= tol) || (Math.abs(bx - px) <= tol && Math.abs(by - py) <= tol)) return false;   // sudah simpul
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      if (l2 < PATH_EPS) continue;
      const t = ((px - ax) * dx + (py - ay) * dy) / l2;
      if (t <= 0 || t >= 1) continue;
      const qx = ax + t * dx, qy = ay + t * dy;
      if (Math.hypot(qx - px, qy - py) > tol * 10 + 1e-9) continue;
      touched(L);
      s.splice(k, 4, ax, ay, px, py, px, py, bx, by);
      if (!L.added && PATH.splitLog) PATH.splitLog.push([px, py]);
      return true;
    }
  }
  return false;
}
/* titik potong sejati dua ruas (tidak di ujung): parameter t pada ruas 1 */
function pathCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den, u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  const e = 1e-9;
  if (t <= e || t >= 1 - e || u <= e || u >= 1 - e) return null;
  return t;
}

/* ---------- selesai menggambar: simpan ke layer ---------- */
function pathCommit() {
  const t0 = performance.now();
  const D = S.draft; S.draft = null;
  if (!D || D.pts.length < 2) { requestDraw(); if (D && D.pts.length) status('Garis sirkulasi butuh minimal dua titik.'); return; }
  const before = new Map();   // salinan layer sebelum diubah (untuk Undo)
  const touched = L => { if (!before.has(L.id)) before.set(L.id, L.segs.slice()); };
  const kind = PATH.kind, name = pathLayerName(kind);
  let L = S.layers.find(l => l.added === kind && l.name === name), created = null;
  if (!L) { L = addLayer(name, [], 'axial', PATH_KINDS[kind].color); L.added = kind; created = L.id; }
  else touched(L);
  if (!L.visible || L.role !== 'axial') { L.visible = true; L.role = 'axial'; }
  const bm = basemapReady() ? (S.basemap.src || 'osm') : 'none';
  L.addedSrc = Array.from(new Set([...(L.addedSrc || []), bm]));
  L.addedTime = new Date().toISOString();
  // 1) titik yang menempel di badan garis jalan → belah garis itu
  //    titik belah pada data asli dicatat (L.splitPts) agar bisa dikembalikan saat garis tambahan dimatikan
  PATH.splitLog = [];
  let splits = 0;
  D.pts.forEach((p, i) => { if (D.snaps[i] === 'line' && pathSplitAt(p[0], p[1], touched, null)) splits++; });
  // 2) persilangan dengan jalan lain (opsional) → titik sambung di kedua garis
  const pts = [D.pts[0]];
  let crosses = 0;
  for (let i = 1; i < D.pts.length; i++) {
    const a = D.pts[i - 1], b = D.pts[i];
    if (PATH.cross) {
      const hits = [];
      for (const M of S.layers) {
        if (!M.visible || M.role !== 'axial' || (typeof Geo.layerLevel === 'function' && Geo.layerLevel(M))) continue;
        const s = M.segs;   // goresan ini belum masuk layer, jadi tidak memotong dirinya sendiri
        for (let k = 0; k < s.length; k += 4) {
          const t = pathCross(a[0], a[1], b[0], b[1], s[k], s[k + 1], s[k + 2], s[k + 3]);
          if (t !== null) hits.push(t);
        }
      }
      hits.sort((x, y) => x - y);
      let lastT = -1;
      for (const t of hits) {
        if (t - lastT < 1e-9) continue; lastT = t;
        const x = a[0] + t * (b[0] - a[0]), y = a[1] + t * (b[1] - a[1]);
        if (pathSplitAt(x, y, touched, null)) { pts.push([x, y]); crosses++; }
      }
    }
    pts.push(b);
  }
  for (let i = 1; i < pts.length; i++) L.segs.push(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
  const splitPts0 = (L.splitPts || []).slice();
  L.splitPts = splitPts0.concat(PATH.splitLog); PATH.splitLog = null;
  S.undo.push({ type: 'path', created, before: Array.from(before, ([id, segs]) => ({ id, segs })), layerId: L.id, splitPts0 });
  geometryChanged('axial');
  refreshAll();
  const len = pathLen(D.pts);
  if (typeof ALOG !== 'undefined') ALOG.instant('path', performance.now() - t0, { kind, length: +len.toFixed(2), pieces: pts.length - 1, nodes: splits + crosses, basemap: bm });   // log aplikasi (app22_log.js)
  const free = [0, D.pts.length - 1].filter(i => !D.snaps[i]).length;
  let msg = tr(`${PATH_KINDS[kind].label} ditambahkan: ${fmt(len)}${S.units ? ' ' + S.units : ''}, ${pts.length - 1} ruas`);
  if (splits + crosses) msg += tr(`, ${splits + crosses} titik sambung baru`);
  status(msg + tr('. Ctrl+Z = batal.'));
  if (free) toast(free === 2 ? 'Kedua ujung garis tidak menempel pada jalan: garis ini terpisah dari jaringan. Bila memang tersambung di lapangan, gambar ulang dengan ujung di atas jalan (muncul tanda bulat/belah ketupat).' : 'Satu ujung garis tidak menempel pada jalan. Tidak masalah bila itu memang jalan buntu; bila tidak, perpanjang sampai menempel.', 'warn', 9000);
  pathSyncUI();
}
function pathUndo(u) {
  for (const b of u.before) { const L = S.layers.find(l => l.id === b.id); if (L) L.segs = b.segs; }
  if (u.roles) for (const [id, role] of u.roles) { const L = S.layers.find(l => l.id === id); if (L) L.role = role; }
  S.planSel.clear();
  { const L = S.layers.find(l => l.id === u.layerId); if (L && u.splitPts0) L.splitPts = u.splitPts0; }
  if (u.created != null) S.layers = S.layers.filter(l => l.id !== u.created);
  geometryChanged('axial');
  pathSyncUI();
}

/* ---------- titik belah pada data asli: dipasang hanya bila garis tambahan ikut dianalisis ----------
   Saat garis tambahan menempel di badan jalan, jalan itu dibelah (a→b menjadi a→p, p→b) supaya
   tersambung di simpul bersama. Bila garis tambahan dimatikan, belahan ini DIGABUNG kembali menjadi
   a→b sehingga hasil "tanpa garis tambahan" identik dengan data asli (jumlah segmen, choice, dst.). */
function pathHasVertex(L, x, y) {
  const s = L.segs, tol = 1e-7 * Math.max(1, Math.abs(x), Math.abs(y));
  for (let k = 0; k < s.length; k += 2) if (Math.abs(s[k] - x) <= tol && Math.abs(s[k + 1] - y) <= tol) return true;
  return false;
}
function pathUnsplit(px, py) {
  const tol = 1e-7 * Math.max(1, Math.abs(px), Math.abs(py)), at = (x, y) => Math.abs(x - px) <= tol && Math.abs(y - py) <= tol;
  const hits = [];
  for (const L of S.layers) {
    if (L.added || L.role !== 'axial') continue;
    const s = L.segs;
    for (let k = 0; k < s.length; k += 4) {
      if (at(s[k + 2], s[k + 3])) hits.push({ L, k, end: 1 });
      else if (at(s[k], s[k + 1])) hits.push({ L, k, end: 0 });
    }
  }
  // hanya simpul semu: tepat dua potongan pada layer yang sama, a→p lalu p→b, segaris
  if (hits.length !== 2 || hits[0].L !== hits[1].L) return false;
  const first = hits.find(h => h.end === 1), second = hits.find(h => h.end === 0);
  if (!first || !second) return false;
  const s = first.L.segs, ax = s[first.k], ay = s[first.k + 1], bx = s[second.k + 2], by = s[second.k + 3];
  const ux = px - ax, uy = py - ay, vx = bx - px, vy = by - py;
  const cr = Math.abs(ux * vy - uy * vx), lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
  if (!(lu > 0 && lv > 0) || cr > 1e-9 * lu * lv || ux * vx + uy * vy <= 0) return false;
  const k1 = Math.min(first.k, second.k), k2 = Math.max(first.k, second.k);
  s.splice(k2, 4);
  s.splice(k1, 4, ax, ay, bx, by);
  return true;
}
function pathRefreshSplits() {
  const vis = pathLayers(true);
  for (const L of pathLayers(false)) for (const [x, y] of (L.splitPts || [])) {
    const need = vis.some(V => pathHasVertex(V, x, y));
    if (need) pathSplitAt(x, y, () => {}, true);
    else pathUnsplit(x, y);
  }
}

/* ---------- gambar di kanvas ---------- */
function drawPathDraft(g, T) {
  if (S.tool !== 'drawPath') return;
  const D = S.draft && S.draft.kind === 'path' ? S.draft : null;
  const col = PATH_KINDS[PATH.kind].color;
  if (D && D.pts.length) {
    const m = pathPoint();
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(T.X(D.pts[0][0]), T.Y(D.pts[0][1]));
    for (const p of D.pts) g.lineTo(T.X(p[0]), T.Y(p[1]));
    g.lineTo(T.X(m[0]), T.Y(m[1]));
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = col; g.lineWidth = 2.5; g.setLineDash([7, 4]); g.stroke(); g.setLineDash([]);
    g.fillStyle = col;
    for (const p of D.pts) { g.beginPath(); g.arc(T.X(p[0]), T.Y(p[1]), 3, 0, 7); g.fill(); }
    const len = pathLen(D.pts.concat([m]));
    g.font = '600 11px ' + getComputedStyle(document.body).fontFamily;
    const txt = fmt(len) + (S.units ? ' ' + S.units : ''), w = g.measureText(txt).width;
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(T.X(m[0]) + 8, T.Y(m[1]) - 24, w + 8, 16);
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(txt, T.X(m[0]) + 12, T.Y(m[1]) - 16);
    g.restore();
  }
  const sn = mouse.snap;
  if (sn) {
    const X = T.X(sn.x), Y = T.Y(sn.y);
    g.save(); g.lineWidth = 2.5; g.strokeStyle = '#111'; g.fillStyle = '#ffd166';
    g.beginPath();
    if (sn.type === 'node') g.arc(X, Y, 6, 0, 7);
    else { g.moveTo(X, Y - 7); g.lineTo(X + 7, Y); g.lineTo(X, Y + 7); g.lineTo(X - 7, Y); g.closePath(); }
    g.fill(); g.stroke(); g.restore();
  }
}
/* garis tambahan & jalan di atas citra satelit: beri garis tepi gelap agar terbaca */
function drawPathHalo(g, T, L) {
  if (!(L.added || (basemapIsSat() && L.role === 'axial'))) return;
  g.save(); g.globalAlpha = 0.6; g.strokeStyle = '#000'; g.lineWidth = (L.added ? 2.6 : 1.6) + 2.5;
  strokeSegs(g, T, L.segs, true); g.restore();
}

/* ---------- ringkasan & panel ---------- */
function pathStats(visibleOnly) {
  const out = { n: 0, len: 0, kinds: {}, src: new Set() };
  for (const L of pathLayers(visibleOnly)) {
    let len = 0; const s = L.segs;
    for (let k = 0; k < s.length; k += 4) len += Math.hypot(s[k + 2] - s[k], s[k + 3] - s[k + 1]);
    const n = s.length / 4; if (!n) continue;
    const K = out.kinds[L.added] || (out.kinds[L.added] = { n: 0, len: 0 });
    K.n += n; K.len += len; out.n += n; out.len += len;
    (L.addedSrc || []).forEach(x => out.src.add(x));
  }
  return out;
}
function pathSyncUI() {
  const box = $('#pathInfo'); if (!box || !PATH) return;   // dipanggil refreshAll sebelum modul ini selesai dimuat

  const all = pathLayers(false), st = pathStats(false), on = all.some(L => L.visible && L.role === 'axial');
  const sel = $('#pathKind'); if (sel) sel.value = PATH.kind;
  const cr = $('#pathCross'); if (cr) cr.checked = PATH.cross;
  if (!st.n) { box.innerHTML = ''; box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<div>${tr('Garis tambahan')}: <b>${fmtInt(st.n)}</b> ${tr('ruas')}, ${fmt(st.len)}${S.units ? ' ' + S.units : ''}</div>`
    + `<div class="small">${Object.entries(st.kinds).map(([k, v]) => `<span style="color:${PATH_KINDS[k] ? PATH_KINDS[k].color : 'inherit'}">■</span> ${tr(PATH_KINDS[k] ? PATH_KINDS[k].label : k)} ${fmt(v.len)}${S.units ? ' ' + S.units : ''}`).join(' · ')}</div>`
    + `<label class="chk"><input type="checkbox" id="pathUse" ${on ? 'checked' : ''}> ${tr('Ikutkan garis tambahan dalam analisis')}</label>`;
}
function pathToggleUse(on) {
  for (const L of pathLayers(false)) { L.visible = on; if (on) L.role = 'axial'; }
  pathRefreshSplits();
  geometryChanged('axial');
  refreshAll(); pathSyncUI();
  status(on ? 'Garis sirkulasi tambahan ikut dianalisis.' : 'Garis sirkulasi tambahan disembunyikan dan tidak ikut dianalisis — jalankan ulang analisis untuk membandingkan.');
}

/* ---------- penanda di hasil analisis: kolom "Added Line" ----------
   1 = garis/segmen berasal dari layer garis tambahan, 0 = data asli (OSM/DXF).
   Dicocokkan secara geometris: titik tengah garis hasil terletak pada ruas layer tambahan. */
function pathTagModel(M, kindOfMap) {
  const segs = kindOfMap === 'axial' ? M.lines : M.segs;
  const src = pathLayers(true);
  if (!segs || !src.length || !M.attrs) return;
  const cell = 5, H = new Map(), key = (i, j) => i + ',' + j;
  const all = [];
  for (const L of src) for (let k = 0; k < L.segs.length; k += 4) all.push(L.segs.slice(k, k + 4));
  if (!all.length) return;
  all.forEach((s, id) => {
    const i0 = Math.floor(Math.min(s[0], s[2]) / cell), i1 = Math.floor(Math.max(s[0], s[2]) / cell);
    const j0 = Math.floor(Math.min(s[1], s[3]) / cell), j1 = Math.floor(Math.max(s[1], s[3]) / cell);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4000) { (H.get('big') || H.set('big', []).get('big')).push(id); return; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const kk = key(i, j); (H.get(kk) || H.set(kk, []).get(kk)).push(id); }
  });
  const N = segs.length / 4, out = new Float64Array(N);
  for (let n = 0; n < N; n++) {
    const mx = (segs[4 * n] + segs[4 * n + 2]) / 2, my = (segs[4 * n + 1] + segs[4 * n + 3]) / 2;
    const cand = (H.get(key(Math.floor(mx / cell), Math.floor(my / cell))) || []).concat(H.get('big') || []);
    for (const id of cand) {
      const s = all[id], dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? ((mx - s[0]) * dx + (my - s[1]) * dy) / l2 : 0;
      if (t < -1e-9 || t > 1 + 1e-9) continue;
      if (Math.hypot(s[0] + t * dx - mx, s[1] + t * dy - my) <= 1e-6 * Math.max(1, Math.abs(mx), Math.abs(my))) { out[n] = 1; break; }
    }
  }
  setAttr(M, 'Added Line', out);
}

/* ---------- teks laporan ---------- */
function pathReportText() {
  const st = pathStats(true);
  if (!st.n) return '';
  const u = S.units || 'm';
  const kinds = Object.entries(st.kinds).map(([k, v]) => [PATH_KINDS[k] ? PATH_KINDS[k].label : k, v]);
  const kindsEn = { 'Gang': 'alleys (gang)', 'Jalan setapak': 'footpaths', 'Jalan lingkungan': 'neighbourhood streets', 'Jalan kendaraan': 'vehicular roads', 'Sirkulasi lain': 'other circulation' };
  const sat = st.src.has('sat') || st.src.has('satlabel');
  const id = `Jaringan dilengkapi dengan ${rpInt(st.n)} ruas garis sirkulasi tambahan (total ${rpN(st.len, 1)} ${u}: ${kinds.map(([l, v]) => `${l.toLowerCase()} ${rpN(v.len, 1)} ${u}`).join(', ')}) yang didigitasi manual oleh peneliti${sat ? ' di atas citra satelit Esri World Imagery' : ''} untuk jalur yang belum tercatat di data sumber. Ujung garis tambahan disambungkan ke jaringan pada simpul bersama; analisis dapat diulang tanpa garis tambahan untuk melihat pengaruhnya. Di tabel atribut, kolom <i>Added Line</i> = 1 menandai garis/segmen tambahan.`;
  const en = `The network was completed with ${rpInt(st.n)} additional circulation line pieces (total ${rpN(st.len, 1)} ${u}: ${kinds.map(([l, v]) => `${kindsEn[l] || l} ${rpN(v.len, 1)} ${u}`).join(', ')}) digitised manually by the researcher${sat ? ' over Esri World Imagery satellite images' : ''} for routes missing from the source data. Added lines were joined to the network at shared nodes; the analysis can be repeated without them to assess their effect. In the attribute table, the column <i>Added Line</i> = 1 marks added lines/segments.`;
  return RL(id, en);
}
function pathReportRef() {
  const st = pathStats(true);
  if (!(st.src.has('sat') || st.src.has('satlabel'))) return null;
  return `Esri. (${new Date().getFullYear()}). <i>World Imagery</i> [${RL('Citra satelit', 'Satellite imagery')}; Esri, Maxar, Earthstar Geographics]. https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9`;
}

/* ---------- pasang antarmuka ---------- */
(function pathInit() {
  const sel = $('#pathKind');
  if (sel) {
    sel.innerHTML = Object.entries(PATH_KINDS).map(([k, v]) => `<option value="${k}" title="${escapeHtml(pathKindText(k))}">${v.label}${v.width ? ' (± ' + v.width + ' m)' : ''}</option>`).join('');
    sel.value = PATH.kind;
    // keterangan jenis garis: elemen dibuat lewat JS (bukan teks statis index.html) agar ikut digambar ulang saat ganti bahasa
    if (!$('#pathKindDesc')) { const d = document.createElement('p'); d.className = 'small muted'; d.id = 'pathKindDesc'; sel.closest('.btnrow').insertAdjacentElement('afterend', d); }
    const syncDesc = () => { const d = $('#pathKindDesc'); if (d) d.textContent = pathKindText(PATH.kind); };
    PATH.syncDesc = syncDesc;
    syncDesc();
    sel.addEventListener('change', e => { PATH.kind = e.target.value; syncDesc(); if (S.tool !== 'drawPath') setTool('drawPath'); requestDraw(); });
  }
  const cr = $('#pathCross'); if (cr) cr.addEventListener('change', e => { PATH.cross = e.target.checked; });
  const info = $('#pathInfo'); if (info) info.addEventListener('change', e => { if (e.target.id === 'pathUse') pathToggleUse(e.target.checked); });
  const bs = $('#basemapSrc');
  if (bs) {
    bs.innerHTML = Object.entries(BASEMAPS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    bs.addEventListener('change', e => setBasemapSrc(e.target.value));
  }
  if (!S.basemap.src) S.basemap.src = 'osm';
  pathSyncUI();
})();

/* =====================================================================
 * Panel "Terpilih" untuk garis di tab Denah (1.15.0):
 *  - Jenis / layer garis: pindahkan garis terpilih ke jenis sirkulasi lain
 *    (layer "Tambahan – …") atau ke layer lain yang sudah ada, tanpa menggambar ulang.
 *  - Peran layer: Dinding / Axial-As jalan / Abaikan (berlaku untuk SELURUH layer).
 *  - Pilih seluruh ruas: perluas pilihan sepanjang garis yang sama (melewati
 *    simpul yang hanya menyambung dua ruas di layer yang sama) sampai simpang/ujung.
 * Catatan analisis: jenis garis hanyalah label/kelompok layer. Analisis axial dan
 * segmen memperlakukan semua garis berperan Axial/As jalan secara sama (hanya
 * topologi dan geometri yang dihitung; Hillier & Hanson 1984, Turner 2007).
 * ===================================================================== */
function pathSelGroups() {
  const by = new Map();
  for (const key of S.planSel) {
    const [id, k] = key.split(':').map(Number);
    const L = S.layers.find(l => l.id === id); if (!L || k + 3 >= L.segs.length) continue;
    if (!by.has(L)) by.set(L, []); by.get(L).push(k);
  }
  return by;
}
function pathSelPanel() {
  const by = pathSelGroups(); if (!by.size) return '';
  let n = 0, len = 0;
  for (const [L, ks] of by) for (const k of ks) { n++; len += Math.hypot(L.segs[k + 2] - L.segs[k], L.segs[k + 3] - L.segs[k + 1]); }
  const one = by.size === 1 ? by.keys().next().value : null;
  const u = S.units ? ' ' + S.units : '';
  let h = n === 1 ? `<b>${tr('Garis')}</b> ${tr('di layer')} <em>${escapeHtml(one.name)}</em><br>${tr('Panjang')}: <b>${fmt(len)}</b>${u}`
    : `<b>${fmtInt(n)}</b> ${tr('ruas garis terpilih')}, ${tr('total')} <b>${fmt(len)}</b>${u}${one ? `<br>${tr('Layer')}: <em>${escapeHtml(one.name)}</em>` : `<br>${tr('dari')} ${by.size} ${tr('layer')}`}`;
  if (typeof scPanelHTML === 'function') h += scPanelHTML();   // garis ini saja / semua yang tersambung (app30)
  // pilihan jenis / layer tujuan
  const cur = one ? (one.added ? 'k:' + one.added : 'l:' + one.id) : '';
  let opt = `<optgroup label="${escapeHtml(tr('Jenis sirkulasi (garis tambahan)'))}">` + Object.entries(PATH_KINDS).map(([k, v]) => `<option value="k:${k}"${cur === 'k:' + k ? ' selected' : ''} title="${escapeHtml(pathKindText(k))}">${escapeHtml(tr(v.label))}${v.width ? ' (± ' + v.width + ' m)' : ''}</option>`).join('') + '</optgroup>';
  const others = S.layers.filter(L => !L.added);
  const clsLbl = L => { const c = Geo.layerClass(L), C = c && Geo.roadClass(c); return C ? ' — ' + tr(C.label) + ' (± ' + C.width + ' m)' : ''; };
  if (others.length) opt += `<optgroup label="${escapeHtml(tr('Layer data'))}">` + others.map(L => `<option value="l:${L.id}"${cur === 'l:' + L.id ? ' selected' : ''} title="${escapeHtml(roadClassText(Geo.layerClass(L)))}">${escapeHtml(L.name + clsLbl(L))}</option>`).join('') + '</optgroup>';
  if (!one) opt = `<option value="" selected>${escapeHtml(tr('(campuran)'))}</option>` + opt;
  h += `<div class="selform"><label for="selKind">${tr('Jenis / layer garis')}</label><select id="selKind">${opt}</select>`;
  if (one) h += `<label for="selRole">${tr('Peran layer')}</label><select id="selRole">${['wall', 'axial', 'ignore'].map(r => `<option value="${r}"${one.role === r ? ' selected' : ''}>${escapeHtml(tr(ROLE_LABEL[r]))}</option>`).join('')}</select>`;
  h += `<button type="button" class="btn sm" id="selChain">${tr('Pilih seluruh ruas garis ini')}</button></div>`;
  if (one) { const t = one.added ? pathKindText(one.added) : roadClassText(Geo.layerClass(one)); if (t) h += `<p class="small clsdesc">${escapeHtml(t)}</p>`; }
  h += `<small>${tr('Jenis garis hanya label untuk mengelompokkan dan mencatat. Analisis axial/segmen menghitung semua garis berperan Axial / As jalan dengan cara yang sama.')} ${one ? tr('Peran berlaku untuk seluruh layer.') : ''} ${tr('Delete = hapus, Ctrl+Z = batal.')}</small>`;
  return h;
}
/* pindahkan ruas terpilih ke layer lain ("k:<jenis>" = layer Tambahan – <jenis>, "l:<id>" = layer yang ada) */
function pathMoveSel(target) {
  const by = pathSelGroups(); if (!by.size || !target) return;
  let T = null, created = null;
  if (target.startsWith('k:')) {
    const kind = target.slice(2); if (!PATH_KINDS[kind]) return;
    T = S.layers.find(l => l.added === kind && l.name === pathLayerName(kind));
    if (!T) { T = addLayer(pathLayerName(kind), [], 'axial', PATH_KINDS[kind].color); T.added = kind; T.addedSrc = []; created = T.id; }
  } else T = S.layers.find(l => l.id === +target.slice(2));
  if (!T) return;
  const before = new Map(), roles = [];
  const snap = L => { if (!before.has(L.id)) before.set(L.id, L.segs.slice()); };
  if (created === null) snap(T);
  if (!T.visible) { roles.push([T.id, T.role]); T.visible = true; }
  const moved = [], newSel = [];
  for (const [L, ks] of by) {
    if (L === T) { ks.forEach(k => newSel.push(T.id + ':' + k)); continue; }
    snap(L);
    ks.sort((a, b) => b - a);
    for (const k of ks) { moved.push(L.segs.slice(k, k + 4)); L.segs.splice(k, 4); }
    // titik belah milik layer tambahan ikut pindah agar "Ikutkan garis tambahan" tetap benar
    if (L.added && T.added && L.splitPts && L.splitPts.length) T.splitPts = (T.splitPts || []).concat(L.splitPts.filter(([x, y]) => moved.some(s => (s[0] === x && s[1] === y) || (s[2] === x && s[3] === y))));
  }
  for (const s of moved) { newSel.push(T.id + ':' + T.segs.length); T.segs.push(...s); }
  if (!moved.length) { if (created !== null) S.layers = S.layers.filter(l => l.id !== created); return; }
  S.undo.push({ type: 'relayer', created, before: Array.from(before, ([id, segs]) => ({ id, segs })), roles });
  S.planSel = new Set(newSel);
  pathRefreshSplits();
  const rs = new Set([T.role, ...Array.from(by.keys(), L => L.role)]);
  if (rs.has('wall')) geometryChanged('wall');
  if (rs.has('axial')) geometryChanged('axial');
  refreshAll();
  status(`${fmtInt(moved.length)} ruas garis dipindah ke layer "${T.name}". Ctrl+Z = batal.`);
}
function pathSetRole(role) {
  const by = pathSelGroups(); if (by.size !== 1) return;
  const L = by.keys().next().value; if (L.role === role) return;
  if (typeof setLayerRole === 'function') { setLayerRole(L.id, role); return; }
  L.role = role; geometryChanged('all'); refreshAll();
}
/* perluas pilihan sepanjang ruas yang bersambung di layer yang sama sampai simpang (≥ 3 ruas) atau ujung */
function pathSelectChain() {
  const by = pathSelGroups(); if (!by.size) return;
  const key = (x, y) => Math.round(x * 1e6) + ',' + Math.round(y * 1e6);
  const deg = new Map(), at = new Map();   // derajat simpul dihitung dari semua layer berperan sama yang terlihat
  for (const L of S.layers) {
    if (!L.visible) continue;
    for (let k = 0; k < L.segs.length; k += 4) for (const e of [0, 2]) {
      const q = key(L.segs[k + e], L.segs[k + e + 1]);
      deg.set(q, (deg.get(q) || 0) + 1);
      if (!at.has(q)) at.set(q, []); at.get(q).push([L, k]);
    }
  }
  const sel = new Set(S.planSel), stack = [];
  for (const [L, ks] of by) ks.forEach(k => stack.push([L, k]));
  while (stack.length) {
    const [L, k] = stack.pop();
    for (const e of [0, 2]) {
      const q = key(L.segs[k + e], L.segs[k + e + 1]);
      if (deg.get(q) !== 2) continue;
      for (const [M, j] of at.get(q)) { const id = M.id + ':' + j; if (M === L && !sel.has(id)) { sel.add(id); stack.push([M, j]); } }
    }
  }
  const added = sel.size - S.planSel.size;
  S.planSel = sel; refreshSelection(); requestDraw();
  status(added ? `Pilihan diperluas: ${fmtInt(sel.size)} ruas garis.` : 'Tidak ada ruas sambungan lain (garis berhenti di simpang atau ujung).');
}
(function pathSelInit() {
  const box = $('#selInfo'); if (!box) return;
  box.addEventListener('change', e => {
    if (e.target.id === 'selKind') pathMoveSel(e.target.value);
    else if (e.target.id === 'selRole') pathSetRole(e.target.value);
  });
  box.addEventListener('click', e => { if (e.target.id === 'selChain') pathSelectChain(); });
})();
