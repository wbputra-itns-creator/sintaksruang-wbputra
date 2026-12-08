/* =====================================================================
 * bagian 13: NOTIFIKASI PEMBARUAN
 * Aplikasi membaca version.json (ditulis dev/build.js) dari server. Bila nomor
 * build di server berbeda dari yang sedang berjalan, muncul pop-up
 * "Pembaruan tersedia" dengan tombol Refresh. Diperiksa 8 detik setelah
 * dibuka, tiap 10 menit, dan saat tab kembali aktif.
 * ===================================================================== */
const UPD = { every: 10 * 60 * 1000, last: 0, info: null, snooze: 0, timer: null };
function updEnabled() { return location.protocol.startsWith('http') && !/^@@/.test(APP_BUILD); }
async function updCheck(manual) {
  if (!updEnabled()) {
    if (manual) toast(location.protocol === 'file:' ? 'Pemeriksaan pembaruan hanya bisa dilakukan saat aplikasi dibuka dari situs (https://sintaksruang.iclass.id), bukan dari file lokal.' : 'Versi pengembangan: pemeriksaan pembaruan tidak aktif.', 'warn', 8000);
    return null;
  }
  UPD.last = Date.now();
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const v = await r.json();
    if (!v || !v.build) throw new Error('isi version.json tidak dikenal');
    if (v.build !== APP_BUILD) {
      UPD.info = v;
      if (manual || Date.now() > UPD.snooze) updShow();
      $('#updPill').hidden = false;
    } else if (manual) toast(`Anda sudah memakai versi terbaru (${APP_NAME} ${APP_VERSION}, build ${APP_BUILD}).`, 'ok', 6000);
    return v;
  } catch (e) {
    if (manual) toast('Pemeriksaan pembaruan gagal (' + e.message + '). Periksa koneksi internet lalu coba lagi.', 'warn', 8000);
    return null;
  }
}
function updShow() {
  const v = UPD.info; if (!v) return;
  $('#updVer').textContent = v.version + (v.version === APP_VERSION ? ` (build ${v.build})` : '');
  $('#updCur').textContent = APP_VERSION + ' (build ' + APP_BUILD + ')';
  $('#updDate').textContent = v.date ? ' · ' + v.date : '';
  const ul = $('#updNotes');
  const notes = (LANG === 'en' && v.notes_en && v.notes_en.length) ? v.notes_en : (v.notes || []);
  I18N.raw = true;   // catatan rilis sudah dalam bahasa yang benar; jangan diterjemahkan lagi
  try { ul.innerHTML = notes.slice(0, 5).map(n => `<li>${escapeHtml(n)}</li>`).join(''); } finally { I18N.raw = false; }
  ul.hidden = !ul.children.length;
  $('#updBox').hidden = false;
}
function updLater() {
  $('#updBox').hidden = true;
  UPD.snooze = Date.now() + 60 * 60 * 1000;   // tanya lagi 1 jam kemudian; tanda di bilah status tetap ada
  status('Pembaruan ditunda. Klik "Pembaruan tersedia" di bilah status bawah kapan saja.');
}
async function updRefresh() {
  const v = UPD.info;
  if (S.layers.length) {
    const c = await ask('Muat ulang ke versi terbaru', 'Hasil analisis yang belum disimpan akan hilang setelah aplikasi dimuat ulang. Simpan proyek dulu (file <b>.srproj.json</b>), lalu buka lagi setelah refresh.',
      [{ label: 'Batal', value: null }, { label: 'Refresh tanpa menyimpan', value: 'go' }, { label: 'Simpan proyek lalu refresh', value: 'save', kind: 'primary' }]);
    if (!c) return;
    if (c === 'save') { await saveProject(); await new Promise(r => setTimeout(r, 600)); }
  }
  // parameter ?v= memaksa browser & CDN mengambil halaman baru
  location.replace(location.pathname + '?v=' + encodeURIComponent(v ? v.build : Date.now()) + location.hash);
}
function updInit() {
  $('#updGo').onclick = updRefresh;
  $('#updLater').onclick = updLater;
  $('#updX').onclick = updLater;
  $('#updPill').onclick = () => (UPD.info ? updShow() : updCheck(true));
  // bersihkan ?v= dari alamat setelah refresh
  if (/[?&]v=/.test(location.search)) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* abaikan */ } }
  if (!updEnabled()) return;
  setTimeout(() => updCheck(false), 8000);
  UPD.timer = setInterval(() => updCheck(false), UPD.every);
  const again = () => { if (document.visibilityState === 'visible' && Date.now() - UPD.last > 2 * 60 * 1000) updCheck(false); };
  document.addEventListener('visibilitychange', again);
  window.addEventListener('focus', again);
}
updInit();
