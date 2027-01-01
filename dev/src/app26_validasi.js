/* =====================================================================
 * SintaksRuang — bagian 26: BANTUAN → VALIDASI DENGAN depthmapX
 *
 * Halaman di jendela Bantuan (tab "Validasi depthmapX") yang menampilkan
 * hasil validasi Tahap B (SintaksRuang vs depthmapXcli 0.8.0 dan 0.10.0)
 * langsung di aplikasi, supaya pengguna, dosen, dan reviewer jurnal bisa
 * memeriksanya tanpa membuka repo:
 *
 *  1. Ringkasan per kelompok ukuran (VGA, isovist, axial, segmen).
 *  2. UJI ULANG DI BROWSER INI: denah uji yang sama dengan Tahap B dimuat,
 *     analisis dijalankan dengan pengaturan yang sama, lalu setiap elemen
 *     dibandingkan dengan ekspor ASLI depthmapXcli (public/validasi/*.csv,
 *     tidak diubah). Ini membuktikan bahwa versi yang sedang dibuka masih
 *     memberi angka yang sama, bukan hanya versi saat diuji dulu.
 *  3. Bandingkan dengan CSV depthmapX milik pengguna sendiri (denah sendiri).
 *  4. Cara pengujian, data uji, tabel lengkap per kolom (1.095 baris, bisa
 *     disaring dan diunduh), penyebab setiap selisih, dan toleransi.
 *
 * Aturan pencocokan & batas "identik" sama persis dengan skrip Tahap B
 * (paket_validasi_tahap_b/scripts/compare.py):
 *  - VGA dicocokkan lewat pusat sel (x, y); garis lewat kedua ujung, tanpa
 *    arah; koordinat dibulatkan ke 1/1000 satuan gambar.
 *  - selisih relatif = |a − b| / max(1, |a|, |b|); identik bila ≤ 10⁻⁵
 *    (≤ 10⁻⁴ untuk kolom Isovist). depthmapX menyimpan nilai sebagai float
 *    32-bit (± 7 digit), jadi selisih di bawah batas itu hanya pembulatan.
 *  - Drift Angle: selisih sudut diambil yang terkecil (mod 360°).
 *  - Nilai tak terdefinisi: aplikasi menulis NaN (kosong); depthmapX
 *    menulis −1 atau kosong. Keduanya dianggap sama.
 *  - R² = kuadrat korelasi Pearson antara nilai kedua program.
 *
 * Data ringkasan: dev/src/validasi_data.js (dibuat dev/gen_validasi.js dari
 * docs/validasi/hasil_per_kolom_tahap_b.csv). Laporan lengkap:
 * docs/VALIDASI_TAHAP_B.md. Tidak ada kode depthmapX yang disalin.
 * ===================================================================== */
const VL = (id, en) => (LANG === 'en' ? en : id);

var VB = {   // var: modul lain (app0 i18nRerender lewat showHelp) memeriksa typeof
  st: { scope: 'now', cat: 'all', data: 'all', q: '', diff: false },
  live: null,      // hasil uji ulang terakhir { time, ver, build, res: [...] }
  user: null,      // hasil perbandingan CSV pengguna
  DIR: 'validasi/',

  /* ---------- format angka ---------- */
  nf(v, d) { return v == null || !isFinite(v) ? '—' : Number(v).toLocaleString(LOC(), { maximumFractionDigits: d === undefined ? 3 : d }); },
  pct(p) { return p >= 100 ? '100' : Number(p).toLocaleString(LOC(), { maximumFractionDigits: 3 }); },
  rel(v) {
    if (v == null || !isFinite(v)) return '—';
    if (v === 0) return '0';
    const s = v < 1e-3 ? v.toExponential(1) : String(+v.toPrecision(3));
    return LANG === 'en' ? s : s.replace('.', ',');
  },
  r2(v) { return v == null || !isFinite(v) ? '—' : (LANG === 'en' ? v.toFixed(5) : v.toFixed(5).replace('.', ',')); },

  /* ---------- label kasus dalam bahasa Inggris ---------- */
  en(s) {
    if (LANG !== 'en') return s;
    const R = [[/SESUDAH perbaikan urutan/g, 'AFTER order fix'], [/opsi Samakan 0\.8\.0/g, '"Match 0.8.0" option'], [/\(bawaan\)/g, '(default)'],
      [/Sudut penuh/g, 'Full angular'], [/Topologis/g, 'Topological'], [/Metrik/g, 'Metric'], [/metrik/g, 'metric'], [/langkah/g, 'steps'], [/sudut/g, 'angular'],
      [/berbobot panjang/g, 'weighted by length'], [/isovist cepat/g, 'fast isovist'], [/global \+ lokal/g, 'global + local'], [/Segmen/g, 'Segment'],
      [/Jaringan contoh/g, 'Sample network'], [/Acak besar/g, 'Large random'], [/Acak/g, 'Random'], [/Galeri/g, 'Gallery'], [/Rumah/g, 'House'],
      [/Kawasan/g, 'District'], [/bangunan/g, 'buildings'], [/garis/g, 'lines'], [/segmen/g, 'segments'], [/\bsel\b/g, 'cell'], [/\bdari\b/g, 'from'],
      [/(\d)\.(\d{3})/g, '$1,$2'], [/(\d),(\d)(?= m\b)/g, '$1.$2'], [/; /g, ', ']];
    let t = s; for (const [a, b] of R) t = t.replace(a, b); return t;
  },

  /* ---------- kelompok ukuran & penyebab selisih ---------- */
  catOf(an, col) {
    if (/^Isovist/.test(col)) return 'iso';
    if (/^VGA/.test(an)) return 'vga';
    if (/^Axial/.test(an)) return 'axial';
    return 'seg';
  },
  causeOf(an, data, col, st) {
    if (/^Isovist (Area|Drift)/.test(col)) return 'isoArea';
    if (/^Isovist/.test(col)) return 'isoSpike';
    if (/Shortest-Path Angle/.test(col)) return 'sdTie';
    if (/^VGA/.test(an)) return /Kawasan/.test(data) ? 'vgaGraze' : 'vgaDepth';
    if (/^Axial/.test(an)) return st ? '' : 'axIso';
    if (/Choice/.test(col)) return st ? '' : 'segOrder';
    return '';
  },
  CAUSE: {
    isoArea: ['Luas isovist: aplikasi benar (dicek ray casting independen); depthmapX kehilangan sepotong ruang pada garis yang melewati 2+ ujung dinding.', 'Isovist area: the app is right (checked by independent ray casting); depthmapX loses a slice of visible space on lines through 2+ wall ends.'],
    isoSpike: ['"Duri" selebar nol pada poligon isovist (sel segaris ujung dinding). Luas tetap sama; aturan kasus batas kedua program berbeda.', 'Zero-width "spikes" in the isovist polygon (cells collinear with a wall end). Area is unchanged; the two programs use different edge-case rules.'],
    sdTie: ['Jalur terpendek kembar: beberapa jalur sama pendeknya, kedua program memilih jalur berbeda.', 'Tied shortest paths: several equally short paths, each program picks a different one.'],
    vgaDepth: ['2 sel: penelusuran kedalaman depthmapX sendiri berbeda dari BFS pada graf ekspornya; graf visibilitas sama.', '2 cells: depthmapX\'s own depth search differs from a BFS on its exported graph; the visibility graph is the same.'],
    vgaGraze: ['Satu garis pandang yang lewat 0,00005 mm dari sudut bangunan: depthmapX menganggapnya terlihat, aplikasi tidak. R² ≥ 0,9999.', 'One sight line passing 0.00005 mm from a building corner: depthmapX treats it as visible, the app does not. R² ≥ 0.9999.'],
    axIso: ['1.16.0: garis tanpa sambungan diberi 0, depthmapX menulis kosong (−1). Disamakan di 1.17.0.', '1.16.0: unconnected lines got 0, depthmapX writes empty (−1). Fixed in 1.17.0.'],
    segOrder: ['1.16.0: urutan penomoran segmen berbeda sehingga jalur kembar dipilih berbeda. Diperbaiki di 1.17.0 (100 % identik).', '1.16.0: different segment numbering order, so tied paths were chosen differently. Fixed in 1.17.0 (100 % identical).']
  },
  causeTxt(k) { return k && this.CAUSE[k] ? VL(this.CAUSE[k][0], this.CAUSE[k][1]) : ''; },

  /* ---------- ringkasan dari data (selalu konsisten dengan tabel) ---------- */
  summary() {
    const out = {};
    for (const r of VB_ROWS) {
      const c = VB_CASES[r[0]]; if (!c[0]) continue;
      const k = this.catOf(c[2], r[1]);
      const o = out[k] || (out[k] = { cases: new Set(), cols: 0, full: 0, minPct: 100, minR2: 1 });
      o.cases.add(r[0]); o.cols++; if (r[3] === r[2]) o.full++;
      o.minPct = Math.min(o.minPct, r[4]); if (r[8] != null) o.minR2 = Math.min(o.minR2, r[8]);
    }
    return out;
  },

  /* =================================================================
   * HALAMAN
   * ================================================================= */
  html() {
    const S0 = this.summary();
    const card = (k, title, verdict, cls) => {
      const o = S0[k] || { cases: new Set(), cols: 0, full: 0, minPct: 100 };
      return `<div class="vb-card ${cls}"><div class="vb-ct">${title}</div><div class="vb-cn">${this.nf(o.full, 0)} / ${this.nf(o.cols, 0)}</div>
        <div class="vb-cs">${VL('kolom identik 100 % pada', 'columns 100 % identical in')} ${o.cases.size} ${VL('uji', 'tests')}</div><div class="vb-cv">${verdict}</div></div>`;
    };
    const live = this.liveHTML(), user = this.userHTML();
    return `<div class="vb">
<h3>${VL('Validasi dengan depthmapX', 'Validation against depthmapX')}</h3>
<p>${VL(`Angka ${APP_NAME} dibandingkan dengan <b>depthmapXcli 0.8.0 dan 0.10.0</b> (dibangun dari kode sumber resmi SpaceGroupUCL/depthmapX) pada enam data uji, per sel dan per garis. Halaman ini berisi ringkasan, <b>uji ulang yang bisa Anda jalankan sendiri sekarang</b>, perbandingan dengan CSV depthmapX Anda, tabel lengkap per kolom, dan penyebab setiap selisih.`,
      `${APP_NAME} values were compared with <b>depthmapXcli 0.8.0 and 0.10.0</b> (built from the official SpaceGroupUCL/depthmapX source) on six test datasets, cell by cell and line by line. This page holds the summary, <b>a re-test you can run yourself right now</b>, a comparison with your own depthmapX CSV, the full per-column table, and the cause of every difference.`)}</p>
<p class="vb-nav">${[['vbSum', VL('Ringkasan', 'Summary')], ['vbLive', VL('Uji ulang sekarang', 'Re-run now')], ['vbUser', VL('CSV depthmapX Anda', 'Your depthmapX CSV')], ['vbMethod', VL('Cara pengujian', 'Method')], ['vbTable', VL('Tabel per kolom', 'Per-column table')], ['vbCause', VL('Penyebab selisih', 'Causes')], ['vbTol', VL('Toleransi', 'Tolerances')]].map(([id, t]) => `<a href="#" data-vbgo="${id}">${t}</a>`).join(' · ')}</p>

<h3 id="vbSum">1. ${VL('Ringkasan (versi sekarang)', 'Summary (current version)')}</h3>
<div class="vb-cards">
${card('axial', 'Axial', VL('Semua kolom identik (termasuk Choice, Integration, RA/RRA, Entropy), bawaan vs 0.10.0 dan opsi "Samakan 0.8.0" vs 0.8.0.', 'All columns identical (incl. Choice, Integration, RA/RRA, Entropy), default vs 0.10.0 and "Match 0.8.0" option vs 0.8.0.'), 'ok')}
${card('seg', VL('Segmen', 'Segment'), VL('Semua kolom identik: Tulip 8/16/1024, sudut penuh, topologis, metrik, berbobot, stub 40 %; 107 hingga 13.312 segmen.', 'All columns identical: Tulip 8/16/1024, full angular, topological, metric, weighted, 40 % stubs; 107 to 13,312 segments.'), 'ok')}
${card('vga', 'VGA', VL(`Identik pada denah bangunan tertutup rapi. Peta kawasan: selisih kecil karena 1 garis pandang menyerempet sudut (Integration [HH] R² = 0,99994; semua kolom R² ≥ ${this.r2(S0.vga ? S0.vga.minR2 : 1)}).`, `Identical on clean, closed building plans. District map: small differences from 1 grazing sight line (Integration [HH] R² = 0.99994; all columns R² ≥ ${this.r2(S0.vga ? S0.vga.minR2 : 1)}).`), 'mid')}
${card('iso', 'Isovist', VL('Area & Max Radial sama pada 99,5–100 % sel; di sel yang berbeda aplikasi yang benar. Keliling/oklusivitas: beda konvensi kasus batas.', 'Area & Max Radial equal in 99.5–100 % of cells; where they differ the app is right. Perimeter/occlusivity: different edge-case convention.'), 'mid')}
</div>
<p class="muted small">${VL('Angka kartu dihitung dari tabel per kolom di bawah (status "versi sekarang"). VGA dan isovist diuji pada 1.16.0; kodenya tidak berubah sesudahnya. Axial dan segmen diuji ulang pada 1.17.0, sesudah perbaikan urutan segmen.', 'Card figures are computed from the per-column table below ("current version"). VGA and isovist were tested on 1.16.0; that code has not changed since. Axial and segment were re-tested on 1.17.0, after the segment order fix.')}</p>

<p>${VL('<b>Tahap C (1.29.1)</b> — fitur baru 1.29.0 dibandingkan dengan depthmapXcli 0.10.0 yang dibangun dari kode resmi: VGA metrik dan sudut (termasuk Metric Mean Penn Distance) dan bangunan bertingkat dengan tangga digabung identik pada 4 denah (4.778 sel, 33 kolom, 157.674 nilai); all-line map, fewest-line (subsets), dan fewest-line (minimal) identik garis per garis pada 8 denah (1.123, 334, dan 53 garis). Uji C1–C3 di bawah mengulang sebagian dari pengujian itu. Rincian: <code>docs/VALIDASI_TAHAP_C.md</code>.', '<b>Phase C (1.29.1)</b> — the new 1.29.0 features compared with depthmapXcli 0.10.0 built from the official source: metric and angular VGA (including Metric Mean Penn Distance) and multi-storey buildings with merged stairs are identical on 4 plans (4,778 cells, 33 columns, 157,674 values); the all-line, fewest-line (subsets) and fewest-line (minimal) maps are identical line by line on 8 plans (1,123, 334 and 53 lines). Tests C1–C3 below repeat part of that test. Details: <code>docs/VALIDASI_TAHAP_C.md</code>.')}</p>

<h3 id="vbLive">2. ${VL('Uji ulang sekarang di browser ini', 'Re-run the test now in this browser')}</h3>
<p>${VL('Tombol di bawah memuat denah uji yang sama dengan Tahap B, menjalankan analisis dengan pengaturan yang sama, lalu membandingkan <b>setiap elemen</b> dengan file ekspor asli depthmapXcli. Hasilnya membuktikan versi yang sedang Anda buka, bukan hanya versi saat diuji dulu.', 'The buttons below load the same test plan as in Phase B, run the analysis with the same settings and compare <b>every element</b> with the original depthmapXcli export file. The result proves the version you have open now, not only the version tested back then.')}</p>
<div class="vb-tests">${this.TESTS.map(t => `<div class="vb-test"><b>${VL(t.title[0], t.title[1])}</b><br><span class="muted small">${VL(t.par[0], t.par[1])} · depthmapXcli ${t.dmx} · <a href="${this.DIR + t.ref}" download>${VL('CSV depthmapX', 'depthmapX CSV')}</a> · <a href="${this.DIR + t.file}" download>DXF</a></span><br><button class="btn sm" data-vbrun="${t.id}">${VL('Jalankan uji ini', 'Run this test')}</button></div>`).join('')}</div>
<p><button class="btn primary" data-vbrun="all">${VL('Jalankan semua uji', 'Run all tests')}</button> <span class="muted small">${VL('Hanya beberapa detik. Denah yang sedang terbuka akan diganti (simpan proyek dulu bila perlu).', 'Takes a few seconds. The plan that is open now will be replaced (save your project first if needed).')}</span></p>
<div id="vbLiveOut">${live}</div>

<h3 id="vbUser">3. ${VL('Bandingkan dengan CSV depthmapX Anda (denah sendiri)', 'Compare with your own depthmapX CSV (your own plan)')}</h3>
<ol class="small">
<li>${VL('Jalankan analisis yang sama di depthmapX dan di aplikasi ini pada DXF yang sama (ukuran sel, titik isi, radius, dan opsi sama).', 'Run the same analysis in depthmapX and in this app on the same DXF (same cell size, fill point, radius and options).')}</li>
<li>${VL('Di depthmapX: <i>Map → Export → Export attribute table</i> (CSV atau teks bertab).', 'In depthmapX: <i>Map → Export → Export attribute table</i> (CSV or tab-separated text).')}</li>
<li>${VL('Pilih file itu di bawah. Aplikasi mencocokkan elemen lewat koordinat dan membandingkan kolom yang namanya sama dengan hasil analisis yang sedang terbuka (VGA, axial, atau segmen).', 'Choose that file below. The app matches elements by coordinates and compares the columns whose names match the analysis result that is open now (VGA, axial or segment).')}</li>
</ol>
<p><input type="file" id="vbUserFile" accept=".csv,.txt,.tsv,text/csv,text/plain"></p>
<div id="vbUserOut">${user}</div>

<h3 id="vbMethod">4. ${VL('Cara pengujian', 'Test method')}</h3>
<table><tr><th>${VL('Butir', 'Item')}</th><th>${VL('Isi', 'Details')}</th></tr>
<tr><td>${VL('Program pembanding', 'Reference program')}</td><td>depthmapXcli <b>0.8.0</b> (tag <code>v0.8.0</code>, commit <code>1d4e867</code>) ${VL('dan', 'and')} <b>0.10.0</b> (commit <code>6824882</code>, 22-11-2026), ${VL('dibangun dari kode sumber resmi', 'built from the official source')} <code>github.com/SpaceGroupUCL/depthmapX</code> (GPL-3.0), Linux, GCC 13.3, Release, ${VL('tanpa perubahan', 'unmodified')}.</td></tr>
<tr><td>${VL('Aplikasi', 'App')}</td><td>${VL('SintaksRuang 1.16.0 (VGA, isovist) dan 1.17.0 (axial, segmen) di Google Chrome headless, lewat fungsi yang sama dengan tombol di layar. Nilai diambil dengan presisi penuh (float64).', 'SintaksRuang 1.16.0 (VGA, isovist) and 1.17.0 (axial, segment) in headless Google Chrome, through the same functions as the on-screen buttons. Values taken at full precision (float64).')}</td></tr>
<tr><td>${VL('Pencocokan', 'Matching')}</td><td>${VL('VGA per sel lewat koordinat pusat sel (x, y); axial dan segmen lewat koordinat kedua ujung garis (tanpa arah).', 'VGA per cell by cell-centre coordinates (x, y); axial and segment by both line end coordinates (direction ignored).')}</td></tr>
<tr><td>${VL('Batas "identik"', '"Identical" threshold')}</td><td>${VL('Selisih relatif ≤ 10⁻⁵ terhadap max(1, |a|, |b|); kolom isovist ≤ 10⁻⁴. depthmapX menyimpan nilai sebagai <code>float</code> (± 7 digit), jadi selisih di bawah batas ini hanya pembulatan.', 'Relative difference ≤ 10⁻⁵ of max(1, |a|, |b|); isovist columns ≤ 10⁻⁴. depthmapX stores values as <code>float</code> (± 7 digits), so differences below this are rounding only.')}</td></tr>
<tr><td>${VL('Statistik', 'Statistics')}</td><td>${VL('% elemen identik, selisih relatif maksimum, persentil ke-99 selisih relatif, dan R² antara kedua program.', '% identical elements, maximum relative difference, 99th percentile of relative difference, and R² between the two programs.')}</td></tr>
</table>
<p><b>${VL('Data uji', 'Test data')}</b></p>
<table><tr><th>${VL('Kode', 'Code')}</th><th>Data</th><th>${VL('Isi', 'Contents')}</th><th>${VL('Tujuan', 'Purpose')}</th></tr>
<tr><td>V1</td><td>${VL('Denah galeri contoh (layer dinding)', 'Sample gallery plan (wall layer)')}</td><td>${VL('44 dinding; sel 0,5 m (3.896 sel) dan 1 m (876 sel)', '44 walls; 0.5 m cells (3,896) and 1 m cells (876)')}</td><td>${VL('Pembanding lama, ukuran lokal', 'Earlier benchmark, local measures')}</td></tr>
<tr><td>V2</td><td>${VL('Rumah buatan', 'Synthetic house')}</td><td>${VL('ruang, pintu, 6 kolom 0,4 m, 2 dinding miring, void bersegi-16; sel 0,5 m (2.146) dan 1 m (500)', 'rooms, doors, six 0.4 m columns, 2 slanted walls, 16-sided void; 0.5 m (2,146) and 1 m (500) cells')}</td><td>${VL('Kasus menyerempet dan segaris', 'Grazing and collinear cases')}</td></tr>
<tr><td>V3</td><td>${VL('Kawasan buatan 240 × 240 m', 'Synthetic 240 × 240 m district')}</td><td>${VL('294 bangunan diputar acak (1.180 dinding); sel 2 m (12.261 sel)', '294 randomly rotated buildings (1,180 walls); 2 m cells (12,261)')}</td><td>${VL('Peta besar, isovist cepat', 'Large map, fast isovist')}</td></tr>
<tr><td>A1</td><td>${VL('Jaringan jalan contoh', 'Sample street network')}</td><td>${VL('25 garis axial, 107 segmen', '25 axial lines, 107 segments')}</td><td>${VL('Pembanding lama', 'Earlier benchmark')}</td></tr>
<tr><td>A2</td><td>${VL('Jaringan acak', 'Random network')}</td><td>${VL('47 garis, 4 <i>unlink</i>, 217 segmen', '47 lines, 4 <i>unlinks</i>, 217 segments')}</td><td>${VL('Unlink dan stub 40 %', 'Unlinks and 40 % stubs')}</td></tr>
<tr><td>A3</td><td>${VL('Jaringan acak besar', 'Large random network')}</td><td>${VL('498 garis, 13.312 segmen', '498 lines, 13,312 segments')}</td><td>${VL('Skala kota', 'City scale')}</td></tr>
</table>
<p class="small">${VL('Parameter: VGA radius n dan 3; axial radius n,3 (A3: n,3,5) dengan Choice, ukuran lokal, dan RA/RRA; segmen Tulip 1024 metrik n,150,300, Tulip 1024 berbobot panjang segmen, Tulip 8 langkah n,3, Tulip 16 sudut n,1,2, sudut penuh n,1,2, topologis n,300, metrik n,300, dan stub 40 %.', 'Parameters: VGA radius n and 3; axial radius n,3 (A3: n,3,5) with Choice, local measures and RA/RRA; segment Tulip 1024 metric n,150,300, Tulip 1024 weighted by segment length, Tulip 8 steps n,3, Tulip 16 angular n,1,2, full angular n,1,2, topological n,300, metric n,300, and 40 % stubs.')}</p>

<h3 id="vbTable">5. ${VL('Tabel lengkap per kolom', 'Full per-column table')}</h3>
<div class="vb-filters">
<label>${VL('Versi', 'Version')} <select data-vbf="scope"><option value="now">${VL('Versi sekarang', 'Current version')}</option><option value="old">${VL('1.16.0 sebelum perbaikan', '1.16.0 before fixes')}</option><option value="all">${VL('Semua', 'All')}</option></select></label>
<label>${VL('Kelompok', 'Group')} <select data-vbf="cat"><option value="all">${VL('Semua', 'All')}</option><option value="vga">VGA</option><option value="iso">Isovist</option><option value="axial">Axial</option><option value="seg">${VL('Segmen', 'Segment')}</option></select></label>
<label>${VL('Data uji', 'Test data')} <select data-vbf="data"><option value="all">${VL('Semua', 'All')}</option>${[...new Set(VB_CASES.map(c => c[3]))].map(d => `<option value="${escapeHtml(d)}">${escapeHtml(this.en(d))}</option>`).join('')}</select></label>
<label>${VL('Kolom', 'Column')} <input type="text" data-vbf="q" placeholder="${VL('mis. Choice', 'e.g. Choice')}" style="width:110px"></label>
<label class="chk"><input type="checkbox" data-vbf="diff"> ${VL('hanya yang berbeda', 'differences only')}</label>
<button class="btn sm" data-vbcsv="table">${VL('Unduh CSV', 'Download CSV')}</button>
</div>
<div id="vbTableOut"></div>

<h3 id="vbCause">6. ${VL('Penyebab setiap selisih', 'Cause of each difference')}</h3>
<dl class="vb-causes">
<dt id="vbc-isoArea">${VL('Isovist Area dan Drift (aplikasi benar)', 'Isovist Area and Drift (the app is right)')}</dt>
<dd>${VL('17 sel (V1 0,5 m) dan 4 sel (V1 1 m) yang luasnya berbeda diuji dengan <b>ray casting brute force independen</b> (200.000 sinar per titik). Aplikasi sama dengan acuan di <b>semua</b> sel (galat < 0,02 %); depthmapX tidak sama di satu pun (galat hingga 8 %). Semua sel itu berada pada garis yang melewati dua ujung dinding atau lebih; algoritma isovist depthmapX (pohon BSP, <code>salalib/isovist.cpp</code>) kadang kehilangan sepotong ruang terlihat pada kasus ini. Drift ikut berbeda karena dihitung dari poligon yang sama.', '17 cells (V1 0.5 m) and 4 cells (V1 1 m) with a different area were checked by <b>independent brute-force ray casting</b> (200,000 rays per point). The app matches the reference in <b>all</b> of them (error < 0.02 %); depthmapX in none (error up to 8 %). All these cells lie on a line through two or more wall ends; depthmapX\'s isovist algorithm (BSP tree, <code>salalib/isovist.cpp</code>) sometimes loses a slice of visible space there. Drift differs too because it comes from the same polygon.')}</dd>
<dt id="vbc-isoSpike">${VL('Isovist Perimeter, Occlusivity, Compactness, Min Radial ("duri" selebar nol)', 'Isovist Perimeter, Occlusivity, Compactness, Min Radial (zero-width "spikes")')}</dt>
<dd>${VL('Pada 79 dari 80 sel yang kelilingnya berbeda, poligon depthmapX memuat tepi yang keluar lalu kembali di garis yang sama. Contoh V1 titik (24,5; 10) segaris dinding y = 10: poligon depthmapX berjalan (0; 10) → (24,5; 10) → (6; 10), keliling bertambah 37 m, luas tetap. Duri ini juga membuat Min Radial = 0 di depthmapX. Sel terdampak: 0,008–2,6 %. Ini soal aturan kasus batas, bukan salah hitung.', 'In 79 of 80 cells with a different perimeter, the depthmapX polygon contains an edge that goes out and back along the same line. Example V1 point (24.5; 10), collinear with wall y = 10: the depthmapX polygon runs (0; 10) → (24.5; 10) → (6; 10), adding 37 m of perimeter with no change in area. The spike also makes Min Radial = 0 in depthmapX. Affected cells: 0.008–2.6 %. This is an edge-case convention, not a calculation error.')}</dd>
<dt id="vbc-vgaDepth">${VL('VGA pada rumah V2 0,5 m (2 sel)', 'VGA on house V2 0.5 m (2 cells)')}</dt>
<dd>${VL('Connectivity 100 % sama, tetapi 2 sel punya Mean Depth berbeda ≤ 0,13 %. BFS ulang pada <b>graf ekspor depthmapX sendiri</b> memberi angka aplikasi, jadi selisih muncul di penelusuran kedalaman depthmapX, bukan di graf visibilitas.', 'Connectivity is 100 % equal, but 2 cells have Mean Depth differing by ≤ 0.13 %. A BFS on <b>depthmapX\'s own exported graph</b> gives the app\'s values, so the difference arises in depthmapX\'s depth search, not in the visibility graph.')}</dd>
<dt id="vbc-vgaGraze">${VL('VGA pada kawasan V3', 'VGA on district V3')}</dt>
<dd>${VL('Satu garis pandang, dari (44; 116) ke (222; 120), lewat 0,00005 mm dari sudut bangunan: depthmapX menganggapnya terlihat, aplikasi tertutup (toleransi 10⁻⁷ × ukuran sel). Satu garis ini mengubah kedalaman banyak sel sedikit: Integration [HH] R² = 0,99994, 99 % sel selisihnya ≤ 0,39 %. Dari 896 pasangan sel yang berbeda antara kedua graf, 895 sesuai uji geometri eksak versi aplikasi.', 'One sight line, from (44; 116) to (222; 120), passes 0.00005 mm from a building corner: depthmapX treats it as visible, the app as blocked (tolerance 10⁻⁷ × cell size). This single line changes the depth of many cells slightly: Integration [HH] R² = 0.99994, 99 % of cells differ by ≤ 0.39 %. Of 896 differing cell pairs between the two graphs, 895 agree with the app\'s exact geometry test.')}</dd>
<dt id="vbc-sdTie">${VL('Step depth: Metric Shortest-Path Angle (9 sel)', 'Step depth: Metric Shortest-Path Angle (9 cells)')}</dt>
<dd>${VL('Beberapa jalur sama pendeknya secara metrik; sudut kumulatif bergantung pada jalur yang dipilih. Ukuran step depth lain identik.', 'Several paths are equally short metrically; the cumulative angle depends on which path is picked. Other step-depth measures are identical.')}</dd>
<dt id="vbc-axIso">${VL('Axial: garis tanpa sambungan (hanya 1.16.0)', 'Axial: unconnected lines (1.16.0 only)')}</dt>
<dd>${VL('depthmapX menulis −1 ("tidak ada nilai") untuk Choice dan Total Depth garis yang tidak berpotongan dengan garis lain; 1.16.0 menulis 0. <b>Disamakan di 1.17.0.</b>', 'depthmapX writes −1 ("no value") for Choice and Total Depth of a line that crosses no other line; 1.16.0 wrote 0. <b>Fixed in 1.17.0.</b>')}</dd>
<dt id="vbc-segOrder">${VL('Segmen: urutan penomoran (hanya 1.16.0)', 'Segment: numbering order (1.16.0 only)')}</dt>
<dd>${VL('depthmapX menyimpan setiap garis dengan titik awal di ujung yang x-nya lebih kecil (bila sama, y lebih kecil; <code>genlib/p2dpoly.cpp</code>) dan menomori segmen dari ujung itu. Bila ada beberapa jalur yang sama murahnya, urutan kunjungan menentukan jalur yang mendapat hitungan Choice. 1.16.0 menomori dari titik awal di DXF, sehingga Choice berbeda pada Tulip 8/16, topologis, dan jaringan besar; kedalaman/Integration/NAIN tetap sama. <b>Diperbaiki di 1.17.0</b> (<code>Geo.orientLinesLikeDepthmap</code>): semua kolom segmen 100 % identik.', 'depthmapX stores each line starting at the end with the smaller x (if equal, smaller y; <code>genlib/p2dpoly.cpp</code>) and numbers segments from that end. With several equally cheap paths, the visiting order decides which path gets the Choice count. 1.16.0 numbered from the DXF start point, so Choice differed for Tulip 8/16, topological and large networks; depth/Integration/NAIN were equal. <b>Fixed in 1.17.0</b> (<code>Geo.orientLinesLikeDepthmap</code>): all segment columns 100 % identical.')}</dd>
</dl>
<p class="small">${VL('Perbedaan yang disengaja: garis axial yang tidak tersambung tetap muncul di peta segmen aplikasi sebagai segmen tunggal, sedangkan depthmapX membuangnya. Nilai segmen lain tidak terpengaruh. depthmapX 0.8.0 = 0.10.0 untuk VGA, isovist, dan segmen; pada axial keduanya hanya berbeda di Integration [P-value] dan RA [Penn].', 'Deliberate difference: unconnected axial lines stay in the app\'s segment map as single segments, while depthmapX drops them. Other segment values are unaffected. depthmapX 0.8.0 = 0.10.0 for VGA, isovist and segment; for axial they differ only in Integration [P-value] and RA [Penn].')}</p>

<h3 id="vbTol">7. ${VL('Toleransi yang disarankan untuk publikasi', 'Recommended tolerances for publication')}</h3>
<table><tr><th>${VL('Kelompok ukuran', 'Measure group')}</th><th>${VL('Toleransi', 'Tolerance')}</th><th>${VL('Dasar', 'Basis')}</th></tr>
<tr><td>${VL('VGA, axial, segmen', 'VGA, axial, segment')}</td><td>${VL('selisih relatif ≤ 10⁻⁵', 'relative difference ≤ 10⁻⁵')}</td><td>${VL('presisi <code>float</code> depthmapX', 'depthmapX <code>float</code> precision')}</td></tr>
<tr><td>Isovist Area, Max Radial</td><td>≤ 10⁻⁴</td><td>${VL('presisi koordinat poligon', 'polygon coordinate precision')}</td></tr>
<tr><td>Isovist Perimeter, Occlusivity, Compactness, Min Radial</td><td>${VL('laporkan % sel identik + penjelasan duri', 'report % identical cells + spike explanation')}</td><td>${VL('konvensi kasus batas berbeda', 'different edge-case convention')}</td></tr>
<tr><td>${VL('Data dengan garis pandang menyerempet sudut (peta kota)', 'Data with grazing sight lines (city maps)')}</td><td>${VL('R² ≥ 0,9999 dan p99 selisih ≤ 0,5 %', 'R² ≥ 0.9999 and p99 difference ≤ 0.5 %')}</td><td>${VL('sensitivitas graf visibilitas terhadap 1 garis pandang', 'sensitivity of the visibility graph to 1 sight line')}</td></tr>
</table>
<p>${VL('Contoh kalimat metodologi:', 'Example methods sentence:')}</p>
<blockquote id="vbSentence">${VL('Seluruh ukuran VGA, axial, dan segmen dibandingkan dengan depthmapXcli 0.8.0 dan 0.10.0 pada enam data uji. Ukuran dianggap identik bila selisih relatifnya ≤ 10⁻⁵ (≤ 10⁻⁴ untuk isovist).', 'All VGA, axial and segment measures were compared with depthmapXcli 0.8.0 and 0.10.0 on six test datasets. Measures were considered identical when their relative difference was ≤ 10⁻⁵ (≤ 10⁻⁴ for isovist).')}</blockquote>
<p><button class="btn sm" data-vbcopy="1">${VL('Salin kalimat', 'Copy sentence')}</button></p>

<h3>8. ${VL('Mengulang seluruh uji (reviewer atau tim)', 'Repeating the full test (reviewers or team)')}</h3>
<p class="small">${VL('Laporan lengkap: <code>docs/VALIDASI_TAHAP_B.md</code> di repo. Tabel per kolom: <code>docs/validasi/hasil_per_kolom_tahap_b.csv</code>. Paket uji lengkap (DXF, skrip pembanding, semua CSV kedua program) disimpan terpisah sebagai <code>paket_validasi_tahap_b.zip</code>: bangun depthmapXcli dari kode resmi, jalankan skrip <code>dx_vga.sh</code>/<code>dx_line.sh</code> dan <code>app_run.py</code>, lalu <code>compare.py</code> dan <code>summary.py</code>. Tidak ada kode depthmapX yang disalin ke aplikasi; SintaksRuang berlisensi GPL-3.0.', 'Full report: <code>docs/VALIDASI_TAHAP_B.md</code> in the repo. Per-column table: <code>docs/validasi/hasil_per_kolom_tahap_b.csv</code>. The full test package (DXF, comparison scripts, all CSVs of both programs) is kept separately as <code>paket_validasi_tahap_b.zip</code>: build depthmapXcli from the official source, run <code>dx_vga.sh</code>/<code>dx_line.sh</code> and <code>app_run.py</code>, then <code>compare.py</code> and <code>summary.py</code>. No depthmapX code is copied into the app; SintaksRuang is GPL-3.0.')}</p>
</div>`;
  },

  /* ---------- tabel per kolom (disaring) ---------- */
  filtered() {
    const f = this.st, q = f.q.trim().toLowerCase();
    return VB_ROWS.filter(r => {
      const c = VB_CASES[r[0]];
      if (f.scope === 'now' && !c[0]) return false;
      if (f.scope === 'old' && c[0]) return false;
      if (f.cat !== 'all' && this.catOf(c[2], r[1]) !== f.cat) return false;
      if (f.data !== 'all' && c[3] !== f.data) return false;
      if (q && !r[1].toLowerCase().includes(q)) return false;
      if (f.diff && r[3] === r[2]) return false;
      return true;
    });
  },
  tableHTML() {
    const R = this.filtered(), full = R.filter(r => r[3] === r[2]).length;
    let h = `<p class="small">${this.nf(R.length, 0)} ${VL('baris', 'rows')} · <b>${this.nf(full, 0)}</b> ${VL('kolom 100 % identik', 'columns 100 % identical')} · ${this.nf(R.length - full, 0)} ${VL('berbeda', 'differ')}</p>`;
    h += `<div class="vb-tw"><table class="vb-t"><thead><tr><th>${VL('Analisis', 'Analysis')}</th><th>Data</th><th>${VL('Kolom', 'Column')}</th><th>n</th><th>${VL('Identik', 'Identical')}</th><th>%</th><th>${VL('Selisih rel. maks.', 'Max rel. diff.')}</th><th>p99</th><th>R²</th><th>${VL('Penyebab', 'Cause')}</th></tr></thead><tbody>`;
    let last = -1;
    for (const r of R.slice(0, 1500)) {
      const c = VB_CASES[r[0]], ok = r[3] === r[2], cls = ok ? 'vb-ok' : r[4] >= 99 ? 'vb-mid' : 'vb-bad';
      const k = ok ? '' : this.causeOf(c[2], c[3], r[1], c[0]);
      const first = r[0] !== last; last = r[0];
      h += `<tr class="${first ? 'vb-first' : ''}"><td>${first ? escapeHtml(this.en(c[2])) + `<br><span class="muted small">${VL('diuji', 'tested')}: ${c[1]}${c[0] ? '' : ' (' + VL('sebelum perbaikan', 'before fix') + ')'}</span>` : ''}</td><td>${first ? escapeHtml(this.en(c[3])) : ''}</td><td>${escapeHtml(r[1])}</td><td class="num">${this.nf(r[2], 0)}</td><td class="num">${this.nf(r[3], 0)}</td><td class="num ${cls}">${this.pct(r[4])}</td><td class="num">${this.rel(r[6])}</td><td class="num">${this.rel(r[7])}</td><td class="num">${this.r2(r[8])}</td><td class="small">${k ? `<a href="#" data-vbgo="vbc-${k}">${escapeHtml(this.causeTxt(k))}</a>` : ''}</td></tr>`;
    }
    h += '</tbody></table></div>';
    return h;
  },
  tableCSV() {
    const q = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const L = [['status', 'versi_diuji', 'analisis', 'data', 'csv_aplikasi', 'csv_depthmapx', 'cocok_lokasi', 'hanya_aplikasi', 'hanya_depthmapx', 'kolom', 'n', 'identik', 'persen_identik', 'selisih_abs_maks', 'selisih_rel_maks', 'selisih_rel_p99', 'R2']];
    for (const r of this.filtered()) { const c = VB_CASES[r[0]]; L.push([c[0] ? 'sekarang' : 'sebelum_perbaikan', c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8]]); }
    return '# ' + APP_NAME + ' ' + APP_VERSION + ' — validasi Tahap B vs depthmapXcli 0.8.0/0.10.0; identik = selisih relatif <= 1e-5 (isovist 1e-4) terhadap max(1,|a|,|b|)\n' + L.map(r => r.map(q).join(',')).join('\n') + '\n';
  },

  /* =================================================================
   * PEMBANDING (sama dengan compare.py Tahap B)
   * ================================================================= */
  parseTable(text) {
    text = text.replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#'));
    if (!lines.length) throw new Error(VL('File kosong.', 'Empty file.'));
    const d0 = lines[0], sep = d0.includes('\t') ? '\t' : (d0.split(';').length > d0.split(',').length ? ';' : ',');
    const split = l => { if (sep !== ',' || !l.includes('"')) return l.split(sep); const o = []; let cur = '', qq = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (qq) { if (ch === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else qq = false; } else cur += ch; } else if (ch === '"') qq = true; else if (ch === sep) { o.push(cur); cur = ''; } else cur += ch; } o.push(cur); return o; };
    const head = split(lines[0]).map(h => h.trim().replace(/^"|"$/g, ''));
    const rows = lines.slice(1).map(l => split(l).map(v => { const t = v.trim(); if (t === '' || /^(nan|null)$/i.test(t)) return NaN; const x = Number(sep === ';' ? t.replace(',', '.') : t); return isNaN(x) ? t : x; }));
    return { head, rows };
  },
  appTable(model) {
    const M = model === 'vga' ? S.vga : model === 'axial' ? S.axial : S.seg;
    if (!M || !M.attrNames || !M.attrNames.length) return null;
    const names = M.attrNames.slice(), cols = names.map(k => M.attrs.get(k));
    if (model === 'vga') {
      const n = M.px.length, rows = [];
      for (let i = 0; i < n; i++) rows.push([M.px[i], M.py[i]].concat(cols.map(c => c[i])));
      return { head: ['x', 'y'].concat(names), rows };
    }
    const L = model === 'axial' ? M.lines : M.segs, n = L.length / 4, rows = [];
    for (let i = 0; i < n; i++) rows.push([L[4 * i], L[4 * i + 1], L[4 * i + 2], L[4 * i + 3]].concat(cols.map(c => c[i])));
    return { head: ['x1', 'y1', 'x2', 'y2'].concat(names), rows };
  },
  keyFn(head, kind) {
    const ix = n => head.indexOf(n), r = v => Math.round(v * 1000);
    if (kind === 'vga') { const x = ix('x'), y = ix('y'); return row => r(row[x]) + ',' + r(row[y]); }
    const a = ix('x1'), b = ix('y1'), c = ix('x2'), d = ix('y2');
    return row => { const p = [r(row[a]), r(row[b])], q = [r(row[c]), r(row[d])]; return (p[0] < q[0] || (p[0] === q[0] && p[1] <= q[1])) ? p + ';' + q : q + ';' + p; };
  },
  compare(A, D, kind, tol) {
    tol = tol || 1e-5;
    const ka = this.keyFn(A.head, kind), kd = this.keyFn(D.head, kind);
    const ia = new Map(), id = new Map();
    for (const r of A.rows) ia.set(ka(r), r);
    for (const r of D.rows) id.set(kd(r), r);
    const common = [...id.keys()].filter(k => ia.has(k));
    const res = { nApp: A.rows.length, nDx: D.rows.length, matched: common.length, onlyApp: ia.size - common.length, onlyDx: id.size - common.length, cols: [], missing: [] };
    const skip = new Set(['Ref', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'Depthmap_Ref']);
    for (let j = 0; j < D.head.length; j++) {
      const c = D.head[j]; if (skip.has(c)) continue;
      const ja = A.head.indexOf(c);
      if (ja < 0) { res.missing.push(c); continue; }
      let same = 0, n = 0, maxAbs = 0, maxRel = 0, worst = null; const rels = [], va = [], vb = [];
      const iso = c.startsWith('Isovist'), lim = iso ? Math.max(tol, 1e-4) : tol;
      for (const k of common) {
        const a = ia.get(k)[ja], b = id.get(k)[j];
        if (typeof a === 'string' || typeof b === 'string' || a === undefined || b === undefined) continue;
        n++;
        const ua = !isFinite(a), ub = !isFinite(b) || (b === -1 && (c.includes('Controllability') || c.includes('Clustering')));
        if (ua || ub) { if (ua && (ub || b === -1)) same++; else if (!worst) worst = [k, a, b]; continue; }
        let d = Math.abs(a - b);
        if (c.includes('Angle') && c.includes('Drift')) d = Math.min(d, Math.abs(360 - d));
        const rel = d / Math.max(1, Math.abs(a), Math.abs(b));
        rels.push(rel); va.push(a); vb.push(b);
        if (rel <= lim) same++;
        if (d > maxAbs) { maxAbs = d; worst = [k, a, b]; }
        if (rel > maxRel) maxRel = rel;
      }
      rels.sort((x, y) => x - y);
      const p99 = rels.length ? rels[Math.min(rels.length - 1, Math.floor(0.99 * rels.length))] : 0;
      let r2 = null;
      if (va.length > 2) {
        const ma = va.reduce((s, x) => s + x, 0) / va.length, mb = vb.reduce((s, x) => s + x, 0) / vb.length;
        let sab = 0, saa = 0, sbb = 0;
        for (let i = 0; i < va.length; i++) { const x = va[i] - ma, y = vb[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
        r2 = saa > 0 && sbb > 0 ? sab * sab / (saa * sbb) : (saa === 0 && sbb === 0 ? 1 : null);
      }
      res.cols.push({ col: c, n, same, pct: n ? 100 * same / n : 0, maxAbs, maxRel, p99, r2, worst });
    }
    return res;
  },
  resTable(res, ref) {
    // ref: Map kolom → baris Tahap B (untuk kolom "Tahap B")
    const full = res.cols.filter(c => c.same === c.n).length;
    let h = `<p class="small">${VL('Elemen cocok lokasi', 'Elements matched by location')}: <b>${this.nf(res.matched, 0)}</b> (${VL('aplikasi', 'app')} ${this.nf(res.nApp, 0)}, depthmapX ${this.nf(res.nDx, 0)}) · <b>${full} / ${res.cols.length}</b> ${VL('kolom 100 % identik', 'columns 100 % identical')}</p>`;
    h += `<div class="vb-tw"><table class="vb-t"><thead><tr><th>${VL('Kolom', 'Column')}</th><th>n</th><th>${VL('Identik', 'Identical')}</th><th>%</th><th>${VL('Selisih rel. maks.', 'Max rel. diff.')}</th><th>R²</th>${ref ? `<th>${VL('Tahap B', 'Phase B')}</th>` : ''}<th>${VL('Keterangan', 'Note')}</th></tr></thead><tbody>`;
    for (const c of res.cols) {
      const ok = c.same === c.n, cls = ok ? 'vb-ok' : c.pct >= 99 ? 'vb-mid' : 'vb-bad';
      const rb = ref && ref.get(c.col);
      const k = ok ? '' : this.causeOf(rb ? VB_CASES[rb[0]][2] : (res.kind === 'vga' ? 'VGA' : ''), rb ? VB_CASES[rb[0]][3] : '', c.col, 1);
      let note = ok ? '✔' : k ? `<a href="#" data-vbgo="vbc-${k}">${escapeHtml(this.causeTxt(k))}</a>` : (c.worst ? VL('contoh terjauh', 'largest example') + `: ${escapeHtml(c.worst[0])} → ${this.nf(c.worst[1], 6)} vs ${this.nf(c.worst[2], 6)}` : '');
      const tb = rb ? `${this.nf(rb[3], 0)}/${this.nf(rb[2], 0)} ${rb[3] === c.same && rb[2] === c.n ? '<span class="vb-ok">=</span>' : '<span class="vb-bad">≠</span>'}` : (ref ? '—' : '');
      h += `<tr><td>${escapeHtml(c.col)}</td><td class="num">${this.nf(c.n, 0)}</td><td class="num">${this.nf(c.same, 0)}</td><td class="num ${cls}">${this.pct(c.pct)}</td><td class="num">${this.rel(c.maxRel)}</td><td class="num">${this.r2(c.r2)}</td>${ref ? `<td class="num">${tb}</td>` : ''}<td class="small">${note}</td></tr>`;
    }
    h += '</tbody></table></div>';
    if (res.missing.length) h += `<p class="muted small">${VL('Kolom depthmapX yang tidak dihitung aplikasi (tidak dibandingkan)', 'depthmapX columns the app does not compute (not compared)')}: ${res.missing.map(escapeHtml).join(', ')}</p>`;
    return h;
  },

  /* =================================================================
   * UJI ULANG DI BROWSER (denah & pengaturan sama dengan Tahap B)
   * ================================================================= */
  segSetup(J) {
    $('#segSrc').value = 'axial'; $('#segSrc').dispatchEvent(new Event('change'));
    $('#segType').value = J.type; $('#segType').dispatchEvent(new Event('change'));
    $('#segStubOn').checked = false;
    $('#segBins').value = J.bins; $('#segRadType').value = J.radtype; $('#segRadii').value = J.radii;
    $('#segChoice').checked = true; $('#segChoiceMode').value = 'official';
    $('#segWeighted').checked = false; $('#segWeighted').dispatchEvent(new Event('change'));
    $('#axTol').value = '0';
  },
  TESTS: [
    { id: 'ax', title: ['A1 · Axial — jaringan jalan contoh (25 garis)', 'A1 · Axial — sample street network (25 lines)'],
      par: ['radius n,3; Choice; ukuran lokal; RA/RRA', 'radius n,3; Choice; local measures; RA/RRA'],
      file: 'jaringan-jalan-axial.dxf', role: 'axial', ref: 'dmx010_jaringan_axial_n3.csv', dmx: '0.10.0', kind: 'line', model: 'axial',
      setup() { $('#axRadii').value = 'n,3'; $('#axChoice').checked = true; $('#axChoiceMode').value = 'official'; $('#axLocal').checked = true; $('#axFull').checked = true; $('#axCompat').checked = false; $('#axTol').value = '0'; },
      run: () => runAxial() },
    { id: 's1024', title: ['A1 · Segmen Tulip 1024 (107 segmen)', 'A1 · Segment Tulip 1024 (107 segments)'],
      par: ['radius metrik n,150,300; Choice', 'metric radius n,150,300; Choice'],
      file: 'jaringan-jalan-axial.dxf', role: 'axial', ref: 'dmx080_jaringan_segmen_tulip1024_n150_300.csv', dmx: '0.8.0', kind: 'line', model: 'seg',
      setup() { VB.segSetup({ type: 'tulip', bins: 1024, radtype: 'metric', radii: 'n,150,300' }); },
      run: () => runSeg() },
    { id: 's8', title: ['A1 · Segmen Tulip 8 (107 segmen)', 'A1 · Segment Tulip 8 (107 segments)'],
      par: ['radius langkah n,3; Choice (uji perbaikan urutan 1.17.0)', 'step radius n,3; Choice (tests the 1.17.0 order fix)'],
      file: 'jaringan-jalan-axial.dxf', role: 'axial', ref: 'dmx080_jaringan_segmen_tulip8_langkah_n3.csv', dmx: '0.8.0', kind: 'line', model: 'seg',
      setup() { VB.segSetup({ type: 'tulip', bins: 8, radtype: 'steps', radii: 'n,3' }); },
      run: () => runSeg() },
    { id: 'vga', title: ['V1 · VGA — denah galeri, sel 1 m (876 sel)', 'V1 · VGA — gallery plan, 1 m cells (876 cells)'],
      par: ['global + lokal + isovist, radius n, titik isi (20; 12)', 'global + local + isovist, radius n, fill point (20; 12)'],
      file: 'galeri_dinding.dxf', role: 'wall', ref: 'dmx080_galeri_vga_sel1m.csv', dmx: '0.8.0', kind: 'vga', model: 'vga',
      setup() { changeGrid(1); fillAt(20, 12, true); $('#vgaGlobal').checked = true; $('#vgaLocal').checked = true; $('#vgaIso').checked = true; $('#vgaRadius').value = 'n'; VB.vgaPlus(false, false); },
      run: () => runVGA() },
    // ---- Tahap C (1.29.1): fitur 1.29.0 vs depthmapXcli 0.10.0 ----
    { id: 'vmet', title: ['C1 · VGA metrik & sudut — denah galeri, sel 1 m (876 sel)', 'C1 · Metric & angular VGA — gallery plan, 1 m cells (876 cells)'],
      par: ['VGA metrik radius n + VGA sudut, titik isi (20; 12)', 'metric VGA radius n + angular VGA, fill point (20; 12)'],
      file: 'galeri_dinding.dxf', role: 'wall', ref: 'dmx010_galeri_vga_metrik_sudut_sel1m.csv', dmx: '0.10.0', kind: 'vga', model: 'vga',
      setup() { changeGrid(1); fillAt(20, 12, true); $('#vgaGlobal').checked = false; $('#vgaLocal').checked = false; $('#vgaIso').checked = false; VB.vgaPlus(true, true); },
      run: () => runVGA() },
    { id: 'vlantai', title: ['C2 · Bangunan dua lantai, tangga digabung — sel 0,8 m (532 sel)', 'C2 · Two-storey building, stairs merged — 0.8 m cells (532 cells)'],
      par: ['2 pasangan gabung; global + lokal radius n, metrik n, sudut', '2 merge pairs; global + local radius n, metric n, angular'],
      file: 'dua_lantai_dinding.dxf', role: 'wall', ref: 'dmx010_dua_lantai_vga_gabung_sel08.csv', dmx: '0.10.0', kind: 'vga', model: 'vga',
      setup() {
        changeGrid(0.8); fillAt(1.5, 1.5, true); fillAt(21.5, 1.5, true);
        setTool('vmerge'); vmClick(1.5, 1.5); vmClick(21.5, 1.5); vmClick(14.5, 10.5); vmClick(34.5, 10.5); setTool('select');
        $('#vgaGlobal').checked = true; $('#vgaLocal').checked = true; $('#vgaIso').checked = false; $('#vgaRadius').value = 'n'; VB.vgaPlus(true, true);
      },
      run: () => runVGA() },
    { id: 'allline', title: ['C3 · All-line → fewest-line (minimal) — kawasan 20 blok (11 garis)', 'C3 · All-line → fewest-line (minimal) — 20-block district (11 lines)'],
      par: ['titik benih (2; 2); hasil dianalisis axial', 'seed point (2; 2); the result is analysed as an axial map'],
      file: 'kawasan_blok_dinding.dxf', role: 'wall', ref: 'dmx010_kawasan_fewest_minimal.csv', dmx: '0.10.0', kind: 'line', model: 'axial',
      setup() { $('#axRadii').value = 'n'; $('#axChoice').checked = false; $('#axLocal').checked = false; $('#axTol').value = '0'; },
      run: async () => { await alRun([2, 2]); await runAxial(); } }
  ],
  vgaPlus(m, a) {   // centang VGA metrik/sudut (radius n) dan matikan Through Vision
    const set = (id, v) => { const e = $(id); if (e) e.checked = v; };
    set('#vgaMetric', m); set('#vgaAngular', a); set('#vgaThru', false);
    const r = $('#vgaMetricR'); if (r) r.value = 'n';
    const q = $('#vgaAngularR'); if (q) q.value = 'n';
  },
  async fetchText(f) {
    const r = await fetch(this.DIR + f, { cache: 'no-cache' });
    if (!r.ok) throw new Error(VL(`File ${f} tidak bisa diambil (HTTP ${r.status}).`, `Could not fetch ${f} (HTTP ${r.status}).`));
    return r.text();
  },
  async loadPlan(t) {
    const res = Geo.parseDXF(await this.fetchText(t.file));
    resetAll();
    const layers = Array.from(res.layers.values()).filter(l => l.segs.length).sort((a, b) => a.name.localeCompare(b.name));
    for (const l of layers) addLayer(l.name, l.segs, t.role);
    S.units = 'meter'; S.fileName = VL('Uji validasi – ', 'Validation test – ') + t.file;
    zoomFit(); refreshAll();
  },
  refRows(t) {   // baris Tahap B untuk uji ini (versi sekarang), per kolom
    const m = new Map();
    if (!this.REFCASE[t.id]) return m;   // uji Tahap C tidak punya baris Tahap B
    VB_CASES.forEach((c, i) => { if (c[0] && c[5] === this.REFCASE[t.id]) for (const r of VB_ROWS) if (r[0] === i) m.set(r[1], r); });
    return m;
  },
  REFCASE: { ax: 'town_d10_axial.csv', s1024: 'town_d08_t1024m.csv', s8: 'town_d08_t8s.csv', vga: 'v1_galeri_d08_g1_rn.csv' },
  async runTests(which) {
    if (S.busy) { toast(VL('Masih ada proses berjalan.', 'A process is still running.'), 'warn'); return; }
    const list = which === 'all' ? this.TESTS : this.TESTS.filter(t => t.id === which);
    if (S.layers.length) {
      const v = await ask(VL('Uji ulang validasi', 'Re-run validation'), VL('Denah dan hasil analisis yang sekarang akan diganti dengan denah uji. Simpan proyek dulu bila masih diperlukan.', 'The current plan and results will be replaced by the test plan. Save your project first if you still need it.'),
        [{ label: VL('Batal', 'Cancel'), value: null }, { label: VL('Jalankan uji', 'Run test'), value: 'ok', kind: 'primary' }]);
      if (!v) return;
    }
    $('#helpModal').hidden = true;
    const guard = typeof netGuard === 'function' ? netGuard : null;
    const out = [];
    try {
      // denah uji Tahap B memang sama persis dengan yang diuji: lewati pemeriksaan jaringan otomatis (A1 punya 4 celah asli)
      if (guard) netGuard = async () => true;
      for (const t of list) {
        const r = { id: t.id, t0: performance.now() };
        try {
          const ref = this.parseTable(await this.fetchText(t.ref));
          await this.loadPlan(t);
          t.setup();
          await t.run();
          const A = this.appTable(t.model);
          if (!A) throw new Error(VL('Analisis tidak selesai (dibatalkan atau gagal).', 'The analysis did not finish (cancelled or failed).'));
          r.res = this.compare(A, ref, t.kind); r.res.kind = t.kind;
        } catch (e) { r.err = String((e && e.message) || e); }
        r.ms = performance.now() - r.t0;
        out.push(r);
      }
    } finally { if (guard) netGuard = guard; }
    const prev = this.live ? this.live.res.filter(x => !out.some(o => o.id === x.id)) : [];
    this.live = { time: new Date(), ver: APP_VERSION, build: APP_BUILD, res: prev.concat(out).sort((a, b) => this.TESTS.findIndex(t => t.id === a.id) - this.TESTS.findIndex(t => t.id === b.id)) };
    if (typeof logRun === 'function') logRun('validasi', { tests: out.map(o => o.id).join(','), ok: out.every(o => o.res && o.res.cols.every(c => c.same === c.n || c.col.startsWith('Isovist'))) });
    showHelp('validasi');
    setTimeout(() => { const e = document.getElementById('vbLive'); if (e) e.scrollIntoView({ block: 'start' }); }, 30);
  },
  liveHTML() {
    if (!this.live) return '';
    const L = this.live;
    let h = `<div class="vb-live"><p><b>${VL('Hasil uji ulang', 'Re-test result')}</b> · ${APP_NAME} ${escapeHtml(L.ver)} (build ${escapeHtml(String(L.build))}) · ${L.time.toLocaleString(LOC())} · <button class="btn sm" data-vbcsv="live">${VL('Unduh hasil (CSV)', 'Download result (CSV)')}</button></p>`;
    for (const r of L.res) {
      const t = this.TESTS.find(x => x.id === r.id);
      const head = `<b>${VL(t.title[0], t.title[1])}</b> <span class="muted small">${VL(t.par[0], t.par[1])} · vs depthmapXcli ${t.dmx} · ${this.nf(r.ms / 1000, 1)} ${VL('detik', 's')}</span>`;
      if (r.err) { h += `<p class="vb-lt">${head}</p><p class="vb-bad">✘ ${escapeHtml(r.err)}</p>`; continue; }
      const ref = this.refRows(t);
      const allOk = r.res.cols.every(c => c.same === c.n), sameB = ref.size > 0 && r.res.cols.every(c => { const b = ref.get(c.col); return !b || (b[3] === c.same && b[2] === c.n); });
      h += `<details class="vb-lt"${allOk ? '' : ' open'}><summary>${head}<br><span class="${allOk ? 'vb-ok' : sameB ? 'vb-mid' : 'vb-bad'}">${allOk ? VL('✔ Semua kolom identik dengan depthmapX.', '✔ All columns identical to depthmapX.') : sameB ? VL('≈ Selisih yang tersisa sama persis dengan hasil Tahap B dan sudah dijelaskan (lihat kolom Keterangan).', '≈ The remaining differences are exactly those of Phase B and are explained (see the Note column).') : VL('✘ Hasil berbeda dari Tahap B. Mohon laporkan ke pengembang beserta file CSV hasil ini.', '✘ The result differs from Phase B. Please report it to the developers with this CSV result.')}</span> <span class="muted small">(${VL('klik untuk tabel per kolom', 'click for the per-column table')})</span></summary>`;
      h += this.resTable(r.res, ref) + '</details>';
    }
    return h + '</div>';
  },
  liveCSV() {
    const L = this.live; if (!L) return '';
    const q = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [['uji', 'parameter', 'depthmapXcli', 'csv_depthmapx', 'elemen_cocok', 'kolom', 'n', 'identik', 'persen_identik', 'selisih_abs_maks', 'selisih_rel_maks', 'selisih_rel_p99', 'R2']];
    for (const r of L.res) {
      const t = this.TESTS.find(x => x.id === r.id);
      if (r.err) { rows.push([t.title[0], t.par[0], t.dmx, t.ref, '', 'GALAT: ' + r.err]); continue; }
      for (const c of r.res.cols) rows.push([t.title[0], t.par[0], t.dmx, t.ref, r.res.matched, c.col, c.n, c.same, +c.pct.toFixed(3), c.maxAbs, c.maxRel, c.p99, c.r2 == null ? '' : +c.r2.toFixed(7)]);
    }
    return `# ${APP_NAME} ${L.ver} build ${L.build}; uji ulang validasi ${L.time.toISOString()}; ${navigator.userAgent}\n# identik = selisih relatif <= 1e-5 (isovist 1e-4) terhadap max(1,|a|,|b|); pencocokan lewat koordinat (1/1000 satuan)\n` + rows.map(r => r.map(q).join(',')).join('\n') + '\n';
  },

  /* ---------- CSV depthmapX milik pengguna ---------- */
  async userFile(f) {
    try {
      const D = this.parseTable(await f.text());
      const has = n => D.head.includes(n);
      const kind = has('x1') && has('y1') && has('x2') && has('y2') ? 'line' : has('x') && has('y') ? 'vga' : null;
      if (!kind) throw new Error(VL('Kolom koordinat tidak ditemukan. Ekspor depthmapX harus berisi kolom x, y (VGA) atau x1, y1, x2, y2 (axial/segmen).', 'No coordinate columns found. The depthmapX export must contain x, y (VGA) or x1, y1, x2, y2 (axial/segment) columns.'));
      const cands = kind === 'vga' ? ['vga'] : ['axial', 'seg'];
      let best = null;
      for (const m of cands) {
        const A = this.appTable(m); if (!A) continue;
        const res = this.compare(A, D, kind); res.kind = kind;
        const score = res.cols.length * 1e6 + res.matched;
        if (!best || score > best.score) best = { m, res, score };
      }
      if (!best) throw new Error(kind === 'vga' ? VL('Belum ada hasil VGA di aplikasi. Jalankan VGA dulu pada denah yang sama.', 'No VGA result in the app yet. Run VGA on the same plan first.') : VL('Belum ada hasil axial atau segmen di aplikasi. Jalankan analisisnya dulu pada DXF yang sama.', 'No axial or segment result in the app yet. Run the analysis on the same DXF first.'));
      if (!best.res.matched) throw new Error(VL('Tidak ada elemen yang cocok lokasinya. Pastikan DXF, satuan, dan ukuran sel sama dengan di depthmapX.', 'No elements match by location. Make sure the DXF, units and cell size are the same as in depthmapX.'));
      this.user = { name: f.name, model: best.m, res: best.res };
    } catch (e) { this.user = { name: f.name, err: String((e && e.message) || e) }; }
    const o = document.getElementById('vbUserOut'); if (o) o.innerHTML = this.userHTML();
  },
  userHTML() {
    const U = this.user; if (!U) return '';
    if (U.err) return `<p class="vb-bad">${escapeHtml(U.name)}: ${escapeHtml(U.err)}</p>`;
    const nm = { vga: 'VGA', axial: 'axial', seg: VL('segmen', 'segment') }[U.model];
    return `<p><b>${escapeHtml(U.name)}</b> ${VL('dibandingkan dengan hasil', 'compared with the')} ${nm} ${VL('yang sedang terbuka', 'result that is open now')}.</p>` + this.resTable(U.res, null) +
      `<p class="muted small">${VL('Kolom berbeda? Periksa dulu pengaturan yang sama (radius, opsi Choice "Seperti depthmapX", ukuran sel, titik isi, unlink). Untuk isovist, perbedaan kecil di sebagian sel adalah konvensi kasus batas (bagian 6).', 'Columns differ? First check that settings match (radius, Choice "Like depthmapX", cell size, fill point, unlinks). For isovist, small differences in some cells are an edge-case convention (section 6).')}</p>`;
  },

  /* ---------- pasang perilaku setelah halaman digambar ---------- */
  bind() {
    const B = $('#helpBody'); if (!B || !B.querySelector('.vb')) return;
    const draw = () => { const o = $('#vbTableOut'); if (o) o.innerHTML = this.tableHTML(); };
    for (const el of B.querySelectorAll('[data-vbf]')) {
      const k = el.dataset.vbf;
      if (el.type === 'checkbox') el.checked = this.st[k]; else el.value = this.st[k];
      el.addEventListener(el.tagName === 'INPUT' && el.type === 'text' ? 'input' : 'change', () => { this.st[k] = el.type === 'checkbox' ? el.checked : el.value; draw(); });
    }
    draw();
    const uf = $('#vbUserFile'); if (uf) uf.onchange = e => { const f = e.target.files[0]; if (f) this.userFile(f); e.target.value = ''; };
    B.onclick = (e) => {
      const go = e.target.closest('[data-vbgo]');
      if (go) { e.preventDefault(); const t = document.getElementById(go.dataset.vbgo); if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'start' }); t.classList.add('flash'); setTimeout(() => t.classList.remove('flash'), 1400); } return; }
      const run = e.target.closest('[data-vbrun]');
      if (run) { e.preventDefault(); this.runTests(run.dataset.vbrun); return; }
      const csv = e.target.closest('[data-vbcsv]');
      if (csv) { e.preventDefault(); const stamp = new Date().toISOString().slice(0, 10); if (csv.dataset.vbcsv === 'live') download('sintaksruang_uji_ulang_validasi_' + stamp + '.csv', this.liveCSV(), 'text/csv'); else download('sintaksruang_validasi_tahap_b_per_kolom.csv', this.tableCSV(), 'text/csv'); return; }
      if (e.target.closest('[data-vbcopy]')) { const s = $('#vbSentence').textContent; (navigator.clipboard ? navigator.clipboard.writeText(s) : Promise.reject()).then(() => toast(VL('Kalimat disalin.', 'Sentence copied.'), 'ok'), () => toast(VL('Gagal menyalin; pilih teksnya lalu Ctrl+C.', 'Copy failed; select the text and press Ctrl+C.'), 'warn')); }
    };
  }
};
HELP.validasi = () => VB.html();
