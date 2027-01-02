/* =====================================================================
 * bagian 15: MULAI DI SINI — pemandu awal untuk mahasiswa pemula
 *   1. "Mau menganalisis apa?"  → VGA / Axial / Segmen / Isovist / UPM
 *   2. "Gambar yang dibutuhkan" → penjelasan + tombol (buka DXF, contoh, OSM, gambar sendiri)
 *   3. Kartu "Tujuan Anda" di panel kiri: daftar langkah dengan tanda ✔ dan sorotan oranye.
 *   Jalan lain: "Saya sudah punya gambar DXF" → buka file → aplikasi menyarankan analisis yang cocok.
 * Juga di sini: dialog Tentang (kredit, lisensi) dan penjelasan (i) deteksi perangkat.
 * ===================================================================== */
var GOAL = { kind: null, read: {}, afterImport: 0, sig: '' };
try { const g = localStorage.getItem('sr_goal'); if (g) GOAL.kind = g; } catch (e) { /* tanpa localStorage */ }

/* gambar kecil (SVG) untuk setiap jenis analisis */
var GOAL_ART = {
  vga: '<svg viewBox="0 0 120 72"><rect x="6" y="6" width="108" height="60" rx="3" fill="#1d2433" stroke="#c9d2e0" stroke-width="2"/><path d="M60 6v24M60 44v22M6 36h30M48 36h12" stroke="#c9d2e0" stroke-width="2"/>' +
    [...Array(40)].map((_, i) => { const x = 12 + (i % 10) * 10.2, y = 13 + Math.floor(i / 10) * 13.5, d = Math.hypot(x - 60, y - 37) / 55; const c = d < .25 ? '#e5484d' : d < .45 ? '#f59e0b' : d < .65 ? '#22c55e' : '#3b82f6'; return `<rect x="${x}" y="${y}" width="7" height="7" rx="1.5" fill="${c}"/>`; }).join('') + '</svg>',
  axial: '<svg viewBox="0 0 120 72"><rect width="120" height="72" rx="6" fill="#1d2433"/><path d="M8 20L112 30" stroke="#e5484d" stroke-width="4"/><path d="M14 60L106 50" stroke="#f59e0b" stroke-width="4"/><path d="M40 6L34 68" stroke="#22c55e" stroke-width="4"/><path d="M84 8L92 66" stroke="#3b82f6" stroke-width="4"/></svg>',
  seg: '<svg viewBox="0 0 120 72"><rect width="120" height="72" rx="6" fill="#1d2433"/><g stroke-width="4" stroke-linecap="round"><path d="M8 24H40" stroke="#3b82f6"/><path d="M40 24H80" stroke="#e5484d"/><path d="M80 24H112" stroke="#f59e0b"/><path d="M8 52H40" stroke="#22c55e"/><path d="M40 52H80" stroke="#f59e0b"/><path d="M80 52H112" stroke="#3b82f6"/><path d="M40 6V24" stroke="#22c55e"/><path d="M40 24V52" stroke="#f59e0b"/><path d="M80 24V52" stroke="#e5484d"/><path d="M80 52V68" stroke="#3b82f6"/></g><g fill="#fff"><circle cx="40" cy="24" r="3"/><circle cx="80" cy="24" r="3"/><circle cx="40" cy="52" r="3"/><circle cx="80" cy="52" r="3"/></g></svg>',
  iso: '<svg viewBox="0 0 120 72"><rect x="6" y="6" width="108" height="60" rx="3" fill="#1d2433" stroke="#c9d2e0" stroke-width="2"/><path d="M60 6v20M60 46v20" stroke="#c9d2e0" stroke-width="2"/><path d="M30 44L6 6h54v20L114 10v52L60 50v16H6z" fill="#ffb340" fill-opacity=".35" stroke="#ffb340" stroke-width="1.5"/><path d="M18 58L30 44 48 40 72 30" stroke="#ff7a00" stroke-width="2" stroke-dasharray="4 3" fill="none"/><circle cx="30" cy="44" r="4" fill="#ff7a00" stroke="#fff"/></svg>',
  upm: '<svg viewBox="0 0 120 72"><rect width="120" height="72" rx="6" fill="#1d2433"/><path d="M14 60H110M14 60V8" stroke="#8a95a8" stroke-width="1.5"/><path d="M18 56L106 14" stroke="#e5484d" stroke-width="2.5"/>' +
    [[24, 50], [34, 48], [40, 40], [52, 42], [58, 34], [70, 30], [76, 33], [88, 22], [96, 20], [102, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#22d3ee"/>`).join('') + '</svg>'
};
var wallsN = () => segsByRole('wall').length / 4, axialN = () => segsByRole('axial').length / 4;
var GOALS = {   // var: coachApply (bagian 11) memanggil goalRender sebelum modul ini dimuat
  vga: {
    title: 'VGA — bidang pandang di dalam bangunan',
    q: 'Dari titik mana ruang paling mudah terlihat? Di mana orang cenderung berkumpul atau melintas?',
    ex: 'Contoh: rumah, sekolah, galeri, mal, rumah sakit, alun-alun.',
    need: 'Denah dengan garis DINDING',
    needList: ['Garis dinding, kolom, dan penghalang lain di satu layer (mis. DINDING). Pintu dibiarkan terbuka — jangan ditutup garis.', 'Simpan dari CAD sebagai DXF (AutoCAD: Save As → DXF). Sebaiknya satuan meter.', 'Perabot, teks, dan arsiran boleh ikut; nanti diberi peran "Abaikan".'],
    actions: [['open', 'Buka DXF denah saya'], ['sample:gallery', 'Pakai contoh denah galeri'], ['draw:wall', 'Gambar dinding sendiri']],
    ok: () => wallsN() > 0, panel: 'stepVGA',
    steps: [
      { t: 'Siapkan denah', d: 'Buka DXF denah Anda, atau pakai contoh denah galeri.', done: () => S.layers.length > 0, p: 'stepPlan', el: '#dropZone' },
      { t: 'Tandai garis dinding', d: 'Panel 1: pastikan layer dinding berperan "Dinding". Teks dan perabot: "Abaikan".', done: () => wallsN() > 0, p: 'stepPlan', el: '#layerList' },
      { t: 'Buat jaring titik (grid)', d: 'Panel 2: isi ukuran sel (mulai 0,5 m), lalu klik Terapkan.', done: () => !!S.vga, p: 'stepVGA', el: '#btnGrid' },
      { t: 'Isi ruang', d: 'Klik "Isi ruang", lalu klik di dalam setiap ruangan yang ingin dianalisis.', done: () => countFilled() > 0, p: 'stepVGA', el: '[data-tool="fill"]' },
      { t: 'Jalankan VGA', d: 'Klik ▶ Jalankan VGA dan tunggu sampai selesai.', done: () => stepDone('stepVGA'), p: 'stepVGA', el: '#btnRunVGA' },
      { t: 'Baca hasil', d: 'Merah = paling mudah terlihat dari seluruh bangunan. Baca kartu Kesimpulan; klik (i) di sebelah Atribut untuk arti hasilnya.', done: () => !!GOAL.read.vga, read: true, el: '#conclCard' },
      { t: 'Isovist titik', d: 'Saran: klik "Coba isovist" di panel 2, lalu klik satu titik penting (mis. pintu masuk atau sel merah) untuk melihat bidang pandangnya.', done: () => !!S.iso || (S.runs || []).some(r => r.type === 'iso'), opt: true, p: 'stepVGA', el: '#nxIso' },
      { t: 'Animasi isovist pergerakan', d: 'Saran: gambar rute orang bergerak di dalam ruang (titik awal → jelajah → akhir), putar animasinya, lalu simpan GIF.', done: () => !!(S.isoPath && S.isoPath.pts), opt: true, p: 'stepVGA', el: '#iaMake' },
      { t: 'J-graph kedalaman ruang', d: 'Saran: klik "Kenali ruang", periksa nomor ruang di peta, lalu "Pilih ruang 1" dan klik ruang awal (mis. ruang masuk). Klik "Lihat J-graph".', done: () => typeof JG !== 'undefined' && JG.root >= 0 && jgValid(), opt: true, p: 'stepVGA', el: '#jgDetect' },
      { t: 'Laporan A4', d: 'Laporan → Cetak laporan (A4): peta, rumus, validasi, dan kesimpulan.', done: () => !!(typeof RP !== 'undefined' && RP.html), opt: true, el: '#btnReport' }
    ]
  },
  iso: {
    title: 'Isovist — apa yang terlihat dari satu titik dan sepanjang jalan',
    q: 'Apa saja yang terlihat dari tempat saya berdiri? Bagaimana pandangan berubah saat saya berjalan?',
    ex: 'Contoh: menilai pintu masuk, lobi, atau rute pengunjung museum.',
    need: 'Denah dengan garis DINDING (sama seperti VGA)',
    needList: ['Cukup garis dinding — tidak perlu grid VGA.', 'Simpan dari CAD sebagai DXF; sebaiknya satuan meter.'],
    actions: [['open', 'Buka DXF denah saya'], ['sample:gallery', 'Pakai contoh denah galeri'], ['draw:wall', 'Gambar dinding sendiri']],
    ok: () => wallsN() > 0, panel: 'stepVGA',
    steps: [
      { t: 'Siapkan denah', d: 'Buka DXF denah Anda, atau pakai contoh denah galeri.', done: () => S.layers.length > 0, p: 'stepPlan', el: '#dropZone' },
      { t: 'Tandai garis dinding', d: 'Panel 1: layer dinding berperan "Dinding".', done: () => wallsN() > 0, p: 'stepPlan', el: '#layerList' },
      { t: 'Lihat isovist satu titik', d: 'Pilih alat Isovist di kanan peta, lalu klik satu titik di dalam ruang. Area oranye = yang terlihat dari titik itu.', done: () => !!S.iso || !!S.isoPath, el: '[data-tool="isovist"]' },
      { t: 'Buat jalur jelajah', d: 'Panel 2 → Animasi isovist → Buat jalur: klik titik awal, titik-titik jelajah, lalu klik ganda di titik akhir.', done: () => !!S.isoPath, p: 'stepVGA', el: '#iaMake' },
      { t: 'Putar animasi', d: 'Klik ▶ Putar. Perhatikan grafik luas bidang pandang di bawahnya.', done: () => IA.played, p: 'stepVGA', el: '#iaPlay' },
      { t: 'Simpan GIF / data', d: 'Simpan GIF untuk presentasi dan data CSV untuk diperiksa.', done: () => IA.saved, p: 'stepVGA', el: '#iaGif' }
    ]
  },
  axial: {
    title: 'Axial — keterhubungan jalan dan koridor',
    q: 'Jalan atau koridor mana yang paling terhubung dengan semua jalan lain?',
    ex: 'Contoh: kampung, kawasan permukiman, koridor di dalam gedung.',
    need: 'Garis AXIAL',
    needList: ['Garis axial = garis lurus terpanjang yang menembus ruang terbuka (jalan, gang, koridor), sesedikit mungkin, saling berpotongan di persimpangan.', 'Gambar di layer sendiri (mis. AXIAL) lalu simpan sebagai DXF — atau gambar langsung di aplikasi.'],
    actions: [['open', 'Buka DXF garis axial saya'], ['sample:town', 'Pakai contoh jaringan jalan'], ['draw:axial', 'Gambar garis axial sendiri']],
    ok: () => axialN() > 0, panel: 'stepAxial',
    steps: [
      { t: 'Siapkan garis axial', d: 'Buka DXF garis axial, gambar sendiri (✎ Gambar garis axial), atau pakai contoh jalan.', done: () => S.layers.length > 0, p: 'stepPlan', el: '#dropZone' },
      { t: 'Tandai layer garis', d: 'Panel 1: peran layer garis = "Axial / As jalan".', done: () => axialN() > 0, p: 'stepPlan', el: '#layerList' },
      { t: 'Unlink jalan layang (bila ada)', d: 'Panel 3 → ✂ Pilih 2 garis: untuk garis yang berpotongan di gambar tetapi tidak tersambung di kenyataan.', done: () => S.links.length > 0, opt: true, p: 'stepAxial', el: '#btnLinkTool' },
      { t: 'Jalankan analisis axial', d: 'Panel 3: klik ▶ Jalankan analisis axial.', done: () => stepDone('stepAxial'), p: 'stepAxial', el: '#btnRunAxial' },
      { t: 'Baca hasil', d: 'Merah = garis paling terhubung (Integration). Baca kartu Kesimpulan dan klik (i) di sebelah Atribut.', done: () => !!GOAL.read.axial, read: true, el: '#conclCard' },
      { t: 'Laporan A4', d: 'Laporan → Cetak laporan (A4).', done: () => !!(typeof RP !== 'undefined' && RP.html), opt: true, el: '#btnReport' }
    ]
  },
  seg: {
    title: 'Segmen — jalur yang paling sering dilewati di kota',
    q: 'Jalan mana yang paling mudah dicapai dan paling mungkin dilewati orang — dalam 5 atau 10 menit berjalan kaki, atau di seluruh kota?',
    ex: 'Contoh: pusat kota, koridor komersial, kawasan sekitar stasiun.',
    need: 'Garis jalan: garis axial atau garis tengah jalan',
    needList: ['Paling mudah: ambil dari OpenStreetMap — cari lokasi, atur luas area (mis. 1.000 m), lalu sisipkan. Tidak perlu menggambar.', 'Atau buka DXF garis axial / garis tengah jalan (satuan meter).'],
    actions: [['osm', 'Ambil peta dari OpenStreetMap'], ['open', 'Buka DXF saya'], ['sample:town', 'Pakai contoh jaringan jalan']],
    ok: () => axialN() > 0, panel: 'stepSeg',
    steps: [
      { t: 'Siapkan jaringan jalan', d: 'Sisipkan peta OpenStreetMap (paling mudah), atau buka DXF / contoh jalan.', done: () => S.layers.length > 0, p: 'stepPlan', el: '#btnOsm' },
      { t: 'Tandai layer jalan', d: 'Panel 1: peran layer jalan = "Axial / As jalan" (dari OSM sudah otomatis).', done: () => axialN() > 0, p: 'stepPlan', el: '#layerList' },
      { t: 'Atur radius (jarak berjalan)', d: 'Panel 4: radius 400 = ±5 menit, 800 = ±10 menit berjalan kaki, n = seluruh kota.', done: () => /\d/.test($('#segRadii').value), opt: true, p: 'stepSeg', el: '#segRadii' },
      { t: 'Rapikan jalan dari OSM', d: 'Panel 4: untuk garis tengah jalan (OSM), centang "Gabungkan potongan jalan segaris" agar satu jalan lurus menjadi satu segmen (dari OSM sudah otomatis).', done: () => $('#segSrc').value !== 'centre' || $('#segMergeOn').checked, opt: true, p: 'stepSeg', el: '#segMergeOn' },
      { t: 'Jalankan analisis segmen', d: 'Panel 4: klik ▶ Jalankan analisis segmen.', done: () => stepDone('stepSeg'), p: 'stepSeg', el: '#btnRunSeg' },
      { t: 'Baca hasil: NACH dan NAIN', d: 'NACH merah = jalur yang paling sering dilewati; NAIN merah = tempat yang paling mudah dituju. Baca kartu Kesimpulan.', done: () => !!GOAL.read.seg, read: true, el: '#conclCard' },
      { t: 'Laporan A4', d: 'Laporan → Cetak laporan (A4).', done: () => !!(typeof RP !== 'undefined' && RP.html), opt: true, el: '#btnReport' }
    ]
  },
  upm: {
    title: 'Model kinerja urban (UPM) — lanjutan untuk penelitian',
    q: 'Apakah tata ruang bisa menjelaskan jumlah pejalan kaki yang dihitung di lapangan?',
    ex: 'Untuk skripsi/penelitian; mengikuti 10 tahap tutorial UCL.',
    need: 'Peta segmen + data hitungan pejalan kaki di beberapa titik (gate)',
    needList: ['Jaringan jalan (OpenStreetMap atau DXF), dianalisis sebagai peta segmen.', 'Hitungan pejalan kaki di gate (lembar pengamatan bisa dicetak dari aplikasi).', 'Belum punya data? Pakai contoh latihan UPM (data tiruan) untuk belajar alurnya.'],
    actions: [['upmSample', 'Buat contoh latihan UPM'], ['osm', 'Ambil peta dari OpenStreetMap'], ['open', 'Buka DXF saya']],
    ok: () => axialN() > 0, panel: 'stepUpm',
    steps: [
      { t: 'Ikuti 10 tahap di panel 6', d: 'Kartu tahap berwarna oranye = langkah berikutnya. Tombol "Pemandu" menunjukkan tombol yang harus diklik.', done: () => stepDone('stepUpm'), p: 'stepUpm', el: '#upmTour' },
      { t: 'Laporan A4', d: 'Laporan → Cetak laporan (A4): model, diagnostik, dan kesimpulan.', done: () => !!(typeof RP !== 'undefined' && RP.html), opt: true, el: '#btnReport' }
    ]
  }
};
var GOAL_ORDER = ['vga', 'iso', 'axial', 'seg', 'upm'];

/* ---------- kartu pilihan ---------- */
function goalCardHTML(k, extra) {
  const G = GOALS[k];
  return `<button type="button" class="goalopt" data-goal="${k}" data-ask-value="${k}"><span class="goalart">${GOAL_ART[k]}</span><b>${escapeHtml(tr(G.title))}</b><span class="gq">${escapeHtml(tr(G.q))}</span><span class="gneed">${escapeHtml(tr('Butuh:'))} ${escapeHtml(tr(G.need))}</span>${extra || ''}</button>`;
}
function goalGridRender() {
  const box = $('#goalGrid'); if (!box || !GOALS) return;
  I18N.raw = true;
  try { box.innerHTML = GOAL_ORDER.map(k => goalCardHTML(k)).join(''); } finally { I18N.raw = false; }
}
/* tahap 2: gambar yang dibutuhkan + tindakan */
async function goalNeed(k) {
  const G = GOALS[k], has = S.layers.length > 0 && G.ok();
  const acts = (has ? [['continue', 'Pakai gambar yang sudah terbuka']] : []).concat(G.actions);
  const html = `<div class="goalneed"><span class="goalart">${GOAL_ART[k]}</span><div><p><b>${escapeHtml(tr(G.q))}</b></p><p class="muted">${escapeHtml(tr(G.ex))}</p></div></div>
    <h4>${escapeHtml(tr('Gambar yang dibutuhkan:'))} ${escapeHtml(tr(G.need))}</h4>
    <ul>${G.needList.map(t => `<li>${escapeHtml(tr(t))}</li>`).join('')}</ul>
    <div class="goalacts">${acts.map(([v, l], i) => `<button type="button" class="btn ${i === 0 ? 'primary' : ''}" data-ask-value="${v}">${escapeHtml(tr(l))}</button>`).join('')}</div>`;
  $('#askModal').classList.add('wide');
  I18N.raw = true;
  let p; try { p = ask(tr(G.title), html, [{ label: tr('‹ Pilih analisis lain'), value: 'back' }, { label: tr('Tutup'), value: null }]); } finally { I18N.raw = false; }
  const v = await p;
  if (v === 'back') { goalWizard(); return; }
  if (!v) return;
  goalSet(k);
  goalAct(v);
}
function goalAct(v) {
  if (v === 'open') openFileDialog();
  else if (v.startsWith('sample:')) loadSample(v.slice(7));
  else if (v === 'draw:wall') setTool('drawWall');
  else if (v === 'draw:axial') setTool('drawAxial');
  else if (v === 'osm') osmOpen();
  else if (v === 'upmSample') { openStep('stepUpm'); upmSample(); }
}
/* dialog "Mau menganalisis apa?" (dari menu Bantuan atau tombol Ganti) */
async function goalWizard() {
  const html = `<p>${escapeHtml(tr('Pilih satu. Aplikasi akan menjelaskan gambar yang dibutuhkan, lalu menandai langkah-langkahnya di panel kiri.'))}</p><div class="goalgrid">${GOAL_ORDER.map(k => goalCardHTML(k)).join('')}</div>`;
  $('#askModal').classList.add('wide');
  I18N.raw = true;
  let p; try { p = ask(tr('Mau menganalisis apa?'), html, [{ label: tr('Tutup'), value: null }]); } finally { I18N.raw = false; }
  const v = await p;
  if (v && GOALS[v]) goalNeed(v);
}
/* jalan lain: sudah punya gambar → buka file → saran analisis */
function goalHaveDrawing() { GOAL.afterImport = Date.now(); openFileDialog(); }
async function goalAfterImport() {
  if (!GOAL.afterImport || Date.now() - GOAL.afterImport > 10 * 60 * 1000) return;
  GOAL.afterImport = 0;
  const w = wallsN(), a = axialN(), total = S.layers.reduce((s, L) => s + L.segs.length / 4, 0);
  const mark = (ok) => `<span class="gfit ${ok ? 'ok' : 'no'}">${ok ? '✔ ' + escapeHtml(tr('cocok')) : '✖ ' + escapeHtml(tr('butuh gambar lain'))}</span>`;
  const html = `<p>${escapeHtml(tr(`Gambar Anda berisi ${S.layers.length} layer: ${fmtInt(w)} garis berperan Dinding, ${fmtInt(a)} garis berperan Axial / As jalan, dan ${fmtInt(total - w - a)} garis diabaikan.`))}</p>
    <p class="muted">${escapeHtml(tr('Peran layer ditebak dari nama layer. Bila salah, ubah di panel 1 (daftar layer).'))}</p>
    <div class="goalgrid">${GOAL_ORDER.map(k => goalCardHTML(k, mark(GOALS[k].ok()))).join('')}</div>`;
  $('#askModal').classList.add('wide');
  I18N.raw = true;
  let p; try { p = ask(tr('Analisis apa yang ingin dilakukan?'), html, [{ label: tr('Nanti saja'), value: null }]); } finally { I18N.raw = false; }
  const v = await p;
  if (v && GOALS[v]) {
    goalSet(v);
    if (!GOALS[v].ok()) toast(tr('Gambar ini belum punya garis yang dibutuhkan. Lihat langkah 2 di kartu "Tujuan Anda": ubah peran layer di panel 1, atau buka gambar lain.'), 'warn', 9000);
  }
}

/* ---------- tujuan & daftar langkah ---------- */
function goalSet(k) {
  GOAL.kind = GOALS[k] ? k : null; GOAL.sig = '';
  try { if (GOAL.kind) localStorage.setItem('sr_goal', GOAL.kind); else localStorage.removeItem('sr_goal'); } catch (e) { /* abaikan */ }
  if (GOAL.kind) { COACH.ctx = GOALS[k].panel; COACH.sig = ''; status(tr(`Tujuan: ${tr(GOALS[k].title)}. Ikuti langkah di kartu "Tujuan Anda" (panel kiri).`)); }
  goalRender(true); coachApply();
}
function goalState() {
  if (!GOALS || !GOAL) return null;
  const G = GOALS[GOAL.kind]; if (!G) return null;
  const st = G.steps.map(s => { let d = false; try { d = !!s.done(); } catch (e) { d = false; } return d; });
  const cur = G.steps.findIndex((s, i) => !st[i] && !s.opt);
  return { G, st, cur };
}
function goalRender(force) {
  const card = $('#goalCard'); if (!card || !GOALS) return;
  const g = goalState();
  if (!g) { if (!card.hidden) { card.hidden = true; card.innerHTML = ''; } GOAL.sig = ''; return; }
  const sig = GOAL.kind + '|' + g.st.join('') + '|' + g.cur + '|' + LANG;
  if (!force && sig === GOAL.sig && !card.hidden) return;
  GOAL.sig = sig;
  const { G, st, cur } = g;
  const items = G.steps.map((s, i) => {
    const cls = st[i] ? 'done' : i === cur ? 'cur' : s.opt ? 'opt' : 'todo';
    const mark = st[i] ? '✔' : i === cur ? '▶' : String(i + 1);
    return `<li class="${cls}"><span class="gs">${mark}</span><div><b>${escapeHtml(tr(s.t))}</b>${s.opt ? ` <small class="muted">${escapeHtml(tr('(opsional)'))}</small>` : ''}` +
      (i === cur || (cur < 0 && s.opt && !st[i]) ? `<small>${escapeHtml(tr(s.d))}</small><button type="button" class="btn xs primary" data-goal-act="show" data-i="${i}">${escapeHtml(tr('Tunjukkan'))}</button>` : '') + '</div></li>';
  }).join('');
  const done = cur < 0;
  I18N.raw = true;
  try {
    card.innerHTML = `<div class="goalhead"><span class="goalico">${GOAL_ART[GOAL.kind]}</span><div class="gt"><small>${escapeHtml(tr('Tujuan Anda'))}</small><b>${escapeHtml(tr(G.title))}</b></div>
      <button type="button" class="btn xs" data-goal-act="change">${escapeHtml(tr('Ganti'))}</button><button type="button" class="iconbtn" data-goal-act="close" title="${escapeHtml(tr('Tutup kartu tujuan'))}">✕</button></div>
      <ol class="goalsteps">${items}</ol>` + (done ? `<p class="goaldone">✔ ${escapeHtml(tr('Semua langkah utama selesai. Coba analisis lain lewat tombol Ganti.'))}</p>` : '');
  } finally { I18N.raw = false; }
  card.hidden = false;
}
function goalShowStep(i) {
  const G = GOALS[GOAL.kind]; if (!G) return;
  const s = G.steps[i]; if (!s) return;
  if (s.read) { GOAL.read[GOAL.kind] = true; if ($('#app').classList.contains('hide-right')) togglePanel('right'); }
  if (s.p) openStep(s.p);
  const el = s.el && document.querySelector(s.el);
  if (el) {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.add('nextstep'); setTimeout(() => coachApply(), 2500);
    el.animate([{ boxShadow: '0 0 0 4px #ff8a00' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1600 });
  }
  toast(tr(s.d), 'ok', 7000);
  goalRender(true);
}
/* target sorotan oranye dari tujuan aktif (dipakai coachTargets) */
function goalCoach() {
  const g = goalState(); if (!g || g.cur < 0) return null;
  const s = g.G.steps[g.cur];
  if (s.read) return { step: null, el: [s.el] };
  if (!s.el) return null;
  return { step: s.p || null, el: [s.el] };
}
function goalInit() {
  goalGridRender();
  if (GOAL.kind && !GOALS[GOAL.kind]) GOAL.kind = null;
  $('#goalGrid') && $('#goalGrid').addEventListener('click', e => { const b = e.target.closest('[data-goal]'); if (b) goalNeed(b.dataset.goal); });
  $('#emptyOpen').onclick = goalHaveDrawing;
  $('#emptyOsm') && ($('#emptyOsm').onclick = () => osmOpen());   // pilihan ke-4 di layar sambutan: peta jalan & bangunan dari OSM
  $('#goalCard').addEventListener('click', e => {
    const b = e.target.closest('[data-goal-act]'); if (!b) return;
    const a = b.dataset.goalAct;
    if (a === 'change') goalWizard();
    else if (a === 'close') { goalSet(null); status('Kartu tujuan ditutup. Buka lagi lewat Bantuan → Mulai di sini.'); }
    else if (a === 'show') goalShowStep(+b.dataset.i);
  });
  $('#conclCard') && $('#conclCard').addEventListener('pointerdown', () => { if (GOAL.kind && S.active !== 'plan') { GOAL.read[GOAL.kind] = true; } });
  goalRender(true);
}

/* ---------- Tentang & perangkat ---------- */
function hwRows() {
  const cores = navigator.hardwareConcurrency, mem = navigator.deviceMemory;
  const ib = k => ` <button type="button" class="ib" data-info="${k}" aria-label="${escapeHtml(tr('Penjelasan'))}">i</button>`;
  return `<table class="hwtab"><tr><td>${escapeHtml(tr('Inti CPU terdeteksi'))}${ib('hwCores')}</td><td>${cores || '?'}</td></tr>
    <tr><td>${escapeHtml(tr('Worker perhitungan'))}${ib('hwWorkers')}</td><td>${Pool.inline ? escapeHtml(tr('mode satu-utas')) : Pool.size}</td></tr>
    <tr><td>${escapeHtml(tr('Memori bersama (SharedArrayBuffer)'))}${ib('hwShared')}</td><td>${escapeHtml(tr(CAN_SHARE ? 'aktif' : 'tidak aktif'))}</td></tr>` +
    (mem ? `<tr><td>${escapeHtml(tr('Perkiraan RAM perangkat'))}${ib('hwRam')}</td><td>${escapeHtml(tr(`± ${mem} GB`))}</td></tr>` : '') +
    `<tr><td>${escapeHtml(tr('Batas aman VGA'))}${ib('hwLimit')}</td><td>${escapeHtml(tr(`${fmtInt(maxCells())} sel`))}</td></tr></table>`;
}
function showAbout() {
  const html = `<p>${tr(`<b>${APP_NAME}</b> versi ${APP_VERSION} <small class="muted">(build ${APP_BUILD})</small> — analisis space syntax di browser: VGA, isovist dan animasi isovist, peta axial, analisis segmen sudut, simulasi agen, model kinerja urban, dan laporan A4.`)}</p>
    <p>${tr(`Fitur aplikasi ini dikembangkan, disesuaikan, dan ditambah oleh <b>wbputra</b> berdasarkan pengalaman menggunakan depthmapX, untuk memudahkan mahasiswa di laboratorium komputasi belajar dasar-dasar space syntax. Aplikasi dilengkapi tooltip berbahasa sederhana, penjelasan (i), pemandu langkah, dan laporan. Ditujukan untuk <b>pendidikan, penelitian, dan pengabdian kepada masyarakat</b>.`)}</p>
    <p>${tr(`<b>Rujukan utama &amp; lisensi.</b> Algoritma mengikuti <b>depthmapX</b> (UCL Space Syntax; © UCL, Alasdair Turner, Tasos Varoudis, Petros Koutsolampros) dan telah dicocokkan angka demi angka dengan depthmapXcli resmi untuk VGA, isovist, axial, dan segmen. Lisensi utama merujuk pada lisensi depthmapX: <b>GPL-3.0</b> — kode sumber boleh dipakai, dipelajari, diubah, dan dibagikan ulang dengan lisensi yang sama.`)}</p>
    <h4>${tr('Perangkat Anda (dideteksi otomatis oleh browser)')}</h4>${hwRows()}
    <p><small>${tr('Data perangkat hanya dipakai di komputer Anda untuk mengatur kecepatan dan batas aman; tidak ada yang dikirim ke mana pun. Klik (i) untuk penjelasan setiap baris.')}</small></p>`;
  I18N.raw = true;
  try { ask(tr('Tentang ' + APP_NAME), html, [{ label: tr('Tutup'), value: null, kind: 'primary' }]); } finally { I18N.raw = false; }
}
/* penjelasan (i) setiap baris deteksi perangkat */
function hwInfo(key) {
  const cores = navigator.hardwareConcurrency || '?', u = S.units && !/^m(eter)?$/i.test(S.units) ? S.units : 'm';
  if (key === 'hwCores') return [tr('Inti CPU terdeteksi'), tr(`<p>Jumlah <b>inti prosesor (CPU)</b> yang dilaporkan browser untuk komputer ini: <b>${cores}</b>.</p><p>Bayangkan inti CPU sebagai jumlah "pekerja" yang bisa menghitung bersamaan. Laptop umumnya punya 4–8 inti; komputer laboratorium bisa 8–16. Beberapa browser sengaja membatasi angka ini demi privasi.</p><p>Angka ini hanya dipakai untuk membagi pekerjaan; tidak dikirim ke mana pun.</p>`)];
  if (key === 'hwWorkers') return [tr('Worker perhitungan'), tr(`<p>Jumlah <b>pekerja paralel</b> (Web Worker) yang dipakai aplikasi: <b>${Pool.inline ? 1 : Pool.size}</b>. Aturannya: inti CPU − 1 (satu inti disisakan agar layar tetap lancar), paling banyak 8.</p><p>Makin banyak worker, makin cepat VGA, axial, dan segmen dihitung: 2 inti → 1 worker; 8 inti → 7 worker (±7× lebih cepat untuk bagian yang bisa dibagi).</p>`) + (Pool.inline ? tr('<p><b>Mode satu-utas:</b> browser tidak mengizinkan worker (mis. file dibuka langsung dari komputer di beberapa browser), sehingga perhitungan berjalan di halaman utama dan lebih lambat. Buka dari situs untuk kecepatan penuh.</p>') : '')];
  if (key === 'hwShared') return [tr('Memori bersama (SharedArrayBuffer)'), tr(`<p><b>Aktif</b> = semua worker membaca <b>satu salinan</b> graf visibilitas di memori, bukan masing-masing menyalin. Memori jauh lebih hemat, sehingga batas aman VGA lebih besar (70.000 sel; tanpa memori bersama 50.000 sel).</p><p>Fitur ini aktif bila aplikasi dibuka dari situs yang mengirim header keamanan COOP/COEP (sintaksruang.iclass.id sudah mengaturnya lewat file <code>public/_headers</code>). Bila <code>index.html</code> dibuka langsung dari komputer, biasanya tidak aktif. Status sekarang: <b>${tr(CAN_SHARE ? 'aktif' : 'tidak aktif')}</b>.</p>`)];
  if (key === 'hwRam') return [tr('Perkiraan RAM perangkat'), tr(`<p>Perkiraan kasar memori (RAM) perangkat menurut browser: <b>± ${navigator.deviceMemory || '?'} GB</b>. Browser membulatkan angka ini dan membatasinya (paling tinggi 8 GB) demi privasi, jadi RAM sebenarnya bisa lebih besar.</p><p>Analisis VGA besar butuh memori ratusan MB; tutup tab lain bila komputer terasa berat.</p>`)];
  if (key === 'hwLimit') return [tr('Batas aman VGA'), hwLimitHTML(u)];
  return null;
}
function hwLimitHTML(u) {
  const n = maxCells(), FIELD = 105 * 68, COURT = 28 * 15, CLASS = 8 * 9;
  const row = s => { const a = n * s * s; return `<tr><td>${fmtDec(s)} ${u}</td><td>${fmtInt(a)} ${u}²${a >= 10000 ? ' (' + fmt(a / 10000, 2) + ' ha)' : ''}</td><td>${tr(`± ${fmt(a / FIELD, 1)} lapangan sepak bola`)}</td></tr>`; };
  const mat = n * Math.ceil(n / 32) * 4;
  let cur = '';
  const s0 = S.vga ? S.vga.grid.s : parseFloat(String($('#gridSize').value).replace(',', '.'));
  if (isFinite(s0) && s0 > 0) {
    const nf = countFilled();
    cur = tr(`<p>Dengan ukuran sel Anda sekarang (<b>${fmtDec(s0)} ${u}</b>), ${fmtInt(n)} sel ≈ <b>${fmtInt(n * s0 * s0)} ${u}²</b> ≈ ${fmt(n * s0 * s0 / FIELD, 1)} lapangan sepak bola.`) + (S.vga ? tr(` Sel terisi sekarang: <b>${fmtInt(nf)}</b> (${fmt(100 * nf / n, 1)}% dari batas).`) : '') + '</p>';
  }
  return tr(`<p><b>Sel</b> = satu titik pengamatan di jaring VGA (satu kotak kecil berwarna di peta VGA). Batas aman = jumlah sel terisi terbanyak yang masih bisa dihitung di browser tanpa kehabisan memori: <b>${fmtInt(n)} sel</b>.</p><p><b>Seberapa besar ${fmtInt(n)} sel?</b> Tergantung ukuran sel:</p>`) +
    `<table class="hwtab"><tr><th>${tr('Ukuran sel')}</th><th>${tr('Luas yang tercakup')}</th><th>${tr('Kira-kira setara')}</th></tr>${[0.25, 0.5, 1, 2].map(row).join('')}</table>` +
    tr(`<p>Pembanding: lapangan sepak bola 105 × 68 m = ${fmtInt(FIELD)} m²; lapangan basket 28 × 15 m = ${fmtInt(COURT)} m²; ruang kelas 8 × 9 m = ${fmtInt(CLASS)} m² (= ${fmtInt(CLASS / 0.25)} sel bila ukuran sel 0,5 m).</p>`) + cur +
    tr(`<p><b>Mengapa dibatasi?</b> VGA mencatat untuk <b>setiap pasangan sel</b> apakah keduanya saling terlihat (1 bit per pasangan). ${fmtInt(n)} sel = ${fmtInt(n)} × ${fmtInt(n)} ≈ ${fmt(n * n / 1e9, 1)} miliar pasangan ≈ <b>${fmtBytes(mat)}</b> memori. Waktu hitung juga naik sangat cepat: sel 2× lebih banyak → ukuran global ±8× lebih lama.</p><p>Bila melebihi batas: perbesar ukuran sel (sel 2× lebih besar = 4× lebih sedikit sel), atau analisis sebagian denah saja.</p>`);
}
goalInit();
