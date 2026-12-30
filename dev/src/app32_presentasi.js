/* =====================================================================
 * app32_presentasi.js — MODE PRESENTASI 3D (sejak 1.27.0)
 * Menampilkan hasil analisis sebagai potongan berlapis (exploded axonometric):
 *   1 topografi/alas · 2 bangunan/dinding · 3 peta VGA · 4 peta axial/segmen · 5 ruang hijau & pohon
 * Mode ini TIDAK menghitung ulang apa pun. Nilai diambil dari S.vga / S.axial / S.seg, dan warnanya memakai
 * makeColorizer() yang sama dengan peta 2D, sehingga gambar 3D dan 2D selalu sama nilainya.
 *
 * Data dari internet (hanya bila denah punya posisi geografis dan pilihan "Ambil data pelengkap" aktif):
 *   - nama jalan, pohon, tempat aktivitas, tinggi bangunan: OpenStreetMap lewat Overpass (ODbL);
 *   - elevasi: Terrain Tiles (Mapzen/AWS Open Data), ubin PNG "Terrarium".
 * Denah pengguna tidak dikirim; server hanya menerima kotak lokasi, sama seperti peta latar.
 *
 * Gambar 3D memakai three.js (lisensi MIT) dari public/lib/three-presentasi.min.js, dimuat saat mode dibuka.
 * Satuan ruang 3D: setengah ukuran potongan = 600, apa pun ukuran aslinya (P3.k = pengali meter → ruang 3D).
 * ===================================================================== */
const P3L = (id, en) => (LANG === 'en' ? en : id);
const P3_U = 600, P3_LAYERS = ['base', 'wall', 'vga', 'line', 'green'];
var P3 = { T: null, open: false, G: {}, info: {}, dirty: true, note: '', fetching: null, k: 1 };   // var: diperiksa modul lain lewat typeof

/* ---------- pengaturan (disimpan di proyek: S.p3) ---------- */
function p3Defaults() {
  const bb = planBBox(), geo = !!S.geoRef, w = bb ? Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) : 100;
  return {
    shape: geo ? 'circle' : 'square', size: geo ? Math.min(1200, Math.max(50, Math.round(w))) : +(w * 1.06).toPrecision(4),
    cx: bb ? (bb.x0 + bb.x1) / 2 : 0, cy: bb ? (bb.y0 + bb.y1) / 2 : 0, title: '', desc: '',
    gap: 150, ex: 1.5, bh: geo ? 6 : 3, solid: geo, on: { base: true, wall: true, vga: true, line: true, green: true },
    vga: '', line: '', names: true, frame: true, dark: false, net: true, trim: false
  };
}
/* S.p3 selalu objek yang SAMA (dilengkapi di tempat): penangan tombol dan unduhan menyimpan rujukannya */
function p3Cfg() {
  if (!S.p3 || typeof S.p3 !== 'object') S.p3 = {};
  const c = S.p3; if (P3.cfg === c) return c;
  const d = p3Defaults(); for (const k of Object.keys(d)) if (c[k] === undefined) c[k] = d[k];
  for (const k of P3_LAYERS) if (c.on[k] === undefined) c.on[k] = true;
  return P3.cfg = c;
}
/* baca S.p3 dari berkas proyek: hanya kolom yang dikenal, dengan tipe yang benar */
function p3FromProject(o) {
  if (!o || typeof o !== 'object') return null;
  const d = p3Defaults(), r = {};
  for (const k of Object.keys(d)) if (k !== 'on' && typeof o[k] === typeof d[k] && (typeof o[k] !== 'number' || isFinite(o[k]))) r[k] = o[k];
  if (!(r.size > 0)) delete r.size;
  if (r.shape !== 'circle' && r.shape !== 'square') delete r.shape;
  r.on = {}; for (const k of P3_LAYERS) if (o.on && typeof o.on[k] === 'boolean') r.on[k] = o.on[k];
  const t = o.terr;
  if (t && typeof t.key === 'string' && t.N > 1 && t.N <= 200 && Array.isArray(t.box) && t.box.length === 4 && t.box.every(isFinite) && Array.isArray(t.Z) && t.Z.length === t.N * t.N && t.Z.every(isFinite)) r.terr = { key: t.key, N: t.N, box: t.box, Z: t.Z };
  return r;
}
function p3CtxFromProject(o) {
  if (!o || typeof o !== 'object') return null;
  const nums = a => (Array.isArray(a) ? a.filter(v => typeof v === 'number' && isFinite(v)) : []), whole = (a, n) => { a = nums(a); return a.length % n ? [] : a; };
  return { roads: (Array.isArray(o.roads) ? o.roads : []).filter(r => Array.isArray(r) && typeof r[0] === 'string').map(r => [r[0].slice(0, 80), whole(r[1], 2)]),
    trees: whole(o.trees, 2), pois: whole(o.pois, 2), h: whole(o.h, 3), areas: (Array.isArray(o.areas) ? o.areas : []).filter(a => Array.isArray(a) && a.length === 4 && a.every(isFinite)) };
}
const p3Cut = c => ({ cx: c.cx, cy: c.cy, R: c.size / 2, shape: c.shape });
const p3Meter = () => S.units === 'meter' || !!S.geoRef;
const p3Unit = () => (p3Meter() ? 'm' : S.units || P3L('satuan', 'units'));

/* pilihan atribut: nama = "peta|atribut" */
function p3Attrs(kind) {
  const out = [];
  for (const m of kind === 'vga' ? ['vga'] : ['seg', 'axial']) { const M = S[m]; if (M && M.attrNames.length && (m !== 'vga' || M.cellGrid)) for (const a of M.attrNames) out.push([m + '|' + a, a, m]); }
  return out;
}
function p3Pick(kind) {
  const c = p3Cfg(), A = p3Attrs(kind); if (!A.length) return null;
  let e = A.find(a => a[0] === c[kind]);
  if (!e) {   // bawaan: atribut yang sedang tampil di peta 2D
    const m = kind === 'line' && A.some(a => a[2] === S.active) ? S.active : A[0][2];
    e = A.find(a => a[2] === m && a[1] === S.disp[m].attr) || A.find(a => a[2] === m) || A[0]; c[kind] = e[0];
  }
  const M = S[e[2]], d = Object.assign({}, S.disp[e[2]]); let trim = false;
  if (d.attr !== e[1]) Object.assign(d, { attr: e[1], auto: true });   // rentang manual hanya berlaku untuk atribut asalnya
  if (c.trim && d.auto && (d.mode === 'continuous' || d.mode === 'equal')) {   // pilihan "Abaikan nilai ekstrem": rentang = persentil 1–99
    const v = Array.from(M.attrs.get(e[1])).filter(isFinite).sort((a, b) => a - b), q = p => v[Math.round(p * (v.length - 1))];
    if (v.length > 20 && q(0.99) > q(0.01)) { Object.assign(d, { auto: false, min: q(0.01), max: q(0.99) }); trim = true; }
  }
  return { map: e[2], attr: e[1], M, vals: M.attrs.get(e[1]), col: makeColorizer(M, d), stale: !!M.stale, trim };
}
function p3IsGreen(L) { return /^OSM_TAMAN/.test(L.name); }
function p3IsWater(L) { return /^OSM_AIR/.test(L.name); }

/* ---------- buka / tutup ---------- */
async function p3Open() {
  if (!S.layers.length) { toast(P3L('Buka denah atau contoh dulu, lalu jalankan analisis, sebelum memakai Presentasi 3D.', 'Open a plan or sample and run an analysis before using the 3D presentation.'), 'warn', 7000); return; }
  if (S.busy) { toast(P3L('Tunggu proses yang sedang berjalan selesai dulu.', 'Wait for the running process to finish first.'), 'warn'); return; }
  P3.back = document.activeElement;
  $('#p3Modal').hidden = false; P3.open = true; P3.note = '';
  p3Render();
  try {
    if (!P3.T) P3.T = await import(new URL('lib/three-presentasi.min.js', document.baseURI).href);
    if (!P3.open) return;
    if (!P3.rn) p3Init3D();
  } catch (e) {
    console.warn('presentasi 3D', e); p3Close();
    toast(P3.T ? P3L('Browser ini tidak bisa menampilkan 3D (WebGL tidak aktif). Coba Chrome atau Edge terbaru, atau aktifkan akselerasi perangkat keras.', 'This browser cannot show 3D (WebGL is off). Try a recent Chrome or Edge, or turn on hardware acceleration.')
      : P3L('Pustaka 3D gagal dimuat (lib/three-presentasi.min.js). Periksa koneksi internet lalu coba lagi.', 'The 3D library failed to load (lib/three-presentasi.min.js). Check your connection and try again.'), 'err', 10000);
    return;
  }
  p3Size(); p3Build(); p3View('iso'); p3Loop(); $('#p3Stage').focus();
  p3Fetch();
}
function p3Close() {
  P3.open = false; P3.token = null; P3.fetching = null; P3.rot = false;
  if (P3.abort) { P3.abort.abort(); P3.abort = null; }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('#p3Modal').hidden = true; cancelAnimationFrame(P3.raf);
  if (P3.G) p3Clear();
  if (P3.back && P3.back.focus) P3.back.focus();
}

/* ---------- panel pengaturan ---------- */
function p3Render() {
  const c = p3Cfg(), esc = escapeHtml, geo = !!S.geoRef;
  const has = { base: true, wall: S.layers.some(l => l.visible && l.role === 'wall'), vga: p3Attrs('vga').length > 0, line: p3Attrs('line').length > 0, green: S.layers.some(p3IsGreen) || !!(S.osmX && S.osmX.trees.length) };
  P3.has = has;
  const pv = has.vga && p3Pick('vga'), pl = has.line && p3Pick('line');
  const sel = kind => `<select id="p3A_${kind}" aria-label="${P3L('Atribut', 'Attribute')}">` + p3Attrs(kind).map(a => `<option value="${esc(a[0])}"${a[0] === c[kind] ? ' selected' : ''}>${kind === 'line' ? (a[2] === 'seg' ? P3L('Segmen', 'Segment') : 'Axial') + ': ' : ''}${esc(a[1])}</option>`).join('') + '</select>';
  const nm = { base: geo ? P3L('Topografi', 'Terrain') : P3L('Alas', 'Base'), wall: c.solid ? P3L('Bangunan', 'Buildings') : P3L('Dinding', 'Walls'), vga: P3L('Peta VGA', 'VGA map'), line: P3L('Peta axial / segmen', 'Axial / segment map'), green: P3L('Ruang hijau & pohon', 'Greenery & trees') };
  const why = { wall: P3L('belum ada layer berperan Dinding', 'no layer with the Wall role'), vga: P3L('jalankan VGA dulu', 'run VGA first'), line: P3L('jalankan analisis axial atau segmen dulu', 'run axial or segment analysis first'), green: P3L('belum ada data ruang hijau', 'no greenery data yet') };
  const row = k => `<label class="p3row${has[k] ? '' : ' off'}"><input type="checkbox" id="p3L_${k}"${has[k] && c.on[k] ? ' checked' : ''}${has[k] ? '' : ' disabled'}> <b>${nm[k]}</b>${has[k] ? '' : ` <small>${why[k]}</small>`}</label>` + (k === 'vga' && has.vga || k === 'line' && has.line ? sel(k) : '');
  const stale = [pv, pl].filter(p => p && p.stale).length ? `<p class="tip warnbox">${P3L('Garis sudah berubah sejak analisis terakhir. Jalankan ulang analisis sebelum gambar dipakai.', 'Lines changed since the last analysis. Run the analysis again before using the picture.')}</p>` : '';
  $('#p3Panel').innerHTML = `
  <div class="p3head"><b>${P3L('Presentasi 3D', '3D presentation')}</b><button class="btn xs" id="p3Hide" type="button" title="${P3L('Sembunyikan panel (H)', 'Hide the panel (H)')}">${P3L('Sembunyikan', 'Hide')}</button><button class="btn xs" id="p3X" type="button">${P3L('Tutup', 'Close')}</button></div>
  ${stale}
  <label class="p3f">${P3L('Judul', 'Title')}<input id="p3Title" type="text" maxlength="80" value="${esc(c.title)}" placeholder="${esc(p3AutoTitle())}"></label>
  <label class="p3f">${P3L('Keterangan', 'Description')}<textarea id="p3Desc" rows="2" maxlength="240" placeholder="${esc(p3AutoDesc())}">${esc(c.desc)}</textarea></label>
  <h4>${P3L('Potongan', 'Cut')}</h4>
  <canvas id="p3Mini" width="520" height="300" title="${P3L('Klik untuk memindahkan pusat potongan', 'Click to move the centre of the cut')}"></canvas>
  <div class="p3two"><label class="p3f">${P3L('Bentuk', 'Shape')}<select id="p3Shape"><option value="circle"${c.shape === 'circle' ? ' selected' : ''}>${P3L('Lingkaran', 'Circle')}</option><option value="square"${c.shape === 'square' ? ' selected' : ''}>${P3L('Kotak', 'Square')}</option></select></label>
  <label class="p3f">${P3L('Ukuran', 'Size')} (${p3Unit()})<input id="p3Size" type="text" inputmode="decimal" value="${fmtDec(c.size)}"></label></div>
  <h4>${P3L('Lapisan', 'Layers')}</h4>
  ${P3_LAYERS.slice().reverse().map(row).join('')}
  <p class="tip small">${P3L('Warna dan rentang nilai mengikuti pengaturan peta 2D.', 'Colours and value range follow the 2D map settings.')}</p>
  <label class="p3row"><input type="checkbox" id="p3Trim"${c.trim ? ' checked' : ''}> ${P3L('Abaikan nilai ekstrem (warna dari persentil 1–99)', 'Ignore extreme values (colours from percentiles 1–99)')}</label>
  <label class="p3row"><input type="checkbox" id="p3Names"${c.names ? ' checked' : ''}> ${P3L('Nama jalan', 'Street names')}</label>
  <label class="p3row"><input type="checkbox" id="p3Frame"${c.frame ? ' checked' : ''}> ${P3L('Bingkai kotak', 'Box frame')}</label>
  <label class="p3row"><input type="checkbox" id="p3Dark"${c.dark ? ' checked' : ''}> ${P3L('Latar gelap', 'Dark background')}</label>
  <label class="p3row"><input type="checkbox" id="p3Solid"${c.solid ? ' checked' : ''}> ${P3L('Bangunan sebagai massa pejal', 'Buildings as solid masses')}</label>
  <label class="p3f">${P3L('Jarak lapisan', 'Layer spacing')}<input id="p3Gap" type="range" min="0" max="300" value="${c.gap}"></label>
  <div class="p3two"><label class="p3f">${c.solid ? P3L('Tinggi bila tidak ada data', 'Height when unknown') : P3L('Tinggi dinding', 'Wall height')} (${p3Unit()})<input id="p3Bh" type="text" inputmode="decimal" value="${fmtDec(c.bh)}"></label>
  ${geo ? `<label class="p3f">${P3L('Elevasi dilebihkan', 'Elevation exaggeration')} (×)<input id="p3Ex" type="text" inputmode="decimal" value="${fmtDec(c.ex)}"></label>` : ''}</div>
  <h4>${P3L('Sudut pandang', 'View')}</h4>
  <div class="btnrow"><button class="btn sm" id="p3Iso" type="button">${P3L('Miring', 'Oblique')}</button><button class="btn sm" id="p3Top" type="button">${P3L('Dari atas', 'From above')}</button><button class="btn sm${P3.rot ? ' on' : ''}" id="p3Rot" type="button" aria-pressed="${!!P3.rot}">${P3L('Putar otomatis', 'Auto-rotate')}</button></div>
  ${geo ? `<h4>${P3L('Data pelengkap', 'Extra data')}</h4><label class="p3row"><input type="checkbox" id="p3Net"${c.net ? ' checked' : ''}> ${P3L('Ambil dari internet: elevasi, nama jalan, pohon, tempat aktivitas', 'Get from the internet: elevation, street names, trees, places')}</label><p class="tip small" id="p3Note" role="status"></p>`
    : `<p class="tip small">${P3L('Topografi dan nama jalan hanya tersedia untuk denah yang punya posisi geografis (dari Sisipkan peta OSM atau GeoJSON).', 'Terrain and street names need a plan with a geographic position (from Insert OSM map or GeoJSON).')}</p>`}
  <h4>${P3L('Simpan', 'Save')}</h4>
  <div class="btnrow"><button class="btn sm primary" id="p3Png" type="button">${P3L('Gambar PNG', 'PNG picture')}</button><select id="p3Res" aria-label="${P3L('Ukuran gambar', 'Picture size')}"><option value="1920">1920 × 1080</option><option value="3840" selected>3840 × 2160</option></select></div>
  <div class="btnrow"><button class="btn sm" id="p3Full" type="button">${P3L('Layar penuh', 'Full screen')}</button></div>`;
  $('#p3Show').textContent = P3L('Tampilkan panel', 'Show panel');
  $('#p3Stage').setAttribute('aria-label', P3L('Model 3D: seret untuk memutar, gulir untuk memperbesar', '3D model: drag to rotate, scroll to zoom'));
  p3Bind(); p3NoteShow(); p3Mini(); P3.dirty = true;
}
function p3Bind() {
  const c = S.p3, on = (id, ev, f) => { const e = $('#' + id); if (e) e.addEventListener(ev, f); };
  const chk = (id, k, f) => on(id, 'change', e => { c[k] = e.target.checked; f(); });
  const num = (id, k, lo, hi, f) => on(id, 'change', e => {
    const v = parseFloat(String(e.target.value).replace(/\s/g, '').replace(',', '.'));
    if (!(v >= lo && v <= hi)) { e.target.value = fmtDec(c[k]); toast(P3L(`Isi angka antara ${fmtDec(lo)} dan ${fmtDec(hi)}.`, `Enter a number between ${fmtDec(lo)} and ${fmtDec(hi)}.`), 'warn'); return; }
    c[k] = v; e.target.value = fmtDec(v); f();
  });
  const dirty = () => { P3.dirty = true; }, re = () => p3Build();
  on('p3Title', 'input', e => { c.title = e.target.value; dirty(); }); on('p3Desc', 'input', e => { c.desc = e.target.value; dirty(); });
  on('p3Shape', 'change', e => { c.shape = e.target.value; p3Recut(); });
  const bb = planBBox(), W = bb ? Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) : 100;
  num('p3Size', 'size', +(W / 1000).toPrecision(2), S.geoRef ? 10000 : +(W * 3).toPrecision(3), p3Recut);
  num('p3Bh', 'bh', 0.1, 500, re); num('p3Ex', 'ex', 0, 20, re);
  for (const k of P3_LAYERS) on('p3L_' + k, 'change', e => { c.on[k] = e.target.checked; p3Layout(); });
  for (const k of ['vga', 'line']) on('p3A_' + k, 'change', e => { c[k] = e.target.value; re(); });
  chk('p3Names', 'names', dirty); chk('p3Frame', 'frame', () => p3Layout()); chk('p3Dark', 'dark', re); chk('p3Trim', 'trim', re);
  chk('p3Solid', 'solid', () => { p3Render(); re(); });
  chk('p3Net', 'net', () => { if (c.net) p3Fetch(); else { P3.token = null; P3.fetching = null; if (P3.abort) P3.abort.abort(); P3.note = ''; p3NoteShow(); } });
  on('p3Gap', 'input', e => { c.gap = +e.target.value; p3Layout(); });
  on('p3Iso', 'click', () => p3View('iso')); on('p3Top', 'click', () => p3View('top')); on('p3Rot', 'click', () => p3Rotate());
  on('p3Png', 'click', () => p3PNG()); on('p3Full', 'click', p3Full); on('p3Hide', 'click', () => p3Panel(false)); on('p3X', 'click', p3Close);
  on('p3Mini', 'click', e => { const m = P3.mini; if (!m) return; const r = e.target.getBoundingClientRect(); c.cx = m.x((e.clientX - r.left) / r.width * 520); c.cy = m.y((e.clientY - r.top) / r.height * 300); p3Recut(); });
}
function p3Recut() { p3Mini(); p3Build(); p3Fetch(); }
function p3Panel(show) { $('#p3Modal').classList.toggle('nopanel', !show); $('#p3Show').hidden = show; p3Size(); }
function p3Rotate() { P3.rot = !P3.rot; const b = $('#p3Rot'); if (b) { b.classList.toggle('on', P3.rot); b.setAttribute('aria-pressed', P3.rot); } if (P3.ct) P3.ct.autoRotate = P3.rot; }
async function p3Full() {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else { await $('#p3Modal').requestFullscreen(); p3Panel(false); } }
  catch (e) { toast(P3L('Browser ini menolak layar penuh. Tekan F11 sebagai gantinya.', 'This browser refused full screen. Press F11 instead.'), 'warn'); }
}
/* peta kecil untuk memilih pusat potongan */
function p3Mini() {
  const cv = $('#p3Mini'), bb = planBBox(); if (!cv || !bb) return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, k = Math.min((W - 20) / Math.max(1e-9, bb.x1 - bb.x0), (H - 20) / Math.max(1e-9, bb.y1 - bb.y0)), mx = (bb.x0 + bb.x1) / 2, my = (bb.y0 + bb.y1) / 2;
  const X = x => W / 2 + (x - mx) * k, Y = y => H / 2 - (y - my) * k;
  P3.mini = { x: px => mx + (px - W / 2) / k, y: py => my - (py - H / 2) / k };
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.lineWidth = 1;
  for (const L of S.layers) {
    if (!L.visible || L.role === 'ignore') continue;
    const n = L.segs.length / 4, st = Math.max(1, Math.ceil(n / 40000));   // denah sangat besar: cukup sebagian ruas
    g.strokeStyle = L.role === 'axial' ? '#8a93a3' : '#d3d8e0'; g.beginPath();
    for (let i = 0; i < n; i += st) { const s = L.segs; g.moveTo(X(s[4 * i]), Y(s[4 * i + 1])); g.lineTo(X(s[4 * i + 2]), Y(s[4 * i + 3])); }
    g.stroke();
  }
  const c = S.p3, R = c.size / 2 * k; g.strokeStyle = '#d62828'; g.fillStyle = 'rgba(214,40,40,.1)'; g.lineWidth = 3; g.beginPath();
  if (c.shape === 'square') g.rect(X(c.cx) - R, Y(c.cy) - R, 2 * R, 2 * R); else g.arc(X(c.cx), Y(c.cy), R, 0, 7);
  g.fill(); g.stroke();
}

/* ---------- data pelengkap dari internet ---------- */
function p3NoteShow() { const e = $('#p3Note'); if (!e) return; e.textContent = P3.note; if (P3.retry && !P3.fetching) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn xs'; b.textContent = P3L('Coba lagi', 'Try again'); b.onclick = () => p3Fetch(); e.append(' ', b); } }
function p3BoxLL(m) {   // kotak potongan (dengan tepi m) → [s, w, n, e]
  const c = S.p3, r = c.size / 2 * (1 + m), o = S.geoRef.origin, a = Geo.localToLonLat(c.cx - r, c.cy - r, o), b = Geo.localToLonLat(c.cx + r, c.cy + r, o);
  return [a[1], a[0], b[1], b[0]];
}
const p3TerrKey = c => [c.cx, c.cy, c.size].map(v => v.toFixed(1)).join(',') + '|' + S.geoRef.origin.join(',');
async function p3Fetch() {
  const c = S.p3;
  if (!S.geoRef || !c.net || !P3.open) return;
  const c0 = [c.cx, c.cy, c.size].join(), geo = S.geoRef, tok = P3.token = {}, r = c.size / 2;
  if (P3.abort) P3.abort.abort();
  const ab = P3.abort = new AbortController(), live = () => P3.token === tok && P3.open && S.geoRef === geo && S.p3 === c && [c.cx, c.cy, c.size].join() === c0;
  const needT = !(c.terr && c.terr.key === p3TerrKey(c));
  const inA = a => c.cx - r >= a[0] - 1 && c.cy - r >= a[1] - 1 && c.cx + r <= a[2] + 1 && c.cy + r <= a[3] + 1;
  const needX = !(S.osmX && S.osmX.areas.some(inA));
  if (!needT && !needX) { P3.note = P3L('Data pelengkap sudah lengkap untuk potongan ini.', 'Extra data for this cut is complete.'); P3.retry = false; p3NoteShow(); return; }
  P3.fetching = tok; P3.retry = false; P3.note = P3L('Mengunduh data pelengkap…', 'Downloading extra data…'); p3NoteShow();
  const bad = [];
  const jT = needT ? p3FetchTerrain(c, ab.signal).then(t => { if (live()) { c.terr = t; p3Build(); } }).catch(e => { if (live()) { console.warn('elevasi', e); bad.push(P3L('elevasi', 'elevation')); } }) : 0;
  const jX = needX ? (async () => {
    const m = 0.1, bb = p3BoxLL(m);
    if (!S.busy) Pool.cancelled = false;
    const { js } = await ovpRace(Geo.p3Query(bb));
    if (!live()) return;
    const X = Geo.osmContext(js.elements, geo.origin, bb); X.areas = [[c.cx - r * (1 + m), c.cy - r * (1 + m), c.cx + r * (1 + m), c.cy + r * (1 + m)]];
    S.osmX = Geo.p3MergeCtx(S.osmX, X);
    p3Render(); p3Build();
  })().catch(e => { if (live()) { console.warn('data OSM pelengkap', e.message); bad.push(P3L('nama jalan, pohon, dan tempat aktivitas', 'street names, trees and places')); } }) : 0;
  await Promise.all([jT, jX]);
  if (!live()) return;
  P3.fetching = null; P3.retry = bad.length > 0;
  P3.note = bad.length ? P3L('Belum berhasil diunduh: ', 'Could not download: ') + bad.join('; ') + '.' : P3L('Data pelengkap selesai diunduh.', 'Extra data downloaded.');
  p3NoteShow();
}
/* ubin elevasi: zoom terbesar yang butuh ≤ 16 ubin */
async function p3FetchTerrain(c, signal) {
  const o = S.geoRef.origin, r = c.size / 2, box = [c.cx - r, c.cy - r, c.cx + r, c.cy + r], N = 65, key = p3TerrKey(c), bb = p3BoxLL(0);
  let z = Geo.TERR.zmax, a, b;
  for (; ; z--) { a = Geo.terrPx(bb[1], bb[2], z); b = Geo.terrPx(bb[3], bb[0], z); a = a.map(v => Math.floor((v - 1) / 256)); b = b.map(v => Math.floor((v + 1) / 256)); if ((b[0] - a[0] + 1) * (b[1] - a[1] + 1) <= 16 || z <= 1) break; }
  const tiles = new Map(), jobs = [];
  for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) jobs.push((async () => {
    const res = await fetch(Geo.TERR.url(z, x, y), { signal }); if (!res.ok) throw new Error('HTTP ' + res.status);
    // tanpa konversi warna: nilai RGB adalah data tinggi, bukan gambar
    const im = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    tiles.set(x + ',' + y, g.getImageData(0, 0, 256, 256).data);
  })());
  await Promise.all(jobs);
  const px = (i, j) => { const d = tiles.get((i >> 8) + ',' + (j >> 8)), k = 4 * ((j & 255) * 256 + (i & 255)); return Geo.terrariumH(d[k], d[k + 1], d[k + 2]); };
  return { key, N, box, Z: Geo.terrGrid(box, N, o, z, px) };
}

/* ---------- 3D: penyiapan ---------- */
function p3Init3D() {
  const T = P3.T, cv = $('#p3Canvas');
  P3.rn = new T.WebGLRenderer({ canvas: cv, antialias: true });
  P3.scene = new T.Scene(); P3.cam = new T.PerspectiveCamera(28, 1, 10, 12000);
  P3.ct = new T.OrbitControls(P3.cam, $('#p3Stage'));
  Object.assign(P3.ct, { enableDamping: true, maxPolarAngle: 1.5, minDistance: 300, maxDistance: 8000, autoRotateSpeed: 0.7 });
  P3.ct.addEventListener('change', () => { P3.dirty = true; });
  P3.scene.add(new T.HemisphereLight(0xffffff, 0xa4a9b4, 1.7)); const sun = new T.DirectionalLight(0xffffff, 1.9); sun.position.set(-600, 900, 300); P3.scene.add(sun);
  if (!P3.ro) { P3.ro = new ResizeObserver(() => { if (P3.open) p3Size(); }); P3.ro.observe($('#p3Stage')); }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); });
  cv.addEventListener('webglcontextrestored', () => { P3.dirty = true; });
}
function p3Aspect(w, h) { const cam = P3.cam, u = w / (P3.vw || w); cam.aspect = w / h; if (w / u > 700) cam.setViewOffset(w, h, -10 * u, 18 * u, w, h); else cam.setViewOffset(w, h, 0, -10 * u, w, h); cam.updateProjectionMatrix(); }
function p3Size() {
  const st = $('#p3Stage'), w = st.clientWidth, h = st.clientHeight; if (!P3.rn || !w || !h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), ov = $('#p3Over');
  P3.vw = w; P3.vh = h; P3.dpr = dpr; P3.rn.setPixelRatio(dpr); P3.rn.setSize(w, h, false); ov.width = Math.round(w * dpr); ov.height = Math.round(h * dpr);
  p3Aspect(w, h); P3.dirty = true;
}
function p3Clear() {
  for (const k of Object.keys(P3.G)) { const g = P3.G[k]; P3.scene.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
  P3.G = {};
}
/* tinggi muka tanah di titik (x, y) dalam satuan ruang 3D */
function p3Ground(x, y) { const t = P3.terr; return t ? (Geo.p3Sample(t, x, y) - P3.z0) * S.p3.ex * P3.k : 0; }

/* ---------- 3D: menyusun lapisan ---------- */
function p3Build() {
  if (!P3.rn || !P3.open) return;
  const T = P3.T, c = S.p3, C = p3Cut(c), dark = c.dark, k = P3.k = P3_U / C.R, I = P3.info = {};
  p3Clear();
  P3.terr = S.geoRef && c.terr && c.terr.key === p3TerrKey(c) ? c.terr : null;
  if (P3.terr) {
    let lo = Infinity, hi = -Infinity; const t = P3.terr;
    for (let i = 0; i < t.Z.length; i++) { const x = t.box[0] + (i % t.N) / (t.N - 1) * 2 * C.R, y = t.box[1] + Math.floor(i / t.N) / (t.N - 1) * 2 * C.R; if (Geo.p3Inside(x, y, C)) { lo = Math.min(lo, t.Z[i]); hi = Math.max(hi, t.Z[i]); } }
    P3.z0 = lo; I.zlo = lo; I.zhi = hi;
  }
  const X = x => (x - C.cx) * k, Zz = y => -(y - C.cy) * k, H = p3Ground;
  const geom = (p, col, ix) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (col) g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); if (ix) g.setIndex(ix); return g; };
  const solid = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 1, side: T.DoubleSide }, o));
  const flat = o => new T.MeshBasicMaterial(Object.assign({ vertexColors: true, side: T.DoubleSide }, o));
  const line = color => new T.LineBasicMaterial({ color });
  // warna LUT (sRGB 0..255) → linear, supaya warna akhir di layar sama persis dengan peta 2D
  const lin = {}, rgb = (lut, i) => { const h = i < 0 ? NAN_COL : null, key = h || lut[3 * i] + ',' + lut[3 * i + 1] + ',' + lut[3 * i + 2]; if (!lin[key]) { const q = new T.Color(); if (h) q.set(h); else q.setRGB(lut[3 * i] / 255, lut[3 * i + 1] / 255, lut[3 * i + 2] / 255, T.SRGBColorSpace); lin[key] = [q.r, q.g, q.b]; } return lin[key]; };
  const rim = a => { const s = c.shape === 'square' ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : 1; return [C.cx + Math.cos(a) * C.R * s, C.cy + Math.sin(a) * C.R * s]; };
  const ring = (dy, col) => { const p = []; for (let i = 0; i <= 240; i++) { const [x, y] = rim(i * Math.PI / 120); p.push(X(x), H(x, y) + dy, Zz(y)); } return new T.Line(geom(p), line(col)); };
  const group = key => { const g = P3.G[key] = new T.Group(); P3.scene.add(g); return g; };
  const segsOf = f => S.layers.filter(l => l.visible && f(l));
  /* garis yang mengikuti muka tanah: dipecah bila panjang */
  const drape = (out, q, dy) => { const n = P3.terr ? Math.max(1, Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) * k / 30)) : 1; for (let i = 0; i < n; i++) for (const t of [i / n, (i + 1) / n]) { const x = q[0] + (q[2] - q[0]) * t, y = q[1] + (q[3] - q[1]) * t; out.push(X(x), H(x, y) + dy, Zz(y)); } };
  /* sel persegi (VGA, ruang hijau) */
  const cells = (L, s, dy) => { const p = [], col = [], ix = [], h = s / 2; for (const [x, y, q] of L) { const b = p.length / 3; for (const [u, v] of [[-h, -h], [h, -h], [h, h], [-h, h]]) { p.push(X(x + u), H(x + u, y + v) + dy, Zz(y + v)); col.push(q[0], q[1], q[2]); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } return geom(p, col, ix); };

  { // 1. topografi / alas, dengan kontur dan air
    const g = group('base'), A = 144, B = P3.terr ? 44 : 1, p = [], ix = [];
    for (let r = 0; r <= B; r++) for (let a = 0; a < A; a++) { const [ex, ey] = rim(a * 2 * Math.PI / A), x = C.cx + (ex - C.cx) * r / B, y = C.cy + (ey - C.cy) * r / B; p.push(X(x), H(x, y), Zz(y)); }
    for (let r = 0; r < B; r++) for (let a = 0; a < A; a++) { const n = (a + 1) % A, i = r * A + a, j = r * A + n; ix.push(i, i + A, j + A, i, j + A, j); }
    const gg = geom(p, null, ix); gg.computeVertexNormals(); g.add(new T.Mesh(gg, solid(dark ? 0x4a505b : 0xe9eaec, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
    const w = [], wi = []; for (let a = 0; a <= A; a++) { const [x, y] = rim(a * 2 * Math.PI / A); w.push(X(x), H(x, y), Zz(y), X(x), -34, Zz(y)); if (a < A) { const b = a * 2; wi.push(b, b + 1, b + 3, b, b + 3, b + 2); } }
    const wg = geom(w, null, wi); wg.computeVertexNormals(); g.add(new T.Mesh(wg, solid(dark ? 0x343a44 : 0xc9ccd2)));
    if (P3.terr) {
      const step = I.contour = [0.5, 1, 2.5, 5, 10, 25, 50, 100, 250].find(s => (I.zhi - I.zlo) / s <= 18) || 500, n = 96, s = 2 * C.R / n, q = [];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = C.cx - C.R + i * s, y = C.cy - C.R + j * s, Q = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
        if (!Q.every(v => Geo.p3Inside(v[0], v[1], Object.assign({}, C, { R: C.R * 1.0001 })))) continue;
        const V = Q.map(v => Geo.p3Sample(P3.terr, v[0], v[1])), mx = Math.max(...V);
        for (let L = Math.ceil(Math.min(...V) / step) * step; L < mx; L += step) { const e = []; for (let m = 0; m < 4; m++) { const o = (m + 1) % 4; if ((V[m] < L) !== (V[o] < L)) { const t = (L - V[m]) / (V[o] - V[m]); e.push([Q[m][0] + (Q[o][0] - Q[m][0]) * t, Q[m][1] + (Q[o][1] - Q[m][1]) * t]); } } for (let m = 0; m + 1 < e.length; m += 2) for (const v of [e[m], e[m + 1]]) q.push(X(v[0]), (L - P3.z0) * c.ex * k + 1.2, Zz(v[1])); }
      }
      if (q.length) g.add(new T.LineSegments(geom(q), line(dark ? 0x7b8492 : 0x8b909a)));
    }
    const wa = []; for (const L of segsOf(p3IsWater)) for (let i = 0; i + 3 < L.segs.length; i += 4) { const q = Geo.p3ClipCut(L.segs[i], L.segs[i + 1], L.segs[i + 2], L.segs[i + 3], C); if (q) drape(wa, q, 1.6); }
    if (wa.length) g.add(new T.LineSegments(geom(wa), line(0x3b82c4)));
  }
  if (P3.has.wall) { // 2. bangunan (massa) atau dinding
    const g = group('wall'), p = [], ed = [], hs = new Map(), hk = (x, y) => Math.round(x) + ',' + Math.round(y);
    if (S.osmX) for (let i = 0; i + 2 < S.osmX.h.length; i += 3) hs.set(hk(S.osmX.h[i], S.osmX.h[i + 1]), [S.osmX.h[i], S.osmX.h[i + 1], S.osmX.h[i + 2]]);
    const height = q => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const e = hs.get(hk(q[0] + a, q[1] + b)); if (e && Math.hypot(e[0] - q[0], e[1] - q[1]) < 0.6) return e[2]; } return 0; };
    const wall = (x0, y0, x1, y1, a, b) => { p.push(X(x0), a, Zz(y0), X(x1), a, Zz(y1), X(x1), b, Zz(y1), X(x0), a, Zz(y0), X(x1), b, Zz(y1), X(x0), b, Zz(y0)); ed.push(X(x0), b, Zz(y0), X(x1), b, Zz(y1)); };
    let n = 0, known = 0;
    for (const L of segsOf(l => l.role === 'wall')) {
      if (c.solid) {
        const Q = Geo.p3Chain(L.segs, 1e-6 * Math.max(1, C.R));
        for (const b of Geo.p3Holes(Q.closed)) {
          const cc = Geo.ringCentroid(b.ring); if (!Geo.p3Inside(cc[0], cc[1], C)) continue;
          const h0 = height(cc), h = (h0 || c.bh) * k, hh = b.ring.map(v => H(v[0], v[1])); let lo = Infinity, hi = -Infinity; for (const v of hh) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
          const y0 = lo - 1, y1 = hi + h, all = b.ring.concat(...b.holes), v2 = r => r.map(v => new T.Vector2(v[0] - cc[0], v[1] - cc[1]));
          n++; if (h0) known++;
          for (const t of T.ShapeUtils.triangulateShape(v2(b.ring), b.holes.map(v2))) for (const i of t) p.push(X(all[i][0]), y1, Zz(all[i][1]));
          for (const r of [b.ring, ...b.holes]) r.forEach((v, i) => { const e = r[(i + 1) % r.length]; wall(v[0], v[1], e[0], e[1], y0, y1); });
        }
        for (const o of Q.open) for (let i = 1; i < o.length; i++) { const q = Geo.p3ClipCut(o[i - 1][0], o[i - 1][1], o[i][0], o[i][1], C); if (q) { const g0 = Math.min(H(q[0], q[1]), H(q[2], q[3])); wall(q[0], q[1], q[2], q[3], g0 - 1, g0 + c.bh * k); } }
      } else for (let i = 0; i + 3 < L.segs.length; i += 4) { const q = Geo.p3ClipCut(L.segs[i], L.segs[i + 1], L.segs[i + 2], L.segs[i + 3], C); if (q) { n++; const g0 = Math.min(H(q[0], q[1]), H(q[2], q[3])); wall(q[0], q[1], q[2], q[3], g0, g0 + c.bh * k); } }
    }
    I.walls = n; I.known = known;
    if (p.length) { const gg = geom(p); gg.computeVertexNormals(); g.add(new T.Mesh(gg, solid(dark ? 0xaab1bd : 0xf4f4f5, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })), new T.LineSegments(geom(ed), line(dark ? 0x1c2027 : 0x70757f))); }
  }
  const pv = P3.pv = P3.has.vga ? p3Pick('vga') : null, pl = P3.pl = P3.has.line ? p3Pick('line') : null;
  if (pv) { // 3. sel VGA
    const L = [], M = pv.M, ids = I.vgaIds = [];
    for (let i = 0; i < M.n; i++) if (Geo.p3Inside(M.px[i], M.py[i], C)) { L.push([M.px[i], M.py[i], rgb(pv.col.lut, pv.col(pv.vals[i]))]); ids.push(i); }
    I.cells = L.length; I.cell = M.grid.s; group('vga').add(new T.Mesh(cells(L, M.grid.s, 1), flat()));
  }
  if (pl) { // 4. garis axial / segmen: pita, makin tinggi warnanya makin lebar; nilai tinggi digambar paling atas
    const N = pl.map === 'axial' ? pl.M.lines : pl.M.segs, p = [], col = [], ix = [], ids = I.lineIds = [], w0 = N.length / 4 > 6000 ? 1 : 1.6;
    for (let i = 0; i < N.length / 4; i++) {
      const q = Geo.p3ClipCut(N[4 * i], N[4 * i + 1], N[4 * i + 2], N[4 * i + 3], C); if (!q) continue;
      ids.push(i);
      const li = pl.col(pl.vals[i]), t = Math.max(0, li) / 255, kc = rgb(pl.col.lut, li), len = Math.hypot(q[2] - q[0], q[3] - q[1]); if (!len) continue;
      const w = (w0 + 4.5 * Math.pow(t, 4)) / k, nx = -(q[3] - q[1]) / len * w, ny = (q[2] - q[0]) / len * w, z = 2 + 4 * t, m = P3.terr ? Math.max(1, Math.ceil(len * k / 30)) : 1, b0 = p.length / 3;
      for (let j = 0; j <= m; j++) { const x = q[0] + (q[2] - q[0]) * j / m, y = q[1] + (q[3] - q[1]) * j / m, h = H(x, y) + z; p.push(X(x + nx), h, Zz(y + ny), X(x - nx), h, Zz(y - ny)); col.push(...kc, ...kc); if (j) { const b = b0 + 2 * j - 2; ix.push(b, b + 1, b + 3, b, b + 3, b + 2); } }
    }
    I.lines = ids.length; group('line').add(new T.Mesh(geom(p, col, ix), flat()));
  }
  const tr0 = []; if (S.osmX) for (let i = 0; i + 1 < S.osmX.trees.length; i += 2) if (Geo.p3Inside(S.osmX.trees[i], S.osmX.trees[i + 1], C)) tr0.push([S.osmX.trees[i], S.osmX.trees[i + 1]]);
  I.trees = tr0.length; I.pois = 0; if (S.osmX) for (let i = 0; i + 1 < S.osmX.pois.length; i += 2) if (Geo.p3Inside(S.osmX.pois[i], S.osmX.pois[i + 1], C)) I.pois++;
  if (P3.has.green) { // 5. ruang hijau (sel kecil) dan pohon
    const g = group('green'), s = C.R / 75, L = [], q = new T.Color('#5fae57'), kc = [q.r, q.g, q.b], rs = [];
    for (const l of segsOf(p3IsGreen)) { const Q = Geo.p3Chain(l.segs); for (const r of Q.closed.concat(Q.open.filter(o => o.length > 2))) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const v of r) { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); } rs.push([r, x0, y0, x1, y1]); } }
    if (rs.length) for (let x = C.cx - C.R + s / 2; x < C.cx + C.R; x += s) for (let y = C.cy - C.R + s / 2; y < C.cy + C.R; y += s) if (Geo.p3Inside(x, y, C) && rs.some(r => x >= r[1] && x <= r[3] && y >= r[2] && y <= r[4] && Geo.pointInRing(x, y, r[0]))) L.push([x, y, kc]);
    if (L.length) g.add(new T.Mesh(cells(L, s, 1), flat({ transparent: true, opacity: 0.78 })));
    if (tr0.length) { const rad = Math.max(3, Math.min(9, 3 * k)), m = new T.InstancedMesh(new T.IcosahedronGeometry(rad, 1), solid(0x2f7d3a), tr0.length), o = new T.Matrix4(); tr0.forEach((v, i) => m.setMatrixAt(i, o.makeTranslation(X(v[0]), H(v[0], v[1]) + rad * 1.3, Zz(v[1])))); g.add(m); }
  }
  for (const key of Object.keys(P3.G)) P3.G[key].add(ring(1, key === 'base' ? (dark ? 0xe6ebf2 : 0x16181c) : (dark ? 0x7b8492 : 0x9aa0aa)));
  P3.labels = Geo.p3RoadLabels(S.osmX && S.osmX.roads, C, 14);
  P3.scene.background = new T.Color(dark ? '#12151c' : '#ffffff');
  P3.gapMax = null; p3Layout();
}
/* susun jarak vertikal lapisan yang aktif + bingkai */
function p3Layout() {
  if (!P3.rn) return;
  const T = P3.T, c = S.p3; let n = 0;
  for (const key of P3_LAYERS) { const g = P3.G[key]; if (!g) continue; g.visible = !!c.on[key]; if (g.visible) g.position.y = c.gap * n++; }
  const old = P3.G.frame; if (old) { P3.scene.remove(old); old.geometry.dispose(); old.material.dispose(); delete P3.G.frame; }
  const relief = P3.terr ? (P3.info.zhi - P3.info.zlo) * c.ex * P3.k : 0, top = Math.max(0, n - 1) * c.gap + relief + 60;
  if (c.frame) {
    const r = P3_U * 1.004, a = -34, p = [], V = [[-r, -r], [r, -r], [r, r], [-r, r]];
    for (let i = 0; i < 4; i++) { const [x, z] = V[i], [x2, z2] = V[(i + 1) % 4]; p.push(x, a, z, x2, a, z2, x, top, z, x2, top, z2, x, a, z, x, top, z); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); P3.G.frame = new T.LineSegments(g, new T.LineBasicMaterial({ color: c.dark ? 0x454c58 : 0xd3d6dc })); P3.scene.add(P3.G.frame);
  }
  const ty = (top - 60) / 2, dy = ty - P3.ct.target.y; P3.ct.target.y = ty; P3.cam.position.y += dy; P3.dirty = true;
}
function p3View(v) {
  const narrow = P3.vw < 701, d = (narrow ? 4900 : 3150) * Math.max(1, (narrow ? 0.6 : 1.45) / P3.cam.aspect), y = P3.ct.target.y;
  P3.ct.target.set(0, y, 0);
  if (v === 'top') P3.cam.position.set(0, y + d, 1); else P3.cam.position.set(d * 0.36, y + d * 0.44, d * 0.82);
  P3.ct.update(); P3.dirty = true;
}
function p3Loop() {
  cancelAnimationFrame(P3.raf);
  const f = () => { if (!P3.open) return; P3.raf = requestAnimationFrame(f); P3.ct.update(); if (P3.dirty) { P3.dirty = false; p3Draw(); } };
  f();
}
function p3Draw() {
  P3.rn.render(P3.scene, P3.cam);
  const ov = $('#p3Over'), g = ov.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ov.width, ov.height);
  p3Overlay(g, ov.width, ov.height, P3.dpr);
}

/* ---------- teks di atas gambar (layar dan PNG memakai fungsi yang sama) ---------- */
function p3AutoTitle() { return (S.fileName && S.fileName !== 'OpenStreetMap' ? S.fileName.replace(/\.[^.]+$/, '') : '') || P3L('Analisis Space Syntax', 'Space Syntax analysis'); }
function p3Center() { const c = S.p3; return S.geoRef ? Geo.localToLonLat(c.cx, c.cy, S.geoRef.origin) : null; }
function p3AutoDesc() {
  const c = S.p3, ll = p3Center(), u = p3Unit(), s = fmtDec(c.size);
  const d = (v, a, b) => Math.abs(v).toFixed(4).replace('.', LANG === 'en' ? '.' : ',') + '° ' + (v < 0 ? a : b);
  return (ll ? d(ll[1], P3L('LS', 'S'), P3L('LU', 'N')) + ', ' + d(ll[0], P3L('BB', 'W'), P3L('BT', 'E')) + '. ' : '') + (c.shape === 'circle' ? P3L(`Potongan berdiameter ${s} ${u}.`, `Cut with a diameter of ${s} ${u}.`) : P3L(`Potongan ${s} × ${s} ${u}.`, `Cut of ${s} × ${s} ${u}.`));
}
function p3LayerText(k) {
  const c = S.p3, I = P3.info, u = p3Unit(), pv = P3.pv, pl = P3.pl;
  if (k === 'base') return P3.terr ? [P3L('Topografi', 'Terrain'), P3L(`${fmtInt(I.zlo)}–${fmtInt(I.zhi)} m dpl, kontur ${fmtDec(I.contour)} m`, `${fmtInt(I.zlo)}–${fmtInt(I.zhi)} m a.s.l., ${fmtDec(I.contour)} m contours`)] : [P3L('Alas', 'Base'), ''];
  if (k === 'wall') return c.solid ? [P3L('Bangunan', 'Buildings'), P3L(`${fmtInt(I.walls)} bangunan`, `${fmtInt(I.walls)} buildings`)] : [P3L('Dinding', 'Walls'), P3L(`tinggi ${fmtDec(c.bh)} ${u}`, `${fmtDec(c.bh)} ${u} high`)];
  if (k === 'vga') return ['VGA', pv.attr];
  if (k === 'line') return [pl.map === 'seg' ? P3L('Peta segmen', 'Segment map') : P3L('Peta axial', 'Axial map'), pl.attr];
  return [P3L('Ruang hijau', 'Greenery'), I.trees ? P3L(`${fmtInt(I.trees)} pohon`, `${fmtInt(I.trees)} trees`) : ''];
}
function p3Sources() {
  const out = [], ll = S.layers.some(l => l.visible && l.osm && !l.name.startsWith(Geo.GOB.layer)) || S.osmX && (S.osmX.areas.length || S.osmX.roads.length);
  if (ll) out.push(P3L('© kontributor OpenStreetMap (ODbL)', '© OpenStreetMap contributors (ODbL)'));
  if (typeof gobPresent === 'function' && gobPresent()) out.push(gobAttr());
  if (P3.terr) out.push(P3L('Elevasi: ', 'Elevation: ') + Geo.TERR.attr);
  return out;
}
/* parameter yang harus ikut di gambar supaya bisa dikutip */
function p3Params() {
  const c = S.p3, I = P3.info, out = [`${APP_NAME} ${APP_VERSION}`], rng = p => `${p.attr} (${fmt(p.col.lo)}–${fmt(p.col.hi)}${p.trim ? P3L(', persentil 1–99', ', percentiles 1–99') : ''}${p.stale ? P3L(', hasil lama', ', outdated') : ''})`;
  if (P3.pv && c.on.vga) out.push('VGA: ' + rng(P3.pv) + P3L(`, sel ${fmtDec(I.cell)} ${p3Unit()}`, `, cell ${fmtDec(I.cell)} ${p3Unit()}`));
  if (P3.pl && c.on.line) out.push((P3.pl.map === 'seg' ? P3L('Segmen: ', 'Segment: ') : 'Axial: ') + rng(P3.pl));
  if (P3.has.wall && c.on.wall && c.solid) out.push(I.known ? P3L(`tinggi bangunan dari OSM untuk ${fmtInt(I.known)} dari ${fmtInt(I.walls)}, sisanya ${fmtDec(c.bh)} m skematis`, `building heights from OSM for ${fmtInt(I.known)} of ${fmtInt(I.walls)}, others ${fmtDec(c.bh)} m schematic`) : P3L('tinggi bangunan skematis', 'schematic building heights'));
  if (P3.terr) out.push(P3L(`elevasi × ${fmtDec(c.ex)}`, `elevation × ${fmtDec(c.ex)}`));
  return out;
}
/* sudut layar (px css) dari titik ruang 3D */
function p3Project(x, y, z, W, H) { const v = new P3.T.Vector3(x, y, z).project(P3.cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
function p3Overlay(g, PW, PH, u) {
  const c = S.p3, W = PW / u, H = PH / u, narrow = W < 701, short = narrow && H < 520, ink = c.dark ? '#f2f4f7' : '#16181c', mut = c.dark ? '#b6bdc9' : '#454a53', bg = c.dark ? '#12151c' : '#ffffff', red = c.dark ? '#ff8f9c' : '#a3122a', I = P3.info;
  const F = (px, w) => { g.font = `${w || 400} ${px}px system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif`; };
  const txt = (s, x, y, col, al) => { g.fillStyle = col; g.textAlign = al || 'left'; g.fillText(s, x, y); };
  const wrap = (s, w) => { const o = []; let l = ''; for (const t of String(s).split(/\s+/)) { const n = l ? l + ' ' + t : t; if (l && g.measureText(n).width > w) { o.push(l); l = t; } else l = n; } if (l) o.push(l); return o; };
  const fit = (s, w) => { if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
  g.save(); g.scale(u, u); g.textBaseline = 'alphabetic';
  const pad = narrow ? 14 : 26, vis = P3_LAYERS.filter(k => P3.G[k] && P3.G[k].visible);
  // sumber & parameter (paling bawah)
  // panggung pendek (ponsel dengan panel terbuka): cukup judul, legenda, dan sumber data satu baris; gambar PNG selalu lengkap
  F(11); const src = P3L('Data: ', 'Data: ') + (p3Sources().join(' · ') || p3AutoTitle()), foot = short ? [fit(src, W - 2 * pad)] : [...wrap([...p3Params()].join(' · '), W - 2 * pad), ...wrap(src, W - 2 * pad)];
  const fy = H - 10 - foot.length * 14; foot.forEach((l, i) => txt(l, pad, fy + 12 + i * 14, mut));
  // judul
  let y = narrow ? 26 : 44; const tw = narrow ? W - 2 * pad : 330;
  F(narrow ? 21 : 30, 700); for (const l of wrap(c.title || p3AutoTitle(), tw).slice(0, short ? 1 : 3)) { txt(l, pad, y, ink); y += narrow ? 24 : 34; }
  F(13.5); y -= narrow ? 6 : 10; if (!short) for (const l of wrap(c.desc || p3AutoDesc(), tw).slice(0, 6)) { txt(l, pad, y, mut); y += 19; }
  // legenda
  const lg = []; if (P3.pl && vis.includes('line')) lg.push(P3.pl); if (P3.pv && vis.includes('vga')) lg.push(P3.pv);
  const lw = narrow ? (W - 2 * pad - 14) / 2 : 220; let ly = fy - (short ? 48 : narrow ? 96 : 14 + lg.length * 50);
  lg.forEach((p, i) => {
    const x = narrow ? pad + i * (lw + 14) : pad, y0 = narrow ? ly : ly + i * 50, n = p.col.bands || 64;
    F(12.5, 700); txt(fit(p.attr, lw), x, y0 + 12, ink);
    for (let j = 0; j < n; j++) { g.fillStyle = lutCss(p.col.lut, Math.round(n > 1 ? j / (n - 1) * 255 : 127)); g.fillRect(x + lw * j / n, y0 + 18, lw / n + 0.6, 8); }
    F(12); txt((p.trim ? '≤ ' : '') + fmt(p.col.lo), x, y0 + 40, mut); txt((p.trim ? '≥ ' : '') + fmt(p.col.hi), x + lw, y0 + 40, mut, 'right');
  });
  // ringkasan angka
  const st = []; if (P3.has.wall && c.solid && vis.includes('wall')) st.push([I.walls, P3L('Bangunan', 'Buildings')]);
  if (P3.pl && vis.includes('line')) st.push([I.lines, P3.pl.map === 'seg' ? P3L('Segmen jalan', 'Street segments') : P3L('Garis axial', 'Axial lines')]);
  if (P3.pv && vis.includes('vga')) st.push([I.cells, P3L('Sel VGA', 'VGA cells')]);
  if (I.trees) st.push([I.trees, P3L('Pohon', 'Trees')]); if (I.pois) st.push([I.pois, P3L('Tempat aktivitas', 'Places of activity')]);
  if (st.length && !short) {
    const ws = st.map(s => { F(narrow ? 17 : 23, 700); const a = g.measureText(fmtInt(s[0])).width; F(12); return Math.max(a, g.measureText(s[1]).width); }), gapX = narrow ? Math.max(6, (W - 2 * pad - ws.reduce((a, b) => a + b, 0)) / Math.max(1, st.length - 1)) : 26, tot = ws.reduce((a, b) => a + b, 0) + gapX * (st.length - 1);
    let x = narrow ? pad : Math.max(pad + lw + 30, (W - tot) / 2);
    if (x + tot <= W - pad + 40) st.forEach((s, i) => { F(narrow ? 17 : 23, 700); txt(fmtInt(s[0]), x, fy - 24, ink); F(12); txt(s[1], x, fy - 8, mut); x += ws[i] + gapX; });
  }
  // nama lapisan dengan garis penunjuk di sisi kanan
  const colW = 200;
  if (!narrow && vis.length) {
    const rt = new P3.T.Vector3().setFromMatrixColumn(P3.cam.matrixWorld, 0); rt.y = 0; rt.normalize();
    const sq = c.shape === 'square' ? 1 / Math.max(Math.abs(rt.x), Math.abs(rt.z)) : 1, ex = rt.x * P3_U * sq, ez = rt.z * P3_U * sq, C = p3Cut(c), gy = p3Ground(C.cx + ex / P3.k, C.cy - ez / P3.k);
    const L = vis.map(k => ({ k, p: p3Project(ex, P3.G[k].position.y + gy, ez, W, H) })); let last = Infinity;
    for (const e of L) { e.y = Math.min(e.p[1], last - 44); last = e.y; }
    const over = Math.max(0, L[0].y - (fy - 60)), under = Math.max(0, 30 - (last - over));
    L.forEach((e, i) => {
      const yy = e.y - over + under, t = p3LayerText(e.k), x = W - colW;
      g.strokeStyle = c.dark ? '#8a93a3' : '#7b818c'; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.min(e.p[0] + 4, x - 16), e.p[1]); g.lineTo(x - 16, yy); g.lineTo(x - 6, yy); g.stroke();
      g.fillStyle = ink; g.beginPath(); g.arc(Math.min(e.p[0] + 4, x - 16), e.p[1], 2.4, 0, 7); g.fill();
      F(13.5, 700); txt(fit(`${i + 1}. ${t[0]}`, colW - 10), x, yy + 4, ink); F(12); if (t[1]) txt(fit(t[1], colW - 10), x, yy + 20, mut);
    });
  }
  // nama jalan: label yang bertabrakan dilewati
  if (c.names && P3.labels && P3.labels.length) {
    const host = ['line', 'vga', 'wall', 'base'].find(k => vis.includes(k)); if (host) {
      const C = p3Cut(c), bx = []; F(12.5, 700); g.lineJoin = 'round'; let shown = 0;
      for (const l of P3.labels) {
        if (shown >= (narrow ? 5 : 10)) break;
        const q = p3Project((l.x - C.cx) * P3.k, P3.G[host].position.y + p3Ground(l.x, l.y) + 8, -(l.y - C.cy) * P3.k, W, H), w = g.measureText(l.name).width, b = [q[0] - w / 2 - 3, q[1] - 19, q[0] + w / 2 + 3, q[1] - 3];
        if (b[0] < 4 || b[2] > W - (narrow ? 4 : colW + 10) || b[1] < 4 || b[3] > fy - 50 || bx.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
        bx.push(b); shown++; g.strokeStyle = bg; g.lineWidth = 3.5; g.textAlign = 'center'; g.strokeText(l.name, q[0], q[1] - 7); txt(l.name, q[0], q[1] - 7, red, 'center');
      }
    }
  }
  g.restore();
}
/* ---------- ekspor PNG 16:9 ---------- */
async function p3PNG(w) {
  w = w || +$('#p3Res').value || 3840; const h = Math.round(w * 9 / 16), rn = P3.rn, vw = P3.vw, name = baseName().replace(/_\w+$/, '') + '_presentasi3D.png';
  let blob = null;
  try {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
    P3.vw = 1280; rn.setPixelRatio(1); rn.setSize(w, h, false); p3Aspect(w, h); P3.cam.updateMatrixWorld();
    rn.render(P3.scene, P3.cam); g.drawImage(rn.domElement, 0, 0, w, h);   // dibaca di tugas yang sama, sebelum buffer WebGL dikosongkan
    p3Overlay(g, w, h, w / 1280);
    blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  } catch (e) { console.warn(e); } finally { P3.vw = vw; p3Size(); }
  if (!blob) { toast(P3L('Gambar gagal dibuat. Coba ukuran 1920 × 1080.', 'The picture could not be made. Try 1920 × 1080.'), 'err', 8000); return; }
  download(name, blob); logRun('present3d', { file: name, size: w + 'x' + h, cut: S.p3.shape + ' ' + S.p3.size, vga: P3.pv && S.p3.on.vga ? P3.pv.attr : null, line: P3.pl && S.p3.on.line ? P3.pl.attr : null });
  toast(P3L('Gambar diunduh: ', 'Picture downloaded: ') + name, 'ok');
}
$('#p3Show').onclick = () => p3Panel(true);
/* pintasan: H panel, R putar, Esc tutup. Peristiwa tidak diteruskan ke peta 2D di belakangnya. */
$('#p3Modal').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') { if (!document.fullscreenElement) p3Close(); return; }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.nodeName) && !/^(checkbox|range)$/.test(e.target.type) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'h' || e.key === 'H') p3Panel($('#p3Modal').classList.contains('nopanel')); else if (e.key === 'r' || e.key === 'R') p3Rotate();
});
$('#btnP3').onclick = () => p3Open();
HELP.presentasi = () => P3L(`<h3>Presentasi 3D</h3>
<p>Menampilkan hasil analisis sebagai <b>lapisan bertumpuk</b>: topografi, bangunan, peta VGA, peta axial atau segmen, dan ruang hijau. Mode ini tidak menghitung ulang apa pun. Nilai dan warnanya sama dengan peta 2D.</p>
<ol><li>Buka denah atau sisipkan peta OSM, lalu jalankan analisis yang ingin ditampilkan.</li><li>Pilih <b>Laporan → Presentasi 3D</b>.</li><li>Klik peta kecil untuk memindahkan pusat potongan, lalu atur bentuk dan ukurannya.</li><li>Pilih atribut tiap lapisan. Geser <b>Jarak lapisan</b> ke kiri untuk menyatukan semuanya.</li><li>Seret gambar untuk memutar, gulir untuk memperbesar, lalu simpan sebagai PNG.</li></ol>
<p>Pintasan: <kbd>H</kbd> panel, <kbd>R</kbd> putar otomatis, <kbd>Esc</kbd> tutup.</p>
<p><b>Yang perlu diperhatikan.</b> Kebanyakan bangunan tidak punya data tinggi, jadi tingginya skematis. Elevasi beresolusi sekitar 30 m dan bisa ikut merekam atap serta tajuk pohon: cukup untuk gambaran bentuk lahan, bukan untuk desain tapak. Jumlah pohon dan tempat aktivitas bergantung pada kelengkapan OpenStreetMap. Pada barisan pohon, jumlahnya diperkirakan satu pohon tiap 8 m.</p>
<p><b>Privasi.</b> Untuk elevasi dan nama jalan, browser hanya mengirim kotak lokasi ke server peta. Denah Anda tidak dikirim. Hilangkan centang <b>Ambil dari internet</b> bila tidak diinginkan.</p>`,
`<h3>3D presentation</h3>
<p>Shows the analysis results as <b>stacked layers</b>: terrain, buildings, VGA map, axial or segment map, and greenery. Nothing is recalculated. Values and colours are the same as in the 2D map.</p>
<ol><li>Open a plan or insert an OSM map, then run the analysis you want to show.</li><li>Choose <b>Report → 3D presentation</b>.</li><li>Click the small map to move the centre of the cut, then set its shape and size.</li><li>Choose the attribute of each layer. Move <b>Layer spacing</b> to the left to bring all layers together.</li><li>Drag to rotate, scroll to zoom, then save as PNG.</li></ol>
<p>Shortcuts: <kbd>H</kbd> panel, <kbd>R</kbd> auto-rotate, <kbd>Esc</kbd> close.</p>
<p><b>Please note.</b> Most buildings have no height data, so their height is schematic. Elevation has a resolution of about 30 m and may include roofs and tree canopy: enough for the shape of the land, not for site design. Tree and place counts depend on how complete OpenStreetMap is. For tree rows the count assumes one tree every 8 m.</p>
<p><b>Privacy.</b> For elevation and street names the browser only sends the location box to the map servers. Your plan is not sent. Untick <b>Get from the internet</b> if you do not want this.</p>`);
