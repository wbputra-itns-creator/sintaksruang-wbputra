# Riwayat perubahan SintaksRuang

## 1.31.0 — Januari 2027

<!-- notes-en
- Home page: a new 3D presentation section with a rotating cut of central Bandung (terrain, buildings, segment map, greenery), made with the app's own 3D presentation
- The animation loads only when visible, pauses when hidden, has a pause/play button, and respects "reduce motion"; phones get a smaller centred version
- Layer labels, numbers, legend and data sources are real text, so they switch between Indonesian and English
-->

### Baru

- Halaman depan: bagian **Presentasi 3D** dengan animasi berputar potongan pusat kota Bandung (diameter 1.200 m): topografi, bangunan, peta segmen (NACH), dan ruang hijau. Videonya dibuat dari mesin Presentasi 3D aplikasi ini sendiri; skrip, data elevasi, dan langkah analisisnya ada di `docs/landing/PRESENTASI_3D_BANDUNG.md`.
- Label lapisan dengan garis penunjuk, angka (bangunan, segmen jalan, tempat aktivitas), legenda, dan sumber data ditulis sebagai teks biasa, sehingga ikut berganti bahasa ID/EN.
- Animasi hanya dimuat saat bagiannya terlihat, berhenti saat tidak terlihat atau halaman depan ditutup, punya tombol jeda/putar, dan tidak berputar otomatis bila sistem memakai *kurangi gerakan*. Di HP dipakai video yang lebih kecil dengan potongan di tengah.

## 1.30.0 — Januari 2027

<!-- notes-en
- New home page before the app, in the style of the iClass apps (like ujian.iclass.id): feature overview, a Start an analysis card, validation evidence, how it works, and FAQ
- Start screen: a fourth option, Insert map from OpenStreetMap
- The home page appears once per tab; reloading goes straight to the app. Tick "Next time, open the app directly" to skip it
- Open the home page again from the SintaksRuang logo (top left) or Help → SintaksRuang home page
- Start screen cards no longer slip under the map toolbar, and the start buttons stay visible on short laptop screens
-->

### Baru

- **Halaman depan** sebelum aplikasi, bergaya keluarga aplikasi iClass (seperti ujian.iclass.id): hero oranye dengan kartu **Mulai analisis** (Saya sudah punya gambar DXF, Sisipkan peta dari OpenStreetMap, Coba contoh denah, Coba contoh jalan), angka validasi, lima analisis (klik untuk melihat gambar yang dibutuhkan), bukti validasi dengan depthmapXcli, fitur untuk pemula, cara kerja untuk mahasiswa dan dosen, fitur penelitian, dan tanya-jawab. Dua bahasa (ID/EN) dan nyaman di HP.
- Layar sambutan aplikasi: pilihan ke-4 **🗺 Sisipkan peta dari OpenStreetMap**, di samping "Saya sudah punya gambar DXF", "Coba contoh denah", dan "Coba contoh jalan".
- Halaman depan tampil sekali per tab. Muat ulang atau pasang pembaruan langsung kembali ke aplikasi. Centang *Lain kali langsung buka aplikasi* untuk melewatinya; alamat berakhiran `#app` juga langsung membuka aplikasi.
- Buka lagi halaman depan lewat **logo SintaksRuang** di kiri atas atau *Bantuan → Halaman depan SintaksRuang*.

### Perbaikan

- Kartu tujuan di layar sambutan tidak lagi tertutup toolbar alat di kanan peta.
- Pada layar laptop pendek (mis. 1366 × 768), gambar kartu tujuan dikecilkan sehingga tombol mulai tetap terlihat; bila tetap tidak muat, layar sambutan bisa digulir (sebelumnya bagian bawah terpotong).
- Tawaran *Lanjutkan pekerjaan terakhir?* dan halaman kuesioner riset (`?riset=1`) menunggu sampai halaman depan ditutup. Tawaran pulihkan tidak muncul bila pengguna langsung memilih DXF, OSM, atau contoh (simpanan tetap bisa dipulihkan lewat *File → Pulihkan simpanan otomatis*).

## 1.29.1 — Desember 2026

<!-- notes-en
- Phase C validation: metric and angular VGA, multi-storey merges and all-line/fewest-line maps are now identical to depthmapXcli 0.10.0 on the test plans
- All-line map follows three more depthmapX rules (free-standing walls ignored, seed corner search, line connection tolerance)
- New column: Metric Mean Penn Distance (as in depthmapX)
- Help → Validation with depthmapX has three new tests you can re-run in the browser
- Check & repair network: a "Tick & merge now" button inside the orange suggestion box
-->

### Baru

- **Validasi Tahap C**: fitur 1.29.0 dibandingkan dengan depthmapXcli 0.10.0 yang dibangun dari kode resmi. VGA metrik, VGA sudut, dan bangunan bertingkat (tangga digabung) identik pada 4 denah (4.778 sel, 33 kolom). All-line map, fewest-line (subsets), dan fewest-line (minimal) identik garis per garis pada 8 denah. Rincian: `docs/VALIDASI_TAHAP_C.md`.
- Kolom **Metric Mean Penn Distance** pada VGA metrik, seperti depthmapX.
- *Bantuan → Validasi dengan depthmapX*: tiga uji baru (C1 VGA metrik & sudut, C2 dua lantai dengan tangga digabung, C3 all-line → fewest-line) yang bisa diulang di browser.

### Perbaikan

- All-line map kini mengikuti tiga aturan depthmapX yang ditemukan lewat Tahap C:
  - dinding lepas yang tidak bersambung dengan dinding lain diabaikan;
  - sudut awal dicari dari titik benih dengan cara depthmapX;
  - toleransi hubungan antargaris sama dengan depthmapX.
  Sebelumnya hasil bisa berbeda pada denah dengan dinding lepas atau kolom, misalnya fewest-line galeri 11 garis, padahal depthmapX 7 garis.
- Bila fewest-line (minimal) kosong (depthmapX juga memberi 0 garis pada denah itu), aplikasi memberi tahu dan memakai peta subsets untuk analisis axial.
- Laporan all-line menyebut jumlah dinding lepas yang diabaikan dan garis yang melintasinya.
- *Periksa & rapikan jaringan*: tombol **✔ Centang & gabungkan sekarang** langsung di kotak saran oranye. Sebelumnya kotak centang "Gabungkan potongan segaris" sering tergulir ke luar layar panel, sehingga Terapkan tidak mengubah apa pun.

## 1.29.0 — Desember 2026

<!-- notes-en
- New: metric and angular VGA (as in depthmapX), with radius
- New: multi-storey buildings. Draw floors side by side and link stairs or lifts (depthmapX merge points)
- New: automatic axial lines. All-line map and fewest-line map (subsets and minimal) from wall corners
- New: automatic convex map ("fewest and fattest") for the J-graph and comparison sheet
- New: repeat the agent simulation many times (mean, SD, CV, split-half reliability)
- Faster VGA on large maps (hidden walls skipped, WebAssembly SIMD); results are exactly the same
- Every new analysis has its own independent validator in the report
-->

### Baru

- **VGA metrik dan VGA sudut** seperti depthmapX: jarak jalan terpendek, jarak garis lurus, belokan rata-rata, dan Angular Mean Depth, dengan radius meter atau sudut.
- **Bangunan bertingkat**: gambar lantai berdampingan, lalu hubungkan sel tangga atau lift dengan alat **⇅ Hubungkan lantai** (sama dengan *merge points* depthmapX).
- **Garis axial otomatis**: all-line map dari sudut-sudut dinding, lalu fewest-line map (subsets dan minimal), seperti depthmapX.
- **Convex map otomatis** ("paling sedikit dan paling gemuk") di J-graph dan lembar perbandingan. Ruang L menjadi 2, ruang U menjadi 3.
- **Uji ulang simulasi agen**: simulasi dijalankan berkali-kali. Hasilnya Gate Counts Mean, SD, CV, dan reliabilitas belah-dua.
- **VGA lebih cepat** pada peta besar: dinding yang tersembunyi dilewati, dan perhitungan ukuran memakai WebAssembly SIMD. Hasilnya sama persis dengan cara lama.
- **Validator baru** di laporan: ukuran segmen berbobot, Choice berradius, analisis topologis/metrik, RA [Penn], VGA metrik/sudut, sambungan antarlantai, convex map, all-line map, dan uji ulang agen.

### Tidak berubah

- Rumus dan hasil analisis yang sudah ada. *Metric Shortest-Path Angle* pada step depth kini mengikuti urutan antrean depthmapX (beda di beberapa sel yang jalurnya setara). Penjelasan dan validasi: `docs/VGA_LANJUT_DAN_GARIS_OTOMATIS.md`.

## 1.28.0 — Desember 2026

<!-- notes-en
- New: plan comparison sheet. Several plans side by side: plan with room names, convex map, J-graph coloured by RA, and VGA maps on one shared scale; export as PNG, SVG, or CSV
- New: Through Vision in VGA, with the same values as depthmapX
- New: From plan to J-graph, step by step (axial lines or rooms), with an office sample plan
- Rooms can be named and divided; J-graph nodes can be coloured by RA or Integration
- Existing analysis results are unchanged
-->

### Baru

- **Lembar perbandingan denah**: beberapa denah dalam satu gambar, yaitu denah dengan nama ruang, convex map, J-graph berwarna RA, dan peta VGA dengan skala dan rentang warna yang sama. Bisa disimpan sebagai PNG, SVG, atau CSV.
- **Through Vision** di VGA, nilainya sama dengan depthmapX.
- **Dari denah ke J-graph**: lima langkah dari denah, garis atau ruang, hubungan, simpul, sampai J-graph. Ada contoh denah kantor.
- Ruang bisa **diberi nama** dan **dipisah**. Simpul J-graph bisa diwarnai menurut RA atau Integration.
- Varian, nama ruang, dan pemisah ikut tersimpan di file proyek. Proyek lama tetap bisa dibuka.
- CSV J-graph mendapat kolom `name` di ujung kanan.

### Tidak berubah

- Rumus dan hasil analisis yang sudah ada. Penjelasan dan validasi: `docs/LEMBAR_PERBANDINGAN.md`.

## 1.27.0 — Desember 2026

<!-- notes-en
- New: 3D presentation (Report → 3D presentation). Shows terrain, buildings, VGA map, axial or segment map and greenery as stacked layers cut from the city or building
- Choose the centre, shape and size of the cut, the attribute of each layer and the layer spacing; rotate, auto-rotate, full screen, light or dark background
- PNG export up to 3840 × 2160 with legend, counts, analysis parameters and data sources
- Elevation (Terrain Tiles), street names, trees and places (OpenStreetMap) are downloaded for the cut only; your plan is not sent
- Values and colours are the same as in the 2D map; analysis results are unchanged
-->

### Baru

- **Presentasi 3D** (menu **Laporan → Presentasi 3D**, atau tombol di kartu kesimpulan): potongan kota atau bangunan sebagai lapisan bertumpuk, yaitu topografi, bangunan, peta VGA, peta axial atau segmen, dan ruang hijau.
- **Potongan bebas**: pusat dipilih di peta kecil, bentuk lingkaran atau kotak, ukuran bebas. Jarak lapisan bisa digeser dari menyatu sampai terpisah.
- **Simpan PNG** 1920 × 1080 atau 3840 × 2160, lengkap dengan judul, legenda, ringkasan angka, parameter analisis, dan sumber data.
- **Data pelengkap** diunduh hanya untuk area potongan: elevasi (Terrain Tiles), nama jalan, pohon, dan tempat aktivitas (OpenStreetMap). Denah tidak dikirim, dan pilihan ini bisa dimatikan.
- Pengaturan dan data pelengkap ikut tersimpan di file proyek. Proyek lama tetap bisa dibuka.

### Tidak berubah

- Rumus dan hasil analisis. Nilai dan warna di 3D sama dengan peta 2D (`docs/PRESENTASI_3D.md`).

## 1.26.1 — Desember 2026

<!-- notes-en
- Network check: clicking Apply while "Merge collinear pieces" is not ticked but merge suggestions exist no longer says "nothing to repair". A dialog shows how many pseudo-nodes can be merged and offers "Tick & merge" (undoable)
- The suggestion box without the tick now states how many pseudo-nodes can be merged (e.g. 677 of 919), not only the total
- The "nothing to repair" message counts only real bends as bends
-->

### Perbaikan

- **Periksa & rapikan jaringan**: bila **Terapkan** diklik saat **Gabungkan potongan segaris** belum dicentang padahal masih ada saran oranye, aplikasi tidak lagi menjawab "Tidak ada yang perlu dirapikan". Muncul dialog yang menyebut jumlah titik semu yang bisa digabung dan tombol **Centang & gabungkan** (bisa dibatalkan dengan *Batalkan perapian* atau Ctrl+Z).
- Kotak saran tanpa centang kini menyebut **berapa titik semu yang bisa digabung** (misalnya 677 dari 919), bukan hanya jumlah semuanya.
- Pesan "Tidak ada yang perlu dirapikan" hanya menghitung belokan nyata sebagai belokan.

## 1.26.0 — Desember 2026

<!-- notes-en
- New: duration benchmark (Analysis → Analysis duration benchmark, or the ⏱ button in the status bar). Repeats axial, segment, VGA, step depth or agent analysis from scratch, with 1 warm-up, and shows median, quartiles, minimum and maximum
- Times are split into map import, graph building, computation and display; compute time is measured inside the Web Workers, and data transfer is reported separately
- CSV export with one row per repeat (26 columns). Data stay in your browser
- After every analysis the app now says "Finished in X seconds". Agent simulations also show the computation time without animation
- Analysis formulas and results are unchanged
-->

### Baru

- **Benchmark durasi analisis** (tombol **⏱ Benchmark** di baris status, atau menu **Analisis**): mengulang axial, segmen, VGA, step depth, atau agen dari awal, bawaan 10 ulangan + 1 pemanasan, lalu menampilkan median, kuartil 1, kuartil 3, minimum, dan maksimum.
- **Durasi per tahap** dalam milidetik: impor peta, pembuatan graf, perhitungan, dan tampilan hasil. Waktu hitung diukur di dalam Web Worker; waktu kirim data dicatat terpisah; total diukur sendiri.
- **Ekspor CSV** satu baris per ulangan, 26 kolom, termasuk ulangan yang gagal atau dibatalkan. Data hanya disimpan di peramban.
- Setelah setiap analisis tampil **"Selesai dalam X detik"**. Untuk agen, waktu hitungan tanpa animasi ikut disebutkan.

### Diperbaiki

- Durasi agen di log dan berkas proyek dahulu terutama mengukur kecepatan animasi. Sekarang waktu hitungannya ikut dicatat (`calcMs`). Nilai `ms` lama tetap ada dengan arti yang sama.
- Microsoft Edge dahulu tercatat sebagai "Chrome" di log aplikasi; sekarang namanya benar. Baris log lama tidak diubah.

### Tidak berubah

- Algoritma, rumus, dan nilai hasil analisis: 309 kolom hasil pada dua contoh sama persis dengan 1.25.1 (`docs/BENCHMARK.md`, bagian Bukti).

### Termasuk dari 1.25.1

- Perbaikan tanda belokan di *Periksa & rapikan jaringan* (lihat di bawah), bila versi itu belum pernah diunggah.

## 1.25.1 — Desember 2026

<!-- notes-en
- Network check: after "Apply repairs", the map no longer shows rings on every pseudo-node. Only merge suggestions are drawn (orange dots); real bends that stay connected are hidden by default (tick "Also show real bends" for small grey rings)
- When nothing more can be merged, the panel and the message now say clearly that the remaining pseudo-nodes are bends that stay connected end to end, not gaps
-->

### Perbaikan

- **Periksa & rapikan jaringan**: setelah **Terapkan perbaikan**, peta tidak lagi menampilkan lingkaran di setiap titik semu. Yang digambar hanya **saran gabung (titik oranye)**. **Belokan nyata** yang tetap tersambung disembunyikan secara bawaan; centang **"Tampilkan juga belokan nyata"** untuk melihatnya sebagai lingkaran abu-abu kecil.
- Bila tidak ada lagi yang bisa digabung, panel dan pesan menjelaskan bahwa sisa titik semu adalah **belokan jalan yang tetap tersambung ujung ke ujung, bukan celah**, jadi tidak perlu diperbaiki. Ini sesuai dengan hasil "Pilih yang tersambung" yang menyatakan semua garis tersambung.

## 1.25.0 — Desember 2026

<!-- notes-en
- New: Google Open Buildings in "Insert OSM map". Building footprints detected from satellite imagery (CC BY 4.0) go to layer GOOGLE_BANGUNAN (role Wall); usually far more complete than OSM buildings in Indonesia
- Options: minimum confidence (0.65–0.80) and, when OSM buildings are also ticked, Google only where there is no OSM building (default) or take all
- Read directly in the browser from the VIDA FlatGeobuf copy on Source Cooperative (only the part inside the area is fetched); your plan is not sent anywhere
- Attribution is added automatically to the map corner, PNG/SVG/CSV exports, the depthmapX base-drawing ZIP and the A4 report (with references)
- Network check panel: fold it (▾), move it to the other side (⇆) or drag it by its header so it no longer covers the tools behind it
- Select connected lines: click a street line and choose "This line only" or "Everything connected"; the Selected panel shows whether it is the main or a separate component and offers Delete or Connect to the main component (undoable)
-->

### Baru

- **Bangunan Google Open Buildings** di **File → Sisipkan peta OSM**: jejak bangunan hasil deteksi citra satelit Google (CC BY 4.0) masuk ke layer **GOOGLE_BANGUNAN** dengan peran Dinding. Di banyak kota Indonesia data ini jauh lebih lengkap daripada bangunan OSM.
  - **Confidence minimal** 0,65 (semua data) sampai 0,80 (paling ketat);
  - bila bangunan OSM juga dicentang: **Google hanya di tempat tanpa bangunan OSM** (bawaan) atau **ambil semua**;
  - diunduh per petak ≤ 2 km; petak yang gagal bisa diulang tanpa mengunduh ulang yang sudah berhasil;
  - peringatan area bangunan > 4 × 4 km tetap berlaku.
- Data dibaca langsung dari browser (salinan FlatGeobuf VIDA di Source Cooperative): hanya potongan di dalam kotak area yang diambil. Tidak ada server perantara, dan denah Anda tidak dikirim ke mana pun.
- **Atribusi otomatis** di pojok peta, ekspor PNG/SVG/CSV, ZIP gambar dasar depthmapX, dan laporan A4 (kalimat sumber data, bagian Metode, dan daftar pustaka Sirko dkk. 2021 & VIDA 2024).
- **Pilih garis yang tersambung**: klik satu garis jalan dengan alat Pilih → pilihan kecil **Garis ini saja** / **Semua yang tersambung**. Panel Terpilih menunjukkan apakah kelompok itu kelompok utama atau terpisah (dengan celah terpendek, garis putus-putus oranye), lalu menawarkan **Hapus kelompok ini** atau **Sambungkan ke kelompok utama**. Keputusan tetap di tangan pengguna; Ctrl+Z membatalkan.

### Perbaikan

- **Panel Periksa & rapikan jaringan tidak lagi menutupi alat di belakangnya**: tombol **▾** melipat panel (hanya kepala yang tampil), **⇆** memindahkan panel ke sisi kiri/kanan, kepala panel bisa **diseret**, dan **klik ganda** kepala panel mengembalikan posisinya. Sisi dan lipatan diingat di perangkat.

### Diuji

- Poligon yang dibaca aplikasi identik dengan CSV asli Google v3 (kotak 1 × 1 km di Pontianak: 2.182 = 2.182 bangunan, selisih titik maks 1,4 × 10⁻¹⁴°); bangunan Microsoft di berkas VIDA dibuang. Rincian: `docs/BANGUNAN_GOOGLE.md`.
- Uji otomatis baru `dev/test/gob.test.js` dan skenario e2e *Bangunan Google Open Buildings*, *Panel periksa jaringan* dan *Pilih garis yang tersambung*.

## 1.24.0 — Desember 2026

<!-- notes-en
- Help → Research questionnaire & tests: make an anonymous participant code and open the pre-test, post-test or SUS Google Form with the code already filled in
- Class code from the link (?kelas=…), and ?riset=1 opens the page directly
- Optional app-usage summary (number of analyses, sessions, processing time) sent with the SUS form; plans and results are never sent
- Google Apps Script that creates the three forms, answer key and a summary sheet (pre/post score, normalized gain, SUS score)
-->

### Baru

- **Bantuan → Kuesioner & tes penelitian**: mahasiswa membuat **kode peserta anonim** (2 huruf nama ibu + tanggal lahir + 2 angka HP, contoh `SI0715`), lalu membuka Google Form **Pre-test**, **Post-test**, atau **Kuesioner SUS** dengan kode, kode kelas, dan versi aplikasi sudah terisi. Hanya kodenya yang disimpan di browser; nama, tanggal, dan nomor HP tidak disimpan dan tidak dikirim.
- **Kode kelas dari tautan**: `sintaksruang.iclass.id/?kelas=ARS-2026A&riset=1` mengisi kode kelas dan langsung membuka halaman kuesioner.
- **Ringkasan pemakaian** (opsional, bisa dimatikan): jumlah perintah, jumlah analisis VGA/isovist/axial/segmen, jumlah sesi, dan total waktu proses dari *Log aplikasi* ikut dikirim di kuesioner SUS. Denah dan hasil analisis tidak pernah dikirim.
- **Google Apps Script** `docs/riset/SintaksRuang_Formulir.gs`: membuat 3 formulir (persetujuan, kode peserta, 15 soal konsep dengan kunci, 10 butir SUS) dan sheet *Rekap* (skor pre/post, normalized gain, skor per kelompok, skor SUS), *Kunci*, dan *Tautan* (isi `riset_config.js`).
- Alamat formulir diatur di `public/riset_config.js`, terpisah dari `index.html`, jadi bisa diganti tanpa build.

### Diuji

- e2e baru *Bantuan → Kuesioner & tes penelitian*: `?kelas` & `?riset=1`, tombol nonaktif bila belum diatur, pembentuk kode dan validasinya, isian asal dihapus dari layar dan tidak disimpan, tautan pre-filled (kode, kelas, versi), ringkasan log di SUS dan bisa dimatikan, tersimpan setelah muat ulang, bahasa Inggris. 34 skenario.
- Script Apps Script diuji dengan tiruan layanan Google (FormApp/SpreadsheetApp): kunci jawaban per formulir, urutan pilihan, rekap skor, gain, dan SUS.

## 1.23.0 — Desember 2026

<!-- notes-en
- Merge collinear pieces: orange suggestions on the map (filled dot = will be merged, ring = real bend that stays), orange preview of replaced lines, and a clear explanation that remaining pseudo-nodes are real bends that stay connected
- OSM streets now go into one layer per street class (arterial, collector, local, neighbourhood, service, footpath); the class and its typical width are shown in the layer list, the line-type dropdown and the drawing tool
- Merge deviation per street class (about half the typical street width, editable, marked as an estimate); half the OSM width tag is used when present; the values are written to the report
-->

### Perbaikan

- **Gabungkan potongan segaris tidak menggabung apa pun** dengan simpangan 1: bukan galat program. Simpangan 1 m terlalu kecil untuk data OSM, karena titik OSM biasanya dipasang tepat di tikungan yang menyimpang lebih dari 1 m. Simpangan bawaan sekarang mengikuti **kelas jalan** (± setengah lebar tipikal), dan aplikasi memperlihatkan di peta titik mana yang digabung dan mana yang tidak.
- Pesan status pratinjau menghitung jumlah potongan yang digabung (dulu selalu "1 perubahan").

### Baru

- **Saran oranye** di panel *Periksa & rapikan jaringan*: titik oranye penuh = titik semu yang akan digabung; lingkaran oranye kosong = belokan nyata yang tetap menjadi batas garis. Pratinjau menggambar garis asli yang diganti dengan **oranye putus-putus** di bawah garis hijau hasil; legenda menjelaskan semua warna.
- **Layer OSM per kelas jalan**: arteri (`OSM_JALAN_UTAMA`), kolektor (`OSM_JALAN_KOLEKTOR`), lokal (`OSM_JALAN_LOKAL`), lingkungan, servis (`OSM_JALAN_SERVIS`), pejalan kaki/sepeda/gang. Nama kelas, padanan tag OSM, dan lebar tipikal tampil di daftar layer, dropdown *Jenis / layer garis* (panel Terpilih), dan alat *Gambar garis sirkulasi* (dengan penjelasan singkat tiap jenis).
- **Simpangan per kelas jalan** (tabel di panel, bisa diubah, ditandai *perkiraan*): arteri 6 m, kolektor 5 m, lokal 4 m, lingkungan 3 m, servis 2 m, pejalan/gang 1 m. Bila jalan punya tag OSM `width`, dipakai setengah lebar terukur. Nilai yang dipakai dan pernyataan bahwa nilainya asumsi tercatat di laporan (bab *Kesiapan data jaringan*).
- Status *titik semu* menjelaskan berapa yang masih bisa diluruskan, atau bahwa sisanya belokan nyata yang wajar pada peta axial (tetap tersambung ujung ke ujung).

### Diuji

- `npm test`: uji baru untuk layer per kelas, tag `width` (termasuk `5,5` dan `3ft` yang diabaikan), kelas dari nama layer lama, `Geo.mergeChains` dengan simpangan per garis, dan `Geo.netRepair` dengan `mergeEps`.
- e2e baru *Saran gabung titik semu*: kelas di daftar layer, jumlah titik semu per kelas, ubah simpangan kelas, pratinjau oranye (piksel oranye di peta), terapkan, sisa = belokan nyata, laporan mencatat asumsi, proyek menyimpan kelas & lebar, penjelasan di alat gambar. 33 skenario.

## 1.22.0 — Desember 2026

<!-- notes-en
- Network check: clicking a "Separate group" no longer zooms to it; the view stays as it is and the group's lines glow orange continuously so you can zoom in yourself and inspect each connection. Click again to turn it off; double-click to zoom to the group
-->

### Perubahan

- **Periksa & rapikan jaringan → Kelompok terpisah**: klik satu kelompok di daftar **tidak lagi memindahkan/zoom peta**. Tampilan tetap seperti sebelumnya (mis. tampilan penuh), dan seluruh garis kelompok itu **berpendar oranye terus-menerus** sehingga Anda bisa memperbesar sendiri dan memeriksa sambungan tiap garis.
  - klik kelompok yang sama lagi = pendar dimatikan; klik kelompok lain = pendar pindah;
  - kelompok yang di layar lebih kecil dari ±40 piksel diberi lingkaran berdenyut agar mudah ditemukan;
  - **klik ganda** = langsung perbesar ke kelompok (perilaku lama, bila diperlukan);
  - pendar berhenti saat panel ditutup atau pemeriksaan diulang; tidak ikut tergambar saat ekspor gambar.
- Klik temuan lain (celah, persilangan, garis ganda) tetap memperbesar ke lokasinya seperti sebelumnya.

### Diuji

- e2e *Periksa & rapikan jaringan*: klik kelompok tidak mengubah pusat/skala peta; kelompok terpilih tercatat; piksel oranye muncul di garis kelompok dan intensitasnya berubah dari waktu ke waktu (berdenyut); klik lagi mematikan; klik ganda memperbesar ke kelompok.

## 1.21.0 — Desember 2026

<!-- notes-en
- Zoom fix: in the side-by-side (Compare) view, zooming now stays centred on the pane under the cursor; wheel/pinch speed is limited and zoom-out stops at 1/20 of "fit", so the drawing no longer disappears
- Extend an existing OSM map: Join ↑ ↓ ← → buttons place the new area next to the old one, and "Extend the existing map" adds only the part outside the old area, joins roads at the boundary and never overwrites the old drawing (Ctrl+Z to undo)
-->

### Perbaikan

- **Zoom roda mouse / cubit trackpad**: pada tampilan *Bandingkan* (dua panel berdampingan) titik pusat zoom dulu dihitung dari tengah seluruh kanvas, bukan panel tempat kursor, sehingga peta melompat keluar layar dan tampak hilang. Sekarang zoom berpusat di titik kursor pada panelnya.
  - laju per kejadian dibatasi (satu takik roda ≈ ×1,16; cubit mengikuti jari; gulir inersia trackpad tidak lagi melempar zoom terlalu jauh);
  - zoom-out berhenti di 1/20 skala *Paskan* dan zoom-in di 20.000 ×, sehingga gambar tidak mengecil menjadi titik;
  - cubit trackpad di Safari (macOS) didukung; tombol +/− dan *Paskan* memakai lebar panel pada tampilan berdampingan.

### Baru

- **Lengkapi peta OSM yang ada**: di jendela *Sisipkan peta OSM* ada tombol **Sambung ke peta yang ada: ↑ Utara · ↓ Selatan · ← Barat · → Timur** yang menempatkan area baru tepat di sebelah area lama. Saat menyisipkan, dialog menawarkan **Lengkapi peta yang ada** (selain *Tambahkan sebagai layer baru* dan *Ganti denah*):
  - hanya bagian di luar area lama yang ditambahkan ke layer OSM dengan nama yang sama;
  - garis lama (termasuk yang Anda ubah) tidak ditimpa sedikit pun;
  - jalan yang melintasi batas area disambung otomatis (ujung baru ditempel ke titik lama, toleransi 5 mm);
  - satu langkah Undo (Ctrl+Z); area yang sudah tercakup penuh tidak menambah apa pun.

### Diuji

- `algo.test.js`: potongan di luar area lama bertemu persis di titik potong impor lama; dua kotak; sisa < 1 mm dibuang; tempel ujung.
- e2e baru *Zoom berdampingan + lengkapi peta OSM*: titik di bawah kursor tetap saat zoom di panel kanan; zoom-out ekstrem tidak menghilangkan gambar; laju satu takik dan cubit; Sambung → Timur menempatkan pusat 1.000 m di timur; garis lama tidak berubah, 0 garis ganda, ujung jalan di batas tersambung persis; Ctrl+Z.

## 1.20.0 — Desember 2026

<!-- notes-en
- Staged OpenStreetMap download: areas up to 10 × 10 km, split into 2 km tiles (25 tiles), downloaded one by one and merged without duplicate lines; failed tiles can be resumed
- Warning about lag/hang risk when downloading buildings for areas larger than 4 × 4 km
- New export "Base drawing for depthmapX": a ZIP with separate DXF files for VGA, axial and segment analysis, unlinks and a README, tested with depthmapXcli
- Report: multi-scale location map (island → province → study area) and satellite imagery of the study area
-->

### Baru

- **Unduh OSM bertahap untuk wilayah luas**: lebar area sampai **10.000 m** (sebelumnya 2.000 m). Area di atas 2.000 m dipecah menjadi petak ±2.000 m (10.000 m = 25 petak), diunduh satu per satu dengan jeda, lalu digabung tanpa garis ganda.
  - grid petak di kotak oranye, jumlah petak, dan perkiraan kasar lama unduhan;
  - kisi progres per petak (antre/diunduh/selesai/gagal) di jendela proses;
  - petak yang gagal bisa dilanjutkan: klik *Sisipkan ke denah* lagi, hanya bagian yang gagal yang diunduh;
  - laporan dan bagian Metode mencatat jumlah dan ukuran petak.
- **Peringatan bangunan > 4.000 m**: peringatan merah di pemilih area dan dialog (*Batal* · *Tetap unduh bangunan* · *Unduh tanpa bangunan*) tentang risiko browser *nge-lag* atau *hang*.
- **File → Ekspor → Gambar dasar untuk depthmapX (ZIP berisi DXF)**: DXF terpisah untuk VGA (dinding), axial, dan segmen persis seperti yang dianalisis, semua layer asli, file unlink/link untuk depthmapXcli, dan `BACA_SAYA.txt` (sumber data, proyeksi, langkah GUI, perintah depthmapXcli dengan pengaturan analisis terakhir). Modul `dev/src/app27_dxfdasar.js`.
- **Laporan → Lokasi penelitian**: peta lokasi bertingkat **(a) pulau → (b) provinsi → (c) area penelitian** (nama pulau dan batas provinsi otomatis dari OpenStreetMap/Nominatim) dan **citra satelit** area penelitian (Esri World Imagery). Keduanya bisa dimatikan di dialog Laporan.

### Diuji

- depthmapXcli 0.10.0 (dibangun dari kode sumber): DXF axial dan segmen dari paket ekspor memberi 26/26 kolom axial dan 15/15 kolom segmen sama dengan aplikasi (selisih relatif ≤ 1,1 × 10⁻⁶).
- e2e baru: unduh bertahap (4.000 m sekali ambil = 2 × 2 petak, tanpa elemen ganda; lanjutkan hanya petak gagal; peringatan bangunan), ekspor ZIP depthmapX (CRC, isi, DXF dibaca ulang), peta lokasi bertingkat + citra satelit (ID/EN, bisa dimatikan, cadangan tanpa data pulau/provinsi).

## 1.19.0 — Desember 2026

<!-- notes-en
- New Help page "Validation against depthmapX": summary, full per-column difference table vs depthmapXcli 0.8.0/0.10.0, causes of every difference and recommended tolerances
- Re-run the validation in your own browser: four Phase B tests are run again and compared element by element with the original depthmapXcli exports
- Compare any depthmapX attribute-table export (CSV or tab-separated) with the analysis that is open in the app
-->

### Baru

- **Bantuan → Validasi dengan depthmapX** (juga tab *Validasi depthmapX* di jendela Panduan): hasil validasi Tahap B langsung di aplikasi, dalam bahasa Indonesia dan Inggris.
  - ringkasan per kelompok ukuran, dihitung dari tabel per kolom;
  - **uji ulang di browser ini**: 4 uji Tahap B (axial, segmen Tulip 1024 dan Tulip 8, VGA + isovist) dijalankan ulang dan dibandingkan per elemen dengan file ekspor asli depthmapXcli di `public/validasi/`; hasil ✔/≈/✘ dan unduhan CSV;
  - **bandingkan dengan CSV depthmapX Anda** (denah sendiri);
  - tabel lengkap per kolom (1.095 baris, versi sekarang dan 1.16.0 sebelum perbaikan) dengan saringan dan unduhan CSV;
  - penyebab setiap selisih, toleransi untuk publikasi, dan contoh kalimat metodologi.
  - Modul `dev/src/app26_validasi.js`, data `dev/src/validasi_data.js` (dibuat `dev/gen_validasi.js` dari `docs/validasi/hasil_per_kolom_tahap_b.csv`).

### Diuji

- e2e baru *Bantuan → Validasi dengan depthmapX*: uji ulang memberi axial 34/34, segmen 16/16 dan 12/12, VGA 14/21 kolom identik (7 kolom isovist berbeda persis seperti Tahap B); pemeriksa jaringan dikembalikan sesudah uji; CSV pengguna asli = identik, satu nilai diubah 0,1 % = tertangkap; ID/EN.

## 1.18.0 — Desember 2026

<!-- notes-en
- New "Explain this value" button: pick one VGA cell, axial line or segment and see its depth rings grow step by step, a depth histogram, the full step-by-step calculation (TD, MD, RA, RRA, Integration, NAIN, NACH) and a check against the value on the map
- Autosave: your project is saved in this browser every 20 seconds when it changes, and the app offers to restore it next time (File menu to turn it off or restore)
-->

### Baru

- **Jelaskan nilai ini** di panel *Terpilih*: cincin kedalaman, hitungan langkah demi langkah, dan cek terhadap nilai di peta untuk satu sel VGA, garis axial, atau segmen.
  - cincin kedalaman di peta yang tumbuh langkah demi langkah (penggeser dan tombol ▶);
  - tabel jumlah elemen per kedalaman (n_d) dan d × n_d;
  - hitungan lengkap k, TD, MD, RA, D_k, RRA, Integration [HH] (VGA/axial) atau NC, TD, Integration, NAIN, NACH (segmen), dengan rumus dan rujukan;
  - cek otomatis: hitungan di panel dibandingkan dengan nilai di peta (✔ bila selisih relatif ≤ 10⁻⁹);
  - penjelasan "Apa artinya?" dan tombol *Salin hitungan*.
  - Penjelasan: `docs/JELASKAN_NILAI.md`. Modul `dev/src/app24_explain.js`.
- **Simpan otomatis** proyek di browser ini setiap 20 detik bila ada perubahan; saat dibuka lagi aplikasi menawarkan untuk memulihkannya.
  - Disimpan di IndexedDB, tidak dikirim ke server; juga disimpan saat tab ditutup.
  - Menu *File → Simpan otomatis (di browser ini)* dan *Pulihkan simpanan otomatis…*. Modul `dev/src/app25_autosave.js`.

### Diuji

- e2e baru *Jelaskan nilai ini + simpan otomatis*: 40 sel VGA (n) + 20 sel VGA R3, semua garis axial contoh (n dan R3), semua 107 segmen contoh cocok dengan nilai peta; uji mutasi (Integration ×1,001) tertangkap; simpan → muat ulang → pulihkan menghasilkan proyek yang sama.

## 1.17.0 — Desember 2026

<!-- notes-en
- Segment Choice now matches depthmapX exactly for every analysis type (Tulip 4–1024 bins, topological, large maps): segments are numbered along each line the same way as depthmapX
- Axial lines that touch no other line now show Choice and Total Depth as empty, like depthmapX (previously 0)
- Re-validation against depthmapXcli 0.8.0 and 0.10.0 on six test datasets (VGA, isovist, axial, segment); see docs/VALIDASI_TAHAP_B.md
-->

### Diperbaiki

- **Choice segmen kini identik dengan depthmapX untuk semua jenis analisis** (Tulip 4–1024 bin, topologis, peta besar):
  - depthmapX menyimpan setiap garis dengan titik awal di ujung yang x-nya lebih kecil (bila x sama, y lebih kecil) dan menomori segmen dari ujung itu. Saat ada beberapa jalur yang sama "murahnya", urutan nomor menentukan jalur mana yang mendapat hitungan Choice.
  - Sebelumnya aplikasi menomori segmen dari titik awal gambar DXF, sehingga Choice bisa berbeda (hingga 45 %) pada Tulip 8/16 bin, analisis topologis, dan peta besar. Depth, integration, dan NAIN tidak terpengaruh.
  - Kini garis diorientasikan seperti depthmapX (`Geo.orientLinesLikeDepthmap` di `geom.js`, dipanggil `Geo.buildSegmentMap`). Peta segmen dari proyek lama dibuat ulang saat analisis dijalankan lagi.
- **Garis axial tanpa sambungan**: Choice dan Total Depth kini kosong (bukan 0), sama seperti depthmapX.

### Diuji

- Validasi ulang Tahap B dengan `depthmapXcli` 0.8.0 dan 0.10.0 (dibangun dari kode resmi) pada 3 denah VGA dan 3 jaringan axial/segmen. Sesudah perbaikan, semua kolom segmen 100 % identik pada 107, 217, dan 13.312 segmen (Tulip 1024 metrik, berbobot, Tulip 8 langkah, Tulip 16 sudut, sudut penuh, topologis, metrik, stub 40 %). Ringkasan: `docs/VALIDASI_TAHAP_B.md`.
- `dev/test/algo.test.js`: uji baru mencocokkan T8 Choice, T8 Choice R3 step, dan T8 Total Depth dengan ekspor depthmapXcli 0.8.0 (`dev/test/fixtures/dmx_a2_tulip8.json`, 217 segmen, 4 unlink), juga setelah semua garis dibalik arahnya. Uji mutasi: tanpa perbaikan hanya 94/217 cocok.

## 1.16.0 — Desember 2026

<!-- notes-en
- The report now records the study location: centre point in decimal degrees and degrees-minutes-seconds, UTM zone/easting/northing, extent of the analysed area, coordinate system, and a two-panel location map (regional context + study area)
- Coordinates are taken automatically from OpenStreetMap/GeoJSON maps; for plans without coordinates (building DXF) type latitude, longitude in the Report dialog
- The location also appears on the report cover, in the Methods text and in the CSV/PNG parameter lines
-->

### Baru

- **Koordinat lokasi penelitian di laporan**, agar lokus dan posisi studi bisa dicantumkan di artikel jurnal:
  - Bagian baru **Lokasi penelitian** (di *Pendahuluan dan data*): titik pusat dalam **derajat desimal** dan **derajat-menit-detik** (LS/BT), **UTM** (zona, EPSG, easting, northing), **batas area** yang dianalisis (barat daya & timur laut), ukuran dan luas (ha), area unduhan OSM, **sistem koordinat** (WGS 84 + proyeksi lokal ekuirektangular yang dipakai perhitungan), sumber posisi, dan tautan OpenStreetMap.
  - **Peta lokasi** dua panel: konteks wilayah dan area studi (kotak area, titik pusat, skala, panah utara; ubin © OpenStreetMap).
  - Koordinat juga ditulis di **sampul laporan**, kalimat di bagian **Metode**, dan baris parameter **CSV/PNG**.
  - Otomatis untuk peta dari *Sisipkan peta OSM* atau GeoJSON lintang/bujur. Untuk denah tanpa koordinat (DXF bangunan), ketik **lintang, bujur** di dialog Laporan → *Koordinat lokasi* (bisa ditempel dari Google Maps); tersimpan di file proyek.
- Fungsi baru `Geo.toUTM` (Snyder, 1987) dan `Geo.dms` di `geom.js`.

### Diuji

- `dev/test/lokasi.test.js` (baru, ikut `npm test`): UTM 8 titik di Indonesia dan dunia (termasuk dekat khatulistiwa dan pengecualian zona Norwegia) dibandingkan dengan PROJ/pyproj: selisih ≤ 0,72 mm; format DMS dan pembulatan; proyeksi lokal bolak-balik.
- e2e baru *Koordinat lokasi penelitian di laporan*: lokasi otomatis dari OSM, bagian laporan ID/EN (DMS, UTM 49S = acuan PROJ, batas area, tautan), peta lokasi, sampul, Metode, baris parameter; denah DXF: catatan tanpa lokasi, isian manual (4 format penulisan), tolak koordinat salah, tersimpan di proyek.

## 1.15.0 — Desember 2026

<!-- notes-en
- Change a line's type without redrawing: select a line on the Plan tab and use "Line type / layer" in the Selected panel (alley, footpath, neighbourhood street, vehicular road, other, or any data layer)
- "Layer role" dropdown in the Selected panel (wall / axial-road centre / ignore, applies to the whole layer)
- "Select the whole line" extends the selection along connected pieces up to the next junction or end
-->

### Baru

- **Ganti jenis garis tanpa menggambar ulang.** Di tab Denah, klik garis dengan alat Pilih (V). Panel kanan **Terpilih** kini berisi:
  - **Jenis / layer garis**: pindahkan garis terpilih ke jenis sirkulasi lain (*Gang, Jalan setapak, Jalan lingkungan, Jalan kendaraan, Sirkulasi lain*) atau ke layer data yang ada (mis. `OSM_JALAN_LINGKUNGAN`). Titik sambung dengan jalan tetap terjaga; kolom *Added Line* dan laporan mengikuti jenis baru. Ctrl+Z membatalkan.
  - **Peran layer**: Dinding / Axial-As jalan / Abaikan, langsung dari panel kanan (berlaku untuk seluruh layer).
  - **Pilih seluruh ruas garis ini**: memperluas pilihan sepanjang ruas yang bersambung di layer yang sama sampai simpang atau ujung, sehingga satu gang berkelok bisa diganti jenisnya sekaligus.
- Penjelasan di panel: jenis garis hanya label/kelompok; analisis axial dan segmen menghitung semua garis berperan *Axial / As jalan* dengan cara yang sama.

### Diuji

- e2e baru *Ganti jenis/layer garis dari panel Terpilih*: dropdown tampil untuk garis terpilih; pilih seluruh ruas berhenti di simpang; gang → jalan lingkungan (3 ruas pindah, analisis segmen tetap 8 segmen dengan 3 garis tambahan, laporan memakai jenis baru); pindah ke layer data OSM lalu Ctrl+Z; peran Abaikan menggabung kembali belahan jalan, peran Axial memasangnya lagi.

## 1.14.0 — Desember 2026

<!-- notes-en
- New: Satellite base map — choose Street map (OSM), Satellite, or Satellite + labels (Esri World Imagery) in the right panel or View → Base map, to check streets against real conditions
- New: Draw circulation line tool (G) for alleys, footpaths and other routes missing from OSM — click point by point; ends snap to streets and the street is split so the line is really connected
- Added lines are included in axial and segment analysis; untick "Include added lines" to compare results with and without them (the original data are restored exactly)
- New "Added Line" column (1 = added) and a report paragraph with the number and length of added lines per type and the imagery source
-->

### Baru

- **Peta latar satelit** (panel kanan *Tampilan → Peta latar*, atau menu *Tampilan → Peta latar*): **Peta jalan (OSM)**, **Satelit**, atau **Satelit + label** (nama jalan & tempat). Citra dari Esri World Imagery; atribusi "Citra © Esri, Maxar, Earthstar Geographics" otomatis tertulis di pojok peta, PNG ekspor, lembar pengamatan, dan laporan. Garis jalan diberi tepi gelap agar terbaca di atas foto.
- **Gambar garis sirkulasi** (tombol ✎ di panel 1, ikon di toolbar, menu *Edit*, tombol **G**) untuk gang, jalan setapak, jalan lingkungan, jalan kendaraan, atau sirkulasi lain yang belum ada di OSM/DXF.
  - Klik titik demi titik (garis boleh berkelok); klik ganda / Enter = selesai, Backspace = hapus titik terakhir, Esc = batal, seret = geser peta. Panjang garis tampil saat menggambar.
  - **Menempel otomatis** ke ujung jalan (●) atau badan jalan (◆). Bila menempel di badan jalan, jalan itu dibelah di titik tersebut sehingga terbentuk simpul bersama (syarat sambungan model *As jalan*).
  - **Sambungkan di persilangan** (bawaan aktif): garis baru yang memotong jalan lain diberi titik sambung; jembatan/terowongan tidak disambungkan.
  - Garis masuk layer **Tambahan – <jenis>** berperan *Axial / As jalan*, jadi ikut analisis axial dan segmen. Satu goresan = satu langkah Ctrl+Z. Peringatan bila ujung garis tidak menempel pada jalan.
  - **Ikutkan garis tambahan dalam analisis** (centang di panel 1): matikan untuk membandingkan hasil dengan dan tanpa garis tambahan. Saat dimatikan, belahan pada jalan asli digabung kembali sehingga data identik dengan sebelum menggambar.
  - Kolom baru **Added Line** (1 = garis/segmen tambahan, 0 = data asli) pada hasil axial dan segmen, ikut CSV/GeoJSON.
  - **Laporan**: bagian *Data* dan *Metode* mencatat jumlah dan panjang garis tambahan per jenis serta sumber citra; Esri World Imagery masuk daftar pustaka bila garis digambar di atas citra satelit.
  - Garis tambahan ikut **Periksa jaringan** dan tercatat di **Log aplikasi** (jenis, panjang, jumlah titik sambung).
- Dokumen baru [`docs/PETA_SATELIT_SIRKULASI.md`](docs/PETA_SATELIT_SIRKULASI.md).

### Diuji

- e2e baru *Peta satelit + garis sirkulasi tambahan*: ubin Esri diminta untuk Satelit dan Satelit + label, ekspor kanvas tidak *tainted*; titik awal menempel di badan jalan; Backspace; jalan utama dibelah di (50, 0) dan jalan lingkungan di persilangan (0, 50); peta segmen 8 segmen dengan Connectivity yang dihitung tangan (3, 4, 3, 5, 2); kolom *Added Line* = 3 segmen; tanpa garis tambahan → garis jalan identik byte demi byte dengan data asli (3 segmen); dinyalakan lagi → 8 segmen; laporan ID/EN; Ctrl+Z; Esc; peringatan ujung lepas; simpan/muat proyek; Periksa jaringan menemukan garis yang lepas.

## 1.13.0 — Desember 2026

<!-- notes-en
- New: Application log (Help → Application log, or the 🕒 Log button in the status bar) records every command with date, start and end time, duration in HH:MM:SS and seconds, status (completed / failed / cancelled / refused), file and data size
- The log measures the longest UI freeze during each command as objective evidence that the browser stays responsive during heavy analyses
- Commands clicked while another process is running are logged as "refused"
- Export the log as CSV (Excel/SPSS/R) or JSON, or attach it to the A4 report; device info (browser, OS, CPU threads, workers) is included for reproducible performance reports
- The log stays in your browser and is never sent to a server
-->

### Baru

- **Log aplikasi** (*Bantuan → Log aplikasi (perintah & durasi)…* atau tombol **🕒 Log** di baris status). Setiap perintah dicatat: file yang sedang dibuka, tanggal, jam mulai dan selesai, **durasi HH:MM:SS** dan detik (3 desimal), status (*selesai / gagal / dibatalkan / ditolak*), ukuran data, dan pengaturan analisis.
  - Semua proses berat (buka file, OSM, VGA, axial, segmen, step depth, isovist jalur/GIF, ekspor, laporan, simpan/muat proyek) dan perintah cepat (isovist titik, periksa/rapikan jaringan, J-graph, simulasi agen).
  - **Jeda layar terlama** dan jumlah jeda ≥ 1 detik per perintah, sebagai bukti objektif bahwa tampilan tetap responsif (tidak *blank out*) selama perhitungan di Web Worker.
  - Perintah yang diklik saat proses lain masih berjalan dicatat sebagai **ditolak**.
  - Info perangkat per sesi: versi/build, browser, sistem operasi, utas CPU, jumlah worker, perkiraan RAM, layar.
  - Filter sesi ini / hari ini / semua dan per jenis perintah; ringkasan jumlah, total durasi, perintah terlama.
  - **Ekspor CSV** (untuk Excel/SPSS/R) dan **JSON** (lengkap). Disimpan di browser (maks. 2.000 baris), tidak dikirim ke server.
- **Laporan A4**: pilihan baru *Log eksekusi sesi ini* → lampiran berisi tabel perintah, durasi, dan perangkat.
- Dokumen baru [`docs/LOG_APLIKASI.md`](docs/LOG_APLIKASI.md): arti kolom, cara pengukuran, dan **protokol uji kinerja untuk artikel** (termasuk cara membandingkan dengan depthmapX secara adil).

### Diuji

- e2e baru *Log aplikasi* (23 skenario): durasi VGA di log sama dengan waktu terukur `runVGA` (selisih ≤ 0,15 dtk); penunda 1,5 dtk tercatat 1,5 ± 0,1 dtk dengan jeda layar < 0,5 dtk; utas utama yang sengaja dimacetkan 1,3 dtk terdeteksi (≥ 1,25 dtk); status gagal/dibatalkan/ditolak; axial contoh kota; filter; ekspor CSV/JSON; lampiran laporan ID/EN; log tetap ada setelah muat ulang; kosongkan log.

## 1.12.0 — Desember 2026

<!-- notes-en
- New: Check & repair line network — finds gaps (line ends that almost touch another line), crossings without junction nodes, OSM bridges/tunnels treated as junctions, duplicate and zero-length lines, and separate components, then reports whether the data are ready for analysis
- Automatic repair with preview and undo: closes gaps by extending lines, adds junction nodes, unlinks bridges, removes duplicates; results go to new "(rapi)" layers and the original layers are kept
- Axial and segment analyses check the network automatically and ask before running on data that are not ready
- New report chapter "Network data readiness" with before/after table, settings and a brute-force re-check
- OpenStreetMap bridges and tunnels are now imported into their own layers
-->

### Baru

- **Periksa & rapikan jaringan garis** (panel 3 dan 4 → *🔍 Periksa jaringan*, juga *Alat → Periksa & rapikan jaringan garis…*). Gambar yang salah menghasilkan analisis yang salah walau rumusnya benar; depthmapX tidak memeriksanya.
  - Temuan: **celah** (ujung garis yang hampir menyentuh garis lain: kurang panjang, kebablasan, atau menempel tanpa titik sambung), **persilangan tanpa titik sambung** (model as jalan), **jembatan/terowongan** yang dianggap simpang (model axial), **garis ganda / tumpang tindih / ≈ 0**, dan **kelompok terpisah** beserta jaraknya ke kelompok utama.
  - Dua model sambungan, sama dengan mesin analisis: *Axial* (tersambung bila bersilangan) dan *As jalan* (tersambung di titik simpul bersama).
  - **Status kesiapan**: Siap / Siap dengan catatan / Belum siap, dengan alasannya. Data as jalan yang dianalisis sebagai axial diberi catatan (rasio titik semu).
  - Daftar temuan: klik = zoom ke lokasi; centang = ikut dirapikan. Kelompok terpisah diberi warna di peta. Unduh **CSV temuan** (dengan lintang/bujur untuk data OSM).
  - **Rapikan otomatis** dengan pratinjau: perpanjang garis searah (atau ke titik terdekat) bila celah ≤ jarak cari, pangkas kebablasan, beri titik sambung di persilangan selevel, unlink jembatan, hapus garis ganda/≈ 0, sambungkan atau hapus kelompok kecil (pilihan pengguna), gabungkan potongan segaris (opsional). Hasil = layer baru "… (rapi)"; layer asli disembunyikan dengan peran Abaikan. **Ctrl+Z** membatalkan. Aplikasi tidak mengarang jalan: celah yang lebih jauh dari jarak cari hanya dilaporkan.
  - Jarak cari celah bawaan: 5 m untuk OSM; 2% panjang median garis untuk denah CAD.
- **Pemeriksaan otomatis sebelum analisis axial/segmen.** Bila data belum siap, muncul dialog: *Periksa & rapikan*, *Tetap jalankan* (keputusan dicatat di laporan), atau *Batal*. Bisa dimatikan per perangkat. Setelah *Sisipkan peta OSM*, jaringan juga diperiksa; panel terbuka bila belum siap.
- **Bab laporan "Kesiapan data jaringan"**: model, parameter, tabel sebelum/sesudah dirapikan, daftar perubahan, catatan bila analisis tetap dijalankan, dan **verifikasi ulang brute force** (`Val.netTopo`: jumlah kelompok dan ujung bebas dihitung ulang dari semua pasangan garis).
- **Impor OSM menyimpan jembatan dan terowongan** (tag `bridge`, `tunnel`, `layer`) di layer sendiri: `…_JEMBATAN` dan `…_TEROWONGAN`.
- Dokumen baru [`docs/PERIKSA_JARINGAN.md`](docs/PERIKSA_JARINGAN.md).

### Temuan

- Contoh bawaan *Jaringan jalan* ternyata punya **4 garis axial yang berhenti 0,17–1,6 m sebelum garis lain** sehingga tidak tersambung (di depthmapX juga). Contoh sengaja tidak diubah agar angka acuan depthmapX tetap berlaku; kini contoh ini sekaligus menjadi latihan memakai *Periksa jaringan*.

### Diuji

- `dev/test/netcheck.test.js` (baru, ikut `npm test`): jaringan uji dengan masalah yang diketahui (undershoot, ujung di tengah garis, kebablasan, persilangan, jembatan, ganda, ≈ 0, pulau, kait pendek yang bukan celah), perapian idempoten, pengecualian temuan, model axial & as jalan, dan 400 garis acak — jumlah kelompok dan ujung bebas selalu sama dengan validator brute force.
- e2e baru *Periksa & rapikan jaringan* (22 skenario, semua lulus) (contoh kota: 4 celah → pratinjau → terapkan → graf tersambung → undo → dialog sebelum analisis → laporan ID/EN → jembatan OSM di-unlink). Dunia OSM tiruan di e2e kini memakai titik simpang bersama, seperti data OSM sungguhan.

## 1.11.0 — Desember 2026

<!-- notes-en
- Every export now carries the analysis parameters (grid size, radius, analysis type, app version, plan source, colour settings) so results can be cited: "# …" comment lines at the top of CSV files, a parameter strip below PNG images
- New vector map export (SVG) of the whole map, with legend, scale bar and parameters
- Scatter plots can be downloaded as PNG, SVG or CSV (with R², r, slope and intercept)
- Formula references (Hillier & Hanson 1984; Teklenburg et al. 1993; Turner et al. 2001; Turner 2004; Hillier, Yang & Turner 2012) added to the code comments
- Repository tidied: duplicate and outdated files removed
-->

### Baru

- **Parameter analisis di setiap file ekspor**, supaya hasil bisa dikutip di publikasi ilmiah (ketentuan proyek). Isinya:
  - versi dan nomor build aplikasi, alamat aplikasi, sumber denah dan satuan, data OSM (bila ada);
  - pengaturan analisis terakhir untuk peta itu (mis. ukuran grid, jumlah sel, ukuran global/lokal, radius, toleransi, mode choice, jumlah bin, stub, unlink) beserta waktu dijalankan, ditambah step depth/agen sesudahnya;
  - pengaturan tampilan untuk gambar: atribut, skema warna, kelas, rentang;
  - rujukan rumus dan waktu ekspor.
  - **CSV:** parameter ditulis sebagai baris komentar `# …` di atas tabel. Data di bawahnya **sama persis byte demi byte** dengan CSV versi 1.10.0. Pilihan *Tabel atribut saja (CSV, tanpa baris parameter)* tersedia untuk program yang tidak bisa melewati baris komentar. Impor tabel data dan impor garis TXT/CSV kini melewati baris `#`.
  - **PNG:** parameter dicetak di pita putih **di bawah** peta (tidak menutupi peta). Pilihan *Gambar peta tanpa teks parameter (PNG)* untuk gambar artikel yang parameternya ditulis di keterangan gambar.
- **Ekspor SVG peta** (*File → Ekspor → Gambar peta vektor*): seluruh peta (bukan hanya bagian yang tampil), latar putih untuk cetak, sel VGA (sel sewarna dalam satu baris digabung), garis denah, garis axial/segmen berwarna, legenda, batang skala, judul, dan parameter (juga di `<desc>`). Tetap tajam saat diperbesar dan bisa diedit di Inkscape/Illustrator.
- **Ekspor scatter plot**: tombol *Unduh: PNG · SVG · CSV* di bawah scatter plot panel kanan (juga di *File → Ekspor*).
  - Gambar: sumbu berangka, semua titik (maks. 60.000), garis regresi, R², r, n, persamaan y = a + b·x, dan parameter.
  - CSV: Ref, koordinat, X, Y setiap elemen + baris `#` berisi n, R², r, kemiringan b, konstanta a.
- **Rujukan rumus di komentar kode** (`worker.js`, `app3_analysis.js`): RA, D-value, RRA, Integration [HH]/[P-value]/[Tekl], palmtree/RA [Penn], Visual Clustering Coefficient, Control, Controllability, Entropy, Point Moment, NAIN, NACH.
- Modul baru `dev/src/app19_export.js`. Panduan baru [`docs/EKSPOR.md`](docs/EKSPOR.md).

### Repo dirapikan

- Dihapus dari akar repo: salinan `index.html` (sama dengan `public/index.html`), 9 file MD ganda (versi di `docs/` lebih baru; 3 di antaranya sudah berbeda isi), `README (1).md` (salinan `dev/i18n/README.md`), `_headers` lama (yang dipakai `public/_headers`), folder `contoh/` (sama dengan `public/contoh/`), dan `sintaksruang.zip`.
- Dipindah: `HANDOFF_SINTAKSRUANG.md` → `docs/`, gambar PNG → `docs/gambar/`, contoh laporan HTML → `docs/contoh/`.
- `.gitignore` baru (`node_modules/`, `.wrangler/`, `*.zip`).

### Uji

- Skenario e2e baru *Ekspor untuk publikasi*: baris parameter CSV, data CSV + parameter = CSV saja, impor ulang CSV, SVG valid, luas sel SVG = jumlah sel VGA, jumlah garis SVG = jumlah garis axial, PNG dengan/tanpa parameter, R² CSV scatter = hitung ulang, parameter berbahasa Inggris. Uji mutasi (sel SVG hilang, R² digeser 0,1 %) tertangkap.
- 21/21 skenario e2e lulus; `npm test` lulus. CSV galeri (VGA grid 0,5 m), jaringan jalan (axial n,3) dan segmen dari versi 1.10.0 dan 1.11.0 identik byte demi byte.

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
