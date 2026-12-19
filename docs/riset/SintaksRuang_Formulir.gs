/**
 * ============================================================================
 *  SintaksRuang – Pembuat Formulir Penelitian (Google Apps Script)
 * ============================================================================
 *  Script ini membuat 3 Google Form yang terhubung ke spreadsheet ini:
 *    1. Pre-test  : persetujuan + kode peserta + data dasar + 15 soal konsep
 *    2. Post-test : persetujuan + kode peserta + 15 soal yang sama (urutan
 *                   pilihan jawaban berbeda)
 *    3. SUS       : persetujuan + kode peserta + 10 butir SUS + 2 pertanyaan
 *                   terbuka
 *  Lalu membuat sheet:
 *    - "Rekap"   : satu baris per kode peserta (skor pre, post, gain, SUS)
 *    - "Kunci"   : kunci jawaban dan konsep tiap soal
 *    - "Tautan"  : alamat formulir + isi file riset_config.js untuk aplikasi
 *
 *  CARA PAKAI (ringkas):
 *    1. Buka spreadsheet ini → Ekstensi → Apps Script.
 *    2. Hapus isi Code.gs, tempel SELURUH isi file ini, klik Simpan (ikon disket).
 *    3. Isi bagian KONFIG di bawah (nama peneliti, email, institusi).
 *    4. Pilih fungsi "buatSemuaFormulir" di toolbar, klik Jalankan, beri izin.
 *    5. Kembali ke spreadsheet: lihat sheet "Tautan".
 *  Setelah itu menu "SintaksRuang" muncul di spreadsheet (muat ulang halaman).
 *
 *  Rujukan isi:
 *    - SUS: Brooke (1996); adaptasi Indonesia Sharfina & Santoso (2016);
 *      skor: ganjil = x−1, genap = 5−x, jumlah × 2,5 (rentang 0–100).
 *    - Normalized gain: Hake (1998), g = (post − pre) / (skor maks − pre).
 *    - Konsep Space Syntax: Hillier & Hanson (1984); Turner dkk. (2001);
 *      Hillier, Yang & Turner (2012).
 *  Tidak ada data yang dikirim ke luar akun Google Anda.
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// 1. KONFIG – SILAKAN UBAH BAGIAN INI SEBELUM MENJALANKAN
// ---------------------------------------------------------------------------
var KONFIG = {
  peneliti: '[Nama peneliti]',
  kontak: '[email peneliti]',
  institusi: '[Institusi]',
  lamaMenit: 35,             // perkiraan total waktu (menit) di teks persetujuan
  lamaSimpanTahun: 5,        // lama penyimpanan data (tahun)
  awalanJudul: 'SintaksRuang' // awalan judul formulir
};

// ---------------------------------------------------------------------------
// 2. JUDUL KOLOM (jangan diubah setelah formulir dibuat, dipakai untuk rekap)
// ---------------------------------------------------------------------------
var T = {
  setuju: 'Persetujuan mengikuti penelitian',
  kode: 'Kode peserta',
  kelas: 'Kode kelas',
  versi: 'Versi aplikasi',
  log: 'Ringkasan pemakaian aplikasi',
  semester: 'Semester saat ini',
  prodi: 'Program studi',
  dmx: 'Pengalaman memakai depthmapX',
  ss: 'Pernah belajar Space Syntax sebelumnya?',
  terbuka1: 'Fitur apa yang paling membantu Anda memahami Space Syntax?',
  terbuka2: 'Apa yang paling membingungkan atau perlu diperbaiki?'
};
var YA = 'Ya, saya bersedia';
var TIDAK = 'Tidak';
var POLA_KODE = '^[A-Za-z]{2}[0-9]{4}$';

// ---------------------------------------------------------------------------
// 3. SOAL TES KONSEP (sama untuk pre-test dan post-test)
//    k = indeks jawaban benar (0 = pilihan pertama), g = kelompok konsep
// ---------------------------------------------------------------------------
var SOAL = [
  { t: 'Pada peta axial, nilai Connectivity sebuah garis adalah…',
    p: ['panjang garis dalam meter',
        'jumlah garis lain yang langsung memotong garis itu',
        'rata-rata langkah ke semua garis lain',
        'luas ruang yang terlihat dari garis itu'], k: 1, konsep: 'Connectivity', g: 'Axial' },
  { t: 'Garis A memotong B, B memotong C, dan C memotong D. Tidak ada potongan lain. Berapa depth (kedalaman topologis) dari A ke D?',
    p: ['1', '2', '3', '4'], k: 2, konsep: 'Depth', g: 'Axial' },
  { t: 'Dari garis A, ada 1 garis pada depth 1, 2 garis pada depth 2, dan 1 garis pada depth 3. Berapa Mean Depth garis A?',
    p: ['1,6', '2,0', '2,5', '8,0'], k: 1, konsep: 'Mean Depth', g: 'Axial' },
  { t: 'Ruang dengan Integration [HH] global paling tinggi adalah ruang yang…',
    p: ['paling luas',
        'paling banyak dipotong garis lain',
        'rata-rata paling sedikit langkahnya untuk dicapai dari semua ruang lain',
        'paling jauh secara metrik dari tepi kawasan'], k: 2, konsep: 'Integration', g: 'Axial' },
  { t: 'Jika Mean Depth sebuah ruang makin besar, nilai Integration-nya…',
    p: ['makin besar', 'makin kecil', 'tetap', 'tidak berhubungan'], k: 1, konsep: 'Integration', g: 'Axial' },
  { t: 'Integration R3 (lokal) dihitung dengan…',
    p: ['hanya memperhitungkan ruang yang paling jauh 3 langkah dari ruang itu',
        'radius 3 meter di sekitar ruang',
        '3 garis terpanjang di peta',
        'rata-rata dari 3 kali perhitungan'], k: 0, konsep: 'Integration lokal', g: 'Axial' },
  { t: 'Nilai Choice yang tinggi menunjukkan ruang yang…',
    p: ['sering menjadi tujuan akhir perjalanan',
        'sering dilalui oleh rute terpendek antara pasangan ruang lain',
        'memiliki banyak pilihan pintu',
        'paling sedikit terhubung'], k: 1, konsep: 'Choice', g: 'Axial' },
  { t: 'Intelligibility dalam Space Syntax diukur sebagai…',
    p: ['rata-rata Integration semua garis',
        'korelasi (R²) antara Connectivity dan Integration global',
        'korelasi antara Choice dan panjang garis',
        'jumlah garis dibagi luas kawasan'], k: 1, konsep: 'Intelligibility', g: 'Axial' },
  { t: 'Nilai Intelligibility tinggi (misalnya R² = 0,8) berarti…',
    p: ['kawasan pasti ramai pejalan kaki',
        'ruang yang banyak terhubung secara lokal juga terintegrasi secara global, sehingga struktur keseluruhan mudah dipahami dari pengamatan setempat',
        'semua jalan sama panjang',
        'peta axial sudah benar tanpa kesalahan'], k: 1, konsep: 'Intelligibility', g: 'Axial' },
  { t: 'Pada Visibility Graph Analysis (VGA), dua sel grid saling terhubung jika…',
    p: ['bersebelahan langsung',
        'saling terlihat tanpa terhalang dinding',
        'berada di ruangan yang sama',
        'jaraknya kurang dari 1 meter'], k: 1, konsep: 'VGA', g: 'VGA' },
  { t: 'Visual Connectivity sebuah sel VGA paling dekat maknanya dengan…',
    p: ['jumlah dinding di sekitarnya',
        'jarak ke pintu terdekat',
        'luas area yang terlihat dari sel itu (isovist)',
        'jumlah langkah ke sel terjauh'], k: 2, konsep: 'VGA Connectivity', g: 'VGA' },
  { t: 'Visual Clustering Coefficient yang rendah biasanya muncul di…',
    p: ['tengah ruangan persegi yang tertutup',
        'lokasi tempat medan pandang banyak berubah, seperti persimpangan atau ambang pintu',
        'sudut mati yang tertutup',
        'semua sel dengan nilai sama'], k: 1, konsep: 'VGA Clustering', g: 'VGA' },
  { t: 'Pada Segment Analysis angular, "jarak" antar segmen dihitung dari…',
    p: ['jumlah segmen yang dilewati saja',
        'besar sudut belokan sepanjang rute',
        'waktu tempuh kendaraan',
        'luas kapling di sepanjang jalan'], k: 1, konsep: 'Segment angular', g: 'Segment' },
  { t: 'NAIN dan NACH (Hillier dkk., 2012) dipakai terutama supaya…',
    p: ['perhitungan lebih cepat',
        'nilai Integration dan Choice bisa dibandingkan antar kawasan atau kota yang ukurannya berbeda',
        'peta tampil lebih berwarna',
        'garis axial tidak perlu digambar'], k: 1, konsep: 'Normalisasi', g: 'Segment' },
  { t: 'Segment Analysis dengan radius metrik 400 m paling cocok untuk membaca…',
    p: ['pergerakan pejalan kaki di lingkungan sekitar (sekitar 5 menit berjalan)',
        'pergerakan kendaraan antarkota',
        'struktur global seluruh kota',
        'visibilitas di dalam bangunan'], k: 0, konsep: 'Radius metrik', g: 'Segment' }
];
var GRUP = ['Axial', 'VGA', 'Segment'];

// ---------------------------------------------------------------------------
// 4. BUTIR SUS (urutan baku Brooke 1996; ganjil positif, genap negatif)
// ---------------------------------------------------------------------------
var SUS = [
  'Saya rasa saya akan sering menggunakan SintaksRuang.',
  'Saya merasa SintaksRuang rumit tanpa alasan yang jelas.',
  'Saya merasa SintaksRuang mudah digunakan.',
  'Saya rasa saya butuh bantuan orang yang paham teknis untuk bisa memakai SintaksRuang.',
  'Saya merasa fitur-fitur di SintaksRuang terpadu dengan baik.',
  'Saya merasa banyak hal yang tidak konsisten di SintaksRuang.',
  'Saya bayangkan kebanyakan orang akan cepat belajar memakai SintaksRuang.',
  'Saya merasa SintaksRuang sangat merepotkan untuk digunakan.',
  'Saya merasa sangat percaya diri saat memakai SintaksRuang.',
  'Saya perlu mempelajari banyak hal sebelum bisa mulai memakai SintaksRuang.'
];
// Judul butir SUS di formulir diberi nomor supaya urutannya jelas.
function judulSus_(i) { return (i + 1) + '. ' + SUS[i]; }

// ===========================================================================
//  MENU DI SPREADSHEET
// ===========================================================================
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('SintaksRuang')
      .addItem('1. Buat semua formulir', 'buatSemuaFormulir')
      .addItem('2. Perbarui Rekap sekarang', 'perbaruiRekap')
      .addItem('3. Rekap otomatis setiap ada jawaban baru', 'pasangPemicuOtomatis')
      .addSeparator()
      .addItem('Tampilkan ulang sheet Tautan', 'tulisTautan')
      .addToUi();
  } catch (e) { /* tidak dijalankan dari spreadsheet */ }
}

// ===========================================================================
//  LANGKAH 1: BUAT SEMUA FORMULIR
// ===========================================================================
function buatSemuaFormulir() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('preId')) {
    var ok = tanya_('Formulir sudah pernah dibuat. Membuat lagi akan menghasilkan 3 formulir BARU ' +
                    '(formulir lama tidak dihapus). Lanjutkan?');
    if (!ok) return;
  }
  var ss = spreadsheet_();

  var pre = buatFormTes_(ss, 'Pre-test', 101, true);
  var post = buatFormTes_(ss, 'Post-test', 202, false);
  var sus = buatFormSus_(ss);

  props.setProperties({
    ssId: ss.getId(),
    preId: pre.getId(),
    postId: post.getId(),
    susId: sus.getId()
  });

  tulisKunci_(ss);
  tulisTautan();
  perbaruiRekap();
  beriTahu_('Selesai. 3 formulir sudah dibuat. Buka sheet "Tautan" untuk alamatnya.\n\n' +
            'Jangan lupa: di formulir Pre-test, buka Setelan → Kuis lalu matikan ' +
            '"Pertanyaan yang terlewat" dan "Jawaban benar".');
}

// ---------------------------------------------------------------------------
//  Bagian yang sama di semua formulir: persetujuan + kode peserta
// ---------------------------------------------------------------------------
function bagianAwal_(form, jenis) {
  form.setCollectEmail(false);
  form.setShowLinkToRespondAgain(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Terima kasih. Jawaban Anda sudah tersimpan.');

  var teks =
    'Anda diundang mengikuti penelitian tentang penggunaan aplikasi SintaksRuang ' +
    '(sintaksruang.iclass.id) untuk belajar Space Syntax. Anda akan mengerjakan tes konsep ' +
    'sebelum dan sesudah pembelajaran, lalu mengisi kuesioner pengalaman memakai aplikasi. ' +
    'Total waktu sekitar ' + KONFIG.lamaMenit + ' menit.\n\n' +
    'Keikutsertaan bersifat sukarela. Nilai tes ini tidak memengaruhi nilai mata kuliah Anda. ' +
    'Anda boleh berhenti kapan saja tanpa konsekuensi.\n\n' +
    'Kami tidak mengumpulkan nama, NIM, atau email. Jawaban dihubungkan hanya lewat kode peserta ' +
    'yang Anda buat sendiri. Data disajikan dalam bentuk ringkasan (rata-rata, grafik) di publikasi ' +
    'ilmiah dan disimpan oleh tim peneliti selama ' + KONFIG.lamaSimpanTahun + ' tahun.\n\n' +
    'Pertanyaan tentang penelitian ini dapat diajukan kepada: ' + KONFIG.peneliti + ', ' +
    KONFIG.kontak + ', ' + KONFIG.institusi + '.';
  form.setDescription('Formulir ' + jenis + '\n\n' + teks);

  // Persetujuan: "Tidak" langsung mengakhiri formulir (SUBMIT)
  var setuju = form.addMultipleChoiceItem().setTitle(T.setuju).setRequired(true);
  setuju.setChoices([
    setuju.createChoice(YA, FormApp.PageNavigationType.CONTINUE),
    setuju.createChoice(TIDAK, FormApp.PageNavigationType.SUBMIT)
  ]);

  form.addPageBreakItem().setTitle('Kode peserta')
    .setHelpText('Buat kode 6 karakter:\n' +
                 '1) dua huruf pertama nama ibu kandung (contoh SITI → SI)\n' +
                 '2) dua angka tanggal lahir Anda (contoh tanggal 7 → 07)\n' +
                 '3) dua angka terakhir nomor HP Anda (contoh …8215 → 15)\n' +
                 'Contoh kode: SI0715. Pakai kode yang SAMA di semua formulir.');

  var valid = FormApp.createTextValidation()
    .setHelpText('Format: 2 huruf + 4 angka, contoh SI0715')
    .requireTextMatchesPattern(POLA_KODE)
    .build();
  form.addTextItem().setTitle(T.kode).setRequired(true).setValidation(valid);
  form.addTextItem().setTitle(T.kelas)
    .setHelpText('Diisi otomatis jika dibuka dari aplikasi. Jika kosong, isi sesuai arahan dosen.');
  form.addTextItem().setTitle(T.versi)
    .setHelpText('Diisi otomatis oleh aplikasi. Boleh dibiarkan kosong.');
}

// ---------------------------------------------------------------------------
//  Formulir tes (pre/post). seed = pengacak urutan pilihan (beda per formulir)
// ---------------------------------------------------------------------------
function buatFormTes_(ss, jenis, seed, denganDataDasar) {
  var form = FormApp.create(KONFIG.awalanJudul + ' – ' + jenis + ' Konsep Space Syntax');
  form.setIsQuiz(true);
  bagianAwal_(form, jenis);

  if (denganDataDasar) {
    form.addPageBreakItem().setTitle('Data dasar');
    var sem = form.addListItem().setTitle(T.semester).setRequired(true);
    sem.setChoiceValues(['1', '2', '3', '4', '5', '6', '7', '8', 'Lebih dari 8', 'Pascasarjana']);
    form.addTextItem().setTitle(T.prodi).setRequired(true);
    form.addMultipleChoiceItem().setTitle(T.dmx).setRequired(true)
      .setChoiceValues(['Belum pernah', 'Pernah sekali', 'Sering']);
    form.addMultipleChoiceItem().setTitle(T.ss).setRequired(true)
      .setChoiceValues(['Ya', 'Tidak']);
  }

  form.addPageBreakItem().setTitle('Tes konsep Space Syntax')
    .setHelpText('15 soal pilihan ganda. Kerjakan sendiri tanpa membuka catatan. ' +
                 'Jika tidak tahu, pilih jawaban yang menurut Anda paling mungkin.');

  var acak = pengacak_(seed);
  SOAL.forEach(function (s) {
    var item = form.addMultipleChoiceItem().setTitle(s.t).setRequired(true).setPoints(1);
    var urut = acakUrutan_([0, 1, 2, 3], acak);
    item.setChoices(urut.map(function (i) { return item.createChoice(s.p[i], i === s.k); }));
  });

  form.setShuffleQuestions(true);
  hubungkanKeSheet_(ss, form, 'Jawaban ' + jenis);
  terbitkan_(form);
  return form;
}

// ---------------------------------------------------------------------------
//  Formulir SUS
// ---------------------------------------------------------------------------
function buatFormSus_(ss) {
  var form = FormApp.create(KONFIG.awalanJudul + ' – Kuesioner Kegunaan (SUS)');
  bagianAwal_(form, 'Kuesioner SUS');
  form.addTextItem().setTitle(T.log)
    .setHelpText('Diisi otomatis oleh aplikasi (jumlah analisis dan lama sesi). Boleh dibiarkan kosong.');

  form.addPageBreakItem().setTitle('Pengalaman memakai SintaksRuang')
    .setHelpText('Pilih angka 1 (Sangat tidak setuju) sampai 5 (Sangat setuju). ' +
                 'Jawab spontan sesuai pengalaman Anda, tidak ada jawaban benar atau salah.');
  SUS.forEach(function (_, i) {
    form.addScaleItem().setTitle(judulSus_(i)).setRequired(true)
      .setBounds(1, 5).setLabels('Sangat tidak setuju', 'Sangat setuju');
  });
  form.addParagraphTextItem().setTitle(T.terbuka1);
  form.addParagraphTextItem().setTitle(T.terbuka2);

  hubungkanKeSheet_(ss, form, 'Jawaban SUS');
  terbitkan_(form);
  return form;
}

// ---------------------------------------------------------------------------
//  Hubungkan formulir ke spreadsheet dan beri nama sheet jawabannya
// ---------------------------------------------------------------------------
function hubungkanKeSheet_(ss, form, namaSheet) {
  var sebelum = ss.getSheets().map(function (sh) { return sh.getSheetId(); });
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  SpreadsheetApp.flush();
  var ss2 = SpreadsheetApp.openById(ss.getId());
  ss2.getSheets().forEach(function (sh) {
    if (sebelum.indexOf(sh.getSheetId()) < 0) {
      try { sh.setName(namaUnik_(ss2, namaSheet)); } catch (e) { /* nama hanya kosmetik */ }
    }
  });
}

function namaUnik_(ss, nama) {
  var n = nama, i = 2;
  while (ss.getSheetByName(n)) { n = nama + ' (' + i + ')'; i++; }
  return n;
}

// Formulir baru bisa berstatus "belum diterbitkan" (aturan Google sejak 2026).
function terbitkan_(form) {
  try { if (form.setPublished) form.setPublished(true); } catch (e) { /* versi lama: sudah terbit */ }
  try { form.setAcceptingResponses(true); } catch (e) {}
}

// ===========================================================================
//  SHEET "Tautan": alamat formulir + isi riset_config.js untuk aplikasi
// ===========================================================================
function tulisTautan() {
  var props = PropertiesService.getScriptProperties();
  var ss = spreadsheet_();
  var daftar = [['pre', 'Pre-test', props.getProperty('preId')],
                ['post', 'Post-test', props.getProperty('postId')],
                ['sus', 'SUS', props.getProperty('susId')]];
  if (!daftar[0][2]) { beriTahu_('Formulir belum dibuat. Jalankan "buatSemuaFormulir" dulu.'); return; }

  var cfg = {};
  var baris = [['Formulir', 'Alamat untuk mahasiswa', 'Alamat untuk mengedit (khusus dosen)']];
  daftar.forEach(function (d) {
    var form = FormApp.openById(d[2]);
    var info = tautanIsianAwal_(form);
    cfg[d[0]] = info;
    baris.push([d[1], form.getPublishedUrl(), form.getEditUrl()]);
  });

  var sh = ss.getSheetByName('Tautan') || ss.insertSheet('Tautan');
  sh.clear();
  sh.getRange(1, 1, baris.length, 3).setValues(baris);
  sh.getRange(1, 1, 1, 3).setFontWeight('bold');

  var js = '/* riset_config.js – dibuat otomatis oleh SintaksRuang_Formulir.gs pada ' +
           new Date().toISOString() + ' */\nwindow.SR_RISET = ' + JSON.stringify(cfg, null, 2) + ';\n';
  sh.getRange(6, 1).setValue('Isi file public/riset_config.js untuk aplikasi (salin seluruh sel A7):')
    .setFontWeight('bold');
  sh.getRange(7, 1).setValue(js).setWrap(true);
  sh.setColumnWidth(1, 520);
  sh.setColumnWidth(2, 420);
  sh.setColumnWidth(3, 420);
  return js;
}

// Membuat tautan "pre-filled" contoh untuk menemukan nomor kolom (entry ID).
function tautanIsianAwal_(form) {
  var contoh = { kode: 'XKODEX', kelas: 'XKELASX', versi: 'XVERSIX', log: 'XLOGX' };
  var judulKe = { kode: T.kode, kelas: T.kelas, versi: T.versi, log: T.log };
  var resp = form.createResponse();
  var ada = {};
  form.getItems(FormApp.ItemType.TEXT).forEach(function (it) {
    Object.keys(judulKe).forEach(function (k) {
      if (it.getTitle() === judulKe[k]) {
        resp = resp.withItemResponse(it.asTextItem().createResponse(contoh[k]));
        ada[k] = true;
      }
    });
  });
  var url = resp.toPrefilledUrl();
  var hasil = { url: url.split('?')[0] };
  Object.keys(ada).forEach(function (k) {
    var m = url.match(new RegExp('(entry\\.\\d+)=' + contoh[k]));
    if (m) hasil[k] = m[1];
  });
  return hasil;
}

// ===========================================================================
//  SHEET "Kunci"
// ===========================================================================
function tulisKunci_(ss) {
  var sh = ss.getSheetByName('Kunci') || ss.insertSheet('Kunci');
  sh.clear();
  var baris = [['No (dokumen)', 'Soal', 'Jawaban benar', 'Konsep', 'Kelompok']];
  SOAL.forEach(function (s, i) { baris.push([i + 1, s.t, s.p[s.k], s.konsep, s.g]); });
  sh.getRange(1, 1, baris.length, 5).setValues(baris);
  sh.getRange(1, 1, 1, 5).setFontWeight('bold');
  sh.setColumnWidth(2, 520);
  sh.setColumnWidth(3, 360);
}

// ===========================================================================
//  LANGKAH 2: REKAP (satu baris per kode peserta)
// ===========================================================================
function perbaruiRekap() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('preId')) return;
  var ss = spreadsheet_();

  var pre = bacaTes_(props.getProperty('preId'));
  var post = bacaTes_(props.getProperty('postId'));
  var sus = bacaSus_(props.getProperty('susId'));

  var semua = {};
  [pre, post, sus].forEach(function (m) { Object.keys(m).forEach(function (k) { semua[k] = true; }); });
  var kode = Object.keys(semua).sort();

  var judul = ['Kode', 'Kelas', 'Versi aplikasi',
               'Semester', 'Prodi', 'depthmapX', 'Pernah belajar SS',
               'Pre total (0–15)', 'Post total (0–15)', 'Selisih', 'Normalized gain g'];
  GRUP.forEach(function (g) { judul.push('Pre ' + g); });
  GRUP.forEach(function (g) { judul.push('Post ' + g); });
  judul = judul.concat(['Skor SUS (0–100)', 'Ringkasan pemakaian', 'Waktu pre', 'Waktu post', 'Waktu SUS',
                        T.terbuka1, T.terbuka2]);
  var baris = [judul];

  kode.forEach(function (k) {
    var a = pre[k] || {}, b = post[k] || {}, c = sus[k] || {};
    var maks = SOAL.length;
    var selisih = (a.total != null && b.total != null) ? b.total - a.total : '';
    var gain = (a.total != null && b.total != null && a.total < maks) ?
               (b.total - a.total) / (maks - a.total) : '';
    var r = [k, a.kelas || b.kelas || c.kelas || '', b.versi || c.versi || a.versi || '',
             a[T.semester] || '', a[T.prodi] || '', a[T.dmx] || '', a[T.ss] || '',
             a.total != null ? a.total : '', b.total != null ? b.total : '', selisih, gain];
    GRUP.forEach(function (g) { r.push(a.grup ? a.grup[g] : ''); });
    GRUP.forEach(function (g) { r.push(b.grup ? b.grup[g] : ''); });
    r = r.concat([c.sus != null ? c.sus : '', c.log || '', a.waktu || '', b.waktu || '', c.waktu || '',
                  c[T.terbuka1] || '', c[T.terbuka2] || '']);
    baris.push(r);
  });

  var sh = ss.getSheetByName('Rekap') || ss.insertSheet('Rekap', 0);
  sh.clear();
  sh.getRange(1, 1, baris.length, judul.length).setValues(baris);
  sh.getRange(1, 1, 1, judul.length).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.setFrozenColumns(1);
  if (baris.length > 1) sh.getRange(2, 11, baris.length - 1, 1).setNumberFormat('0.00');

  // Ringkasan di bawah tabel
  var n = baris.length - 1;
  if (n > 0) {
    var r0 = baris.length + 2;
    var ringkas = [
      ['Jumlah peserta (kode unik)', n],
      ['Rata-rata pre', '=IFERROR(AVERAGE(H2:H' + baris.length + '),"")'],
      ['Rata-rata post', '=IFERROR(AVERAGE(I2:I' + baris.length + '),"")'],
      ['Rata-rata g', '=IFERROR(AVERAGE(K2:K' + baris.length + '),"")'],
      ['Rata-rata SUS', '=IFERROR(AVERAGE(R2:R' + baris.length + '),"")']
    ];
    sh.getRange(r0, 1, ringkas.length, 2).setValues(ringkas);
    sh.getRange(r0, 1, ringkas.length, 1).setFontWeight('bold');
  }
}

// Baca jawaban satu formulir. Jika satu kode mengisi lebih dari sekali,
// jawaban TERAKHIR yang dipakai.
function bacaUmum_(formId, olah) {
  var hasil = {};
  if (!formId) return hasil;
  var form = FormApp.openById(formId);
  form.getResponses().forEach(function (resp) {
    var m = {};
    resp.getItemResponses().forEach(function (ir) { m[ir.getItem().getTitle()] = ir.getResponse(); });
    if (m[T.setuju] !== YA) return;
    var kode = String(m[T.kode] || '').trim().toUpperCase();
    if (!kode) return;
    var o = { kelas: m[T.kelas] || '', versi: m[T.versi] || '', log: m[T.log] || '',
              waktu: resp.getTimestamp() };
    [T.semester, T.prodi, T.dmx, T.ss, T.terbuka1, T.terbuka2].forEach(function (t) { o[t] = m[t] || ''; });
    olah(resp, m, o);
    hasil[kode] = o;
  });
  return hasil;
}

function bacaTes_(formId) {
  var judulKe = {};
  SOAL.forEach(function (s) { judulKe[s.t] = s; });
  return bacaUmum_(formId, function (resp, m, o) {
    var total = 0, grup = {};
    GRUP.forEach(function (g) { grup[g] = 0; });
    // Skor dihitung ulang dari kunci di script (tidak bergantung pada setelan kuis)
    SOAL.forEach(function (s) {
      if (m[s.t] === s.p[s.k]) { total++; grup[s.g]++; }
    });
    o.total = total;
    o.grup = grup;
  });
}

function bacaSus_(formId) {
  return bacaUmum_(formId, function (resp, m, o) {
    var jumlah = 0, lengkap = true;
    SUS.forEach(function (_, i) {
      var x = Number(m[judulSus_(i)]);
      if (!(x >= 1 && x <= 5)) { lengkap = false; return; }
      jumlah += (i % 2 === 0) ? (x - 1) : (5 - x); // i=0 → butir 1 (ganjil)
    });
    o.sus = lengkap ? jumlah * 2.5 : null;
  });
}

// ===========================================================================
//  LANGKAH 3 (opsional): rekap otomatis setiap ada jawaban baru
// ===========================================================================
function pasangPemicuOtomatis() {
  var ss = spreadsheet_();
  var sudah = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'perbaruiRekap';
  });
  if (!sudah) ScriptApp.newTrigger('perbaruiRekap').forSpreadsheet(ss).onFormSubmit().create();
  beriTahu_(sudah ? 'Rekap otomatis sudah aktif.' : 'Rekap otomatis diaktifkan.');
}

// ===========================================================================
//  ALAT BANTU
// ===========================================================================
function spreadsheet_() {
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) {}
  if (ss) return ss;
  var id = PropertiesService.getScriptProperties().getProperty('ssId');
  if (id) return SpreadsheetApp.openById(id);
  ss = SpreadsheetApp.create(KONFIG.awalanJudul + ' – Data Penelitian');
  Logger.log('Spreadsheet baru: ' + ss.getUrl());
  return ss;
}

function beriTahu_(pesan) {
  Logger.log(pesan);
  try { SpreadsheetApp.getUi().alert(pesan); } catch (e) {}
}

function tanya_(pesan) {
  try {
    var ui = SpreadsheetApp.getUi();
    return ui.alert(pesan, ui.ButtonSet.YES_NO) === ui.Button.YES;
  } catch (e) { return true; }
}

// Pengacak sederhana dengan "seed" tetap (mulberry32) supaya hasilnya sama
// setiap kali script dijalankan ulang.
function pengacak_(seed) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function acakUrutan_(arr, acak) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(acak() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
