/* =====================================================================
 * bagian 10: pemandu — tooltip SOP, tur langkah demi langkah, dan panel
 * 10 tahap "Urban Performance Model" (tutorial UCL Space Syntax)
 * ===================================================================== */

/* ---------- tooltip ---------- */
const TIPS = {
  '#btnOpen': 'Buka DXF (CAD), GeoJSON, TXT/CSV garis, atau proyek .srproj.json. Map → Import di depthmapX.',
  '#btnOsm': 'Tanpa DXF: unduh jalan, bangunan, sungai dari OpenStreetMap untuk kotak L × L m di sekitar titik yang Anda pilih.',
  '#osmLat': 'Lintang titik pusat (negatif = selatan khatulistiwa). Bisa diketik langsung, koma atau titik desimal.',
  '#osmLon': 'Bujur titik pusat (Indonesia ±95 sampai 141).',
  '#osmW': 'Lebar sisi kotak area impor, 50–2.000 m. Radius dari pusat = setengahnya.',
  '#osmWChips': 'Pilihan cepat lebar area.',
  '#osmFitBtn': 'Perbesar/perkecil peta agar seluruh kotak oranye terlihat.',
  '#btnSave': 'Simpan seluruh pekerjaan (garis, analisis, kolom data, gate, model) ke file .srproj.json.',
  '#btnExportPng': 'Ekspor peta yang tampil sebagai PNG resolusi tinggi lengkap dengan legenda.',
  '#gridSize': 'SOP: mulai dari sel 0,5–1 m untuk bangunan (2–5 m untuk ruang kota). Pastikan setiap ruang, termasuk koridor, terisi minimal satu sel. Coba beberapa ukuran.',
  '#btnGrid': 'Terapkan ukuran sel → grid baru (Tools → Visibility → Set Grid).',
  '#vgaGlobal': 'Include global measures (radius n): Visual Integration [HH], Mean Depth, Node Count, Entropy.',
  '#vgaLocal': 'Ukuran lokal: Clustering Coefficient, Control, Controllability (lebih lambat untuk ruang terbuka luas).',
  '#btnRunVGA': 'Run Visibility Graph Analysis. Hasil awal yang ditampilkan: Visual Integration [HH].',
  '#axTol': 'Biarkan 0 bila garis axial sudah saling memotong di CAD (gunakan snap). Isi jarak kecil bila ada celah gambar.',
  '#axRadii': 'Radius langkah: n = global, 3 = lokal (paling umum).',
  '#btnLinkTool': 'Unlink (tutorial langkah 5): klik 2 garis yang berpotongan tetapi tidak tersambung, mis. jalan layang. Lingkaran merah = unlink.',
  '#segSrc': 'Garis axial → dipotong di perpotongan (tutorial UCL). As jalan → garis tengah jalan dari GIS/OSM, sambungan di ujung garis.',
  '#segStubOn': 'Tutorial UCL: centang "Remove axial stubs less than 40% of line length".',
  '#segMergeOn': 'Perapian as jalan (Douglas–Peucker) sebelum Convert → Segment Map; padanan QGIS: Merge lines + Simplify.',
  '#jgDetect': 'Ruang = komponen sel inti (jarak bebas > ½ lebar pintu) + BFS ke inti terdekat (Geo.detectRooms). depthmapX: ruang digambar manual sebagai convex map.',
  '#jgOpen': 'Justified graph (Hillier & Hanson 1984): MD, RA, RRA (D-value), Integration [HH], Control, tipe a/b/c/d (Hillier 1996).',
  '#segMerge': 'Toleransi Douglas–Peucker dalam satuan gambar (OSM: meter).',
  '#segType': 'Tutorial UCL: Tulip Analysis (cepat). Sudut penuh = Full Angular (lambat).',
  '#segBins': 'Tulip bins 1024 ≈ analisis sudut penuh (bawaan depthmapX).',
  '#segRadType': 'Tutorial UCL: Radius Type = Metric.',
  '#segRadii': 'SOP UCL: 400,800,1200,2000,5000,10000,n (pisahkan dengan koma; n = global). Radius sudut boleh desimal dengan titik, mis. 0.5.',
  '#segChoice': 'Include choice (betweenness). NACH = log(Choice+1)/log(Total Depth+3) dibuat otomatis.',
  '#btnRunSeg': 'Tools → Segment → Run Angular Segment Analysis.',
  '#btnSegStep': 'Step depth sudut dari segmen terpilih (Ctrl+D depthmapX).',
  '#btnSegMet': 'Metric Step Depth: jarak jalan (m) dari segmen terpilih — dipakai untuk ukuran daya tarik transportasi/guna lahan.',
  '#attrSel': 'Atribut (kolom) yang diwarnai di peta.',
  '#modeSel': 'Tutorial UCL (peta tematik MapInfo): Natural Break, 8 kelas.',
  '#classN': 'Jumlah kelas warna. Tutorial UCL memakai 8.',
  '#schemeSel': 'Tutorial UCL: biru (rendah) → merah (tinggi) = skema Spektral.',
  '#btnColAdd': 'Attributes → Add Column. Bisa langsung diisi rumus, mis. NACH.',
  '#btnColEdit': 'Attributes → Edit Column: isi kolom dengan rumus value("Kolom").',
  '#btnQuery': 'Select by Query, mis. value("pedmov") > 0.',
  '#lineW': 'Tebal garis. Tutorial UCL memakai ukuran 3.',
  '#vgaRadius': 'Radius dalam langkah visual: n = seluruh sistem (global); 3 = hanya sel dalam 3 langkah visual (lokal).',
  '#vgaThru': 'Through Vision: jumlah garis pandang yang melewati setiap sel (depthmapX VGAThroughVision). Lebih lama pada ruang terbuka luas.',
  '#vgaMetric': 'VGA metrik (depthmapX VGAMetric): jarak jalan terpendek, jarak garis lurus, dan belokan rata-rata dari setiap sel.',
  '#vgaAngular': 'VGA sudut (depthmapX VGAAngular): belokan rata-rata (90° = 1) dari setiap sel lewat jalur dengan belokan paling sedikit.',
  '#btnVMerge': 'Gabung titik depthmapX: hubungkan sel tangga/lift antarlantai yang digambar berdampingan.',
  '#vgaIso': 'Properti isovist per sel: luas, keliling, kekompakan, oklusivitas, drift, radial. Pada kawasan kota dari OSM perhitungannya bisa lama (ribuan dinding). Centang bila bidang pandang penting untuk studi Anda (mis. jalur evakuasi); tanpa centang ini, ukuran global dan lokal tetap dihitung.',
  '#btnClearFill': 'Hapus semua sel yang sudah diisi.',
  '#btnVisStep': 'Visual Step Depth dari sel terpilih (Ctrl+D depthmapX).',
  '#btnMetStep': 'Metric Step Depth: jarak terpendek (m) melalui graf visibilitas dari sel terpilih.',
  '#btnAngStep': 'Angular Step Depth: total belokan (90° = 1) dari sel terpilih.',
  '#axChoice': 'Hitung Choice (betweenness) — pergerakan "lewat".',
  '#axChoiceMode': 'Seperti depthmapX = angka identik dengan depthmapX. Eksak = dibagi rata ke semua jalur setara.',
  '#axLocal': 'Control dan Controllability.',
  '#axFull': 'Tambahan kolom RA, RRA, Total Depth, RA [Penn].',
  '#btnRunAxial': 'Tools → Axial → Run Graph Analysis.',
  '#btnAxStep': 'Step depth dari garis axial terpilih.',
  '#btnLinkClear': 'Hapus semua link dan unlink.',
  '#segChoiceMode': 'Seperti depthmapX = angka identik dengan depthmapX. Eksak = dibagi rata ke semua jalur setara.',
  '#segWeighted': 'Include weighted measures: kolom tambahan berbobot (bawaan panjang segmen).',
  '#btnSegTopo': 'Topological Step Depth dari segmen terpilih.',
  '#agRate': 'Laju pelepasan agen per langkah (Poisson). Bawaan depthmapX 0,1.',
  '#agSteps': 'Lama simulasi dalam langkah waktu. Bawaan 5000.',
  '#agLife': 'Umur agen dalam langkah. Bawaan 1000.',
  '#agFov': 'Medan pandang agen (bin dari 32). 15 bin ≈ 170°.',
  '#agTurn': 'Rata-rata langkah sebelum memilih arah baru. Bawaan 3.',
  '#agSpeed': 'Kecepatan animasi; "tanpa animasi" paling cepat.',
  '#btnAgents': 'Jalankan simulasi agen; hasil: Gate Counts di peta VGA.',
  '#rangeAuto': 'Rentang warna otomatis = minimum–maksimum atribut.',
  '#invertChk': 'Balik urutan warna.',
  '#scX': 'Sumbu X scatter plot.', '#scY': 'Sumbu Y scatter plot.',
  '#btnColRen': 'Ganti nama kolom yang sedang ditampilkan.',
  '#btnColDel': 'Hapus kolom yang sedang ditampilkan.',
  '#basemapChk': 'Tampilkan peta latar (peta jalan OSM atau citra satelit) di bawah denah.',
  '#basemapSrc': 'Jenis peta latar: peta jalan OSM, satelit, atau satelit + label.',
  '#pathKind': 'Jenis garis sirkulasi yang akan digambar.',
  '#pathCross': 'Garis baru yang memotong jalan lain diberi titik sambung di persilangan.',
  '#basemapOp': 'Kecerahan peta latar.',
  '#scaleSel': 'Ubah satuan koordinat, mis. denah dalam milimeter → meter.',
  '#btnFit': 'Paskan seluruh denah ke layar (Z).',
  '#btnBg': 'Latar peta gelap/terang.',
  '#btnHelp': 'Panduan, kamus ukuran, tutorial UCL, dan SOP UPM (F1).'
};
/* tooltip berbahasa sederhana untuk pemula: [apa gunanya, tips/contoh]. Teks TIPS di atas
   (istilah teknis/padanan depthmapX) tetap tampil di baris kecil di bawahnya. */
const TIPS_SIMPLE = {
  '#btnOpen': ['Membuka gambar denah atau jalan Anda.', 'Pakai file DXF dari AutoCAD (Save As → DXF), atau file proyek yang pernah disimpan.'],
  '#dropZone': ['Tarik file DXF ke kotak ini, atau klik "Buka file".', null],
  '#btnOsm': ['Mengambil peta jalan dan bangunan dari internet (OpenStreetMap).', 'Cocok bila tidak punya gambar CAD: pilih lokasi, atur luas area, klik Sisipkan.'],
  '#osmLat': ['Posisi titik tengah: arah utara–selatan.', 'Angka negatif = di selatan khatulistiwa (hampir seluruh Indonesia).'],
  '#osmLon': ['Posisi titik tengah: arah barat–timur.', 'Untuk Indonesia sekitar 95 sampai 141.'],
  '#osmW': ['Seberapa luas peta yang diambil (panjang sisi kotak, meter).', '300–500 m untuk satu kawasan kecil, 1.000–2.000 m untuk analisis kota.'],
  '#osmWChips': ['Pilihan cepat luas area.', null],
  '#osmFitBtn': ['Menampilkan seluruh kotak oranye di layar.', null],
  '#btnSave': ['Menyimpan semua pekerjaan Anda ke satu file.', 'Buka lagi file .srproj.json lewat "Buka file" untuk melanjutkan.'],
  '#btnExportPng': ['Menyimpan gambar peta yang tampil, untuk laporan atau presentasi.', null],
  '#gridSize': ['Seberapa rapat titik-titik pengamatan di dalam ruang.', 'Angka kecil = lebih teliti tetapi lebih lama. Mulai dari 0,5 m untuk rumah/gedung, 2–5 m untuk ruang kota.'],
  '#btnGrid': ['Membuat jaring titik dengan ukuran di sebelah kiri.', 'Setelah itu klik "Isi ruang", lalu klik di dalam ruangan.'],
  '#vgaGlobal': ['Mengukur seberapa mudah setiap titik terlihat dari SELURUH bangunan.', 'Hasil utamanya Visual Integration: merah = paling mudah terlihat dan dijangkau.'],
  '#vgaLocal': ['Mengukur keadaan di sekitar setiap titik (pandangan dekat).', 'Misalnya: apakah titik itu di sudut tertutup atau di persimpangan.'],
  '#btnRunVGA': ['Mulai menghitung. Hasilnya peta berwarna.', 'Merah = paling mudah terlihat, biru = paling tersembunyi.'],
  '#axTol': ['Jarak toleransi agar garis yang hampir bersentuhan dianggap tersambung.', 'Biarkan 0 bila garis di CAD sudah saling memotong.'],
  '#axRadii': ['Seberapa jauh setiap garis "melihat" jaringan.', 'n = seluruh jaringan; 3 = hanya sampai 3 belokan dari garis itu (lingkungan sekitar).'],
  '#btnLinkTool': ['Menandai dua garis yang berpotongan di gambar tetapi tidak tersambung di kenyataan.', 'Contoh: jalan layang di atas jalan lain, atau terowongan.'],
  '#segSrc': ['Dari mana garis jalan diambil.', 'Garis axial (digambar sendiri) atau garis tengah jalan (dari OpenStreetMap/GIS).'],
  '#segStubOn': ['Membuang ujung garis pendek yang "kebablasan" melewati persimpangan.', 'Ujung seperti ini membuat belokan palsu. Tutorial UCL memakai 40%.'],
  '#segMergeOn': ['Satu jalan lurus yang terpotong-potong dijadikan satu segmen.', 'Penting untuk peta OSM: tanpa ini satu jalan bisa tampil dengan beberapa warna.'],
  '#segMerge': ['Seberapa jauh garis boleh bergeser saat potongan digabung.', '1 m cocok untuk OSM. 0 = hanya potongan yang benar-benar lurus.'],
  '#anCard h3': ['Semua hasil analisis ada di sini. Centang untuk menampilkan, hilangkan centang untuk menyembunyikan.', 'Tombol × menghapus hasil itu saja; gambar denah/OSM tetap ada.'],
  '#segType': ['Cara mengukur jarak antar-jalan.', 'Tulip = menurut besar belokan, cepat (paling umum).'],
  '#segBins': ['Ketelitian pembulatan sudut belokan.', '1024 = hampir sama dengan sudut sebenarnya (bawaan).'],
  '#segRadType': ['Satuan "seberapa jauh" yang dipakai.', 'Metrik = meter berjalan kaki (paling mudah dipahami).'],
  '#segRadii': ['Jarak-jarak yang dihitung, dipisah koma.', '400 m ≈ 5 menit jalan kaki, 800 m ≈ 10 menit; n = seluruh kota.'],
  '#segChoice': ['Menghitung jalan mana yang paling sering DILEWATI orang dalam perjalanan.', 'Hasilnya NACH: merah = jalur utama.'],
  '#btnRunSeg': ['Mulai menghitung analisis segmen.', 'Hasilnya peta jalan berwarna: merah = paling penting.'],
  '#btnSegStep': ['Jarak (dalam belokan) dari jalan yang dipilih ke semua jalan lain.', 'Pilih segmen dulu dengan mengklik di peta.'],
  '#btnSegMet': ['Jarak berjalan kaki (meter) dari jalan yang dipilih ke semua jalan lain.', 'Misalnya jarak dari stasiun atau halte ke setiap jalan.'],
  '#attrSel': ['Hasil mana yang diwarnai di peta.', 'Klik (i) di sebelahnya untuk arti hasil ini.'],
  '#modeSel': ['Cara membagi nilai menjadi kelompok warna.', 'Natural breaks = kelompok mengikuti "celah" alami data.'],
  '#classN': ['Berapa banyak kelompok warna.', null],
  '#schemeSel': ['Pilihan palet warna peta.', 'Biru = nilai rendah, merah = nilai tinggi.'],
  '#btnColAdd': ['Membuat kolom data baru (bisa dari rumus).', null],
  '#btnColEdit': ['Mengisi kolom dengan rumus dari kolom lain.', null],
  '#btnQuery': ['Memilih elemen yang memenuhi syarat, mis. nilai lebih dari 5.', null],
  '#lineW': ['Tebal garis di peta.', null],
  '#vgaRadius': ['Seberapa jauh (dalam "langkah pandangan") setiap titik melihat.', 'n = seluruh bangunan; 3 = hanya ruang di sekitarnya.'],
  '#vgaThru': ['Mencari titik yang paling sering dilewati garis pandang.', 'Biasanya ambang pintu dan tengah ruang. Sama dengan Through vision di depthmapX.'],
  '#vgaMetric': ['Seberapa jauh berjalan (meter) dari sini ke semua tempat lain.', 'Contoh: kios di dekat pintu masuk punya jarak rata-rata kecil.'],
  '#vgaAngular': ['Berapa kali harus berbelok untuk mencapai semua tempat lain.', 'Sedikit belokan = mudah dipahami pengunjung baru.'],
  '#btnVMerge': ['Menyambung lantai bangunan lewat tangga atau lift.', 'Gambar lantai berdampingan, isi ruang tiap lantai, lalu klik tangga di lantai 1 dan lantai 2.'],
  '#btnVMergeClear': ['Menghapus semua sambungan antarlantai.', 'Analisis kembali menganggap setiap lantai terpisah.'],
  '#btnAgentReps': ['Menjalankan simulasi agen berkali-kali untuk melihat apakah hasilnya stabil.', 'Hasil: Gate Counts Mean, SD, CV, dan reliabilitas di laporan.'],
  '#btnAllLine': ['Membuat garis axial otomatis dari sudut-sudut dinding.', 'Klik tombol, lalu klik satu titik di ruang terbuka. Hasil: all-line map dan fewest-line map.'],
  '#alUse': ['Memilih peta garis yang dianalisis.', 'Fewest-line (minimal) = garis paling sedikit; all-line map = semua garis.'],
  '#btnAllLineBack': ['Mengembalikan layer axial yang tadi dinonaktifkan.', 'Pakai bila ingin kembali ke garis axial gambar tangan.'],
  '#jgConvex': ['Membagi ruang menjadi ruang cembung (convex map).', 'Ruang L menjadi 2, ruang U menjadi 3. Garis potong biru putus-putus.'],
  '#vgaIso': ['Juga mengukur bentuk bidang pandang dari setiap titik.', 'Kawasan kota dari OSM: bisa lama, tetapi penting untuk studi bidang pandang, mis. jalur evakuasi. Anda yang memutuskan.'],
  '#btnClearFill': ['Menghapus semua titik yang sudah diisi.', null],
  '#btnVisStep': ['Berapa kali harus "berpindah pandangan" dari titik yang dipilih ke setiap titik lain.', 'Pilih titik dulu dengan mengklik di peta VGA.'],
  '#btnMetStep': ['Jarak berjalan (meter) dari titik yang dipilih ke setiap titik lain.', 'Pilih titik dulu dengan mengklik di peta VGA.'],
  '#btnAngStep': ['Total belokan dari titik yang dipilih ke setiap titik lain.', 'Pilih titik dulu dengan mengklik di peta VGA.'],
  '#axChoice': ['Menghitung garis mana yang paling sering dilewati.', null],
  '#axChoiceMode': ['Cara menghitung bila ada beberapa rute yang sama pendek.', '"Seperti depthmapX" = angkanya sama dengan program depthmapX.'],
  '#segChoiceMode': ['Cara menghitung bila ada beberapa rute yang sama pendek.', '"Seperti depthmapX" = angkanya sama dengan program depthmapX.'],
  '#axLocal': ['Mengukur keadaan di sekitar setiap garis.', null],
  '#axFull': ['Menambah kolom hitungan antara, untuk memeriksa rumus.', null],
  '#btnRunAxial': ['Mulai menghitung peta axial.', 'Hasilnya garis berwarna: merah = paling terhubung.'],
  '#btnAxStep': ['Jumlah belokan dari garis yang dipilih ke semua garis.', 'Pilih garis dulu dengan mengklik di peta Axial.'],
  '#btnLinkClear': ['Menghapus semua tanda link/unlink.', null],
  '#segWeighted': ['Memberi bobot panjang jalan pada hitungan.', 'Jalan panjang dianggap lebih "berat".'],
  '#btnSegTopo': ['Jumlah pergantian garis dari jalan yang dipilih.', 'Pilih segmen dulu dengan mengklik di peta.'],
  '#agRate': ['Berapa banyak orang virtual dilepas setiap langkah.', null],
  '#agSteps': ['Berapa lama simulasi berjalan.', null],
  '#agLife': ['Berapa lama setiap orang virtual berjalan sebelum hilang.', null],
  '#agFov': ['Seberapa lebar pandangan orang virtual.', '15 ≈ 170°, mirip pandangan manusia.'],
  '#agTurn': ['Seberapa sering orang virtual memilih arah baru.', null],
  '#agSpeed': ['Kecepatan animasi di layar; hasil hitungan tidak berubah.', null],
  '#btnAgents': ['Mulai simulasi orang virtual yang berjalan di dalam ruang.', 'Hasilnya: berapa banyak yang melewati setiap titik (Gate Counts).'],
  '#rangeAuto': ['Rentang warna mengikuti nilai terkecil sampai terbesar.', null],
  '#invertChk': ['Membalik urutan warna.', null],
  '#scX': ['Kolom untuk sumbu X grafik di bawah.', null], '#scY': ['Kolom untuk sumbu Y grafik di bawah.', null],
  '#btnColRen': ['Mengganti nama kolom.', null],
  '#btnColDel': ['Menghapus kolom yang sedang tampil.', null],
  '#basemapChk': ['Menampilkan peta latar di bawah gambar.', 'Pilih Peta jalan (OSM) atau Satelit untuk melihat kondisi nyata.'],
  '#basemapSrc': ['Memilih peta latar: peta jalan, satelit, atau satelit dengan nama jalan.', 'Satelit cocok untuk memeriksa gang dan jalan setapak yang belum ada di OSM.'],
  '#basemapOp': ['Terang–redupnya peta latar.', null],
  '#scaleSel': ['Mengubah satuan gambar menjadi meter.', 'Pilih bila denah digambar dalam mm atau cm.'],
  '#btnFit': ['Menampilkan seluruh gambar di layar.', null],
  '#btnBg': ['Latar gelap atau terang.', null],
  '#btnHelp': ['Panduan lengkap, kamus istilah, dan tutorial.', 'Tekan F1 kapan saja.'],
  '#btnClearIso': ['Menghapus isovist dari peta.', null],
  '#btnReport': ['Membuat laporan A4 berisi semua hasil, rumus, dan kesimpulan.', 'Bisa dicetak atau disimpan sebagai PDF.'],
  '[data-tool="select"]': ['Pilih: klik elemen di peta untuk melihat nilainya.', 'Shift+klik menambah pilihan, Shift+seret memilih area.'],
  '[data-tool="pan"]': ['Geser peta.', 'Bisa juga menyeret sambil menahan spasi; roda mouse untuk zoom.'],
  '#toolbar [data-tool="fill"]': ['Isi ruang: klik di dalam ruangan untuk menaruh titik-titik VGA.', 'Titik menyebar ke seluruh ruang yang tidak terhalang dinding.'],
  '#stepVGA [data-tool="fill"]': ['Isi ruang: klik tombol ini, lalu klik di dalam ruangan pada peta.', 'Titik menyebar ke seluruh ruang yang tidak terhalang dinding.'],
  '[data-tool="isovist"]': ['Isovist: klik satu titik untuk melihat semua yang terlihat dari sana.', 'Area oranye = bidang pandang dari titik itu.'],
  '[data-tool="isopath"]': ['Animasi isovist: klik titik-titik jalur, lalu putar animasinya.', 'Melihat bagaimana bidang pandang berubah saat berjalan.'],
  '#toolbar [data-tool="drawWall"]': ['Gambar dinding langsung di layar.', null],
  '#toolbar [data-tool="drawAxial"]': ['Gambar garis axial langsung di layar.', null],
  '#toolbar [data-tool="drawPath"]': ['Gambar garis sirkulasi tambahan: gang, jalan setapak, jalan yang belum ada di OSM.', 'Klik titik demi titik; ujung menempel otomatis ke jalan. Klik ganda untuk selesai.'],
  '#stepPlan [data-tool="drawPath"]': ['Gambar garis sirkulasi tambahan di atas peta.', 'Paling mudah dengan peta latar Satelit. Garisnya ikut analisis axial dan segmen.'],
  '#mapTabs [data-map="plan"]': ['Gambar asli (denah).', null],
  '#mapTabs [data-map="vga"]': ['Hasil VGA: peta warna titik-titik.', null],
  '#mapTabs [data-map="axial"]': ['Hasil analisis axial.', null],
  '#mapTabs [data-map="seg"]': ['Hasil analisis segmen.', null],
  '#iaMake': ['Mulai membuat jalur jelajah di peta.', 'Klik titik awal, lalu titik-titik jelajah; klik ganda atau Enter = titik akhir.'],
  '#iaFix': ['Perbaiki jalur otomatis: ruas yang menembus dinding dibelokkan lewat pintu, titik di dalam dinding/kolom dipindah ke ruang.', 'Butuh isian grid VGA. Bisa dibatalkan dengan ↶ Urungkan.'],
  '#iaUndoEdit': ['Batalkan perubahan jalur terakhir (geser, sisip, hapus, perbaiki).', null],
  '#nxIso': ['Lihat semua yang terlihat dari satu titik.', 'Coba klik di pintu masuk, lalu di sel berwarna merah: bandingkan luasnya.'],
  '#nxPath': ['Gambar rute orang berjalan, lalu putar animasi bidang pandangnya.', 'Klik titik awal, titik-titik jelajah, lalu klik ganda di titik akhir.'],
  '#nxJg': ['Bagi denah menjadi ruang-ruang, lalu hitung kedalaman setiap ruang.', 'Setelah itu pilih ruang nomor 1 (mis. ruang masuk).'],
  '#jgDoor': ['Bukaan yang lebih sempit dari angka ini dianggap pintu (batas antarruang).', 'Pintu biasa ± 0,9–1,2 m. Harus lebih kecil dari lebar koridor tersempit.'],
  '#jgDetect': ['Aplikasi membagi isian grid menjadi ruang-ruang dan memberi nomor di peta.', 'Periksa hasilnya: bila dua ruang seharusnya satu, pakai "Gabungkan dua ruang".'],
  '#jgMerge': ['Gabungkan dua ruang yang seharusnya satu ruang.', 'Klik tombol, lalu klik ruang pertama dan ruang kedua di peta.'],
  '#jgUnmerge': ['Kembalikan pembagian ruang otomatis (tanpa gabungan manual).', null],
  '#jgPickRoot': ['Tentukan ruang nomor 1: titik awal menghitung kedalaman.', 'Biasanya ruang masuk. Klik tombol, lalu klik ruangnya di peta.'],
  '#jgRootSel': ['Atau pilih ruang nomor 1 dari daftar.', null],
  '#jgOpen': ['Buka gambar J-graph, tabel ukuran setiap ruang, dan kesimpulannya.', 'Bisa diunduh sebagai PNG, SVG, dan CSV.'],
  '#jgCsv': ['Unduh tabel ruang dan hubungan antarruang (CSV) untuk diperiksa di Excel.', null],
  '#iaDone': ['Jadikan titik terakhir sebagai titik akhir jalur.', null],
  '#iaPlay': ['Memutar animasi isovist sepanjang jalur.', 'Klik lagi untuk jeda.'],
  '#iaRewind': ['Kembali ke titik awal jalur.', null],
  '#iaSpeed': ['Kecepatan berjalan dalam animasi.', 'Makin cepat = makin sedikit bingkai.'],
  '#iaScrub': ['Geser untuk melihat bingkai mana pun di sepanjang jalur.', null],
  '#iaGif': ['Menyimpan animasi sebagai file GIF untuk presentasi.', null],
  '#iaCsv': ['Mengunduh ukuran isovist setiap bingkai (CSV) untuk diperiksa.', null],
  '#iaClear': ['Menghapus jalur animasi.', null]
};
const Tip = { el: null, t: null, cur: null };
function tipShow(target) {
  const s = target.dataset.tipS, x = target.dataset.tipX, t = target.dataset.tip;
  if (!s && !t) return;
  const el = Tip.el;
  I18N.raw = true;
  try {
    el.innerHTML = (s ? `<b>${escapeHtml(tr(s))}</b>` : '') + (x ? `<div class="tipx">${escapeHtml(tr(x))}</div>` : '') +
      (t ? `<div class="${s ? 'tiptech' : ''}">${s ? '⚙ ' : ''}${escapeHtml(tr(t))}</div>` : '');
  } finally { I18N.raw = false; }
  el.hidden = false; Tip.cur = target;
  const r = target.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 16);
  el.style.maxWidth = w + 'px';
  const h = el.offsetHeight, ew = el.offsetWidth;
  let px = Math.min(Math.max(8, r.left + r.width / 2 - ew / 2), window.innerWidth - ew - 8);
  let py = r.bottom + 8; if (py + h > window.innerHeight - 8) py = Math.max(8, r.top - h - 8);
  el.style.left = px + 'px'; el.style.top = py + 'px';
}
function tipHide() { clearTimeout(Tip.t); if (Tip.el) Tip.el.hidden = true; Tip.cur = null; }
function tipInit() {
  Tip.el = document.createElement('div'); Tip.el.className = 'tipbox'; Tip.el.hidden = true; Tip.el.setAttribute('role', 'tooltip'); document.body.appendChild(Tip.el);
  for (const [sel, t] of Object.entries(TIPS)) for (const e of document.querySelectorAll(sel)) { e.dataset.tip = t; e.removeAttribute('title'); }
  for (const [sel, [s, x]] of Object.entries(TIPS_SIMPLE)) for (const e of document.querySelectorAll(sel)) { e.dataset.tipS = s; if (x) e.dataset.tipX = x; if (!e.dataset.tip) e.dataset.tip = ''; e.removeAttribute('title'); }
  const pick = n => n.closest && n.closest('[data-tip],[data-tip-s]');
  document.addEventListener('mouseover', e => {
    const t = pick(e.target);
    if (t === Tip.cur) return;
    clearTimeout(Tip.t);
    if (!t) { tipHide(); return; }
    Tip.t = setTimeout(() => tipShow(t), 450);
  });
  /* fokus dari papan ketik (Tab) menampilkan tooltip; klik mouse tidak, agar tooltip tidak tertinggal setelah tombol diklik */
  document.addEventListener('focusin', e => { const t = pick(e.target); let kb = true; try { kb = e.target.matches(':focus-visible'); } catch (er) { kb = true; } if (t && kb) tipShow(t); });
  document.addEventListener('focusout', tipHide);
  document.addEventListener('scroll', tipHide, true);
  document.addEventListener('pointerdown', tipHide);
  let lp = null;
  document.addEventListener('touchstart', e => { const t = pick(e.target); if (!t) return; lp = setTimeout(() => tipShow(t), 550); }, { passive: true });
  document.addEventListener('touchend', () => { clearTimeout(lp); setTimeout(tipHide, 2500); }, { passive: true });
}

/* ---------- penolong pemeriksaan tahap ---------- */
const hasCol = (M, re) => !!(M && M.attrNames && M.attrNames.some(n => re.test(n)));
const filledCount = (M, name) => { const a = M && M.attrs.get(name); if (!a) return 0; let c = 0; for (const v of a) if (isFinite(v)) c++; return c; };
function upmYCol() {
  const M = S.seg; if (!M) return null;
  const g = M.attrs.get(GATE_COL);
  const cands = M.attrNames.filter(n => n !== GATE_COL && !/^(T\d+ |NAIN|NACH|Angular|Topological|Metric |Connectivity|Axial Line Ref|Segment Length|Prediksi|Residual)/.test(n) && /hourly|per_?jam|pedmov|_\d+min|count|hitung|gerak/i.test(n));
  const hourly = cands.find(n => /hourly|per_?jam|pedmov/i.test(n));
  return (hourly || cands[0]) || null;
}
const UPM = { flags: {} };
function upmPresetSOP() {
  openStep('stepSeg');
  $('#segType').value = 'tulip'; $('#segType').dispatchEvent(new Event('change'));
  $('#segBins').value = '1024';
  $('#segRadType').value = 'metric'; $('#segRadType').dispatchEvent(new Event('change'));
  $('#segRadii').value = '400,800,1200,2000,5000,10000,n';
  $('#segChoice').checked = true; $('#segChoiceMode').value = 'official';
  if ($('#segSrc').value === 'axial' && !$('#segStubOn').checked) { $('#segStubOn').checked = true; $('#segStubOn').dispatchEvent(new Event('change')); $('#segStub').value = '40'; }
  toast('Pengaturan SOP UCL diterapkan: Tulip 1024, Include choice, radius metrik 400,800,1200,2000,5000,10000,n' + ($('#segSrc').value === 'axial' ? ', hapus stub 40%' : '') + '. Klik "Jalankan analisis segmen".', 'ok', 8000);
}
async function upmSetValueSel() {
  const M = activeModel();
  if (!M || S.active === 'plan' || !S.sel.size) { toast('Pilih dulu segmen-segmennya (klik, Shift+klik, atau Shift+seret area) di peta Segmen.', 'warn', 7000); setTool('select'); return; }
  const v = await ask('Isi nilai untuk elemen terpilih', `<div class="row"><label>Kolom</label><input type="text" id="svCol" list="svList" value="Frontages" style="flex:1"><datalist id="svList">${M.attrNames.map(n => `<option value="${escapeHtml(n)}">`).join('')}</datalist></div>
    <div class="row"><label>Nilai</label><input type="text" id="svVal" value="1" inputmode="decimal" style="width:80px"></div>
    <p class="tip small">${S.sel.size} elemen terpilih. Contoh SOP: variabel dummy <code>Frontages</code> — pilih segmen bermuka bangunan aktif, isi 1; segmen lain biarkan kosong lalu isi 0 lewat kueri/rumus.</p>`,
    [{ label: 'Batal', value: null }, { label: 'Isi', value: 1, kind: 'primary' }]);
  if (!v) return;
  const nm = $('#svCol').value.trim(), val = parseNumID($('#svVal').value);
  if (!nm || !isFinite(val)) { toast('Nama kolom dan nilai harus diisi (angka).', 'err'); return; }
  const a = M.attrs.has(nm) ? Float64Array.from(M.attrs.get(nm)) : new Float64Array(modelCount(M)).fill(NaN);
  for (const i of S.sel) a[i] = val;
  setAttr(M, nm, a); S.disp[S.active].attr = nm; refreshAll();
  toast(`Kolom "${nm}" = ${val} untuk ${S.sel.size} elemen.`, 'ok');
}
function upmSelectObserved() {
  const y = upmYCol(), M = S.seg;
  if (!M || !y) { toast('Belum ada kolom data pergerakan (tahap 5).', 'warn'); return; }
  if (S.active !== 'seg') setActive('seg');
  S.sel.clear(); const a = M.attrs.get(y); for (let i = 0; i < a.length; i++) if (isFinite(a[i]) && a[i] > 0) S.sel.add(i);
  refreshSelection(); requestDraw();
  toast(`${S.sel.size} segmen dengan ${y} > 0 dipilih (seperti kueri MapInfo pedmov > 0).`, 'ok');
}
function upmExportTable() {
  const y = upmYCol(), M = S.seg;
  if (!M || !y) { toast('Belum ada kolom data pergerakan (tahap 5).', 'warn'); return; }
  if (S.active !== 'seg') setActive('seg');
  const a = M.attrs.get(y), rows = []; for (let i = 0; i < a.length; i++) if (isFinite(a[i])) rows.push(i);
  UPM.flags.exported = true;
  exportCSV({ rows, suffix: '_pedmov', plain: true });
}
function upmThematic(attr) {
  const M = S.seg; if (!M) return;
  if (S.active !== 'seg') setActive('seg');
  const d = S.disp.seg;
  d.attr = attr || d.attr; d.mode = 'jenks'; d.classes = 8; d.scheme = 'spectral'; d.invert = false; d.auto = true; d.lw = 3;
  const y = upmYCol(); d.labels = attr === y; d.hideNaN = attr === y;
  UPM.flags.thematic = true;
  refreshAll();
  toast(`Peta tematik SOP: ${attr} · Natural breaks 8 kelas · biru → merah · tebal 3${d.labels ? ' · label nilai' : ''}.`, 'ok', 6000);
}
function upmCompare(left, right) {
  const M = S.seg; if (!M || !left || !right || !M.attrs.has(left) || !M.attrs.has(right)) { toast('Kolom yang dibandingkan belum ada.', 'warn'); return; }
  upmThematic(left);
  S.disp.seg.labels = false; S.disp.seg.hideNaN = left === upmYCol();
  S.compare.on = true; S.compare.attr2 = right;
  refreshAll(); requestDraw();
  toast(`Berdampingan: kiri ${left}, kanan ${right}. Matikan lewat centang "Bandingkan" di panel Tampilan.`, 'ok', 7000);
}
function upmPredCol() { const M = S.seg; return M ? M.attrNames.find(n => /^Prediksi /.test(n) && !/ln\(|log10\(|sqrt\(/.test(n)) || M.attrNames.find(n => /^Prediksi /.test(n)) : null; }

/* ---------- contoh latihan ---------- */
function upmSampleLines() {
  let g = 20240607; const r = () => (g = (g * 1103515245 + 12345) % 2147483648) / 2147483648;
  const L = [];
  for (let k = 0; k < 16; k++) { const y = 60 + k * 60 + (r() - .5) * 30, t = (r() - .5) * .18; const x0 = 0 + r() * 90, x1 = 930 + r() * 90; L.push(x0, y + t * x0, x1, y + t * x1); }
  for (let k = 0; k < 16; k++) { const x = 60 + k * 62 + (r() - .5) * 30, t = (r() - .5) * .18; const y0 = 0 + r() * 120, y1 = 900 + r() * 120; L.push(x + t * y0, y0, x + t * y1, y1); }
  for (let k = 0; k < 6; k++) { const a = r() * Math.PI, cx = 250 + r() * 500, cy = 250 + r() * 500, rr = 200 + r() * 260; L.push(cx - Math.cos(a) * rr, cy - Math.sin(a) * rr, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  return L.map(v => Math.round(v * 100) / 100);
}
async function upmSample() {
  if (S.busy) return;
  if (S.layers.length) {
    const v = await ask('Contoh latihan UPM', 'Denah sekarang akan diganti dengan jaringan jalan latihan (±1 × 1 km). Simpan proyek dulu bila masih diperlukan.', [{ label: 'Batal', value: null }, { label: 'Buat contoh', value: 1, kind: 'primary' }]);
    if (!v) return;
  }
  resetAll();
  addLayer('AXIAL_LATIHAN', upmSampleLines(), 'axial');
  // "stasiun" fiktif: tanda silang di dekat pusat timur
  const sx = 640, sy = 520;
  addLayer('STASIUN_LATIHAN', [sx - 12, sy - 12, sx + 12, sy + 12, sx - 12, sy + 12, sx + 12, sy - 12], 'ignore');
  S.units = 'meter'; S.fileName = 'Latihan UPM'; S.practice = { station: [sx, sy] };
  $('#segSrc').value = 'axial'; $('#segSrc').dispatchEvent(new Event('change'));
  zoomFit(); refreshAll(); openStep('stepUpm');
  toast('Contoh latihan dibuat: jaringan axial ±1 km dan satu stasiun (tanda silang). Ikuti tahap 1–10; pada tahap 5 tersedia tombol "Isi data pengamatan tiruan".', 'ok', 10000);
  upmRender();
}
function upmPracticeData() {
  const M = S.seg;
  if (!S.practice || !M) { toast('Hanya untuk contoh latihan setelah peta segmen dibuat.', 'warn'); return; }
  const gates = gateList(M);
  if (gates.length < 12) { toast(`Pasang minimal 12 gate dulu (sekarang ${gates.length}). Untuk model yang baik, sebar gate di jalan ramai dan sepi.`, 'warn', 8000); setTool('gate'); return; }
  const ch = M.attrs.get('NACH R800 metric') || M.attrs.get('NACH') || M.attrs.get('T1024 Choice R800 metric');
  if (!ch) { toast('Jalankan dulu analisis segmen tahap 2 (radius berisi 800).', 'warn', 7000); return; }
  let g = 99; const r = () => (g = (g * 16807) % 2147483647) / 2147483647;
  const nrm = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const L = M.segs, [sx, sy] = S.practice.station, pt = M.attrs.get('PT_metric_step_depth');
  const c5 = new Float64Array(M.N).fill(NaN), fr = new Float64Array(M.N);
  // muka bangunan aktif disurvei di seluruh area studi (semua segmen), pejalan kaki hanya di gate
  for (let i = 0; i < M.N; i++) fr[i] = r() < 0.25 + 0.5 * Math.min(1, (isFinite(ch[i]) ? ch[i] : 0) / 1.4) ? 1 : 0;
  for (const i of gates) {
    const dx = (L[4 * i] + L[4 * i + 2]) / 2 - sx, dy = (L[4 * i + 1] + L[4 * i + 3]) / 2 - sy;
    /* jarak jalan dari stasiun (tahap 3) bila sudah dihitung, selain itu jarak lurus */
    const dist = pt && isFinite(pt[i]) ? pt[i] : Math.hypot(dx, dy);
    /* skala realistis: jalan sepi ±40 orang/jam, jalan utama dekat stasiun ±3000 orang/jam */
    let lnHour = 9.8 + 3.0 * (isFinite(ch[i]) ? ch[i] : 0) - 1.2 * Math.log(dist + 1) + 0.4 * fr[i] + nrm() * 0.2;
    if (lnHour > 7.6) lnHour = 7.6 + 0.3 * (lnHour - 7.6);   /* jalan tersibuk tidak tumbuh tanpa batas */
    c5[i] = Math.max(0, Math.round(Math.exp(lnHour) / 12));
  }
  setAttr(M, 'Latihan_Dewasa_0910_5min', c5);
  setAttr(M, 'Frontages', fr);
  S.disp.seg.attr = 'Latihan_Dewasa_0910_5min'; refreshAll();
  toast(`Data tiruan diisi: Latihan_Dewasa_0910_5min untuk ${gates.length} gate, dan Frontages (0/1) untuk semua segmen di area studi. Lanjutkan: "Hitungan → per jam" di tabel data.`, 'ok', 9000);
}

/* ---------- 10 tahap UPM ---------- */
const UPM_STAGES = [
  { id: 1, title: 'Buat peta segmen', ref: 'Create segment map',
    goal: 'Peta segmen dari peta axial (atau garis tengah jalan OSM) sebagai unit analisis.',
    sop: ['Buka peta axial DXF (atau Sisipkan peta OSM), peran layer = Axial / As jalan.', 'Unlink garis yang berpotongan tanpa tersambung (jalan layang/terowongan).', 'Panel 4 Segmen: Sumber garis axial + hapus stub 40% (atau As jalan untuk OSM).', 'Jalankan analisis segmen sekali untuk membentuk peta segmen.'],
    actions: [['Buka file', () => openFileDialog()], ['Sisipkan peta OSM', () => osmOpen()], ['Link/Unlink', () => setTool('link')], ['Buka panel Segmen', () => { openStep('stepSeg'); $('#stepSeg').scrollIntoView({ block: 'start', behavior: 'smooth' }); }]],
    done: () => !!S.seg },
  { id: 2, title: 'Ukuran daya tarik tata ruang', ref: 'Process spatial layout attraction measures',
    goal: 'Angular choice & integration (tulip) multi-radius, lalu normalised choice (NACH).',
    sop: ['Tulip Analysis, bins 1024, Include choice.', 'Radius metrik 400,800,1200,2000,5000,10000,n.', 'NACH = log(Choice+1)/log(Total Depth+3) — dibuat otomatis; bisa juga lewat Atribut → Tambah kolom (NAChRN).', 'Simpan proyek.'],
    actions: [['Terapkan pengaturan SOP', upmPresetSOP], ['Jalankan analisis segmen', () => runSeg()], ['Tambah kolom (rumus)', () => attrAdd()]],
    done: () => hasCol(S.seg, /^T\d+ Choice R\d+ metric$/) && hasCol(S.seg, /^NACH( R\d+ metric)?$/) },
  { id: 3, title: 'Ukuran daya tarik transportasi & guna lahan', ref: 'Process transport/land use attraction measures',
    goal: 'Jarak jalan (Metric Step Depth) dari stasiun/halte atau penarik guna lahan ke semua segmen.',
    sop: ['Pilih segmen pintu keluar stasiun/halte (klik, impor titik, atau ambil dari OSM).', 'Hitung Metric Step Depth dari pilihan.', 'Beri nama jelas, mis. PT_metric_step_depth.', 'Ulangi untuk penarik lain (pusat belanja, sekolah, …).'],
    actions: [['Ambil stasiun/halte OSM', osmStopsSelect], ['Impor titik (CSV/GeoJSON)', () => { if (!S.seg) { toast('Buat peta segmen dulu.', 'warn'); return; } $('#pointsFile').value = ''; $('#pointsFile').click(); }], ['Pilih segmen manual', () => { if (S.seg) setActive('seg'); setTool('select'); toast('Klik segmen pintu keluar stasiun; Shift+klik untuk menambah.', 'ok', 6000); }], ['Jarak jalan dari pilihan…', catchmentFromSelection]],
    done: () => hasCol(S.seg, /step_?depth|Metric Step Depth/i) },
  { id: 4, title: 'Pengumpulan data', ref: 'Data collection',
    goal: 'Tentukan area studi, lokasi gate, periode & durasi hitung; catat variabel bentuk kota.',
    sop: ['Area studi ±2000 m dari tapak; gate di sebagian besar jalan 1200–2000 m dari tapak.', 'Pasang gate pada segmen (GateID ↔ segmen).', 'Periode mis. 07.00–20.00; hitung 5 atau 10 menit per jam.', 'Garis khayal melintang jalan; dua arah dicatat terpisah, pejalan kaki & pesepeda.', 'Variabel bentuk kota: kategori guna lahan, kualitas muka bangunan, jenis pintu masuk.'],
    actions: [['Pasang gate', () => setTool('gate')], ['Cetak lembar pengamatan', gateSheets], ['Unduh templat CSV gate', gateTemplateCSV]],
    done: () => filledCount(S.seg, GATE_COL) >= 1 },
  { id: 5, title: 'Entri data', ref: 'Data entry',
    goal: 'Masukkan data bentuk kota (mis. Frontages 0/1) dan hitungan pergerakan per gate, lalu ubah ke per jam.',
    sop: ['Satu kolom per variabel bentuk kota, mis. Frontages: 0 = pasif, 1 = aktif.', 'Satu kolom hitungan per jam pengamatan: Proyek_Kategori_Waktu_5min.', 'Kolom per jam: Proyek_Kategori_Waktu_hourly = hitungan × 60/durasi (5 menit × 12; 10 menit × 6).', 'Ketik langsung, tempel dari Excel, atau impor CSV (kunci Gate_ID).'],
    actions: [['Buka tabel data', tableOpen], ['Impor CSV…', tableImportDialog], ['Isi nilai untuk terpilih…', upmSetValueSel], ['Isi data pengamatan tiruan (latihan)', upmPracticeData, () => !!S.practice]],
    done: () => { const y = upmYCol(); return !!y && filledCount(S.seg, y) >= 3; } },
  { id: 6, title: 'Tabel bentuk & kinerja kota', ref: 'Create urban form and urban performance tables',
    goal: 'Tabel pedmov: segmen ber-gate dengan data pergerakan + semua ukuran bentuk kota.',
    sop: ['Pilih segmen dengan pergerakan > 0 (kueri pedmov > 0).', 'Ekspor tabelnya (CSV) bila ingin diolah di software lain — di SintaksRuang model bisa langsung dibuat.'],
    actions: [['Pilih gate berdata (kueri)', upmSelectObserved], ['Ekspor tabel pedmov (CSV)', upmExportTable]],
    done: () => !!UPM.flags.exported || (!!upmYCol() && S.active === 'seg' && S.sel.size > 0) },
  { id: 7, title: 'Visualisasi bentuk & kinerja kota', ref: 'Visualise urban form and urban performance tables',
    goal: 'Peta tematik pergerakan dan NACH (natural breaks 8 kelas, biru → merah), berdampingan.',
    sop: ['Peta pergerakan: Natural breaks, 8 kelas, biru → merah, tebal 3, label nilai.', 'Peta segmen: NACH dengan gaya yang sama.', 'Letakkan berdampingan, bandingkan dan kaitkan.'],
    actions: [['Peta tematik pergerakan', () => upmThematic(upmYCol())], ['Peta tematik NACH', () => upmThematic((S.seg && (S.seg.attrNames.find(n => /^NACH R800/.test(n)) || S.seg.attrNames.find(n => /^NACH/.test(n)))) || null)], ['Berdampingan: pergerakan | NACH', () => upmCompare(upmYCol(), S.seg && (S.seg.attrNames.find(n => /^NACH R800/.test(n)) || S.seg.attrNames.find(n => /^NACH/.test(n))))]],
    done: () => !!UPM.flags.thematic || (S.compare.on && S.active === 'seg') },
  { id: 8, title: 'Konstruksi model', ref: 'Urban performance model construction',
    goal: 'Regresi sederhana (Fit Y by X) lalu berganda (Fit Model) — pengganti JMP.',
    sop: ['Y = pergerakan per jam, transformasi ln(Y+2).', 'Fit Y by X dengan NACH: apakah hubungannya positif dan linear?', 'Fit Model: tambah ukuran tata ruang, transportasi, guna lahan, desain.', 'Hapus X tidak signifikan (|t| ≤ 2 atau p ≥ 0,01); model sesederhana mungkin.', 'R² < 0,5 = daya jelaskan terlalu rendah.'],
    actions: [['Buka jendela model', () => { if (S.seg) setActive('seg'); modelOpen(); }]],
    done: () => !!MD.last },
  { id: 9, title: 'Estimasi model', ref: 'Urban performance model estimation',
    goal: 'Simpan rumus prediksi, terapkan pada kondisi eksisting dan desain usulan.',
    sop: ['Simpan kolom prediksi (Save Prediction Formula) dan simpan model.', 'Rumus contoh: ln(pedmov+2) = b0 + b1·ln(NACH+1) + b2·…', 'Desain usulan: ubah garis, hitung ulang ukuran yang SAMA dengan nama kolom yang SAMA (tahap 2–3).', 'Terapkan model tersimpan ke peta usulan.'],
    actions: [['Buka jendela model', () => { if (S.seg) setActive('seg'); modelOpen(); }], ['Simpan kolom prediksi', () => { if (!MD.last) { toast('Jalankan model dulu (tahap 8).', 'warn'); return; } modelSaveColumns(MD.last); }]],
    done: () => hasCol(S.seg, /^Prediksi /) },
  { id: 10, title: 'Visualisasi model', ref: 'Urban performance model visualisation',
    goal: 'Peta observasi vs prediksi (eksisting) dan prediksi usulan, berdampingan.',
    sop: ['Peta tematik observasi: natural breaks 8 kelas, biru → merah.', 'Peta tematik prediksi dengan gaya sama.', 'Bandingkan berdampingan; ekspor PNG untuk laporan.'],
    actions: [['Berdampingan: observasi | prediksi', () => upmCompare(upmYCol(), upmPredCol())], ['Ekspor PNG', () => exportPNG()]],
    done: () => S.compare.on && /^Prediksi /.test(S.compare.attr2 || '') }
];
function upmRender() {
  const el = $('#upmList'); if (!el) return;
  let firstOpen = -1;
  el.innerHTML = UPM_STAGES.map((st, k) => {
    let ok = false; try { ok = !!st.done(); } catch (e) { ok = false; }
    if (!ok && firstOpen < 0) firstOpen = k;
    const acts = st.actions.filter(a => !a[2] || a[2]()).map((a, j) => `<button class="btn sm" data-upm="${k}:${st.actions.indexOf(a)}">${escapeHtml(a[0])}</button>`).join('');
    return `<li class="upmst${ok ? ' done' : ''}${k === firstOpen ? ' next' : ''}"><details${k === firstOpen ? ' open' : ''}><summary><span class="upmck">${ok ? '✔' : st.id}</span>${escapeHtml(st.title)}<button type="button" class="ib" data-info="upm${st.id}" aria-label="Penjelasan">i</button><small>${escapeHtml(st.ref)}</small></summary>
      <p class="small">${escapeHtml(st.goal)}</p><ol class="sop">${st.sop.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ol>
      <div class="btnrow">${acts}<button class="btn sm ghost" data-upmtour="${k}">Pandu</button></div></details></li>`;
  }).join('');
  /* pasang lagi sorotan oranye pada tombol yang baru digambar */
  try { COACH.sig = ''; coachApply(); } catch (e) { /* sistem sorotan belum siap saat awal */ }
}
function upmInit() {
  $('#upmList').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.upm) { const [k, j] = b.dataset.upm.split(':').map(Number); Promise.resolve(UPM_STAGES[k].actions[j][1]()).catch(err => handleError(err, UPM_STAGES[k].title)).finally(() => setTimeout(upmRender, 300)); }
    if (b.dataset.upmtour) tourStart('upm', +b.dataset.upmtour);
  });
  $('#upmTour').onclick = () => tourStart('upm', Math.max(0, UPM_STAGES.findIndex(s => { try { return !s.done(); } catch (e) { return true; } })));
  $('#upmSample').onclick = upmSample;
  upmRender();
  setInterval(() => { if ($('#stepUpm').open && !S.busy) { const sig = UPM_STAGES.map(s => { try { return s.done() ? 1 : 0; } catch (e) { return 0; } }).join(''); if (sig !== UPM.sig) { UPM.sig = sig; upmRender(); } } }, 1200);
}

/* ---------- tur (pemandu) ---------- */
const TOURS = {
  urban: { title: 'Tutorial UCL: analisis spasial kota', steps: [
    { t: 'Buka peta axial', x: 'Klik <b>Buka file</b> lalu pilih DXF garis axial (tutorial: peta Barnsbury). Tanpa file? Pakai <em>File → Buka contoh → Jaringan jalan kota</em>.', el: '#btnOpen', done: () => S.layers.length > 0 },
    { t: 'Peran layer = Axial', x: 'Setara <em>Convert Drawing Map → Axial Map</em>: atur peran layer garis menjadi <b>Axial / As jalan</b>.', el: '#layerList', before: () => openStep('stepPlan'), done: () => segsByRole('axial').length > 0 },
    { t: 'Unlink (bila perlu)', x: 'Jalan layang/terowongan yang berpotongan di gambar tetapi tidak tersambung: klik <b>✂ Pilih 2 garis</b>, lalu klik kedua garis. Lewati bila tidak ada.', el: '#btnLinkTool', before: () => openStep('stepAxial') },
    { t: 'Peta segmen, stub 40%', x: 'Sumber <b>Garis axial</b>, centang <b>Hapus stub &lt; 40%</b>.', el: '#segStubOn', before: () => openStep('stepSeg'), done: () => $('#segStubOn').checked },
    { t: 'Tulip + choice', x: 'Jenis analisis <b>Tulip</b>, bins 1024, centang <b>Hitung Choice</b>.', el: '#segType', before: () => openStep('stepSeg'), done: () => $('#segType').value === 'tulip' && $('#segChoice').checked },
    { t: 'Radius metrik', x: 'Ketik <code>400,800,1200,2000,5000,10000,n</code>.', el: '#segRadii', before: () => openStep('stepSeg'), done: () => /400.*800.*1200/.test($('#segRadii').value) },
    { t: 'Jalankan', x: 'Klik <b>Jalankan analisis segmen</b>.', el: '#btnRunSeg', done: () => hasCol(S.seg, /^T\d+ Choice R400 metric$/) },
    { t: 'Normalised choice', x: 'Langkah 11–12: <b>＋ Kolom</b>, nama <code>NAChRN</code>, rumus <code>log(value("T1024 Choice")+1)/log(value("T1024 Total Depth")+3)</code>. Kolom NACH juga sudah dibuat otomatis.', el: '#btnColAdd', done: () => hasCol(S.seg, /^NACh/i) && S.seg.attrNames.some(n => /^NAChRN$/i.test(n)) },
    { t: 'Selesai', x: 'Pilih atribut di panel kanan (mis. NACH R800 metric) dan ekspor PNG/CSV untuk laporan.', el: '#attrSel' }
  ] },
  building: { title: 'Tutorial UCL: analisis spasial bangunan (VGA)', steps: [
    { t: 'Buka denah', x: 'Klik <b>Buka file</b> → DXF denah. Tanpa file? <em>File → Buka contoh → Denah galeri</em>.', el: '#btnOpen', done: () => S.layers.length > 0 },
    { t: 'Peran layer', x: 'Dinding = <b>Dinding</b>, perabot/teks/arsiran = <b>Abaikan</b>. Bila denah dalam mm: Skala koordinat → mm → meter.', el: '#layerList', before: () => openStep('stepPlan') },
    { t: 'Set grid', x: 'Isi ukuran sel (mis. 0,5 m) lalu <b>Terapkan</b>. Coba beberapa ukuran.', el: '#gridSize', before: () => openStep('stepVGA'), done: () => !!S.vga },
    { t: 'Isi ruang', x: 'Pilih alat <b>Isi ruang</b> (F) lalu klik di setiap ruang yang dianalisis.', el: '[data-tool="fill"]', done: () => typeof countFilled === 'function' && countFilled() > 0 },
    { t: 'Ukuran global', x: 'Centang <b>Global</b> (radius n).', el: '#vgaGlobal', before: () => openStep('stepVGA'), done: () => $('#vgaGlobal').checked },
    { t: 'Jalankan VGA', x: 'Klik <b>Jalankan VGA</b>. Graf visibilitas dibuat otomatis.', el: '#btnRunVGA', done: () => hasCol(S.vga, /^Visual Integration \[HH\]/) },
    { t: 'Selesai', x: 'Peta VGA berwarna integrasi visual tampil. Pilih atribut lain di panel kanan.', el: '#attrSel' }
  ] },
  upm: { title: 'Model kinerja urban (UPM)', steps: [] }
};
// tur UPM dibentuk dari 10 tahap
TOURS.upm.steps = UPM_STAGES.map(st => ({ t: `Tahap ${st.id}: ${st.title}`, x: `<p>${escapeHtml(st.goal)}</p><ol>${st.sop.map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ol><p class="small muted">Tombol tindakan ada di kartu tahap yang disorot.</p>`,
  el: () => { const li = $$('#upmList > li')[st.id - 1]; return li; }, before: () => { openStep('stepUpm'); upmRender(); const li = $$('#upmList > li')[st.id - 1]; if (li) { li.querySelector('details').open = true; li.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, done: st.done }));
const TR = { tour: null, i: 0, timer: null };
function tourStart(id, at) {
  const T = TOURS[id]; if (!T) return;
  TR.tour = T; TR.id = id; TR.i = at || 0;
  $('#tourCard').hidden = false; $('#tourRing').hidden = false;
  tourShow();
  clearInterval(TR.timer);
  TR.timer = setInterval(tourTick, 500);
}
function tourEnd() { clearInterval(TR.timer); TR.tour = null; $('#tourCard').hidden = true; $('#tourRing').hidden = true; }
function tourTarget(st) { const e = typeof st.el === 'function' ? st.el() : document.querySelector(st.el); return e && e.offsetParent !== null ? e : null; }
function tourShow() {
  const T = TR.tour, st = T.steps[TR.i];
  try { if (st.before) st.before(); } catch (e) { /* abaikan */ }
  $('#tourTitle').textContent = st.t;
  $('#tourText').innerHTML = st.x;
  $('#tourStep').textContent = `${tr(T.title)} · ${TR.i + 1}/${T.steps.length}`;
  $('#tourPrev').disabled = TR.i === 0;
  $('#tourNext').textContent = TR.i === T.steps.length - 1 ? 'Selesai' : 'Berikutnya ›';
  $('#tourDone').hidden = true; TR.doneShown = false;
  setTimeout(tourPlace, 260);
}
function tourPlace() {
  if (!TR.tour) return;
  const st = TR.tour.steps[TR.i], el = tourTarget(st), card = $('#tourCard'), ring = $('#tourRing');
  if (el) {
    let r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) { el.scrollIntoView({ block: 'center' }); r = el.getBoundingClientRect(); }
    Object.assign(ring.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' }); ring.hidden = false;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let x = r.right + 14, y = r.top;
    if (x + cw > window.innerWidth - 8) x = Math.max(8, r.left - cw - 14);
    if (x < 8 || (r.left - cw - 14 < 8 && r.right + 14 + cw > window.innerWidth)) { x = Math.min(Math.max(8, r.left), window.innerWidth - cw - 8); y = r.bottom + 12; }
    if (y + ch > window.innerHeight - 8) y = window.innerHeight - ch - 8;
    x = Math.min(Math.max(8, x), Math.max(8, window.innerWidth - cw - 8)); y = Math.max(8, y);
    card.style.left = x + 'px'; card.style.top = y + 'px';
  } else {
    ring.hidden = true;
    card.style.left = Math.max(8, (window.innerWidth - card.offsetWidth) / 2) + 'px'; card.style.top = '90px';
  }
}
function tourTick() {
  if (!TR.tour) return;
  tourPlace();
  const st = TR.tour.steps[TR.i];
  let ok = false; try { ok = st.done ? !!st.done() : false; } catch (e) { ok = false; }
  if (ok && !TR.doneShown) { TR.doneShown = true; $('#tourDone').hidden = false; $('#tourNext').classList.add('primary'); }
  if (!ok) $('#tourNext').classList.remove('primary');
}
function tourInit() {
  const card = document.createElement('div'); card.id = 'tourCard'; card.className = 'tourcard'; card.hidden = true; card.setAttribute('role', 'dialog');
  card.innerHTML = `<div class="tourstep" id="tourStep"></div><h4 id="tourTitle"></h4><div id="tourText"></div><div class="tourdone" id="tourDone" hidden>✔ Langkah ini sudah dikerjakan.</div>
    <div class="tourbtns"><button class="btn sm" id="tourPrev">‹ Kembali</button><button class="btn sm" id="tourClose">Tutup</button><button class="btn sm" id="tourNext">Berikutnya ›</button></div>`;
  document.body.appendChild(card);
  const ring = document.createElement('div'); ring.id = 'tourRing'; ring.className = 'tourring'; ring.hidden = true; document.body.appendChild(ring);
  $('#tourPrev').onclick = () => { if (TR.i > 0) { TR.i--; tourShow(); } };
  $('#tourNext').onclick = () => { if (TR.i < TR.tour.steps.length - 1) { TR.i++; tourShow(); } else { tourEnd(); toast('Pemandu selesai. Buka lagi kapan saja lewat menu Bantuan.', 'ok'); } };
  $('#tourClose').onclick = tourEnd;
  window.addEventListener('resize', tourPlace);
}
function guideInit() { tipInit(); tourInit(); upmInit(); }
guideInit();
