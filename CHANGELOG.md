# Riwayat perubahan SintaksRuang

## 1.10.0 — Desember 2026

<!-- notes-en
- Every report now includes an independent re-computation of every analysis: a separately written validator recomputes each measure and the report shows the comparison tables, accuracy statistics (ME, MAE, RMSE, MAPE, regression b, a, R²), worked examples and per-element data
- Validation data can be downloaded as CSV for checking in Excel or other software
- Isovist occlusivity: walls seen exactly edge-on are no longer counted as visible wall faces (as in depthmapX); found by the new validator
-->

### Baru

- **Verifikasi ulang perhitungan di setiap laporan: hasil aplikasi tidak untuk dipercaya begitu saja.**
  - Setiap ukuran dihitung ulang oleh **validator independen** (`dev/src/validate.js`): kode terpisah yang tidak memanggil fungsi analisis aplikasi, dengan algoritma sengaja sederhana.
    - VGA: uji garis pandang langsung dan BFS biasa;
    - isovist: poligon *brute force*;
    - axial: semua pasangan garis, dan *choice* dengan menghitung jalur;
    - segmen: sudut dihitung ulang dan Dijkstra biasa;
    - J-graph: BFS antarruang;
    - regresi: persamaan normal + Gauss–Jordan (aplikasi memakai QR).
  - Di setiap bab analisis:
    - metode validator dan aturan sampel;
    - pemeriksaan struktur;
    - tabel statistik per ukuran: % identik, **ME**, **MAE**, **RMSE**, selisih maks., **MAPE**, regresi **b**, **a**, **R²**;
    - grafik aplikasi terhadap validator;
    - **contoh perhitungan manual** (histogram kedalaman → k, TD, MD, RA, D<sub>k</sub>, RRA, integrasi, entropi) yang bisa dihitung ulang dengan kalkulator.
  - Ukuran yang di depthmapX memakai pendekatan (*choice* satu jalur acak, *bin* sudut/metrik, kunjungan sekali per segmen) dibandingkan juga dengan **definisi eksak**. Selisihnya ditandai dan dijelaskan sebagai besarnya pendekatan, bukan kesalahan.
  - Bab baru ***Validasi independen***: ringkasan semua analisis, rumus statistik, verifikasi isovist titik, dan cara memeriksa ulang (kalkulator, Excel, depthmapX, kode).
  - **Lampiran D**: data per elemen (nilai aplikasi, nilai validator, selisih; 9 angka bermakna) dan simpul poligon isovist titik.
- **Unduhan data validasi (CSV)** dan opsi *Sampel validasi* (bawaan 30) di jendela laporan.
- Dokumen baru [`docs/VALIDASI.md`](docs/VALIDASI.md).

### Diperbaiki

- **Oklusivitas isovist dari titik yang segaris dengan dinding.** Dinding yang garisnya melewati titik pandang (terlihat tepat dari samping) tidak lagi dihitung sebagai bidang dinding terlihat. Tepi di sepanjangnya termasuk oklusivitas, seperti blok selebar nol di depthmapX.
  - Sebelumnya hasilnya bergantung pada dinding mana yang tercatat di sudut dua dinding.
  - Ditemukan oleh validator baru.
  - Denah galeri tidak berubah; pada denah uji acak, 1 dari 620 titik segaris berubah (0,65 m).

### Diuji

- `dev/test/validate.test.js` (baru, ikut `npm test`): setiap validator dijalankan terhadap mesin aplikasi pada data acak.
  - VGA: ±4,5 juta pasangan garis pandang, 0 beda; 13 ukuran identik pada radius n, dan 4 ukuran pada radius 3.
  - Isovist: 160 titik acak + 630 titik segaris dinding, selisih ≤ 3·10⁻¹⁴.
  - Axial: graf identik; semua ukuran identik; *choice* eksak = Brandes; kekekalan jumlah *choice* depthmapX.
  - Segmen: tulip (bin 1024 dan 8; radius metrik, sudut, langkah) identik; sudut penuh identik; topologis identik dengan BFS 0–1.
  - J-graph dan OLS identik.
- Skenario browser baru *Verifikasi ulang perhitungan*:
  - isi laporan, contoh hitung manual, Lampiran D, CSV, dan laporan EN;
  - **uji mutasi**: satu nilai yang sengaja diubah 1 % ditemukan tepat di sel yang benar; bias +1 % pada semua sel muncul sebagai b = 1,01.
- Skenario laporan UPM memeriksa verifikasi axial, segmen, dan regresi.

## 1.9.1 — Desember 2026

<!-- notes-en
- When OSM data is inserted, "Isovist properties" is no longer unchecked automatically: the student decides (e.g. evacuation-route studies need it); the tooltip and (i) explain the time cost and when isovists matter
-->

### Baru

- **Centang *Properti isovist* tidak lagi dihilangkan otomatis saat OSM disisipkan — mahasiswa yang memutuskan.**
  - Alasannya: pada studi tertentu, misalnya jalur evakuasi, isovist kawasan justru inti analisis (seberapa jauh orang melihat jalan keluar, di mana pandangan terhalang). Waktu hitung yang lama adalah konsekuensi pilihan itu.
  - Bila centang sedang aktif saat OSM disisipkan, atau dicentang pada peta OSM, muncul pesan informasi (bukan larangan) bahwa perhitungannya bisa lama dan perkiraan waktunya akan ditampilkan.
  - Tooltip, (i), dan dialog perkiraan waktu kini netral. (i) menjelaskan arti setiap ukuran untuk jalur evakuasi: Max Radial, Area, Min Radial, Occlusivity, Drift.
  - Dialog "Perhitungan akan lama" tetap menawarkan pilihan *tanpa properti isovist*, tetapi tombol utamanya tetap *Tetap jalankan*.

## 1.9.0 — Desember 2026

<!-- notes-en
- Isovist properties in VGA are much faster on large maps (about 6–15× on city-like maps), with identical results; 12 sample cells are re-checked automatically after every run
- The VGA time estimate is now measured on your computer and includes the number of walls; long runs show a warning with the option to run without isovist properties or with larger cells
- For urban areas from OSM, "Isovist properties" is unchecked automatically, and the tooltip and (i) explain why
-->

### Baru

- **Properti isovist VGA jauh lebih cepat untuk peta besar, hasilnya sama.**
  - Metode lama menembakkan 3 sinar ke *setiap* ujung dinding di seluruh peta, untuk setiap sel. Pada kawasan kota dengan puluhan ribu dinding, satu sel butuh ±90 md.
  - Metode baru menelusuri sel grid dari titik pandang ke luar dan melewati ujung dinding yang **pasti** tertutup dinding lain. Rinciannya ada di `docs/KESESUAIAN_DEPTHMAPX.md` bagian 2.2.
  - Terukur pada peta uji:
    - kota sintetis 1,8 km (54.400 dinding): 88 → 10 md per sel (9×);
    - kota 1 km (16.456 dinding): 6–7×;
    - 1.200 bangunan bertumpuk ala OSM: 13–15×;
    - aula dengan 3.000 kolom: 3×.
  - Denah kecil (< 2.000 ujung dinding) tetap memakai metode lengkap, karena di sana itu yang lebih cepat.
- **Validasi otomatis setiap kali VGA dijalankan.**
  - 12 sel contoh dihitung ulang dengan metode lengkap, lalu kedelapan ukuran dibandingkan (batas 10⁻⁴).
  - Hasilnya muncul sebagai pesan, tersimpan di riwayat proses, dan ditulis di tabel *Validasi* pada laporan.
- **Perkiraan waktu VGA kini diukur, bukan ditebak.**
  - Sebelum berjalan, graf visibilitas dihitung untuk ≤ 16 sel asal contoh dan isovist untuk ≤ 24 sel contoh, di komputer pengguna. Keduanya bergantung pada banyaknya dinding, yang dulu tidak dihitung (contoh: perkiraan 19 dtk padahal kenyataannya 27 menit).
  - Tabel perkiraan menampilkan graf dan isovist secara terpisah, beserta dasar perkiraannya.
  - Bila lebih dari 30 detik, dialog menawarkan: ukuran sel lebih besar (yang terkecil dengan perkiraan ≤ ±40 detik), **jalankan tanpa properti isovist**, jalankan semua, atau batal.
  - Pesan selesai menyebut waktu nyata dan perkiraannya.
- **Kawasan kota dari OSM: centang *Properti isovist* dihilangkan otomatis.**
  - Terjadi saat data OSM berisi bangunan disisipkan, disertai pesan;
  - bila dicentang lagi pada peta OSM, muncul pengingat;
  - tooltip dan (i) *Properti isovist* menjelaskan kapan centang ini sebaiknya dihilangkan dan mengapa.

### Diperbaiki

- **Dinding di tepi kanan/atas kotak grid tidak terdaftar** dalam indeks sinar isovist, sehingga sinar ke arah itu bisa "menembus" dinding tepi.
  - Penyebab: pembatasan indeks sel hanya di satu sisi.
  - Akibat: oklusivitas bisa terlalu besar pada sel yang melihat ke tepi denah.
  - Ditemukan oleh uji *brute force* baru; uji regresi ditambahkan.
- **Oklusivitas mengikuti definisi depthmapX dengan tepat.**
  - Yang dihitung hanya celah di antara potongan dinding yang terlihat (`salalib/isovist.cpp`: `prev->endpoint` → `curr->startpoint`).
  - Dulu, tepi sangat pendek *di sepanjang dinding* (dari sinar ke ujung dinding yang tersembunyi) ikut terhitung. Pada denah galeri tambahannya rata-rata 2,3 mm (maks. 12,8 mm). Pada peta kota dengan puluhan ribu ujung dinding, jumlahnya bisa mencapai meter.
- **Dinding yang bersilangan dipecah di titik silangnya** sebelum isovist dihitung, sehingga titik silang menjadi sudut poligon yang tepat (penting untuk bangunan OSM yang saling tumpang tindih).

### Diuji

- Uji unit:
  - metode cepat = metode lengkap pada 3 jenis denah acak (selisih ≤ 10⁻¹²);
  - oklusivitas = panjang tepi tersembunyi sejati (*brute force*, selisih ≤ 10⁻¹² m);
  - dua kasus analitik: ruang berkolom, dan silang X dengan titik silang sebagai sudut;
  - rentang sudut persegi (50.000 persegi acak);
  - regresi dinding tepi.
- Uji mutasi: setiap aturan "lewati" sengaja dirusak satu per satu, dan uji di atas harus gagal. Semuanya gagal sebagaimana mestinya.
- Skenario browser baru *Properti isovist cepat*:
  - perkiraan terukur;
  - dialog peringatan dengan pilihan "tanpa properti isovist" dan "Batal";
  - pesan validasi;
  - properti sel VGA = alat isovist titik;
  - baris validasi di laporan.
- Skenario OSM: centang dihilangkan otomatis, dan pengingat muncul saat dicentang lagi.

## 1.8.0 — Desember 2026

<!-- notes-en
- Edit the isovist path directly on the map: drag points, double-click a line to insert a point, right-click to delete, undo
- Auto-fix: legs that pass through walls are routed through doors, points inside walls or columns are moved into the space
-->

### Baru

- **Ubah jalur animasi isovist langsung di peta**:
  - **seret** titik jalur untuk memindahkannya; kursor menjadi tangan di atas titik, dan isovist serta warna ruas langsung diperbarui;
  - **klik ganda** pada garis jalur = sisipkan titik (mis. di pintu); **klik kanan** pada titik atau `Delete` = hapus titik; **↶ Urungkan** sampai 100 langkah;
  - bingkai, grafik luas, peringatan, dan proyek ikut diperbarui setelah setiap perubahan.
- **🔧 Perbaiki otomatis** (panel 2, aktif bila ada masalah; butuh isian grid VGA):
  - titik di luar ruang terisi (di dalam dinding atau kolom) dipindah ke sel terisi terdekat;
  - ruas yang menembus dinding diganti rute terpendek lewat sel terisi (A*), lalu diluruskan sehingga hanya tersisa titik belok di pintu;
  - ruas yang tidak punya jalan dilaporkan, tidak dipaksa.
- Titik jalur di luar ruang terisi ditandai lingkaran merah, dan baris info jalur menyebut jumlah masalah.

### Diuji

- Uji unit perbaikan jalur: ruas lewat pintu, titik keluar dari kolom, jalur tanpa masalah tidak berubah, ruang tertutup dilaporkan, panjang rute A* = Dijkstra *brute force*.
- Skenario browser baru *Ubah jalur isovist*: seret dengan mouse, sisip dengan klik ganda, hapus dengan klik kanan dan `Delete`, urungkan sampai jalur awal, perbaikan otomatis (0 ruas menembus dinding), animasi, proyek.

## 1.7.0 — Desember 2026

<!-- notes-en
- J-graph from VGA: rooms are detected automatically, you choose room number 1, and the app computes the depth of every room
- Suggested next steps after VGA: point isovist, isovist animation of movement, J-graph
- The map hint and colour-scheme names now follow the ID/EN switch
-->

### Baru

- **J-graph dari hasil VGA** (panel 2, kotak *J-graph*):
  - ruang dikenali otomatis dari isian grid VGA: bukaan yang tidak lebih lebar dari *lebar pintu maks.* (bawaan 1,2 m) menjadi batas ruang. Nomor ruang dan garis hubungan tampil di peta;
  - koreksi: *Gabungkan dua ruang* (klik dua ruang di peta) dan *Batalkan gabungan*;
  - pengguna memilih **ruang nomor 1** (klik di peta atau dari daftar); ruang lain dinomori ulang menurut kedalaman;
  - ukuran per ruang: kedalaman, connectivity, MD, RA, RRA, Integration [HH], control, dan tipe ruang a/b/c/d (Hillier 1996); untuk bangunan: jumlah cincin;
  - jendela J-graph (gambar bertingkat dengan ruang 1 di bawah, unduh PNG/SVG), tabel, dan kesimpulan, termasuk korelasi dengan rata-rata Visual Integration per ruang;
  - atribut VGA baru *J-graph Room / Depth / Connectivity / Integration [HH] / Control*, sehingga peta bisa diwarnai kedalaman ruang;
  - CSV ruang dan hubungan, layer di kartu *Layer analisis*, kartu *Kesimpulan*, bab laporan A4 (rumus, gambar, tabel, validasi; rujukan Tarjan 1972);
  - pengaturan tersimpan di proyek dan dihitung ulang saat dibuka; tetap berlaku bila VGA dijalankan ulang dengan isian yang sama.
- **Saran langkah berikutnya setelah VGA**: kotak di panel 2 dengan tombol *Coba isovist*, *Buat jalur* (animasi isovist pergerakan), dan *Kenali ruang* (J-graph). Ketiganya juga menjadi langkah opsional di kartu *Tujuan Anda* untuk VGA.

### Diperbaiki

- Setelah tombol ID/EN diklik, petunjuk di bawah peta dan nama skema warna kini ikut berganti bahasa (sebelumnya tetap dalam bahasa lama sampai alat diganti).
- Mode English: pemisah rentang "s/d" kini "to".

### Diuji

- Uji unit J-graph:
  - tiga ruang berpintu 1 m (nomor setiap sel benar);
  - bukaan lebar yang menyatu atau terpisah menurut lebar pintu maks.;
  - MD/RA/RRA/integrasi/control/tipe pada lintasan, bintang, cincin, dua cincin, K4, dan graf terpisah.
- Skenario browser baru *J-graph kedalaman ruang + saran setelah VGA* pada denah galeri:
  - 5 dan 8 ruang;
  - ruang masuk sebagai ruang 1 menghasilkan kedalaman maks. 3 dan 1 cincin;
  - klik peta, Esc, gabung, daftar, CSV, VGA ulang, laporan, proyek, grid baru, dan ganti bahasa.

## 1.6.0 — Desember 2026

<!-- notes-en
- Analysis layers (like the depthmapX Index): show, hide, or delete each analysis result without deleting the plan/OSM drawing
- Merge collinear street pieces: one straight OSM street that was split into pieces now becomes one segment
- The segment-map lines can be exported to DXF (layer PETA_SEGMEN) for checking in depthmapX
-->

### Baru

- **Layer analisis** (kartu paling atas di panel kanan, seperti panel *Index* di depthmapX):
  - setiap hasil analisis tampil sebagai layer: peta VGA, peta axial, peta segmen, isovist titik, jalur isovist;
  - centang = tampilkan; hilangkan centang = sembunyikan, sehingga yang tampil hanya gambar denah/OSM, dan hasilnya tetap tersimpan;
  - **×** = hapus hasil itu saja (dengan konfirmasi). Gambar di panel 1 tidak ikut terhapus, jadi analisis berikutnya langsung memakai gambar yang sama tanpa mengunduh OSM ulang;
  - peta analisis yang dihapus tidak lagi muncul di laporan A4.
- **Gabungkan potongan jalan segaris** (panel 4, sumber *As jalan*; otomatis dicentang untuk peta OSM):
  - data OSM sering memotong satu jalan lurus menjadi beberapa potongan (jembatan kecil, nama jalan berubah, titik bantu), sehingga satu jalan tampil dengan beberapa warna;
  - potongan yang bertemu di **titik sambung semu** (tepat dua ujung, tanpa garis lain) dirangkai, lalu disederhanakan dengan **Douglas–Peucker** (simpangan maks. 1 m). Persimpangan dan ujung buntu tidak diubah;
  - tanpa centang, hasil tetap identik dengan depthmapX; aplikasi memberi tahu bila ada potongan yang bisa digabung;
  - penjelasan (i), tooltip, langkah di kartu *Tujuan Anda*, dan paragraf metode di laporan A4 (rujukan Douglas & Peucker, 1973).
- **Ekspor DXF** kini menyertakan layer `PETA_SEGMEN` (garis segmen persis seperti yang dianalisis) untuk diperiksa di depthmapX.

### Diuji

- Uji unit penggabungan:
  - kasus lapangan (jalan buntu 126 m terpecah 3 potongan) menghasilkan angka yang sama dengan garis utuh;
  - busur 90° dengan simpangan maks. 0,2 / 1 / 5 m: setiap titik asli berada dalam batas simpangan;
  - persimpangan tetap, dan penggabungan kedua kali tidak mengubah apa pun;
  - kasus *unlink*, lingkaran tertutup, dan *lollipop*.
- Skenario browser baru *Layer analisis + gabung potongan as jalan*: petunjuk, tampil/sembunyi, hapus/batal, jalankan ulang, proyek, DXF, laporan, VGA.

## 1.5.0 — Desember 2026

<!-- notes-en
- Start here: choose the analysis first, then the app explains the drawing needed and marks every step
- Plain-language tooltips for beginners (technical terms kept on a second line)
- Isovist animation along a walking path, saved as GIF and CSV
- About dialog: developer credit, licence reference to depthmapX, device information with (i) explanations
-->

### Baru

- **Mulai di sini** untuk mahasiswa pemula:
  - layar sambutan bertanya *Mau menganalisis apa?* (VGA, isovist, axial, segmen, UPM), lengkap dengan gambar contoh dan pertanyaan yang dijawab setiap analisis;
  - setelah dipilih, aplikasi menjelaskan **gambar yang dibutuhkan** dan cara menyiapkannya, lalu menawarkan tindakan: buka DXF, pakai contoh, ambil dari OpenStreetMap, atau gambar sendiri;
  - jalan lain: *Saya sudah punya gambar DXF* → setelah dibuka, aplikasi menandai analisis yang cocok dengan gambar itu (✔ / ✖);
  - kartu **Tujuan Anda** di panel kiri: daftar langkah dengan ✔ dan ▶, tombol *Tunjukkan*, dan sorotan oranye yang mengikuti tujuan;
  - baris **Untuk apa?** berbahasa sederhana di awal setiap panel; *Bantuan → Mulai di sini*.
- **Tooltip berbahasa sederhana**:
  - setiap tombol dan isian kini dijelaskan dengan kalimat sehari-hari dan contoh;
  - istilah teknis/padanan depthmapX tetap ada di baris kecil bertanda ⚙;
  - tooltip juga untuk alat di toolbar dan tab peta.
- **Animasi isovist sepanjang jalur** (panel 2, tombol `J`, menu *Analisis*):
  - titik awal → titik jelajah (tanpa batas) → titik akhir; putar/jeda, penggeser bingkai, kecepatan berjalan, grafik luas isovist;
  - **Simpan GIF** (median cut 256 warna + LZW; batas aman 400 bingkai, ±160 juta piksel, 48 MB; jalur panjang diambil setiap beberapa bingkai) dan **data CSV** setiap bingkai;
  - ruas yang menembus dinding ditandai merah; jalur ikut tersimpan di proyek dan masuk laporan A4 (metode, gambar, grafik, statistik, validasi, kesimpulan).
- **Tentang SintaksRuang** diperbarui:
  - kredit pengembang (wbputra) dan tujuan (pendidikan, penelitian, pengabdian kepada masyarakat);
  - lisensi utama merujuk pada depthmapX UCL (GPL-3.0);
  - tabel perangkat yang dideteksi browser, dengan tombol (i) di setiap baris; (i) *Batas aman VGA* menjelaskan seberapa besar 70.000 sel (luas untuk tiap ukuran sel, setara lapangan sepak bola, dan kebutuhan memori).

### Diperbaiki

- **Radial min** pada alat isovist titik kini diukur ke tepi poligon (sebelumnya ke simpul), sama dengan depthmapX dan properti isovist VGA. Kedelapan ukuran isovist titik sekarang identik dengan isovist per sel VGA.
- Tooltip tidak lagi muncul dan tertinggal setelah tombol diklik dengan mouse; tooltip karena fokus hanya muncul saat memakai papan ketik (Tab).
- Mode English: beberapa tooltip pendek, item menu *Choice eksak*, tombol *Pandu* pada SOP UPM, dan label tombol (i) untuk pembaca layar kini ikut diterjemahkan. Pendeteksi teks Indonesia di `dev/i18n/hash.js` diperluas agar kalimat pendek seperti ini tidak terlewat lagi.

### Diuji

- Uji unit: GIF ditulis lalu dibaca ulang dengan pembaca GIF terpisah (semua piksel semua bingkai sama, termasuk kode *clear* LZW); palet median cut; kesamaan kedelapan ukuran isovist titik vs. sel VGA.
- Skenario browser baru: *Mulai di sini*, *Animasi isovist* (klik sungguhan, CSV = isovist titik, GIF dibaca Pillow, proyek, laporan), *GIF jalur panjang* (batas bingkai, batal), *Tentang & info perangkat*.

## 1.4.0 — Desember 2026

<!-- notes-en
- Interface language switch ID / EN (Indonesian stays the main language)
- New Report menu: A4 print-ready report with maps, formulas, algorithms, scatter plots, data, validation, method discussion and conclusions
- Automatic conclusions for every analysis in the right panel
- Update notification with a Refresh button
-->

### Baru

- **Pilihan bahasa antarmuka ID / EN**; bahasa utama tetap Bahasa Indonesia:
  - tombol ID | EN di kanan atas, juga *Tampilan → Bahasa antarmuka*;
  - semua teks diterjemahkan: menu, panel, tombol, tooltip, penjelasan (i), panduan F1, tur pemandu, 10 tahap UPM, pesan, jendela model/tabel/OSM, dan pop-up pembaruan;
  - bisa diganti kapan saja tanpa memuat ulang; hasil analisis dan isian tidak berubah; pilihan diingat browser;
  - format angka mengikuti bahasa (0,5 ↔ 0.5); nama kolom hasil analisis dan data pengguna tidak diterjemahkan.
- **Menu Laporan → Cetak laporan (A4)** untuk karya tulis ilmiah dan jurnal:
  - pratinjau A4 yang bisa diedit langsung, dicetak atau disimpan sebagai PDF (Ctrl+P), atau diunduh sebagai HTML; laporan dalam Bahasa Indonesia atau Inggris;
  - isi untuk setiap analisis yang dijalankan (VGA, axial, segmen, step depth, agen, UPM): pengaturan, rumus bernomor, algoritma, peta heatmap/axial/segmen dengan legenda, skala, dan arah utara, scatter plot dengan garis regresi, statistik deskriptif, data hasil perhitungan, dan sebaran nilai tertinggi;
  - bab **Metode** (pembahasan metode siap pakai dengan rujukan), **Validasi** (intelligibility, sinergi lokal–global, korelasi dengan data pengamatan per radius, efek tepi, kesesuaian dengan depthmapX, diagnostik regresi: LOOCV/PRESS, Jarque–Bera, Breusch–Pagan, jarak Cook, VIF), **Kesimpulan**, daftar pustaka, dan lampiran data;
  - bagian laporan bisa dipilih, jumlah baris data diatur, serta judul, penulis, instansi, dan lokasi diisi.
- **Kesimpulan otomatis** setiap analisis di panel kanan:
  - selalu diperbarui setelah analisis dijalankan; kesimpulan yang sama masuk ke laporan.
- **Notifikasi pembaruan** dengan tombol **Refresh**:
  - bila versi baru sudah dipasang di server, muncul pop-up berisi catatan rilis; Refresh mengingatkan untuk menyimpan proyek dulu;
  - *Nanti* menyimpan tanda di bilah status; bisa juga diperiksa lewat *Bantuan → Periksa pembaruan*.

### Berubah

- Model regresi menyimpan diagnostik tambahan (R² prediksi LOOCV, Jarque–Bera, Breusch–Pagan, jarak Cook) untuk laporan.
- Riwayat analisis (pengaturan setiap analisis) disimpan di proyek `.srproj.json`, sehingga laporan bisa disusun ulang setelah proyek dibuka lagi.
- `public/_headers`: halaman aplikasi tidak disimpan lama di cache, dan `version.json` tidak pernah disimpan di cache.

### Pengembang

- Kamus bahasa Inggris: `dev/i18n/en.tsv` (± 1.800 teks + 260 templat). Alur kerja ada di [`dev/i18n/README.md`](dev/i18n/README.md).
- `dev/build.js` menambahkan nomor build (sidik isi) dan menulis `public/version.json` (versi, build, tanggal, catatan rilis ID/EN dari CHANGELOG).

### Diuji

- Skenario baru di `dev/test/e2e_all.py`: *Bahasa ID/EN* (teks statis kembali persis saat bolak-balik ID → EN → ID, dengan dan tanpa hasil analisis), *Laporan A4 (ID & EN)*, *Notifikasi pembaruan + Refresh*. Mode `LANG_UI=en` menjalankan semua skenario dalam bahasa Inggris dan mendaftar teks yang belum diterjemahkan.
- Uji unit baru: distribusi χ², PRESS/LOOCV, Jarque–Bera, Breusch–Pagan, jarak Cook (dibandingkan dengan perhitungan langsung), sidik teks kamus, dan contoh terjemahan.

## 1.3.2 — Desember 2026

### Diperbaiki

- **Unduhan OpenStreetMap tidak lagi gagal** hanya karena satu server sibuk atau kehabisan waktu. Sebelumnya muncul galat "jawaban server OSM tidak bisa dibaca (kehabisan waktu)". Sekarang:
  - enam server Overpass dengan pindah server otomatis; urutan server menyesuaikan diri dan diingat browser;
  - *hedging*: server cadangan ikut dicoba bila server pertama belum menjawab dalam 20 detik;
  - area dipecah menjadi petak (bangunan ≤ ±700 m); petak yang gagal dipecah lagi; objek kembar digabung;
  - tunggu-lalu-coba-lagi bila semua server sibuk;
  - cadangan terakhir: API utama OpenStreetMap untuk petak kecil;
  - jendela proses menampilkan server yang dipakai dan kemajuan per bagian; tombol Batal menghentikan semua permintaan seketika.
- Galat akhir, bila semua server gagal, menyebut jawaban tiap server.

### Diuji

- Skenario baru *Server OSM cadangan* di `dev/test/e2e_all.py` (7 kasus) dan uji unit untuk `Geo.splitBBox`, `Geo.mergeOsmElements`, `Geo.osmXmlToElements`.

## 1.3.1 — Desember 2026

### Berubah

- **Pemilih area OpenStreetMap kini berupa kotak tetap**, seperti cad.iclass.id:
  - titik pusat ditentukan lewat pencarian (hasil pertama langsung dipakai), koordinat, *Lokasi saya*, atau **klik peta**;
  - **Lebar area (m)** diisi langsung, dengan pilihan cepat 300 / 500 / 1.000 / 2.000 m; radius dari pusat = setengahnya;
  - kotak oranye dengan label ukuran dan penanda titik pusat selalu terlihat;
  - batasnya 50–2.000 m per pengambilan, dengan saran ≤ 1.000 m bila bangunan ikut diambil di pusat kota padat;
  - titik pusat menjadi titik asal koordinat (0, 0);
  - titik pusat dan lebar terakhir diingat browser.
- Tombol *Pilih area*, *Pakai tampilan peta*, dan Shift+seret di jendela OSM dihapus, karena area tidak lagi bergantung pada tampilan peta.
- Tombol (i) baru di *Lebar area* menjelaskan pilihan lebar untuk VGA, segmen, dan UPM, serta efek tepi.

## 1.3 — Desember 2026

Fokus: tutorial **Urban Performance Model** UCL dan alat bantu belajar untuk mahasiswa.

### Baru

- **Model kinerja urban (UPM)**: panel 6 dan menu *Analisis → Model kinerja urban*.
  - Mengikuti kesepuluh tahap tutorial UCL. Setiap tahap punya SOP, tombol aksi, tanda ✔ otomatis, dan pemandu.
  - *Terapkan pengaturan SOP*: Tulip 1024, Choice, radius metrik `400,800,1200,2000,5000,10000,n`.
  - **Contoh latihan** lengkap dengan data pengamatan tiruan, untuk berlatih tanpa data lapangan.
  - Panduan lengkap: [`docs/SOP_UPM.md`](docs/SOP_UPM.md).
- **Model regresi ala JMP**, sehingga mahasiswa tidak perlu pindah software:
  - *Fit Y by X* dan *Fit Model* (OLS);
  - transformasi ln(x+2), ln(x+1), log10, √x;
  - tabel *Summary of Fit*, *Analysis of Variance*, dan *Parameter Estimates* (t, p, VIF);
  - plot *Actual by Predicted* dan rumus prediksi;
  - pemeriksaan SOP otomatis: |t| > 2, p < 0,01, R² ≥ 0,5, VIF < 5, ≥ 10 observasi per parameter;
  - simpan kolom prediksi dan residual;
  - simpan model ke proyek, lalu terapkan ke **desain usulan**;
  - ekspor hasil.
- **Gate pengamatan** pada peta segmen (`Gate_ID`), **lembar pengamatan** siap cetak, dan **templat CSV**.
- **Tabel data**:
  - ketik atau tempel blok dari Excel;
  - *Hitungan → per jam*;
  - tambah kolom;
  - **impor CSV** dengan kunci Gate_ID, Ref, x/y, atau lat/lon (pemisah koma atau titik koma, desimal koma atau titik);
  - *Isi nilai untuk terpilih*.
- **Ukuran transportasi**:
  - *Jarak jalan dari pilihan* (Metric/Angular/Topological Step Depth dengan nama kolom sendiri);
  - impor titik CSV/GeoJSON → segmen terdekat;
  - ambil stasiun/halte dari OSM.
- **Tampilan**:
  - kelas **Natural breaks (Jenks)**;
  - **label nilai**;
  - **sembunyikan tanpa nilai**;
  - **dua peta berdampingan** (juga di ekspor PNG).
- **Alat bantu belajar** (lihat [`docs/PANDUAN_BELAJAR.md`](docs/PANDUAN_BELAJAR.md)):
  - tombol **(i)** di setiap bagian fitur: semua panel dan kontrol, setiap kartu tahap UPM, setiap nama kolom di panel *Terpilih* dan jendela model, tabel data, dan peta OSM. Penjelasan kolom menguraikan arti **n, R1, R2, R3, R800 metric, R1.00**, dan sebagainya;
  - **sorotan oranye** pada tombol atau perintah berikutnya dan nomor tahap berikutnya; tahap yang selesai menjadi ✔ (*Bantuan → Sorot langkah berikutnya*);
  - tooltip di kontrol, dengan padanan depthmapX/JMP;
  - tiga **tur pemandu**: kota, bangunan, dan UPM;
  - penjelasan VGA dan isovist mengikuti Turner, Doxa, O'Sullivan & Penn (2001).
- Dokumen baru: `docs/SOP_UPM.md` dan `docs/PANDUAN_BELAJAR.md`.

### Berubah

- Pesan berwarna (*toast*) bisa ditutup dengan diklik, dan paling banyak dua tampil bersamaan.
- Judul panel peta berdampingan diletakkan di bawah tab peta agar tidak tertutup.
- Data latihan UPM memakai skala realistis (±40 sampai ±4000 orang/jam) dan jarak jalan ke stasiun bila sudah dihitung. Frontages diisi di semua segmen, sehingga prediksi tersedia di seluruh peta.

### Diperbaiki

- Natural breaks tidak lagi galat bila banyak nilai kembar.
- Alat *Link/Unlink* tidak lagi kehilangan garis pertama yang dipilih.
- Kartu pemandu selalu berada di dalam layar.
- Sorotan oranye tetap menempel setelah daftar tahap UPM digambar ulang, dan berlanjut ke panel UPM setelah analisis di panel lain selesai.
- *Ambil stasiun/halte OSM* memberi peringatan bila tidak ada segmen dalam 80 m.
- *Simpan kolom prediksi* memberi peringatan dan menyebut kolom X yang kosong di sebagian segmen.

### Diuji

- Uji ujung ke ujung (`dev/test/e2e_all.py`) mencakup:
  - semua menu;
  - semua tombol (i): isi tidak kosong, posisi di dalam layar, tidak mengubah kotak centang;
  - tutorial bangunan dan kota;
  - UPM 10 tahap termasuk desain usulan, simpan dan buka proyek;
  - OSM (dengan server tiruan);
  - tiga tur pemandu;
  - kasus tepi.
  
  Semua skenario lulus pada beberapa putaran berturut-turut.
- Regresi dicocokkan dengan `numpy`/`scipy`. Analisis segmen dicocokkan ulang dengan `depthmapXcli` 0.8.0: semua kolom identik.

## 1.2 — Desember 2026

### Baru

- **Sisipkan peta dari OpenStreetMap** (*File → Sisipkan peta dari OpenStreetMap…*, atau tombol 🗺 di panel Denah):
  - cari tempat (Nominatim), koordinat, atau lokasi saya;
  - pilih area dengan kotak di peta;
  - unduh jalan utama, jalan lokal, jalur pejalan kaki, bangunan, air, rel, dan taman (Overpass API) sebagai layer dalam meter, dengan peran otomatis;
  - garis dipotong rapi di tepi area.
- **Peta latar OSM** di kanvas (nyala/mati dan kecerahan di panel *Tampilan* serta menu *Tampilan*). Ikut di ekspor PNG, dengan atribusi "© kontributor OpenStreetMap".
- Posisi geografis tersimpan di proyek. GeoJSON lintang/bujur juga mendapat peta latar.
- Panduan [`docs/SISIPKAN_PETA_OSM.md`](docs/SISIPKAN_PETA_OSM.md).

### Berubah

- Setelah sisipan OSM berisi jalan, sumber analisis segmen otomatis menjadi *As jalan* (sambungan hanya di simpul OSM).
- *Skala koordinat* sekarang ikut menyesuaikan link/unlink. Posisi geografis dilepas bila koordinat diskalakan.

## 1.1 — Desember 2026

Fokus: mengikuti tutorial UCL Space Syntax dan buku panduan Depthmap 4, dengan angka yang sama dengan depthmapX.

### Baru

- **Link / Unlink garis axial**, seperti alat *Join/Unlink* depthmapX:
  - klik dua garis yang berpotongan untuk *unlink* (lingkaran merah);
  - klik dua garis yang tidak berpotongan untuk *link* (garis hijau);
  - unlink ikut berlaku saat membuat peta segmen;
  - tersimpan di file proyek.
- **Analisis segmen lengkap**, seperti dialog *Segment Analysis* depthmapX:
  - *Tulip* dengan jumlah bin 4–1024 (kolom `T8 …`, `T1024 …`);
  - *Sudut penuh* (`Angular Mean Depth`, `Angular Node Count`, `Angular Total Depth`);
  - *Topologis* dan *Metrik* (Choice, Choice [SLW], Mean Depth, Mean Depth [SLW], Total Depth, Total Nodes, Total Length);
  - *Ukuran berbobot*, mis. `T1024 Choice [Segment Length Wgt]`.
- **Menu Atribut**, seperti menu *Attributes* depthmapX:
  - tambah kolom, edit kolom dengan rumus, ganti nama, hapus;
  - *pilih dengan kueri* (Select by Query);
  - rumus memakai sintaks depthmapX: `value("Nama Kolom")`, `log` (basis 10), `ln`, `sqrt`, perbandingan, `and/or/not`;
  - tombol cepat di panel kanan.
- Opsi **Samakan dengan depthmapX 0.8.0** untuk Integration [P-value] dan RA [Penn] axial.
- Tab bantuan **Tutorial UCL** dan menu **Bantuan → Tutorial UCL**.
- Dokumen [`docs/KESESUAIAN_DEPTHMAPX.md`](docs/KESESUAIAN_DEPTHMAPX.md) dan [`docs/TUTORIAL_UCL.md`](docs/TUTORIAL_UCL.md).

### Berubah

- Peta axial dan peta segmen **dipakai ulang** selama garis dan pengaturannya sama. Menjalankan analisis lagi menambah kolom, dan tidak lagi menghapus kolom lama atau kolom buatan pengguna.
- Bobot sudut segmen disimpan sebagai `float` seperti depthmapX, sehingga pembulatan ke bin identik untuk semua jumlah bin.

### Diuji

Semua analisis segmen baru dicocokkan dengan `depthmapXcli` 0.8.0 pada 66 dan 834 segmen (termasuk 3 unlink): semua kolom identik. Rinciannya ada di laporan kesesuaian.

## 1.0 — Desember 2026

- Rilis pertama:
  - VGA (global, lokal, isovist, step depth visual/metrik/sudut);
  - isovist titik;
  - axial (Choice seperti depthmapX, ukuran lokal, RA/RRA/RA [Penn]);
  - segmen tulip 1024 (radius metrik/langkah/sudut, NAIN/NACH);
  - simulasi agen aturan *standard*.
- Baris menu lengkap, pop-up loading dengan perkiraan waktu dan tombol Batal, notifikasi untuk setiap tindakan, input angka dengan koma desimal.
- Deploy ke Cloudflare Workers (`wrangler.jsonc`, `_headers` untuk memori bersama).
- Lisensi GPL-3.0 (sebagian algoritma diterjemahkan dari depthmapX).
