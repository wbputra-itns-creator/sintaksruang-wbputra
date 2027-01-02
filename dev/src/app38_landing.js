/* =====================================================================
 * bagian 38: HALAMAN DEPAN (landing page) — tampil sebelum aplikasi
 *   Gaya mengikuti keluarga aplikasi iClass (ujian.iclass.id): hero oranye + kartu "Mulai analisis",
 *   angka, lima analisis, bukti validasi, fitur untuk pemula, cara kerja, penelitian, tanya-jawab.
 *   Markup: dev/src/landing.html (disisipkan build ke awal <body>). Gaya: "HALAMAN DEPAN" di style.css.
 *
 *   Kapan tampil:
 *   - setiap kali aplikasi dibuka di tab baru;
 *   - TIDAK tampil bila sudah masuk aplikasi di tab ini (muat ulang, pasang pembaruan), bila pengguna
 *     mencentang "Lain kali langsung buka aplikasi" (localStorage sr_landing = skip), atau bila alamat
 *     berakhiran #app, atau saat muat ulang sesudah memasang pembaruan (?v=…, termasuk dari versi lama
 *     yang belum menyimpan tanda sr_inapp). Skrip kecil di awal <body> memasang kelas html.lp-skip sebelum
 *     halaman tergambar.
 *   Kembali ke halaman depan: klik logo SintaksRuang di kiri atas, atau Bantuan → Halaman depan.
 *
 *   Dialog pembuka aplikasi (tawaran pulihkan simpanan otomatis, kuesioner riset) menunggu sampai
 *   halaman depan ditutup: lpAfter(fn). Tawaran pulihkan hanya muncul bila pengguna menutup halaman
 *   depan dengan "Buka aplikasi"; bila ia langsung memilih DXF/OSM/contoh, berarti ia mulai baru
 *   (simpanan tetap bisa dipulihkan lewat File → Pulihkan simpanan otomatis).
 * ===================================================================== */
var LP = { queue: [], inited: false };
function lpEl() { return document.getElementById('landing'); }
function lpIsOpen() {
  const el = lpEl();
  return !!el && !el.hidden && !document.documentElement.classList.contains('lp-skip');
}
/** jalankan fn sesudah halaman depan ditutup (langsung bila tidak tampil).
 *  plainOnly: hanya bila ditutup dengan "Buka aplikasi", dibuang bila pengguna langsung memilih tindakan. */
function lpAfter(fn, plainOnly) {
  if (!lpIsOpen()) { fn(); return; }
  LP.queue.push({ fn, plainOnly: !!plainOnly });
}
function lpSkipOn() { try { return localStorage.getItem('sr_landing') === 'skip'; } catch (e) { return false; } }
function lpSetSkip(on) {
  try { if (on) localStorage.setItem('sr_landing', 'skip'); else localStorage.removeItem('sr_landing'); } catch (e) { /* tanpa localStorage */ }
  const n = $('#lpSkipNote'); if (n) n.hidden = !on;
}
function lpShow() {
  const el = lpEl(); if (!el) return;
  document.documentElement.classList.remove('lp-skip');
  el.hidden = false;
  el.scrollTop = 0;
  try { sessionStorage.removeItem('sr_inapp'); } catch (e) { /* abaikan */ }
  lpRender();
  lpP3Update();
  const c = $('#lpSkip'); if (c) { c.checked = lpSkipOn(); lpSetSkip(c.checked); }
  $$('.ddmenu.open').forEach(x => x.classList.remove('open'));
  if (typeof Menu !== 'undefined' && Menu.close) { try { Menu.close(); } catch (e) { /* abaikan */ } }
  const b = el.querySelector('.lp-start [data-lp="dxf"]');
  if (b) try { b.focus({ preventScroll: true }); } catch (e) { /* abaikan */ }
}
/** tutup halaman depan. kind 'app' = "Buka aplikasi"; selain itu tindakan langsung (dxf, osm, contoh, tujuan). */
function lpClose(kind) {
  const el = lpEl(); if (!el || !lpIsOpen()) return;
  el.hidden = true;
  document.documentElement.classList.add('lp-skip');
  try { sessionStorage.setItem('sr_inapp', '1'); } catch (e) { /* abaikan */ }
  const Q = LP.queue.splice(0), plain = kind === 'app';
  // pengguna langsung memilih tindakan (file, OSM, contoh): jangan tawarkan pulihkan simpanan lama di tengah jalan
  if (!plain && typeof AS !== 'undefined') AS.offered = true;
  const run = () => { for (const q of Q) { if (q.plainOnly && !plain) continue; try { q.fn(); } catch (e) { console.warn('lpAfter', e); } } };
  if (plain) run(); else setTimeout(run, 800);   // beri waktu dialog tindakan (buka file, OSM, contoh) tampil lebih dulu
  if (typeof requestDraw === 'function') requestDraw();
  lpP3Update();   // video berhenti saat halaman depan ditutup
}
/** tindakan tombol di halaman depan */
function lpAct(v) {
  if (v.startsWith('go:')) { const t = document.getElementById(v.slice(3)); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (v === 'app') { lpClose('app'); return; }
  lpClose(v);
  if (v === 'dxf') goalHaveDrawing();
  else if (v === 'osm') osmOpen();
  else if (v === 'gallery' || v === 'town') loadSample(v);
  else if (v.startsWith('goal:') && GOALS[v.slice(5)]) goalNeed(v.slice(5));
  else if (v === 'p3help') showHelp('presentasi');
}
/* bagian dinamis: kartu analisis (dari GOALS, sama dengan layar sambutan), angka, tahun, versi */
function lpRender() {
  const el = lpEl(); if (!el) return;
  const box = $('#lpGoals');
  if (box && typeof GOALS !== 'undefined') {
    const cards = GOAL_ORDER.map(k => {
      const G = GOALS[k];
      return `<button type="button" class="lp-goal" data-lp="goal:${k}">${GOAL_ART[k]}<b>${escapeHtml(tr(G.title))}</b><span>${escapeHtml(tr(G.q))}</span><small>${escapeHtml(tr('Butuh:'))} ${escapeHtml(tr(G.need))}</small></button>`;
    });
    cards.push(`<button type="button" class="lp-goal lp-goalhelp" data-lp="gallery"><i class="lp-ico"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5V14M12 17.5v.01"/></svg></i>` +
      `<b>${escapeHtml(tr('Belum tahu mulai dari mana?'))}</b><span>${escapeHtml(tr('Buka contoh denah galeri. Kotak oranye menunjukkan langkah berikutnya, dan tombol (i) menjelaskan setiap istilah.'))}</span>` +
      `<em>${escapeHtml(tr('Coba contoh denah'))} →</em></button>`);
    I18N.raw = true;
    try { box.innerHTML = cards.join(''); } finally { I18N.raw = false; }
  }
  I18N.raw = true;
  try {
    for (const b of el.querySelectorAll('[data-lpnum]')) b.textContent = fmtInt(+b.dataset.lpnum);
    for (const b of el.querySelectorAll('[data-lpdec]')) b.textContent = (+b.dataset.lpdec).toLocaleString(LOC(), { maximumFractionDigits: 3 });
    lpP3Sync();
    const y = $('#lpYear'); if (y) y.textContent = String(new Date().getFullYear());
    const v = $('#lpVer'); if (v) v.textContent = (LANG === 'en' ? 'Version ' : 'Versi ') + APP_VERSION + (typeof APP_BUILD !== 'undefined' && APP_BUILD ? ' · build ' + APP_BUILD : '');
  } finally { I18N.raw = false; }
}
/* ---------- Presentasi 3D berputar (video pusat kota Bandung) ----------
 * Video dibuat dari mesin Presentasi 3D aplikasi ini (docs/landing/PRESENTASI_3D_BANDUNG.md), diputar tanpa suara.
 * Dimuat hanya saat bagiannya terlihat (video kecil 960 × 540 untuk layar < 760 px atau mode hemat data), dijeda saat
 * tidak terlihat atau halaman depan ditutup. Tombol jeda/putar selalu ada; dengan "kurangi gerakan" video tidak diputar otomatis. */
var LPV = { seen: false, userPaused: null };
function lpP3Reduce() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
function lpP3Paused() { return LPV.userPaused === null ? lpP3Reduce() : LPV.userPaused; }
function lpP3Sync() {
  const b = $('#lpP3Play'); if (!b) return;
  const p = lpP3Paused();
  b.setAttribute('aria-pressed', p ? 'true' : 'false');
  I18N.raw = true; try { b.setAttribute('aria-label', tr(p ? 'Putar animasi' : 'Jeda animasi')); b.title = tr(p ? 'Putar animasi' : 'Jeda animasi'); } finally { I18N.raw = false; }
}
/* layar < 760 px: video 720 × 540 (4:3) dengan potongan di tengah, tanpa nama jalan; teks pindah ke bawah video (CSS) */
function lpP3Small() { return window.innerWidth < 760; }
function lpP3Load(v) {
  if (v.getAttribute('src')) return;
  let small = lpP3Small();
  try { if (navigator.connection && navigator.connection.saveData && small) small = true; } catch (e) { /* abaikan */ }
  v.src = small ? v.dataset.srcSmall : v.dataset.src;
}
function lpP3Update() {
  const v = $('#lpP3Video'); if (!v) return;
  const run = lpIsOpen() && LPV.seen && !lpP3Paused() && !document.hidden;
  if (run) { lpP3Load(v); const p = v.play(); if (p && p.catch) p.catch(() => { /* diblokir browser: tetap tampil gambar diam */ }); }
  else if (!v.paused) v.pause();
  lpP3Sync();
}
function lpP3Init() {
  const v = $('#lpP3Video'), b = $('#lpP3Play'); if (!v || !b) return;
  if (lpP3Small() && v.dataset.posterSmall) v.poster = v.dataset.posterSmall;
  b.addEventListener('click', () => { LPV.userPaused = !lpP3Paused(); if (!LPV.userPaused) lpP3Load(v); lpP3Update(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { for (const e of es) LPV.seen = e.isIntersecting; lpP3Update(); }, { rootMargin: '200px 0px' }).observe(v);
  else LPV.seen = true;
  document.addEventListener('visibilitychange', lpP3Update);
  lpP3Sync();
}
function lpInit() {
  const el = lpEl(); if (!el || LP.inited) return;
  LP.inited = true;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-lp]');
    if (b && el.contains(b)) { e.preventDefault(); lpAct(b.dataset.lp); }
  });
  lpP3Init();
  const c = $('#lpSkip');
  if (c) { c.checked = lpSkipOn(); c.addEventListener('change', () => lpSetSkip(c.checked)); lpSetSkip(c.checked); }
  // file DXF diseret ke halaman depan: tutup halaman depan, lalu penangan drop aplikasi (body) membukanya
  el.addEventListener('drop', () => lpClose('drop'));
  // selama halaman depan tampil, pintasan papan ketik aplikasi (V, H, F, W, F1, …) tidak bekerja di belakangnya.
  // Tab, Enter, spasi, dan panah tetap berfungsi (aksi bawaan browser) untuk tombol di halaman depan.
  window.addEventListener('keydown', e => {
    if (lpIsOpen() && !document.querySelector('.modal:not([hidden])')) e.stopPropagation();
  }, true);
  // logo di bilah atas aplikasi → halaman depan
  const brand = document.querySelector('.topbar .brand');
  if (brand) {
    brand.addEventListener('click', () => lpShow());
    brand.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lpShow(); } });
  }
  lpRender();
  // langsung ke aplikasi (#app, ?v=…, pilihan lewati): catat juga, agar muat ulang berikutnya di tab ini tetap langsung ke aplikasi
  if (!lpIsOpen()) { try { sessionStorage.setItem('sr_inapp', '1'); } catch (e) { /* abaikan */ } }
  if (lpIsOpen()) {
    const b = el.querySelector('.lp-start [data-lp="dxf"]');
    if (b) try { b.focus({ preventScroll: true }); } catch (e) { /* abaikan */ }
  }
}
lpInit();
