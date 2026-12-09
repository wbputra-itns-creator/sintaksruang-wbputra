/* =====================================================================
 * bagian 14: ANIMASI ISOVIST SEPANJANG JALUR (+ simpan GIF dan data CSV)
 *
 * Tahap untuk pengguna:
 *   1. Buat jalur: klik titik AWAL, lalu titik-titik JELAJAH, lalu titik AKHIR (klik ganda / Enter).
 *   2. Putar animasi (▶), geser penggeser untuk melihat bingkai mana pun.
 *   3. Simpan GIF dan/atau data CSV setiap bingkai.
 *
 * Metode (tidak ada yang disembunyikan; semua bisa diperiksa):
 *   - Jalur = garis patah melalui titik-titik yang diklik, panjang L = Σ panjang ruas.
 *   - Bingkai ke-k berada pada jarak d_k = min(k·Δ, L) dari titik awal, Δ = v / 10 (v = kecepatan
 *     berjalan, 10 bingkai per detik). Posisi = interpolasi linear di ruas tempat d_k jatuh.
 *   - Isovist tiap bingkai = Geo.isovist (geom.js), fungsi yang sama dengan alat isovist titik dan
 *     properti isovist per sel VGA, sehingga angkanya bisa dicek dengan mengklik titik yang sama.
 *   - GIF = Geo.gifPalette (median cut 256 warna) + Geo.GifWriter (LZW GIF89a), lihat geom.js.
 *   - Batas GIF agar browser tidak kehabisan memori: ≤ 400 bingkai dan ≤ 160 juta piksel
 *     (lebar × tinggi × bingkai), berkas ≤ 48 MB.
 * ===================================================================== */
var IA = {   // var: dibaca modul lain (gambar peta, menu) sebelum modul ini selesai dimuat
  FPS: 10, MAX_GIF_FRAMES: 400, PIX_BUDGET: 160e6, MAX_GIF_BYTES: 48 * 1024 * 1024, MAX_CACHE: 3000,
  building: false, pts: [], frames: null, cum: null, len: 0, k: 0,
  playing: false, raf: 0, t0: 0, k0: 0,
  cache: new Map(), gcache: {}, walls: null, warmTok: 0, cross: [],
  played: false, saved: false, selT: 0, suppress: false,
  bad: [], hover: -1, drag: null, hist: []   // ubah jalur: titik bermasalah, titik di bawah kursor, seret, riwayat urungkan
};
var IA_SPEEDS = [[0.7, 'Pelan (0,7 m/dtk)'], [1.4, 'Berjalan (1,4 m/dtk)'], [3, 'Cepat (3 m/dtk)']];

function iaSpeed() { const v = +($('#iaSpeed') ? $('#iaSpeed').value : 1.4); return v > 0 ? v : 1.4; }
function iaWalls() { if (!IA.walls) IA.walls = segsByRole('wall'); return IA.walls; }
function iaReady(quiet) {
  if (!S.layers.length) { if (!quiet) toast('Buka denah terlebih dahulu.'); return false; }
  if (!segsByRole('wall').length) { if (!quiet) toast('Animasi isovist butuh garis berperan "Dinding" sebagai penghalang pandangan. Atur peran layer di panel 1.', 'warn', 7000); return false; }
  return true;
}

/* ---------- membuat jalur ---------- */
function iaBegin() {
  iaPause();
  IA.building = true; IA.pts = []; S.isoPath = null; IA.frames = null; IA.cache.clear(); IA.played = false; IA.saved = false;
  S.isoPathHide = false; S.isoHide = false;
  if (S.active !== 'plan' && S.active !== 'vga') setActive(S.vga ? 'vga' : 'plan');
  openStep('stepVGA');
  iaUI();
}
function iaStart() {
  if (!iaReady()) return;
  iaBegin();
  setTool('isopath');
  status('Klik titik AWAL jalur di peta.');
}
function iaClick(wx, wy) {
  if (!iaReady()) return;
  if (!IA.building) iaBegin();
  const P = IA.pts, q = P[P.length - 1];
  if (q && Math.hypot(wx - q[0], wy - q[1]) * S.view.k < 3) return;   // klik ganda: titik kedua diabaikan
  P.push([wx, wy]);
  IA.walls = null;
  S.iso = Object.assign(Geo.isovist(wx, wy, iaWalls(), planBBox(), IA.gcache), { px: wx, py: wy });
  status(P.length === 1 ? 'Titik awal dipasang. Klik titik jelajah berikutnya.' : tr(`Titik ke-${P.length} dipasang. Klik titik berikutnya, atau klik ganda / Enter untuk menjadikannya titik akhir.`));
  refreshSelection(); iaUI(); requestDraw();
}
function iaUndo() {
  if (!IA.building || !IA.pts.length) return;
  IA.pts.pop();
  const q = IA.pts[IA.pts.length - 1];
  S.iso = q ? Object.assign(Geo.isovist(q[0], q[1], iaWalls(), planBBox(), IA.gcache), { px: q[0], py: q[1] }) : null;
  status(IA.pts.length ? 'Titik terakhir dihapus.' : 'Semua titik dihapus. Klik titik awal.');
  refreshSelection(); iaUI(); requestDraw();
}
function iaCancel() {
  IA.building = false; IA.pts = []; S.iso = null;
  status('Pembuatan jalur dibatalkan.');
  if (S.tool === 'isopath') setTool('select');
  refreshSelection(); iaUI(); requestDraw();
}
function iaFinish(quiet) {
  if (!IA.building) return;
  if (IA.pts.length < 2) {
    if (quiet) { iaCancel(); return; }
    toast('Jalur butuh paling sedikit 2 titik: titik awal dan titik akhir.', 'warn'); return;
  }
  IA.building = false;
  S.isoPath = { pts: IA.pts.map(p => [p[0], p[1]]), speed: iaSpeed() };
  IA.pts = [];
  iaPrepare();
  if (S.tool === 'isopath') setTool('select');
  iaShow(0);
  const n = S.isoPath.pts.length, u = S.units ? ' ' + S.units : '';
  toast(tr(`Jalur selesai: ${n} titik (awal, ${n - 2} jelajah, akhir), panjang ${fmt(IA.len)}${u}, ${IA.frames.length} bingkai. Klik ▶ Putar.`), 'ok', 7000);
  IA.hist = [];
  setTimeout(() => iaWarnIssues(), 400);
}

/* ---------- bingkai ---------- */
function iaPrepare(keepFrac) {
  const P = S.isoPath && S.isoPath.pts; if (!P || P.length < 2) { IA.frames = null; return; }
  IA.walls = null; IA.cache.clear();
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = cum[cum.length - 1], dl = S.isoPath.speed / IA.FPS;
  const K = Math.max(1, Math.ceil(L / dl - 1e-9));
  const frames = new Array(K + 1);
  for (let k = 0, leg = 0; k <= K; k++) {
    const d = Math.min(k * dl, L);
    while (leg < P.length - 2 && cum[leg + 1] < d) leg++;
    const segL = cum[leg + 1] - cum[leg], t = segL > 0 ? (d - cum[leg]) / segL : 0;
    frames[k] = { x: P[leg][0] + (P[leg + 1][0] - P[leg][0]) * t, y: P[leg][1] + (P[leg + 1][1] - P[leg][1]) * t, d, leg };
  }
  IA.cum = cum; IA.len = L; IA.frames = frames; IA.dl = dl;
  IA.k = keepFrac !== undefined ? Math.round(keepFrac * K) : 0;
  IA.cross = iaCrossings(P);
  IA.bad = iaBadPoints(P);
  iaUI(); iaWarm();
}
/* ruas jalur yang memotong dinding (uji orientasi; menyentuh ujung tidak dihitung) */
function iaCrossings(P) {
  const W = iaWalls(), out = [];
  const o = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, ay] = P[i], [bx, by] = P[i + 1];
    for (let k = 0; k < W.length; k += 4) {
      const cx = W[k], cy = W[k + 1], dx = W[k + 2], dy = W[k + 3];
      const d1 = o(ax, ay, bx, by, cx, cy), d2 = o(ax, ay, bx, by, dx, dy), d3 = o(cx, cy, dx, dy, ax, ay), d4 = o(cx, cy, dx, dy, bx, by);
      if (d1 * d2 < 0 && d3 * d4 < 0) { out.push(i); break; }
    }
  }
  return out;
}
/* titik jalur yang tidak berada di sel terisi grid VGA (mis. di dalam dinding/kolom) — hanya bila ada isian */
function iaBadPoints(P) {
  const V = S.vga; if (!V || !V.filled || !P) return [];
  let any = false; for (let c = 0; c < V.filled.length; c++) if (V.filled[c]) { any = true; break; }
  if (!any) return [];
  const G = V.grid, out = [];
  P.forEach((p, i) => { const a = Math.floor((p[0] - G.x0) / G.s), b = Math.floor((p[1] - G.y0) / G.s); if (a < 0 || b < 0 || a >= G.w || b >= G.h || !V.filled[b * G.w + a]) out.push(i); });
  return out;
}
function iaWarnIssues(after) {
  const parts = [];
  if (IA.cross.length) parts.push(tr(`ruas ${IA.cross.map(i => (i + 1) + '–' + (i + 2)).join(', ')} menembus dinding`));
  if (IA.bad.length) parts.push(tr(`titik ${IA.bad.map(i => i + 1).join(', ')} berada di luar ruang yang terisi (mungkin di dalam dinding/kolom)`));
  if (parts.length) toast(tr('Perhatian: ') + parts.join('; ') + '. ' + tr('Seret titiknya di peta, klik ganda pada garis untuk menyisipkan titik di pintu, atau klik "🔧 Perbaiki otomatis".'), 'warn', 12000);
  else if (after) toast(tr('Jalur bebas masalah: tidak ada ruas yang menembus dinding.'), 'ok', 5000);
}

/* ---------- ubah jalur yang sudah jadi: seret titik, sisipkan, hapus, urungkan, perbaiki otomatis ---------- */
function iaEditable() {
  return !!(S.isoPath && S.isoPath.pts && !IA.building && !S.isoPathHide && !S.busy && !IA.suppress && ['select', 'isovist', 'isopath', 'pan'].includes(S.tool));
}
function iaPointAt(wx, wy) {
  if (!iaEditable()) return -1;
  const P = S.isoPath.pts, tol = 10 / S.view.k; let best = -1, bd = tol;
  for (let i = P.length - 1; i >= 0; i--) { const d = Math.hypot(P[i][0] - wx, P[i][1] - wy); if (d <= bd) { bd = d; best = i; } }
  return best;
}
function iaLegAt(wx, wy) {
  if (!iaEditable()) return null;
  const P = S.isoPath.pts, tol = 7 / S.view.k; let best = null, bd = tol;
  for (let i = 0; i + 1 < P.length; i++) {
    const r = Geo.ptSegDist(wx, wy, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]);
    if (r[0] <= bd) { bd = r[0]; best = { i, x: P[i][0] + (P[i + 1][0] - P[i][0]) * r[1], y: P[i][1] + (P[i + 1][1] - P[i][1]) * r[1] }; }
  }
  return best;
}
/* kursor di atas titik jalur: ubah kursor & petunjuk */
function iaHoverAt(wx, wy) {
  const i = IA.drag ? IA.drag.i : iaPointAt(wx, wy);
  if (i === IA.hover) return i >= 0;
  IA.hover = i;
  const cv = $('#map');
  if (i >= 0) {
    if (cv && !IA.drag) cv.style.cursor = 'grab';
    $('#hint').textContent = tr(`Titik ${i + 1}: seret untuk memindahkan · klik kanan atau Delete = hapus titik · klik ganda pada garis jalur = sisipkan titik.`);
  } else setTool(S.tool);
  requestDraw();
  return i >= 0;
}
function iaDragStart(i) {
  iaPause();
  IA.drag = { i, orig: S.isoPath.pts.map(p => [p[0], p[1]]), moved: false };
  const cv = $('#map'); if (cv) cv.style.cursor = 'grabbing';
}
function iaDragMove(wx, wy) {
  const D = IA.drag; if (!D) return;
  D.moved = true;
  S.isoPath.pts[D.i] = [wx, wy];
  IA.cross = iaCrossings(S.isoPath.pts); IA.bad = iaBadPoints(S.isoPath.pts);
  S.iso = Object.assign(Geo.isovist(wx, wy, iaWalls(), planBBox(), IA.gcache), { px: wx, py: wy }); S.isoHide = false;
  refreshSelection(); requestDraw();
}
function iaDragEnd() {
  const D = IA.drag; IA.drag = null; if (!D) return;
  if (!D.moved) {   // klik tanpa seret: tampilkan isovist titik itu
    const p = S.isoPath.pts[D.i];
    S.iso = Object.assign(Geo.isovist(p[0], p[1], iaWalls(), planBBox(), IA.gcache), { px: p[0], py: p[1] }); S.isoHide = false;
    status(tr(`Titik ${D.i + 1} dipilih. Seret untuk memindahkannya.`)); refreshSelection(); requestDraw(); return;
  }
  iaCommitEdit(D.orig, tr(`Titik ${D.i + 1} dipindah.`));
}
function iaCommitEdit(prev, msg, quiet) {
  IA.hist.push(prev); if (IA.hist.length > 100) IA.hist.shift();
  const before = IA.cross.length + IA.bad.length;
  const frac = IA.frames && IA.frames.length > 1 ? IA.k / (IA.frames.length - 1) : 0;
  iaPrepare(frac); iaShow(IA.k);
  const now = IA.cross.length + IA.bad.length;
  status(msg + ' ' + tr(`Jalur ${S.isoPath.pts.length} titik, ${fmt(IA.len)}${S.units ? ' ' + S.units : ''}.`));
  if (!quiet) { if (now) iaWarnIssues(); else if (before) iaWarnIssues(true); }
  refreshAll();
}
function iaInsertAt(wx, wy) {
  const L = iaLegAt(wx, wy); if (!L) return false;
  const prev = S.isoPath.pts.map(p => [p[0], p[1]]);
  S.isoPath.pts.splice(L.i + 1, 0, [L.x, L.y]);
  iaCommitEdit(prev, tr(`Titik baru disisipkan antara titik ${L.i + 1} dan ${L.i + 2} (sekarang titik ${L.i + 2}). Seret untuk memindahkannya.`));
  return true;
}
function iaDeletePoint(i) {
  const P = S.isoPath && S.isoPath.pts; if (!P || i < 0 || i >= P.length) return;
  if (P.length <= 2) { toast('Jalur butuh paling sedikit 2 titik: titik awal dan titik akhir.', 'warn'); return; }
  const prev = P.map(p => [p[0], p[1]]);
  P.splice(i, 1); IA.hover = -1; setTool(S.tool);
  iaCommitEdit(prev, tr(`Titik ${i + 1} dihapus.`));
}
function iaUndoEdit() {
  const prev = IA.hist.pop();
  if (!prev || !S.isoPath) { toast('Belum ada perubahan jalur yang bisa diurungkan.'); iaUI(); return; }
  S.isoPath.pts = prev;
  const frac = IA.frames && IA.frames.length > 1 ? IA.k / (IA.frames.length - 1) : 0;
  iaPrepare(frac); iaShow(IA.k);
  status(tr(`Perubahan jalur diurungkan (${IA.hist.length} langkah tersisa).`)); refreshAll();
}
/* perbaiki otomatis lewat isian grid VGA (Geo.fixPath di geom.js) */
function iaAutoFix() {
  const P = S.isoPath && S.isoPath.pts; if (!P || IA.building) return;
  iaPause();
  if (!IA.cross.length && !IA.bad.length) { toast('Tidak ada yang perlu diperbaiki: semua ruas bebas dinding.', 'ok'); return; }
  const V = S.vga; let any = false;
  if (V && V.filled) for (let c = 0; c < V.filled.length; c++) if (V.filled[c]) { any = true; break; }
  if (!any) { toast('Perbaikan otomatis mencari jalan lewat ruang yang terisi grid VGA. Isi ruang dulu (panel 2: Isi ruang), atau geser titiknya secara manual.', 'warn', 9000); return; }
  const prev = P.map(p => [p[0], p[1]]);
  const R = Geo.fixPath(P, V.grid, V.blocked, V.filled, iaWalls(), Math.max(2, 4 * V.grid.s));
  if (!R.moved.length && !R.fixed.length) {
    toast(tr(`Tidak bisa diperbaiki otomatis: tidak ada jalan lewat ruang yang terisi untuk ruas ${R.failed.map(i => (i + 1) + '–' + (i + 2)).join(', ')}. Isi ruang di kedua sisi, atau geser titiknya secara manual.`), 'warn', 10000);
    return;
  }
  S.isoPath.pts = R.pts;
  const bits = [];
  if (R.fixed.length) bits.push(tr(`${R.fixed.length} ruas dibelokkan lewat bukaan (${R.added.length} titik ditambahkan)`));
  if (R.moved.length) bits.push(tr(`${R.moved.length} titik dipindah keluar dari dinding/kolom`));
  if (R.failed.length) bits.push(tr(`${R.failed.length} ruas tidak bisa diperbaiki`));
  const msg = tr('Jalur diperbaiki: ') + bits.join('; ') + '. ' + tr('Klik ↶ Urungkan bila hasilnya tidak sesuai.');
  iaCommitEdit(prev, msg, true);
  toast(msg, IA.cross.length || IA.bad.length ? 'warn' : 'ok', 9000);
  if (IA.cross.length || IA.bad.length) setTimeout(() => iaWarnIssues(), 600);
}

function iaIso(k) {
  let I = IA.cache.get(k);
  if (I) return I;
  const f = IA.frames[k];
  I = Object.assign(Geo.isovist(f.x, f.y, iaWalls(), planBBox(), IA.gcache), { px: f.x, py: f.y, d: f.d, k, leg: f.leg });
  if (IA.cache.size < IA.MAX_CACHE) IA.cache.set(k, I);
  return I;
}
function iaShow(k) {
  if (!IA.frames) return;
  k = Math.max(0, Math.min(IA.frames.length - 1, k | 0));
  IA.k = k; S.iso = iaIso(k); S.isoHide = false;
  const sc = $('#iaScrub'); if (sc) sc.value = k;
  iaInfoLine(); iaChart(); requestDraw();
  const now = performance.now();
  if (!IA.playing || now - IA.selT > 400) { IA.selT = now; refreshSelection(); }
}
/* hitung isovist semua bingkai sedikit demi sedikit (untuk grafik), tanpa membuat layar macet */
function iaWarm() {
  const tok = ++IA.warmTok;
  const step = () => {
    if (tok !== IA.warmTok || !IA.frames) return;
    if (S.busy) { setTimeout(step, 300); return; }
    const K = IA.frames.length, t0 = performance.now();
    let k = 0;
    while (k < K && IA.cache.has(k)) k++;
    for (; k < K && IA.cache.size < IA.MAX_CACHE && performance.now() - t0 < 12; k++) if (!IA.cache.has(k)) iaIso(k);
    iaChart();
    if (k < K && IA.cache.size < IA.MAX_CACHE) setTimeout(step, 16);
  };
  setTimeout(step, 30);
}

/* ---------- putar ---------- */
function iaPlay() {
  if (IA.building) iaFinish();
  if (!IA.frames) { toast('Buat jalur dulu: klik "Buat jalur", lalu klik titik awal, titik jelajah, dan titik akhir.', 'warn', 7000); return; }
  if (IA.playing) { iaPause(); return; }
  const K = IA.frames.length - 1;
  if (IA.k >= K) IA.k = 0;
  IA.playing = true; IA.t0 = performance.now(); IA.k0 = IA.k;
  const tick = (now) => {
    if (!IA.playing) return;
    const k = IA.k0 + Math.floor((now - IA.t0) / 1000 * IA.FPS);
    if (k >= K) { iaShow(K); IA.played = true; iaPause(); status('Animasi selesai. Simpan sebagai GIF atau unduh data CSV.'); return; }
    if (k !== IA.k) iaShow(k);
    IA.raf = requestAnimationFrame(tick);
  };
  IA.raf = requestAnimationFrame(tick);
  iaUI();
}
function iaPause() {
  if (!IA.playing) return;
  IA.playing = false; cancelAnimationFrame(IA.raf);
  refreshSelection(); iaUI();
}
function iaRewind() { iaPause(); if (IA.frames) iaShow(0); }
function iaClear() {
  iaPause();
  IA.building = false; IA.pts = []; S.isoPath = null; IA.frames = null; IA.cache.clear(); S.iso = null; IA.warmTok++;
  IA.cross = []; IA.bad = []; IA.hist = []; IA.hover = -1; IA.drag = null;
  if (S.tool === 'isopath') setTool('select');
  refreshSelection(); iaUI(); requestDraw();
  status('Jalur isovist dihapus.');
}
function iaSpeedChanged() {
  if (!S.isoPath) return;
  const frac = IA.frames ? IA.k / Math.max(1, IA.frames.length - 1) : 0;
  iaPause(); S.isoPath.speed = iaSpeed(); iaPrepare(frac); iaShow(IA.k);
}
/* dipanggil saat garis dinding berubah, denah diganti, atau proyek dibuka */
function iaWallsChanged() {
  if (!IA) return;
  IA.walls = null; IA.gcache = {}; IA.cache.clear();
  if (S.isoPath && S.isoPath.pts && S.isoPath.pts.length > 1 && S.layers.length) { const f = IA.frames ? IA.k / Math.max(1, IA.frames.length - 1) : 0; iaPrepare(f); if (S.iso && IA.frames) S.iso = iaIso(IA.k); }
  else { IA.frames = null; }
  iaUI();
}
function iaReset() { if (!IA) return; iaPause(); IA.building = false; IA.pts = []; IA.frames = null; IA.cache.clear(); IA.walls = null; IA.gcache = {}; IA.warmTok++; IA.played = IA.saved = false; iaUI(); }

/* ---------- tampilan panel ---------- */
function iaInfoLine() {
  const el = $('#iaInfo'); if (!el) return;
  const u = S.units ? ' ' + S.units : '';
  if (IA.building) { el.textContent = tr(`Membuat jalur: ${IA.pts.length} titik. Klik ganda / Enter = titik akhir.`); return; }
  if (!IA.frames) { el.textContent = ''; return; }
  const K = IA.frames.length - 1, I = IA.cache.get(IA.k);
  el.textContent = tr(`Jalur ${S.isoPath.pts.length} titik · ${fmt(IA.len)}${u} · ${K + 1} bingkai (${fmt((K + 1) / IA.FPS, 1)} dtk) · bingkai ${IA.k + 1}: jarak ${fmt(IA.frames[IA.k].d)}${u}`) + (I ? tr(`, luas ${fmt(I.area)}${u ? u + '²' : ''}`) : '');
  const iss = [];
  if (IA.cross.length) iss.push(tr(`${IA.cross.length} ruas menembus dinding`));
  if (IA.bad.length) iss.push(tr(`${IA.bad.length} titik di luar ruang`));
  if (iss.length) el.textContent += ' · ⚠ ' + iss.join(' · ');
}
function iaUI() {
  if (!IA || !$('#iaMake')) return;
  const has = !!IA.frames;
  $('#iaDone').disabled = !(IA.building && IA.pts.length >= 2);
  $('#iaPlay').disabled = !has && !(IA.building && IA.pts.length >= 2);
  $('#iaPlay').textContent = IA.playing ? '⏸ Jeda' : '▶ Putar';
  $('#iaRewind').disabled = !has;
  $('#iaGif').disabled = !has; $('#iaCsv').disabled = !has; $('#iaClear').disabled = !has && !IA.building;
  const sc = $('#iaScrub'); sc.disabled = !has; sc.max = has ? IA.frames.length - 1 : 0; if (has) sc.value = IA.k;
  $('#iaChart').hidden = !has;
  $('#iaMake').classList.toggle('on', IA.building);
  const ed = $('#iaEdit');
  if (ed) { ed.hidden = !has; $('#iaUndoEdit').disabled = !IA.hist.length; $('#iaFix').disabled = !(IA.cross.length || IA.bad.length); $('#iaFix').classList.toggle('warnbtn', !!(IA.cross.length || IA.bad.length)); }
  iaInfoLine(); iaChart();
}
function iaChart() {
  const c = $('#iaChart'); if (!c || !IA.frames || c.hidden) return;
  const dpr = window.devicePixelRatio || 1, W = c.clientWidth || 260, H = 84;
  if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const K = IA.frames.length - 1, L = 34, R = 6, T = 14, B = 16;
  let amax = 0; const pts = [];
  for (const [k, I] of IA.cache) { pts.push([k, I.area]); if (I.area > amax) amax = I.area; }
  pts.sort((a, b) => a[0] - b[0]);
  const X = k => L + (W - L - R) * (K ? k / K : 0), Y = a => H - B - (H - T - B) * (amax ? a / amax : 0);
  g.font = '10px ' + getComputedStyle(document.body).fontFamily; g.fillStyle = '#687083'; g.textBaseline = 'top';
  g.fillText(tr('Luas isovist sepanjang jalur') + (S.units ? ' (' + S.units + '²)' : ''), L, 1);
  g.strokeStyle = '#d3d8e0'; g.lineWidth = 1; g.strokeRect(L + .5, T + .5, W - L - R - 1, H - T - B - 1);
  g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(fmt(amax, 0), L - 3, T + 2); g.fillText('0', L - 3, H - B);
  g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText('0', L, H - B + 3);
  g.textAlign = 'right'; g.fillText(fmt(IA.len, 1) + (S.units ? ' ' + S.units : ''), W - R, H - B + 3);
  if (pts.length > 1) {
    g.strokeStyle = '#0e7c86'; g.lineWidth = 1.5; g.beginPath();
    pts.forEach(([k, a], i) => i ? g.lineTo(X(k), Y(a)) : g.moveTo(X(k), Y(a))); g.stroke();
  }
  g.strokeStyle = '#ff7a00'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(IA.k), T); g.lineTo(X(IA.k), H - B); g.stroke();
  if (pts.length < K + 1) { g.fillStyle = '#9aa3b2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tr('menghitung…'), (L + W) / 2, (T + H - B) / 2); }
}

/* ---------- gambar jalur di peta ---------- */
function drawIsoPath(g, T, exporting) {
  if (!IA || IA.suppress) return;
  const building = IA.building && IA.pts.length;
  if (S.isoPathHide && !building) return;   // disembunyikan lewat Layer analisis
  const P = building ? IA.pts : (S.isoPath && S.isoPath.pts);
  if (!P || !P.length) return;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  // seluruh jalur (putus-putus); ruas yang menembus dinding: merah
  for (let i = 0; i + 1 < P.length; i++) {
    g.strokeStyle = !building && IA.cross.includes(i) ? '#e5484d' : '#ffb340'; g.lineWidth = 2; g.setLineDash([7, 5]);
    g.beginPath(); g.moveTo(T.X(P[i][0]), T.Y(P[i][1])); g.lineTo(T.X(P[i + 1][0]), T.Y(P[i + 1][1])); g.stroke();
  }
  g.setLineDash([]);
  // jejak yang sudah dilalui
  if (!building && IA.frames && !IA.drag) {
    const f = IA.frames[IA.k];
    g.strokeStyle = '#ff7a00'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(T.X(P[0][0]), T.Y(P[0][1]));
    for (let i = 1; i <= f.leg; i++) g.lineTo(T.X(P[i][0]), T.Y(P[i][1]));
    g.lineTo(T.X(f.x), T.Y(f.y)); g.stroke();
  }
  // garis bantu ke kursor saat membuat jalur
  if (building && S.tool === 'isopath' && mouse.inside && !exporting) {
    const q = P[P.length - 1];
    g.strokeStyle = 'rgba(255,179,64,.7)'; g.lineWidth = 1.5; g.setLineDash([3, 4]);
    g.beginPath(); g.moveTo(T.X(q[0]), T.Y(q[1])); g.lineTo(T.X(mouse.wx), T.Y(mouse.wy)); g.stroke(); g.setLineDash([]);
  }
  // penanda titik: hijau = awal, merah = akhir, oranye = titik jelajah
  g.font = '600 10px ' + getComputedStyle(document.body).fontFamily; g.textAlign = 'center'; g.textBaseline = 'middle';
  P.forEach((p, i) => {
    const last = !building && i === P.length - 1;
    const hot = !building && !exporting && (i === IA.hover || (IA.drag && IA.drag.i === i));
    if (!building && IA.bad.includes(i)) { g.strokeStyle = '#e5484d'; g.lineWidth = 3; g.beginPath(); g.arc(T.X(p[0]), T.Y(p[1]), 12, 0, 2 * Math.PI); g.stroke(); }
    if (hot) { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(T.X(p[0]), T.Y(p[1]), 14, 0, 2 * Math.PI); g.fill(); }
    g.fillStyle = i === 0 ? '#22a559' : last ? '#e5484d' : '#ffb340';
    g.beginPath(); g.arc(T.X(p[0]), T.Y(p[1]), hot ? 10 : 8, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#fff'; g.fillText(String(i + 1), T.X(p[0]), T.Y(p[1]) + .5);
  });
  g.restore();
}

/* ---------- data CSV ---------- */
async function iaCSV() {
  if (IA.building) iaFinish();
  if (!IA.frames) { toast('Buat jalur isovist dulu.', 'warn'); return; }
  iaPause();
  const K = IA.frames.length - 1, V = S.vga, vAttr = V && V.cellIdx && S.disp.vga.attr && V.attrs.has(S.disp.vga.attr) ? S.disp.vga.attr : null;
  const head = ['frame', 'time_s', 'distance', 'leg', 'x', 'y', 'Isovist Area', 'Isovist Perimeter', 'Isovist Compactness', 'Isovist Occlusivity', 'Isovist Max Radial', 'Isovist Min Radial', 'Isovist Drift Magnitude', 'Isovist Drift Angle'];
  if (vAttr) head.push('VGA: ' + vAttr);
  const rows = [head.map(h => /[",]/.test(h) ? '"' + h.replace(/"/g, '""') + '"' : h).join(',')];
  const ok = await withBusy('Menghitung isovist sepanjang jalur', async (prog) => {
    for (let k = 0; k <= K; k++) {
      if (Pool.cancelled) throw new Error('dibatalkan');
      const I = iaIso(k), f = IA.frames[k];
      const r = [k, num6(k / IA.FPS), num6(f.d), f.leg + 1, num6(f.x), num6(f.y), num6(I.area), num6(I.perimeter), num6(I.compactness), num6(I.occlusivity), num6(I.maxRadial), num6(I.minRadial), num6(I.drift), num6(I.driftAngle)];
      if (vAttr) { const c = cellAt(f.x, f.y), fi = c >= 0 ? V.cellIdx[c] : -1; r.push(fi >= 0 ? num6(V.attrs.get(vAttr)[fi]) : ''); }
      rows.push(r.join(','));
      if (k % 25 === 0) { prog(k / (K + 1), tr(`Bingkai ${k + 1} dari ${K + 1}`)); await new Promise(res => setTimeout(res, 0)); }
    }
  });
  if (!ok) return;
  const name = baseName().replace(/_\w+$/, '') + '_isovist_jalur.csv';
  download(name, '﻿' + rows.join('\n'), 'text/csv');
  IA.saved = true;
  logRun('isoPath', { points: S.isoPath.pts.length, length: IA.len, speed: S.isoPath.speed, frames: K + 1, output: 'csv' });
  toast(tr(`Data diunduh: ${name} (${K + 1} baris). Kolom sama dengan properti isovist VGA, jadi bisa dicek dengan alat isovist di titik yang sama.`), 'ok', 8000);
}

/* ---------- gambar bingkai (GIF & laporan) ---------- */
function iaView(W) {
  const bb0 = contentBBox() || planBBox();
  const P = S.isoPath.pts;
  const bb = { x0: Math.min(bb0.x0, ...P.map(p => p[0])), y0: Math.min(bb0.y0, ...P.map(p => p[1])), x1: Math.max(bb0.x1, ...P.map(p => p[0])), y1: Math.max(bb0.y1, ...P.map(p => p[1])) };
  const bw = Math.max(bb.x1 - bb.x0, 1e-6), bh = Math.max(bb.y1 - bb.y0, 1e-6);
  const pad = Math.round(W * 0.03), top = Math.round(W * 0.06), bot = Math.round(W * 0.07);
  let H = Math.round((W - 2 * pad) * bh / bw) + top + bot + 2 * pad;
  H = Math.max(Math.round(W * 0.5), Math.min(Math.round(W * 1.25), H)); H += H % 2;
  const k = Math.min((W - 2 * pad) / bw, (H - top - bot - 2 * pad) / bh);
  return { W, H, top, bot, view: { cx: (bb.x0 + bb.x1) / 2, cy: (bb.y0 + bb.y1) / 2 + (bot - top) / 2 / k, k } };
}
function iaBackground(V, title) {
  const c = document.createElement('canvas'); c.width = V.W; c.height = V.H;
  const g = c.getContext('2d');
  const save = { iso: S.iso, cmp: S.compare.on, sel: new Set(S.sel), psel: new Set(S.planSel), sup: IA.suppress };
  try {
    S.iso = null; S.compare.on = false; S.sel.clear(); S.planSel.clear(); IA.suppress = true;
    renderScene(g, V.W, V.H, V.view, true);
  } finally {
    S.iso = save.iso; S.compare.on = save.cmp; IA.suppress = save.sup;
    save.sel.forEach(v => S.sel.add(v)); save.psel.forEach(v => S.planSel.add(v));
  }
  const font = getComputedStyle(document.body).fontFamily, s = V.W / 800;
  // judul
  g.fillStyle = 'rgba(255,255,255,.94)'; g.fillRect(0, 0, V.W, V.top);
  g.fillStyle = '#1b2230'; g.font = `600 ${Math.round(17 * s)}px ${font}`; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillText(title, Math.round(12 * s), V.top / 2);
  // skala
  const T = makeT(V.W, V.H, V.view), len = niceNum(160 * s / V.view.k), px = len * V.view.k, sx = V.W - px - 20 * s, sy = V.H - 22 * s;
  g.fillStyle = 'rgba(255,255,255,.94)'; roundRect(g, sx - 10 * s, sy - 26 * s, px + 20 * s, 40 * s, 6 * s); g.fill();
  g.fillStyle = '#1b2230'; g.fillRect(sx, sy, px, 6 * s); g.fillStyle = '#fff'; g.fillRect(sx + px / 2, sy + 1.2 * s, px / 2 - 1.2 * s, 3.6 * s);
  g.fillStyle = '#1b2230'; g.font = `${Math.round(13 * s)}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'bottom';
  g.fillText(fmt(len) + (S.units ? ' ' + S.units : ''), sx + px / 2, sy - 3 * s);
  return { c, T };
}
function iaDrawFrame(g, T, k, V, opt) {
  const s = V.W / 800, I = iaIso(k), f = IA.frames[k], P = S.isoPath.pts;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  // isovist
  g.beginPath(); I.pts.forEach((p, i) => i ? g.lineTo(T.X(p[0]), T.Y(p[1])) : g.moveTo(T.X(p[0]), T.Y(p[1]))); g.closePath();
  g.fillStyle = 'rgba(255,179,64,.30)'; g.fill(); g.strokeStyle = '#ff9f1c'; g.lineWidth = 1.6 * s; g.stroke();
  // jalur & jejak
  if (opt.trail) {
    g.strokeStyle = '#ffd08a'; g.lineWidth = 1.6 * s; g.setLineDash([6 * s, 5 * s]);
    g.beginPath(); P.forEach((p, i) => i ? g.lineTo(T.X(p[0]), T.Y(p[1])) : g.moveTo(T.X(p[0]), T.Y(p[1]))); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#ff7a00'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(T.X(P[0][0]), T.Y(P[0][1]));
    for (let i = 1; i <= f.leg; i++) g.lineTo(T.X(P[i][0]), T.Y(P[i][1]));
    g.lineTo(T.X(f.x), T.Y(f.y)); g.stroke();
    [[P[0], '#22a559'], [P[P.length - 1], '#e5484d']].forEach(([p, col]) => { g.fillStyle = col; g.beginPath(); g.arc(T.X(p[0]), T.Y(p[1]), 5 * s, 0, 2 * Math.PI); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.2 * s; g.stroke(); });
  }
  // titik pengamat + arah drift
  g.strokeStyle = '#ff9f1c'; g.lineWidth = 1.2 * s; g.setLineDash([4 * s, 3 * s]);
  g.beginPath(); g.moveTo(T.X(f.x), T.Y(f.y)); g.lineTo(T.X(I.centroid[0]), T.Y(I.centroid[1])); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#ff7a00'; g.beginPath(); g.arc(T.X(f.x), T.Y(f.y), 6 * s, 0, 2 * Math.PI); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2 * s; g.stroke();
  // keterangan
  if (opt.info) {
    const font = getComputedStyle(document.body).fontFamily, u = S.units ? ' ' + S.units : '';
    const t1 = tr(`Bingkai ${k + 1}/${IA.frames.length} · ${fmt(k / IA.FPS, 1)} dtk · jarak ${fmt(f.d, 1)}${u}`);
    const t2 = tr(`Luas isovist ${fmt(I.area, 1)}${u ? u + '²' : ''} · keliling ${fmt(I.perimeter, 1)}${u} · kekompakan ${fmt(I.compactness, 2)}`);
    g.font = `${Math.round(12.5 * s)}px ${font}`;
    const w = Math.max(g.measureText(t1).width, g.measureText(t2).width) + 20 * s, x = 10 * s, y = V.H - 46 * s;
    g.fillStyle = 'rgba(20,24,33,.86)'; roundRect(g, x, y, w, 38 * s, 6 * s); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText(t1, x + 10 * s, y + 5 * s); g.fillText(t2, x + 10 * s, y + 20 * s);
  }
  g.restore();
}
function iaMapTitle() {
  const A = S.active, d = S.disp[A];
  return tr('Animasi isovist') + ' — ' + (A === 'vga' && S.vga && d.attr ? d.attr : tr('Denah'));
}
/* rencana GIF: bingkai yang diambil, jeda, dan ukuran */
function iaGifPlan(W) {
  const V = iaView(W), n = IA.frames.length;
  const maxF = Math.max(2, Math.min(IA.MAX_GIF_FRAMES, Math.floor(IA.PIX_BUDGET / (V.W * V.H))));
  const m = Math.max(1, Math.ceil(n / maxF));
  const ks = []; for (let k = 0; k < n; k += m) ks.push(k);
  if (ks[ks.length - 1] !== n - 1) ks.push(n - 1);
  const delay = Math.min(200, Math.round(100 / IA.FPS * m));
  return { V, ks, m, maxF, delay, secs: ks.length * delay / 100 };
}

/* ---------- simpan GIF ---------- */
async function iaGif() {
  if (IA.building) iaFinish();
  if (!IA.frames) { toast('Buat jalur isovist dulu.', 'warn'); return; }
  iaPause();
  const n = IA.frames.length, u = S.units ? ' ' + S.units : '';
  const html = `<p>${tr(`Jalur ${S.isoPath.pts.length} titik, panjang ${fmt(IA.len)}${u}, kecepatan ${fmtDec(S.isoPath.speed)}${u}/dtk → ${n} bingkai (${fmt(n / IA.FPS, 1)} detik pada 10 bingkai/detik).`)}</p>
    <div class="row"><label>${tr('Lebar gambar')}</label><select id="iaGW"><option value="480">480 px</option><option value="640" selected>640 px</option><option value="800">800 px</option></select></div>
    <label class="chk"><input type="checkbox" id="iaGTrail" checked> ${tr('Tampilkan jalur dan jejak')}</label>
    <label class="chk"><input type="checkbox" id="iaGInfo" checked> ${tr('Tampilkan keterangan (jarak, luas isovist)')}</label>
    <p class="tip small" id="iaGPlan"></p>
    <p class="tip small">${tr('Batas aman agar browser tidak kehabisan memori: paling banyak 400 bingkai dan ±160 juta piksel per GIF (lebar × tinggi × jumlah bingkai), berkas ≤ 48 MB. Bila jalur lebih panjang, bingkai diambil setiap beberapa langkah dan jeda tiap bingkai diperpanjang, sehingga lama animasi tetap sesuai kecepatan berjalan.')}</p>`;
  const showPlan = () => {
    const el = $('#iaGPlan'); if (!el) return;
    const p = iaGifPlan(+$('#iaGW').value);
    el.textContent = tr(`GIF: ${p.V.W} × ${p.V.H} px, ${p.ks.length} bingkai, ±${fmt(p.secs, 1)} detik`) + (p.m > 1 ? tr(` (diambil setiap ${p.m} bingkai karena batas ${p.maxF} bingkai untuk ukuran ini)`) : '') + '.';
  };
  setTimeout(() => { showPlan(); const s = $('#iaGW'); if (s) s.onchange = showPlan; }, 0);
  const v = await ask(tr('Simpan animasi isovist (GIF)'), html, [{ label: 'Batal', value: null }, { label: 'Buat GIF', value: 'go', kind: 'primary' }]);
  if (v !== 'go') return;
  const opt = { trail: $('#iaGTrail').checked, info: $('#iaGInfo').checked };
  const plan = iaGifPlan(+$('#iaGW').value), V = plan.V;
  let blob = null, bytes = 0;
  const ok = await withBusy('Membuat GIF animasi isovist', async (prog) => {
    prog(0, tr('Menggambar latar peta'));
    const bg = iaBackground(V, iaMapTitle());
    const fc = document.createElement('canvas'); fc.width = V.W; fc.height = V.H;
    const g = fc.getContext('2d', { willReadFrequently: true });
    const render = k => { g.drawImage(bg.c, 0, 0); iaDrawFrame(g, bg.T, k, V, opt); return g.getImageData(0, 0, V.W, V.H).data; };
    // palet dari bingkai awal, tengah, akhir
    prog(0.02, tr('Menyusun palet warna (median cut)'));
    const ks = plan.ks, samples = [ks[0], ks[ks.length >> 1], ks[ks.length - 1]].map(k => render(k).slice());
    const P = Geo.gifPalette(samples, 256, 2), toIdx = Geo.gifIndexer(P.pal, P.n);
    const Wr = Geo.GifWriter(V.W, V.H, P.pal, P.n, { loop: true });
    const idx = new Uint8Array(V.W * V.H);
    for (let i = 0; i < ks.length; i++) {
      if (Pool.cancelled) throw new Error('dibatalkan');
      toIdx(render(ks[i]), idx);
      Wr.frame(idx, plan.delay);
      if (Wr.size > IA.MAX_GIF_BYTES) throw new Error(tr(`GIF melebihi ${fmtBytes(IA.MAX_GIF_BYTES)} pada bingkai ${i + 1}. Pilih lebar gambar lebih kecil atau jalur lebih pendek.`));
      prog((i + 1) / ks.length, tr(`Bingkai ${i + 1} dari ${ks.length} · ${fmtBytes(Wr.size)}`));
      await new Promise(res => setTimeout(res, 0));
    }
    const parts = Wr.finish(); bytes = Wr.size;
    blob = new Blob(parts, { type: 'image/gif' });
  }, { note: tr(`${plan.ks.length} bingkai · ${V.W} × ${V.H} px`) });
  if (!ok || !blob) return;
  const name = baseName().replace(/_\w+$/, '') + '_animasi_isovist.gif';
  download(name, blob);
  IA.saved = true;
  logRun('isoPath', { points: S.isoPath.pts.length, length: IA.len, speed: S.isoPath.speed, frames: n, output: 'gif', gifFrames: plan.ks.length, width: V.W, height: V.H, step: plan.m, delay: plan.delay });
  toast(tr(`GIF diunduh: ${name} (${plan.ks.length} bingkai, ${V.W} × ${V.H} px, ${fmtBytes(bytes)}, ±${fmt(plan.secs, 1)} detik).`), 'ok', 9000);
}

/* gambar diam untuk laporan: jalur + isovist di beberapa bingkai (warna berbeda) */
function iaStill(W, marks) {
  const V = iaView(W), bg = iaBackground(V, iaMapTitle());
  const g = bg.c.getContext('2d'), T = bg.T, s = W / 800, P = S.isoPath.pts;
  for (const [k, col] of marks) {
    const I = iaIso(k);
    g.beginPath(); I.pts.forEach((p, i) => i ? g.lineTo(T.X(p[0]), T.Y(p[1])) : g.moveTo(T.X(p[0]), T.Y(p[1]))); g.closePath();
    g.fillStyle = col + '33'; g.fill(); g.strokeStyle = col; g.lineWidth = 2 * s; g.stroke();
  }
  g.strokeStyle = '#ff7a00'; g.lineWidth = 3 * s; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); P.forEach((p, i) => i ? g.lineTo(T.X(p[0]), T.Y(p[1])) : g.moveTo(T.X(p[0]), T.Y(p[1]))); g.stroke();
  g.font = `600 ${Math.round(11 * s)}px ` + getComputedStyle(document.body).fontFamily; g.textAlign = 'center'; g.textBaseline = 'middle';
  P.forEach((p, i) => { g.fillStyle = i === 0 ? '#22a559' : i === P.length - 1 ? '#e5484d' : '#ff9f1c'; g.beginPath(); g.arc(T.X(p[0]), T.Y(p[1]), 9 * s, 0, 2 * Math.PI); g.fill(); g.fillStyle = '#fff'; g.fillText(String(i + 1), T.X(p[0]), T.Y(p[1]) + .5); });
  for (const [k, col] of marks) { const f = IA.frames[k]; g.fillStyle = col; g.beginPath(); g.arc(T.X(f.x), T.Y(f.y), 7 * s, 0, 2 * Math.PI); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2 * s; g.stroke(); }
  return { url: bg.c.toDataURL('image/png'), w: V.W, h: V.H };
}
/* ringkasan semua bingkai (laporan & kesimpulan); null bila belum ada jalur */
function iaSummary(maxN) {
  if (!S.isoPath || !IA.frames || !segsByRole('wall').length) return null;
  const n = IA.frames.length, m = Math.max(1, Math.ceil(n / (maxN || 1500))), rows = [];
  for (let k = 0; k < n; k += m) rows.push(iaIso(k));
  if (rows[rows.length - 1].k !== n - 1) rows.push(iaIso(n - 1));
  return { rows, n, step: m, len: IA.len, speed: S.isoPath.speed, pts: S.isoPath.pts.length, dl: IA.dl, cross: IA.cross.slice() };
}

/* ---------- penjelasan (i) ---------- */
INFO.isoAnim = ['Animasi isovist — bidang pandang sambil berjalan', `<p><b>Singkatnya:</b> Anda menentukan rute berjalan di denah; aplikasi menggambar <b>isovist</b> (semua yang terlihat) di setiap langkah. Terlihat kapan pandangan "terbuka" (mis. saat masuk aula) dan kapan "tertutup" (koridor sempit). Gagasan ini dikenal sebagai <i>serial vision</i> (Cullen 1961) dan medan isovist (Benedikt 1979; Turner dkk. 2001).</p>
  <h4>Tahapan</h4><ol><li><b>Buat jalur</b>: klik titik awal (hijau), titik-titik jelajah (oranye), lalu klik ganda / Enter di titik akhir (merah). Backspace = hapus titik terakhir, Esc = batal. Jumlah titik tidak dibatasi.</li><li><b>Putar</b> ▶ atau geser penggeser untuk melihat bingkai mana pun. Grafik menunjukkan luas isovist sepanjang jalur.</li><li><b>Simpan GIF</b> untuk presentasi dan <b>Data CSV</b> untuk diperiksa atau diolah.</li></ol>
  <h4>Metode (bisa diperiksa)</h4><ul><li>Jalur = garis patah melalui titik-titik yang diklik; panjang L = jumlah panjang ruas.</li><li>Bingkai ke-k berada di jarak d<sub>k</sub> = min(k·Δ, L) dari titik awal, dengan Δ = kecepatan ÷ 10 (10 bingkai per detik). Contoh: berjalan 1,4 m/dtk → satu bingkai setiap 0,14 m.</li><li>Isovist setiap bingkai dihitung <b>eksak</b> dengan algoritma yang sama dengan alat isovist titik dan properti isovist VGA: sinar ke setiap ujung dinding (± 10⁻⁶ rad), titik tumbukan terdekat menjadi poligon; luas dengan rumus shoelace; kekompakan = 4πA/P²; oklusivitas = panjang tepi yang tidak berimpit dengan dinding; drift = jarak dan arah ke titik berat.</li><li>Ruas jalur yang menembus dinding ditandai merah, karena orang tidak bisa berjalan menembus dinding. Bila grid VGA sudah diisi, titik yang berada di luar ruang terisi (mis. di dalam dinding atau kolom) diberi lingkaran merah.</li></ul>
  <h4>Mengubah jalur yang sudah jadi</h4><ul><li><b>Seret</b> titik di peta untuk memindahkannya. Isovist di titik itu dan warna ruas langsung diperbarui.</li><li><b>Klik ganda</b> pada garis jalur = sisipkan titik baru, mis. di pintu agar jalur tidak menembus dinding.</li><li><b>Klik kanan</b> pada titik (atau arahkan kursor lalu tekan Delete) = hapus titik.</li><li><b>↶ Urungkan</b> membatalkan perubahan terakhir.</li><li><b>🔧 Perbaiki otomatis</b> (butuh isian grid VGA): (1) titik di luar ruang terisi dipindah ke pusat sel terisi terdekat; (2) untuk setiap ruas yang menembus dinding dicari rute terpendek lewat sel terisi (A*, 8 tetangga, tidak menembus dinding, aturan yang sama dengan isian VGA); (3) rute diluruskan: dari titik sekarang langsung ke titik rute terjauh yang bisa dicapai lurus tanpa menyentuh dinding. Titik-titik belok itu disisipkan ke jalur. Kode: <code>Geo.fixPath</code>, <code>Geo.gridRoute</code>, <code>Geo.pullString</code> di <code>geom.js</code>. Ruas yang tidak punya jalan (ruang belum diisi atau tertutup) dilaporkan, tidak dipaksa.</li></ul>
  <h4>Validasi</h4><ul><li>Kolom CSV memakai nama yang sama dengan kolom VGA (<code>Isovist Area</code>, dst.). Klik alat Isovist di koordinat x, y dari CSV → angkanya sama persis.</li><li>Bila peta VGA sudah ada, CSV juga memuat nilai atribut VGA yang sedang tampil di sel tempat pengamat berdiri.</li></ul>
  <h4>Batas GIF</h4><p>Paling banyak 400 bingkai dan ±160 juta piksel (lebar × tinggi × bingkai), berkas ≤ 48 MB, agar browser tidak kehabisan memori. Jalur panjang tetap bisa disimpan: bingkai diambil setiap beberapa langkah dan jedanya diperpanjang. Warna GIF: 256 warna (median cut); bingkai berikutnya hanya menyimpan bagian yang berubah (kompresi LZW).</p>`];

/* ---------- inisialisasi ---------- */
function iaSpeedOptions() {
  const sp = $('#iaSpeed'); if (!sp) return;
  const cur = sp.value || '1.4';
  sp.innerHTML = IA_SPEEDS.map(([v, l]) => `<option value="${v}"${String(v) === cur ? ' selected' : ''}>${l}</option>`).join('');
}
function iaInit() {
  if (!$('#iaMake')) return;
  const sp = $('#iaSpeed');
  iaSpeedOptions();
  $('#iaMake').onclick = () => { if (IA.building) iaFinish(); else iaStart(); };
  $('#iaDone').onclick = () => iaFinish();
  $('#iaPlay').onclick = iaPlay;
  $('#iaRewind').onclick = iaRewind;
  $('#iaGif').onclick = iaGif;
  $('#iaCsv').onclick = iaCSV;
  $('#iaClear').onclick = iaClear;
  $('#iaFix').onclick = iaAutoFix;
  $('#iaUndoEdit').onclick = iaUndoEdit;
  sp.addEventListener('change', iaSpeedChanged);
  $('#iaScrub').addEventListener('input', e => { iaPause(); iaShow(+e.target.value); });
  window.addEventListener('resize', () => iaChart());
  iaUI();
}
iaInit();
