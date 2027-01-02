/* =====================================================================
 * SintaksRuang — bagian 28: BANTUAN → KUESIONER & TES PENELITIAN
 *
 * Halaman di jendela Bantuan untuk penelitian pembelajaran (pre-test,
 * post-test, dan kuesioner kegunaan SUS) yang dikumpulkan lewat Google
 * Form milik dosen/peneliti.
 *
 *  1. Mahasiswa membuat KODE PESERTA anonim (6 karakter):
 *       2 huruf pertama nama ibu kandung + 2 angka tanggal lahir
 *       + 2 angka terakhir nomor HP   → contoh SI0715.
 *     Hanya kode hasilnya yang disimpan (localStorage 'sr_riset_v1'),
 *     jawaban aslinya tidak disimpan dan tidak dikirim.
 *  2. Tombol Pre-test / Post-test / Kuesioner SUS membuka Google Form di
 *     tab baru dengan isian awal ("pre-filled link" Google Forms):
 *       kode peserta, kode kelas, versi aplikasi, dan (khusus SUS, bila
 *       dicentang) ringkasan pemakaian dari Log aplikasi (app22).
 *     Tidak ada denah, koordinat, atau hasil analisis yang dikirim.
 *  3. Kode kelas dibaca dari alamat, mis.
 *       https://sintaksruang.iclass.id/?kelas=ARS-2026A&riset=1
 *     (riset=1 membuka halaman ini langsung).
 *
 * Alamat formulir diatur di file public/riset_config.js (window.SR_RISET),
 * yang dibuat otomatis oleh script Google Apps Script
 * docs/riset/SintaksRuang_Formulir.gs (sheet "Tautan", sel A7). File itu
 * dimuat terpisah dari index.html, jadi formulir bisa diganti tanpa build.
 * Isi soal, SUS, cara skor, dan rujukannya: docs/riset/KUESIONER_TES.md.
 * ===================================================================== */
const RSL = (id, en) => (LANG === 'en' ? en : id);

var RS = {   // var: modul lain (i18nRerender lewat showHelp) memeriksa typeof
  KEY: 'sr_riset_v1',
  POLA: /^[A-Z]{2}[0-9]{4}$/,
  st: { kode: '', kelas: '', sertakanLog: true, dibuka: {} },

  /* ---------- simpan / muat (localStorage, browser ini saja) ---------- */
  load() {
    try { Object.assign(this.st, JSON.parse(localStorage.getItem(this.KEY) || '{}')); } catch (e) { /* abaikan */ }
    if (!this.st.dibuka || typeof this.st.dibuka !== 'object') this.st.dibuka = {};
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.st)); } catch (e) { /* abaikan */ } },

  /* ---------- konfigurasi formulir (public/riset_config.js) ---------- */
  cfg() { return (typeof window !== 'undefined' && window.SR_RISET && typeof window.SR_RISET === 'object') ? window.SR_RISET : null; },
  siap(jenis) {
    const c = this.cfg(), f = c && c[jenis];
    return !!(f && typeof f.url === 'string' && /^https:\/\/docs\.google\.com\/forms\//.test(f.url) && f.kode);
  },

  /* ---------- kode peserta ---------- */
  bersihKelas(s) { return String(s || '').replace(/[^A-Za-z0-9 ._-]/g, '').trim().slice(0, 40); },
  // Membentuk kode dari tiga isian. Mengembalikan '' bila belum lengkap.
  buatKode(ibu, tgl, hp) {
    const h = String(ibu || '').normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 2);
    const d = parseInt(String(tgl || '').replace(/\D/g, ''), 10);
    const n = String(hp || '').replace(/\D/g, '');
    if (h.length < 2 || !(d >= 1 && d <= 31) || n.length < 2) return '';
    return h + String(d).padStart(2, '0') + n.slice(-2);
  },
  kodeSah(k) { return this.POLA.test(String(k || '')); },

  /* ---------- ringkasan pemakaian dari Log aplikasi (app22) ---------- */
  ringkasLog() {
    if (typeof ALOG === 'undefined' || !Array.isArray(ALOG.entries)) return '';
    const E = ALOG.entries.filter(e => e && e.start);
    if (!E.length) return RSL('belum ada perintah tercatat', 'no commands logged yet');
    const ok = E.filter(e => e.status === 'ok');
    const n = k => ok.filter(e => e.kind === k).length;
    const sesi = new Set(E.map(e => e.sid)).size;
    const ms = ok.reduce((a, e) => a + (+e.ms || 0), 0);
    const hms = s => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map(v => String(v).padStart(2, '0')).join(':');
    const awal = E.map(e => e.start).sort()[0].slice(0, 10);
    // format tetap (bahasa Indonesia) supaya mudah dibaca di spreadsheet
    return `perintah=${E.length}; berhasil=${ok.length}; VGA=${n('vga')}; isovist=${n('isovist')}; axial=${n('axial')}; segmen=${n('seg')}; ` +
           `sesi=${sesi}; durasi_proses=${hms(ms / 1000)}; sejak=${awal}`;
  },

  /* ---------- alamat formulir berisi isian awal ---------- */
  urlForm(jenis) {
    if (!this.siap(jenis) || !this.kodeSah(this.st.kode)) return '';
    const f = this.cfg()[jenis], p = new URLSearchParams();
    p.set('usp', 'pp_url');
    p.set(f.kode, this.st.kode);
    if (f.kelas && this.st.kelas) p.set(f.kelas, this.st.kelas);
    if (f.versi) p.set(f.versi, APP_VERSION + (typeof APP_BUILD !== 'undefined' ? ' (' + APP_BUILD + ')' : ''));
    if (jenis === 'sus' && f.log && this.st.sertakanLog) p.set(f.log, this.ringkasLog());
    return f.url.split('?')[0] + '?' + p.toString();
  },
  buka(jenis) {
    if (!this.kodeSah(this.st.kode)) { toast(RSL('Buat atau isi kode peserta dulu (2 huruf + 4 angka).', 'Create or enter your participant code first (2 letters + 4 digits).')); $('#rsKode') && $('#rsKode').focus(); return null; }
    if (!this.siap(jenis)) { toast(RSL('Formulir ini belum diatur oleh dosen/peneliti (riset_config.js).', 'This form has not been set up by the lecturer/researcher (riset_config.js).')); return null; }
    const url = this.urlForm(jenis);
    this.st.dibuka[jenis] = new Date().toISOString(); this.save();
    let w = null;
    try { w = window.open(url, '_blank', 'noopener'); } catch (e) { /* diblokir */ }
    if (typeof ALOG !== 'undefined' && ALOG.onRun) { try { ALOG.onRun('riset', { form: jenis }); } catch (e) { /* abaikan */ } }
    this.render();
    return url;
  },

  /* ---------- tampilan ---------- */
  waktu(iso) {
    try { return new Date(iso).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return iso; }
  },
  html() {
    const e = escapeHtml, s = this.st, c = this.cfg();
    const kartu = (jenis, judul, ket) => {
      const ok = this.siap(jenis), t = s.dibuka[jenis];
      return `<div class="rsCard"><button type="button" class="btn${ok ? ' primary' : ''}" data-rsform="${jenis}" ${ok ? '' : 'disabled'}>${e(judul)}</button>
        <div class="small">${e(ket)}</div>
        <div class="small rsDone">${t ? '✔ ' + e(RSL('dibuka ', 'opened ') + this.waktu(t)) : ''}</div></div>`;
    };
    return `<div class="rsPage">
  <h3>${e(RSL('Kuesioner & tes penelitian', 'Research questionnaire & tests'))}</h3>
  <p>${e(RSL('Halaman ini dipakai bila dosen Anda mengikutsertakan kelas dalam penelitian tentang belajar Space Syntax dengan SintaksRuang. Urutannya: Pre-test → belajar dengan aplikasi → Post-test → Kuesioner SUS. Keikutsertaan sukarela dan tidak memengaruhi nilai.',
    'Use this page if your lecturer has enrolled the class in a study on learning Space Syntax with SintaksRuang. Order: Pre-test → learn with the app → Post-test → SUS questionnaire. Taking part is voluntary and does not affect your grade.'))}</p>

  <h4>1. ${e(RSL('Kode peserta', 'Participant code'))}</h4>
  <p class="small">${e(RSL('Kode anonim 6 karakter. Pakai kode yang SAMA di semua formulir. Hanya kodenya yang disimpan di browser ini; nama ibu, tanggal lahir, dan nomor HP tidak disimpan dan tidak dikirim.',
    'Anonymous 6-character code. Use the SAME code in every form. Only the code is stored in this browser; the name, birth date and phone number are neither stored nor sent.'))}</p>
  <div class="rsGrid">
    <label>${e(RSL('Nama ibu kandung (2 huruf pertama)', "Mother's first name (first 2 letters)"))}<input id="rsIbu" type="text" maxlength="20" autocomplete="off" placeholder="SITI"></label>
    <label>${e(RSL('Tanggal lahir Anda (1–31)', 'Your day of birth (1–31)'))}<input id="rsTgl" type="number" min="1" max="31" autocomplete="off" placeholder="7"></label>
    <label>${e(RSL('2 angka terakhir nomor HP', 'Last 2 digits of your phone number'))}<input id="rsHp" type="text" inputmode="numeric" maxlength="16" autocomplete="off" placeholder="15"></label>
    <button type="button" class="btn" id="rsBuat">${e(RSL('Buat kode', 'Make code'))}</button>
  </div>
  <div class="rsGrid">
    <label>${e(RSL('Kode peserta', 'Participant code'))}<input id="rsKode" type="text" maxlength="6" autocomplete="off" placeholder="SI0715" value="${e(s.kode)}"></label>
    <label>${e(RSL('Kode kelas', 'Class code'))}<input id="rsKelas" type="text" maxlength="40" autocomplete="off" placeholder="ARS-2026A" value="${e(s.kelas)}"></label>
    <div class="small" id="rsKodeInfo">${this.kodeSah(s.kode) ? '✔ ' + e(RSL('Kode tersimpan. Catat kode ini: ', 'Code saved. Write it down: ')) + '<b>' + e(s.kode) + '</b>' : e(RSL('Format: 2 huruf + 4 angka, contoh SI0715.', 'Format: 2 letters + 4 digits, e.g. SI0715.'))}</div>
  </div>

  <h4>2. ${e(RSL('Formulir', 'Forms'))}</h4>
  ${c ? '' : `<p class="warn">${e(RSL('Formulir belum diatur di aplikasi ini. Dosen/peneliti perlu mengisi file public/riset_config.js (lihat docs/riset/KUESIONER_TES.md). Bila dosen membagikan tautan formulir secara langsung, isi saja kode peserta Anda di sana.',
    'Forms are not configured in this copy of the app. The lecturer/researcher needs to fill in public/riset_config.js (see docs/riset/KUESIONER_TES.md). If your lecturer shared the form links directly, just type your participant code there.'))}</p>`}
  <div class="rsCards">
    ${kartu('pre', RSL('Pre-test', 'Pre-test'), RSL('Sebelum belajar. 15 soal, ± 15 menit.', 'Before learning. 15 questions, about 15 min.'))}
    ${kartu('post', RSL('Post-test', 'Post-test'), RSL('Sesudah belajar. Soal yang sama, ± 15 menit.', 'After learning. Same questions, about 15 min.'))}
    ${kartu('sus', RSL('Kuesioner SUS', 'SUS questionnaire'), RSL('Pengalaman memakai aplikasi. 10 butir, ± 5 menit.', 'Your experience with the app. 10 items, about 5 min.'))}
  </div>
  <label class="small rsLog"><input type="checkbox" id="rsLog" ${s.sertakanLog ? 'checked' : ''}> ${e(RSL('Sertakan ringkasan pemakaian aplikasi di kuesioner SUS (hanya angka berikut, tanpa denah atau hasil):', 'Include an app-usage summary in the SUS questionnaire (only the numbers below, no plans or results):'))}
    <code id="rsLogText">${e(this.ringkasLog())}</code></label>

  <h4>3. ${e(RSL('Apa yang dikirim?', 'What is sent?'))}</h4>
  <p class="small">${e(RSL('Tombol di atas hanya membuka Google Form di tab baru dengan kode peserta, kode kelas, dan versi aplikasi sudah terisi. Anda tetap melihat dan mengirim formulir sendiri. Denah, hasil analisis, dan file Anda tidak pernah dikirim.',
    'The buttons only open the Google Form in a new tab with your participant code, class code and app version filled in. You still see and submit the form yourself. Your plans, results and files are never sent.'))}</p>
</div>`;
  },
  render() {
    if (typeof HELP_CUR !== 'undefined' && HELP_CUR === 'riset' && !$('#helpModal').hidden) { $('#helpBody').innerHTML = this.html(); this.bind(); }
  },
  bind() {
    const q = id => document.getElementById(id);
    if (!q('rsKode')) return;
    const setKode = (k) => {
      k = String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      q('rsKode').value = k;
      if (this.kodeSah(k)) { this.st.kode = k; this.save(); }
      q('rsKodeInfo').innerHTML = this.kodeSah(k)
        ? '✔ ' + escapeHtml(RSL('Kode tersimpan. Catat kode ini: ', 'Code saved. Write it down: ')) + '<b>' + escapeHtml(k) + '</b>'
        : escapeHtml(RSL('Format: 2 huruf + 4 angka, contoh SI0715.', 'Format: 2 letters + 4 digits, e.g. SI0715.'));
    };
    q('rsBuat').onclick = () => {
      const k = this.buatKode(q('rsIbu').value, q('rsTgl').value, q('rsHp').value);
      if (!k) { toast(RSL('Lengkapi ketiga isian: minimal 2 huruf nama ibu, tanggal 1–31, dan 2 angka HP.', "Fill in all three: at least 2 letters of the mother's name, a day 1–31, and 2 phone digits.")); return; }
      setKode(k);
      q('rsIbu').value = ''; q('rsTgl').value = ''; q('rsHp').value = '';   // jawaban asli langsung dihapus dari layar
    };
    q('rsKode').oninput = (ev) => setKode(ev.target.value);
    q('rsKelas').oninput = (ev) => { this.st.kelas = this.bersihKelas(ev.target.value); this.save(); };
    q('rsLog').onchange = (ev) => { this.st.sertakanLog = ev.target.checked; this.save(); };
    document.querySelectorAll('[data-rsform]').forEach(b => { b.onclick = () => this.buka(b.dataset.rsform); });
  },

  /* ---------- saat aplikasi dibuka: ?kelas=…&riset=1 ---------- */
  boot() {
    this.load();
    let p = null;
    try { p = new URLSearchParams(location.search); } catch (e) { /* abaikan */ }
    if (p && p.get('kelas')) { this.st.kelas = this.bersihKelas(p.get('kelas')); this.save(); }
    if (p && p.get('riset') === '1') setTimeout(() => { if (typeof lpAfter === 'function') lpAfter(() => showHelp('riset')); else showHelp('riset'); }, 600);   // sesudah halaman depan ditutup
  }
};

HELP.riset = () => RS.html();
RS.boot();
