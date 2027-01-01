/* =====================================================================
 * bagian 11: penjelasan (i) untuk mahasiswa + sorotan oranye "langkah
 * berikutnya". Rujukan utama: Turner, Doxa, O'Sullivan & Penn (2001)
 * From isovists to visibility graphs, EPB 28:103–121; Hillier & Hanson
 * (1984); Hillier, Yang & Turner (2012); tutorial UCL Space Syntax.
 * ===================================================================== */
const RADIUS_TXT = {
  axial: `<p><b>Radius</b> membatasi seberapa jauh perhitungan "melihat" jaringan dari setiap garis.</p>
    <ul><li><b>n</b> = tak terbatas (global): semua garis dihitung. Contoh kolom: <code>Integration [HH]</code>.</li>
    <li><b>R3</b> = hanya garis yang dapat dicapai dalam <b>≤ 3 langkah</b> (3 kali pindah garis/belok). Contoh: <code>Integration [HH] R3</code> = integrasi lokal — ukuran paling umum untuk pergerakan pejalan kaki lokal.</li>
    <li>R1 = hanya tetangga langsung (sama dengan connectivity), R2 = tetangga dari tetangga, dst.</li></ul>
    <p>Bisa beberapa sekaligus: <code>n,3</code> atau <code>n,2,3,5</code>.</p>`,
  vga: `<p><b>Radius VGA</b> dihitung dalam <b>langkah visual</b> (berapa kali harus "berpindah pandangan").</p>
    <ul><li><b>n</b> = global, semua sel dihitung (Visual Integration [HH] tanpa akhiran).</li>
    <li><b>1</b> = hanya sel yang terlihat langsung; <b>2</b> = ditambah sel yang terlihat dari sel-sel itu; <b>3</b> = …, dst. Kolom diberi akhiran mis. <code>R3</code>.</li></ul>`,
  seg: `<p><b>Radius segmen</b> menentukan area di sekitar tiap segmen yang ikut dihitung. Satuannya bergantung pada <em>Jenis radius</em>:</p>
    <ul><li><b>Metrik</b> (tutorial UCL): jarak jalan dalam meter. <code>R400 metric</code> ≈ 5 menit jalan kaki (skala lingkungan/lokal), <code>R800</code> ≈ 10 menit, <code>R1200–2000</code> ≈ kawasan, <code>R5000–10000</code> ≈ kota, <b>n</b> = seluruh jaringan (global).</li>
    <li><b>Langkah segmen</b>: jumlah segmen yang dilalui (<code>R3 step</code>).</li>
    <li><b>Sudut</b>: total belokan, 90° = 1 (<code>R1.00</code> = sampai satu belokan siku, <code>R2.00</code> = dua belokan siku).</li></ul>
    <p>Choice radius kecil menyorot jalan pintas lokal; radius besar menyorot jalan utama kota.</p>`
};
const INFO = {
  p_plan: ['1 · Denah & layer', `<p>Garis denah dibaca dari DXF/GeoJSON (atau OpenStreetMap). Setiap layer diberi <b>peran</b>:</p>
    <ul><li><b>Dinding</b> — menghalangi pandangan & gerak (VGA, isovist, agen).</li><li><b>Axial / As jalan</b> — garis untuk analisis axial & segmen.</li><li><b>Abaikan</b> — teks, arsiran, simbol.</li></ul>
    <p><b>Visibilitas vs permeabilitas</b> (Turner dkk. 2001): bila perabot/penghalang setinggi lutut diberi peran <em>Dinding</em>, hasilnya graf <b>permeabilitas</b> (ke mana orang bisa berjalan); bila diabaikan, hasilnya graf <b>visibilitas</b> setinggi mata (apa yang bisa dilihat). Bandingkan keduanya.</p>`],
  p_vga: ['2 · VGA — graf visibilitas', `<p><b>Visibility Graph Analysis</b> (Turner dkk. 2001): denah diisi grid titik; setiap titik adalah simpul graf, dan dua titik dihubungkan bila <b>saling terlihat</b>. Kumpulan titik yang terlihat dari satu titik = <b>isovist</b> titik itu.</p>
    <ul><li><b>Lokal</b>: connectivity <i>k</i> (∝ luas isovist), clustering coefficient <i>C</i>, control, controllability.</li><li><b>Global</b>: mean depth <i>L̄</i> (rata-rata langkah visual terpendek ke semua titik) dan integrasi visual — berkorelasi dengan pergerakan & okupansi ruang.</li></ul>
    <p>Alur: ukuran sel → <b>Terapkan</b> → <b>Isi ruang</b> (klik di ruang) → pilih ukuran → <b>Jalankan VGA</b>.</p>`],
  p_axial: ['3 · Analisis axial', `<p><b>Peta axial</b> (Hillier & Hanson 1984): garis pandang/gerak terpanjang dan tersedikit yang menembus semua ruang terbuka. Setiap garis = simpul graf; dua garis terhubung bila berpotongan.</p>
    <p>Ukuran utama: <b>Integration</b> (seberapa dekat garis ke semua garis lain — "to-movement") dan <b>Choice</b> (seberapa sering garis dilewati rute terpendek — "through-movement"). <b>Intelligibility</b> = R² Connectivity vs Integration global.</p>`],
  p_seg: ['4 · Analisis segmen', `<p>Garis axial dipotong di setiap persimpangan menjadi <b>segmen</b>. Jarak antarsegmen diukur dari <b>besar belokan</b> (90° = 1, 180° = 2) — orang cenderung memilih rute dengan belokan paling sedikit (Hillier & Iida 2005; Turner 2001).</p>
    <p>Hasil utama: <b>T1024 Choice</b> & <b>Integration</b> per radius, lalu <b>NACH</b> dan <b>NAIN</b> (Hillier, Yang & Turner 2012) yang bisa dibandingkan antarkota.</p>`],
  p_agent: ['5 · Simulasi agen', `<p>Analisis berbasis agen (Turner & Penn 2002): "orang" virtual dilepas di ruang, memilih tujuan secara acak di dalam medan pandangnya, berjalan, lalu memilih lagi. Jumlah agen yang melewati tiap sel = <b>Gate Counts</b>, mirip hasil hitung pejalan kaki di lapangan.</p>`],
  p_upm: ['6 · Model kinerja urban (UPM)', `<p><b>Urban Performance Model</b> (tutorial UCL Space Syntax): regresi berganda yang menjelaskan kinerja kota (mis. jumlah pejalan kaki per jam di gate) dari:</p>
    <ul><li>aksesibilitas tata ruang (angular choice & integration),</li><li>aksesibilitas transportasi (jarak jalan ke stasiun),</li><li>daya tarik guna lahan,</li><li>faktor desain (muka bangunan aktif, lebar trotoar).</li></ul>
    <p>Kerjakan 10 tahap berurutan; ✔ hijau = tahap selesai, sorotan <b style="color:#ff7a00">oranye</b> = langkah berikutnya.</p>`],
  gridSize: ['Ukuran sel grid', `<p>Jarak antar titik analisis. Turner dkk. (2001) memakai grid berskala manusia <b>sekitar 1 m</b>; untuk bangunan kecil 0,5 m, untuk ruang kota 2–5 m.</p>
    <p>Sel lebih kecil = lebih detail tetapi jumlah sel naik kuadratik (½ ukuran → 4× sel) dan waktu hitung jauh lebih lama. Pastikan setiap ruang, termasuk koridor sempit, terisi minimal satu sel; coba beberapa ukuran dan bandingkan.</p>`],
  fill: ['Isi ruang', `<p>Mengisi sel grid mulai dari titik yang diklik dan menyebar ke sel tetangga selama tidak terhalang dinding (aturan sama dengan depthmapX). Klik di setiap ruang yang ingin dianalisis. Sel yang dilewati dinding tidak diisi.</p>`],
  vgaGlobal: ['Ukuran global', `<p>Dihitung dari jalur visual terpendek ke <b>semua</b> sel (atau sampai radius):</p><ul><li><b>Visual Mean Depth</b> (<i>L̄</i>): rata-rata langkah visual; rendah = mudah terlihat dari mana-mana.</li><li><b>Visual Integration [HH]</b>: kebalikan mean depth yang dinormalisasi; tinggi = terintegrasi.</li><li><b>Node Count</b>, <b>Entropy</b>, <b>Relativised Entropy</b>.</li></ul>`],
  vgaRadius: ['Radius VGA', RADIUS_TXT.vga],
  vgaLocal: ['Ukuran lokal', `<ul><li><b>Clustering coefficient</b> <i>C</i>: proporsi pasangan titik dalam isovist yang juga saling melihat. Tinggi di ruang cembung/tertutup; rendah di persimpangan — titik pengambilan keputusan saat bergerak (Turner dkk. 2001).</li><li><b>Control</b>: tinggi bila titik melihat banyak ruang yang masing-masing hanya melihat sedikit (contoh: pusat panopticon).</li><li><b>Controllability</b>: tinggi bila titik mudah "diawasi" dari sekitarnya.</li></ul><p>Lebih lambat untuk ruang terbuka yang luas.</p>`],
  rpCoord: ['Koordinat lokasi', `<p>Titik lokasi penelitian dalam WGS 84 (lintang, bujur), dicantumkan di sampul laporan, bagian <i>Lokasi penelitian</i>, bagian Metode, serta baris parameter CSV/PNG.</p><ul><li>Peta dari <b>Sisipkan peta OSM</b> atau GeoJSON lintang/bujur: terisi otomatis dari titik tengah area yang dianalisis, lengkap dengan batas area dan peta lokasi.</li><li>Denah tanpa koordinat (DXF bangunan): ketik sendiri, mis. <code>-0.0263, 109.3425</code>. Cara mudah: klik kanan lokasi di Google Maps, klik angka koordinat yang muncul (tersalin), lalu tempel di sini.</li></ul><p>Laporan juga menulis koordinat dalam derajat-menit-detik dan <b>UTM</b> (zona, easting, northing), yang sering diminta jurnal dan peta tapak.</p>`],
  rpValK: ['Verifikasi ulang perhitungan', `<p>Hasil aplikasi <b>tidak untuk dipercaya begitu saja</b>. Saat laporan dibuat, setiap ukuran dihitung ulang oleh <b>validator independen</b> (<code>validate.js</code>): kode terpisah dengan algoritma yang sengaja sederhana — uji garis pandang langsung, BFS/Dijkstra biasa, rumus ditulis ulang dari pustaka — tanpa memanggil fungsi analisis aplikasi.</p><ul><li><b>Sampel validasi</b> = banyaknya elemen (sel, garis, segmen, bingkai) yang diperiksa per analisis. Elemen diurutkan menurut ukuran utama lalu diambil merata di seluruh rentang nilai, sehingga hasilnya sama setiap kali dibuat. Peta kecil (≤ sampel) diperiksa seluruhnya; graf axial ≤ 2.000 garis dan peta segmen ≤ 300 segmen juga diperiksa seluruhnya.</li><li>Untuk setiap ukuran dilaporkan: % identik, <b>ME</b> (mean error), <b>MAE</b>, <b>RMSE</b>, selisih maksimum, <b>MAPE</b> (% selisih rata-rata), dan regresi aplikasi terhadap validator (<b>b</b>, <b>a</b>, <b>R²</b>; sempurna = 1, 0, 1).</li><li>Ukuran yang di depthmapX memakai pendekatan (choice satu jalur acak, bin sudut/metrik) juga dibandingkan dengan <b>definisi eksak</b>; selisihnya ditandai <sup>e</sup> dan dijelaskan — itu besarnya pendekatan, bukan kesalahan.</li><li>Laporan memuat <b>contoh hitung manual</b> dan <b>Lampiran D</b> (data per elemen). Tombol <b>Data validasi (CSV)</b> mengunduh semua angka untuk diperiksa di Excel.</li></ul><p>Sampel lebih besar = pemeriksaan lebih luas tetapi laporan lebih lama dibuat. Lihat <code>docs/VALIDASI.md</code>.</p>`],
  agentReps: ['Uji ulang simulasi agen', `<p>Agen bergerak dengan bilangan acak, jadi Gate Counts dari satu kali jalan bisa kebetulan. Tombol ini menjalankan simulasi yang sama <b>berkali-kali</b> dengan benih acak berbeda (bawaan 10×), tanpa animasi.</p><ul><li><b>Gate Counts Mean</b>: rata-rata semua ulangan — pakai kolom ini untuk dibandingkan dengan data pengamatan.</li><li><b>Gate Counts SD</b> dan <b>CV</b> (= SD ÷ rata-rata): seberapa berubah-ubah hasil di setiap sel. CV kecil = stabil.</li><li><b>Reliabilitas belah-dua</b>: rata-rata ulangan ganjil dibandingkan dengan ulangan genap. Nilai Spearman–Brown ≥ 0,9 berarti polanya stabil; bila lebih kecil, tambah ulangan atau langkah waktu.</li></ul><p>Aplikasi juga memeriksa bahwa benih standar memberi Gate Counts yang <b>sama persis</b> dengan jalan biasa. Hasilnya masuk laporan.</p>`],
  allLine: ['All-line map & fewest-line map', `<p>Garis axial biasanya digambar tangan, sehingga hasil dua mahasiswa bisa berbeda. <b>All-line map</b> membuatnya otomatis (Turner, Penn &amp; Hillier 2005; alat yang sama di depthmapX): dari setiap sudut dinding yang terlihat, garis ditarik ke setiap sudut lain yang terlihat lalu diperpanjang sampai dinding.</p><p>Aplikasi lalu mengurangi garisnya: <b>Fewest-line (subsets)</b> membuang garis yang hubungannya sudah diwakili garis tetangga; <b>Fewest-line (minimal)</b> membuang lagi garis yang paling sedikit hubungannya dan paling pendek, selama tidak memutus garis lain. Layer MINIMAL langsung dipakai untuk analisis axial; ganti lewat <b>Analisis peta</b>.</p><p>Cara pakai: pastikan dinding membentuk ruang <b>tertutup</b>, klik tombol, lalu klik titik di ruang terbuka. Dinding lepas yang tidak bersambung dengan dinding lain diabaikan, sama seperti depthmapX. Peta kota (blok bangunan sebagai "pulau") memberi hasil terbaik. Pada satu ruang tanpa pulau (mis. ruang L atau U), algoritma depthmapX bisa menyisakan sangat sedikit garis; periksa hasilnya dan gambar garis tambahan bila perlu.</p><p>Laporan memeriksa ulang: setiap garis melalui ≥ 2 sudut, tidak menembus dinding, tidak kembar, hubungan antargaris, dan keterhubungan peta yang dikurangi.</p>`],
  jgConvex: ['Ruang konveks (convex map)', `<p><b>Convex map</b> (Hillier &amp; Hanson 1984) membagi denah menjadi ruang <b>cembung</b>: dari titik mana pun di dalam ruang, semua titik lain di ruang itu terlihat. Ruang berbentuk L dibagi menjadi 2, bentuk U menjadi 3.</p><p>Aturannya "paling sedikit dan paling gemuk": aplikasi memotong ruang yang belum cembung dari sudut cekungnya, dan memilih potongan yang menghasilkan ruang cembung terbesar. Garis potong tampil sebagai garis <b>biru putus-putus</b>. Ruang yang kecembungannya ≥ 0,93 dianggap sudah cembung (lekukan kecil di pintu dibiarkan).</p><p>Hasilnya dipakai J-graph, lembar perbandingan, dan laporan. Ini heuristik: bila tidak sesuai gambar tangan Anda, koreksi dengan <b>Pisahkan ruang</b> atau <b>Gabungkan dua ruang</b>. Laporan memeriksa ulang kecembungan setiap ruang dan hubungan antarruang dengan validator terpisah.</p>`],
  vgaMerge: ['Hubungkan lantai (bangunan bertingkat)', `<p>Untuk bangunan lebih dari satu lantai. Seperti di depthmapX, <b>gambar semua lantai berdampingan</b> dalam satu denah (mis. lantai 2 di sebelah kanan lantai 1), lalu isi ruang di <b>setiap</b> lantai.</p><p>Klik <b>⇅ Hubungkan lantai</b>, klik sel tangga atau lift di lantai 1, lalu sel tangga/lift yang sama di lantai 2. Garis ungu putus-putus menandai pasangan. Klik ujung pasangan lagi untuk menghapusnya.</p><p>Dua sel yang digabung dianggap <b>satu tempat</b>: berpindah di antara keduanya = 0 langkah, 0 m, 0°. Yang berubah: ukuran global (Visual Integration, Mean Depth, …), VGA metrik/sudut, dan step depth. Ukuran lokal, isovist, dan Through Vision tidak berubah (sama dengan depthmapX).</p><p>Contoh: sekolah dua lantai — apakah ruang kelas di lantai 2 menjadi sangat "dalam" (sulit dijangkau)? Hubungkan setiap tangga, jalankan VGA, lalu bandingkan Visual Mean Depth kedua lantai.</p>`],
  vgaMetric: ['VGA metrik', `<p>Dari setiap sel, aplikasi mencari <b>jalur berjalan terpendek (meter)</b> ke semua sel lain, lalu merata-ratakannya.</p><ul><li><b>Metric Mean Shortest-Path Distance</b>: jarak jalan rata-rata. Kecil = dekat ke mana-mana.</li><li><b>Metric Mean Straight-Line Distance</b>: jarak garis lurus rata-rata (tanpa dinding).</li><li><b>Metric Mean Shortest-Path Angle</b>: jumlah belokan rata-rata di jalur terpendek (90° = 1).</li><li><b>Metric Node Count</b>: jumlah sel yang terjangkau dalam radius.</li><li><b>Metric Mean Penn Distance</b>: rata-rata "jarak memutar" = (jumlah jarak jalan − jumlah jarak garis lurus) ÷ jumlah sel. Besar = harus banyak memutar karena dinding.</li></ul><p>Aturan depthmapX: jalur hanya boleh berbelok di dekat dinding. Laporan membandingkannya dengan jalur terpendek eksak; selisihnya biasanya &lt; 1 %.</p><p>Radius dalam meter (mis. 50 = hanya sel yang terjangkau ≤ 50 m). Perhitungan ini jauh lebih lama daripada VGA biasa; perkiraannya ditampilkan sebelum mulai.</p>`],
  vgaAngular: ['VGA sudut', `<p>Dari setiap sel, aplikasi mencari jalur dengan <b>belokan paling sedikit</b> ke semua sel lain. Satu belokan 90° = 1.</p><ul><li><b>Angular Mean Depth</b>: belokan rata-rata. Kecil = mudah dicapai tanpa banyak berbelok (mudah dipahami pengunjung).</li><li><b>Angular Total Depth</b>: jumlah semua belokan.</li><li><b>Angular Node Count</b>: jumlah sel yang terjangkau dalam radius sudut.</li></ul><p>Radius dalam satuan sudut (1 = 90°). Aturan belok mengikuti depthmapX (lihat VGA metrik).</p>`],
  vgaThru: ['Through Vision', `<p>Setiap pasangan sel yang saling terlihat dihubungkan garis pandang. Nilai sebuah sel = <b>berapa kali garis-garis itu melewatinya</b>. Merah = tempat yang paling sering dilintasi pandangan, biasanya ambang pintu dan tengah ruang.</p><p>Hitungan mengikuti <code>VGAThroughVision</code> di depthmapX: setiap pasangan dihitung dua arah, sel ujung tidak dihitung, dan garis yang tepat diagonal (45°) dilewati. Sifat terakhir ini ada di kode depthmapX dan dipertahankan supaya nilainya sama.</p><p>Lebih lama daripada Control karena setiap garis ditelusuri. Bandingkan antardenah hanya bila <b>ukuran selnya sama</b>.</p>`],
  vgaIso: ['Properti isovist', `<p>Isovist = poligon area yang terlihat dari satu titik (Benedikt 1979). Diukur untuk setiap sel:</p><ul><li><b>Area</b>, <b>Perimeter</b>; <b>Compactness</b> = 4πA/P² (1 = lingkaran).</li><li><b>Occlusivity</b>: panjang tepi isovist yang bukan dinding — "tepi tersembunyi" yang mengundang eksplorasi.</li><li><b>Drift</b>: jarak & arah dari titik ke titik berat isovist — arah tarikan pandangan.</li><li><b>Max/Min Radial</b>: jarak pandang terjauh/terdekat.</li></ul><p class="rad"><b>Kawasan kota dari OSM: Anda yang memutuskan.</b> Waktu hitung isovist bergantung pada banyaknya garis dinding, bukan hanya jumlah sel. Denah bangunan punya puluhan–ratusan dinding; satu kawasan kota bisa puluhan ribu, sehingga tahap ini bisa memakan puluhan menit.</p><p><b>Centang</b> bila bidang pandang adalah inti studi Anda. Contoh: <b>jalur evakuasi</b> — <i>Max Radial</i> = seberapa jauh orang bisa melihat dari posisinya; <i>Area</i> = seberapa luas ruang yang terlihat; <i>Min Radial</i> = jarak ke pembatas terdekat; <i>Occlusivity</i> = panjang tepi tersembunyi (tikungan, celah) tempat jalan keluar bisa tak terlihat; <i>Drift</i> = ke arah mana pandangan tertarik. <b>Hilangkan centang</b> bila Anda hanya membutuhkan integrasi dan connectivity (keduanya tetap dihitung), atau pakai alat <b>Isovist</b> di titik-titik tertentu saja.</p><p><b>Perkiraan waktu</b> diukur langsung di komputer Anda: sebelum VGA berjalan, graf visibilitas dihitung untuk ≤ 16 sel asal contoh dan isovist untuk ≤ 24 sel contoh (keduanya bergantung pada banyaknya dinding). Bila perkiraan lebih dari 30 detik, aplikasi menawarkan ukuran sel lebih besar atau — bila isovist cukup berat — menjalankan VGA tanpa properti isovist.</p><p><b>Validasi otomatis</b>: setelah tahap ini, 12 sel contoh dihitung ulang dengan metode lengkap (sinar ke semua ujung dinding) dan dibandingkan; hasilnya muncul sebagai pesan dan di laporan. Metode cepat hanya melewati ujung dinding yang pasti tertutup dinding lain, jadi hasilnya sama — lihat <code>docs/KESESUAIAN_DEPTHMAPX.md</code>.</p>`],
  vgaStep: ['Step depth dari sel terpilih', `<ul><li><b>Visual</b>: jumlah langkah visual dari sel asal (1 = terlihat langsung).</li><li><b>Metric</b>: jarak terpendek (m) melalui graf visibilitas, ditambah sudut belokan total dan jarak garis lurus.</li><li><b>Angular</b>: total belokan (90° = 1).</li></ul><p>Pilih sel asal dengan alat Pilih (klik, Shift+seret untuk area).</p>`],
  axTol: ['Toleransi sambungan', `<p>Jarak maksimum agar dua garis yang hampir bersentuhan dianggap terhubung. Biarkan <b>0</b> bila garis axial digambar saling memotong (gunakan <em>snap</em> di CAD). Isi nilai kecil (mis. 0,05) bila ada celah gambar.</p>`],
  axRadii: ['Radius axial (n, R2, R3 …)', RADIUS_TXT.axial],
  axChoice: ['Choice (betweenness)', `<p>Berapa kali sebuah garis dilewati rute terpendek antara semua pasangan garis (A→B dan B→A dihitung terpisah, seperti depthmapX). Tinggi = jalur "lewat" utama. <b>Choice [Norm]</b> membaginya dengan jumlah pasangan maksimum.</p><p><b>Seperti depthmapX</b>: satu jalur per pasangan (angka identik dengan depthmapX). <b>Eksak</b>: dibagi rata ke semua jalur terpendek yang setara.</p>`],
  axLocal: ['Ukuran lokal axial', `<p><b>Control</b>: Σ 1/connectivity garis tetangga. <b>Controllability</b>: tetangga langsung ÷ (tetangga langsung + tetangga 2 langkah).</p>`],
  axFull: ['RA, RRA, Total Depth, RA [Penn]', `<p><b>Total Depth</b> = jumlah langkah ke semua garis. <b>RA</b> (relative asymmetry) = 2(MD−1)/(k−2). <b>RRA</b> = RA dibagi nilai D (diamond) — integrasi = 1/RRA. <b>RA [Penn]</b> = normalisasi "palm tree" Penn.</p>`],
  axCompat: ['Samakan dengan depthmapX 0.8.0', `<p>Rilis Windows depthmapX 0.8.0 mengisi <em>Integration [P-value]</em> dengan nilai [HH] dan memakai kedalaman maksimum berbeda untuk <em>RA [Penn]</em>. Bawaan aplikasi mengikuti kode sumber terbaru; centang ini bila ingin angka persis sama dengan program desktop 0.8.0.</p>`],
  link: ['Link / Unlink', `<p><b>Unlink</b>: dua garis yang berpotongan di gambar tetapi tidak tersambung di kenyataan (jalan layang, terowongan) — klik garis 1 lalu garis 2; muncul lingkaran merah. <b>Link</b>: sambungan tanpa perpotongan (tangga/lift antar lantai) — garis hijau. Unlink juga berlaku saat membuat peta segmen.</p>`],
  segSrc: ['Sumber segmen', `<p><b>Garis axial</b>: dipotong di setiap perpotongan (tutorial UCL). <b>As jalan</b>: garis tengah jalan dari GIS/OpenStreetMap, sambungan di ujung garis (simpul).</p>`],
  segMerge: ['Gabungkan potongan jalan segaris', `<p>Data jalan OpenStreetMap sering memotong <b>satu jalan lurus menjadi beberapa potongan</b>, misalnya di tempat jembatan kecil, nama jalan berubah, atau ada titik bantu. Tanpa persimpangan pun, setiap potongan menjadi segmen sendiri. Akibatnya satu jalan tampil dengan beberapa warna: potongan dekat persimpangan mendapat <i>choice</i> tinggi, sisanya rendah.</p>
<p><b>Cara kerja</b> (bisa diperiksa, kode <code>Geo.mergeChains</code> di <code>geom.js</code>):</p>
<ol><li>Cari <b>titik sambung semu</b>: titik tempat tepat 2 ujung potongan bertemu dan tidak ada garis lain. Persimpangan (3 ujung atau lebih) dan ujung buntu tidak pernah diubah.</li>
<li>Potongan yang tersambung lewat titik semu dirangkai menjadi satu garis berbelok-belok.</li>
<li>Garis itu disederhanakan dengan algoritma <b>Douglas–Peucker</b> (1973): titik belok yang menyimpang kurang dari <b>simpangan maks.</b> dibuang. Belokan nyata yang lebih besar tetap menjadi batas segmen.</li></ol>
<p><b>Simpangan maks. 1 m</b> cocok untuk OSM (ketelitian posisi OSM sendiri beberapa meter). Isi 0 bila hanya potongan yang benar-benar lurus yang boleh digabung.</p>
<p><b>Validasi:</b> setiap titik asli berjarak paling jauh sebesar simpangan maks. dari segmen gabungan (diuji otomatis). Hasil analisis jalan yang digabung sama dengan bila jalan itu digambar sebagai satu garis utuh. Garis peta segmen bisa diunduh (<i>File → Ekspor → Garis denah, axial &amp; peta segmen (DXF)</i>, layer PETA_SEGMEN) untuk dibandingkan di depthmapX.</p>
<p>Tanpa centang, hasilnya sama persis dengan depthmapX tanpa perapian. Setelah analisis tanpa centang, aplikasi memberi tahu bila ada potongan yang bisa digabung.</p>`],
  anLayers: ['Layer analisis', `<p>Seperti panel <i>Index</i> di depthmapX: setiap hasil analisis muncul di sini sebagai <b>layer</b>.</p>
<ul><li><b>Centang</b> = tampilkan hasil itu di peta. <b>Hilangkan centang</b> = sembunyikan; yang tampil hanya gambar denah/OSM. Hasilnya tetap tersimpan.</li>
<li>Peta VGA, axial, dan segmen tampil <b>satu per satu</b> (sama dengan tab Denah | VGA | Axial | Segmen di atas peta). Isovist dan jalur isovist bisa ditumpuk di atasnya.</li>
<li><b>×</b> = hapus hasil analisis itu saja. Gambar di panel 1 (denah, layer OSM) <b>tidak ikut terhapus</b>.</li></ul>
<p><b>Alur analisis berikutnya:</b> hilangkan centang layer analisis sebelumnya → pilih analisis berikutnya di panel kiri (2 VGA, 3 Axial, 4 Segmen) → jalankan. Gambar yang sama dipakai lagi, tidak perlu mengunduh OSM ulang.</p>
<p>Menjalankan ulang analisis yang sama dengan pengaturan lain akan <b>mengganti</b> layer lama (satu layer per jenis). Bila hasil lama masih diperlukan, simpan proyek atau ekspor CSV dulu.</p>`],
  segStub: ['Hapus stub', `<p>Stub = ujung garis axial yang sedikit melewati persimpangan (digambar agar sambungan pasti). Stub menambah belokan semu. Tutorial UCL: centang dan hapus stub &lt; <b>40%</b> panjang garis.</p>`],
  segType: ['Jenis analisis segmen', `<ul><li><b>Tulip</b> (tutorial UCL): sudut dibulatkan ke "bin"; 1024 bin ≈ sudut penuh, jauh lebih cepat.</li><li><b>Sudut penuh</b>: tanpa pembulatan (Angular Mean Depth, Node Count, Total Depth).</li><li><b>Topologis</b>: kedalaman = jumlah pergantian garis axial.</li><li><b>Metrik</b>: kedalaman = jarak jalan.</li></ul>`],
  segBins: ['Tulip bins', `<p>Banyaknya pembagian lingkaran untuk membulatkan sudut belokan (4–1024). 1024 = hampir sama dengan sudut sebenarnya (bawaan). 8 bin = belokan dibulatkan ke kelipatan 45°.</p>`],
  segRadType: ['Jenis radius', RADIUS_TXT.seg],
  segRadii: ['Radius (n, R400 metric, …)', RADIUS_TXT.seg],
  segChoice: ['Choice, NACH, NAIN', `<ul><li><b>T1024 Choice</b>: berapa kali segmen dilewati rute dengan belokan paling sedikit antar semua pasangan — potensi pergerakan "lewat".</li><li><b>T1024 Integration</b> = NC²/TD — potensi menjadi tujuan.</li><li><b>NACH</b> = log(Choice+1)/log(Total Depth+3) dan <b>NAIN</b> = NC<sup>1,2</sup>/(TD+2): versi ternormalisasi (Hillier, Yang & Turner 2012) yang bisa dibandingkan antarkota.</li></ul>`],
  segWeighted: ['Ukuran berbobot', `<p>Setiap segmen diberi bobot dari sebuah kolom (bawaan: panjang segmen). Menghasilkan kolom <code>[Segment Length Wgt]</code>: misalnya choice berbobot panjang = pergerakan antar "meter jalan", bukan antar segmen.</p>`],
  segStep: ['Step depth segmen', `<p>Dari segmen terpilih: <b>Angular</b> (total belokan), <b>Topologis</b> (pergantian garis axial), <b>Metrik</b> (jarak jalan dari tengah segmen, m). Metric Step Depth dari pintu stasiun dipakai sebagai ukuran aksesibilitas transportasi pada UPM.</p>`],
  agRate: ['Laju pelepasan', `<p>Rata-rata jumlah agen baru per langkah waktu (distribusi Poisson). Bawaan 0,1.</p>`],
  agSteps: ['Total langkah waktu', `<p>Lama simulasi. Bawaan 5000.</p>`],
  agLife: ['Umur agen', `<p>Agen dihapus setelah sekian langkah. Bawaan 1000.</p>`],
  agFov: ['Medan pandang', `<p>Lebar sudut pandang agen saat memilih tujuan, dalam bin dari 32 (15 bin ≈ 170°). 32 = 360°.</p>`],
  agTurn: ['Langkah sebelum belok', `<p>Rata-rata langkah sebelum agen memilih arah baru (peluang 1/n tiap langkah). Bawaan 3.</p>`],
  attr: ['Atribut', null],
  scheme: ['Skema warna', `<p>Spektral (biru → merah) mengikuti depthmapX dan tutorial UCL: biru = rendah, merah = tinggi. Gunakan Abu-abu untuk cetak hitam-putih.</p>`],
  mode: ['Klasifikasi warna', `<ul><li><b>Kontinu</b>: warna bergradasi.</li><li><b>Interval sama</b>: rentang dibagi rata.</li><li><b>Kuantil</b>: jumlah elemen per kelas sama.</li><li><b>Natural breaks (Jenks)</b>: batas kelas di "celah alami" data — dipakai tutorial UCL (8 kelas).</li></ul>`],
  range: ['Rentang', `<p>Otomatis = nilai minimum–maksimum. Matikan untuk menetapkan rentang sendiri, mis. agar dua peta memakai skala warna yang sama.</p>`],
  labels: ['Label, sembunyikan, bandingkan', `<ul><li><b>Label nilai</b>: tulis nilai di tengah garis/sel (perbesar peta bila rapat).</li><li><b>Sembunyikan tanpa nilai</b>: elemen kosong tidak digambar — untuk peta gate.</li><li><b>Bandingkan</b>: dua peta berdampingan dengan tampilan sama (mis. observasi | prediksi).</li></ul>`],
  basemap: ['Peta latar', `<p>Peta di bawah denah, hanya untuk denah yang punya posisi geografis (dari "Sisipkan peta OSM" atau GeoJSON lintang/bujur). Geser untuk mengatur kecerahan.</p><ul><li><b>Peta jalan (OSM)</b>: © kontributor OpenStreetMap.</li><li><b>Satelit</b>: citra Esri World Imagery (© Esri, Maxar, Earthstar Geographics). Untuk memeriksa apakah jalan di data sesuai kondisi nyata, dan menemukan gang atau jalan setapak yang belum ada di OSM.</li><li><b>Satelit + label</b>: citra satelit dengan nama jalan dan tempat.</li></ul><p>Tanggal pemotretan citra berbeda di tiap lokasi dan bisa beberapa tahun lalu, jadi bila ragu, cek di lapangan. Atribusi sumber peta otomatis ditulis di pojok peta, di PNG ekspor, dan di laporan.</p>`],
  pathDraw: ['Gambar garis sirkulasi tambahan', `<p>Untuk melengkapi jaringan dengan jalur yang belum terbaca OSM/DXF: gang, jalan setapak, jalan lingkungan, jalan kendaraan, atau sirkulasi lain.</p><ol><li>Nyalakan <b>Peta latar → Satelit</b> di panel kanan agar jalur nyata terlihat.</li><li>Pilih jenis sirkulasi, klik <b>✎ Gambar garis sirkulasi</b> (atau tekan <kbd>G</kbd>).</li><li>Klik titik demi titik mengikuti jalur. Tanda <b>●</b> = menempel di ujung jalan, <b>◆</b> = menempel di badan jalan (jalan itu dibelah sehingga tersambung). Klik ganda / Enter = selesai, Backspace = hapus titik terakhir, Esc = batal, seret = geser peta.</li></ol><p>Garis masuk layer <i>Tambahan – …</i> berperan Axial/As jalan, jadi ikut analisis axial dan segmen. <b>Sambungkan di persilangan</b>: garis baru yang memotong jalan lain diberi titik sambung (kecuali jembatan/terowongan). Hapus centang <b>Ikutkan garis tambahan</b> lalu jalankan ulang analisis untuk membandingkan hasil dengan dan tanpa garis tambahan. Kolom <i>Added Line</i> (1/0) menandai garis tambahan di tabel dan CSV; laporan mencatat jumlah dan panjangnya.</p><p>Gambarlah hanya jalur yang benar-benar ada dan bisa dilalui. Setelah selesai, jalankan <b>Periksa jaringan</b> untuk memastikan semua ujung tersambung.</p>`],
  scatter: ['Scatter plot & intelligibility', `<p>Hubungan dua atribut beserta garis regresi dan R². <b>Intelligibility</b> = R² antara Connectivity (lokal) dan Integration global: tinggi berarti struktur keseluruhan bisa "dibaca" dari apa yang terlihat secara lokal. Untuk regresi lengkap gunakan <em>Model kinerja urban → Model regresi</em>.</p>`],
  attrTools: ['Alat kolom (Attributes)', `<ul><li><b>＋ Kolom</b>: kolom baru, kosong atau dari rumus.</li><li><b>ƒ Rumus</b>: isi kolom dengan rumus, mis. <code>log(value("T1024 Choice")+1)/log(value("T1024 Total Depth")+3)</code>.</li><li><b>Kueri</b>: pilih elemen yang memenuhi syarat, mis. <code>value("Connectivity") &gt; 5</code>.</li></ul><p><code>log</code> = basis 10, <code>ln</code> = natural (seperti depthmapX).</p>`],
  selInfo: ['Terpilih', `<p>Nilai semua atribut untuk elemen yang diklik. Shift+klik menambah pilihan; Shift+seret memilih area.</p>`],
  mdY: ['Y — variabel respons', `<p>Yang ingin dijelaskan/diprediksi, mis. pejalan kaki per jam di gate. SOP UCL: transformasi <b>ln(Y+2)</b> agar sebaran lebih normal dan hubungan lebih linear.</p>`],
  mdRows: ['Baris yang dipakai', `<p><b>Y terisi</b>: semua elemen yang punya data Y (gate). <b>Y &gt; 0</b>: seperti kueri pedmov &gt; 0 di tutorial. <b>Terpilih</b>: hanya elemen yang sedang dipilih.</p>`],
  mdX: ['X — variabel penjelas', `<p>Ukuran tata ruang (NACH, Choice, Integration per radius), transportasi (Metric Step Depth), guna lahan, desain (Frontages). Choice biasanya ditransformasi ln(x+1). Mulai dari satu X (Fit Y by X), lalu tambah X lain (Fit Model).</p>`],
  r2: ['RSquare (R²)', `<p>Proporsi variasi Y yang dijelaskan model (0–1). SOP UCL: <b>R² &lt; 0,5 = daya jelaskan terlalu rendah</b>. <b>RSquare Adj</b> mengoreksi jumlah X — pakai untuk membandingkan model dengan jumlah X berbeda.</p>`],
  anova: ['Analysis of Variance', `<p>Uji apakah model secara keseluruhan lebih baik daripada rata-rata saja. <b>Prob &gt; F</b> &lt; 0,01 = model signifikan. RMSE = galat rata-rata dalam satuan Y (setelah transformasi).</p>`],
  tstat: ['Estimate, t Ratio, Prob>|t|, VIF', `<ul><li><b>Estimate</b>: koefisien — perubahan Y (ter-transformasi) per 1 satuan X.</li><li><b>t Ratio</b> = Estimate ÷ Std Error. SOP UCL: <b>|t| &gt; 2</b>.</li><li><b>Prob&gt;|t|</b> (p-value). SOP UCL: <b>p &lt; 0,01</b>. Baris merah = tidak signifikan → hapus.</li><li><b>VIF</b> ≥ 5: X berkorelasi kuat dengan X lain (multikolinearitas), mis. choice R800 dan R1200 — pakai salah satu.</li></ul>`],
  pred: ['Prediksi & penerapan', `<p><b>Simpan kolom prediksi</b> = <em>Save Prediction Formula</em> JMP: kolom prediksi (skala ln dan skala asli) untuk semua segmen, plus residual (observasi − prediksi) di gate. <b>Simpan model</b> lalu <b>Terapkan ke peta aktif</b> untuk desain usulan: hitung ulang ukuran X dengan <b>nama kolom yang sama</b>, koefisien tidak diubah.</p>`],
  table: ['Tabel data', `<p>Seperti <em>Browse Table</em> MapInfo/QGIS: isi nilai per segmen/gate. Ketik angka (koma atau titik desimal), Enter = baris berikutnya, atau salin blok dari Excel lalu tempel (Ctrl+V) di sel pertama. Penamaan SOP UCL: <code>Proyek_Kategori_Waktu_5min</code>, lalu <code>…_hourly</code> = hitungan × 60/durasi.</p>`],
  segChoiceMode: ['Cara menghitung Choice', `<ul><li><b>Seperti depthmapX</b> (disarankan, SOP UCL): rute terpendek dicari per "kotak sudut" (bin tulip). Bila beberapa rute sama pendek, depthmapX hanya menelusuri satu — hasilnya identik dengan depthmapX 0.8 sehingga bisa dibandingkan dengan tutorial dan penelitian lain.</li><li><b>Eksak (semua jalur)</b>: algoritme Brandes — semua rute yang sama pendek dihitung dan nilai choice dibagi rata. Lebih "adil" secara matematis, tetapi angkanya sedikit berbeda dari depthmapX.</li></ul>`],
  segWeight: ['Kolom bobot', `<p>Kolom yang dipakai sebagai bobot setiap segmen pada ukuran berbobot. Bawaan <b>Segment Length</b>: setiap meter jalan dianggap sebagai asal/tujuan perjalanan, sehingga segmen panjang lebih "berat". Bisa juga kolom lain, mis. jumlah unit hunian atau luas lantai di sepanjang segmen.</p>`],
  layers: ['Layer & peran', `<p>Setiap layer DXF/GeoJSON/OSM diberi peran lewat menu di sampingnya:</p><ul><li><b>Dinding</b> — penghalang pandangan & gerak (untuk VGA, isovist, agen).</li><li><b>Axial / As jalan</b> — garis axial atau garis tengah jalan (untuk analisis axial & segmen).</li><li><b>Abaikan</b> — teks, arsiran, perabot, notasi.</li></ul><p>Mata = tampil/sembunyi. Warna hanya untuk tampilan.</p>`],
  scale: ['Skala koordinat', `<p>Analisis metrik (R800 m, Metric Step Depth, grid VGA) memakai satuan <b>meter</b>. Bila DXF digambar dalam milimeter atau sentimeter, ubah skala (× 0,001 atau × 0,01) agar 1 satuan = 1 m. Periksa dengan ukuran lebar jalan/ruang yang Anda ketahui.</p>`],
  tbHourly: ['Hitungan per jam', `<p>Pengamatan gate biasanya 5 menit (SOP UCL). Hitungan per jam = hitungan × 60 ÷ durasi menit, mis. 5 menit → × 12. Bila beberapa sesi diamati, rata-ratakan dulu. Nama kolom hasil mengikuti SOP: <code>…_hourly</code>.</p><p>Sel kosong berarti <b>tidak diamati</b>, bukan nol — biarkan kosong.</p>`],
  tbImport: ['Impor CSV', `<p>CSV dari Excel/Google Sheets (pemisah koma atau titik koma, desimal koma atau titik). Perlu satu kolom kunci:</p><ul><li><b>Gate_ID</b> — nomor gate yang dipasang di peta (G1, G2 … atau 1, 2 …),</li><li><b>Ref</b> — nomor segmen,</li><li><b>x, y</b> (meter, sama dengan denah) atau <b>lat, lon</b> (denah dari OSM) — dicocokkan ke segmen terdekat.</li></ul>`],
  osmCats: ['Data yang disisipkan', `<p>Jalan utama & lokal menjadi layer <b>Axial / As jalan</b> (garis tengah jalan, siap untuk analisis segmen). Jalan setapak/tangga bisa ditambahkan untuk analisis pejalan kaki. Bangunan menjadi <b>Dinding</b> (untuk VGA ruang terbuka kota). Air, rel, dan taman hanya sebagai latar (Abaikan).</p>`],
  mdTr: ['Transformasi', `<ul><li><b>ln(x+2)</b> — SOP UCL untuk Y hitungan pejalan kaki: menjinakkan nilai besar dan tetap aman bila hitungan 0.</li><li><b>ln(x+1)</b> — untuk Choice dan Metric Step Depth (sebaran sangat menceng).</li><li><b>log10</b>, <b>√x</b> — alternatif.</li></ul><p>Prediksi dikembalikan ke skala asli, mis. Ŷ = e<sup>ŷ</sup> − 2.</p>`],
  mdFit: ['Fit Y by X vs Jalankan model', `<p><b>Fit Y by X</b> (JMP: Analyze → Fit Y by X): satu X saja — scatter plot, garis regresi, R². Pakai untuk menyaring X yang paling kuat satu per satu.</p><p><b>Jalankan model</b> (JMP: Fit Model): regresi berganda dengan semua X yang dicentang. Pertahankan X dengan |t| &gt; 2 dan p &lt; 0,01; R² ≥ 0,5 sudah memadai untuk UPM; VIF &lt; 5 agar X tidak saling tumpang tindih.</p>`],
  upm1: ['Tahap 1 · Peta segmen', `<p>Peta segmen = garis axial yang dipotong di setiap persimpangan (atau garis tengah jalan dari OSM). Ujung pendek (<b>stub</b>) &lt; 40% panjang garis dihapus agar tidak menambah segmen palsu. Jalan layang/terowongan yang tidak tersambung diberi <b>unlink</b>. Satu segmen = satu ruas antar simpang = satu baris data pada model.</p>`],
  upm2: ['Tahap 2 · Ukuran tata ruang', `<p>Analisis segmen <b>Tulip 1024</b> dengan radius metrik <b>400, 800, 1200, 2000, 5000, 10000, n</b>. R400 ≈ jangkauan jalan kaki 5 menit (pergerakan lokal), R800–R1200 ≈ lingkungan, R2000+ ≈ kota; <b>n</b> = seluruh jaringan (global). Hasil kunci: <b>Choice</b> (potensi dilewati), <b>Integration</b> (potensi dituju), dan versi ternormalisasi <b>NACH</b>/<b>NAIN</b> yang bisa dibandingkan antarkota.</p>`],
  upm3: ['Tahap 3 · Transportasi & guna lahan', `<p><b>Metric Step Depth</b> dari pintu stasiun/halte = jarak jalan (m) terpendek melalui jaringan dari setiap segmen ke penarik terdekat. Nilai kecil = dekat = biasanya lebih ramai. Buat satu kolom per jenis penarik (stasiun, pasar, sekolah), diberi nama jelas, mis. <code>PT_metric_step_depth</code>. Dalam model biasanya ditransformasi ln(x+1).</p>`],
  upm4: ['Tahap 4 · Pengumpulan data', `<p><b>Gate</b> = garis pengamatan imajiner yang melintang jalan. Surveyor menghitung semua orang yang melintasinya selama 5 menit, per kategori (dewasa, anak, sepeda …) dan per sesi waktu yang sama di semua gate. Sebar gate di jalan sepi hingga ramai (rentang NACH lebar) dalam area studi ±2 km dari tapak. Aturan praktis regresi: ≥ 10 gate per parameter model (mis. 3 X + konstanta → ≥ 40 gate). Lembar pengamatan cetak & templat CSV tersedia di tahap ini.</p>`],
  upm5: ['Tahap 5 · Entri data', `<p>Masukkan hitungan per gate lewat tabel data (ketik/tempel dari Excel) atau impor CSV dengan kolom Gate_ID. Nama kolom SOP: <code>Proyek_Kategori_Waktu_5min</code>, lalu ubah ke per jam (× 12) menjadi <code>…_hourly</code>. Segmen tanpa gate dibiarkan kosong (tidak diamati), bukan nol.</p>`],
  upm6: ['Tahap 6 · Tabel bentuk & kinerja', `<p>Tabel "pedmov": satu baris per gate berisi Y (hitungan per jam) dan semua ukuran X (tata ruang, transportasi, guna lahan). Kueri memilih hanya segmen yang punya data; ekspor CSV untuk arsip atau untuk dibuka di JMP/Excel/R bila diperlukan.</p>`],
  upm7: ['Tahap 7 · Visualisasi tematik', `<p>Peta tematik <b>Jenks natural breaks</b> 8 kelas, biru (rendah) → merah (tinggi), sama seperti tutorial UCL. Tampilkan <b>berdampingan</b> pergerakan teramati dan NACH: bila pola warnanya mirip, tata ruang memang menjelaskan pergerakan — dasar sebelum membuat model.</p>`],
  upm8: ['Tahap 8 · Konstruksi model', `<p>Regresi linear berganda (OLS): Y = ln(pejalan/jam + 2); X = ukuran tata ruang, transportasi, guna lahan, desain. Mulai dari <b>Fit Y by X</b> untuk memilih radius NACH terbaik, lalu tambahkan X lain. Kriteria SOP: |t| &gt; 2, p &lt; 0,01 untuk setiap X; R² ≥ 0,5; tanda koefisien masuk akal (mis. Metric Step Depth negatif = makin jauh makin sepi).</p>`],
  upm9: ['Tahap 9 · Estimasi', `<p>Rumus model dipakai untuk menghitung <b>prediksi</b> di semua segmen: Ŷ = e<sup>b₀ + Σ bᵢ·Xᵢ</sup> − 2. Untuk <b>desain usulan</b>: ubah denah, jalankan lagi analisis dengan pengaturan dan nama kolom yang sama, hitung lagi Metric Step Depth, lalu <em>Terapkan model tersimpan</em> — hasilnya kolom "(usulan)".</p>`],
  upm10: ['Tahap 10 · Visualisasi model', `<p>Tampilkan <b>berdampingan</b>: pergerakan teramati | prediksi (kelas warna sama), atau kondisi eksisting | usulan. Peta <b>residual</b> (skala ln: teramati − prediksi; positif = lebih ramai dari perkiraan) menunjukkan di mana model meleset — sering karena faktor yang belum dimasukkan (pasar, sekolah, parkir). Ekspor PNG untuk laporan.</p>`],
  agSpeed: ['Kecepatan animasi', `<p>Hanya memengaruhi tampilan gerak agen di layar. Hasil <b>Gate Counts</b> sama untuk semua pilihan; pilih <em>tanpa animasi</em> untuk simulasi panjang agar selesai paling cepat.</p>`],
  osm: ['Sisipkan peta OpenStreetMap', `<p>1) Cari tempat (atau ketik koordinat, <em>Lokasi saya</em>, klik peta) → titik pusat. 2) Atur <b>Lebar area</b>: kotak oranye L × L m berpusat di titik itu. 3) Centang data (jalan, bangunan, air …) → <b>Sisipkan</b>. Koordinat menjadi meter dengan titik pusat sebagai (0, 0); jalan OSM = garis tengah jalan, cocok untuk analisis segmen. Data diambil dari enam server OSM: bila satu sibuk atau lambat, aplikasi otomatis pindah server dan memecah area menjadi petak. Data © kontributor OpenStreetMap (ODbL) — cantumkan di laporan.</p><p>Bangunan OSM di banyak kota Indonesia belum lengkap. Centang <b>Bangunan Google Open Buildings</b> untuk menambah jejak bangunan hasil deteksi citra satelit Google (CC BY 4.0) ke layer <b>GOOGLE_BANGUNAN</b>. Bila bangunan OSM juga dicentang, bawaannya Google hanya mengisi tempat yang belum ada bangunan OSM. Atur <em>confidence</em> minimal untuk mengurangi bangunan palsu. Data dibaca langsung dari Source Cooperative; atribusinya otomatis tercantum di ekspor dan laporan.</p>`],
  osmArea: ['Lebar area impor', `<p>Area impor = kotak <b>L × L meter</b> yang berpusat di titik (lintang, bujur); radius dari pusat = L ÷ 2. Batas: 50–10.000 m. Area lebih dari 2.000 m <b>diunduh bertahap</b>: dipecah menjadi petak ±2.000 m (garis tipis di kotak oranye; 10.000 m = 25 petak), diunduh satu per satu, lalu digabung tanpa garis ganda.</p><ul><li><b>300–500 m</b> — satu blok/kawasan kecil: VGA ruang luar, isovist, axial kawasan.</li><li><b>1.000 m</b> — lingkungan: analisis segmen R400–R800.</li><li><b>2.000 m</b> — kawasan kota, area studi UPM (±1–2 km dari tapak). Ambil jalan saja bila bangunan tidak diperlukan, agar cepat.</li><li><b>5.000–10.000 m</b> — jaringan jalan skala kota: analisis segmen R2000–R10000/n. <b>Bangunan tidak disarankan di atas 4.000 m</b>: bisa ratusan ribu poligon dan browser berisiko nge-lag atau hang.</li></ul><p><b>Efek tepi</b>: segmen di dekat batas kotak kehilangan sebagian jaringannya, sehingga nilai radius besar (n, R2000) di tepi terlalu rendah. Ambil area lebih luas dari tapak yang dianalisis, lalu bahas hasil di bagian tengah.</p>`]
};
/* penjelasan dinamis untuk nama atribut (termasuk akhiran radius) */
const ATTR_INFO = [
  [/^Connectivity$/, 'Jumlah tetangga langsung. VGA: jumlah sel yang terlihat langsung (<i>k</i>), sebanding dengan luas isovist (Turner dkk. 2001). Axial: jumlah garis yang berpotongan. Segmen: jumlah sambungan di kedua ujung.'],
  [/^Point First Moment$/, 'Σ jarak ke semua sel yang terlihat — makin besar, makin luas & jauh pandangan.'],
  [/^Point Second Moment$/, 'Σ kuadrat jarak ke sel terlihat — "momen inersia" isovist.'],
  [/^Visual Integration \[HH\]/, 'Integrasi visual (Hillier & Hanson): kebalikan mean depth visual yang dinormalisasi. Tinggi = mudah dicapai secara visual dari seluruh sistem; sering berkorelasi dengan pergerakan dan pemakaian ruang.'],
  [/Integration \[P-value\]/, 'Integrasi dinormalisasi dengan nilai-P Hillier & Hanson (alternatif dari [HH]).'],
  [/Integration \[Tekl\]/, 'Integrasi dinormalisasi Teklenburg dkk. (1993) memakai logaritma.'],
  [/^Visual Mean Depth/, 'Mean shortest path length <i>L̄</i> (Turner dkk. 2001): rata-rata langkah visual terpendek ke semua sel. Rendah = terintegrasi.'],
  [/^Visual Node Count/, 'Jumlah sel yang terjangkau (dalam radius).'],
  [/Relativised Entropy/, 'Entropi dibandingkan dengan sebaran kedalaman yang diharapkan.'],
  [/Entropy/, 'Seberapa merata sebaran kedalaman dari elemen ini. Rendah = kedalaman timpang (banyak dekat atau banyak jauh).'],
  [/^Visual Clustering Coefficient$/, 'Proporsi pasangan titik dalam isovist yang juga saling melihat (Turner dkk. 2001). Tinggi = ruang cembung/tertutup; rendah = persimpangan, titik pengambilan keputusan.'],
  [/^Visual Control$/, 'Σ 1/k sel yang terlihat: tinggi bila melihat banyak ruang yang masing-masing melihat sedikit (dominan secara visual).'],
  [/^Through vision$/, 'Berapa kali garis pandang antara dua sel yang saling terlihat melewati sel ini (depthmapX: Through vision). Tinggi = jalur pandang utama, mis. ambang pintu. Garis yang tepat diagonal tidak dihitung, sama seperti depthmapX. Nilainya naik menurut jumlah sel, jadi bandingkan antardenah hanya bila ukuran selnya sama.'],
  [/^Visual Controllability$/, 'Rasio sel terlihat langsung terhadap sel dalam 2 langkah: tinggi = mudah diawasi.'],
  [/^Isovist Area$/, 'Luas area yang terlihat dari sel (m²).'],
  [/^Isovist Perimeter$/, 'Keliling poligon isovist.'],
  [/^Isovist Compactness$/, '4πA/P²: 1 = isovist bulat/kompak; kecil = runcing/bercabang.'],
  [/^Isovist Occlusivity$/, 'Panjang tepi isovist yang bukan dinding (tepi tersembunyi): tinggi = banyak ruang di balik sudut yang mengundang eksplorasi.'],
  [/^Isovist Drift Angle$/, 'Arah dari sel ke titik berat isovist (derajat) — arah tarikan pandangan.'],
  [/^Isovist Drift Magnitude$/, 'Jarak dari sel ke titik berat isovist: besar = pandangan "tertarik" ke satu arah.'],
  [/^Isovist Max Radial$/, 'Jarak pandang terjauh dari sel.'],
  [/^Isovist Min Radial$/, 'Jarak ke penghalang terdekat.'],
  [/^Visual Step Depth$/, 'Langkah visual dari sel terpilih (0 = asal, 1 = terlihat langsung).'],
  [/^Metric Step Shortest-Path Length$/, 'Jarak terpendek (m) dari sel terpilih melalui graf visibilitas.'],
  [/^Metric Step Shortest-Path Angle$/, 'Total belokan (90° = 1) pada jalur metrik terpendek.'],
  [/^Metric Mean Shortest-Path Distance/, 'Jarak jalan terpendek rata-rata (m) dari sel ini ke semua sel yang terjangkau (VGA metrik depthmapX). Kecil = dekat ke mana-mana.'],
  [/^Metric Mean Shortest-Path Angle/, 'Belokan rata-rata (90° = 1) pada jalur jalan terpendek dari sel ini.'],
  [/^Metric Mean Straight-Line Distance/, 'Jarak garis lurus rata-rata (m) ke sel yang terjangkau, tanpa memperhitungkan dinding.'],
  [/^Metric Node Count/, 'Jumlah sel yang terjangkau dalam radius metrik (termasuk sel ini).'],
  [/^Metric Mean Penn Distance/, 'Rata-rata jarak memutar (m): (jumlah jarak jalan − jumlah jarak garis lurus) ÷ jumlah sel. Besar = dinding memaksa banyak memutar (depthmapX).'],
  [/^Angular Mean Depth/, 'Belokan rata-rata (90° = 1) ke semua sel yang terjangkau, lewat jalur dengan belokan paling sedikit (VGA sudut depthmapX).'],
  [/^Angular Total Depth/, 'Jumlah belokan ke semua sel yang terjangkau (VGA sudut).'],
  [/^Angular Node Count/, 'Jumlah sel yang terjangkau dalam radius sudut (termasuk sel ini).'],
  [/^Metric Straight-Line Distance$/, 'Jarak garis lurus (burung terbang) dari sel terpilih.'],
  [/^Angular Step Depth$/, 'Total belokan terkecil (90° = 1) dari elemen terpilih.'],
  [/^Gate Counts$/, 'Jumlah agen simulasi yang melewati sel — mirip hitungan pejalan kaki di lapangan.'],
  [/^Line Length$/, 'Panjang garis axial.'],
  [/^Control$/, 'Σ 1/connectivity garis tetangga: tinggi = garis "mengendalikan" akses ke banyak garis yang sepi.'],
  [/^Controllability$/, 'Tetangga langsung ÷ (tetangga langsung + tetangga 2 langkah).'],
  [/^Choice \[Norm\]/, 'Choice dibagi jumlah pasangan maksimum (n−1)(n−2): 0–1, bisa dibandingkan antarsistem.'],
  [/^Choice/, 'Berapa kali garis dilewati rute terpendek antar semua pasangan garis — pergerakan "lewat".'],
  [/^Integration \[HH\]/, 'Integrasi (Hillier & Hanson 1984): kedekatan topologis garis ke semua garis lain. Tinggi = terintegrasi, potensi pergerakan "menuju".'],
  [/^Intensity/, 'Entropi yang direlatifkan dengan jumlah simpul (Hoon Park).'],
  [/^Harmonic Mean Depth/, 'Rata-rata harmonik kedalaman — kurang sensitif terhadap elemen yang sangat jauh.'],
  [/^Mean Depth/, 'Rata-rata langkah terpendek ke semua elemen. Rendah = terintegrasi.'],
  [/^Node Count/, 'Jumlah elemen yang terjangkau dalam radius.'],
  [/^RA \[Penn\]/, 'Normalisasi "palm tree" Penn terhadap total depth.'],
  [/^RRA/, 'RA dibagi nilai D (diamond); integrasi = 1/RRA.'],
  [/^RA/, 'Relative asymmetry = 2(MD−1)/(k−2).'],
  [/^Total Depth/, 'Jumlah langkah terpendek ke semua elemen.'],
  [/^Step Depth$/, 'Langkah dari garis terpilih.'],
  [/^Angular Connectivity$/, 'Jumlah besar belokan ke semua segmen yang tersambung (90° = 1).'],
  [/^Axial Line Ref$/, 'Nomor garis axial asal segmen.'],
  [/^Added Line$/, 'Penanda garis sirkulasi tambahan: 1 = digambar sendiri (gang, jalan setapak, dll.), 0 = data asli (OSM/DXF).'],
  [/^Segment Length$/, 'Panjang segmen (m).'],
  [/^T\d+ Choice \[.* Wgt\]/, 'Choice berbobot (mis. panjang segmen): pergerakan antar "meter jalan".'],
  [/^T\d+ Integration \[.* Wgt\]/, 'Integrasi berbobot.'],
  [/^T\d+ Total Depth \[.* Wgt\]/, 'Total kedalaman sudut berbobot.'],
  [/^T\d+ Total /, 'Total bobot (mis. panjang jalan) yang terjangkau dalam radius.'],
  [/^T\d+ Choice/, 'Angular choice: berapa kali segmen dilewati rute dengan belokan paling sedikit antar semua pasangan segmen — potensi pergerakan "lewat" (through-movement).'],
  [/^T\d+ Integration/, 'Angular integration = NC²/TD: potensi segmen menjadi tujuan (to-movement).'],
  [/^T\d+ Node Count/, 'Jumlah segmen yang terjangkau dalam radius.'],
  [/^T\d+ Total Depth/, 'Jumlah jarak sudut (90° = 1) ke semua segmen dalam radius.'],
  [/^NACH/, 'Normalised angular choice = log(Choice+1)/log(Total Depth+3) (Hillier, Yang & Turner 2012). Bisa dibandingkan antarkota; nilai &gt; 1 menandai jaringan jalan utama.'],
  [/^NAIN/, 'Normalised angular integration = NC<sup>1,2</sup>/(TD+2) (Hillier, Yang & Turner 2012).'],
  [/^Angular Mean Depth/, 'Rata-rata jarak sudut ke semua segmen (sudut penuh).'],
  [/^Angular Node Count/, 'Jumlah segmen terjangkau (sudut penuh).'],
  [/^Angular Total Depth/, 'Total jarak sudut (sudut penuh).'],
  [/^(Topological|Metric) Choice \[SLW\]/, 'Choice berbobot panjang segmen (Segment Length Weighted).'],
  [/^(Topological|Metric) Choice/, 'Choice dengan jarak topologis (pergantian garis) atau metrik (jalan terpendek).'],
  [/^(Topological|Metric) Mean Depth \[SLW\]/, 'Mean depth berbobot panjang segmen.'],
  [/^(Topological|Metric) Mean Depth/, 'Rata-rata kedalaman topologis (pergantian garis) atau metrik (m).'],
  [/^(Topological|Metric) Total Nodes/, 'Jumlah segmen terjangkau.'],
  [/^(Topological|Metric) Total Length/, 'Total panjang segmen terjangkau.'],
  [/^(Topological|Metric) Total Depth/, 'Total kedalaman.'],
  [/^Topological Step Depth$/, 'Pergantian garis axial dari segmen terpilih.'],
  [/^Metric Step Depth$/, 'Jarak jalan (m) dari tengah segmen terpilih.'],
  [/step_?depth/i, 'Jarak jalan (Metric Step Depth) dari penarik terpilih (mis. pintu stasiun) — ukuran aksesibilitas transportasi/guna lahan pada UPM.'],
  [/^Gate_ID$/, 'Nomor gate pengamatan (G1, G2, …) pada segmen.'],
  [/^Prediksi /, 'Hasil model regresi. Kolom berisi "ln(" masih dalam skala transformasi; tanpa "ln(" sudah dikembalikan ke satuan asli (mis. orang per jam).'],
  [/^Residual /, 'Observasi − prediksi (skala transformasi). Positif = lebih ramai dari perkiraan model; cari penyebabnya di lapangan.'],
  [/_hourly$|per_?jam/i, 'Data pergerakan per jam = hitungan × 60/durasi menit.'],
  [/_\d+min$/i, 'Hitungan pengamatan selama beberapa menit (lihat lembar pengamatan).'],
  [/^Frontages?$/i, 'Variabel dummy muka bangunan: 1 = aktif (toko, pintu, jendela), 0 = pasif (tembok kosong).']
];
function radiusNote(name) {
  let m;
  if ((m = / R(\d+(?:\.\d+)?) metric$/.exec(name))) return `<p class="rad">Akhiran <b>R${m[1]} metric</b>: hanya segmen dalam jarak jalan <b>${m[1]} m</b> yang dihitung${+m[1] <= 800 ? ' (skala lokal, ±' + Math.round(+m[1] / 80) + ' menit jalan kaki)' : +m[1] <= 2000 ? ' (skala kawasan)' : ' (skala kota)'}.</p>`;
  if ((m = / R(\d+) step$/.exec(name))) return `<p class="rad">Akhiran <b>R${m[1]} step</b>: hanya segmen dalam <b>${m[1]} langkah segmen</b>.</p>`;
  if ((m = / R(\d+\.\d+)$/.exec(name))) return `<p class="rad">Akhiran <b>R${m[1]}</b>: radius sudut — sampai total belokan ${m[1]} × 90°.</p>`;
  if ((m = / R(\d+)$/.exec(name))) return `<p class="rad">Akhiran <b>R${m[1]}</b>: hanya elemen dalam <b>${m[1]} langkah</b> (${S.active === 'vga' ? 'langkah visual' : 'pergantian garis'}) — ukuran <b>lokal</b>. Tanpa akhiran = radius <b>n</b> (global).</p>`;
  if (/^(Visual Integration|Visual Mean|Visual Node|Visual Entropy|Visual Relativised|Integration|Mean Depth|Node Count|Entropy|Relativised|Harmonic|Intensity|Choice|RA|RRA|Total Depth|T\d+ |NACH|NAIN|Angular Mean|Angular Node|Angular Total|Topological (Choice|Mean|Total)|Metric (Choice|Mean|Total))/.test(name)) return '<p class="rad">Tanpa akhiran radius = radius <b>n</b> (global): seluruh sistem dihitung.</p>';
  return '';
}
/* penjelasan singkat sebuah kolom dalam bahasa tertentu (dipakai laporan & tombol (i)) */
function attrInfoDesc(name, lang) {
  const k = ATTR_INFO.findIndex(([re]) => re.test(name));
  if (k < 0) return lang === 'en' ? 'User-created or imported data column.' : 'Kolom data buatan pengguna atau hasil impor.';
  return lang === 'en' ? trEN(ATTR_INFO[k][1]) : ATTR_INFO[k][1];
}
function attrInfoHTML(name) {
  if (!name) return '<p>Belum ada atribut. Jalankan analisis, lalu pilih atribut di daftar.</p>';
  const hit = ATTR_INFO.find(([re]) => re.test(name));
  return `<p><b>${escapeHtml(name)}</b></p><p>${hit ? hit[1] : 'Kolom data buatan pengguna atau hasil impor.'}</p>${radiusNote(name)}`;
}
/* tombol (i) */
const INFO_PLACES = [
  ['#stepPlan', 'p_plan'], ['#stepVGA', 'p_vga'], ['#stepAxial', 'p_axial'], ['#stepSeg', 'p_seg'], ['#stepAgent', 'p_agent'], ['#stepUpm', 'p_upm'],
  ['#gridSize', 'gridSize'], ['[data-tool="fill"]', 'fill'], ['#vgaGlobal', 'vgaGlobal'], ['#vgaRadius', 'vgaRadius'], ['#vgaLocal', 'vgaLocal'], ['#vgaIso', 'vgaIso'], ['#vgaThru', 'vgaThru'], ['#vgaMetric', 'vgaMetric'], ['#vgaMetricR', 'vgaMetric'], ['#vgaAngular', 'vgaAngular'], ['#vgaAngularR', 'vgaAngular'], ['#btnVMerge', 'vgaMerge'], ['#jgConvex', 'jgConvex'], ['#btnAllLine', 'allLine'], ['#btnAgentReps', 'agentReps'], ['#agReps', 'agentReps'], ['#alUse', 'allLine'], ['#btnAllLineBack', 'allLine'], ['#btnVMergeClear', 'vgaMerge'], ['#btnAngStep', 'vgaStep'],
  ['#axTol', 'axTol'], ['#axRadii', 'axRadii'], ['#axChoice', 'axChoice'], ['#axLocal', 'axLocal'], ['#axFull', 'axFull'], ['#axCompat', 'axCompat'], ['#btnLinkClear', 'link'],
  ['#segSrc', 'segSrc'], ['#segStubOn', 'segStub'], ['#segMergeOn', 'segMerge'], ['#anCard h3', 'anLayers'], ['#segType', 'segType'], ['#segBins', 'segBins'], ['#segRadType', 'segRadType'], ['#segRadii', 'segRadii'], ['#segChoice', 'segChoice'], ['#segWeighted', 'segWeighted'], ['#btnSegMet', 'segStep'],
  ['#agRate', 'agRate'], ['#agSteps', 'agSteps'], ['#agLife', 'agLife'], ['#agFov', 'agFov'], ['#agTurn', 'agTurn'], ['#agSpeed', 'agSpeed'],
  ['#attrSel', 'attr'], ['#schemeSel', 'scheme'], ['#modeSel', 'mode'], ['#rangeAuto', 'range'], ['#cmpAttr', 'labels'], ['#basemapOp', 'basemap'], ['#rpCoord', 'rpCoord'], ['#pathKind', 'pathDraw'], ['#btnQuery', 'attrTools'],
  ['#mdY', 'mdY'], ['#mdXcount', 'mdX'], ['#tbTitle', 'table'], ['#osmTitle', 'osm'], ['#osmW', 'osmArea'],
  ['#segChoiceMode', 'segChoiceMode'], ['#axChoiceMode', 'segChoiceMode'], ['#segWeightBy', 'segWeight'], ['#layerList + p.tip', 'layers'], ['#scaleSel', 'scale'], ['#tbHourly', 'tbHourly'], ['#tbImport', 'tbImport'], ['#osmCats', 'osmCats'], ['#mdYtr', 'mdTr'], ['#mdFit', 'mdFit']
];
function infoButton(key) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ib'; b.dataset.info = key; b.textContent = 'i'; b.setAttribute('aria-label', tr('Penjelasan')); if (typeof I18N !== 'undefined' && I18N.orig) I18N.orig.push({ el: b, a: 'aria-label', v: 'Penjelasan' }); return b; }
const INFO_AFTER = new Set(['attr', 'scheme', 'mode', 'labels', 'mdTr']);
/* tombol (i) "menempel" ke kata terakhir agar tidak terpisah sendirian di baris baru */
function gluedSpan(textNode, btn) {
  const t = textNode.nodeValue, m = t.match(/(\S+)\s*$/);
  if (!m) return null;
  textNode.nodeValue = t.slice(0, m.index);
  const sp = document.createElement('span'); sp.className = 'ibglue'; sp.append(m[1], btn); return sp;
}
const isFlex = (host) => /flex|grid/.test(getComputedStyle(host).display);
function appendGlued(host, btn) {
  if (isFlex(host)) { host.appendChild(btn); return; }
  const last = host.lastChild;
  const sp = last && last.nodeType === 3 && /\S/.test(last.nodeValue) ? gluedSpan(last, btn) : null;
  host.appendChild(sp || btn);
}
function insertGluedBefore(ref, btn) {
  if (isFlex(ref.parentNode)) {
    /* label bertumpuk (teks di atas kotak isian): teks + (i) menjadi satu baris */
    const pv = ref.previousSibling;
    if (pv && pv.nodeType === 3 && /\S/.test(pv.nodeValue)) { const sp = document.createElement('span'); sp.className = 'ibtext'; sp.append(pv.nodeValue.trim(), btn); pv.replaceWith(sp); if (typeof i18nAdopt === 'function') i18nAdopt(sp.firstChild, pv); return; }
    ref.before(btn); return;
  }
  const prev = ref.previousSibling;
  const sp = prev && prev.nodeType === 3 && /\S/.test(prev.nodeValue) ? gluedSpan(prev, btn) : null;
  ref.before(sp || btn);
}
function placeInfo(el, key) {
  if (!el || el.querySelector(':scope > .ib[data-info="' + key + '"]')) return;
  const btn = infoButton(key);
  if (INFO_AFTER.has(key)) { el.insertAdjacentElement('afterend', btn); return; }
  if (el.tagName === 'DETAILS') { el.querySelector('summary').appendChild(btn); return; }
  if (/^H[1-6]$/.test(el.tagName)) { el.appendChild(btn); return; }
  /* daftar pilihan dengan judul kecil tepat di atasnya → (i) di judul */
  if (el.tagName === 'DIV' && el.previousElementSibling && /^H[1-6]$/.test(el.previousElementSibling.tagName)) { el.previousElementSibling.appendChild(btn); return; }
  if (el.tagName === 'P') { appendGlued(el, btn); return; }
  if (el.tagName === 'BUTTON') { el.insertAdjacentElement('afterend', btn); return; }
  const lab = el.closest('label');
  if (lab) {
    let ch = el; while (ch.parentNode !== lab) ch = ch.parentNode;
    /* kotak centang di depan teks → (i) di akhir; teks di depan kotak isian → (i) tepat setelah teks */
    const textBefore = [...lab.childNodes].slice(0, [...lab.childNodes].indexOf(ch)).some(n => n.nodeType === 3 ? /\S/.test(n.nodeValue) : n.nodeType === 1 && n.textContent.trim());
    if (textBefore) insertGluedBefore(ch, btn); else appendGlued(lab, btn);
    return;
  }
  const row = el.closest('.row');
  if (row && row.firstElementChild && row.firstElementChild.tagName === 'LABEL' && row.firstElementChild !== el) { appendGlued(row.firstElementChild, btn); return; }
  el.insertAdjacentElement('afterend', btn);
}
function infoShow(btn) {
  const key = btn.dataset.info;
  let title, html;
  if (key === 'attr') { title = 'Arti atribut'; const M = activeModel(); html = attrInfoHTML(S.active !== 'plan' && M ? S.disp[S.active].attr : null); }
  else if (key && key.startsWith('a:')) { title = 'Arti atribut'; html = attrInfoHTML(key.slice(2)); }
  else if (key && key.startsWith('hw') && typeof hwInfo === 'function') { const r = hwInfo(key); if (!r) return; [title, html] = r; }
  else { const I = INFO[key]; if (!I) return; [title, html] = I; }
  const p = $('#infoPop');
  $('#infoTitle').textContent = title; $('#infoBody').innerHTML = html;
  p.hidden = false;
  const r = btn.getBoundingClientRect(), w = Math.min(380, window.innerWidth - 16);
  p.style.width = w + 'px';
  const h = p.offsetHeight;
  let x = r.right + 8; if (x + w > window.innerWidth - 8) x = Math.max(8, r.left - w - 8);
  if (x < 8) x = 8;
  let y = Math.min(Math.max(8, r.top - 10), window.innerHeight - h - 8);
  p.style.left = x + 'px'; p.style.top = Math.max(8, y) + 'px';
  Info.btn = btn;
}
const Info = { btn: null };
function infoHide() { $('#infoPop').hidden = true; Info.btn = null; }
function infoInit() {
  const p = document.createElement('div'); p.id = 'infoPop'; p.className = 'infopop'; p.hidden = true; p.setAttribute('role', 'dialog');
  p.innerHTML = '<div class="infohead"><span class="ibdot">i</span><b id="infoTitle"></b><button type="button" class="iconbtn" id="infoClose" aria-label="Tutup">✕</button></div><div id="infoBody"></div>';
  document.body.appendChild(p);
  $('#infoClose').onclick = infoHide;
  for (const [sel, key] of INFO_PLACES) { const el = document.querySelector(sel); if (el) placeInfo(el, key); }
  // kartu panel kanan
  const h3 = $$('#rightPanel .card h3');
  if (h3[1]) h3[1].appendChild(infoButton('selInfo'));
  if (h3[2]) h3[2].appendChild(infoButton('scatter'));
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.ib');
    if (b) { e.preventDefault(); e.stopPropagation(); if (Info.btn === b && !$('#infoPop').hidden) infoHide(); else infoShow(b); return; }
    if (!e.target.closest('#infoPop')) infoHide();
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#infoPop').hidden) infoHide(); });
}

/* ---------- sorotan oranye: langkah berikutnya ---------- */
const COACH = { on: true, ctx: null, sig: '' };
try { COACH.on = localStorage.getItem('sr_coach') !== '0'; } catch (e) { COACH.on = true; }
function stepDone(id) {
  switch (id) {
    case 'stepPlan': return S.layers.length > 0 && (segsByRole('wall').length > 0 || segsByRole('axial').length > 0);
    case 'stepVGA': return !!(S.vga && S.vga.attrs && S.vga.attrs.size && S.vga.attrNames.some(n => /^Visual|^Isovist/.test(n)));
    case 'stepAxial': return !!(S.axial && !S.axial.stale);
    case 'stepSeg': return !!(S.seg && !S.seg.stale);
    case 'stepAgent': return !!(S.vga && S.vga.attrs && S.vga.attrs.has('Gate Counts'));
    case 'stepUpm': return UPM_STAGES.every(s => { try { return s.done(); } catch (e) { return false; } });
  }
  return false;
}
function coachTargets() {
  if (typeof goalCoach === 'function') { const g = goalCoach(); if (g) return g; }
  const t = coachTargetsFor(COACH.ctx);
  /* konteks saat ini sudah selesai → lanjut ke panel UPM bila mahasiswa sedang mengerjakannya */
  if (!t.el.length && COACH.ctx !== 'stepUpm' && $('#stepUpm') && $('#stepUpm').open && S.layers.length) return coachTargetsFor('stepUpm');
  return t;
}
function coachTargetsFor(ctx) {
  if (!S.layers.length) return { step: 'stepPlan', el: ['#btnOpen', '#btnOsm'] };
  const walls = segsByRole('wall').length > 0, axl = segsByRole('axial').length > 0;
  if (!walls && !axl) return { step: 'stepPlan', el: ['#layerList'] };
  if (!ctx) ctx = walls && !axl ? 'stepVGA' : axl ? 'stepSeg' : 'stepVGA';
  if (ctx === 'stepPlan') ctx = walls && !axl ? 'stepVGA' : 'stepSeg';
  if (ctx === 'stepUpm') {
    const k = UPM_STAGES.findIndex(s => { try { return !s.done(); } catch (e) { return true; } });
    if (k < 0) return { step: null, el: [] };
    const st = UPM_STAGES[k], li = $$('#upmList > li')[k];
    const sel = [];
    if (li) { const pick = upmNextAction(k); const b = li.querySelector(`[data-upm="${k}:${pick}"]`) || li.querySelector('[data-upm]'); if (b) sel.push(b); }
    const extra = upmNextControl(k); if (extra) sel.push(extra);
    return { step: 'stepUpm', el: sel };
  }
  if (ctx === 'stepVGA') {
    if (!walls) return { step: 'stepPlan', el: ['#layerList'] };
    if (!S.vga) return { step: 'stepVGA', el: ['#btnGrid'] };
    if (!countFilled()) return { step: 'stepVGA', el: ['[data-tool="fill"]'] };
    if (!stepDone('stepVGA')) return { step: 'stepVGA', el: ['#btnRunVGA'] };
    return { step: null, el: [] };
  }
  if (ctx === 'stepAxial') {
    if (!axl) return { step: 'stepPlan', el: ['#layerList'] };
    if (!stepDone('stepAxial')) return { step: 'stepAxial', el: ['#btnRunAxial'] };
    return { step: null, el: [] };
  }
  if (ctx === 'stepSeg') {
    if (!axl) return { step: 'stepPlan', el: ['#layerList'] };
    if (!stepDone('stepSeg')) return { step: 'stepSeg', el: ['#btnRunSeg'] };
    return { step: null, el: [] };
  }
  if (ctx === 'stepAgent') {
    if (!S.vga || !countFilled()) return { step: 'stepVGA', el: [S.vga ? '[data-tool="fill"]' : '#btnGrid'] };
    if (!stepDone('stepAgent')) return { step: 'stepAgent', el: ['#btnAgents'] };
  }
  return { step: null, el: [] };
}
/* tombol mana di kartu tahap UPM yang disorot */
function upmNextAction(k) {
  switch (k) {
    case 0: return !S.layers.length ? 0 : (!segsByRole('axial').length ? 0 : 3);
    case 1: return hasCol(S.seg, /^T\d+ Choice R400 metric$/) ? 1 : (/400,800,1200/.test($('#segRadii').value) ? 1 : 0);
    case 2: return S.sel.size && S.active === 'seg' ? 3 : (S.geoRef ? 0 : 2);
    case 3: return 0;
    case 4: return S.practice && !hasCol(S.seg, /_\d+min$/i) ? 3 : 0;
    case 5: return 0;
    case 6: return 2;
    case 7: return 0;
    case 8: return MD.last ? 1 : 0;
    case 9: return 0;
  }
  return 0;
}
function upmNextControl(k) {
  if (k === 0 && S.layers.length && segsByRole('axial').length && $('#stepSeg').open) return $('#btnRunSeg');
  if (k === 1 && /400,800,1200/.test($('#segRadii').value) && $('#stepSeg').open) return $('#btnRunSeg');
  return null;
}
function coachApply() {
  if (typeof goalRender === 'function') goalRender();
  const t = COACH.on ? coachTargets() : { step: null, el: [] };
  const els = t.el.map(x => typeof x === 'string' ? $$(x) : [x]).flat().filter(Boolean);
  const steps = ['stepPlan', 'stepVGA', 'stepAxial', 'stepSeg', 'stepAgent', 'stepUpm'];
  const doneSig = steps.map(id => stepDone(id) ? 1 : 0).join('');
  const sig = (t.step || '') + '|' + els.map(e => e.id || e.dataset.upm || e.dataset.tool || e.className).join(',') + '|' + doneSig + '|' + COACH.on;
  /* panel UPM bisa digambar ulang → periksa juga bahwa sorotan masih menempel */
  if (sig === COACH.sig && els.every(e => e.classList.contains('nextstep'))) return;
  COACH.sig = sig;
  $$('.nextstep').forEach(e => e.classList.remove('nextstep'));
  for (const e of els) e.classList.add('nextstep');
  steps.forEach((id, k) => {
    const d = document.getElementById(id); if (!d) return;
    const ico = d.querySelector('summary > i');
    ico.classList.toggle('nextico', COACH.on && t.step === id);
    const done = doneSig[k] === '1';
    ico.classList.toggle('doneico', done);
    ico.textContent = done ? '✔' : String(k + 1);
  });
}
function coachInit() {
  $$('details.step').forEach(d => {
    d.addEventListener('toggle', () => { if (d.open) { COACH.ctx = d.id; COACH.sig = ''; coachApply(); } });
    /* klik di dalam panel = mahasiswa sedang bekerja di tahap itu */
    d.addEventListener('pointerdown', () => { if (d.open && COACH.ctx !== d.id) { COACH.ctx = d.id; COACH.sig = ''; setTimeout(coachApply, 0); } });
  });
  setInterval(() => { if (!S.busy) coachApply(); }, 700);
  coachApply();
}
function coachToggle() {
  COACH.on = !COACH.on; COACH.sig = '';
  try { localStorage.setItem('sr_coach', COACH.on ? '1' : '0'); } catch (e) { /* abaikan */ }
  coachApply();
  status('Sorotan langkah berikutnya ' + (COACH.on ? 'aktif' : 'dimatikan') + '.');
}
infoInit(); coachInit();
